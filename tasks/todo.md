# Crown Tide

- [x] Locate the arcade and select the original campaign rules and art direction.
- [x] Build rules, two rival captains and deterministic match tests.
- [x] Add online friend invitations and verify two seats and reconnection.
- [x] Render the island chain, wire up orders, saves and the arcade listing.
- [x] Inspect desktop and mobile, play a complete game and verify the fallback.
- [x] Prepare the verified change for independent review and local integration.

## Verification

All 13 Node tests passed, including 300 seeded simulations. Two separate Chrome profiles completed an online match over WebRTC using the public signaling relays. A separate match retained both seats across host and guest refreshes. Desktop, phone, keyboard, touch, WebGL loss and reduced motion were checked. Semgrep completed without findings. The release gate covers the local arcade checkout only.

# World Command

- [x] Define a country campaign with dice and world domination.
- [x] Implement geography, rules, bots, 3D board and dice.
- [x] Integrate online orders, solo saves and arcade navigation.
- [x] Check actual matches and rendered layouts, then prepare the change for release review.

## World Command verification

All 22 Node tests passed. Independent Chrome profiles verified WebRTC orders and dice from both seats, refresh and resync, and recovery of the solo save. The existing Crown Tide WebRTC match and reconnect checks also passed. Checked desktop and phone layouts, touch, keyboard, automatic rolling, final occupation from an endgame fixture, replay and WebGL loss. Semgrep reported no findings or scan errors.

# World Command setup and armies

- [x] Define the draft, troop denominations and placement flow.
- [x] Build and connect card selection, setup and the 3D pieces.
- [x] Add the illustrated rules and verify solo and online play.
- [x] Prepare the verified update for release review.

## Draft verification

The suite passed all 26 tests. Two Chrome profiles verified WebRTC picks, a mid-draft reload, all 48 reveals, manual and automatic placements, a host reload, 40 troops per player and a subsequent dice battle. Solo checks covered a previous campaign, keyboard picking, the four rulebook topics, touch at 320px, reduced motion and a mixed 17-troop army. Semgrep completed without findings or scan errors.

# Sigil Duel

- [x] Define original early-style rules and game scope.
- [x] Build the engine, cards, computer strategy and private duels.
- [x] Connect the deck builder, animated game board and arcade tile.
- [x] Verify on desktop and phone and prepare the release for review.

## Sigil Duel verification

The initial 48 repository tests passed. Review found three edge cases involving defensive Drain, CPU overdraw and reconnection with a third visitor. The fixes passed all 25 duel tests, including the three new regressions. Semgrep reported no findings or errors. Chrome checks covered deck editing, filters, persistence, a complete solo duel and replay, reduced motion, eight screen sizes, and online turns across two independent profiles. Both seats rejoined. A standalone-file online match included six Fusions and six trap activations.

# Velvet Ace Hold’em

- [x] Define table rules, artwork direction, privacy and connectivity.
- [x] Implement engine, offline opponents and two-to-six player rooms.
- [x] Build the Three.js table, profiles, ranks and play controls.
- [x] Verify desktop, phone, private matches and the standalone export ahead of review.

## Velvet Ace verification

All 75 repository tests passed. Six Chrome profiles played a full online hand, checked hidden cards and balanced payouts, reconnected and started another hand. Two profiles tested the standalone file with custom blinds, showing, mucking, host refresh, a raise and a called all-in. Phone checks covered avatars, hand tone, deck and felt, odds, rank, offline save, history and WebGL loss. Nine screen sizes passed the layout checks. Semgrep found no issues after rescanning the four files with ambiguous decimal syntax.

# Velvet Ace table update

- [x] Keep the two-pass deal, street reveals and payout visible on both renderers.
- [x] Show and enforce a 30-second clock, and confirm permanent departures with bets forfeited.
- [x] Add quick chat and player stats at every seat.
- [x] Replace photo badges with 3D characters and a play-money wardrobe.
- [x] Exercise multiple browsers and mobile layouts and prepare the update for release review.

All 94 repository tests passed. Six Chrome players agreed on a full hand, payouts and a purchased outfit. A guest rejoined, another left out of turn and the host closed the five-player table. Two browsers verified the shared clock, timeout fold, chat, reveal choices and a called all-in. The standalone file passed wallet, outfit, bot chat, stats and leave checks. A Semgrep warning on room updates was resolved by applying only the expected fields. The rescan passed.

# Velvet Ace 3D play

- [x] Animate the chips for each bet into the central pot and keep the values in sync.
- [x] Deal the next hand automatically after a visible reveal window.
- [x] Seat live characters at the 3D table with held cards, blinks, breathing and changing focus.
- [x] Check the rendered table, mobile and fallback views, real online hands and release readiness.

All 111 repository tests passed. Chrome verified idle movement, staggered bets, an automatic second deal after a six-seat showdown, two consecutive automatic deals with WebRTC, full screen, reduced motion, modal pausing and WebGL loss. All 12 face cards recovered after delayed image decoding. Semgrep scanned the 19 changed paths without findings or errors.

# Velvet Ace balance and online lobby

- [x] Keep one persistent play-chip balance for games and clothing, including old-save recovery.
- [x] Carry each player's stack into new and resumed tables and return unbet chips after leaving.
- [x] Show live online players, direct invites and host-approved seat requests.
- [x] Verify chips, reloads, privacy, joins and mobile layouts and prepare release review.

131 tests passed with serial test execution. Chrome played the last call of a six-way all-in, saved $60,000, reloaded and took the balance to a fresh table. Tests also covered legacy recovery and wardrobe purchases against a saved stack. Three WebRTC profiles verified host approval, an unlisted invitation, unequal stacks, rejoining and leaving after posting a blind. Review caught a disconnected guest whose chips could fund a later blind. Every deal, including the first, now needs a fresh response from every funded seat. A guest reserves the exact blind across reloads until the host deals or cancels. Three browsers verified that $9,950 transferred to a new game while the old table auto-dealt with no duplicate stack. Semgrep scanned all 21 changed paths and the follow-up edits without findings or errors.

# Velvet Ace automatic deals and raise decisions

- [x] Reproduce the timer reset and keep one deadline across interruptions.
- [x] Retry a refused next deal and a missed guest blind confirmation.
- [x] Base bot responses on hand strength and the price of calling.
- [x] Verify the changed controls and regression tests and prepare the release diff.

All 145 tests passed on the final run. An unrelated Crown Tide reconnect check missed its 10 ms window on an earlier run. Semgrep found no issues. Chrome reproduced the countdown resetting after the Results dialog. The patched game dealt hand two on dismissal and recovered a dropped guest confirmation without clicking Next. Against the same $3,000 raise, a bot folded seven-deuce offsuit and defended pocket aces. Review also caught a guaranteed split that a bot folded. The test now covers unbeatable boards at every difficulty.

# World Command troop controls

- [x] Accept a typed amount for occupation, deployment and fortification and enforce the existing army limits.
- [x] Use troop markers at every army size on the map and in the guide.
- [x] Check touch and keyboard entry, saved games and online transfers.

All 145 tests passed. Chrome checked typed transfers, invalid entries, the minimum-only case, six screen sizes, both renderers and touch input. Two WebRTC players agreed on a 17-troop transfer and retained it after the guest reconnected. Semgrep scanned all 13 changed paths without findings or errors.
