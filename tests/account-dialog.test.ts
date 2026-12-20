// @vitest-environment happy-dom
import { createElement } from "react";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

// A passkey prompt the player never answers: the browser promise stays pending.
vi.mock("../components/auth-client", () => ({
  client: {
    signIn: { passkey: () => new Promise(() => {}) },
    getSession: async () => ({ data: null, error: null }),
  },
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("closing sign-in abandons a pending passkey prompt instead of locking the dialog", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) =>
      Response.json(String(input).endsWith("/api/auth/status") ? { enabled: true } : null),
    ),
  );
  const { Account } = await import("../components/account");
  const user = userEvent.setup();
  render(createElement(Account, { name: "", onName: () => {} }));

  await user.click(await screen.findByRole("button", { name: "Sign in" }));
  await user.click(await screen.findByRole("button", { name: "Use a passkey" }));
  expect(await screen.findByText("One moment…")).toBeTruthy();

  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  await user.click(screen.getByRole("button", { name: "Sign in" }));
  const email = await screen.findByRole("button", { name: "Email me a code" });
  expect(screen.queryByText("One moment…")).toBeNull();
  expect((email as HTMLButtonElement).disabled).toBe(false);
});
