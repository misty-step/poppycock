import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { checkProperty, gen } from "@anomaly/tear/pbt";
import { expect, it } from "vitest";
import { accountRequest, signInStatus } from "../cloudflare/accounts";

const origin = "https://game.example";
const email = "reader@example.org";
const schema = readFileSync("migrations/0001_accounts.sql", "utf8");
it("keeps accounts off without their own bindings", async () => {
  const status = await accountRequest(new Request(origin + "/api/auth/status"), {});
  expect(await status.json()).toEqual({ enabled: false });
  expect((await accountRequest(new Request(origin + "/api/auth/get-session"), {})).status).toBe(
    404,
  );
});

it("reports sign-in ready only when the account database can serve it", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const env = {
      AUTH_DB: db,
      AUTH_MAIL: { send: async () => undefined },
      AUTH_FROM: "table@example.org",
      BETTER_AUTH_URL: origin,
      BETTER_AUTH_SECRET: crypto.randomUUID(),
    };
    const status = async () =>
      (await accountRequest(new Request(origin + "/api/auth/status"), env)).json();
    expect(await signInStatus({})).toBe("off");
    expect(await signInStatus({ ...env, BETTER_AUTH_SECRET: "short" })).toBe("off");
    expect(await signInStatus(env)).toBe("unavailable");
    expect(await status()).toEqual({ enabled: false });
    db.exec(schema);
    expect(await signInStatus(env)).toBe("ready");
    expect(await status()).toEqual({ enabled: true });
    expect(
      await signInStatus({
        ...env,
        AUTH_DB: {
          prepare: () => {
            throw new Error("down");
          },
        },
      }),
    ).toBe("unavailable");
  } finally {
    db.close();
  }
});

it("keeps sign-in codes single-use and sign-out final", async () => {
  const report = await checkProperty(
    {
      name: "account lifecycle",
      seed: 4242,
      maxRuns: 20,
      failureDir: "test-results/tear",
      replay: process.env.ACCOUNT_REPLAY,
    },
    gen.array(gen.constantFrom("logout", "foreign", "retry", "reload"), {
      minLength: 1,
      maxLength: 5,
    }),
    async (history) => {
      const db = new DatabaseSync(":memory:");
      try {
        db.exec(schema);
        let code = "";
        const env = {
          AUTH_DB: db,
          AUTH_FROM: "table@example.org",
          BETTER_AUTH_URL: origin,
          BETTER_AUTH_SECRET: crypto.randomUUID(),
          AUTH_MAIL: {
            async send({ text }: { text: string }) {
              code = text.match(/\d{6}/)![0];
            },
          },
        };
        let cookie = "";
        function call(route: string, body?: object, source = origin) {
          return accountRequest(
            new Request(origin + "/api/auth/" + route, {
              method: body ? "POST" : "GET",
              body: JSON.stringify(body),
              headers: {
                origin: source,
                cookie,
                "Content-Type": "application/json",
                "cf-connecting-ip": "192.0.2.1",
              },
            }),
            env,
          );
        }
        expect((await call("email-otp/send-verification-otp", { email, type: "sign-in" })).ok).toBe(
          true,
        );
        expect(code).toHaveLength(6);
        const login = await call("sign-in/email-otp", { email, otp: code });
        expect(login.ok).toBe(true);
        cookie = login.headers
          .getSetCookie()
          .map((line) => line.split(";")[0])
          .join("; ");
        let active = true;
        for (const action of history) {
          if (action === "logout") {
            expect((await call("sign-out", {})).ok).toBe(true);
            active = false;
          }
          if (action === "foreign")
            expect((await call("sign-out", {}, "https://outside.example")).status).toBe(403);
          if (action === "retry")
            expect((await call("sign-in/email-otp", { email, otp: code })).ok).toBe(false);
          // Intentionally keep presenting the original cookie, even after sign-out.
          const current = await (await call("get-session")).json();
          expect(current?.user?.email).toBe(active ? email : undefined);
        }
      } finally {
        db.close();
      }
    },
  );
  console.info(
    "Account history",
    JSON.stringify(report, (_, v) => (typeof v === "bigint" ? String(v) : v)),
  );
}, 30000);
