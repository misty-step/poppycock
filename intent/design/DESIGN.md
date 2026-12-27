---
version: "3.1"
name: Poppycock
description: The house rooster in ink and vermilion, set in Misty Step’s Manaburn house style.
---

# Poppycock

Poppycock is a table game for three to twelve people with a phone each. Friends try to sell each other improbable stories. Give the game the confidence of a printed broadside and an untrustworthy dealer.

## The house bird

Make this feel like opening a beautifully printed box of playing cards from Misty Step. A smug vermilion rooster hides a hand of cards. His sly profile is the Poppycock logo. Use the same head in the masthead, loading screen, footer, README, browser tabs and installed app. Keep space around the comb and beak for platform masks. Keep the forty-eight familiar player portraits. Give the bird the stage at the entrance, then give the players the spotlight. Use black ink, warm paper, vermilion, sparse gold and a dark slate night edition. Bring the Manaburn halftone, type and palette into the printing. Allow hard shadows, ruled edges, ink stamps and worn illustrated textures. Avoid a wall of panels.

The box cover pairs a large illustrated title with a playable invitation. Make the promise in one breath. Create and join are immediate. Set a small Watch trailer ticket beside the dealer. Open a dismissible player fitted to the screen and honor mute. Keep direct invites clear of the trailer. An invitation skips the cover and prefills the code. Keep Poppycock in the masthead with the rooster, rules, sound and theme. No practice step. Give the cover at least one full viewport. Center the invitation in any spare height, let it grow on small screens and keep every part of the footer below the fold, even during loading. Let the visitor scroll into a full-bleed illustrated closing scene in the same ink and vermilion as the dealer. Stage the title, game details, maker credit, Parlor and changelog links against the art. Keep controls and live play clear of the scene.

## Material and type

