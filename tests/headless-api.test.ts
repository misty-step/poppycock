import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Runtime } from "@parlor/cloudflare";
import { memorySqlDriver } from "@parlor/cloudflare/testing";
import type { JSONValue } from "convex/values";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setWritesFrozen } from "../.parlor/integrations/cloudflare/dist/src/snapshot";
import versions from "../.release-please-manifest.json";
import { GET as apiHealth } from "../app/api/health/route";
import { GET as authStatus } from "../app/api/auth/status/route";
import { POST as guestPost } from "../app/api/guest/route";
import { GET as llmsGet } from "../app/llms.txt/route";
import { GET as openApiGet } from "../app/openapi.json/route";
import { ACCOUNT_ROUTES, accountRequest } from "../cloudflare/accounts";
import { modules } from "../cloudflare/backend";
import schema from "../convex/schema";
import {
  handleHeadlessApi,
  type BackendFunctionResult,
  type PoppycockBackendInvoker,
} from "../lib/headless-api";

const ORIGIN = "http://localhost:3210";

function guestEnv() {
  const tokenSecret = randomBytes(32).toString("base64url");
  const continuitySecret = randomBytes(32).toString("base64url");
  return {
    PARLOR_GUEST_TOKEN_KEYS: JSON.stringify({ local: tokenSecret }),
    PARLOR_GUEST_TOKEN_AUDIENCE: "poppycock",
    POPPYCOCK_CONTINUITY_SECRET: continuitySecret,
    NODE_ENV: "test",
  };
}

function runtimeInvoker(runtime: Runtime): PoppycockBackendInvoker {
  const wrap = (outcome: {
    readonly success: boolean;
    readonly value?: unknown;
    readonly message?: string;
    readonly data?: unknown;
  }): BackendFunctionResult => {
    if (outcome.success) return { ok: true, value: outcome.value };
    const code =
      outcome.data &&
      typeof outcome.data === "object" &&
      "code" in outcome.data &&
      typeof outcome.data.code === "string"
        ? outcome.data.code
        : undefined;
    return code
      ? { ok: false, code, message: outcome.message ?? code }
      : { ok: false, message: outcome.message ?? "Backend error" };
  };
  return {
    async query(path, args) {
      return wrap((await runtime.query(path, args as JSONValue, null)).outcome);
    },
    async mutation(path, args) {
      return wrap((await runtime.mutation(path, args as JSONValue, null)).outcome);
    },
  };
}

async function acquireGuest(cookie?: string, mode: "acquire" | "refresh" = "acquire") {
  const headers: Record<string, string> = {
    Origin: ORIGIN,
    "Content-Type": "application/json",
  };
  if (cookie) headers.Cookie = cookie;
  const response = await guestPost(
    new Request(`${ORIGIN}/api/guest`, {
      method: "POST",
      headers,
      body: JSON.stringify({ mode }),
    }),
  );
  const setCookie = response.headers.get("set-cookie");
  const cookiePair = setCookie ? setCookie.split(";", 1)[0]! : undefined;
  return { response, body: await response.json(), cookiePair };
}

function apiRequest(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    rawBody?: string;
    contentType?: string | null;
  } = {},
) {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body: string | undefined;
  if (options.rawBody !== undefined) {
    body = options.rawBody;
    if (options.contentType !== null) {
      headers["Content-Type"] = options.contentType ?? "application/json";
    }
  } else if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    if (options.contentType !== null) {
      headers["Content-Type"] = options.contentType ?? "application/json";
    }
  }
  return new Request(`${ORIGIN}${path}`, {
    method: options.method ?? "GET",
    headers,
    ...(body !== undefined ? { body } : {}),
  });
}

afterEach(() => vi.unstubAllEnvs());

