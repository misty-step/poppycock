// Exercise the real public issuer without creating game records. Never put
// credentials, response bodies or identity values in receipts or assertions.
const origin = "https://poppycock.mistystep.io";
async function issue(cookie) {
  const response = await fetch(origin + "/api/guest", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify({ mode: cookie ? "refresh" : "acquire" }),
  });
  if (!response.ok) throw new Error("Guest issuer failed with status " + response.status);
  try {
    const value = response.headers
      .getSetCookie()
      .find((entry) => entry.startsWith("__Host-poppycock-continuity="));
    const { token } = await response.json();
    const { guestId } = JSON.parse(Buffer.from(token.split(".")[2], "base64url").toString());
    if (!value || typeof guestId !== "string" || !guestId) throw new Error();
    return { cookie: value.split(";", 1)[0], guestId };
  } catch {
    throw new Error("Guest issuer returned an invalid session");
  }
}

export async function startGuestCheck() {
  const guest = await issue();
  return async () => {
    const restored = await issue(guest.cookie);
    if (restored.guestId !== guest.guestId)
      throw new Error("Promotion changed the identity of an existing guest");
  };
}
