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
