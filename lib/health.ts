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
  revision: string | undefined;
  environment: string;
  release: string;
  backend: "cloudflare-do" | "fiery-spaniel-734";
};

// A label, never a value dump: anything that is not a short plain token is
// ignored, so a misconfigured variable cannot leak through public health.
const LABEL = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/;
function label(value: string | undefined): string | undefined {
  return value !== undefined && LABEL.test(value) ? value : undefined;
}

// SENTRY_ENVIRONMENT is the deployed name (wrangler vars) and what alerts carry.
export function resolveEnvironment(env: HealthEnv): string {
  return (
    label(env.SENTRY_ENVIRONMENT) ??
    label(env.APP_ENV) ??
    label(env.ENVIRONMENT) ??
    label(env.NODE_ENV) ??
    "development"
  );
}

// Deployed builds carry the source SHA, which is also the Sentry release. An
// unlabelled local build still names its version without claiming a deployment.
export function resolveRelease(revision: string | undefined, version: string): string {
  const source = label(revision);
  return source && source !== "development" ? source : `${version}+development`;
}

export function healthIdentity(env: HealthEnv, version: string): HealthIdentity {
  const revision = env.POPPYCOCK_REVISION;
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
