import versions from "../.release-please-manifest.json";
import { AVATAR_IDS } from "./avatars";
import { DISCOVERY_LINKS, HEALTH_ENVIRONMENTS } from "./health";

export const OPENAPI_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-cache",
} as const;

const ERROR_RESPONSE_REF = {
  "application/json": {
    schema: { $ref: "#/components/schemas/ErrorResponse" },
  },
} as const;

const NO_STORE_HEADER = {
  "Cache-Control": {
    description: "Always `no-store` for dynamic API responses.",
    schema: { type: "string", enum: ["no-store"] },
  },
} as const;

const UNAUTHENTICATED_RESPONSE = {
  description: "Missing, malformed, expired, or invalid guest Bearer token.",
  headers: {
    ...NO_STORE_HEADER,
    "WWW-Authenticate": {
      description: 'Bearer authentication challenge (`Bearer realm="poppycock"`).',
      schema: { type: "string" },
    },
  },
  content: ERROR_RESPONSE_REF,
} as const;

const BACKEND_UNAVAILABLE_RESPONSE = {
  description:
    "Backend temporarily unavailable or read-only for maintenance (`BACKEND_UNAVAILABLE`). Retry after health recovers.",
  headers: NO_STORE_HEADER,
  content: ERROR_RESPONSE_REF,
} as const;

const JSON_REQUEST_ERRORS = {
  "400": {
    description: "Malformed JSON, invalid identifier, or domain validation failure.",
    headers: NO_STORE_HEADER,
    content: ERROR_RESPONSE_REF,
  },
  "413": {
    description: "Request body exceeds the 16 KiB limit (`REQUEST_TOO_LARGE`).",
    headers: NO_STORE_HEADER,
    content: ERROR_RESPONSE_REF,
  },
  "415": {
    description: "Request with a body omitted `Content-Type: application/json` (`JSON_REQUIRED`).",
    headers: NO_STORE_HEADER,
    content: ERROR_RESPONSE_REF,
  },
} as const;

const METHOD_NOT_ALLOWED_RESPONSE = {
  description: "Unsupported HTTP method for this route.",
} as const;

const ACCOUNT_ERROR_CONTENT = {
  "application/json": {
    schema: { $ref: "#/components/schemas/AccountErrorResponse" },
  },
} as const;

const ACCOUNT_BAD_REQUEST_RESPONSE = {
  description:
    "Invalid request payload, expired/incorrect OTP, or missing/invalid WebAuthn challenge.",
  content: ACCOUNT_ERROR_CONTENT,
} as const;

const ACCOUNT_UNAUTHORIZED_RESPONSE = {
  description: "Missing, expired, or invalid optional account session cookie.",
  content: ACCOUNT_ERROR_CONTENT,
} as const;

const ACCOUNT_ORIGIN_FORBIDDEN_RESPONSE = {
  description:
    "Missing or cross-origin `Origin` header on a non-GET `/api/auth/*` request (empty body).",
} as const;

const ACCOUNT_DISABLED_RESPONSE = {
  description:
    "Optional accounts are disabled on this deployment (`GET /api/auth/status` returns `{ enabled: false }`) or route is not enabled (empty body).",
} as const;

const ACCOUNT_RATE_LIMIT_RESPONSE = {
  description: "Too many account requests from this client; retry later.",
  content: ACCOUNT_ERROR_CONTENT,
} as const;

const HEALTH_RESPONSES = {
  "200": {
    description: "Service is healthy and ready to serve requests.",
    headers: NO_STORE_HEADER,
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/HealthResponse" },
      },
    },
  },
  "405": METHOD_NOT_ALLOWED_RESPONSE,
  "503": {
    description: "Cloudflare Durable Object backend is unavailable or writes are frozen.",
    headers: NO_STORE_HEADER,
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/HealthUnavailableResponse" },
      },
    },
  },
} as const;

const ROOM_ID_PARAM = {
  name: "roomId",
  in: "path",
  required: true,
  description:
    "Opaque table/room ID returned by `POST /api/v1/rooms` or `POST /api/v1/rooms/join`.",
  schema: { type: "string", minLength: 1, maxLength: 128 },
} as const;

const GAME_ID_PARAM = {
  name: "gameId",
  in: "path",
  required: true,
  description: "Opaque game ID returned by `POST /api/v1/rooms/{roomId}/games`.",
  schema: { type: "string", minLength: 1, maxLength: 128 },
} as const;

