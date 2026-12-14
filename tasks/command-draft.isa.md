# World Command setup and armies

## Problem
World Command assigns starting countries and troop counts before players can choose. The map shows only numbers, and the rules are tucked behind a question mark.

## Vision
Let commanders choose from a table of 48 face-down cards, station their armies and play on a tabletop map with sculpted pieces. Make every value and turn phase easy to check in the game.

## Out of scope
Reproducing another game's protected artwork or rulebook, changing dice odds, replacing the existing room transport or changing other games.

## Criteria
- [x] New solo and online campaigns let each seat draw one country at a time from all remaining cards, with no duplicates or early disclosure. Bots take their turns. Auto-picking is optional.
- [x] Each seat starts with 16 countries and one troop on each, then places another 24 troops. Partial placement and automatic distribution both work.
- [x] Infantry, horses and cannons represent 1, 5 and 10 troops respectively. Three-dimensional pieces and readable counts track the actual forces through play.
- [x] The Rules control opens an illustrated guide from setup or the board. The game remains playable by touch, keyboard, with reduced motion and without WebGL.
- [x] Existing campaigns resume safely. Refresh keeps the draft and online peers share the same picks and army totals.

## Test strategy
Verify the state machine, illegal and duplicate draws, deployment totals and existing combat in Node. Exercise draft, setup, rules, zoom, battles, older saves and online reconnection in independent Chrome sessions. Inspect phone and desktop captures. Run security checks and independent release review.
