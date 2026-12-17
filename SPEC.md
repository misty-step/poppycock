# Stories

<!-- Root artifact: what users must be able to do. One file, ids never
reused, criteria a check can fail on. skill://user-stories guides edits. -->

## Capability: Table

## US-001 Start a table and let friends join

Statement: When I want to play with people in the same place, I want a
table with a short code, so three to twelve of us can join on our own
phones without accounts.

Criteria:
1. WHEN a host creates a room, THE SYSTEM SHALL return a join code and a
   host guest identity.
2. WHEN at least three players are present, THE SYSTEM SHALL let the host
   start a match.
3. IF fewer than three players are present, THEN THE SYSTEM SHALL refuse
   to start.
4. IF initial guest access is interrupted, THEN THE SYSTEM SHALL let the visitor
   retry and reach table creation without reloading or clearing browser data.

No-gos: no accounts, payments, or AI service required to play.

Evidence: `tests/game.test.ts`

## Capability: Round

## US-002 Write, vote, and reveal one question

Statement: When a round is live, I want to write a bluff, then pick the
truth from a shuffled table, so we can see who fooled whom before the next
question.

Criteria:
1. WHEN every eligible player has submitted, THE SYSTEM SHALL lock those
   answers and open voting.
2. WHEN voting opens, THE SYSTEM SHALL show the truth and the bluffs with
   uniform styling and SHALL prevent a player from voting for their own
   answer.
3. WHEN every eligible vote is in, THE SYSTEM SHALL reveal the truth, each
   bluff's author, and who believed it.
4. IF the host confirms an early end to a phase, THEN THE SYSTEM SHALL skip
   missing bluffs and award no voting points for missing votes.
5. IF nobody acts, THEN THE SYSTEM SHALL not reveal answers merely because
   time passed.

No-gos: no turn timers; no semantic grading of bluffs.

Evidence: `tests/game.test.ts`

## Capability: Scoring

## US-003 Score literal truth and successful bluffs

Statement: When a round reveals, I want points for catching the truth and
for fooling others, so a match of six rounds has a standing we can rematch.

Criteria:
1. WHEN a player votes for the true answer, THE SYSTEM SHALL award that
   player 2 points.
2. WHEN other players vote for a bluff, THE SYSTEM SHALL award its author
   1 point per fooled voter.
3. WHEN a submitted answer matches the truth after normalization, THE
   SYSTEM SHALL award its author 2 points and exclude that author from
   voting.
4. WHEN six rounds are complete, THE SYSTEM SHALL show final standings and
   allow a rematch in the same room.

No-gos: no AI judging, no extra game modes.

Evidence: `tests/game.test.ts`, `convex/rules.ts`

## Capability: Continuity and operations

## US-004 Keep an accepted game through service recovery

Statement: When the service is upgraded or restored, I want my guest identity,
seat and accepted answers, votes and scores to survive, so a technical change
does not lose our game.

Criteria:
1. WHEN the backend restarts or is migrated, THE SYSTEM SHALL preserve accepted
   records and allow an existing guest to reload into the same room and seat.
2. WHEN a backend is frozen for recovery, THE SYSTEM SHALL refuse writes rather
   than accept writes that recovery would discard; health SHALL report unavailable.
3. WHEN a backend execution fails or the unattended-match sweep fails or misses
   its schedule, THE SYSTEM SHALL report the environment and release to the owned
   alert path without player, room, answer, vote, token or cookie content.
4. IF the telemetry sink is unavailable, THEN THE SYSTEM SHALL continue gameplay
   without waiting for that sink.
5. WHEN `/health` or `/api/health` is requested, THE SYSTEM SHALL answer both from
   one uncached JSON identity naming status, version, revision, environment and
   release, with 503 when the serving backend is not ready, and SHALL expose no
   credential, environment dump or stack trace.
6. WHEN health derives a field from deployment metadata, THE SYSTEM SHALL report
   `revision` only as a git commit SHA (`^[0-9a-fA-F]{7,40}$`, lowercased) or a
   release tag (`^v?[0-9]+\.[0-9]+\.[0-9]+([+-][0-9A-Za-z.-]+)?$`), else
   `development`; `release` only as that validated revision, else
   `<version>+development`; and `environment` only as one of `production`,
   `preview`, `staging`, `development`, `test` or `local` (trimmed,
   case-insensitive, `prod` and `dev` as aliases) from the first non-empty of
   `SENTRY_ENVIRONMENT`, `APP_ENV`, `ENVIRONMENT`, `NODE_ENV`, else `development`.
   Any other value SHALL yield that fallback and SHALL never be reflected.

7. WHEN a deployment interrupts startup, THE SYSTEM SHALL recover a temporary
   asset or guest issuer failure without erasing the signed identity. A retained
   seat must require refresh even when its cached access token is gone.

No-gos: no account requirement, dual writable backends or private game content in
diagnostics. External uptime coverage is not implied by the internal health route.

Evidence: `tests/health.test.ts`, `tests/telemetry.test.ts`, `scripts/verify-worker.mjs`

## US-005 Start from the cover

The homepage shows what the game is and lets a player create or join immediately,
without a practice ballot. An invitation opens the prefilled join form. The header
belongs to Poppycock. At the top of the homepage no footer is visible, including during guest connection. Scrolling reveals the illustrated footer. It includes player count, round count,
phone requirements and links to Misty Step, Parlor and the changelog.
The game follows the device appearance until the player chooses light or dark.
The preference survives a refresh, and returning to system follows later changes.
The entrance, table, six rounds, results and changelog share Poppycock’s rooster
logo and the Manaburn typography and palettes. The favicon, Apple touch icon and both standard and maskable app icons carry the same rooster. No appearance change
affects guest identity, a pending answer, a locked vote or the visibility of truth.

## US-006 Read a friend and relive the round

While writing or waiting to see the result, I can privately predict who will vote for my bluff. I can skip this without slowing anyone down. A reload in the same tab preserves my pick when session storage is available. It never changes scoring. The reveal tells me whether I fooled that person, including when my bluff has coauthors, or explains if my answer was the truth.

I can see my result, the truth, its source, every author and voter, and points without waiting through an animation. Before the reveal I can choose to turn over one vote at a time on this phone, with an immediate way to see everything. I can replay the votes for the table at my own pace. I can look back at completed rounds of this game after a player deals the next one, including after reload. The recap never includes a pending round or another game's answers. Final scores recognize the most successful bluffs. Ties share credit.

## US-007 Play by feel or in silence

A press responds immediately. Sealing an answer or vote and discovering a result feel and sound different. Sound starts only after interaction, can be silenced from any screen and remembers the choice. No cue identifies an answer or communicates anything essential on its own. Reduced motion and silent play keep every action and result.
