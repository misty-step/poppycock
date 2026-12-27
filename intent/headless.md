# Playing through the JSON API

1. A client can discover the game from either health address. The links open
   the versioned OpenAPI 3.1 contract at `/openapi.json` and the plain-text
   guide at `/llms.txt`. They explain guest renewal, optional sign-in,
   requests, responses and errors without requiring the web interface.

2. With separate guest sessions, friends can use `/api/v1` to list and
   choose portraits, create, join and inspect a table, stay present, leave
   or close it as host, start a game, submit, vote, advance, read recaps
   and play again. The same seat, turn, privacy and scoring rules apply
   across HTTP and the browser. A private receipt belongs only to its
   player. Predictions stay on the device.
