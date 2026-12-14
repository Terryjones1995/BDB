# Velvet Ace Hold’em

## Problem
BDB Games needs a social no-limit Texas Hold’em table that plays well alone or with two to six people, with visible hands, custom stakes, ranks and a casino atmosphere.

## Vision
Sit down at a sculpted Three.js felt table in a golden casino lounge. See your private cards, chips and current strength, read the action and take decisions at your own pace. Personalize your seat, win hands and advance through ranks.

## Out of scope
Cash play, purchases, wagering services, public matchmaking, user uploads and third-party game assets. All chips are play money.

## Criteria
- [x] Start a table of 2–6 with $10,000 each, custom small and big blinds, selectable table and deck. Play offline against bots or online with 2–6 humans.
- [x] Enforce no-limit actions, full betting streets, all-ins, side pots, ties, showdown, folding and a voluntary reveal for uncontested wins.
- [x] Show hand strength, pot, chip counts, button, action, winning cards and a results summary.
- [x] Animate a first-person Three.js table, chips and hands. Keep controls usable by touch, keyboard, reduced-motion and non-WebGL players.
- [x] Customize a name and avatar. Record hands won and promote the player without double-counting on reload.
- [x] Online rooms protect other players’ private cards, reject stale or illegal moves and restore peers after refresh.

## Test strategy
Exercise hand evaluation, short blinds, raising and side pots, chip conservation, bot play, hidden information, disconnects and room size. Inspect the actual table and transitions in separate Chrome sessions including mobile, and check the standalone file. Run security checks and independent review before release.
