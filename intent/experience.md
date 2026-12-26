# From the cover to the last reveal

5. **US-005 Start from the cover**

   1. The homepage shows what the game is and lets a player create or join immediately, without a practice ballot.
   2. An invitation opens the prefilled join form.
   3. The header belongs to Poppycock.
   4. At the top of the homepage no footer is visible, including during guest connection.
   5. Scrolling reveals the illustrated footer.
   6. It includes player count, round count, phone requirements and links to Misty Step, Parlor and the changelog.
   7. The game follows the device appearance until the player chooses light or dark.
   8. The preference survives a refresh, and returning to system follows later changes.
   9. The entrance, table, six rounds, results and changelog share Poppycock’s rooster logo and the Manaburn typography and palettes.
   10. The favicon, Apple touch icon and both standard and maskable app icons carry the same rooster.
   11. No appearance change affects guest identity, a pending answer, a locked vote or the visibility of truth.

   On a phone, make footer links including Terms at least 44px wide and
   44px tall, both on the cover and at the table.

   Evidence: `app/manifest.ts`, `app/press.css`, `components/closing-scene.tsx`

6. **US-006 Read a friend and relive the round**

   1. While writing or waiting to see the result, I can privately predict who will vote for my bluff.
   2. I can skip this without slowing anyone down.
   3. A reload in the same tab preserves my pick when session storage is available.
   4. It never changes scoring.
   5. The reveal tells me whether I fooled that person, including when my bluff has coauthors, or explains if my answer was the truth.
   6. I can see my result, the truth, its source, every author and voter, and points without waiting through an animation.
   7. Before the reveal I can choose to turn over one vote at a time on this phone, with an immediate way to see everything.
   8. I can replay the votes for the table at my own pace.
   9. I can look back at completed rounds of this game after a player deals the next one, including after reload.
   10. The recap never includes a pending round or another game's answers.
   11. Final scores recognize the most successful bluffs.
   12. Ties share credit.

   Only the anonymous ballot uses normalized lowercase. The reveal and
   round recap preserve the original casing, acronyms and punctuation of
   the published truth and bluffs. If a lowercase bluff and a mixed-case
   version match, show the mixed-case version and credit both authors.
   Keep reveal and recap controls and source links at least 44px tall
   on mobile, even for a single line of text.

   Evidence: `tests/game.test.ts`, `tests/reveal-share.test.ts`, `app/deal.css`

7. **US-007 Play by feel or in silence**

   1. A press responds immediately.
   2. Sealing an answer or vote and discovering a result feel and sound different.
   3. Sound starts only after interaction, can be silenced from any screen and remembers the choice.
   4. No cue identifies an answer or communicates anything essential on its own.
   5. Reduced motion and silent play keep every action and result.

   If audio is still waking up on the first tap, queue the cue. Play only
   the most recent cue once when audio resumes within 500 ms of that cue.
   Discard it on mute, failed resume or timeout. Never play it in a hidden
   tab. On mobile, give icon buttons at least 44px by 44px and primary
   buttons a 48px touch target.

   Evidence: `tests/table-sound.test.ts`, `app/press.css`, `app/deal.css`