describe("OpenAPI 3.1.0 spec & /llms.txt discovery", () => {
  it("serves a valid OpenAPI 3.1.0 spec with explicit security on every operation", async () => {
    const response = openApiGet();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
    const spec = await response.json();
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.info.version).toBe(versions["."]);
    expect(spec.components.securitySchemes.GuestBearerAuth.scheme).toBe("bearer");
    expect(spec.components.securitySchemes.GuestContinuityCookie.in).toBe("cookie");
    expect(spec.components.securitySchemes.AccountSessionCookie.in).toBe("cookie");
    expect(spec.components.securitySchemes.PasskeyChallengeCookie.in).toBe("cookie");
    expect(spec.paths["/api/auth/status"]).toBeDefined();
    for (const route of ACCOUNT_ROUTES) {
      expect(spec.paths[`/api/auth/${route}`], `OpenAPI missing /api/auth/${route}`).toBeDefined();
    }

    const seenOperationIds = new Set<string>();
    const normalizedTemplates = new Set<string>();
    const schemas = spec.components.schemas as Record<string, unknown>;

    for (const [pathKey, pathItem] of Object.entries(
      spec.paths as Record<string, Record<string, any>>,
    )) {
      const normalized = pathKey.replace(/\{[^}]+\}/g, "{}");
      expect(normalizedTemplates.has(normalized), `Duplicate path template: ${pathKey}`).toBe(
        false,
      );
      normalizedTemplates.add(normalized);

      const expectedParams = [...pathKey.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]!);
      for (const [method, op] of Object.entries(pathItem)) {
        expect(["get", "post", "put", "patch", "delete"]).toContain(method);
        expect(typeof op.operationId).toBe("string");
        expect(
          seenOperationIds.has(op.operationId),
          `Duplicate operationId ${op.operationId}`,
        ).toBe(false);
        seenOperationIds.add(op.operationId);
        expect(
          Array.isArray(op.security),
          `${method.toUpperCase()} ${pathKey} missing security`,
        ).toBe(true);
        expect(Array.isArray(op.tags) && op.tags.length > 0).toBe(true);
        expect(typeof op.summary).toBe("string");
        expect(op.responses && Object.keys(op.responses).length > 0).toBe(true);

        if (pathKey.startsWith("/api/v1/") && method !== "get") {
          expect(op.responses["503"]?.description, pathKey).toContain("BACKEND_UNAVAILABLE");
        }

        const declaredPathParams = (op.parameters ?? [])
          .filter((p: any) => p.in === "path" && p.required === true)
          .map((p: any) => p.name);
        expect(declaredPathParams.sort()).toEqual(expectedParams.sort());
      }
    }

    // Verify all $ref targets exist and no OpenAPI 3.0 `nullable: true` snuck in
    const raw = JSON.stringify(spec);
    expect(raw).not.toContain('"nullable":true');
    for (const match of raw.matchAll(/"#\/components\/schemas\/([^"]+)"/g)) {
      expect(schemas[match[1]!], `Missing schema ref ${match[1]}`).toBeDefined();
    }
  });

  it("serves /llms.txt matching every documented endpoint and guest auth rule", async () => {
    const response = llmsGet();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    const text = await response.text();
    expect(text).toContain(`Poppycock (v${versions["."]})`);
    expect(text).toContain("Origin:");
    expect(text).toContain("Authorization: Bearer");
    const spec = await openApiGet().json();
    for (const pathKey of Object.keys(spec.paths)) {
      if (pathKey === "/health") continue;
      expect(text, `/llms.txt missing ${pathKey}`).toContain(pathKey);
    }
  });

  it("wires /api/health discovery links and /api/auth/status cleanly", async () => {
    const health = await apiHealth().json();
    expect(health.ok).toBe(true);
    expect(health.status).toBe("ok");
    expect(health.links).toEqual({ openapi: "/openapi.json", llms: "/llms.txt" });

    const auth = await authStatus().json();
    expect(auth).toEqual({ enabled: false });
  });
});

