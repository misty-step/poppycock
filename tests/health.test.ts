import { afterEach, describe, expect, it, vi } from "vitest";
import versions from "../.release-please-manifest.json";
import { GET as legacyHealth } from "../app/health/route";
import { GET as apiHealth } from "../app/api/health/route";
import {
  HEALTH_ENVIRONMENTS,
  healthIdentity,
  isHealthPath,
  resolveEnvironment,
  resolveRelease,
  resolveRevision,
} from "../lib/health";

const version = versions["."];
const sha = "c635c11a0b3e4f5d6c7b8a9f0e1d2c3b4a5f6e7d";
const secret = "sk_live_private-canary-0123456789";
const credentialUrl = "https://user:secret@example.com/repo";
const tokenEnvs = ["tok_verifier_canary_12345", "mysecretvalue"];

afterEach(() => vi.unstubAllEnvs());

describe.each([
  ["/health", legacyHealth],
  ["/api/health", apiHealth],
])("GET %s", (path, GET) => {
  it("returns 200 no-store JSON with status, environment and release", async () => {
    vi.stubEnv("POPPYCOCK_REVISION", sha);
    vi.stubEnv("SENTRY_ENVIRONMENT", "production");
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "/backend");
    const response = GET();
    expect(isHealthPath(path)).toBe(true);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      status: "ok",
      version,
      revision: sha,
      environment: "production",
      release: sha,
      backend: "cloudflare-do",
    });
  });

  it("keeps environment and release non-empty in an unlabelled local build", async () => {
    vi.stubEnv("POPPYCOCK_REVISION", "development");
    vi.stubEnv("SENTRY_ENVIRONMENT", undefined);
    vi.stubEnv("APP_ENV", undefined);
    vi.stubEnv("ENVIRONMENT", undefined);
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://fiery-spaniel-734.convex.cloud");
    const body = await GET().json();
    expect(body).toMatchObject({ status: "ok", version, revision: "development" });
    expect(body.environment).toBe("test");
    expect(body.release).toBe(`${version}+development`);
    expect(body.backend).toBe("fiery-spaniel-734");
  });

  it("never exposes credentials or an env dump", async () => {
    vi.stubEnv("POPPYCOCK_REVISION", sha);
    vi.stubEnv("SENTRY_DSN", `https://${secret}@sentry.invalid/1`);
    vi.stubEnv("POPPYCOCK_BACKEND_ADMIN_KEY", secret);
    vi.stubEnv("SENTRY_ENVIRONMENT", `https://${secret}@leak.invalid`);
    const text = await GET().text();
    expect(text).not.toContain(secret);
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(
      ["status", "version", "revision", "environment", "release", "backend"].sort(),
    );
  });

  it("never reflects a credential-bearing POPPYCOCK_REVISION", async () => {
    vi.stubEnv("POPPYCOCK_REVISION", credentialUrl);
    const response = GET();
    expect(response.status).toBe(200);
    const text = await response.text();
    for (const fragment of [credentialUrl, "user:secret", "secret", "example.com", "https:"])
      expect(text).not.toContain(fragment);
    const body = JSON.parse(text);
    expect(body.revision).toBe("development");
    expect(body.release).toBe(`${version}+development`);
  });

  it.each(tokenEnvs)("never reflects a token-shaped APP_ENV (%s)", async (token) => {
    vi.stubEnv("POPPYCOCK_REVISION", sha);
    vi.stubEnv("SENTRY_ENVIRONMENT", undefined);
    vi.stubEnv("APP_ENV", token);
    vi.stubEnv("ENVIRONMENT", undefined);
    vi.stubEnv("NODE_ENV", "production");
    const response = GET();
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(token);
    expect(text.toLowerCase()).not.toContain(token.toLowerCase());
    expect(JSON.parse(text).environment).toBe("development");
  });
});

