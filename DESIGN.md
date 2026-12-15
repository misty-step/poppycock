---
version: "2.0"
name: Poppycock
description: A double act in ink and vermilion, set in Misty Step’s Manaburn house style.
---

# Poppycock

Poppycock is a table game for three to twelve people with a phone each. Friends try to sell each other improbable stories. Give the game the confidence of a printed broadside and a pair of untrustworthy narrators.

## The double act

Two quotation marks share a sidelong glance. One has an innocent expression, the other looks like it knows something. Their silhouettes, misaligned brows and red ink should read on a home screen, at the head of the invitation and on the opening page. A halftone impression connects the first screen to Misty Step. Keep the existing cast of forty-eight selectable portrait characters. Players recognize each other by them.

The invitation gets straight to the form. Otherwise, lead with “Your friends are _full of it._” and the minimum needed to get playing. Give people waiting for friends one real question with two alternatives to try. Its answer belongs to that example alone. All live questions and answers come exclusively from the game.

## Material and type

Use [Manaburn](https://github.com/misty-step/manaburn) for local fonts, ink, archival paper, slate, hairlines, tactile feedback and theme behavior. System follows changes to the OS immediately. A labelled theme control on every screen cycles through system, light and dark. Remember explicit choices before first paint.

Instrument Serif sets the headline, phase titles and the question. Reserve italic vermilion for the punchline. IBM Plex Sans carries all instructions, answers and player names. IBM Plex Mono sets the code, round, category and tabular figures. Use 16px or larger for editable text. Give each vote the same weight and measure. No character or color treatment gives away an answer.

Keep ink pills for intentional actions, a hairline for dividing speakers and a clear contrasting focus ring. Secondary copy stays readable on every plane. Show success, selection and failure with language or icons in addition to color. Honor reduced motion and forced colors. Small screens start at 320px with 16px gutters. Long questions, names and answers wrap fully. Let controls stack as text grows.

## At the table

The lobby pairs a ticket for the four-character code with the people at the table. Keep the code legible at a distance, and the host action near its availability message. A joining friend lands directly on their prefilled invitation.

Each round is a short printed exchange. Give the speaker’s question visual priority. Keep the player’s answer or vote within reach. The vote dock respects safe areas and leaves the final choice visible. The reveal leads with the true answer and its source, then credits the players. Let the winner take a bow before offering a rematch.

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

Personality belongs in the entrance headline, screen and section titles, the illustrations, and short result or invitation copy: “Your friends are full of it.”, “Your table of tall tales”, “The truth, at last!”. Instructions, field labels, errors, and confirmations stay plain, and every action keeps its literal name. Remove filler such as “your wonderfully ordinary name,” “the convincingest,” “put on your innocent face,” and “go with your gut, or don't.” An error states what failed and a real next step; it does not expose a stack trace or joke about lost progress.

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
