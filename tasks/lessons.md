# Lessons

- Crown Tide multiplayer. Matching states after a refresh can still leave a player waiting → the revision number can stay the same when a browser reconnects → use the new connection to restore the seat even when the saved board matches. Test refresh from both sides of a real peer connection.

- A points race missed Taylor's request for country conquest → relying on a genre reference without preserving the expected player decisions led to a different game → establish the world map, victory condition, turn phases and visible dice before building the presentation.

- World Command started after the deal and displayed only army totals → setup and tabletop pieces were treated as bookkeeping → make country selection playable and show how physical pieces add up alongside the authoritative count.

- A networked duel must conceal future draws and face-down cards → synchronizing the complete engine state would give a guest the hidden cards in developer tools → send each player only their legal actions and seat-specific view. Test redaction after a reconnect as well as on the first deal.

- An oversized wager made an otherwise legal call disappear on a guest table → snapshot validation rejected a minimum raise greater than the player’s stack even when raising was unavailable → enforce the raise range only when the seat has a full raise option, and round-trip every seat’s view after all-ins.

- Velvet Ace showed a full hand immediately → the first resize after opening the betting bar cancelled the only scheduled frame → keep the hand timeline independent of layout and renderer changes. Check actual frames before, during and after a deal.

- The chip transfer and players felt static → the UI placed a full wager immediately and rendered short avatar poses as cached pictures → animate the transfer from the contributing seat and keep the seated 3D characters alive while the game is waiting for input.

- A table winner returned to a small wardrobe wallet → the fixed starting stack and separate clothing bonus discarded the player's actual stack on exit → keep one balance, save the settled stack directly and charge wardrobe purchases to it. Only committed bets stay behind on departure.

- The next-hand countdown could finish without a deal or jump back to seven seconds → expiry was treated as success even if the action was temporarily refused, and a dialog cleared the deadline → keep the original deadline through interruptions, retry refusals and verify the hand number changes without input.

- Computer players called large bets with weak hands → the easy bot assumed 50% equity and the other bots treated a pair as playable at any price → compare the call against the chips the player can win and how much of their stack is at risk. Test identical cards at several raise sizes.

- Moving into a captured country required repeated button presses and the large-unit pieces obscured simple troop totals → the command panel only exposed a stepper and the artwork switched at five and ten → accept a typed whole troop count, preview the remaining garrison and use one troop marker with the exact count at every army size.
