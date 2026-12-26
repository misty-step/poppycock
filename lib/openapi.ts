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
        "Every human action in the browser UI is available headlessly over HTTP JSON:",
        "acquire a guest Bearer token via `POST /api/guest` (sending a matching `Origin` header and persisting the signed HttpOnly continuity cookie),",
        "create or join a room, optionally choose an avatar, start a 6-round game, submit bluffs, lock votes, advance rounds, and read scores and round recaps.",
        "",
        "Anti-spoiler guarantees are enforced server-side: before reveal, `truth`, `source`, option `authors`, `voters`, and pending round points are never returned,",
        "and voting options use normalized lowercase text so casing cannot betray the truth.",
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
                "Room code pool exhausted (`ROOM_CODE_EXHAUSTED`) or backend unavailable.",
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
            "Seats the authenticated guest at an open table (up to 12 players). Rejoining with the same guest identity preserves the existing seat.",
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
          },
        },
      },
      "/api/v1/rooms/{roomId}/heartbeat": {
        post: {
          operationId: "heartbeatRoom",
          tags: ["Rooms"],
          summary: "Record player presence in a room",
          description:
            "Updates the caller's `lastSeenAt` timestamp and runs deterministic host self-healing if the current host went stale. Players must be present (within presence grace) when starting a game.",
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
          },
        },
      },
      "/api/v1/rooms/{roomId}/games": {
        post: {
          operationId: "startGame",
          tags: ["Gameplay"],
          summary: "Start a 6-round game (host only)",
          description:
            "Starts a new 6-round Poppycock match for the 3–12 currently present players in the room. Supply an optional `requestId` for idempotent retries; if omitted, the server generates one.",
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
              description: "Question deck has not been seeded (`CONTENT_NOT_READY`).",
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
            "When all present participants submit, the game automatically advances to `voting` (or straight to `reveal` if zero non-truth bluffs exist).",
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
            "When all eligible present voters lock their votes, the round automatically transitions to `reveal` and tallies scores (+2 for picking the truth, +1 to a bluff's author(s) per fooled voter).",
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
            "- From `writing` or `voting`: the host (or any participant once everyone present is done) may advance to `voting` / `reveal`.",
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
            voted: { type: "boolean" },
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
            ownText: { type: "string" },
            ownVoteId: { type: "string" },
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
      },
    },
  } as const;
}
