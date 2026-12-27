import {
  AVATAR_IDS,
  AVATAR_NAMES,
  LEGACY_AVATARS,
  resolveAvatarId,
  type AvatarId,
} from "./avatars";
import { gameError } from "./game-error";
import type { GamePhase } from "./game-types";

const MAX_BODY_BYTES = 16 * 1024;
const MAX_TOKEN_LENGTH = 4096;
const MAX_ID_LENGTH = 128;
const SAFE_ID_PATTERN = /^[A-Za-z0-9_;:-]{1,128}$/;
const VALID_PHASES = new Set<GamePhase>(["writing", "voting", "reveal", "finished", "abandoned"]);
const ACCEPTED_AVATAR_IDS = new Set<string>([...AVATAR_IDS, ...Object.keys(LEGACY_AVATARS)]);

const BASE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

export type BackendFunctionResult =
  | { readonly ok: true; readonly value: unknown }
  | {
      readonly ok: false;
      readonly code?: string;
      readonly message: string;
      readonly status?: number;
    };

export interface PoppycockBackendInvoker {
  query(path: string, args: Record<string, unknown>): Promise<BackendFunctionResult>;
  mutation(path: string, args: Record<string, unknown>): Promise<BackendFunctionResult>;
}

class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extraHeaders: Record<string, string> = {},
  ) {
    super(message);
  }
}

const ERROR_STATUS_BY_CODE: Readonly<Record<string, number>> = {
  INVALID_REQUEST: 400,
  INVALID_DISPLAY_NAME: 400,
  INVALID_ROOM_CODE: 400,
  INVALID_AVATAR_ID: 400,
  INVALID_ROUND: 400,
  INVALID_PHASE: 400,
  OPTION_REQUIRED: 400,
  REQUEST_ID_INVALID: 400,
  BLUFF_REQUIRED: 400,
  BLUFF_TOO_LONG: 400,
  BLUFF_INVALID: 400,
  PLAYER_IDENTITY_INVALID: 400,
  UNAUTHENTICATED: 401,
  NOT_A_ROOM_MEMBER: 403,
  HOST_REQUIRED: 403,
  MATCH_PARTICIPANT_REQUIRED: 403,
  REQUEST_ID_REUSED: 403,
  ROOM_NOT_FOUND: 404,
  GAME_NOT_FOUND: 404,
  OPTION_NOT_FOUND: 404,
  PLAYER_NOT_FOUND: 404,
  ROOM_NOT_OPEN: 409,
  ROOM_CLOSED: 409,
  ROOM_FULL: 409,
  NOT_ENOUGH_PRESENT_PLAYERS: 409,
  HOST_NOT_PRESENT: 409,
  MATCH_ALREADY_ACTIVE: 409,
  MATCH_NOT_ACTIVE: 409,
  WRONG_PHASE: 409,
  STALE_ROUND: 409,
  STALE_PHASE: 409,
  SUBMISSION_LOCKED: 409,
  VOTE_LOCKED: 409,
  VOTE_NOT_ALLOWED: 409,
  SELF_VOTE_NOT_ALLOWED: 409,
  ROOM_JOIN_RATE_LIMIT: 429,
  ROOM_CREATION_RATE_LIMIT: 429,
  BACKEND_UNAVAILABLE: 503,
  CONTENT_NOT_READY: 503,
  ROOM_CODE_EXHAUSTED: 503,
};

const API_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  INVALID_REQUEST: "Send a valid JSON object matching the endpoint schema.",
  INVALID_AVATAR_ID: "Choose a valid avatar ID from GET /api/v1/avatars.",
  INVALID_ROUND: "Round must be an integer between 1 and 6.",
  INVALID_PHASE: "Phase must be one of writing, voting, reveal, finished, or abandoned.",
  OPTION_REQUIRED: "Provide the optionId you are voting for.",
  REQUEST_ID_INVALID: "Provide a non-empty requestId of at most 128 characters.",
  REQUEST_ID_REUSED: "That requestId was already used by another player.",
  BLUFF_INVALID: "Bluffs cannot contain control characters.",
  PLAYER_NOT_FOUND:
    "Create or join a room first so your guest player record exists before setting an avatar.",
  ROOM_CLOSED: "This table has already been closed.",
  MATCH_ALREADY_ACTIVE: "A game is already active in this table.",
  STALE_PHASE: "That phase does not match the current game phase.",
  BACKEND_UNAVAILABLE: "The Poppycock backend is temporarily unavailable. Please try again.",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return Response.json(body, {
    status,
    headers: { ...BASE_HEADERS, ...extraHeaders },
  });
}

