import versions from "../.release-please-manifest.json";
import { BACKEND_BASE_PATH } from "./backend-url";

// Both public health paths share one payload and one response shape. The
// Cloudflare Worker layers backend readiness on top of exactly this identity.
export const HEALTH_PATHS: readonly string[] = ["/health", "/api/health"];

export function isHealthPath(pathname: string): boolean {
  return HEALTH_PATHS.includes(pathname);
}

export const HEALTH_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
} as const;

type HealthEnv = Record<string, string | undefined>;

export type HealthIdentity = {
  status: "ok";
  version: string;
  revision: string;
  environment: HealthEnvironment;
  release: string;
  backend: "cloudflare-do" | "fiery-spaniel-734";
};

// Public health is unauthenticated, so every env-derived field is validated
// against a strict format or allowlist. Nothing else is ever echoed: a
// misconfigured variable (a URL with credentials, a token) degrades to the
// documented development fallback instead of leaking.

// The revision is a git commit SHA (7-40 hex, lowercased) or a release tag
// such as `v1.3.0` / `1.3.0-rc.1`. No URLs, colons, slashes or at-signs.
const COMMIT_SHA = /^[0-9a-fA-F]{7,40}$/;
const RELEASE_TAG = /^v?[0-9]+\.[0-9]+\.[0-9]+([+-][0-9A-Za-z.-]+)?$/;
export const DEVELOPMENT_REVISION = "development";

export function resolveRevision(value: string | undefined): string {
  const candidate = value?.trim() ?? "";
  if (COMMIT_SHA.test(candidate)) return candidate.toLowerCase();
  if (RELEASE_TAG.test(candidate)) return candidate;
  return DEVELOPMENT_REVISION;
}

// The only environment labels health may report. Aliases normalize common
// spellings; anything else is not a label and is ignored.
export const HEALTH_ENVIRONMENTS = [
  "production",
  "preview",
  "staging",
  "development",
  "test",
  "local",
] as const;
export type HealthEnvironment = (typeof HEALTH_ENVIRONMENTS)[number];
const ENVIRONMENT_ALIASES: Record<string, HealthEnvironment> = {
  prod: "production",
  dev: "development",
};

function environmentLabel(value: string | undefined): HealthEnvironment | undefined {
  const key = value?.trim().toLowerCase() ?? "";
  if ((HEALTH_ENVIRONMENTS as readonly string[]).includes(key)) return key as HealthEnvironment;
  return ENVIRONMENT_ALIASES[key];
}

// SENTRY_ENVIRONMENT is the deployed name (wrangler vars) and what alerts carry.
// The first allowlisted value in precedence order wins; unknown values are
// skipped, and with no allowlisted value the environment is "development".
export function resolveEnvironment(env: HealthEnv): HealthEnvironment {
  return (
    environmentLabel(env.SENTRY_ENVIRONMENT) ??
    environmentLabel(env.APP_ENV) ??
    environmentLabel(env.ENVIRONMENT) ??
    environmentLabel(env.NODE_ENV) ??
    "development"
  );
}

// Deployed builds carry the source SHA, which is also the Sentry release. An
// unlabelled local build still names its version without claiming a deployment.
// `version` is the trusted release-please manifest, never an env value.
export function resolveRelease(revision: string | undefined, version: string): string {
  const source = resolveRevision(revision);
  return source !== DEVELOPMENT_REVISION ? source : `${version}+development`;
}

export function healthIdentity(env: HealthEnv, version: string): HealthIdentity {
  const revision = resolveRevision(env.POPPYCOCK_REVISION);
  return {
    status: "ok",
    version,
    revision,
    environment: resolveEnvironment(env),
    release: resolveRelease(revision, version),
    backend:
      env.NEXT_PUBLIC_CONVEX_URL === BACKEND_BASE_PATH ? "cloudflare-do" : "fiery-spaniel-734",
  };
}

export function healthResponse(body: object | null, status = 200): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: HEALTH_HEADERS,
  });
}

// The one handler behind GET /health and GET /api/health. Reads are literal so
// Next inlines build identity (next.config env) and resolves the deployed
// environment from the runtime (Worker vars) on every request.
export function healthGET(): Response {
  return healthResponse(
    healthIdentity(
      {
        POPPYCOCK_REVISION: process.env.POPPYCOCK_REVISION,
        NEXT_PUBLIC_CONVEX_URL: process.env.NEXT_PUBLIC_CONVEX_URL,
        SENTRY_ENVIRONMENT: process.env.SENTRY_ENVIRONMENT,
        APP_ENV: process.env.APP_ENV,
        ENVIRONMENT: process.env.ENVIRONMENT,
        NODE_ENV: process.env.NODE_ENV,
      },
      versions["."],
    ),
  );
}
