# Crown Tide

- [x] Locate the arcade and select the original campaign rules and art direction.
- [x] Build rules, two rival captains and deterministic match tests.
- [x] Add online friend invitations and verify two seats and reconnection.
- [x] Render the island chain, wire up orders, saves and the arcade listing.
- [x] Inspect desktop and mobile, play a complete game and verify the fallback.
- [x] Prepare the verified change for independent review and local integration.

## Verification

All 13 Node tests passed, including 300 seeded simulations. Two separate Chrome profiles completed an online match over WebRTC using the public signaling relays. A separate match retained both seats across host and guest refreshes. Desktop, phone, keyboard, touch, WebGL loss and reduced motion were checked. Semgrep completed without findings. The release gate covers the local arcade checkout only.
