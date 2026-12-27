import { chromium, expect } from "@playwright/test";
import { ConvexHttpClient } from "convex/browser";
import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { api } from "../convex/_generated/api.js";
import { cloudflareLocalTarget, cloudflarePreviewTarget } from "./smoke-target.mjs";
import {
  parlorRevision,
  captureSmokeScreenshot,
  createSmokeEvidence,
  waitForRenderedPhase,
} from "./smoke-evidence.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
let target;
const accessHeaders = {};
if (process.env.POPPYCOCK_CLOUDFLARE_PREVIEW_ORIGIN !== undefined) {
  if (process.env.POPPYCOCK_CLOUDFLARE_LOCAL_ORIGIN || process.env.POPPYCOCK_BASE_URL) {
    throw new Error("Preview smoke cannot override its isolated frontend/backend.");
  }
  target = cloudflarePreviewTarget(process.env.POPPYCOCK_CLOUDFLARE_PREVIEW_ORIGIN);
  const id = process.env.POPPYCOCK_PREVIEW_ACCESS_CLIENT_ID;
  const secret = process.env.POPPYCOCK_PREVIEW_ACCESS_CLIENT_SECRET;
  if (!id || !secret) throw new Error("The named preview Access verifier credential is required.");
  accessHeaders["CF-Access-Client-ID"] = id;
  accessHeaders["CF-Access-Client-Secret"] = secret;
} else if (process.env.POPPYCOCK_CLOUDFLARE_LOCAL_ORIGIN !== undefined) {
  target = cloudflareLocalTarget(process.env.POPPYCOCK_CLOUDFLARE_LOCAL_ORIGIN);
  if (process.env.POPPYCOCK_BASE_URL && process.env.POPPYCOCK_BASE_URL !== target.base) {
    throw new Error("Cloudflare local smoke cannot override the loopback frontend.");
  }
} else {
  const local = parseEnv(await readFile(join(root, ".env.local"), "utf8"));
  if (local.POPPYCOCK_LOCAL !== "true" || !local.CONVEX_DEPLOYMENT?.startsWith("anonymous:")) {
    throw new Error(
      "Smoke play is restricted to this checkout's anonymous local deployment. Run pnpm bootstrap and pnpm dev first.",
    );
  }
  target = {
    base: process.env.POPPYCOCK_BASE_URL ?? "http://localhost:3210",
    backend: local.NEXT_PUBLIC_CONVEX_URL,
  };
}
const base = target.base;
const client = new ConvexHttpClient(
  target.backend,
  process.env.POPPYCOCK_CLOUDFLARE_PREVIEW_ORIGIN
    ? {
        fetch: (url, init) => {
          if (new URL(url).origin !== base)
            throw new Error("Smoke transport left the selected origin.");
          const headers = new Headers(init?.headers);
          for (const [key, value] of Object.entries(accessHeaders)) headers.set(key, value);
          return fetch(url, { ...init, headers });
        },
      }
    : {},
);
const evidence = await createSmokeEvidence(
  root,
  process.env.POPPYCOCK_CLOUDFLARE_LOCAL_ORIGIN ? "cloudflare-local" : "local",
);
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});
const players = {};
const report = {
  sourceRevision: process.env.POPPYCOCK_REVISION ?? "working-tree",
  parlorRevision: await parlorRevision(root),
  startedAt: new Date().toISOString(),
  origin: base,
  rounds: [],
  checks: [],
  screenshots: [],
};

async function capture(name, filename, expectedPhase) {
  const page = players[name].page;
  if (expectedPhase) await waitForRenderedPhase(page, expectedPhase);
  if (await page.locator(".action-dock").count()) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  }
  await captureSmokeScreenshot(page, join(evidence, filename));
  report.screenshots.push(filename);
}

async function checkPhoneTargets(controls, minHeight = 44) {
  await expect(controls.first()).toBeVisible();
  for (const control of await controls.all()) {
    const { width, height } = await control.evaluate((el) => ({
      width: el.offsetWidth,
      height: el.offsetHeight,
    }));
    expect(height, control.toString()).toBeGreaterThanOrEqual(minHeight);
    expect(width, control.toString()).toBeGreaterThanOrEqual(44);
  }
}

async function checkPhoneCitation(scope) {
  const citation = scope.locator(".citation");
  await expect(citation.getByRole("link")).toBeVisible();
  for (const control of await citation.locator("a, summary").all()) {
    expect(await control.evaluate((element) => element.offsetHeight)).toBeGreaterThanOrEqual(44);
  }
}