Use [Manaburn](https://github.com/misty-step/manaburn) for local fonts, ink, archival paper, slate, hairlines, tactile feedback and theme behavior. System follows changes to the OS immediately. A labelled theme control on every screen cycles through system, light and dark. Remember explicit choices before first paint.

Instrument Serif sets the headline, phase titles and the question. Reserve italic vermilion for the punchline. IBM Plex Sans carries all instructions, answers and player names. IBM Plex Mono sets the code, round, category and tabular figures. Use 16px or larger for editable text. Give each vote the same weight and measure. No character or color treatment gives away an answer.

Keep ink pills for intentional actions, a hairline for dividing speakers and a clear contrasting focus ring. Secondary copy stays readable on every plane. Show success, selection and failure with language or icons in addition to color. Honor reduced motion and forced colors. Small screens start at 320px with 16px gutters. Long questions, names and answers wrap fully. Let controls stack as text grows.

## At the table

Set out a table ticket with a code readable across a room. Let the cast assemble beside it. Pair the host action with its availability. Show progress through six deals. Keep the question, writing paper or ballot and one definitive action within reach. Let the writer pick a mark from familiar faces. Make clear this is private and optional. Keep an author's hand hidden until the reveal. Selection rests lightly, locking lands with weight. Keep the vote dock clear of safe areas.

Lead the reveal with the human outcome. Follow the votes from one portrait to another, name the authors, identify the truth with its citation and show the score change. Let a player opt into one vote at a time before reveal or replay afterward. Keep Show all results available throughout that reading. Nobody else waits. Keep past rounds within reach. Close with the winning cast and the best cons, then offer a rematch.

A short dry contact, a paper flick, a seal landing and a little musical resolution form one acoustic vocabulary. Use the same response for equivalent actions regardless of correctness until reveal. Respect mute immediately and persist it. Keep silent and reduced-motion play complete. Give presses a physical travel distance, release and visible keyboard focus. Acknowledgement follows the server.

## Interaction

Use shadcn's **Base Nova / Base UI** source for Button, Input, Textarea, Tabs, Dialog, AlertDialog, DropdownMenu, and RadioGroup. Customize the actual local component recipes to the tokens above. Install only used components; do not add an entire gallery. Keep game ownership in real Convex/Parlor. Do not replace those services with demo state or optimistic score calculations.

The accepted-vote receipt uses the authenticated viewer's `game.view.ownVoteId`; do not infer a chosen answer from the `voted` flag. Other players' votes remain private until reveal.

Buttons have a 48px primary touch target, visible focus, a stable action label while pending, and an adjacent explanation when unavailable. Icon-only buttons have at least a 44px hit area and a useful accessible name. Use one primary action per peer group. Links stay links; Base UI Button is not a navigation substitute.

Create/join is a real keyboard-operable tab set. Form fields have visible labels, associated instructions and validation, and preserve values after failure. Empty input is an invitation to complete the form, not an unexplained disabled control. Submission errors identify the field where possible and focus it. There is no custom field-validation framework.

Voting is one radiogroup with whole-row hit targets, arrow-key navigation, visible selection, and a distinct focus indicator. The user's own bluff stays readable but cannot be selected. A selection is not yet a submitted vote. The accepted vote is shown persistently and survives reload using the private server projection. A spectator sees answers as read-only content; an exact-truth author gets a clear explanation of why no vote is needed. Before reveal, never disclose other players' votes or truth/source metadata.

Invitation and rules use accessible dialogs. Table management uses a labelled menu; **Leave table** lives there, not beside the primary game action. Leaving and ending unfinished input use a consequence-specific AlertDialog. Focus enters deliberately, Escape cancels when safe, background content is inert, and closing restores focus to a sensible trigger. Reconnection notices appear only when useful; do not narrate healthy infrastructure throughout the game.

Long instructional dialogs initially focus their title, not a lower disclosure that scrolls the introduction out of view. Keep modal gutters at 16px and padding at 24px when text is enlarged; reflow content rather than enlarging empty space.

### State and copy contract

| Context                       | Label or instruction                    |
| ----------------------------- | --------------------------------------- |
| Entrance modes                | Create table / Join table               |
| Name and invitation fields    | Your name / Room code                   |
| Start a six-round game        | Start game                              |
| Submit the writing turn       | Submit answer → Answer submitted        |
| Confirm a chosen option       | Lock vote → Vote locked                 |
| Host skips unfinished writing | End writing → End writing for everyone? |
| Host skips unfinished voting  | Reveal answers → Reveal answers now?    |
| Continue after reveal         | Next round / Final scores               |
| Replay                        | Play again                              |
| Departure                     | Leave table / Stay                      |
| Character selection           | Change avatar → Save avatar             |

Use **table** for the persistent shared room, **game** for six rounds, **round** for a question, **answer** for a choice, and **bluff** for an invented answer. Do not alternate room/table/seat or lie/fib/nonsense just to avoid repeating a word. Room code is a familiar exception: it identifies the invitation code.

Personality belongs in the illustrated cover, screen titles, and the moment friends discover who fooled whom. Instructions, field labels, errors, and confirmations stay plain, and every action keeps its literal name. Remove filler such as “your wonderfully ordinary name,” “the convincingest,” “put on your innocent face,” and “go with your gut, or don't.” An error states what failed and a real next step; it does not expose a stack trace or joke about lost progress.

There are no turn timers, reveal delays, or total game caps. Progress counts report submitted answers or locked votes without inventing who remains eligible after departures. Waiting text names the next action, not an estimated time. Nothing implies a seat is reserved after explicitly leaving.

## Do's and Don'ts

- Do keep the current question and next action more prominent than the brand or infrastructure.
- Do retain submitted text and accepted vote receipts; distinguish choice, pending, accepted, and waiting.
- Do test small screens, long content, touch and keyboard, 200% text, reduced motion, offline recovery, spectators, ties, and twelve players on the real application.
- Do use stable polite status announcements for phase/input updates and alerts for actionable errors.
- Do preserve browser zoom and support forced colors. Never hide horizontal overflow to conceal a layout defect.
- Don't turn every content group into the same card or repeat the instructions in three places.
- Don't make disabled controls or color-only markers explain themselves.
- Don't add timers, stock marketing sections, tooltip-only explanations, unused tokens, or gratuitous decoration.
- Don't treat shadcn defaults or a passing DESIGN.md linter as proof that the actual screens are usable.
- Don't reset a player's chosen character when they switch tables, rejoin, or take a different seat.

## Joining and inviting

Give a guest the whole first screen, including in the lobby. Put optional sign-in below the table action, never in front of it. Keep a nickname separate from the private account email. Line up the three point values in one column, even when a rule runs long. The host can open the small lobby code into a larger scan target for friends across the room. Keep Privacy and Terms beside the other footer links.

## Changing the edition

Keep the rules in [game](../game.md), [experience](../experience.md) and
[playing together](../playing-together.md) when replacing this edition.
Try the same invitation, sealed vote and shared reveal with the
[scheduled visitors](../../automations/simulacra/). Compare the first
screen at 390 × 844 and 1440px in both appearances.

Open these originals with `overmind look` before changing the table.

- **Arrival** · Marmalade `ref-honkish-multiplayer-onboarding-presence-and-signature`.
  Let the arriving portrait draw the eye while the room code stays still.
  A friend with an invitation needs only a name.
- **Scoring** · Marmalade `ref-honkish-scoring-winning-line-and-crown-drop`.
  Keep the winner beside the tally. Every coauthor’s gain and every tied
  winner must remain legible with motion and sound turned off.
- **Poppycock** · Compare `thing-06hb2b2h5unprui2` for the dark phone
  lobby and `thing-06havhcsvp7q2umu` for the full reveal. A player should
  be able to trace a vote from portrait to answer to points in one reading.
