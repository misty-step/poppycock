# Poppycock

<p align="center"><img src="public/brand/rooster.webp" width="180" alt="Poppycock logo: the house rooster"></p>

A phone-first bluffing party game for **3–12 people**. One peculiar question, a table of convincing lies, and exactly one truth. Six rounds; no accounts, payments, or AI service required.

Hosted play: **https://poppycock.mistystep.io** — no account. The live [/api/health](https://poppycock.mistystep.io/api/health) (alias [/health](https://poppycock.mistystep.io/health)) identifies the deployed source, version, environment and release; [/changelog](https://poppycock.mistystep.io/changelog) contains release notes. See the [revision-specific verification history](docs/verification.md#verification-history) for historical evidence, not current deployment status.

## Play

1. One person starts a table and shares its four-character code or QR invite.
2. Everyone joins on their own phone. The host starts when at least three players are present.
3. **Write:** invent a plausible answer at your own pace. Once submitted, it stays locked. For bragging rights, privately predict which friend will vote for it. Your pick stays in this tab and carries no points.
4. **Vote:** the real answer and the table’s anonymous, shuffled bluffs appear with uniform lowercase styling, spacing, and terminal punctuation. Pick the truth; you cannot vote for your own answer.
5. **Reveal:** see the truth, its source, who wrote each bluff, and who believed it. Choose to turn over one vote at a time on your phone, or replay them aloud afterward. Any participant can deal the next question when the table is ready. The round book keeps revealed votes available for the rest of the game.
6. Play six untimed rounds, compare final standings and the bluffs that fooled the most people, then rematch in the same room.

A correct vote earns **2 points**. Every person fooled earns each author of that bluff **1 point**. Matching answers appear together, not as duplicate choices. An exact normalized match to the truth earns its author **2 points** and makes that author sit out voting. This is literal answer matching, not semantic grading. Ties share the win.

Writing and voting advance when everyone eligible has finished. Only the host can end a phase early, after confirming. Missing bluffs are skipped and missing votes earn no voting points. If writing ends with no bluffs, the game goes straight to reveal. Nobody gets a free vote for the truth. Anyone who wrote it still earns two points. Simply waiting never reveals answers.

A disconnected participant retains their turn. Explicitly leaving the table releases it. A late joiner watches the current game and can play in the next one. Reloading keeps the same player and their eligibility.

Poppycock opts out of Parlor’s 30-minute match cap. There are no writing, voting, or reveal timers. Parlor still transfers a departed or stale host and abandons a match after everyone has been away for ten minutes; empty-room housekeeping is not a turn timer.

## Story map

[Intent](intent/) defines what players can count on. [Design](intent/design/DESIGN.md)
sets the current look and feel. [Scheduled visits](automations/simulacra/)
map each visitor to promise IDs. [Orders](automations/) check recovery
and guest access alongside the shared packs.

| Story | Overmind promise | What to check |
| --- | --- | --- |
| US-001 | [game/1](intent/game.md) | Create a table, join and start |
| US-002 | [game/2](intent/game.md) | Write, vote, skip and reveal |
| US-003 | [game/3](intent/game.md) | Score six rounds and rematch |
| US-004 | [service/4](intent/service.md) | Recover a game and report service health |
| US-005 | [experience/5](intent/experience.md) | Start from the cover and choose an appearance |
| US-006 | [experience/6](intent/experience.md) | Predict a vote and revisit a reveal |
| US-007 | [experience/7](intent/experience.md) | Play with sound, muted or with reduced motion |

Keep story IDs and promise numbers stable. US-002.4 means criterion 4
under `game/2`. Indent criteria under their story so Overmind reads them
as part of the same promise.

Cloudflare backend migration mapping and the not-yet-cut-over boundary are recorded in
[ADR 002](docs/adr/002-cloudflare-backend.md).
The [cutover/recovery runbook](docs/cloudflare-cutover.md) owns operator steps,
including the dormant rollout, canonical reconciliation and data-safe rollback.

## Local development

Requirements: Node.js 22.12+ and pnpm 11.25.0. The lockfile resolves Manaburn and Parlor from their upstream master branches. No sibling checkout is needed.

```sh
pnpm install --frozen-lockfile
pnpm bootstrap
pnpm dev
```

Open **http://localhost:3210**. The bootstrap uses a real anonymous local Convex deployment, isolated from other projects, with backend ports **3220/3221**. It generates local server secrets and seeds the curated deck. No Convex production account is required. Initial setup needs network access to download dependencies and the Convex local backend binary.

Use separate browser profiles or private windows for separate players. Tabs in one browser deliberately share one guest identity.