async function credentials(name) {
  return players[name].page.evaluate(() => ({
    guestToken: JSON.parse(localStorage.getItem("poppycock:credential")).token,
    roomId: localStorage.getItem("poppycock:room"),
  }));
}
async function view(name) {
  return client.query(api.game.view, await credentials(name));
}
async function room(name) {
  return client.query(api.rooms.getRoomState, await credentials(name));
}
async function joinTable(name, code) {
  const page = players[name].page;
  await page.getByRole("tab", { name: "Join table", exact: true }).click();
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Room code").fill(code);
  await page.getByRole("button", { name: "Join table", exact: true }).click();
  await expect(page.locator(".room-code strong")).toHaveText(code);
}
async function phase(name, expected) {
  await expect.poll(async () => (await view(name))?.phase, { timeout: 15000 }).toBe(expected);
  await waitForRenderedPhase(players[name].page, expected);
}
const optionText = (text) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/\s+/gu, " ")
    .replace(/[.!?]+$/u, "")
    .trim();

// Exercise a real scrolled phone, with another player still to act so the
// server returns a receipt in this phase rather than dealing the next one.
async function sealOnPhone(page, button, receipt) {
  await expect(button).toBeEnabled();
  const before = await page.evaluate(async () => {
    window.scrollTo(0, 100);
    await new Promise(requestAnimationFrame);
    return { top: scrollY, start: performance.timeOrigin };
  });
  expect(before.top).toBeGreaterThan(0);
  await button.click();
  await expect(receipt).toBeVisible();
  const after = await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return { top: scrollY, start: performance.timeOrigin };
  });
  expect(after).toEqual(before);
}

async function voteFor(name, text, checkReceipt = false) {
  const page = players[name].page;
  await page
    .locator("label.option")
    .filter({ hasText: optionText(text) })
    .click();
  const lock = page.getByRole("button", { name: "Lock vote", exact: true });
  if (checkReceipt) await sealOnPhone(page, lock, page.locator("[data-accepted=true]"));
  else await lock.click();
  await expect
    .poll(async () => (await view(name)).voted || (await view(name)).phase === "reveal", {
      timeout: 15000,
    })
    .toBe(true);
}

