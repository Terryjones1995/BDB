# Crown Tide

## Problem
BDB Games lacks a turn-based territory game where geography, timing and the other captains' choices matter.

## Vision
Play a complete island campaign on a miniature Three.js sea chart. Blue races two computer captains for the lighthouse islands. Make every crossing legible, show its cost before sailing, and make each round worth watching.

## Out of scope
Public matchmaking, accounts, new services, monetization and changes to existing games. The islands, art and rules are original.

## Criteria
- [x] A playable table-game tile links to the board and the board links home.
- [x] A human can recruit, sail, reinforce, capture, contest beacons and finish or restart a match against two autonomous opponents.
- [x] A preview, turn indicators, legal targets, crown totals and help explain the same rules the engine applies.
- [x] Invite a friend by link, play as blue and gold alongside red AI, validate remote orders and reconnect after refresh.
- [x] Device saves restore a valid campaign after refresh. Sound can be muted.
- [x] Three.js renders distinct miniature islands, ships and beacons. Losing WebGL leaves a playable map.
- [x] Desktop, phone and keyboard users can select islands, give orders and play another match.

## Test strategy
Exercise legality, conservation, outcome previews, scoring, turn transitions, saves, AI and match termination with Node. Use Chrome to play through the arcade, cross routes, change turns, refresh, restart and finish, and inspect the rendered board at desktop and mobile sizes. Play via two browser peers and check reconnect and synchronization. Verify the fallback, reduced motion and keyboard controls. Review the exact diff before integration.