For phones on the same network, put the development machine’s LAN IP in both browser-visible URLs in `.env.local`. For example, if that machine is `192.168.1.50`:

```dotenv
NEXT_PUBLIC_CONVEX_URL=http://192.168.1.50:3220
NEXT_PUBLIC_CONVEX_SITE_URL=http://192.168.1.50:3221
```

Restart `pnpm dev`, then open `http://192.168.1.50:3210` on each phone. Next’s dev-only assets allow only the explicitly configured hostname, not wildcard origins. Localhost URLs refer to the phone itself. Ports 3210/3220/3221 must be reachable from that phone; VPNs, guest Wi-Fi isolation, or a firewall can prevent access. The scripts do not change network/firewall policy. A hosted setup should use HTTPS for both application and Convex.

To repeat the browser exercise over that same non-loopback HTTP origin, run `POPPYCOCK_BASE_URL=http://192.168.1.50:3210 pnpm smoke`. This covers the browser security context used by ordinary HTTP LAN development, where `crypto.randomUUID()` is unavailable.

```sh
pnpm check       # upstream package build, application types, regression tests
pnpm build       # production Next.js build
pnpm format      # format game-owned code, not the pinned upstream snapshot
pnpm reset --yes-delete-local-data  # reset only the isolated local game database
```

The local scripts reject production resets and missing configuration rather than switching to fake data. Keep `.env.local` and `.convex/` private and untracked. See `.env.example` for the server/browser environment boundary.

