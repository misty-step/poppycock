import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";

// No deployment or cloud credentials. Exercise the exact built Worker in workerd.
const port = await new Promise((resolve) => {
  const server = createServer();
  server.listen(0, "127.0.0.1", () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});
const origin = `http://127.0.0.1:${port}`;
const preview = process.env.POPPYCOCK_BACKEND_PREVIEW === "true";
const config = JSON.parse(
  await readFile(preview ? "wrangler.backend-preview.jsonc" : "wrangler.jsonc", "utf8"),
);
const cloudflareBackend = preview || config.vars.NEXT_PUBLIC_CONVEX_URL === "/backend";
const child = spawn(
  "pnpm",
  [
    "exec",
    "wrangler",
    "dev",
    ...(preview ? ["--config", "wrangler.backend-preview.jsonc"] : []),
    "--port",
    String(port),
    "--ip",
    "127.0.0.1",
    "--inspector-port",
    "0",
    "--local",
  ],
  {
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  },
);
const closed = new Promise((resolve) => child.once("close", resolve));
let output = "";
child.stdout.on("data", (data) => {
  output = (output + data).slice(-8000);
});
child.stderr.on("data", (data) => {
  output = (output + data).slice(-8000);
});
try {
  const revision = process.env.POPPYCOCK_REVISION;
  const version = JSON.parse(await readFile(".release-please-manifest.json", "utf8"))["."];
  for (let attempt = 0; ; attempt++) {
    try {
      const bodies = [];
      for (const path of ["/health", "/api/health"]) {
        const response = await fetch(`${origin}${path}`, { signal: AbortSignal.timeout(2000) });
        assert.equal(response.status, cloudflareBackend ? 503 : 200);
        assert.equal(response.headers.get("cache-control"), "no-store");
        const health = await response.json();
        assert.equal(health.version, version);
        if (revision) assert.equal(health.revision, revision);
        assert.equal(health.release, revision || `${version}+development`);
        assert.equal(health.environment, config.vars.SENTRY_ENVIRONMENT);
        assert.equal(health.backend, cloudflareBackend ? "cloudflare-do" : "fiery-spaniel-734");
        // No local account secret or migrations: reported, never a guest-play dependency.
        assert.ok(["off", "unavailable"].includes(health.signIn), `signIn: ${health.signIn}`);
        assert.deepEqual(health.links, { openapi: "/openapi.json", llms: "/llms.txt" });
        if (cloudflareBackend) {
          assert.equal(health.ok, false);
          assert.equal(health.status, "unavailable");
          assert.equal(health.backendReady, false);
        } else {
          assert.equal(health.ok, true);
        }
        bodies.push(health);
      }
      assert.deepEqual(bodies[1], bodies[0]);
      break;
    } catch (error) {
      if (attempt === 59 || child.exitCode !== null) throw error;
      await delay(1000);
    }
  }
  const home = await fetch(`${origin}/`, { signal: AbortSignal.timeout(10_000) });
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Poppycock/);
  const notes = await fetch(`${origin}/changelog`, { signal: AbortSignal.timeout(10_000) });
  assert.equal(notes.status, 200);
  const notesHtml = await notes.text();
  assert.match(notesHtml, /Changelog/);
  assert.match(notesHtml, /Previously shipped updates/);
  assert.match(notesHtml, /1,386 sourced cards across 51 packs/);
  assert.doesNotMatch(notesHtml, /Unreleased/);
  const openapiRes = await fetch(`${origin}/openapi.json`, { signal: AbortSignal.timeout(10_000) });
  assert.equal(openapiRes.status, 200);
  const openapi = await openapiRes.json();
  assert.equal(openapi.openapi, "3.1.0");
  assert.equal(openapi.info.version, version);
  const llmsRes = await fetch(`${origin}/llms.txt`, { signal: AbortSignal.timeout(10_000) });
  assert.equal(llmsRes.status, 200);
  assert.match(llmsRes.headers.get("content-type") ?? "", /^text\/plain/);
  assert.match(await llmsRes.text(), /Poppycock/);
  const avatarsRes = await fetch(`${origin}/api/v1/avatars`, {
    signal: AbortSignal.timeout(10_000),
  });
  assert.equal(avatarsRes.status, 200);
  const avatars = await avatarsRes.json();
  assert.equal(avatars.count, 48);
  console.log(
    "Built Worker: /health + /api/health identity, /openapi.json, /llms.txt, /api/v1/avatars, home, and canonical notes passed in workerd.",
  );
} catch (error) {
  console.error(output);
  throw error;
} finally {
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
  await closed;
}
