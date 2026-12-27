# Poppycock on Cloudflare · 27 December 2026

**The live check passed.** On [the public cover](https://poppycock.mistystep.io/),
switching from Create table to Join table gave feedback in 20 ms. Chrome drew
the next frame at 22 ms. The page stayed in place for the full 5.2 seconds
of observation, with no reload and 0 px of scroll movement.

| Chrome measurement | First visit | Repeat visit |
| --- | ---: | ---: |
| First byte | 320 ms | 338 ms |
| Images complete | 3,746 ms | 777 ms |
| Visible content ready | 3,881 ms | 807 ms |

The cover illustration started downloading at 1,538 ms and guest access
started at 1,551 ms. The requests overlapped. The probe found no serial
request or response queues. All 20 versioned assets had one-year immutable
caching and ETags. All 20 returned HTTP 304 on conditional requests.

One limitation of this single run is a 633 ms gap between animation frames
after the initial response. The probe reported no warnings or failures.
These timings do not establish how often the gap occurs.

A separate tap in Chrome at 390 × 844 showed the room code field with 0 px
of scroll movement. The first check counted two navigation events and failed
its single-event assertion. A repeat with Chrome's document events identified
the initial load and a same-page history update, both before the tap.
The document and its time origin stayed the same through the tap.

## Run details

Production health before and after the probe matched the clean checkout at
`19a8bfaf5c6ab7d166179f6f7c690fd8aa516fbb` (version 1.7.0, PR #50,
including `be73a22`). Both checks and the probe exited 0. The [receipt](receipt.json)
includes the timings, cache checks and request paths from Chrome 151.0.7922.108
with Node 24.22.1. The shared scripts came from Supercortex.

```sh
.agents/skills/poppycock-verify/scripts/control.mjs doctor production
env -u LIVE_FEEL_HEADERS -u LIVE_FEEL_BEARER CHROME_BIN=/usr/bin/google-chrome \
  node test-results/hosted-feel/live-feel-probe.mjs https://poppycock.mistystep.io/ \
  --selector '[role=tab]:last-child'
.agents/skills/poppycock-verify/scripts/control.mjs doctor production
```

Opening the cover issued temporary guest access and checked signed-out
session status. The browser profiles were discarded. No account sign-in,
table creation, join submission or gameplay was attempted. The receipt
contains no cookies, tokens or response bodies.