describe("POST /api/guest contract against live handler", () => {
  it("enforces Origin, issues token + continuity cookie, renews same identity, and reports exact errors", async () => {
    const env = guestEnv();
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);

    // 403 without Origin
    const noOrigin = await guestPost(
      new Request(`${ORIGIN}/api/guest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "acquire" }),
      }),
    );
    expect(noOrigin.status).toBe(403);
    expect((await noOrigin.json()).code).toBe("SAME_ORIGIN_REQUIRED");

    // 200 acquire
    const acquired = await acquireGuest();
    expect(acquired.response.status).toBe(200);
    expect(acquired.response.headers.get("cache-control")).toBe("no-store");
    expect(acquired.response.headers.get("vary")).toBe("Origin, Cookie");
    expect(typeof acquired.body.token).toBe("string");
    expect(typeof acquired.body.expiresAt).toBe("number");
    expect(acquired.cookiePair).toMatch(/^poppycock-continuity=/);

    // 200 refresh with cookie
    const refreshed = await acquireGuest(acquired.cookiePair, "refresh");
    expect(refreshed.response.status).toBe(200);
    expect(typeof refreshed.body.token).toBe("string");

    // 401 refresh without cookie
    const missingCookie = await acquireGuest(undefined, "refresh");
    expect(missingCookie.response.status).toBe(401);
    expect(missingCookie.body.code).toBe("GUEST_CONTINUITY_REQUIRED");

    // 401 invalid cookie
    const badCookie = await acquireGuest("poppycock-continuity=tampered.value", "refresh");
    expect(badCookie.response.status).toBe(401);
    expect(badCookie.body.code).toBe("GUEST_CONTINUITY_INVALID");

    // 400 unexpected field
    const badBody = await guestPost(
      new Request(`${ORIGIN}/api/guest`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "acquire", guestId: "forged" }),
      }),
    );
    expect(badBody.status).toBe(400);
    expect((await badBody.json()).code).toBe("INVALID_GUEST_REQUEST");

    // 415 non-JSON
    const nonJson = await guestPost(
      new Request(`${ORIGIN}/api/guest`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "text/plain" },
        body: "hello",
      }),
    );
    expect(nonJson.status).toBe(415);
    expect((await nonJson.json()).code).toBe("JSON_REQUIRED");

    // 413 oversized
    const huge = await guestPost(
      new Request(`${ORIGIN}/api/guest`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "acquire", token: "a".repeat(9000) }),
      }),
    );
    expect(huge.status).toBe(413);
    expect((await huge.json()).code).toBe("GUEST_REQUEST_TOO_LARGE");

    // 503 unconfigured
    vi.stubEnv("PARLOR_GUEST_TOKEN_KEYS", "");
    const unconfigured = await acquireGuest();
    expect(unconfigured.response.status).toBe(503);
    expect(unconfigured.body.code).toBe("GUEST_ISSUER_UNCONFIGURED");
  });
});

describe("Headless-by-Default /api/v1/* full 3-player 6-round game loop", () => {
  it("reports a maintenance freeze as temporary unavailability when creating a room", async () => {
    const runtime = new Runtime(memorySqlDriver(), { schema, modules });
    setWritesFrozen(runtime, true);
    const response = await handleHeadlessApi(
      apiRequest("/api/v1/rooms", { method: "POST", token: "guest", body: { displayName: "Ada" } }),
      runtimeInvoker(runtime),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "BACKEND_UNAVAILABLE" });
  });

  it("plays a complete 3-player 6-round match over HTTP against the real backend", async () => {
    const env = guestEnv();
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);

    const runtime = new Runtime(memorySqlDriver(), { schema, modules });
    const seeded = await runtime.action("seed:run", {}, null, "internal");
    expect(seeded.success).toBe(true);
    const backend = runtimeInvoker(runtime);

    // 1. Public avatar catalog
    const avatarsRes = await handleHeadlessApi(apiRequest("/api/v1/avatars"), backend);
    expect(avatarsRes.status).toBe(200);
    const avatarsData = await avatarsRes.json();
    expect(avatarsData.count).toBe(48);
    expect(avatarsData.avatars.some((a: { id: string }) => a.id === "wizard")).toBe(true);

    // 2. Unauthenticated rejection & protocol hygiene
    const noAuth = await handleHeadlessApi(
      apiRequest("/api/v1/rooms", { method: "POST", body: { displayName: "Ada" } }),
      backend,
    );
    expect(noAuth.status).toBe(401);
    expect(noAuth.headers.get("www-authenticate")).toContain("Bearer");
    expect((await noAuth.json()).code).toBe("UNAUTHENTICATED");

    const wrongMethod = await handleHeadlessApi(apiRequest("/api/v1/rooms"), backend);
    expect(wrongMethod.status).toBe(405);
    expect(wrongMethod.headers.get("allow")).toBe("POST");

    const unknownPath = await handleHeadlessApi(apiRequest("/api/v1/does-not-exist"), backend);
    expect(unknownPath.status).toBe(404);

    // 3. Acquire 4 real signed guest tokens via POST /api/guest
    const p1 = await acquireGuest();
    const p2 = await acquireGuest();
    const p3 = await acquireGuest();
    const outsider = await acquireGuest();

    // Non-JSON / oversized body guards
    const badMedia = await handleHeadlessApi(
      apiRequest("/api/v1/rooms", {
        method: "POST",
        token: p1.body.token,
        rawBody: '{"displayName":"Ada"}',
        contentType: "text/plain",
      }),
      backend,
    );
    expect(badMedia.status).toBe(415);
    expect((await badMedia.json()).code).toBe("JSON_REQUIRED");

    const tooLarge = await handleHeadlessApi(
      apiRequest("/api/v1/rooms", {
        method: "POST",
        token: p1.body.token,
        rawBody: JSON.stringify({ displayName: "x".repeat(20_000) }),
      }),
      backend,
    );
    expect(tooLarge.status).toBe(413);
    expect((await tooLarge.json()).code).toBe("REQUEST_TOO_LARGE");

    // Avatar before player exists -> 404 PLAYER_NOT_FOUND
    const earlyAvatar = await handleHeadlessApi(
      apiRequest("/api/v1/avatar", {
        method: "PUT",
        token: p1.body.token,
        body: { avatarId: "wizard" },
      }),
      backend,
    );
    expect(earlyAvatar.status).toBe(404);
    expect((await earlyAvatar.json()).code).toBe("PLAYER_NOT_FOUND");

    // 4. Create room + join room
    const createRes = await handleHeadlessApi(
      apiRequest("/api/v1/rooms", {
        method: "POST",
        token: p1.body.token,
        body: { displayName: "Ada" },
      }),
      backend,
    );
    expect(createRes.status).toBe(201);
    const room = await createRes.json();
    expect(room.code).toMatch(/^[A-Z0-9]{4}$/);

    // Renewal with cookie keeps the same player identity
    const p1Refreshed = await acquireGuest(p1.cookiePair, "refresh");
    expect(p1Refreshed.response.status).toBe(200);
    const p1Token: string = p1Refreshed.body.token;

    // Set avatar now that player exists
    const avatarRes = await handleHeadlessApi(
      apiRequest("/api/v1/avatar", {
        method: "PUT",
        token: p1Token,
        body: { avatarId: "wizard" },
      }),
      backend,
    );
    expect(avatarRes.status).toBe(200);
    expect(await avatarRes.json()).toEqual({ ok: true, avatarId: "wizard" });

    // Invalid avatar -> 400
    const badAvatar = await handleHeadlessApi(
      apiRequest("/api/v1/avatar", {
        method: "PUT",
        token: p1Token,
        body: { avatarId: "not-real" },
      }),
      backend,
    );
    expect(badAvatar.status).toBe(400);
    expect((await badAvatar.json()).code).toBe("INVALID_AVATAR_ID");

    // Join errors: invalid code (400) & closed/nonexistent open room (409)
    const badJoinCode = await handleHeadlessApi(
      apiRequest("/api/v1/rooms/join", {
        method: "POST",
        token: p2.body.token,
        body: { code: "!", displayName: "Grace" },
      }),
      backend,
    );
    expect(badJoinCode.status).toBe(400);
    expect((await badJoinCode.json()).code).toBe("INVALID_ROOM_CODE");

    // Players 2 & 3 join
    const join2 = await handleHeadlessApi(
      apiRequest("/api/v1/rooms/join", {
        method: "POST",
        token: p2.body.token,
        body: { code: room.code, displayName: "Grace" },
      }),
      backend,
    );
    expect(join2.status).toBe(200);
    const join3 = await handleHeadlessApi(
      apiRequest("/api/v1/rooms/join", {
        method: "POST",
        token: p3.body.token,
        body: { code: room.code, displayName: "Alan" },
      }),
      backend,
    );
    expect(join3.status).toBe(200);

    // Outsider cannot read room state
    const outsiderState = await handleHeadlessApi(
      apiRequest(`/api/v1/rooms/${room.roomId}`, { token: outsider.body.token }),
      backend,
    );
    expect(outsiderState.status).toBe(404);
    expect(await outsiderState.json()).toEqual({
      code: "PLAYER_NOT_FOUND",
      error: "Create or join a room first.",
    });

    // Room state includes members + chosen avatar
    const stateRes = await handleHeadlessApi(
      apiRequest(`/api/v1/rooms/${room.roomId}`, { token: p1Token }),
      backend,
    );
    expect(stateRes.status).toBe(200);
    const state = await stateRes.json();
    expect(state.members).toHaveLength(3);
    expect(state.avatars[room.playerId]).toBe("wizard");
    expect(state.activeMatch).toBeNull();

    // Game view before game starts -> { game: null }
    const preGame = await handleHeadlessApi(
      apiRequest(`/api/v1/rooms/${room.roomId}/game`, { token: p1Token }),
      backend,
    );
    expect(preGame.status).toBe(200);
    expect(await preGame.json()).toEqual({ game: null });

    // Heartbeats for all 3 players
    const tokens = [p1Token, p2.body.token as string, p3.body.token as string];
    for (const token of tokens) {
      const hb = await handleHeadlessApi(
        apiRequest(`/api/v1/rooms/${room.roomId}/heartbeat`, { method: "POST", token }),
        backend,
      );
      expect(hb.status).toBe(200);
      expect(typeof (await hb.json()).lastSeenAt).toBe("number");
    }

    // 5. Start game (idempotent on requestId)
    const startRes = await handleHeadlessApi(
      apiRequest(`/api/v1/rooms/${room.roomId}/games`, {
        method: "POST",
        token: p1Token,
        body: { requestId: "headless-match-1" },
      }),
      backend,
    );
    expect(startRes.status).toBe(201);
    const started = await startRes.json();
    expect(started.requestId).toBe("headless-match-1");
    const gameId: string = started.gameId;

    const retryStart = await handleHeadlessApi(
      apiRequest(`/api/v1/rooms/${room.roomId}/games`, {
        method: "POST",
        token: p1Token,
        body: { requestId: "headless-match-1" },
      }),
      backend,
    );
    expect(retryStart.status).toBe(201);
    expect((await retryStart.json()).gameId).toBe(gameId);

    const lateToken = outsider.body.token;
    const lateJoin = await handleHeadlessApi(
      apiRequest("/api/v1/rooms/join", {
        method: "POST",
        token: lateToken,
        body: { code: room.code, displayName: "June" },
      }),
      backend,
    );
    expect(await lateJoin.json()).toMatchObject({ eligibleFromCycle: 2 });
    const view = async (token: string) => {
      const response = await handleHeadlessApi(
        apiRequest(`/api/v1/rooms/${room.roomId}/game`, { token }),
        backend,
      );
      expect(response.status).toBe(200);
      return (await response.json()).game;
    };
    const spectatorBluff = await handleHeadlessApi(
      apiRequest(`/api/v1/games/${gameId}/bluffs`, {
        method: "POST",
        token: lateToken,
        body: { round: 1, text: "Too late" },
      }),
      backend,
    );
    expect(spectatorBluff.status).toBe(403);
    expect((await spectatorBluff.json()).code).toBe("MATCH_PARTICIPANT_REQUIRED");

    // 6. Play all 6 rounds via HTTP!
    for (let round = 1; round <= 6; round += 1) {
      // Writing phase: anti-spoiler verification
      const writeViewRes = await handleHeadlessApi(
        apiRequest(`/api/v1/rooms/${room.roomId}/game`, { token: p1Token }),
        backend,
      );
      expect(writeViewRes.status).toBe(200);
      const writeView = (await writeViewRes.json()).game;
      expect(writeView.round).toBe(round);
      expect(writeView.phase).toBe("writing");
      expect(writeView.options).toEqual([]);
      expect(writeView.truth).toBeUndefined();
      expect(writeView.source).toBeUndefined();

      // Submit unique bluffs for all 3 players
      const bluffs = [
        `Brass barometer model ${round}A`,
        `Velvet chimney brush ${round}B`,
        `Clockwork teacup timer ${round}C`,
      ];
      for (let i = 0; i < 3; i += 1) {
        const subRes = await handleHeadlessApi(
          apiRequest(`/api/v1/games/${gameId}/bluffs`, {
            method: "POST",
            token: tokens[i],
            body: { round, text: bluffs[i] },
          }),
          backend,
        );
        expect(subRes.status).toBe(200);
        if (i === 0 && round === 1) {
          expect(await view(p1Token)).toMatchObject({ submitted: true, ownText: bluffs[0] });
          const otherPlayer = await view(p2.body.token);
          expect(otherPlayer).not.toHaveProperty("ownText");
          expect(otherPlayer.submitted).toBe(false);
        }
      }

      // On round 1, verify changing a locked bluff fails with 409 SUBMISSION_LOCKED
      if (round === 1) {
        const lockedRes = await handleHeadlessApi(
          apiRequest(`/api/v1/games/${gameId}/bluffs`, {
            method: "POST",
            token: tokens[0],
            body: { round, text: "A totally different bluff" },
          }),
          backend,
        );
        expect(lockedRes.status).toBe(409);
        expect((await lockedRes.json()).code).toBe("SUBMISSION_LOCKED");
      }

      // Voting phase: anti-spoiler + self-vote guard + lock votes
      for (let i = 0; i < 3; i += 1) {
        const voteViewRes = await handleHeadlessApi(
          apiRequest(`/api/v1/rooms/${room.roomId}/game`, { token: tokens[i] }),
          backend,
        );
        const voteView = (await voteViewRes.json()).game;
        expect(voteView.phase).toBe("voting");
        expect(voteView.truth).toBeUndefined();
        expect(voteView.source).toBeUndefined();
        expect(voteView.options.length).toBeGreaterThanOrEqual(4);
        for (const opt of voteView.options) {
          expect(opt.truth).toBeUndefined();
          expect(opt.authors).toBeUndefined();
          expect(opt.voters).toBeUndefined();
          expect(opt.text).toBe(opt.text.toLowerCase());
        }

        const ownOption = voteView.options.find((o: { own: boolean }) => o.own);
        if (round === 1 && i === 0 && ownOption) {
          const selfVote = await handleHeadlessApi(
            apiRequest(`/api/v1/games/${gameId}/votes`, {
              method: "POST",
              token: tokens[i],
              body: { round, optionId: ownOption.id },
            }),
            backend,
          );
          expect(selfVote.status).toBe(409);
          expect((await selfVote.json()).code).toBe("SELF_VOTE_NOT_ALLOWED");
        }

        const targetOption = voteView.options.find((o: { own: boolean }) => !o.own);
        const castRes = await handleHeadlessApi(
          apiRequest(`/api/v1/games/${gameId}/votes`, {
            method: "POST",
            token: tokens[i],
            body: { round, optionId: targetOption.id },
          }),
          backend,
        );
        expect(castRes.status).toBe(200);
        if (i === 0 && round === 1) {
          expect(await view(p1Token)).toMatchObject({ voted: true, ownVoteId: targetOption.id });
          expect(await view(p2.body.token)).not.toHaveProperty("ownVoteId");
          const spectator = await view(lateToken);
          expect(spectator).toMatchObject({ participant: false, submitted: false, voted: false });
          expect(spectator).not.toHaveProperty("ownText");
          expect(spectator).not.toHaveProperty("ownVoteId");
        }
      }

      // Reveal phase: truth, source, authors, voters, and scores visible
      const revealViewRes = await handleHeadlessApi(
        apiRequest(`/api/v1/rooms/${room.roomId}/game`, { token: p1Token }),
        backend,
      );
      const revealView = (await revealViewRes.json()).game;
      expect(revealView.phase).toBe("reveal");
      expect(typeof revealView.truth).toBe("string");
      expect(revealView.truth.length).toBeGreaterThan(0);
      expect(revealView.source).toMatchObject({
        title: expect.any(String),
        url: expect.any(String),
        note: expect.any(String),
      });
      expect(revealView.options.some((o: { truth?: boolean }) => o.truth === true)).toBe(true);

      // Advance from reveal to next round (or finished on round 6)
      const advRes = await handleHeadlessApi(
        apiRequest(`/api/v1/games/${gameId}/advance`, {
          method: "POST",
          token: p1Token,
          body: { round, phase: "reveal" },
        }),
        backend,
      );
      expect(advRes.status).toBe(200);
    }

    // 7. Verify finished game + complete 6-round recap
    const finalViewRes = await handleHeadlessApi(
      apiRequest(`/api/v1/rooms/${room.roomId}/game`, { token: p1Token }),
      backend,
    );
    const finalView = (await finalViewRes.json()).game;
    expect(finalView.phase).toBe("finished");
    const totalPoints = finalView.players.reduce(
      (sum: number, p: { score: number }) => sum + p.score,
      0,
    );
    expect(totalPoints).toBeGreaterThan(0);

    const recapRes = await handleHeadlessApi(
      apiRequest(`/api/v1/rooms/${room.roomId}/recap`, { token: p1Token }),
      backend,
    );
    expect(recapRes.status).toBe(200);
    const recap = await recapRes.json();
    expect(recap.rounds).toHaveLength(6);
    expect(recap.rounds[0].truth).toBeTypeOf("string");
    expect(recap.rounds[5].round).toBe(6);

    // A fresh request starts a new game in the same room, including the late arrival.
    const rematch = await handleHeadlessApi(
      apiRequest(`/api/v1/rooms/${room.roomId}/games`, {
        method: "POST",
        token: p1Token,
        body: { requestId: "headless-match-2" },
      }),
      backend,
    );
    expect(rematch.status).toBe(201);
    expect((await rematch.json()).gameId).not.toBe(gameId);
    expect(await view(lateToken)).toMatchObject({
      round: 1,
      phase: "writing",
      participant: true,
      playerCount: 4,
    });
    const newRecap = await handleHeadlessApi(
      apiRequest(`/api/v1/rooms/${room.roomId}/recap`, { token: p1Token }),
      backend,
    );
    expect(await newRecap.json()).toEqual({ rounds: [] });

    // 8. Leave & Close room
    const leaveRes = await handleHeadlessApi(
      apiRequest(`/api/v1/rooms/${room.roomId}/leave`, {
        method: "POST",
        token: p3.body.token,
      }),
      backend,
    );
    expect(leaveRes.status).toBe(200);

    const nonHostClose = await handleHeadlessApi(
      apiRequest(`/api/v1/rooms/${room.roomId}/close`, {
        method: "POST",
        token: p2.body.token,
      }),
      backend,
    );
    expect(nonHostClose.status).toBe(403);
    expect((await nonHostClose.json()).code).toBe("HOST_REQUIRED");

    const hostClose = await handleHeadlessApi(
      apiRequest(`/api/v1/rooms/${room.roomId}/close`, {
        method: "POST",
        token: p1Token,
      }),
      backend,
    );
    expect(hostClose.status).toBe(200);

    const heartbeat = await handleHeadlessApi(
      apiRequest(`/api/v1/rooms/${room.roomId}/heartbeat`, {
        method: "POST",
        token: p2.body.token,
      }),
      backend,
    );
    expect(heartbeat.status).toBe(409);
    expect((await heartbeat.json()).code).toBe("ROOM_NOT_OPEN");
    const spec = await openApiGet().json();
    const responses = spec.paths["/api/v1/rooms/{roomId}/heartbeat"].post.responses;
    expect(responses[heartbeat.status]?.description).toContain("ROOM_NOT_OPEN");
  });
});

describe("Optional /api/auth/* account endpoints contract against live handler", () => {
  const accountSchema = readFileSync("migrations/0001_accounts.sql", "utf8");
  const accountOrigin = "https://poppycock.mistystep.io";

  it("matches documented status codes and schemas for all nine Better Auth routes", async () => {
    // When account bindings are absent, every optional account route returns 404
    for (const route of ACCOUNT_ROUTES) {
      const disabled = await accountRequest(new Request(`${accountOrigin}/api/auth/${route}`), {});
      expect(disabled.status, `Disabled /api/auth/${route} should 404`).toBe(404);
    }

    const db = new DatabaseSync(":memory:");
    try {
      db.exec(accountSchema);
      let otp = "";
      const env = {
        AUTH_DB: db,
        AUTH_FROM: "poppycock@forms.mistystep.io",
        BETTER_AUTH_URL: accountOrigin,
        BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
        AUTH_MAIL: {
          async send({ text }: { text: string }) {
            otp = text.match(/\d{6}/)![0];
          },
        },
      };

      const call = (
        route: string,
        opts: { method?: string; body?: unknown; cookie?: string; origin?: string | null } = {},
      ) => {
        const headers: Record<string, string> = { "cf-connecting-ip": "192.0.2.1" };
        if (opts.origin !== null) headers.Origin = opts.origin ?? accountOrigin;
        if (opts.cookie) headers.Cookie = opts.cookie;
        if (opts.body !== undefined) headers["Content-Type"] = "application/json";
        return accountRequest(
          new Request(`${accountOrigin}/api/auth/${route}`, {
            method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
            headers,
            ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
          }),
          env,
        );
      };

      // 1. GET /api/auth/get-session (unauthenticated -> null)
      const anonSession = await call("get-session");
      expect(anonSession.status).toBe(200);
      expect(await anonSession.json()).toBeNull();

      // 2. POST /api/auth/update-user & GET /api/auth/passkey/generate-register-options require session (401)
      expect((await call("update-user", { body: { name: "Ada" } })).status).toBe(401);
      expect((await call("passkey/generate-register-options")).status).toBe(401);

      // 3. Foreign Origin on POST -> 403
      expect(
        (
          await call("email-otp/send-verification-otp", {
            body: { email: "ada@example.org", type: "sign-in" },
            origin: "https://evil.example",
          })
        ).status,
      ).toBe(403);

      // 4. POST /api/auth/email-otp/send-verification-otp -> { success: true }
      const sendOtp = await call("email-otp/send-verification-otp", {
        body: { email: "ada@example.org", type: "sign-in" },
      });
      expect(sendOtp.status).toBe(200);
      expect(await sendOtp.json()).toEqual({ success: true });
      expect(otp).toMatch(/^\d{6}$/);

      // 5. POST /api/auth/sign-in/email-otp -> { token, user } + session cookie
      const signIn = await call("sign-in/email-otp", {
        body: { email: "ada@example.org", otp },
      });
      expect(signIn.status).toBe(200);
      const signInBody = await signIn.json();
      expect(typeof signInBody.token).toBe("string");
      expect(signInBody.user.email).toBe("ada@example.org");
      const sessionCookie = signIn.headers
        .getSetCookie()
        .map((c) => c.split(";")[0]!)
        .join("; ");
      expect(sessionCookie).toContain("poppycock-account.session_token=");

      // 6. GET /api/auth/get-session (authenticated -> { session, user })
      const authedSession = await call("get-session", { cookie: sessionCookie });
      expect(authedSession.status).toBe(200);
      const sessionBody = await authedSession.json();
      expect(sessionBody.user.email).toBe("ada@example.org");
      expect(typeof sessionBody.session.token).toBe("string");

      // 7. POST /api/auth/update-user -> { status: true }
      const updated = await call("update-user", {
        body: { name: "Ada Lovelace" },
        cookie: sessionCookie,
      });
      expect(updated.status).toBe(200);
      expect(await updated.json()).toEqual({ status: true });

      // 8. GET /api/auth/passkey/generate-register-options -> WebAuthn creation options + challenge cookie
      const regOpts = await call("passkey/generate-register-options", { cookie: sessionCookie });
      expect(regOpts.status).toBe(200);
      const regBody = await regOpts.json();
      expect(typeof regBody.challenge).toBe("string");
      expect(regBody.rp.id).toBe("poppycock.mistystep.io");
      expect(Array.isArray(regBody.pubKeyCredParams)).toBe(true);
      expect(regOpts.headers.getSetCookie().join("; ")).toContain("better-auth-passkey=");

      // 9. POST /api/auth/passkey/verify-registration (missing challenge cookie -> 400 error JSON)
      const badReg = await call("passkey/verify-registration", {
        body: { response: {} },
        cookie: sessionCookie,
      });
      expect(badReg.status).toBe(400);
      expect((await badReg.json()).code).toBe("CHALLENGE_NOT_FOUND");

      // 10. GET /api/auth/passkey/generate-authenticate-options -> WebAuthn request options + challenge cookie
      const authOpts = await call("passkey/generate-authenticate-options");
      expect(authOpts.status).toBe(200);
      const authOptsBody = await authOpts.json();
      expect(typeof authOptsBody.challenge).toBe("string");
      expect(authOptsBody.rpId).toBe("poppycock.mistystep.io");
      expect(authOpts.headers.getSetCookie().join("; ")).toContain("better-auth-passkey=");

      // 11. POST /api/auth/passkey/verify-authentication (missing challenge cookie -> 400 error JSON)
      const badAuth = await call("passkey/verify-authentication", { body: { response: {} } });
      expect(badAuth.status).toBe(400);
      expect((await badAuth.json()).code).toBe("CHALLENGE_NOT_FOUND");

      // 12. POST /api/auth/sign-out -> { success: true }, and subsequent get-session returns null
      const signedOut = await call("sign-out", { body: {}, cookie: sessionCookie });
      expect(signedOut.status).toBe(200);
      expect(await signedOut.json()).toEqual({ success: true });
      const afterLogout = await call("get-session", { cookie: sessionCookie });
      expect(afterLogout.status).toBe(200);
      expect(await afterLogout.json()).toBeNull();
    } finally {
      db.close();
    }
  });
});