export function buildOpenApiSpec() {
  const version = versions["."];

  return {
    openapi: "3.1.0",
    info: {
      title: "Poppycock API",
      version,
      summary:
        "Headless-by-Default JSON API for Poppycock, Misty Step's multiplayer bluffing party game.",
      description: [
        "Poppycock is an untimed 3–12 player, 6-round bluffing party game powered by Parlor.",
        "Play over HTTP JSON with a separate guest session and cookie jar per player:",
        "acquire a guest Bearer token via `POST /api/guest` (sending a matching `Origin` header and persisting the signed HttpOnly continuity cookie),",
        "create or join a room, optionally choose an avatar, start a 6-round game, submit bluffs, lock votes, advance rounds, and read scores and round recaps.",
        "",
        "Anti-spoiler guarantees are enforced server-side: before reveal, `truth`, `source`, option `authors`, `voters`, and pending round points are never returned,",
        "and voting options use normalized lowercase text so casing cannot betray the truth. Keep predictions on the device. Never send them to the API.",
      ].join("\n"),
      contact: {
        name: "Misty Step",
        url: "https://poppycock.mistystep.io",
      },
      license: {
        name: "MIT",
        identifier: "MIT",
      },
    },
    servers: [
      {
        url: "https://poppycock.mistystep.io",
        description: "Production (use http://localhost:3210 when running pnpm dev locally)",
      },
    ],
    tags: [
      { name: "Discovery", description: "Health, OpenAPI specification, and LLM agent guide." },
      {
        name: "Guest Session",
        description: "Zero-friction guest token issuance and continuity cookie renewal.",
      },
      {
        name: "Rooms",
        description: "Create, join, inspect, heartbeat, leave, and close shared tables.",
      },
      {
        name: "Gameplay",
        description:
          "Start 6-round games, submit bluffs, cast votes, advance phases, and inspect recaps.",
      },
      { name: "Avatars", description: "Public character catalog and player avatar selection." },
      { name: "Accounts", description: "Optional email-OTP and passkey account availability." },
    ],
    paths: {
      "/api/health": {
        get: {
          operationId: "getApiHealth",
          tags: ["Discovery"],
          summary: "Check service health and API discovery links",
          description:
            "Returns runtime health, release version/revision metadata, active backend mode, optional sign-in readiness (on Cloudflare Worker), and links to `/openapi.json` and `/llms.txt`.",
          security: [],
          responses: HEALTH_RESPONSES,
        },
      },
      "/health": {
        get: {
          operationId: "getHealth",
          tags: ["Discovery"],
          summary: "Check service health (alias for /api/health)",
          description: "Returns the byte-identical health payload as `GET /api/health`.",
          security: [],
          responses: HEALTH_RESPONSES,
        },
      },
      "/openapi.json": {
        get: {
          operationId: "getOpenApiSpec",
          tags: ["Discovery"],
          summary: "Fetch this OpenAPI 3.1.0 specification",
          description: "Returns the machine-readable OpenAPI 3.1.0 JSON contract for Poppycock.",
          security: [],
          responses: {
            "200": {
              description: "OpenAPI 3.1.0 specification document.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["openapi", "info", "paths"],
                    properties: {
                      openapi: { type: "string", const: "3.1.0" },
                      info: { type: "object" },
                      paths: { type: "object" },
                    },
                  },
                },
              },
            },
            "405": METHOD_NOT_ALLOWED_RESPONSE,
          },
        },
      },
      "/llms.txt": {
        get: {
          operationId: "getLlmsGuide",
          tags: ["Discovery"],
          summary: "Fetch the plain-text agent guide",
          description:
            "Returns a concise `text/plain; charset=utf-8` guide with exact curl commands to authenticate as guests, create/join a room, play rounds, and read scores.",
          security: [],
          responses: {
            "200": {
              description: "Plain-text agent workflow guide.",
              content: {
                "text/plain": {
                  schema: { type: "string" },
                },
              },
            },
            "405": METHOD_NOT_ALLOWED_RESPONSE,
          },
        },
      },
      "/api/auth/status": {
        get: {
          operationId: "getAuthStatus",
          tags: ["Accounts"],
          summary: "Check whether optional account sign-in is enabled",
          description:
            "Reports whether optional Better Auth email-OTP and passkey accounts are active on this deployment. Guest gameplay never requires an account.",
          security: [],
          responses: {
            "200": {
              description: "Optional account availability status.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/AuthStatusResponse" },
                },
              },
            },
            "405": METHOD_NOT_ALLOWED_RESPONSE,
          },
        },
      },
      "/api/auth/get-session": {
        get: {
          operationId: "getAccountSession",
          tags: ["Accounts"],
          summary: "Get the current optional account session",
          description:
            "Returns the active Better Auth `{ session, user }` for the presented account session cookie, or JSON `null` when unauthenticated. Returns `404` when optional accounts are disabled.",
          security: [{}, { AccountSessionCookie: [] }],
          responses: {
            "200": {
              description: "Active account session and user, or `null` if not signed in.",
              content: {
                "application/json": {
                  schema: {
                    oneOf: [
                      { $ref: "#/components/schemas/AccountSessionResponse" },
                      { type: "null" },
                    ],
                  },
                },
              },
            },
            "404": ACCOUNT_DISABLED_RESPONSE,
            "405": METHOD_NOT_ALLOWED_RESPONSE,
            "429": ACCOUNT_RATE_LIMIT_RESPONSE,
          },
        },
      },
      "/api/auth/sign-out": {
        post: {
          operationId: "signOutAccount",
          tags: ["Accounts"],
          summary: "Sign out of the optional account session",
          description:
            "Revokes the current Better Auth account session (if present) and clears the session cookies. Requires a matching same-origin `Origin` header. Guest gameplay sessions are unaffected.",
          security: [{}, { AccountSessionCookie: [] }],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  additionalProperties: false,
                  properties: {},
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Account session ended and session cookies cleared.",
              headers: {
                "Set-Cookie": {
                  description: "Clears `poppycock-account` session cookies.",
                  schema: { type: "string" },
                },
              },
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/AccountSuccessResponse" },
                },
              },
            },
            "403": ACCOUNT_ORIGIN_FORBIDDEN_RESPONSE,
            "404": ACCOUNT_DISABLED_RESPONSE,
            "405": METHOD_NOT_ALLOWED_RESPONSE,
            "429": ACCOUNT_RATE_LIMIT_RESPONSE,
          },
        },
      },
      "/api/auth/update-user": {
        post: {
          operationId: "updateAccountUser",
          tags: ["Accounts"],
          summary: "Update the signed-in account profile",
          description:
            "Updates optional profile fields (`name`, `image`) on the currently authenticated Better Auth account. Requires an active account session cookie and a same-origin `Origin` header.",
          security: [{ AccountSessionCookie: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/UpdateAccountUserRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Account profile updated.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/AccountStatusUpdateResponse" },
                },
              },
            },
            "400": ACCOUNT_BAD_REQUEST_RESPONSE,
            "401": ACCOUNT_UNAUTHORIZED_RESPONSE,
            "403": ACCOUNT_ORIGIN_FORBIDDEN_RESPONSE,
            "404": ACCOUNT_DISABLED_RESPONSE,
            "405": METHOD_NOT_ALLOWED_RESPONSE,
            "429": ACCOUNT_RATE_LIMIT_RESPONSE,
          },
        },
      },
      "/api/auth/email-otp/send-verification-otp": {
        post: {
          operationId: "sendAccountEmailOtp",
          tags: ["Accounts"],
          summary: "Send a 6-digit single-use sign-in code by email",
          description:
            'Sends a 6-digit sign-in OTP valid for 5 minutes to the given email address (only `type: "sign-in"` is enabled). Requires a same-origin `Origin` header.',
          security: [],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/SendEmailOtpRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Verification OTP dispatched.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/AccountSuccessResponse" },
                },
              },
            },
            "400": ACCOUNT_BAD_REQUEST_RESPONSE,
            "403": ACCOUNT_ORIGIN_FORBIDDEN_RESPONSE,
            "404": ACCOUNT_DISABLED_RESPONSE,
            "405": METHOD_NOT_ALLOWED_RESPONSE,
            "429": ACCOUNT_RATE_LIMIT_RESPONSE,
          },
        },
      },
      "/api/auth/sign-in/email-otp": {
        post: {
          operationId: "signInWithEmailOtp",
          tags: ["Accounts"],
          summary: "Sign in with an email address and 6-digit OTP",
          description:
            "Verifies a single-use 6-digit email OTP, creates an account session, sets the HttpOnly `__Secure-poppycock-account.session_token` cookie, and returns `{ token, user }`. Requires a same-origin `Origin` header.",
          security: [],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/SignInEmailOtpRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Authenticated with email OTP and account session cookie set.",
              headers: {
                "Set-Cookie": {
                  description:
                    "Sets signed HttpOnly `__Secure-poppycock-account.session_token` (or `poppycock-account.session_token` on local HTTP).",
                  schema: { type: "string" },
                },
              },
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/SignInEmailOtpResponse" },
                },
              },
            },
            "400": ACCOUNT_BAD_REQUEST_RESPONSE,
            "403": ACCOUNT_ORIGIN_FORBIDDEN_RESPONSE,
            "404": ACCOUNT_DISABLED_RESPONSE,
            "405": METHOD_NOT_ALLOWED_RESPONSE,
            "429": ACCOUNT_RATE_LIMIT_RESPONSE,
          },
        },
      },
      "/api/auth/passkey/generate-register-options": {
        get: {
          operationId: "generatePasskeyRegisterOptions",
          tags: ["Accounts"],
          summary: "Generate WebAuthn passkey registration options",
          description:
            "Generates WebAuthn `PublicKeyCredentialCreationOptions` for registering a resident passkey on the signed-in account and sets a 5-minute signed HttpOnly passkey challenge cookie.",
          security: [{ AccountSessionCookie: [] }],
          parameters: [
            {
              name: "name",
              in: "query",
              required: false,
              description: "Optional human-readable label for the passkey.",
              schema: { type: "string", minLength: 1, maxLength: 128 },
            },
            {
              name: "authenticatorAttachment",
              in: "query",
              required: false,
              description: "Optional authenticator attachment preference.",
              schema: { type: "string", enum: ["platform", "cross-platform"] },
            },
          ],
          responses: {
            "200": {
              description: "WebAuthn passkey registration options and challenge cookie.",
              headers: {
                "Set-Cookie": {
                  description:
                    "Sets 5-minute HttpOnly `__Secure-poppycock-account.better-auth-passkey` challenge cookie.",
                  schema: { type: "string" },
                },
              },
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/PasskeyRegistrationOptions" },
                },
              },
            },
            "401": ACCOUNT_UNAUTHORIZED_RESPONSE,
            "404": ACCOUNT_DISABLED_RESPONSE,
            "405": METHOD_NOT_ALLOWED_RESPONSE,
            "429": ACCOUNT_RATE_LIMIT_RESPONSE,
          },
        },
      },
      "/api/auth/passkey/verify-registration": {
        post: {
          operationId: "verifyPasskeyRegistration",
          tags: ["Accounts"],
          summary: "Verify a WebAuthn passkey registration response",
          description:
            "Verifies the browser WebAuthn attestation response against the active passkey challenge cookie and saves the passkey to the signed-in account. Requires both session and challenge cookies plus a same-origin `Origin` header.",
          security: [{ AccountSessionCookie: [], PasskeyChallengeCookie: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/VerifyPasskeyRegistrationRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Passkey verified and registered on the account.",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/PasskeyRegistrationResponse" },
                },
              },
            },
            "400": ACCOUNT_BAD_REQUEST_RESPONSE,
            "401": ACCOUNT_UNAUTHORIZED_RESPONSE,
            "403": ACCOUNT_ORIGIN_FORBIDDEN_RESPONSE,
            "404": ACCOUNT_DISABLED_RESPONSE,
            "405": METHOD_NOT_ALLOWED_RESPONSE,
            "429": ACCOUNT_RATE_LIMIT_RESPONSE,
          },
        },
      },
      "/api/auth/passkey/generate-authenticate-options": {
        get: {
          operationId: "generatePasskeyAuthenticateOptions",
          tags: ["Accounts"],
          summary: "Generate WebAuthn passkey sign-in options",
          description:
            "Generates WebAuthn `PublicKeyCredentialRequestOptions` for passkey sign-in and sets a 5-minute signed HttpOnly passkey challenge cookie.",
          security: [],
          responses: {
            "200": {
              description: "WebAuthn passkey authentication options and challenge cookie.",
              headers: {
                "Set-Cookie": {
                  description:
                    "Sets 5-minute HttpOnly `__Secure-poppycock-account.better-auth-passkey` challenge cookie.",
                  schema: { type: "string" },
                },
              },
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/PasskeyAuthenticationOptions" },
                },
              },
            },
            "404": ACCOUNT_DISABLED_RESPONSE,
            "405": METHOD_NOT_ALLOWED_RESPONSE,
            "429": ACCOUNT_RATE_LIMIT_RESPONSE,
          },
        },
      },
      "/api/auth/passkey/verify-authentication": {
        post: {
          operationId: "verifyPasskeyAuthentication",
          tags: ["Accounts"],
          summary: "Verify a WebAuthn passkey assertion and sign in",
          description:
            "Verifies the browser WebAuthn assertion against the active passkey challenge cookie, sets the HttpOnly account session cookie, and returns `{ session, user }`. Requires the passkey challenge cookie and a same-origin `Origin` header.",
          security: [{ PasskeyChallengeCookie: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/VerifyPasskeyAuthenticationRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Passkey verified and account session established.",
              headers: {
                "Set-Cookie": {
                  description:
                    "Sets signed HttpOnly `__Secure-poppycock-account.session_token` (or `poppycock-account.session_token` on local HTTP).",
                  schema: { type: "string" },
                },
              },
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/AccountSessionResponse" },
                },
              },
            },
            "400": ACCOUNT_BAD_REQUEST_RESPONSE,
            "403": ACCOUNT_ORIGIN_FORBIDDEN_RESPONSE,
            "404": ACCOUNT_DISABLED_RESPONSE,
            "405": METHOD_NOT_ALLOWED_RESPONSE,
            "429": ACCOUNT_RATE_LIMIT_RESPONSE,
          },
        },
      },
      "/api/guest": {
        post: {
          operationId: "issueGuestSession",
          tags: ["Guest Session"],
          summary: "Acquire or refresh a signed guest Bearer token",
          description: [
            "Issues a 15-minute signed Parlor guest access token (`{ token, expiresAt }`) and sets a 30-day HMAC-signed HttpOnly continuity cookie",
            "(`__Host-poppycock-continuity` with `Secure` in production, `poppycock-continuity` locally).",
            "",
            "Requires an exact same-origin `Origin` header matching the server origin (e.g. `Origin: https://poppycock.mistystep.io` or `Origin: http://localhost:3210`).",
            'Send `{ "mode": "acquire" }` (or an empty body) for a new guest, or send the continuity cookie with `{ "mode": "refresh" }` to renew the same guest identity.',
          ].join("\n"),
          security: [{}, { GuestContinuityCookie: [] }],
          parameters: [
            {
              name: "Origin",
              in: "header",
              required: true,
              description:
                "Exact request origin matching the server (e.g. `https://poppycock.mistystep.io` or `http://localhost:3210`).",
              schema: { type: "string", format: "uri" },
              example: "https://poppycock.mistystep.io",
            },
          ],
          requestBody: {
            required: false,
            description:
              'Optional acquire/refresh parameters. An empty body defaults to `{ "mode": "acquire" }`.',
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/GuestSessionRequest" },
                examples: {
                  acquire: {
                    summary: "Acquire a guest session",
                    value: { mode: "acquire" },
                  },
                  refresh: {
                    summary: "Refresh an existing guest session using the continuity cookie",
                    value: { mode: "refresh" },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Signed guest Bearer token issued and continuity cookie set.",
              headers: {
                ...NO_STORE_HEADER,
                Vary: {
                  description: "Always `Origin, Cookie`.",
                  schema: { type: "string", enum: ["Origin, Cookie"] },
                },
                "Set-Cookie": {
                  description:
                    "HttpOnly SameSite=Lax continuity cookie (`__Host-poppycock-continuity` in production; `poppycock-continuity` locally).",
                  schema: { type: "string" },
                },
              },
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/GuestSessionResponse" },
                },
              },
            },
            "400": {
              description: "Malformed JSON or unexpected fields (`INVALID_GUEST_REQUEST`).",
              headers: {
                ...NO_STORE_HEADER,
                Vary: { schema: { type: "string" } },
              },
              content: ERROR_RESPONSE_REF,
            },
            "401": {
              description:
                "Continuity cookie missing on refresh (`GUEST_CONTINUITY_REQUIRED`) or tampered/expired (`GUEST_CONTINUITY_INVALID`).",
              headers: {
                ...NO_STORE_HEADER,
                Vary: { schema: { type: "string" } },
              },
              content: ERROR_RESPONSE_REF,
            },
            "403": {
              description: "Missing or cross-origin `Origin` header (`SAME_ORIGIN_REQUIRED`).",
              headers: {
                ...NO_STORE_HEADER,
                Vary: { schema: { type: "string" } },
              },
              content: ERROR_RESPONSE_REF,
            },
            "405": {
              description: "Non-POST request (`METHOD_NOT_ALLOWED`).",
              headers: {
                ...NO_STORE_HEADER,
                Allow: { schema: { type: "string", enum: ["POST"] } },
              },
              content: ERROR_RESPONSE_REF,
            },
            "413": {
              description: "Request body exceeds 8 KiB (`GUEST_REQUEST_TOO_LARGE`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "415": {
              description: "Non-JSON content type with a body (`JSON_REQUIRED`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": {
              description:
                "Guest signing keys not configured (`GUEST_ISSUER_UNCONFIGURED`) or transient failure (`GUEST_ISSUER_UNAVAILABLE`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
          },
        },
      },
      "/api/v1/avatars": {
        get: {
          operationId: "listAvatars",
          tags: ["Avatars"],
          summary: "List all available character avatars",
          description: "Returns the 48 Poppycock character portrait IDs and display names.",
          security: [],
          responses: {
            "200": {
              description: "Catalog of available avatar IDs and names.",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/AvatarCatalogResponse" },
                },
              },
            },
            "405": {
              description: "Non-GET request (`METHOD_NOT_ALLOWED`).",
              headers: {
                ...NO_STORE_HEADER,
                Allow: { schema: { type: "string", enum: ["GET"] } },
              },
              content: ERROR_RESPONSE_REF,
            },
          },
        },
      },
      "/api/v1/avatar": {
        put: {
          operationId: "chooseAvatar",
          tags: ["Avatars"],
          summary: "Choose the caller's player avatar",
          description:
            "Persists a character portrait choice for the authenticated guest player. Create or join a room first so the durable player record exists.",
          security: [{ GuestBearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ChooseAvatarRequest" },
                example: { avatarId: "wizard" },
              },
            },
          },
          responses: {
            "200": {
              description: "Avatar saved.",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ChooseAvatarResponse" },
                },
              },
            },
            ...JSON_REQUEST_ERRORS,
            "401": UNAUTHENTICATED_RESPONSE,
            "404": {
              description: "Guest has not created or joined a room yet (`PLAYER_NOT_FOUND`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": BACKEND_UNAVAILABLE_RESPONSE,
          },
        },
      },
      "/api/v1/rooms": {
        post: {
          operationId: "createRoom",
          tags: ["Rooms"],
          summary: "Create a new shared table",
          description:
            "Creates a new open Poppycock room with a 4-character invitation code and seats the caller as host.",
          security: [{ GuestBearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreateRoomRequest" },
                example: { displayName: "Ada" },
              },
            },
          },
          responses: {
            "201": {
              description: "Room created.",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RoomMembershipResponse" },
                },
              },
            },
            ...JSON_REQUEST_ERRORS,
            "401": UNAUTHENTICATED_RESPONSE,
            "429": {
              description: "Too many recent room creations (`ROOM_CREATION_RATE_LIMIT`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": {
              description:
                "Room code pool exhausted (`ROOM_CODE_EXHAUSTED`) or backend unavailable (`BACKEND_UNAVAILABLE`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
          },
        },
      },
      "/api/v1/rooms/join": {
        post: {
          operationId: "joinRoom",
          tags: ["Rooms"],
          summary: "Join an existing table by 4-character room code",
          description:
            "Seats the authenticated guest at an open table (up to 12 players). Rejoining with the same guest identity preserves the existing seat. New arrivals during a game watch until the next game. Check `eligibleFromCycle` and `game.participant`.",
          security: [{ GuestBearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/JoinRoomRequest" },
                example: { code: "ABCD", displayName: "Grace" },
              },
            },
          },
          responses: {
            "200": {
              description: "Joined room.",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RoomMembershipResponse" },
                },
              },
            },
            ...JSON_REQUEST_ERRORS,
            "401": UNAUTHENTICATED_RESPONSE,
            "409": {
              description:
                "Room is closed/not open (`ROOM_NOT_OPEN`) or already has 12 players (`ROOM_FULL`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "429": {
              description: "Too many join attempts (`ROOM_JOIN_RATE_LIMIT`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": BACKEND_UNAVAILABLE_RESPONSE,
          },
        },
      },
      "/api/v1/rooms/{roomId}": {
        get: {
          operationId: "getRoomState",
          tags: ["Rooms"],
          summary: "Read room roster, active match summary, and chosen avatars",
          description:
            "Returns the authenticated member's view of the table including room code, host player ID, member roster, active match envelope (if any), and chosen avatar IDs by playerId.",
          security: [{ GuestBearerAuth: [] }],
          parameters: [ROOM_ID_PARAM],
          responses: {
            "200": {
              description: "Current room state.",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RoomStateResponse" },
                },
              },
            },
            "400": {
              description: "Invalid roomId (`INVALID_REQUEST`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "401": UNAUTHENTICATED_RESPONSE,
            "403": {
              description: "Caller is not a member of this room (`NOT_A_ROOM_MEMBER`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "404": {
              description: "Room does not exist (`ROOM_NOT_FOUND`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": BACKEND_UNAVAILABLE_RESPONSE,
          },
        },
      },
      "/api/v1/rooms/{roomId}/heartbeat": {
        post: {
          operationId: "heartbeatRoom",
          tags: ["Rooms"],
          summary: "Record player presence in a room",
          description:
            "Send on joining and every 15 seconds while active. Players count as present for 30 seconds after joining or their last heartbeat. Check `hostPlayerId` for host changes. A missed heartbeat never ends a turn.",
          security: [{ GuestBearerAuth: [] }],
          parameters: [ROOM_ID_PARAM],
          responses: {
            "200": {
              description: "Presence recorded.",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/HeartbeatResponse" },
                },
              },
            },
            "400": {
              description: "Invalid roomId.",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "401": UNAUTHENTICATED_RESPONSE,
            "403": {
              description: "Caller is not a room member (`NOT_A_ROOM_MEMBER`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "404": {
              description: "Room not found (`ROOM_NOT_FOUND`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "409": {
              description: "Table closed (`ROOM_NOT_OPEN`). Stop sending heartbeats.",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": BACKEND_UNAVAILABLE_RESPONSE,
          },
        },
      },
      "/api/v1/rooms/{roomId}/leave": {
        post: {
          operationId: "leaveRoom",
          tags: ["Rooms"],
          summary: "Leave a room",
          description:
            "Removes the caller from the room roster and hands host duties to the next present player if needed. Closes the room if the last member leaves.",
          security: [{ GuestBearerAuth: [] }],
          parameters: [ROOM_ID_PARAM],
          responses: {
            "200": {
              description: "Left room.",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OkResponse" },
                },
              },
            },
            "400": {
              description: "Invalid roomId (`INVALID_REQUEST`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "401": UNAUTHENTICATED_RESPONSE,
            "403": {
              description: "Caller is not a room member (`NOT_A_ROOM_MEMBER`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "404": {
              description: "Room not found (`ROOM_NOT_FOUND`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": BACKEND_UNAVAILABLE_RESPONSE,
          },
        },
      },
      "/api/v1/rooms/{roomId}/close": {
        post: {
          operationId: "closeRoom",
          tags: ["Rooms"],
          summary: "Close a room (host only)",
          description:
            "Closes the room and abandons any active match. Only the current room host may close the room.",
          security: [{ GuestBearerAuth: [] }],
          parameters: [ROOM_ID_PARAM],
          responses: {
            "200": {
              description: "Room closed.",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OkResponse" },
                },
              },
            },
            "400": {
              description: "Invalid roomId (`INVALID_REQUEST`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "401": UNAUTHENTICATED_RESPONSE,
            "403": {
              description:
                "Caller is not the current host (`HOST_REQUIRED`) or not a member (`NOT_A_ROOM_MEMBER`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "404": {
              description: "Room not found (`ROOM_NOT_FOUND`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "409": {
              description: "Room is already closed (`ROOM_CLOSED`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": BACKEND_UNAVAILABLE_RESPONSE,
          },
        },
      },
      "/api/v1/rooms/{roomId}/games": {
        post: {
          operationId: "startGame",
          tags: ["Gameplay"],
          summary: "Start a 6-round game (host only)",
          description:
            "Starts a new 6-round Poppycock match for the 3–12 currently present players in the room. Reuse the same `requestId` only to retry that start. For a rematch after `finished`, send a fresh `requestId` or omit it to generate one. Scores and recaps reset.",
          security: [{ GuestBearerAuth: [] }],
          parameters: [ROOM_ID_PARAM],
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/StartGameRequest" },
                example: { requestId: "match-1" },
              },
            },
          },
          responses: {
            "201": {
              description: "Game started and Round 1 prompt dealt.",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/StartGameResponse" },
                },
              },
            },
            ...JSON_REQUEST_ERRORS,
            "401": UNAUTHENTICATED_RESPONSE,
            "403": {
              description:
                "Caller is not the host (`HOST_REQUIRED`), not a member (`NOT_A_ROOM_MEMBER`), or reused another player's `requestId` (`REQUEST_ID_REUSED`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "404": {
              description: "Room not found (`ROOM_NOT_FOUND`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "409": {
              description:
                "Fewer than 3 present players (`NOT_ENOUGH_PRESENT_PLAYERS`), host not present (`HOST_NOT_PRESENT`), room closed (`ROOM_NOT_OPEN`), or a match is already active (`MATCH_ALREADY_ACTIVE`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": {
              description:
                "Question deck has not been seeded (`CONTENT_NOT_READY`) or backend unavailable (`BACKEND_UNAVAILABLE`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
          },
        },
      },
      "/api/v1/rooms/{roomId}/game": {
        get: {
          operationId: "getGameView",
          tags: ["Gameplay"],
          summary: "Read the caller's spoiler-safe view of the current game",
          description: [
            "Returns `{ game: GameView | null }` for the latest game in the room.",
            "During `writing`, `options` is empty. During `voting`, `options` contains shuffled normalized lowercase choices with `own` flags (no `truth`, `authors`, `voters`, or `source`).",
            "During `reveal` and `finished`, `truth`, `source`, original-case option text, `authors`, `voters`, and updated `players` scores are populated.",
          ].join("\n"),
          security: [{ GuestBearerAuth: [] }],
          parameters: [ROOM_ID_PARAM],
          responses: {
            "200": {
              description: "Current game projection (or `null` before the first game starts).",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/GameViewEnvelope" },
                },
              },
            },
            "400": {
              description: "Invalid roomId.",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "401": UNAUTHENTICATED_RESPONSE,
            "403": {
              description: "Caller is not a room member (`NOT_A_ROOM_MEMBER`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "404": {
              description: "Room not found (`ROOM_NOT_FOUND`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": BACKEND_UNAVAILABLE_RESPONSE,
          },
        },
      },
      "/api/v1/rooms/{roomId}/recap": {
        get: {
          operationId: "getGameRecap",
          tags: ["Gameplay"],
          summary: "Read completed and revealed rounds of the current game",
          description:
            "Returns original-cased truths, sources, options, authors, and voters for every already-revealed round in the room's current game. Never leaks unrevealed rounds.",
          security: [{ GuestBearerAuth: [] }],
          parameters: [ROOM_ID_PARAM],
          responses: {
            "200": {
              description: "List of revealed rounds in the current game.",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/GameRecapResponse" },
                },
              },
            },
            "400": {
              description: "Invalid roomId.",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "401": UNAUTHENTICATED_RESPONSE,
            "403": {
              description: "Caller is not a room member (`NOT_A_ROOM_MEMBER`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "404": {
              description: "Room not found (`ROOM_NOT_FOUND`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": BACKEND_UNAVAILABLE_RESPONSE,
          },
        },
      },
      "/api/v1/games/{gameId}/bluffs": {
        post: {
          operationId: "submitBluff",
          tags: ["Gameplay"],
          summary: "Submit a bluff answer for the current writing round",
          description: [
            "Locks the participant's bluff (1–180 chars) for the current round.",
            "Submitting the exact normalized truth awards +2 points immediately and exempts that player from voting this round.",
            "When every participant still at the table has submitted, the game automatically advances to `voting` (or straight to `reveal` if zero non-truth bluffs exist).",
          ].join("\n"),
          security: [{ GuestBearerAuth: [] }],
          parameters: [GAME_ID_PARAM],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/SubmitBluffRequest" },
                example: { round: 1, text: "A brass pocket barometer for pigeons" },
              },
            },
          },
          responses: {
            "200": {
              description:
                "Bluff submitted (idempotent if resubmitting the exact same normalized text).",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OkResponse" },
                },
              },
            },
            ...JSON_REQUEST_ERRORS,
            "401": UNAUTHENTICATED_RESPONSE,
            "403": {
              description:
                "Caller is a spectator (`MATCH_PARTICIPANT_REQUIRED`) or not a room member (`NOT_A_ROOM_MEMBER`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "404": {
              description: "Game not found (`GAME_NOT_FOUND`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "409": {
              description:
                "Wrong phase (`WRONG_PHASE`), stale round (`STALE_ROUND`), different text already locked (`SUBMISSION_LOCKED`), match ended (`MATCH_NOT_ACTIVE`), or room closed (`ROOM_NOT_OPEN`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": BACKEND_UNAVAILABLE_RESPONSE,
          },
        },
      },
      "/api/v1/games/{gameId}/votes": {
        post: {
          operationId: "castVote",
          tags: ["Gameplay"],
          summary: "Lock a vote for the option believed to be the truth",
          description: [
            "Locks the participant's vote during the `voting` phase. Self-voting (`option.own === true`) is rejected with `409 SELF_VOTE_NOT_ALLOWED`.",
            "When every eligible voter still at the table has voted, the round automatically transitions to `reveal` and tallies scores (+2 for picking the truth, +1 to a bluff's author(s) per fooled voter).",
          ].join("\n"),
          security: [{ GuestBearerAuth: [] }],
          parameters: [GAME_ID_PARAM],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CastVoteRequest" },
                example: { round: 1, optionId: "k17exampleoptionid000000000000000" },
              },
            },
          },
          responses: {
            "200": {
              description: "Vote locked (idempotent if repeating the same optionId).",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OkResponse" },
                },
              },
            },
            ...JSON_REQUEST_ERRORS,
            "401": UNAUTHENTICATED_RESPONSE,
            "403": {
              description:
                "Caller is a spectator (`MATCH_PARTICIPANT_REQUIRED`) or not a room member (`NOT_A_ROOM_MEMBER`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "404": {
              description: "Game (`GAME_NOT_FOUND`) or option (`OPTION_NOT_FOUND`) not found.",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "409": {
              description:
                "Self-vote (`SELF_VOTE_NOT_ALLOWED`), exact-truth author cannot vote (`VOTE_NOT_ALLOWED`), vote already locked (`VOTE_LOCKED`), wrong phase (`WRONG_PHASE`), stale round (`STALE_ROUND`), or match ended (`MATCH_NOT_ACTIVE`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": BACKEND_UNAVAILABLE_RESPONSE,
          },
        },
      },
      "/api/v1/games/{gameId}/advance": {
        post: {
          operationId: "advanceGame",
          tags: ["Gameplay"],
          summary: "Advance to the next round, finish the game, or host-skip a phase",
          description: [
            "Transitions the game conditionally on `(round, phase)` so duplicate retries never consume the next turn:",
            "- From `reveal` (rounds 1–5): any participant may deal the next round (`writing`).",
            "- From `reveal` (round 6): any participant may complete the match (`finished`).",
            "- From `writing` or `voting`: the host (or any participant once all eligible players still in the room are done) may advance to `voting` / `reveal`.",
          ].join("\n"),
          security: [{ GuestBearerAuth: [] }],
          parameters: [GAME_ID_PARAM],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AdvanceGameRequest" },
                example: { round: 1, phase: "reveal" },
              },
            },
          },
          responses: {
            "200": {
              description: "Game advanced (or already past the specified phase/round).",
              headers: NO_STORE_HEADER,
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OkResponse" },
                },
              },
            },
            ...JSON_REQUEST_ERRORS,
            "401": UNAUTHENTICATED_RESPONSE,
            "403": {
              description:
                "Only the host may skip an unfinished writing/voting phase (`HOST_REQUIRED`), or caller is a spectator (`MATCH_PARTICIPANT_REQUIRED`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "404": {
              description: "Game not found (`GAME_NOT_FOUND`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "409": {
              description:
                "Stale round (`STALE_ROUND`), mismatched phase (`STALE_PHASE`), invalid phase (`WRONG_PHASE`), or match not active (`MATCH_NOT_ACTIVE`).",
              headers: NO_STORE_HEADER,
              content: ERROR_RESPONSE_REF,
            },
            "503": BACKEND_UNAVAILABLE_RESPONSE,
          },
        },
      },
    },
    components: {
      securitySchemes: {
        GuestBearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "Parlor Guest Token",
          description:
            "Short-lived (15-minute) signed Parlor guest token returned by `POST /api/guest`. Send as `Authorization: Bearer <token>`.",
        },
        GuestContinuityCookie: {
          type: "apiKey",
          in: "cookie",
          name: "__Host-poppycock-continuity",
          description:
            "30-day HMAC-signed HttpOnly continuity cookie set by `POST /api/guest` (named `poppycock-continuity` on local HTTP).",
        },
        AccountSessionCookie: {
          type: "apiKey",
          in: "cookie",
          name: "__Secure-poppycock-account.session_token",
          description:
            "Signed HttpOnly Better Auth session cookie set by `POST /api/auth/sign-in/email-otp` or `POST /api/auth/passkey/verify-authentication` (named `poppycock-account.session_token` on local HTTP). Isolated from guest gameplay tokens.",
        },
        PasskeyChallengeCookie: {
          type: "apiKey",
          in: "cookie",
          name: "__Secure-poppycock-account.better-auth-passkey",
          description:
            "Short-lived (5-minute) signed HttpOnly WebAuthn challenge cookie set by `GET /api/auth/passkey/generate-register-options` or `GET /api/auth/passkey/generate-authenticate-options` (named `poppycock-account.better-auth-passkey` on local HTTP).",
        },
      },
      schemas: {
        ErrorResponse: {
          type: "object",
          required: ["code", "error"],
          additionalProperties: false,
          properties: {
            code: {
              type: "string",
              description: "Stable machine-readable error code.",
              example: "NOT_ENOUGH_PRESENT_PLAYERS",
            },
            error: {
              type: "string",
              description: "Human-readable error explanation and next step.",
              example: "You need at least 3 connected players to start.",
            },
          },
        },
        OkResponse: {
          type: "object",
          required: ["ok"],
          additionalProperties: false,
          properties: {
            ok: { type: "boolean", const: true },
          },
        },
        DiscoveryLinks: {
          type: "object",
          required: ["openapi", "llms"],
          additionalProperties: false,
          properties: {
            openapi: { type: "string", const: DISCOVERY_LINKS.openapi },
            llms: { type: "string", const: DISCOVERY_LINKS.llms },
          },
        },
        HealthResponse: {
          type: "object",
          required: [
            "ok",
            "status",
            "version",
            "revision",
            "environment",
            "release",
            "backend",
            "links",
          ],
          properties: {
            ok: { type: "boolean", const: true },
            status: { type: "string", const: "ok" },
            version: { type: "string", example: version },
            revision: { type: "string", example: "development" },
            environment: { type: "string", enum: [...HEALTH_ENVIRONMENTS] },
            release: { type: "string", example: `${version}+development` },
            backend: { type: "string", enum: ["cloudflare-do", "fiery-spaniel-734"] },
            links: { $ref: "#/components/schemas/DiscoveryLinks" },
            backendReady: {
              type: "boolean",
              description: "Present on Cloudflare Durable Object deployments.",
            },
            signIn: {
              type: "string",
              enum: ["off", "ready", "unavailable"],
              description: "Optional account sign-in readiness (present on Cloudflare Worker).",
            },
          },
        },
        HealthUnavailableResponse: {
          type: "object",
          required: [
            "ok",
            "status",
            "version",
            "revision",
            "environment",
            "release",
            "backend",
            "links",
            "backendReady",
          ],
          properties: {
            ok: { type: "boolean", const: false },
            status: { type: "string", const: "unavailable" },
            version: { type: "string" },
            revision: { type: "string" },
            environment: { type: "string", enum: [...HEALTH_ENVIRONMENTS] },
            release: { type: "string" },
            backend: { type: "string", enum: ["cloudflare-do", "fiery-spaniel-734"] },
            links: { $ref: "#/components/schemas/DiscoveryLinks" },
            backendReady: { type: "boolean", const: false },
            signIn: { type: "string", enum: ["off", "ready", "unavailable"] },
          },
        },
        AuthStatusResponse: {
          type: "object",
          required: ["enabled"],
          additionalProperties: false,
          properties: {
            enabled: { type: "boolean" },
          },
        },
        GuestSessionRequest: {
          type: "object",
          required: ["mode"],
          additionalProperties: false,
          properties: {
            mode: {
              type: "string",
              enum: ["acquire", "refresh"],
              description:
                "`acquire` creates a new guest (or renews if a valid cookie is sent); `refresh` requires an existing continuity cookie.",
            },
            token: {
              type: "string",
              minLength: 1,
              maxLength: 4096,
              description:
                "Optional advisory previous access token; continuity always relies on the signed HttpOnly cookie.",
            },
          },
        },
        GuestSessionResponse: {
          type: "object",
          required: ["token", "expiresAt"],
          additionalProperties: false,
          properties: {
            token: {
              type: "string",
              description:
                "Signed Parlor guest access token to pass in `Authorization: Bearer <token>`.",
            },
            expiresAt: {
              type: "integer",
              description: "Unix epoch timestamp in milliseconds when the token expires.",
            },
          },
        },
        AvatarId: {
          type: "string",
          enum: [...AVATAR_IDS],
          description: "Canonical Poppycock character portrait ID.",
        },
        AvatarCatalogResponse: {
          type: "object",
          required: ["avatars", "count"],
          additionalProperties: false,
          properties: {
            count: { type: "integer", minimum: 1 },
            avatars: {
              type: "array",
              items: {
                type: "object",
                required: ["id", "name"],
                additionalProperties: false,
                properties: {
                  id: { $ref: "#/components/schemas/AvatarId" },
                  name: { type: "string" },
                },
              },
            },
          },
        },
        ChooseAvatarRequest: {
          type: "object",
          required: ["avatarId"],
          additionalProperties: false,
          properties: {
            avatarId: { $ref: "#/components/schemas/AvatarId" },
          },
        },
        ChooseAvatarResponse: {
          type: "object",
          required: ["ok", "avatarId"],
          additionalProperties: false,
          properties: {
            ok: { type: "boolean", const: true },
            avatarId: { $ref: "#/components/schemas/AvatarId" },
          },
        },
        CreateRoomRequest: {
          type: "object",
          required: ["displayName"],
          additionalProperties: false,
          properties: {
            displayName: {
              type: "string",
              minLength: 1,
              maxLength: 24,
              description: "Player nickname shown at the table (1–24 characters).",
            },
          },
        },
        JoinRoomRequest: {
          type: "object",
          required: ["code", "displayName"],
          additionalProperties: false,
          properties: {
            code: {
              type: "string",
              minLength: 4,
              maxLength: 4,
              description: "4-character room invitation code (case-insensitive).",
            },
            displayName: {
              type: "string",
              minLength: 1,
              maxLength: 24,
              description: "Player nickname shown at the table (1–24 characters).",
            },
          },
        },
        RoomMembershipResponse: {
          type: "object",
          required: ["roomId", "playerId", "code", "seatIndex", "eligibleFromCycle"],
          additionalProperties: false,
          properties: {
            roomId: { type: "string" },
            playerId: { type: "string" },
            code: { type: "string", minLength: 4, maxLength: 4 },
            seatIndex: { type: "integer", minimum: 0 },
            eligibleFromCycle: { type: "integer", minimum: 0 },
          },
        },
        ProjectedRoom: {
          type: "object",
          required: ["id", "code", "hostPlayerId", "createdAt"],
          properties: {
            id: { type: "string" },
            code: { type: "string" },
            hostPlayerId: { type: "string" },
            createdAt: { type: "integer" },
            closedAt: { type: "integer" },
          },
        },
        ProjectedMember: {
          type: "object",
          required: [
            "playerId",
            "displayName",
            "seatIndex",
            "joinedAt",
            "eligibleFromCycle",
            "isHost",
          ],
          properties: {
            playerId: { type: "string" },
            displayName: { type: "string" },
            seatIndex: { type: "integer", minimum: 0 },
            joinedAt: { type: "integer" },
            eligibleFromCycle: { type: "integer", minimum: 0 },
            lastSeenAt: { type: "integer" },
            isHost: { type: "boolean" },
          },
        },
        ActiveMatchSummary: {
          type: "object",
          required: ["id", "roomId", "cycle", "status", "startedAt", "participantIds"],
          properties: {
            id: { type: "string" },
            roomId: { type: "string" },
            cycle: { type: "integer", minimum: 1 },
            status: { type: "string", const: "active" },
            startedAt: { type: "integer" },
            hardDeadline: { type: "boolean" },
            participantIds: { type: "array", items: { type: "string" } },
          },
        },
        RoomStateResponse: {
          type: "object",
          required: ["viewerPlayerId", "room", "members", "activeMatch", "avatars"],
          properties: {
            viewerPlayerId: { type: "string" },
            room: { $ref: "#/components/schemas/ProjectedRoom" },
            members: {
              type: "array",
              items: { $ref: "#/components/schemas/ProjectedMember" },
            },
            activeMatch: {
              oneOf: [{ $ref: "#/components/schemas/ActiveMatchSummary" }, { type: "null" }],
            },
            avatars: {
              type: "object",
              description: "Map of playerId to chosen AvatarId for members and game participants.",
              additionalProperties: { $ref: "#/components/schemas/AvatarId" },
            },
          },
        },
        HeartbeatResponse: {
          type: "object",
          required: ["roomId", "playerId", "hostPlayerId", "isHost", "lastSeenAt"],
          additionalProperties: false,
          properties: {
            roomId: { type: "string" },
            playerId: { type: "string" },
            hostPlayerId: { type: "string" },
            isHost: { type: "boolean" },
            lastSeenAt: { type: "integer" },
          },
        },
        StartGameRequest: {
          type: "object",
          additionalProperties: false,
          properties: {
            requestId: {
              type: "string",
              minLength: 1,
              maxLength: 128,
              description: "Optional idempotency key for starting a match.",
            },
          },
        },
        StartGameResponse: {
          type: "object",
          required: ["gameId", "requestId"],
          additionalProperties: false,
          properties: {
            gameId: { type: "string" },
            requestId: { type: "string" },
          },
        },
        GamePhase: {
          type: "string",
          enum: ["writing", "voting", "reveal", "finished", "abandoned"],
        },
        CardSource: {
          type: "object",
          required: ["title", "url", "note"],
          additionalProperties: false,
          properties: {
            title: { type: "string" },
            url: { type: "string", format: "uri" },
            note: { type: "string" },
          },
        },
        GameOption: {
          type: "object",
          required: ["id", "text", "own"],
          properties: {
            id: { type: "string" },
            text: {
              type: "string",
              description:
                "Normalized lowercase during `voting`; original casing on `reveal` and `finished`.",
            },
            own: {
              type: "boolean",
              description:
                "True if this option was authored by the calling player (cannot be voted for).",
            },
            truth: {
              type: "boolean",
              description: "Only present during `reveal` and `finished`.",
            },
            authors: {
              type: "array",
              items: { type: "string" },
              description: "Author playerIds. Only present during `reveal` and `finished`.",
            },
            voters: {
              type: "array",
              items: { type: "string" },
              description: "Voter playerIds. Only present during `reveal` and `finished`.",
            },
          },
        },
        GamePlayerScore: {
          type: "object",
          required: ["playerId", "name", "seatIndex", "score", "roundPoints"],
          additionalProperties: false,
          properties: {
            playerId: { type: "string" },
            name: { type: "string" },
            seatIndex: { type: "integer", minimum: 0 },
            score: { type: "integer", minimum: 0 },
            roundPoints: { type: "integer", minimum: 0 },
          },
        },
        GameView: {
          type: "object",
          required: [
            "gameId",
            "matchId",
            "phase",
            "round",
            "totalRounds",
            "participant",
            "submitted",
            "voted",
            "submissionCount",
            "voteCount",
            "playerCount",
            "prompt",
            "options",
            "players",
            "canAdvance",
          ],
          properties: {
            gameId: { type: "string" },
            matchId: { type: "string" },
            phase: { $ref: "#/components/schemas/GamePhase" },
            round: { type: "integer", minimum: 1, maximum: 6 },
            totalRounds: { type: "integer", const: 6 },
            participant: { type: "boolean" },
            submitted: { type: "boolean" },
            voted: {
              type: "boolean",
              description:
                "True after voting or while exempt from voting for writing the truth. Only an actual vote has an ownVoteId.",
            },
            submissionCount: { type: "integer", minimum: 0 },
            voteCount: { type: "integer", minimum: 0 },
            playerCount: { type: "integer", minimum: 3, maximum: 12 },
            prompt: {
              type: "object",
              required: ["category", "question"],
              additionalProperties: false,
              properties: {
                category: { type: "string" },
                question: { type: "string" },
              },
            },
            options: {
              type: "array",
              items: { $ref: "#/components/schemas/GameOption" },
            },
            players: {
              type: "array",
              items: { $ref: "#/components/schemas/GamePlayerScore" },
            },
            ownText: {
              type: "string",
              description: "Private receipt for the caller’s submitted answer this round.",
            },
            ownVoteId: {
              type: "string",
              description: "Private receipt for the option the caller voted for this round.",
            },
            source: { $ref: "#/components/schemas/CardSource" },
            truth: { type: "string" },
            canAdvance: { type: "boolean" },
          },
        },
        GameViewEnvelope: {
          type: "object",
          required: ["game"],
          additionalProperties: false,
          properties: {
            game: {
              oneOf: [{ $ref: "#/components/schemas/GameView" }, { type: "null" }],
            },
          },
        },
        RecapRound: {
          type: "object",
          required: ["round", "question", "truth", "source", "options"],
          additionalProperties: false,
          properties: {
            round: { type: "integer", minimum: 1, maximum: 6 },
            question: { type: "string" },
            truth: { type: "string" },
            source: { $ref: "#/components/schemas/CardSource" },
            options: {
              type: "array",
              items: {
                type: "object",
                required: ["id", "text", "truth", "authors", "voters"],
                additionalProperties: false,
                properties: {
                  id: { type: "string" },
                  text: { type: "string" },
                  truth: { type: "boolean" },
                  authors: { type: "array", items: { type: "string" } },
                  voters: { type: "array", items: { type: "string" } },
                },
              },
            },
          },
        },
        GameRecapResponse: {
          type: "object",
          required: ["rounds"],
          additionalProperties: false,
          properties: {
            rounds: {
              type: "array",
              items: { $ref: "#/components/schemas/RecapRound" },
            },
          },
        },
        SubmitBluffRequest: {
          type: "object",
          required: ["round", "text"],
          additionalProperties: false,
          properties: {
            round: { type: "integer", minimum: 1, maximum: 6 },
            text: {
              type: "string",
              minLength: 1,
              maxLength: 180,
              description: "Invented bluff answer (1–180 characters, no control characters).",
            },
          },
        },
        CastVoteRequest: {
          type: "object",
          required: ["round", "optionId"],
          additionalProperties: false,
          properties: {
            round: { type: "integer", minimum: 1, maximum: 6 },
            optionId: {
              type: "string",
              minLength: 1,
              maxLength: 128,
              description:
                "ID of an option from `GET /api/v1/rooms/{roomId}/game` where `own === false`.",
            },
          },
        },
        AdvanceGameRequest: {
          type: "object",
          required: ["round", "phase"],
          additionalProperties: false,
          properties: {
            round: { type: "integer", minimum: 1, maximum: 6 },
            phase: { $ref: "#/components/schemas/GamePhase" },
          },
        },
        AccountErrorResponse: {
          type: "object",
          properties: {
            code: { type: "string", example: "UNAUTHORIZED" },
            message: { type: "string", example: "Unauthorized" },
          },
        },
        AccountSuccessResponse: {
          type: "object",
          required: ["success"],
          properties: {
            success: { type: "boolean", const: true },
          },
        },
        AccountStatusUpdateResponse: {
          type: "object",
          required: ["status"],
          properties: {
            status: { type: "boolean", const: true },
          },
        },
        AccountUser: {
          type: "object",
          required: ["id", "email", "name", "emailVerified", "createdAt", "updatedAt"],
          properties: {
            id: { type: "string" },
            email: { type: "string", format: "email" },
            name: { type: "string" },
            emailVerified: { type: "boolean" },
            image: { type: ["string", "null"] },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        AccountSession: {
          type: "object",
          required: ["id", "userId", "token", "expiresAt", "createdAt", "updatedAt"],
          properties: {
            id: { type: "string" },
            userId: { type: "string" },
            token: { type: "string" },
            expiresAt: { type: "string", format: "date-time" },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
            ipAddress: { type: ["string", "null"] },
            userAgent: { type: ["string", "null"] },
          },
        },
        AccountSessionResponse: {
          type: "object",
          required: ["session", "user"],
          properties: {
            session: { $ref: "#/components/schemas/AccountSession" },
            user: { $ref: "#/components/schemas/AccountUser" },
          },
        },
        UpdateAccountUserRequest: {
          type: "object",
          properties: {
            name: { type: "string", minLength: 1, maxLength: 128 },
            image: { type: ["string", "null"] },
          },
        },
        SendEmailOtpRequest: {
          type: "object",
          required: ["email", "type"],
          additionalProperties: false,
          properties: {
            email: { type: "string", format: "email" },
            type: {
              type: "string",
              const: "sign-in",
              description: "Only `sign-in` verification codes are enabled on Poppycock.",
            },
          },
        },
        SignInEmailOtpRequest: {
          type: "object",
          required: ["email", "otp"],
          additionalProperties: false,
          properties: {
            email: { type: "string", format: "email" },
            otp: {
              type: "string",
              minLength: 6,
              maxLength: 6,
              pattern: "^[0-9]{6}$",
              description: "6-digit single-use code sent via email.",
            },
          },
        },
        SignInEmailOtpResponse: {
          type: "object",
          required: ["token", "user"],
          properties: {
            token: { type: "string", description: "Account session token." },
            user: { $ref: "#/components/schemas/AccountUser" },
          },
        },
        PasskeyCredentialDescriptor: {
          type: "object",
          required: ["id", "type"],
          properties: {
            id: { type: "string" },
            type: { type: "string", const: "public-key" },
            transports: { type: "array", items: { type: "string" } },
          },
        },
        PasskeyRegistrationOptions: {
          type: "object",
          required: ["challenge", "rp", "user", "pubKeyCredParams"],
          properties: {
            challenge: { type: "string" },
            rp: {
              type: "object",
              required: ["name", "id"],
              properties: {
                name: { type: "string" },
                id: { type: "string" },
              },
            },
            user: {
              type: "object",
              required: ["id", "name", "displayName"],
              properties: {
                id: { type: "string" },
                name: { type: "string" },
                displayName: { type: "string" },
              },
            },
            pubKeyCredParams: {
              type: "array",
              items: {
                type: "object",
                required: ["alg", "type"],
                properties: {
                  alg: { type: "integer" },
                  type: { type: "string" },
                },
              },
            },
            timeout: { type: "integer" },
            attestation: { type: "string" },
            excludeCredentials: {
              type: "array",
              items: { $ref: "#/components/schemas/PasskeyCredentialDescriptor" },
            },
            authenticatorSelection: {
              type: "object",
              properties: {
                authenticatorAttachment: { type: "string" },
                residentKey: { type: "string" },
                requireResidentKey: { type: "boolean" },
                userVerification: { type: "string" },
              },
            },
            extensions: { type: "object", additionalProperties: true },
            hints: { type: "array", items: { type: "string" } },
          },
        },
        VerifyPasskeyRegistrationRequest: {
          type: "object",
          required: ["response"],
          properties: {
            response: {
              type: "object",
              additionalProperties: true,
              description:
                "Serialized WebAuthn `PublicKeyCredential` attestation response from `navigator.credentials.create()`.",
            },
            name: { type: "string", minLength: 1, maxLength: 128 },
            createSession: { type: "boolean" },
          },
        },
        PasskeyRecord: {
          type: "object",
          required: [
            "id",
            "publicKey",
            "userId",
            "credentialID",
            "counter",
            "deviceType",
            "backedUp",
          ],
          properties: {
            id: { type: "string" },
            name: { type: ["string", "null"] },
            publicKey: { type: "string" },
            userId: { type: "string" },
            credentialID: { type: "string" },
            counter: { type: "integer" },
            deviceType: { type: "string" },
            backedUp: { type: "boolean" },
            transports: { type: ["string", "null"] },
            createdAt: { type: "string", format: "date-time" },
            aaguid: { type: ["string", "null"] },
          },
        },
        PasskeyRegistrationResponse: {
          allOf: [
            { $ref: "#/components/schemas/PasskeyRecord" },
            {
              type: "object",
              properties: {
                session: { $ref: "#/components/schemas/AccountSession" },
                user: { $ref: "#/components/schemas/AccountUser" },
              },
            },
          ],
        },
        PasskeyAuthenticationOptions: {
          type: "object",
          required: ["challenge", "rpId"],
          properties: {
            rpId: { type: "string" },
            challenge: { type: "string" },
            timeout: { type: "integer" },
            userVerification: { type: "string" },
            allowCredentials: {
              type: "array",
              items: { $ref: "#/components/schemas/PasskeyCredentialDescriptor" },
            },
            extensions: { type: "object", additionalProperties: true },
          },
        },
        VerifyPasskeyAuthenticationRequest: {
          type: "object",
          required: ["response"],
          properties: {
            response: {
              type: "object",
              additionalProperties: true,
              description:
                "Serialized WebAuthn `PublicKeyCredential` assertion response from `navigator.credentials.get()`.",
            },
          },
        },
      },
    },
  } as const;
}
