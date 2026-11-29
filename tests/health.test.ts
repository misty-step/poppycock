import { afterEach, describe, expect, it, vi } from "vitest";
import versions from "../.release-please-manifest.json";
import { GET as legacyHealth } from "../app/health/route";
import { GET as apiHealth } from "../app/api/health/route";
import { healthIdentity, isHealthPath, resolveEnvironment, resolveRelease } from "../lib/health";

const version = versions["."];
const sha = "c635c11a0b3e4f5d6c7b8a9f0e1d2c3b4a5f6e7d";
const secret = "sk_live_private-canary-0123456789";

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
    expect(resolveEnvironment({ ENVIRONMENT: "qa", NODE_ENV: "production" })).toBe("qa");
    expect(resolveEnvironment({ NODE_ENV: "production" })).toBe("production");
    expect(resolveEnvironment({})).toBe("development");
    expect(resolveEnvironment({ SENTRY_ENVIRONMENT: "", APP_ENV: "bad value" })).toBe(
      "development",
    );
  });

  it("uses the source revision as release, else a non-deployment version label", () => {
    expect(resolveRelease(sha, "1.3.0")).toBe(sha);
    expect(resolveRelease("development", "1.3.0")).toBe("1.3.0+development");
    expect(resolveRelease(undefined, "1.3.0")).toBe("1.3.0+development");
    expect(resolveRelease("", "1.3.0")).toBe("1.3.0+development");
    expect(resolveRelease("not a sha; rm -rf", "1.3.0")).toBe("1.3.0+development");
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
