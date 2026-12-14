# Sigil Duel

## Problem
The BDB arcade has no turn-based card duel with hidden hands, stance choices, interactive defenses and player-built decks and elemental Fusion recipes.

## Vision
Play an original, early-style fantasy card duel. Learn through card inspection and legal action highlights, take turns, set ambushes and choose when to spring them. All original cards are available from the start. The board and deck library share the same card definitions and rules.

## Out of scope
A proprietary game or its art, characters, rules text or card database. Accounts, monetization, matchmaking servers and other games' rules.

## Criteria
- [x] A deterministic engine enforces deck construction, summons, hidden cards, Fusion, attack and defense, reactions and game end.
- [x] All 48 original cards are playable and inspectable. The player can build, name, save, edit and select multiple decks.
- [x] Play a computer duel or share a private online match link. Both players can bring a deck and reconnect. Guests only receive their own hidden cards.
- [x] Draw, summon, flip, combat and reaction effects respect reduced motion. Desktop and phone players can finish a duel, read the guide and play again.
- [x] The game is linked from BDB Games. Verification covers real play and rules, with scope-specific review before release.

## Test strategy
Use Node tests for the engine, AI matches, deck legality and hidden information. Exercise deck editing, a full duel, mobile touch controls, online synchronization and refresh in Chrome. Inspect rendered states and security checks.
