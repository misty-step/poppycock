import { afterEach, describe, expect, it, vi } from "vitest";
import { issueGuest } from "../lib/guest-issuer";
import { startGuestCheck } from "../scripts/guest-continuity.mjs";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const guest = { token: "test", expiresAt: 1234 };

describe("interrupted guest startup", () => {
  it("retries a partial outage as refresh even if the stored token was lost", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("localStorage", { getItem: () => "seat" });
    const request = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json(guest));
    vi.stubGlobal("fetch", request);
    const issued = issueGuest({ mode: "acquire" });
    await vi.runAllTimersAsync();
    expect(await issued).toEqual(guest);
    expect(request.mock.calls.map(([, init]) => JSON.parse(init.body).mode)).toEqual([
      "refresh",
      "refresh",
      "refresh",
    ]);
  });

  it("cancels a stalled request and retries with the same input", async () => {
    vi.useFakeTimers();
    const request = vi
      .fn()
      .mockImplementationOnce(
        (_, { signal }) =>
          new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error()))),
      )
      .mockResolvedValueOnce(Response.json(guest));
    vi.stubGlobal("fetch", request);
    const issued = issueGuest({ mode: "refresh" });
    await vi.runAllTimersAsync();
    expect(await issued).toEqual(guest);
    expect(request.mock.calls.map(([, init]) => JSON.parse(init.body).mode)).toEqual([
      "refresh",
      "refresh",
    ]);
  });

  it("surfaces a refused refresh without trying to replace an identity", async () => {
    const request = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
    vi.stubGlobal("fetch", request);
    await expect(issueGuest({ mode: "refresh" })).rejects.toThrow("browser you joined with");
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("production guest check", () => {
  function session(id: string) {
    const payload = Buffer.from(JSON.stringify({ guestId: id })).toString("base64url");
    return Response.json(
      { token: "header.key." + payload + ".signature" },
      {
        headers: { "Set-Cookie": "__Host-poppycock-continuity=original; Secure; HttpOnly; Path=/" },
      },
    );
  }
  it("only forwards the original continuity cookie and fails a changed identity", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(session("a"))
      .mockResolvedValueOnce(session("a"))
      .mockResolvedValueOnce(session("b"));
    vi.stubGlobal("fetch", request);
    const confirm = await startGuestCheck();
    await expect(confirm()).resolves.toBeUndefined();
    expect(request.mock.calls[1]![1].headers.Cookie).toBe("__Host-poppycock-continuity=original");
    expect(JSON.parse(request.mock.calls[1]![1].body)).toEqual({ mode: "refresh" });
    await expect(confirm()).rejects.toThrow("changed the identity");
  });
});