function methodNotAllowed(allowed: readonly string[]): Response {
  const allow = allowed.join(", ");
  return jsonResponse({ code: "METHOD_NOT_ALLOWED", error: `Use ${allow}.` }, 405, {
    Allow: allow,
  });
}

function messageForCode(code: string): string {
  return API_ERROR_MESSAGES[code] ?? gameError({ data: { code } });
}

function mapBackendFailure(result: Extract<BackendFunctionResult, { ok: false }>): ApiError {
  if (result.code) {
    const status = result.status ?? ERROR_STATUS_BY_CODE[result.code] ?? 500;
    const extraHeaders: Record<string, string> =
      status === 401 ? { "WWW-Authenticate": 'Bearer realm="poppycock"' } : {};
    return new ApiError(status, result.code, messageForCode(result.code), extraHeaders);
  }
  if (/ArgumentValidationError|Invalid id|Expected ID for table/i.test(result.message)) {
    return new ApiError(
      400,
      "INVALID_REQUEST",
      "Invalid identifier or request field for this endpoint.",
    );
  }
  // Parlor refuses frozen mutations before the game runs. Its function
  // protocol returns only this message, without a structured error code.
  if (
    result.status === 503 ||
    result.message === "Uncaught Error: This backend is temporarily read-only for maintenance."
  ) {
    return new ApiError(503, "BACKEND_UNAVAILABLE", API_ERROR_MESSAGES.BACKEND_UNAVAILABLE!);
  }
  return new ApiError(
    500,
    "INTERNAL_ERROR",
    "The request could not be completed. Please try again.",
  );
}

function requireBearerToken(request: Request): string {
  const header = request.headers.get("authorization");
  if (!header) {
    throw new ApiError(
      401,
      "UNAUTHENTICATED",
      "Provide an Authorization: Bearer <token> header from POST /api/guest.",
      { "WWW-Authenticate": 'Bearer realm="poppycock"' },
    );
  }
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match) {
    throw new ApiError(401, "UNAUTHENTICATED", "Authorization header must use the Bearer scheme.", {
      "WWW-Authenticate": 'Bearer realm="poppycock"',
    });
  }
  const token = match[1]!;
  if (token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    throw new ApiError(
      401,
      "UNAUTHENTICATED",
      "Guest Bearer token is empty or exceeds the maximum supported length.",
      { "WWW-Authenticate": 'Bearer realm="poppycock"' },
    );
  }
  return token;
}

async function readJsonObject(
  request: Request,
  options: { readonly allowEmpty?: boolean } = {},
): Promise<Record<string, unknown>> {
  const allowEmpty = options.allowEmpty ?? false;
  if (!request.body) {
    if (allowEmpty) return {};
    throw new ApiError(400, "INVALID_REQUEST", "Request body must be a JSON object.");
  }
  const contentType = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf8", { fatal: true });
  let size = 0;
  let text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new ApiError(413, "REQUEST_TOO_LARGE", "Request body exceeds 16 KiB.");
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "INVALID_REQUEST", "Request body must be valid UTF-8 JSON.");
  } finally {
    reader.releaseLock();
  }
  if (text.trim().length === 0) {
    if (allowEmpty) return {};
    throw new ApiError(400, "INVALID_REQUEST", "Request body must be a JSON object.");
  }
  if (contentType !== "application/json") {
    throw new ApiError(
      415,
      "JSON_REQUIRED",
      "Requests with a JSON body must set Content-Type: application/json.",
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ApiError(400, "INVALID_REQUEST", "Request body must be valid JSON.");
  }
  if (!isRecord(parsed)) {
    throw new ApiError(400, "INVALID_REQUEST", "Request body must be a JSON object.");
  }
  return parsed;
}

