import type { GuestCredentialIssuer } from "@parlor/web";

export class GuestAccessError extends Error {}

function hasSeat() {
  try {
    return Boolean(localStorage.getItem("poppycock:room"));
  } catch {
    return false;
  }
}

// A room can outlive local access storage. Require the signed continuity
// cookie in that case, even when Parlor has no old token to refresh.
export const issueGuest: GuestCredentialIssuer = async (input = { mode: "acquire" }) => {
  const body = JSON.stringify(hasSeat() ? { ...input, mode: "refresh" } : input);
  for (let attempt = 0; ; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4_000);
    let retry = true;
    try {
      const response = await fetch("/api/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        credentials: "same-origin",
        signal: controller.signal,
      });
      if (response.status === 401) {
        throw new GuestAccessError(
          "This browser can’t verify your seat. Try the browser you joined with and allow cookies. If the cookie is gone or expired, open a private window to join as a new guest.",
        );
      }
      retry = response.ok || response.status === 408 || response.status >= 500;
      if (!response.ok) throw new Error("Guest access failed.");
      // Await the body here so a stalled response is also bounded.
      return await response.json();
    } catch (error) {
      if (error instanceof GuestAccessError) throw error;
      if (!retry || attempt === 2)
        throw new GuestAccessError(
          "We couldn’t connect. Try again without clearing your browser data.",
        );
    } finally {
      clearTimeout(timer);
    }
  }
};
