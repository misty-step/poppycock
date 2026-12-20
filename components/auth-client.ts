import { createAuthClient } from "better-auth/client";
import { emailOTPClient } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";
export const client = createAuthClient({ plugins: [emailOTPClient(), passkeyClient()] });
