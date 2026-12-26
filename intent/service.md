# Continuity and operations

4. **US-004 Keep an accepted game through service recovery**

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
