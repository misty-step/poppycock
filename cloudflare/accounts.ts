import { betterAuth, type BetterAuthOptions } from "better-auth";
import { emailOTP } from "better-auth/plugins/email-otp";
import { passkey } from "@better-auth/passkey";

export interface AccountBindings {
  AUTH_DB?: BetterAuthOptions["database"];
  AUTH_MAIL?: {
    send(message: { from: string; to: string; subject: string; text: string }): Promise<unknown>;
  };
  AUTH_FROM?: string;
  BETTER_AUTH_URL?: string;
  BETTER_AUTH_SECRET?: string;
}

// No guest signing key, player ID, or room authority crosses this boundary.
export function accountOptions(env: AccountBindings) {
  const { AUTH_DB, AUTH_MAIL, AUTH_FROM, BETTER_AUTH_URL, BETTER_AUTH_SECRET } = env;
  if (
    !AUTH_DB ||
    !AUTH_MAIL ||
    !AUTH_FROM ||
    !BETTER_AUTH_SECRET ||
    BETTER_AUTH_SECRET.length < 32 ||
    !BETTER_AUTH_URL ||
    !URL.canParse(BETTER_AUTH_URL)
  )
    return null;
  const url = new URL(BETTER_AUTH_URL);
  if (url.origin !== BETTER_AUTH_URL || (url.protocol !== "https:" && url.hostname !== "localhost"))
    return null;
  return {
    appName: "Poppycock",
    database: AUTH_DB,
    baseURL: url.origin,
    secret: BETTER_AUTH_SECRET,
    advanced: {
      cookiePrefix: "poppycock-account",
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    rateLimit: { enabled: true, storage: "database" },
    plugins: [
      emailOTP({
        storeOTP: "hashed",
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== "sign-in") throw new Error("Unsupported email type");
          await AUTH_MAIL.send({
            from: AUTH_FROM,
            to: email,
            subject: "Your Poppycock sign-in code",
            text:
              "Enter " +
              otp +
              " to sign in to Poppycock. This code expires in five minutes. If you didn’t ask for it, ignore this email.",
          });
        },
      }),
      passkey({
        rpName: "Poppycock",
        rpID: url.hostname,
        origin: url.origin,
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
      }),
    ],
  } satisfies BetterAuthOptions;
}

export const ACCOUNT_ROUTES = [
  "get-session",
  "sign-out",
  "update-user",
  "email-otp/send-verification-otp",
  "sign-in/email-otp",
  "passkey/generate-register-options",
  "passkey/verify-registration",
  "passkey/generate-authenticate-options",
  "passkey/verify-authentication",
] as const;

const routes = new Set<string>(ACCOUNT_ROUTES);

const tables = ["user", "session", "account", "verification", "passkey", "rateLimit"];
const schemaQuery =
  "select count(*) as n from sqlite_master where type = 'table' and name in (" +
  tables.map((name) => `'${name}'`).join(", ") +
  ")";
type SchemaProbe = {
  prepare(sql: string): { first?(): Promise<unknown>; get?(): unknown };
};

// "off": this installation has no account bindings. "unavailable": bindings are
// present but the account database cannot serve sign-in. Guest play never waits on it.
export async function signInStatus(env: AccountBindings): Promise<"off" | "ready" | "unavailable"> {
  const config = accountOptions(env);
  if (!config) return "off";
  try {
    const statement = (config.database as SchemaProbe).prepare(schemaQuery);
    const row = (await (statement.first?.() ?? statement.get?.())) as { n?: number } | null;
    return Number(row?.n) === tables.length ? "ready" : "unavailable";
  } catch {
    return "unavailable";
  }
}

export async function accountRequest(request: Request, env: AccountBindings) {
  const config = accountOptions(env);
  const route = new URL(request.url).pathname.slice("/api/auth/".length);
  if (route === "status")
    return Response.json(
      { enabled: (await signInStatus(env)) === "ready" },
      { headers: { "Cache-Control": "no-store" } },
    );
  if (!config || !routes.has(route)) return new Response(null, { status: 404 });
  if (request.method !== "GET" && request.headers.get("Origin") !== config.baseURL)
    return new Response(null, { status: 403 });
  return betterAuth(config).handler(request);
}
