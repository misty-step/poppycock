# Enable Production Better Auth (D1 + Cloudflare Email Sending) on Poppycock

Complete the final production wiring for Poppycock's already-implemented Better Auth email-OTP and passkey sign-in (`cloudflare/accounts.ts`) so players can optionally sign in and sync accounts live on `https://poppycock.mistystep.io`.

## User Stories & Experience

1. **Production D1 & Email Bindings:**
   - Provision/bind a dedicated Cloudflare D1 database (`AUTH_DB`) and Cloudflare Email Sending binding (`AUTH_MAIL`) with `AUTH_FROM: "poppycock@forms.mistystep.io"` and `BETTER_AUTH_URL: "https://poppycock.mistystep.io"` in `wrangler.jsonc`.
   - Apply the Better Auth D1 schema migrations cleanly to production so email OTP and passkey endpoints (`/api/auth/get-session`, email sign-in, passkey registration) work live (`BETTER_AUTH_SECRET` is already configured on the `poppycock` Worker).
2. **Honest Sign-In Health & Seamless Guest Play:**
   - Keep zero-friction guest play intact—never gate rooms or gameplay behind sign-in.
   - Surface honest `signIn` status on `/api/health` and verify live sign-in UI + `/api/auth/get-session` on `https://poppycock.mistystep.io`.