try {
  for (const name of ["Ada", "Bea", "Cy", "Dax"]) {
    const context = await browser.newContext({
      extraHTTPHeaders: accessHeaders,
      viewport: name === "Ada" ? { width: 1440, height: 1100 } : { width: 390, height: 844 },
      deviceScaleFactor: 1,
    });
    if (process.env.POPPYCOCK_CLOUDFLARE_PREVIEW_ORIGIN) {
      await context.route("**/*", (route) =>
        new URL(route.request().url()).origin === base ? route.continue() : route.abort(),
      );
    }
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    players[name] = { context, page };
    if (name === "Ada") {
      await page.route("**/api/guest", (route) => route.abort("failed"), { times: 3 });
    }
    await page.goto(base);
    if (name === "Ada") {
      const reconnect = page.getByRole("button", { name: "Reconnect", exact: true });
      await expect(reconnect).toBeVisible();
      await expect(page.getByRole("contentinfo")).toHaveCount(0);
      expect((await context.cookies()).some((cookie) => cookie.name.includes("continuity"))).toBe(
        false,
      );
      await capture("Ada", "guest-acquire-interrupted.png");
      const issuance = page.waitForResponse(
        (response) =>
          response.url() === `${base}/api/guest` && response.request().method() === "POST",
      );
      await reconnect.click();
      const response = await issuance;
      expect(response.request().postDataJSON()).toEqual({ mode: "acquire" });
      expect(response.status()).toBe(200);
      await expect(reconnect).toBeHidden();
      report.checks.push(
        "Initial guest retries fail before a cookie is set; Reconnect acquires a real session without reloading.",
      );
    }
    await expect(page.getByLabel("Your name")).toBeVisible();
  }
  report.browserSecurity = await players.Ada.page.evaluate(() => ({
    secureContext: window.isSecureContext,
    randomUuidAvailable: typeof crypto.randomUUID === "function",
    randomValuesAvailable: typeof crypto.getRandomValues === "function",
  }));
  for (const [name, size] of [
    ["Ada", "desktop"],
    ["Bea", "phone"],
  ]) {
    const page = players[name].page;
    await expect(page.getByRole("tab", { name: "Create table" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Join table" })).toBeVisible();
    await expect(page.getByText(/practice|biblioklept/i)).toHaveCount(0);
    await expect(page.getByRole("banner")).not.toContainText("Misty Step");
    await expect(page.locator('header img[src="/brand/rooster.webp"]')).toBeVisible();
    const footer = page.getByRole("contentinfo");
    const footerTop = await footer.evaluate((el) => el.getBoundingClientRect().top);
    expect(footerTop).toBeGreaterThanOrEqual(page.viewportSize().height);
    await footer.scrollIntoViewIfNeeded();
    await expect(footer).toBeInViewport();
    await page.evaluate(() => window.scrollTo(0, 0));
    for (const [label, href] of [
      [/Misty Step/i, "https://mistystep.io"],
      [/Parlor/i, "https://parlor.mistystep.io"],
      [/Changelog/i, "/changelog"],
      [/Privacy/i, "/privacy"],
      [/Terms/i, "/terms"],
    ]) {
      const link = footer.getByRole("link", { name: label });
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute("href", href);
    }
    await expect(footer.locator('img[src="/brand/after-hours.webp"][alt=""]')).toBeVisible();
    if (size === "phone") {
      await checkPhoneTargets(footer.getByRole("link"));
      await checkPhoneTargets(page.locator("header button"));
      await checkPhoneTargets(page.getByRole("button", { name: "Create table", exact: true }), 48);
    }
    await capture(name, `front-door-${size}.png`);
    await page.getByRole("button", { name: "How to play" }).click();
    const scores = page.getByRole("dialog").locator("dl dd");
    await expect(scores).toHaveText(["+2 points", "+1 point", "+2 points"]);
    const rows = await scores.evaluateAll((scores) =>
      scores.map((score) => {
        const points = score.getBoundingClientRect();
        const rule = score.previousElementSibling.getBoundingClientRect();
        return { right: points.right, offset: points.top - rule.top };
      }),
    );
    for (const row of rows) {
      expect(Math.abs(row.offset)).toBeLessThan(2);
      expect(Math.abs(row.right - rows[0].right)).toBeLessThan(2);
    }
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  const home = players.Ada.page;
  const initialDocument = await home.evaluate(() => performance.timeOrigin);
  for (const heading of ["Privacy", "Terms of play"]) {
    await home
      .getByRole("contentinfo")
      .getByRole("link", { name: heading.split(" ")[0] })
      .click();
    await expect(home.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await home.getByRole("link", { name: "Back to game" }).click();
    await expect(home.getByLabel("Your name")).toBeVisible();
  }
  expect(await home.evaluate(() => performance.timeOrigin)).toBe(initialDocument);
  await home.getByRole("button", { name: /Theme is system/ }).click();
  await home.getByRole("button", { name: /Theme is light/ }).click();
  await home.reload();
  await expect(home.locator("html")).toHaveAttribute("data-mb-theme", "dark");
  await expect(home.getByLabel("Your name")).toBeVisible();
  await home.getByRole("button", { name: /Theme is dark/ }).click();
  await expect(home.locator("html")).not.toHaveAttribute("data-mb-theme");
  report.checks.push(
    "Desktop and phone offer create and join without practice. The illustrated footer links to Misty Step, Parlor and the changelog.",
    "Rules keep points aligned on desktop and phone. Privacy and Terms each open and return to the game.",
    "Theme persists across reload and resets to system.",
  );
  await players.Ada.page.getByLabel("Your name").fill("Ada");
  await players.Ada.page.getByRole("button", { name: "Create table", exact: true }).click();
  await expect(players.Ada.page.locator(".room-code strong")).toBeVisible();
  const code = await players.Ada.page.locator(".room-code strong").innerText();
  const desktop = home.viewportSize();
  await home.setViewportSize({ width: 390, height: 844 });
  const lobbyFooter = home.getByRole("contentinfo");
  await expect(lobbyFooter).toBeVisible();
  expect(await lobbyFooter.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(
    844,
  );
  for (const label of ["Privacy", "Terms"]) {
    await expect(lobbyFooter.getByRole("link", { name: label })).toHaveAttribute(
      "href",
      "/" + label.toLowerCase(),
    );
  }
  await checkPhoneTargets(lobbyFooter.getByRole("link"));
  await home.setViewportSize(desktop);
  const qrName = `Scan to join table ${code}`;
  const lobbyQr = home.getByRole("img", { name: qrName });
  await expect(lobbyQr).toBeVisible();
  const lobbyWidth = await lobbyQr.evaluate((el) => el.getBoundingClientRect().width);
  await home.getByRole("button", { name: "Open invitation" }).click();
  const invitation = home.getByRole("dialog").getByRole("img", { name: qrName });
  await expect(invitation).toBeVisible();
  expect(await invitation.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(
    lobbyWidth * 1.5,
  );
  await home.keyboard.press("Escape");
  await expect(home.getByRole("dialog")).toBeHidden();
  report.checks.push(
    "Single-host phone lobby keeps the footer below the fold. Open invitation enlarges the desktop QR.",
  );
  await joinTable("Bea", code);
  await joinTable("Cy", code);
  await expect(players.Ada.page.locator(".player-row")).toHaveCount(3);
  // WebKit can emit a second offline event when the network comes back.
  // Without any online event, a fresh response must clear the interruption.
  const lobbyStart = players.Ada.page.getByRole("button", { name: "Start game", exact: true });
  await expect(lobbyStart).toBeEnabled();
  await players.Ada.page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(lobbyStart).toBeDisabled();
  await expect(lobbyStart).toBeEnabled({ timeout: 15000 });
  report.checks.push("A stale offline event clears on a live connection without a reload.");
  const initialIds = {};
  for (const name of ["Ada", "Bea", "Cy"]) initialIds[name] = (await room(name)).viewerPlayerId;
  expect(new Set(Object.values(initialIds)).size).toBe(3);
  await players.Ada.page.locator(".room-code").click();
  await expect(
    players.Ada.page.getByRole("img", { name: `Scan to join table ${code}` }),
  ).toBeVisible();
  await capture("Ada", "lobby-desktop.png");
  await players.Ada.page.keyboard.press("Escape");
  report.checks.push(
    "Three independent guest identities join by code; real Parlor QR invitation renders in the lobby.",
  );
  await players.Ada.page.getByRole("button", { name: "Start game", exact: true }).click();
  await phase("Ada", "writing");
  const questions = new Set();
  let host = "Ada";
  let savedGameId;
  for (let round = 1; round <= 6; round += 1) {
    const writing = await view("Ada");
    expect(writing.round).toBe(round);
    expect(writing.phase).toBe("writing");
    expect(questions.has(writing.prompt.question)).toBe(false);
    questions.add(writing.prompt.question);
    savedGameId = writing.gameId;
    expect(writing.options).toEqual([]);
    expect(writing.truth).toBeUndefined();
    expect(writing.source).toBeUndefined();
    if (round === 1) {
      await expect(
        players.Bea.page.getByRole("textbox", { name: "Your answer", exact: true }),
      ).toBeVisible();
      const bea = players.Bea.page;
      await expect(bea.getByLabel("How a round works")).toBeVisible();
      await bea.getByRole("button", { name: "Got it" }).click();
      await expect(players.Cy.page.getByLabel("How a round works")).toBeVisible();
      await bea.getByRole("button", { name: "Cy", exact: true }).click();
      await bea.getByRole("button", { name: "Mute sound" }).click();
      await bea.reload();
      await expect(bea.getByRole("button", { name: "Cy", exact: true })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(bea.getByLabel("How a round works")).toHaveCount(0);
      await bea.getByRole("button", { name: "Turn sound on" }).click();
      await capture("Bea", "writing-phone.png", "writing");
      await expect(
        client.query(api.game.view, { roomId: (await credentials("Ada")).roomId }),
      ).rejects.toThrow();
      report.checks.push(
        "Unauthenticated room game read rejected; writing hides truth, source, and options.",
      );
    }
    if (round === 2) {
      const bea = players.Bea.page;
      await expect(players.Cy.page.locator('[data-round="2"]')).toBeVisible();
      await expect(players.Cy.page.getByLabel("How a round works")).toHaveCount(0);
      await bea.reload();
      await bea.getByRole("button", { name: "Round book" }).click();
      const book = bea.getByRole("dialog", { name: "Round book" });
      await expect(book.getByRole("button", { name: "Round 1", exact: true })).toBeVisible();
      await expect(book.getByRole("button", { name: "Round 2", exact: true })).toHaveCount(0);
      await expect(book.locator(".truth-slip h3")).toHaveText(report.rounds[0].truth);
      await checkPhoneCitation(book);
      await checkPhoneTargets(book.getByRole("button"));
      await capture("Bea", "round-book-phone.png");
      await bea.keyboard.press("Escape");
      await expect(book).toBeHidden();
    }
    if (round === 4) {
      await joinTable("Dax", code);
      const spectator = await view("Dax");
      expect(spectator.participant).toBe(false);
      await expect(
        players.Dax.page.getByRole("textbox", { name: "Your answer", exact: true }),
      ).toHaveCount(0);
      await expect(
        client.mutation(api.game.submit, {
          gameId: savedGameId,
          round,
          guestToken: (await credentials("Dax")).guestToken,
          text: "An unauthorized spectator bluff",
        }),
      ).rejects.toThrow("MATCH_PARTICIPANT_REQUIRED");
      report.checks.push(
        "Late joiner can watch but cannot submit; immutable three-player eligibility preserved.",
      );
      await players.Cy.context.setOffline(true);
      await expect(
        players.Cy.page.getByText("Reconnecting. Keep this page open", { exact: false }),
      ).toBeVisible({ timeout: 15000 });
      await capture("Cy", "offline-phone.png", "writing");
      await players.Cy.context.setOffline(false);
      await players.Cy.page.reload();
      await expect(
        players.Cy.page.getByRole("textbox", { name: "Your answer", exact: true }),
      ).toBeVisible();
      expect((await room("Cy")).viewerPlayerId).toBe(initialIds.Cy);
      report.checks.push(
        "Phone network interruption and reload preserve the same player and current turn.",
      );
    }
    const bluffs =
      round === 2
        ? {
            Ada: "A small clock operated by beetles.",
            Bea: "A small clock operated by beetles.",
            Cy: "A ceremonial hat for the town's shortest person.",
          }
        : {
            Ada: `A tiny brass umbrella used by watchmakers, variation ${round}.`,
            Bea: `A ceremonial spoon for measuring the afternoon breeze, variation ${round}.`,
            Cy: `A secret handshake performed entirely with the elbows, variation ${round}.`,
          };
    for (const name of ["Ada", "Bea", "Cy"]) {
      await players[name].page.getByLabel("Your answer").fill(bluffs[name]);
      const page = players[name].page;
      const submit = page.getByRole("button", { name: "Submit answer", exact: true });
      if (round === 1 && name === "Bea") {
        await sealOnPhone(page, submit, page.locator(".deal-receipt.sealed"));
      } else await submit.click();
      await expect.poll(async () => (await view(name)).submitted, { timeout: 15000 }).toBe(true);
    }
    await phase("Ada", "voting");
    const voting = await view("Ada");
    expect(voting.source).toBeUndefined();
    for (const option of voting.options) {
      expect(option.truth).toBeUndefined();
      expect(option.authors).toBeUndefined();
      expect(option.voters).toBeUndefined();
    }
    const knownBluffs = Object.values(bluffs).map(optionText);
    const truth = voting.options.find((option) => !knownBluffs.includes(option.text));
    expect(truth).toBeDefined();
    const own = voting.options.find((option) => option.own);
    await expect(
      client.mutation(api.game.vote, {
        gameId: savedGameId,
        round,
        guestToken: (await credentials("Ada")).guestToken,
        optionId: own.id,
      }),
    ).rejects.toThrow("SELF_VOTE_NOT_ALLOWED");
    const beforeRetry = voting.submissionCount;
    await client.mutation(api.game.submit, {
      gameId: savedGameId,
      round,
      guestToken: (await credentials("Ada")).guestToken,
      text: bluffs.Ada,
    });
    expect((await view("Ada")).submissionCount).toBe(beforeRetry);
    if (round === 1) await capture("Bea", "voting-phone.png", "voting");
    if (round === 1)
      await players.Ada.page.getByRole("checkbox", { name: /Turn over one vote/ }).check();
    await voteFor("Ada", truth.text);
    if (round === 1) {
      const ada = players.Ada.page;
      await ada.reload();
      await expect(ada.getByRole("checkbox", { name: /Turn over one vote/ })).toBeChecked();
      await expect(ada.locator("[data-accepted=true] .option-text")).toHaveText(truth.text);
      expect(await client.query(api.game.recap, await credentials("Ada"))).toEqual([]);
      expect((await view("Cy")).ownVoteId).toBeUndefined();
    }
    await voteFor("Bea", round === 2 ? truth.text : bluffs.Ada, round === 1);
    if (round === 1)
      report.checks.push(
        "Phone answer and vote receipts preserve scroll and document. Policy links stay in the same document.",
      );
    await voteFor("Cy", bluffs.Bea);
    await phase("Ada", "reveal");
    const reveal = await view("Ada");
    expect(optionText(reveal.truth)).toBe(truth.text);
    expect(reveal.source.url).toMatch(/^https:\/\//);
    expect(reveal.players.map((p) => p.roundPoints)).toEqual(round === 2 ? [3, 3, 0] : [3, 1, 0]);
    expect(reveal.options.find((option) => option.truth).authors).toEqual([]);
    if (round === 2)
      expect(reveal.options.find((option) => option.text === bluffs.Ada).authors.sort()).toEqual(
        [initialIds.Ada, initialIds.Bea].sort(),
      );
    report.rounds.push({
      round,
      question: reveal.prompt.question,
      category: reveal.prompt.category,
      truth: reveal.truth,
      source: reveal.source.url,
      scores: reveal.players.map((p) => ({ name: p.name, score: p.score, gained: p.roundPoints })),
    });
    if (round === 1) {
      const ada = players.Ada.page,
        bea = players.Bea.page;
      await expect(bea.getByText("Called it! Cy took the bait.")).toBeVisible();
      await expect(ada.locator(".truth-slip")).toHaveCount(0);
      await expect(ada.locator(".deal-chips, .deal-scoreboard, .deal-payoff")).toHaveCount(0);
      await expect(ada.getByRole("button", { name: "Share result" })).toHaveCount(0);
      await expect(bea.locator(".deal-shared")).toContainText("Ada fooled Bea.");
      await expect(bea.locator(".deal-shared")).toContainText("Bea fooled Cy.");
      await expect(bea.getByRole("button", { name: "Share result" })).toBeVisible();
      await ada.getByRole("button", { name: "Turn it over" }).click();
      await expect(ada.locator(".turnover")).toContainText(/fooled|Two points/);
      await capture("Ada", "first-reading.png", "reveal");
      await ada.getByRole("button", { name: "Next vote" }).click();
      await ada.getByRole("button", { name: "Show all results" }).click();
      await expect(ada.locator(".truth-slip h2")).toHaveText(reveal.truth);
      await ada
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"], { origin: base })
        .catch(() => {});
      // Exercise the copy path even on browsers that offer a native share sheet.
      await ada.evaluate(() => {
        Object.defineProperty(navigator, "share", { value: undefined });
      });
      await ada.getByRole("button", { name: "Share result" }).click();
      const copiedBtn = ada.getByRole("button", { name: "Result copied" });
      const fallbackBox = ada.getByLabel("Copy this round result");
      await expect(copiedBtn.or(fallbackBox)).toBeVisible();
      const sharedText = (await fallbackBox.isVisible())
        ? await fallbackBox.inputValue()
        : await ada.evaluate(() => navigator.clipboard.readText());
      expect(sharedText).toContain("Poppycock · Round 1 of 6");
      expect(sharedText).toContain(reveal.truth);
      expect(sharedText).toContain("Ada fooled Bea.");
      expect(sharedText).toContain("Scores: Ada 3 (+3), Bea 1 (+1), Cy 0");
      await bea.getByRole("button", { name: "Replay votes" }).click();
      await bea.getByRole("button", { name: "Turn it over" }).click();
      await expect(bea.locator(".turnover")).toContainText(/fooled|Two points/);
      await capture("Bea", "replay-phone.png", "reveal");
      await bea.keyboard.press("Escape");
      await expect(bea.getByRole("dialog")).toBeHidden();
      report.checks.push(
        "Private prediction and mute survive reload. Accepted ballot survives reload. One screen reads votes individually while another shows results and replay.",
      );
      await capture("Ada", "reveal-desktop.png", "reveal");
      await checkPhoneTargets(bea.locator(".deal-recap-actions :is(a, button)"));
      await capture("Bea", "reveal-phone.png", "reveal");
    }
    const phone = players.Bea.page;
    await checkPhoneCitation(phone.locator(".deal-reveal-cards"));
    await expect(phone.locator(".deal-chip small")).toHaveText(
      reveal.players.map(({ score }) => `${score} ${score === 1 ? "pt" : "pts"}`),
    );
    for (const player of reveal.players) {
      const row = phone
        .locator(".deal-score-row")
        .filter({ has: phone.locator(".deal-score-name b", { hasText: player.name }) });
      await expect(row.locator(".deal-score-delta")).toHaveText(
        (player.roundPoints ? "+" : "") + player.roundPoints + " this round",
      );
      await expect(row.locator(".deal-score-total b")).toHaveText(String(player.score));
    }
    if (round === 2) {
      const shared = phone.locator(".deal-score-why").filter({ hasText: "Shared bluff" });
      await expect(shared).toHaveCount(2);
      await expect(shared).toHaveText([/fooled Cy \+1/, /fooled Cy \+1/]);
    }
    if (round === 3) {
      await players.Ada.page.getByRole("button", { name: "Table options", exact: true }).click();
      await players.Ada.page.getByRole("menuitem", { name: "Leave table", exact: true }).click();
      await players.Ada.page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Leave table", exact: true })
        .click();
      await expect(players.Ada.page.getByLabel("Your name")).toBeVisible();
      expect((await room("Bea")).room.hostPlayerId).toBe(initialIds.Bea);
      await joinTable("Ada", code);
      expect((await room("Ada")).viewerPlayerId).toBe(initialIds.Ada);
      expect((await view("Ada")).participant).toBe(true);
      host = "Bea";
      await capture("Bea", "host-change-phone.png", "reveal");
      report.checks.push(
        "Explicit host departure transfers host to Bea; rejoining Ada keeps identity, scores, and match eligibility.",
      );
    }
    await players[host].page
      .getByRole("button", {
        name: round === 6 ? "Final scores" : "Next round",
        exact: true,
      })
      .click();
    await phase("Ada", round === 6 ? "finished" : "writing");
  }
  const final = await view("Ada");
  expect(final.players.map((p) => ({ name: p.name, score: p.score }))).toEqual([
    { name: "Ada", score: 18 },
    { name: "Bea", score: 8 },
    { name: "Cy", score: 0 },
  ]);
  expect((await room("Bea")).activeMatch).toBeNull();
  const finale = players.Bea.page;
  await expect(finale.locator("[data-finished=true] h1")).toBeInViewport();
  await finale.getByRole("button", { name: "Next bluff" }).click();
  await expect(finale.locator(".highlights p")).toHaveText("2 of 11 tied bluffs");
  await finale.getByRole("button", { name: "Round book" }).click();
  await expect(finale.locator(".book-tabs button")).toHaveCount(6);
  await finale.getByRole("button", { name: "Round 2", exact: true }).click();
  await expect(finale.locator(".round-book .truth-slip h3")).toHaveText(report.rounds[1].truth);
  await finale.keyboard.press("Escape");
  report.checks.push(
    "Phone footer links, header buttons, result controls and citations meet the minimum touch sizes.",
    "Round book showed only the prior result after reload, all six results at the finish, and credit for tied bluffs.",
  );
  await capture("Ada", "final-standings-desktop.png", "finished");
  await capture("Bea", "final-standings-phone.png", "finished");
  report.finalScores = final.players.map((p) => ({ name: p.name, score: p.score }));
  report.checks.push(
    "Six rounds have authoritative expected scores18/8/0, private shuffled choices, duplicate-bluff attribution, rejected self-votes, and idempotent submission retries.",
  );
  await players.Bea.page.getByRole("button", { name: "Play again", exact: true }).click();
  await phase("Dax", "writing");
  const rematch = await view("Dax");
  expect(rematch.gameId).not.toBe(savedGameId);
  expect(await client.query(api.game.recap, await credentials("Dax"))).toEqual([]);
  expect(rematch.participant).toBe(true);
  expect(rematch.playerCount).toBe(4);
  expect(rematch.players.every((p) => p.score === 0)).toBe(true);
  expect(questions.has(rematch.prompt.question)).toBe(false);
  await capture("Dax", "rematch-phone.png", "writing");
  for (const name of ["Bea", "Cy", "Dax"]) {
    expect(
      await players[name].page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  report.checks.push(
    "Rematch includes former spectator, resets all scores, draws unseen content, and fits390px screens without horizontal overflow.",
  );
  report.completedAt = new Date().toISOString();
  report.result = "passed";
  await writeFile(join(evidence, "multiplayer-smoke.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(
    JSON.stringify(
      {
        result: report.result,
        rounds: report.rounds.length,
        finalScores: report.finalScores,
        checks: report.checks,
        evidence: join(evidence, "multiplayer-smoke.json"),
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
