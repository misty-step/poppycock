import versions from "../.release-please-manifest.json";

export const LLMS_HEADERS = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "no-cache",
} as const;

export function buildLlmsTxt(): string {
  const version = versions["."];
  return `# Poppycock (v${version})

> Headless-by-Default multiplayer bluffing party game by Misty Step, powered by Parlor.
> 3–12 players · 6 untimed rounds · 100% playable via JSON HTTP API without scraping HTML.

## Discovery

- Health & discovery links: \`GET /api/health\` (alias: \`GET /health\`)
- Machine-readable OpenAPI 3.1.0 contract: \`GET /openapi.json\`
- This agent guide: \`GET /llms.txt\`
- Optional account status: \`GET /api/auth/status\` (guest play never requires an account)

## Rules Summary

- **Players**: 3 to 12 present players per table (host starts when >= 3 players are present).
- **Rounds**: 6 untimed rounds per game (\`writing\` -> \`voting\` -> \`reveal\`, then \`finished\` after round 6).
- **Scoring**:
  - \`+2\` points for voting for the real truth.
  - \`+2\` points immediately if your written answer matches the exact normalized truth (you sit out voting that round).
  - \`+1\` point to a bluff's author (or every coauthor of a merged duplicate bluff) for each player who votes for it.
- **Zero-bluff skip**: If zero non-truth bluffs exist when writing ends, voting is skipped straight to \`reveal\`.
- **Anti-spoiler guarantees**: Before \`reveal\`, \`truth\`, \`source\`, \`authors\`, \`voters\`, and current-round points are omitted. During \`voting\`, all options are normalized lowercase; \`reveal\` and \`recap\` restore original casing.

## Authentication (Guest Sessions)

1. Request a guest Bearer token from \`POST /api/guest\`:
   - You **must** include an exact same-origin \`Origin\` header matching the target server (e.g. \`Origin: https://poppycock.mistystep.io\` or \`Origin: http://localhost:3210\`). Missing or mismatched \`Origin\` returns \`403 SAME_ORIGIN_REQUIRED\`.
   - Response \`200\` returns \`{ "token": "<bearer>", "expiresAt": <epochMs> }\` (valid 15 minutes) and sets an HttpOnly 30-day continuity cookie (\`__Host-poppycock-continuity\` on HTTPS production, \`poppycock-continuity\` on local HTTP).
   - Keep a separate cookie jar per player. Renew the same guest identity via \`POST /api/guest\` with \`{ "mode": "refresh" }\` and the same \`Origin\` header.
2. Send \`Authorization: Bearer <token>\` on every authenticated \`/api/v1/*\` request.
3. All JSON request bodies must set \`Content-Type: application/json\`. Guest and game errors return \`{ "code": "...", "error": "..." }\` with semantic HTTP status codes (\`400\`, \`401\`, \`403\`, \`404\`, \`409\`, \`413\`, \`415\`, \`429\`, \`503\`).

- On \`401 UNAUTHENTICATED\`, refresh with the same jar. If refresh returns \`GUEST_CONTINUITY_REQUIRED\` or \`GUEST_CONTINUITY_INVALID\`, stop. A new guest cannot recover that seat.
- Optional email or passkey sign-in uses separate account cookies. Check \`/api/auth/status\` first. Signing in cannot replace the guest token or transfer a seat. Account errors may have \`{ code, message }\` or an empty body.
- On \`409\`, read the room and game again before acting. Stop heartbeats on \`ROOM_NOT_OPEN\`. On \`503 BACKEND_UNAVAILABLE\`, wait for health to recover.

## Playing at a table

- Send a heartbeat on joining and every 15 seconds while active. Players count as present for 30 seconds after joining or their last heartbeat. Check \`hostPlayerId\` for host changes. A dropped connection preserves the turn.
- Read \`game\` separately for each player. Late arrivals with \`participant: false\` watch until the next game. Keep predictions on the device and out of requests.
- During writing, \`ownText\` is your private answer receipt. During voting, \`ownVoteId\` is your private vote receipt. If \`voted\` is true without a vote ID during voting, you wrote the truth and sit out.
- A successful submission, vote or advance returns \`{ ok: true }\`. Read the game again for the new phase. Any participant can advance a reveal. Only the host can skip missing answers or votes.
- To play again after \`finished\`, keep the same room and guest sessions. The host starts another game with a fresh \`requestId\` or omits it. Reusing your previous ID returns the old game. Scores and recaps start over.

## Endpoint Reference

- \`GET  /api/health\` — Health check (\`ok\`, \`status\`, \`version\`, \`release\`, \`links\`)
- \`GET  /openapi.json\` — OpenAPI 3.1.0 specification
- \`GET  /llms.txt\` — This guide
- \`GET  /api/auth/status\` — Optional account sign-in status (\`{ enabled }\`)
- \`GET  /api/auth/get-session\` — Read current optional Better Auth account session (\`{ session, user }\` or \`null\`; \`404\` when accounts are off)
- \`POST /api/auth/email-otp/send-verification-otp\` — Send 6-digit single-use sign-in OTP (\`{ email, type: "sign-in" }\`; requires same-origin \`Origin\`)
- \`POST /api/auth/sign-in/email-otp\` — Sign in with email OTP (\`{ email, otp }\`; sets HttpOnly account session cookie; requires \`Origin\`)
- \`POST /api/auth/update-user\` — Update signed-in account profile (\`{ name?, image? }\`; requires account session cookie and \`Origin\`)
- \`POST /api/auth/sign-out\` — End current account session and clear session cookies (requires \`Origin\`)
- \`GET  /api/auth/passkey/generate-register-options\` — Generate WebAuthn passkey registration options (requires account session cookie; sets challenge cookie)
- \`POST /api/auth/passkey/verify-registration\` — Verify passkey attestation and register passkey (requires session + challenge cookies and \`Origin\`)
- \`GET  /api/auth/passkey/generate-authenticate-options\` — Generate WebAuthn passkey authentication options (sets challenge cookie)
- \`POST /api/auth/passkey/verify-authentication\` — Verify passkey assertion and sign in (requires challenge cookie and \`Origin\`)
- \`POST /api/guest\` — Acquire/refresh guest Bearer token + continuity cookie (requires \`Origin\`)
- \`GET  /api/v1/avatars\` — List 48 valid character avatar IDs (public)
- \`PUT  /api/v1/avatar\` — Set caller's avatar (\`{ avatarId }\`; call after creating/joining a room)
- \`POST /api/v1/rooms\` — Create room as host (\`{ displayName }\`) -> \`201 { roomId, playerId, code, seatIndex, eligibleFromCycle }\`
- \`POST /api/v1/rooms/join\` — Join room by 4-char code (\`{ code, displayName }\`) -> \`200 { roomId, playerId, code, seatIndex, eligibleFromCycle }\`
- \`GET  /api/v1/rooms/{roomId}\` — Read room roster, active match summary, and player avatars
- \`POST /api/v1/rooms/{roomId}/heartbeat\` — Record player presence
- \`POST /api/v1/rooms/{roomId}/leave\` — Leave room
- \`POST /api/v1/rooms/{roomId}/close\` — Close room (host only)
- \`POST /api/v1/rooms/{roomId}/games\` — Start a 6-round game (host only; optional \`{ requestId }\`) -> \`201 { gameId, requestId }\`
- \`GET  /api/v1/rooms/{roomId}/game\` — Read spoiler-safe current \`GameView\` (\`{ game }\`)
- \`GET  /api/v1/rooms/{roomId}/recap\` — Read all revealed rounds of the current game (\`{ rounds }\`)
- \`POST /api/v1/games/{gameId}/bluffs\` — Submit a bluff (\`{ round, text }\`)
- \`POST /api/v1/games/{gameId}/votes\` — Lock a vote (\`{ round, optionId }\`, must pick \`own === false\`)
- \`POST /api/v1/games/{gameId}/advance\` — Advance from \`reveal\` to next round / \`finished\`, or host-skip \`writing\`/\`voting\` (\`{ round, phase }\`)

## End-to-End 3-Player HTTP Workflow

\`\`\`bash
BASE="http://localhost:3210" # or https://poppycock.mistystep.io

# 1. Verify health and discovery links
curl -sS "$BASE/api/health"

# 2. Acquire guest tokens for 3 players (separate cookie jars keep 3 distinct guest identities)
TOKEN_A=$(curl -sS -c /tmp/p1.jar -X POST "$BASE/api/guest" \\
  -H "Origin: $BASE" -H "Content-Type: application/json" \\
  -d '{"mode":"acquire"}' | jq -r .token)
TOKEN_B=$(curl -sS -c /tmp/p2.jar -X POST "$BASE/api/guest" \\
  -H "Origin: $BASE" -H "Content-Type: application/json" \\
  -d '{"mode":"acquire"}' | jq -r .token)
TOKEN_C=$(curl -sS -c /tmp/p3.jar -X POST "$BASE/api/guest" \\
  -H "Origin: $BASE" -H "Content-Type: application/json" \\
  -d '{"mode":"acquire"}' | jq -r .token)

# 3. Host creates a table; Players B and C join with the 4-character room code
ROOM_JSON=$(curl -sS -X POST "$BASE/api/v1/rooms" \\
  -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \\
  -d '{"displayName":"Ada"}')
ROOM_ID=$(echo "$ROOM_JSON" | jq -r .roomId)
CODE=$(echo "$ROOM_JSON" | jq -r .code)

curl -sS -X POST "$BASE/api/v1/rooms/join" \\
  -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" \\
  -d "{\\"code\\":\\"$CODE\\",\\"displayName\\":\\"Grace\\"}"
curl -sS -X POST "$BASE/api/v1/rooms/join" \\
  -H "Authorization: Bearer $TOKEN_C" -H "Content-Type: application/json" \\
  -d "{\\"code\\":\\"$CODE\\",\\"displayName\\":\\"Alan\\"}"

# 4. Optionally pick a portrait. Repeat the heartbeat loop every 15 seconds while playing.
curl -sS -X PUT "$BASE/api/v1/avatar" \\
  -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \\
  -d '{"avatarId":"wizard"}'
for T in "$TOKEN_A" "$TOKEN_B" "$TOKEN_C"; do
  curl -sS -X POST "$BASE/api/v1/rooms/$ROOM_ID/heartbeat" -H "Authorization: Bearer $T" > /dev/null
done

# 5. Host starts a 6-round game
GAME_ID=$(curl -sS -X POST "$BASE/api/v1/rooms/$ROOM_ID/games" \\
  -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \\
  -d '{"requestId":"match-1"}' | jq -r .gameId)

# 6. Read Round 1 prompt and submit bluffs
curl -sS "$BASE/api/v1/rooms/$ROOM_ID/game" -H "Authorization: Bearer $TOKEN_A" | jq '.game | {round, phase, prompt}'

curl -sS -X POST "$BASE/api/v1/games/$GAME_ID/bluffs" \\
  -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \\
  -d '{"round":1,"text":"A ceremonial brass teapot"}'
curl -sS -X POST "$BASE/api/v1/games/$GAME_ID/bluffs" \\
  -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" \\
  -d '{"round":1,"text":"A Victorian bicycle bell"}'
curl -sS -X POST "$BASE/api/v1/games/$GAME_ID/bluffs" \\
  -H "Authorization: Bearer $TOKEN_C" -H "Content-Type: application/json" \\
  -d '{"round":1,"text":"A shipboard butter churn"}'

# 7. Vote only if eligible and still in voting. Pick an option where own == false.
for T in "$TOKEN_A" "$TOKEN_B" "$TOKEN_C"; do
  OPT_ID=$(curl -sS "$BASE/api/v1/rooms/$ROOM_ID/game" -H "Authorization: Bearer $T" \\
    | jq -r '.game | select(.phase == "voting" and .participant and (.voted | not)) | .options[] | select(.own == false) | .id' | head -n 1)
  [ -n "$OPT_ID" ] || continue
  curl -sS -X POST "$BASE/api/v1/games/$GAME_ID/votes" \\
    -H "Authorization: Bearer $T" -H "Content-Type: application/json" \\
    -d "{\\"round\\":1,\\"optionId\\":\\"$OPT_ID\\"}"
done

# 8. Read the reveal, truth, source, and updated scoreboard
curl -sS "$BASE/api/v1/rooms/$ROOM_ID/game" -H "Authorization: Bearer $TOKEN_A" \\
  | jq '.game | {round, phase, truth, source, players}'

# 9. Advance from reveal to round 2 (repeat steps 6–9 through round 6 -> phase "finished")
curl -sS -X POST "$BASE/api/v1/games/$GAME_ID/advance" \\
  -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \\
  -d '{"round":1,"phase":"reveal"}'

# 10. Read completed round recaps at any time
curl -sS "$BASE/api/v1/rooms/$ROOM_ID/recap" -H "Authorization: Bearer $TOKEN_A" | jq .

# Refreshing a guest token later without losing your seat:
TOKEN_A=$(curl -sS -b /tmp/p1.jar -c /tmp/p1.jar -X POST "$BASE/api/guest" \\
  -H "Origin: $BASE" -H "Content-Type: application/json" \\
  -d '{"mode":"refresh"}' | jq -r .token)
\`\`\`
`;
}