describe("shared health identity", () => {
  it("serves byte-identical payloads on both paths", async () => {
    vi.stubEnv("POPPYCOCK_REVISION", sha);
    expect(await apiHealth().text()).toBe(await legacyHealth().text());
  });

  it("only treats the two health paths as health", () => {
    expect(["/health", "/api/health"].every(isHealthPath)).toBe(true);
    expect(["/", "/healthz", "/api/health/", "/api", "/backend/health"].some(isHealthPath)).toBe(
      false,
    );
  });

  it("resolves environment in order and falls back to development", () => {
    expect(resolveEnvironment({ SENTRY_ENVIRONMENT: "preview", APP_ENV: "staging" })).toBe(
      "preview",
    );
    expect(resolveEnvironment({ APP_ENV: "staging", NODE_ENV: "production" })).toBe("staging");
    expect(resolveEnvironment({ ENVIRONMENT: "local", NODE_ENV: "production" })).toBe("local");
    expect(resolveEnvironment({ NODE_ENV: "production" })).toBe("production");
    expect(resolveEnvironment({})).toBe("development");
    expect(resolveEnvironment({ SENTRY_ENVIRONMENT: "", APP_ENV: "bad value" })).toBe(
      "development",
    );
  });

  it("reports only allowlisted environment labels", () => {
    expect(HEALTH_ENVIRONMENTS).toEqual([
      "production",
      "preview",
      "staging",
      "development",
      "test",
      "local",
    ]);
    for (const name of HEALTH_ENVIRONMENTS)
      expect(resolveEnvironment({ APP_ENV: name })).toBe(name);
    expect(resolveEnvironment({ APP_ENV: "  Production " })).toBe("production");
    expect(resolveEnvironment({ APP_ENV: "PROD" })).toBe("production");
    expect(resolveEnvironment({ APP_ENV: "dev" })).toBe("development");
    // The first configured value decides; an unknown one is never echoed and
    // never replaced by a lower-precedence guess such as NODE_ENV.
    expect(resolveEnvironment({ ENVIRONMENT: "qa", NODE_ENV: "production" })).toBe("development");
    expect(resolveEnvironment({ APP_ENV: tokenEnvs[0], NODE_ENV: "production" })).toBe(
      "development",
    );
    expect(resolveEnvironment({ SENTRY_ENVIRONMENT: " ", APP_ENV: "preview" })).toBe("preview");
    for (const value of [
      ...tokenEnvs,
      "qa",
      "verifier-local",
      "constructor",
      "__proto__",
      "toString",
      credentialUrl,
      secret,
      "pro duction",
    ])
      expect(resolveEnvironment({ APP_ENV: value })).toBe("development");
  });

  it("accepts only a commit SHA or release tag as revision", () => {
    expect(resolveRevision(sha)).toBe(sha);
    expect(resolveRevision(sha.toUpperCase())).toBe(sha);
    expect(resolveRevision("c635c11")).toBe("c635c11");
    expect(resolveRevision("v1.3.0")).toBe("v1.3.0");
    expect(resolveRevision("1.3.0-rc.1")).toBe("1.3.0-rc.1");
    expect(resolveRevision("1.3.0+build.7")).toBe("1.3.0+build.7");
    for (const value of [
      undefined,
      "",
      "development",
      credentialUrl,
      "user:secret@example.com",
      "c635c1",
      `${sha}0`,
      "refs/tags/v1.3.0",
      "v1.3.0:secret",
      "v1.3.0+user@host",
      "v1.3",
      ...tokenEnvs,
      secret,
    ])
      expect(resolveRevision(value)).toBe("development");
  });

  it("uses the source revision as release, else a non-deployment version label", () => {
    expect(resolveRelease(sha, "1.3.0")).toBe(sha);
    expect(resolveRelease("development", "1.3.0")).toBe("1.3.0+development");
    expect(resolveRelease(undefined, "1.3.0")).toBe("1.3.0+development");
    expect(resolveRelease("", "1.3.0")).toBe("1.3.0+development");
    expect(resolveRelease("not a sha; rm -rf", "1.3.0")).toBe("1.3.0+development");
    expect(resolveRelease(credentialUrl, "1.3.0")).toBe("1.3.0+development");
    expect(resolveRelease("mysecretvalue", "1.3.0")).toBe("1.3.0+development");
    expect(resolveRelease("v1.3.0", "1.3.0")).toBe("v1.3.0");
  });

  it("keeps the existing legacy fields", () => {
    expect(healthIdentity({ POPPYCOCK_REVISION: sha }, "9.9.9")).toMatchObject({
      status: "ok",
      version: "9.9.9",
      revision: sha,
      backend: "fiery-spaniel-734",
    });
  });
});