function decodeSegment(segment: string, label: string): string {
  let decoded: string;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    throw new ApiError(400, "INVALID_REQUEST", `Invalid ${label} path parameter.`);
  }
  if (!SAFE_ID_PATTERN.test(decoded)) {
    throw new ApiError(400, "INVALID_REQUEST", `Invalid ${label} path parameter.`);
  }
  return decoded;
}

function requireStringField(
  body: Record<string, unknown>,
  field: string,
  errorCode: string,
): string {
  const value = body[field];
  if (typeof value !== "string") {
    throw new ApiError(400, errorCode, messageForCode(errorCode));
  }
  return value;
}

async function unwrap<T>(promise: Promise<BackendFunctionResult>): Promise<T> {
  const result = await promise;
  if (!result.ok) throw mapBackendFailure(result);
  return result.value as T;
}

export function createHttpBackendInvoker(
  baseUrl: string | undefined,
  customFetch: typeof fetch = fetch,
): PoppycockBackendInvoker {
  const normalizedBase = baseUrl?.replace(/\/+$/, "") ?? "";
  async function invoke(
    kind: "query" | "mutation",
    path: string,
    args: Record<string, unknown>,
  ): Promise<BackendFunctionResult> {
    if (!normalizedBase) {
      return {
        ok: false,
        code: "BACKEND_UNAVAILABLE",
        message: "Backend URL is not configured.",
        status: 503,
      };
    }
    let response: Response;
    try {
      response = await customFetch(`${normalizedBase}/api/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path, args: [args], format: "json" }),
      });
    } catch {
      return {
        ok: false,
        code: "BACKEND_UNAVAILABLE",
        message: "Failed to reach Poppycock backend.",
        status: 503,
      };
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return {
        ok: false,
        code: "BACKEND_UNAVAILABLE",
        message: "Backend returned a non-JSON response.",
        status: response.status >= 500 ? 503 : response.status,
      };
    }
    if (!isRecord(payload)) {
      return {
        ok: false,
        code: "BACKEND_UNAVAILABLE",
        message: "Backend returned an unexpected payload.",
        status: 503,
      };
    }
    if (payload.status === "success") {
      return { ok: true, value: payload.value };
    }
    if (payload.status === "error") {
      const errorData = isRecord(payload.errorData) ? payload.errorData : null;
      const code = typeof errorData?.code === "string" ? errorData.code : undefined;
      const message =
        typeof payload.errorMessage === "string" ? payload.errorMessage : "Backend error";
      return code ? { ok: false, code, message } : { ok: false, message };
    }
    if (typeof payload.code === "string" && typeof payload.message === "string") {
      return { ok: false, code: payload.code, message: payload.message, status: response.status };
    }
    return {
      ok: false,
      code: "BACKEND_UNAVAILABLE",
      message: "Backend returned an unrecognized status.",
      status: 503,
    };
  }
  return {
    query: (path, args) => invoke("query", path, args),
    mutation: (path, args) => invoke("mutation", path, args),
  };
}

export async function handleHeadlessApi(
  request: Request,
  backend: PoppycockBackendInvoker,
): Promise<Response> {
  try {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    if (!pathname.startsWith("/api/v1")) {
      return jsonResponse({ code: "NOT_FOUND", error: "Unknown API endpoint." }, 404);
    }
    const subPath = pathname.slice("/api/v1".length) || "/";
    const segments = subPath.split("/").filter(Boolean);
    const method = request.method.toUpperCase();

    // GET /api/v1/avatars (public catalog)
    if (segments.length === 1 && segments[0] === "avatars") {
      if (method !== "GET") return methodNotAllowed(["GET"]);
      const avatars = AVATAR_IDS.map((id) => ({ id, name: AVATAR_NAMES[id] }));
      return jsonResponse({ avatars, count: avatars.length });
    }

    // PUT /api/v1/avatar
    if (segments.length === 1 && segments[0] === "avatar") {
      if (method !== "PUT") return methodNotAllowed(["PUT"]);
      const guestToken = requireBearerToken(request);
      const body = await readJsonObject(request);
      const rawId = requireStringField(body, "avatarId", "INVALID_AVATAR_ID");
      if (!ACCEPTED_AVATAR_IDS.has(rawId)) {
        throw new ApiError(400, "INVALID_AVATAR_ID", API_ERROR_MESSAGES.INVALID_AVATAR_ID!);
      }
      await unwrap<null>(backend.mutation("avatars:choose", { avatarId: rawId, guestToken }));
      const resolved: AvatarId = resolveAvatarId(rawId);
      return jsonResponse({ ok: true, avatarId: resolved });
    }

    // POST /api/v1/rooms
    if (segments.length === 1 && segments[0] === "rooms") {
      if (method !== "POST") return methodNotAllowed(["POST"]);
      const guestToken = requireBearerToken(request);
      const body = await readJsonObject(request);
      const displayName = requireStringField(body, "displayName", "INVALID_DISPLAY_NAME");
      const created = await unwrap<Record<string, unknown>>(
        backend.mutation("rooms:createRoom", { displayName, guestToken }),
      );
      return jsonResponse(created, 201);
    }

    // POST /api/v1/rooms/join
    if (segments.length === 2 && segments[0] === "rooms" && segments[1] === "join") {
      if (method !== "POST") return methodNotAllowed(["POST"]);
      const guestToken = requireBearerToken(request);
      const body = await readJsonObject(request);
      const code = requireStringField(body, "code", "INVALID_ROOM_CODE");
      const displayName = requireStringField(body, "displayName", "INVALID_DISPLAY_NAME");
      const joined = await unwrap<Record<string, unknown>>(
        backend.mutation("rooms:joinRoom", { code, displayName, guestToken }),
      );
      if (joined.ok === false && typeof joined.code === "string") {
        throw mapBackendFailure({ ok: false, code: joined.code, message: joined.code });
      }
      return jsonResponse({
        roomId: joined.roomId,
        playerId: joined.playerId,
        code: joined.code,
        seatIndex: joined.seatIndex,
        eligibleFromCycle: joined.eligibleFromCycle,
      });
    }

    // /api/v1/rooms/{roomId}[/action]
    if (segments[0] === "rooms" && segments.length >= 2 && segments.length <= 3) {
      const roomId = decodeSegment(segments[1]!, "roomId");
      const action = segments[2];

      if (action === undefined) {
        if (method !== "GET") return methodNotAllowed(["GET"]);
        const guestToken = requireBearerToken(request);
        const [roomState, avatars] = await Promise.all([
          unwrap<Record<string, unknown>>(
            backend.query("rooms:getRoomState", { roomId, guestToken }),
          ),
          unwrap<Record<string, AvatarId>>(
            backend.query("avatars:forRoom", { roomId, guestToken }),
          ),
        ]);
        return jsonResponse({ ...roomState, avatars });
      }

      if (action === "heartbeat") {
        if (method !== "POST") return methodNotAllowed(["POST"]);
        const guestToken = requireBearerToken(request);
        const result = await unwrap<Record<string, unknown>>(
          backend.mutation("rooms:heartbeat", { roomId, guestToken }),
        );
        return jsonResponse(result);
      }

      if (action === "leave") {
        if (method !== "POST") return methodNotAllowed(["POST"]);
        const guestToken = requireBearerToken(request);
        await unwrap<null>(backend.mutation("rooms:leaveRoom", { roomId, guestToken }));
        return jsonResponse({ ok: true });
      }

      if (action === "close") {
        if (method !== "POST") return methodNotAllowed(["POST"]);
        const guestToken = requireBearerToken(request);
        await unwrap<null>(backend.mutation("rooms:closeRoom", { roomId, guestToken }));
        return jsonResponse({ ok: true });
      }

      if (action === "games") {
        if (method !== "POST") return methodNotAllowed(["POST"]);
        const guestToken = requireBearerToken(request);
        const body = await readJsonObject(request, { allowEmpty: true });
        let requestId: string;
        if (body.requestId === undefined) {
          requestId = crypto.randomUUID();
        } else if (
          typeof body.requestId === "string" &&
          body.requestId.trim().length > 0 &&
          body.requestId.length <= MAX_ID_LENGTH
        ) {
          requestId = body.requestId;
        } else {
          throw new ApiError(400, "REQUEST_ID_INVALID", API_ERROR_MESSAGES.REQUEST_ID_INVALID!);
        }
        const gameId = await unwrap<string>(
          backend.mutation("game:start", { roomId, requestId, guestToken }),
        );
        return jsonResponse({ gameId, requestId }, 201);
      }

      if (action === "game") {
        if (method !== "GET") return methodNotAllowed(["GET"]);
        const guestToken = requireBearerToken(request);
        const game = await unwrap<unknown>(backend.query("game:view", { roomId, guestToken }));
        return jsonResponse({ game });
      }

      if (action === "recap") {
        if (method !== "GET") return methodNotAllowed(["GET"]);
        const guestToken = requireBearerToken(request);
        const rounds = await unwrap<unknown[]>(backend.query("game:recap", { roomId, guestToken }));
        return jsonResponse({ rounds });
      }
    }

    // /api/v1/games/{gameId}/{bluffs|votes|advance}
    if (segments[0] === "games" && segments.length === 3) {
      const gameId = decodeSegment(segments[1]!, "gameId");
      const action = segments[2];

      if (action === "bluffs") {
        if (method !== "POST") return methodNotAllowed(["POST"]);
        const guestToken = requireBearerToken(request);
        const body = await readJsonObject(request);
        const round = body.round;
        if (typeof round !== "number" || !Number.isSafeInteger(round) || round < 1 || round > 6) {
          throw new ApiError(400, "INVALID_ROUND", API_ERROR_MESSAGES.INVALID_ROUND!);
        }
        const text = requireStringField(body, "text", "BLUFF_REQUIRED");
        await unwrap<null>(backend.mutation("game:submit", { gameId, round, text, guestToken }));
        return jsonResponse({ ok: true });
      }

      if (action === "votes") {
        if (method !== "POST") return methodNotAllowed(["POST"]);
        const guestToken = requireBearerToken(request);
        const body = await readJsonObject(request);
        const round = body.round;
        if (typeof round !== "number" || !Number.isSafeInteger(round) || round < 1 || round > 6) {
          throw new ApiError(400, "INVALID_ROUND", API_ERROR_MESSAGES.INVALID_ROUND!);
        }
        const optionId = requireStringField(body, "optionId", "OPTION_REQUIRED");
        if (!SAFE_ID_PATTERN.test(optionId)) {
          throw new ApiError(400, "INVALID_REQUEST", "Invalid optionId.");
        }
        await unwrap<null>(backend.mutation("game:vote", { gameId, round, optionId, guestToken }));
        return jsonResponse({ ok: true });
      }

      if (action === "advance") {
        if (method !== "POST") return methodNotAllowed(["POST"]);
        const guestToken = requireBearerToken(request);
        const body = await readJsonObject(request);
        const round = body.round;
        if (typeof round !== "number" || !Number.isSafeInteger(round) || round < 1 || round > 6) {
          throw new ApiError(400, "INVALID_ROUND", API_ERROR_MESSAGES.INVALID_ROUND!);
        }
        const phase = body.phase;
        if (typeof phase !== "string" || !VALID_PHASES.has(phase as GamePhase)) {
          throw new ApiError(400, "INVALID_PHASE", API_ERROR_MESSAGES.INVALID_PHASE!);
        }
        await unwrap<null>(backend.mutation("game:advance", { gameId, round, phase, guestToken }));
        return jsonResponse({ ok: true });
      }
    }

    return jsonResponse({ code: "NOT_FOUND", error: "Unknown API endpoint." }, 404);
  } catch (error) {
    if (error instanceof ApiError) {
      return jsonResponse(
        { code: error.code, error: error.message },
        error.status,
        error.extraHeaders,
      );
    }
    return jsonResponse(
      { code: "INTERNAL_ERROR", error: "The request could not be completed. Please try again." },
      500,
    );
  }
}
