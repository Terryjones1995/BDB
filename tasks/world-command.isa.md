# World Command

## Problem
Crown Tide races for lighthouse points. Taylor wants a world-scale country conquest game with dice, armies and turn phases.

## Vision
A raised relief map with real country borders, readable troop counters and tabletop dice. Deploy reserves, press or stop an attack, then fortify a connected front. Play to world conquest against two AI commanders or invite a friend to occupy one seat.

## Out of scope
Replicating a proprietary board or ruleset, editing Crown Tide's gameplay, public matchmaking and accounts.

## Criteria
- [x] Select real countries on a zoomable, pannable Three.js world with clear connections and continent bonuses.
- [x] Place reinforcements, attack neighboring countries, compare animated dice, occupy a captured country, fortify and win by eliminating rivals.
- [x] Host and guest see the same authoritative rolls and can restore their seats. Solo saves survive a refresh.
- [x] Play from BDB Games with mouse, touch and keyboard, including reduced-motion and flat-map support.

## Test strategy
Use Node to cover geography, legal transitions, dice, AI endgames, stale and forged moves and reconnection. Exercise the game, dice, multiplayer, saves and arcade navigation in separate Chrome sessions. Check phone and desktop layouts, security and the reviewed release.