Agents: load the repository-owned [poppycock-verify skill](.agents/skills/poppycock-verify/SKILL.md)
(`skill://poppycock-verify` in Oh My Pi). The [verification guide](docs/verification.md#choose-the-exercise)
selects focused checks and documents the existing six-round/rematch smoke,
browser journeys, evidence inspection, and cleanup. Hosted one-round play
requires separate authorization. Smoke commands default to a fresh ignored
`test-results/` directory; `POPPYCOCK_EVIDENCE_DIR` can select a new directory
but cannot overwrite an existing one. CI retains per-revision local output
without deployment credentials.

## How Parlor is used

This is one application with one game-owned Convex schema, not a game plus a separate room service.

- `@parlor/convex` supplies actual room handlers and the `players`, `rooms`, `roomMembers`, `matches`, and `matchParticipants` tables. Game state extends that schema.
- Game mutations compose `beginMatch`, `requireActiveMatch`, and `completeMatch` with game-specific writes in the same transaction. Immutable match participants govern who may submit and vote.
- `@parlor/auth/server` issues and verifies the access credentials used by those room handlers. The same-origin game endpoint alone may issue a guest credential. A signed HttpOnly continuity cookie preserves identity across short access-token expirations; an arbitrary client-supplied guest ID is never accepted.
- One `@parlor/react` guest provider lives above all room phases. Real Parlor heartbeat, wake-lock, and QR components/controllers serve the room. `@parlor/core` classifies timestamp-based presence against the local display clock; the server controls actual eligibility and host selection.
- A game-owned internal schedule calls Parlor’s bounded abandonment sweeper and schedules cursor continuation. Poppycock starts matches with `hardDeadline: false`; other Parlor consumers retain the default cap unless they explicitly opt out. No scheduled job advances a Poppycock turn.

The [lockfile](pnpm-lock.yaml) records the exact upstream revisions. `pnpm build:parlor` (included in bootstrap, check and build) compiles the six original projects from the installed Parlor monorepo into the ignored `.parlor/` directory. The `@parlor/*` links point there; on a fresh install they resolve after that first build. Run `pnpm test:parlor` to exercise the upstream tests.

### Upgrading an existing timed deployment

An existing database needs a two-stage cutover; deploying the final schema directly would reject its stored `games.deadline` fields.

1. Use a release worktree at [`4d53b0d`](https://github.com/misty-step/poppycock/commit/4d53b0d), the migration-stage revision. Explicitly target the intended Convex deployment with its authorized configuration; do not use anonymous-local configuration for production.
2. Deploy that revision’s Convex backend and run its internal **`untimedMigration:run`** action to completion. It pages through old scheduled turn jobs and games, cancels pending turn deadlines, removes stored clocks, and opts still-active matches out of the total cap. It does not reset rooms, submissions, votes, or scores, or reopen terminal matches. At this revision, `pnpm dev` and `pnpm bootstrap` perform the migration automatically for local databases only.
3. Deploy the current Convex backend, run **`seed:run`** to upsert the pack catalog, and deploy the matching web build. Ask connected players to reload after the web cutover. Use the migration-stage revision, not the old timed release, if rollback is needed.

Fresh databases need no transitional deployment. Migration code and the obsolete schema field deliberately do not remain in the current source. The production deployment completed this migration on 2026-09-08; the earlier local refinement records remain historical.

## Privacy and authority

The server owns phase transitions, option order, scoring, and eligibility. Writing-phase projections expose neither the truth nor other players’ submissions. Voting exposes anonymous choices but not authorship, votes, or the source. Reveal is the first public attribution point. Retry-safe input writes are bound to a particular game and round. Public clients cannot seed or reset the database.

The room code is an invitation, not a password. People with it may join as spectators during a game. Choose display names you are comfortable sharing with the room. Guest access tokens are bearer credentials; do not paste browser storage or request headers into bug reports.

## Content and documentation ownership

The **1,386-card catalog** is organized as **51 packs** — enough distinct content for well over two hundred six-round games. Four house packs hold 27 cards each (Odd words, Curious objects, Wild nature, Space oddities), eleven hold 18, and the rest hold 30. A six-round game prefers a category no earlier round used, so a table works through a different slice of the catalog each match. Every answer fits the 180-character bluff limit. Cards use original wording grounded in retained source references, not commercial Balderdash cards. Sources are shown at reveal.

Every card and its source is listed in [`docs/content-index.md`](docs/content-index.md), generated from the deck by `pnpm catalog`; [`docs/content-provenance.md`](docs/content-provenance.md) records the editorial method and reuse basis. `pnpm sources` re-checks that every cited URL still resolves.

Gameplay has no runtime LLM or external content-fetch dependency: the seeded database is the deck. Packs live as separate Convex modules, so a round loads one pack rather than the whole catalog and the collection can keep growing. Adding a pack means writing one module and running `pnpm catalog`; the test suite fails if the generated registry or index is stale. Local reset is repeatable and seeding is idempotent by stable card key.

This README owns the current rules and contributor orientation;
`docs/content-provenance.md` owns collection-level editorial policy, alongside
the card-level notes on each pack in `convex/deck/`. Linear owns current work and
prioritization, not the rulebook or deck. Current requests authorize changes;
historical issues and receipts are context, not an automatic intake queue.

The [verification guide](docs/verification.md) keeps a reusable smoke procedure
separate from dated delivery records, including the untimed six-round run,
twelve-guest audit, and older local/LAN/hosted exercises. Those records retain
their source revisions, receipts, screenshots, and limitations; Chromium
mobile/touch emulation is not physical-phone testing or current hosted proof.

### Homepage trailer

The cover loads one 32-second cut after a visitor presses **Watch trailer**. The public
Cloudflare R2 bucket `poppycock-trailers` serves
`https://poppycock-media.mistystep.io/launch/v2/{Widescreen,Vertical}.{webm,mp4}`.
Use VP9/Opus and H.264/AAC with fast start. Publish replacements under a fresh version
path because these files are cached for a year. Keep masters and working files private.
Check both orientations, mute, seeking, close and the return to a partially filled form.

### Optional accounts on Cloudflare

Production (`https://poppycock.mistystep.io`) has optional sign-in on.
Better Auth uses its own D1 database (`poppycock-auth`, bound as `AUTH_DB`);
no account cookie authorizes a game action, and rooms never require one. Sign
in under the table form with an emailed six-digit code from
`poppycock@forms.mistystep.io`, save the nickname on the form, and optionally
add a passkey. On another device choose **My account** to reuse the nickname.
Leaving or signing out does not transfer a seat. See [Privacy](/app/(policies)/privacy/page.tsx)
and [Terms](/app/(policies)/terms/page.tsx).

`/api/health` reports `signIn`: `ready` (the account database answers with its
schema), `unavailable` (bindings present but the database cannot serve sign-in;
the sign-in button hides) or `off` (no account bindings). It never changes the
health status code: guest play does not depend on accounts.

The wiring lives in `wrangler.jsonc`: `d1_databases` (`AUTH_DB`, migrations in
`migrations/`), `send_email` (`AUTH_MAIL`, Cloudflare Email Sending for
`forms.mistystep.io`), and vars `AUTH_FROM` and `BETTER_AUTH_URL` (the exact
HTTPS origin, no trailing slash). `BETTER_AUTH_SECRET` (at least 32 random
bytes, never the guest keys) is a Worker secret and never checked in.

1. Apply new account migrations before the release that needs them:
   `pnpm exec wrangler d1 migrations apply AUTH_DB --remote`. Use `--local`
   for workerd development, with `--var BETTER_AUTH_URL:http://localhost:8788`.
2. After a release, check `/api/health` reports `"signIn":"ready"`, exercise
   email and passkey sign-in, then check guest create/join in a fresh profile.
   Standalone Next runs without the account service.
