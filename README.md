# BDB Games

Games starring BDB. Made for laughs, all roasts are fictional.

Play: https://terryjones1995.github.io/BDB/

## BDB Golf (`/golf`)

18 holes at BDB National, par 72: three par 3s, a mix of par 4s and par 5s, through pines, parkland and seaside links. Realistic 3D: motion-captured swings, golfers in real clothes, path-traced trees, mown turf, mountains and sea. BDB plays in navy with his glasses and beard.

- **Aim:** hold A or D (or the arrows; Shift for tiny turns), drag, or click a spot on the grass or the map to turn to it and get the right club. Q flies to the hole, E to the landing spot, V looks down from above. The keys for the moment are shown on screen and work as buttons.
- **Power:** the bar is even in distance and marked in yards or feet. Drag it (or hold Z and X) to set your power before you swing; a mark shows what reaches the pin.
- **Swing:** Space or the Swing button starts it. If you set the power, press once on the white line. If not, press on the way up to set it, then on the line. Restart swing (Esc) backs out before the ball is hit; Reset shot (R) goes back to the suggested club and aim. A club you pick by hand stays when you click to aim. Right of the line goes right, left goes left. Over 100% adds power and risk. Wind, lie, slopes and backspin all count. Water and out of bounds cost a stroke.
- **Putting:** the line shows the break and turns green when it will drop. The bar is scaled to the putt and marked with the power that gets there. Putts inside about 2 feet are tapped in.
- **Shot speed:** after a hit, Space speeds it up and Enter skips to the result. 1×, 2× or 4× is remembered. It works on BDB's turns too.
- **Player stats:** every golfer gets 25 points across Power, Accuracy, Control, Putting and Recovery (1 to 10 each, 5 is average). Power changes distance (driver roughly 215 to 260 yards), Accuracy widens the sweet spot and cuts the curve on mistimed swings, Control slows the swing meter, Putting slows the putting meter and shows more of the putt line, Recovery cuts the distance lost from rough and sand. Presets: Balanced, Big hitter, Sniper, Short game, Grinder.
- **Modes:** up to four people on one computer, plus BDB at Rec League, Varsity or Tour Pro. Play all 18, the front nine or the back nine. Local rounds save after each hole. Best 18-hole score is kept on this device.
- **Online:** up to 8 friends, everyone plays the hole at the same time. Each player's swing is sent to the others and replayed with the same wind and stats, so you see their shots fly. The room creator keeps the card and moves everyone on; if they drop, the next player takes over. **Wrap up** gives anyone still playing their strokes plus two. Same WebRTC transport as the other games; `?net=local` for a same-browser test.
- **Look:** BDB National is a golf club, so the page is built from golf club things: a painted scoreboard (red is under par), a yardage-book map with arcs every 50 yards, a golf ball you press to swing, and a paper scorecard with circles for birdies and squares for bogeys. Everything over the course is sized from `--s`, set from the window in `resize()`.
- **Graphics:** the camera holds behind the golfer as the ball leaves, chases it with a tracer, and cuts to his reaction on the big moments. Menu > Graphics has Auto, High, Medium and Low. Auto starts where the graphics chip should be comfortable and steps down if frames get slow.
- Code: `terrain.mjs` (holes to land), `ball.mjs` (clubs, flight, bounce, roll, stats), `bot.mjs` (BDB's shot planner), `scenery.js` (course, sky, water), `golfer.js` (golfers and clubs), `effects.js` (tracer, divots, splashes), `net.mjs` (rooms). Run `node --test golf/*.test.mjs`. Changing the land or the ball physics means bumping the room prefix in `net.mjs`, so friends on different versions don't meet.
- Art: everything in `golf/assets` is baked by the scripts in [`golf/tools`](golf/tools/README.md). Bodies start from MakeHuman (CC0). The swings use data obtained from mocap.cs.cmu.edu; the database was created with funding from NSF EIA-0196217.

## Velvet Ace (`/poker`)

No-limit Texas Hold’em with $10,000 in play chips for each new player. A single chip balance in this browser pays for bets and wardrobe items. Unbet chips carry over when you leave. Choose a two-to-six-seat offline table with computer opponents or host a private room for two to six people. Choose a preset or type in custom blinds. The last player with chips wins the table.

- Open your profile to change your name, 3D character, frame and hand tone. Table settings offer three felt colors, three decks and four-color suits.
- Tap your cards for a hand breakdown. The equity meter estimates your share against random unseen cards, including ties. It does not read opponents’ cards. Results include side pots and split pots. Win without a showdown to choose whether to show or muck.
- Wins advance your rank on this device, once per hand regardless of the number of pots won. Offline tables resume in the same browser.
- Open **Play online** to see other visible players, host, request a seat, or join by code. Hosts can invite players directly or turn off seat requests. Go offline in the player list to hide your profile. The host deals and handles hidden state. Use a trusted host and keep your original tabs open to reconnect. Online play uses the arcade’s WebRTC transport and can be blocked by some networks. Use HTTPS or localhost. Use `?net=local` for a same-browser test, or `?2d=1` for the flat table.
- Three.js comes from the arcade’s shared vendor folder. Run `node --test poker/*.test.mjs` to check gameplay, scoring and networking.

## Sigil Duel (`/duel`)

A turn-based fantasy game with 48 original cards. All cards are unlocked. Choose one of three starters or use the deck builder to save custom decks on this device.

- Bring 20 main cards with at least eight creatures and no more than two copies of a card, plus four different Fusions. The recipe list shows which elements you have. Summon a creature, set traps and combine a face-up creature with a second matching material from hand or field.
- Each player starts with 24 life. The first turn skips battle. Bring an opponent to zero or outlast their deck. Open **Rules** for attack, defense and trap timing.
- **Play vs BDB** offers three skill levels and saves the current duel. **Play online** creates a private two-player room. Share the invite link or room code. Both players choose a deck and can refresh their original tabs to resume.
- Online play uses the arcade’s existing WebRTC transport. Trust the host, whose browser runs the match and handles both decks. The guest receives only their own hand and a public opponent view. Some networks block peer connections. For same-browser testing, open two tabs with `?net=local`.
- Serve from the repository root over HTTPS or localhost. Run `node --test duel/*.test.mjs` for the engine, card effects, AI, decks and room checks.

## World Command (`/conquest`)

Conquer 48 countries on a raised Three.js world map. Select a country to see its routes. Drag to pan, pinch or scroll to zoom, or open Regions to find any country and its bonus.

- Take turns picking from 48 face-down country cards. Every pick reveals a random unclaimed country with one troop. Each commander gets 16 picks, then places 24 more troops before play. Use **Auto-pick** or **Auto-place** to speed up either step.
- Each country has one troop marker in its owner's color. The number is its full troop count. Type an amount or use the step buttons to deploy, occupy or fortify. After a capture, move at least as many troops as dice rolled and leave one behind. Use **Max** to move everyone available.
- Deploy reserves, attack neighboring countries with up to three dice and move into captured countries. Defenders roll up to two dice and win ties. Fortify once through connected friendly countries or end the turn. Hold every country to win.
- Complete regions earn extra reinforcements. Capture at least one country in a turn to earn a medal. Your third medal adds four troops to the next deployment.
- Play solo at three difficulty levels or use **Play online** to invite one friend. Blue hosts, gold joins, and BDB takes red. The host resolves country reveals and dice rolls for the whole room. Only revealed countries appear in room updates. The original tab can refresh to reconnect. Direct WebRTC connections can be blocked by some networks.
- For a same-browser test use `?net=local` and open the invitation in another tab. For a 2D map and dice use `?2d=1`. Run `node --test` to exercise the campaign and both games’ room protocols.
- Made with [Natural Earth](https://www.naturalearthdata.com/). The map uses [1:110m country outlines](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-countries/) and [1:50m shaded relief](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-shaded-relief/). The board uses simplified exterior rings, compressed relief samples and custom routes. Grey areas are scenery. The regions and crossings are game rules.

## Crown Tide (`/crowntide`)

A turn-based race across 19 islands. Recruit ships, sail along the dotted routes and hold the three lighthouses. Each lighthouse pays a crown at the start of your turn. Seven crowns or the last fleet afloat wins.

- Play solo against BDB and Pip at three skill levels. Solo progress saves on this device.
- Choose **Play online** and **Create invite link**. Send that link to one friend. Blue hosts, gold joins, and BDB plays red. Keep both tabs open. Refresh the original tab to rejoin a dropped game. Online games leave your solo save alone.
- Uses the chess game's bundled Three.js and WebRTC transport. Public relays arrange the connection. Networks that block peer-to-peer traffic can prevent a match. Serve over HTTPS or localhost. Use `?net=local` for a same-browser two-tab test and `?2d=1` for the flat chart.
- Run `node --test crowntide/*.test.mjs` for the rules and room tests.

## Charleston Solitaire (`/solitaire`)
Klondike with BDB on all 52 cards. Draw 1 or 3, drag or tap to move, undo, hints, auto-finish,
best time, and a roast every time you deal a card (525 lines in the deck). Win and BDB shows up as a paper cutout to celebrate.


## Purrjong (`/mahjong`)

Mahjong solitaire with cats instead of BDB, on a 3D table: one self-contained page (`mahjong/index.html`) that borrows three.js from `chess/vendor`.
- The tiles are real blocks (ivory on top, amber underneath) on a felt mat, lit and shadowed, and they move: they drop in on the deal, lift when picked, fly together and clack when matched, and flip over on a shuffle
- Every face is drawn in SVG in the page and engraved into the tile. Paws, fish and yarn run 1 to 9, there are seven cats, and any toy matches any toy and any treat any treat
- Five wide boards for a screen on its side (Yarn Ball 52, Paw Print 82, Cat Face 88, Goldfish 108, Turtle 144) and five tall ones for a phone held upright (the same, with Cat Tower 144 in place of Turtle), so the tiles stay big either way
- Each deal is built by taking the board apart two free tiles at a time and filling those spots with a matching pair, so it can always be cleared; Shuffle does the same with the tiles that are left
- Hint, undo, a timer and a best time per board, saved on the device
- The picture steps its own quality down if frames come slowly, and a device that cannot draw 3D at all gets flat tiles instead (`?2d=1` forces them; `?q=0` to `?q=3` pins the quality; `?slow=20` plays every movement in slow motion)

## Charleston Chess (`/chess`)
3D chess against BDB on a parquet court.
- Play BDB: five levels, from Rec League up to Pro (full-strength Stockfish)
- Play friends online: lobby of everyone on the chess page, challenges, invite links, clocks,
  chat and taunts, draw offers, rematches. Peer-to-peer (no server), so a few strict networks may block it
- 500+ trash-talk lines shared across both games (`assets/roasts.js`)
- Every piece has its own kill move: Pawn Shiv, Horse Kick, Diagonal Slice, Tower Slam, Royal Blast, King's Stomp
- BDB trash talks every capture and calls out forced mates ("Mate in 4. Trash can.")
- Undo, hints, promotion picker, and the full rules (castling, en passant, draws)

## Charleston Checkers (`/checkers`)
3D checkers against BDB on the same court as the chess board, built from the chess page (same arena, dock, trash talk rail and settings).
- American checkers rules (`checkers/rules.js`): Orange moves first, jumps are forced, a jump has to be finished,
  a man that reaches the far row is kinged and his move ends there. Draw on a third repetition or 40 moves each without a jump or a man moving
- Play BDB: five levels. Rec League, JV and Varsity search a fixed depth and play loose on purpose; D1 and Pro think for 0.8 s and 2 s
  (`checkers/ai.js`, alpha-beta in a Web Worker)
- Play friends online through the chess lobby code, in its own `checkers` room: challenges, invite links, clocks, chat, draw offers, rematches
- Orange pieces are basketballs, Ivory pieces say 2.0 PPG, and every king gets a gold crown with BDB's face. Single jumps, double jumps,
  triple jumps and kings all get their own banner and effect

## More games
Each lives in its own folder and saves a top 5 on the device.
- `freethrow/` Free Throw Frenzy: 60-second arcade hoops with real ball physics
- `whack/` Whack-a-BDB: bonk him around the break room, spare the scout
- `clockin/` Clock-In Rush: endless runner to the time clock
- `snake/` Lanyard Snake: classic snake, 3 speeds, solid or wrap walls
- `fish/` Big Fish BDB: eat smaller fish, grow, avoid sharks
- `pingpong/` Break Room Ping Pong: table tennis vs BDB, 3 levels
- `blackjack/` BDB Blackjack: BDB deals, fake chips only
- `findbdb/` Find BDB: Where's Waldo style. Six big drawn maps (Casino Floor, Bay of Quinte Beach, The Arena, Front Street,
  Ski Hill, Music Festival), a new layout every round, 300 to 1,500 people depending on the level, lookalikes that get one
  detail wrong, and his basketball and lunch to find too. Drag and zoom, wrong clicks +5 s, hints +30 s, best times per map
- `shred/` BDB Shred: Guitar Hero style on the keyboard (A S D F G, tap or hold and strum with Enter), four difficulties,
  long notes, chords on Expert, star power (Space), a crowd meter you can fail on, and a sound delay setting.
  - 101 built-in songs (`shred/songs.js`): 43 rock versions of public-domain tunes (classical pieces, folk songs, carols),
    written as note lists that `shred/music.js` harmonizes and arranges with a band and a guitar solo, and 58 originals
    written by code from a seed in six styles (rock, punk, metal, ballad, pop rock, boogie). The lead guitar only sounds
    when you hit the notes. No copyrighted songs are in the repo.
  - Your own music (`shred/import.js`): pick or drop audio files; the browser finds the note onsets, tempo and long notes
    and charts every difficulty, then you play along to the real recording (muffled for a moment on a miss). Files and
    their charts stay in that browser's IndexedDB; nothing is uploaded.
  - The neck and stage are three.js (`shred/stage3d.js`), built for built-in graphics; `?2d=1` or no WebGL gets the flat version.
- `crossword/` Charleston Crossword: a criss-cross grid built fresh each game from the word banks in `crossword/words.js`
  (Hoops, Casino floor, Break room, BDB-isms, True North, or all mixed), quick (10 words) or full (16), check and reveal,
  best times per set, and the game in progress is saved on the device
- `dice/` Charleston Dice: Yahtzee rules (joker rules and 100 point extra five of a kind included; five of a kind is called a BDB),
  3D CSS dice with BDB's face on the 1, play BDB (looks two rolls ahead over every hold, with a little noise so he averages
  about 210), solo, or pass and play for 2 to 4
- `sudoku/` Charleston Sudoku: puzzles made on the spot with one answer each (Rookie 40 clues, Starter 33, Pro 28,
  Hall of Fame as few as it can get, about 22), notes, undo, hints, mistakes in red, best times per level, and the game in
  progress is saved on the device
- `hangman/` Hang Time: hangman on a hoop, BDB hangs off the rim and six misses snaps it; 4 word categories, a streak score, and
  a Send a word link (`hangman/?w=...`, the word scrambled so it isn't readable in the link)

## BDB Karts (`/kart`)
Arcade kart racing against seven AI drivers on Palm Cove Circuit, three.js, keyboard or controller.
It's BridgeMind's game (MIT, https://github.com/bridge-mind/turbo-kart-rally), copied unchanged from
Patch's port `blendi/turbo-kart-rally` (commit 24da027). Our remix on Patch is `terry/turbo-kart-rally`.
Its LICENSE and CREDITS.md are in `kart/`.
- Race: you against seven AI drivers, as in the original.
- Six tracks, picked on the race setup screen (and by the host in an online lobby): Palm Cove Circuit (the
  original), plus five long ones built in the same code-generated style: Dune Canyon, Frostpeak Pass, Neon City,
  Jungle Temple and Volcano Gauntlet (hard: narrow road, hairpins, lava that puts you back on the road). Layouts
  and looks live in `kart/src/tracks.js`; `track.js` and `environment.js` build them.
- Hold the item button to keep a banana or shell behind you (it blocks shots from behind), release to throw;
  hold back while releasing to throw a shell backwards. Online, any racer can pause the race for everyone.
- Online: up to 8 friends in a room (create a room, share the code or the `kart/?room=CODE` link), with AI
  filling empty grid slots. It runs on the BDB Supabase server's realtime channels (`api.bigdickb.ca`,
  public anon key in `kart/src/net-config.js`); no tables. Each player's browser drives its own kart and the
  host's drives the AI; the others see them as interpolated "ghost" karts (`kart/src/online.js`, `lobby.js`).
- The server's realtime limits are raised to 1000 events/s by `~/bin/bdb-realtime-limits.sh` (cron, every
  10 min), since the realtime container resets them to 100 on every restart.
- `connect4/` Charleston Four: four in a row vs BDB, pass-and-play, or online
- `blocks/` Break Room Blocks: falling-blocks puzzle
- `tycoon/` BDB Tycoon: property-trading board game for 2–6 (bots, pass-and-play, online tables; host-authoritative, bots cover dropped seats). Three board sizes (Classic 40, Big League 48, Mega 56) with renameable streets and prices, several trade offers open at once, fees feed the Break Room jackpot, double pay for landing on Clock In, hold-to-roll power, a 3D city that grows on the board, and Run it back keeps the whole table
- `city/` BDB City (working title): a 3D city builder in three.js r185. Draw roads, zone land and a city grows along them, with traffic, weather, day and night. An early build: no saving yet, and it wants a computer rather than a phone. Built on Fable Cities by raw (MIT, CC0 art; what was changed is in `city/NOTICE.md`), with no build step. What comes next (saving, crime and fire crews, an airport, deals between cities, friends) is in `city/PLAN.md`, and the models being made for it in `city/ASSETS.md`
- `craft/` BDB Craft: a creative mode block game for computers, in three.js with no build step. Endless worlds made from a seed (eleven biomes, caves, ores, four kinds of tree, or flat), 353 blocks with their own pixel art painted by code (`tex.js`: every wood, the stones, all 16 colours of wool, concrete, powder, terracotta, glazed terracotta and stained glass, ores and deepslate ores, flowers, lights, lava; shaped blocks: slabs (two make a block), stairs, fences, gates, walls, panes, iron bars, doors, trapdoors, carpets, torches, lanterns, ladders, chains, each with a run of ids for the way it faces and for standing in water so things can be built under water (`shapes.js` has their boxes for drawing, bumping into and picking); logs lie on their side and furnaces face you; a Controls screen changes any key or mouse button, Shift sneaks; redstone (`redstone.js`: dust that carries power 15 blocks, levers, buttons, pressure plates, redstone torches that invert, repeaters, lamps, doors, TNT and powered rails, run by the host ten times a second), rails that lay themselves round corners and up slopes, minecarts you ride (`carts.js`), TNT that blows round holes; water and lava that flow from their source (water 7 blocks, lava 3, falling straight down open drops, drying up when the source goes, making obsidian or cobblestone where they meet; `liquids.js`, run by the host), buckets, sand and gravel that fall, concrete powder that sets in water; worlds made after the world update use `gen2.js` (jungle, bamboo, savanna, desert, badlands, swamp, taiga, snowy taiga, cherry groves, meadows, mushroom islands, peaks, rivers, warm oceans with coral, icebergs, deepslate, every ore, lava pools, springs that make waterfalls, mineshafts with rails, villages, desert wells, igloos, shipwrecks, ruined portals) while older worlds keep `gen.js`; ids are 16 bits and only ever added to, and worlds saved with the old 8-bit chunks are widened when they load), walking, sprinting and flying, break, place and pick, a hotbar and an inventory of every block. Chunks are 16 x 16 x 128, made and meshed in web workers (`gen.js`, `mesh.js`: greedy meshing, corner shadows, sky light that spreads under roofs and into caves, and warm light from torches, lamps, glowstone and lava that reaches 8 blocks), drawn from one texture array. Worlds save to the player's account (the Break Room Brawl one) through `craft/supabase.sql`, which has to be run once in Supabase after `brawl/supabase.sql`, or to the browser without it. Players sign in with their BDB account the first time and make a blocky character (skin, hair, eyes, face, extras, top, colours, jersey number; `skin.js`), kept on the account; F5 shows yourself, and in first person you see your own arm holding the block. Days last 20 minutes with a sun, a moon that changes phase, stars, sunsets and 3D clouds (`sky.js`; the host keeps the time, `/time day` or `night` in chat sets it, and it can be switched to always day). Animals (cows, pigs, sheep, chickens, horses, rabbits, wolves, foxes, cats, goats, llamas, by biome), villagers in villages and, at night, zombies, husks, skeletons that shoot, creepers that blow up, spiders and endermen (`mobs.js`; the host runs them). Everything has health and a bar over its head when hurt; swords, axes, a bow and a trident do real damage; spawn eggs for every one; with "Monsters can hurt you" on you have ten hearts, take falls and lava, and start again at the spawn when they run out. Water and lava move on screen. Weather (`weather.js`): clear spells, rain and thunderstorms come and go (the host decides); snow falls in cold biomes and high up, rain elsewhere, nothing in deserts, badlands and savannas, and none under a roof; storms darken the sky and throw lightning, and in open country a storm can spin up a tornado that wanders, throws you and the animals about and tears up plants and leaves. `/weather clear`, `rain`, `thunder` or `tornado` in chat. Friends join a world with a six letter code, or from Friends building on the start screen, over the chess transport: the host's copy is the real one, only chunks someone changed travel, and only the host saves (`party.js`) Cities and towns in new worlds (three sizes, up to huge cities whose towers reach the height limit, named after real places), with streets, parks, cars and street lamps, the city's name in giant letters in the sky and a welcome title as you walk in; Belleville and Kingston, Ontario, are built after the real places (Belleville City Hall's clock tower, the Moira River and the Bay Bridge; Kingston City Hall, Confederation Park, Market Square, Fort Henry, the LaSalle Causeway, Murney Tower and Grant Hall). Teleport to a city from the pause menu (searchable, nearest first), or `/city`, `/city <name>` and `/tp x y z`.
- `fleet/` Sink BDB: hide your fleet and hunt his, vs BDB at 3 levels or online 1v1 with a fair-play check
- `brawl/` Break Room Brawl: 3D lane battles in three.js. 248 characters, buildings, spells and traps in 10 builds each (2,480 cards). Every card has one fixed rarity and one of 12 types, and stacking a type in a deck makes it fight harder. Above Legendary sits a God tier (Thor, Death and Zeus so far: powers that reach the whole map, one God to a deck, found in the Divine Chest). Mana comes in half as fast again every two minutes of a match. A deck holds at most 7 Rare, 5 Epic, 3 Legendary and 1 God. Card levels add 3% each and change the card's colour every two levels. A daily reward, three jobs a day (an easy one, a middling one and a hard one, with a chest for doing all three), a win streak and a tower bounty sit on the hub, eight career milestones on the Profile pay a chest for every rung (and upgrade tokens for the higher ones), and BDB brings his cards up to within two levels of a deck that has outgrown its place on the ladder. Abilities live in the rules (`sim.js`): landing blasts, charges, stealth, chain lightning, summons, Mana farms, tower shields. A 1,000-level ladder in ten tiers, quick battles at five skill levels (Easy to Legend), raised odds that pay more (one against two or three BDBs), a win that pays more for every tower taken, two minutes of overtime at four times the Mana, chests with stated odds, 43 ready-made decks, player upgrades bought with tokens from the ladder, a deck builder for new players (the starter deck is bought from a budget of 1,500 coins, and 150,000 more land once it is built), three deck slots that can sit part-built, cards that can be sold back to the Market for a price set by rarity alone (20, 80, 300, 1,200 and 8,000 coins from Common to God; one from its sheet or several at once from the Deck tab, never a card that is in a deck and never the last deck's worth), four graphics settings that step down by themselves on a slow device, 15 arenas (five built in 3D, ten painted floors in `brawl/maps/` that each ladder tier calls home, with the river and bridges read off the painting), device saves with a save code (`store.js` brings old saves up to date), online 1v1 and co-op for two against two or three BDBs at a chosen level, with emotes, pause and a rematch from the result screen (host-authoritative over the chess transport), and a running head-to-head score against every real opponent. Models: KayKit character packs by Kay Lousberg and Ultimate Monsters by Quaternius (all CC0, see `brawl/models/SOURCES.txt`), sharing clip libraries (`am.glb`, `al.glb`) and a weapon rack (`wp.glb`); the forty-odd hero characters (the rigs marked `R` in `brawl/rigs.js`) were generated, rigged and animated with Hyper3D Rodin for this game; the hundred-odd `T_` characters were generated with Tripo and rigged for this game by a fitter of its own (a 20-joint skeleton found from the shape of each T-pose model, or taken from the model's own skeleton when it came with one, and skin weights by bone heat through a voxel copy of it), and all of them play one shared clip library, `aG.glb`. Two are different: the horse (`BlackHorse.glb`) is a Tripo model rigged and animated with Rodin, and the Headless Horseman (`T_Horseman.glb`) is one solid model that is rocked by code. Model files are meshopt-compressed and loaded per match; card pictures in `brawl/art/` are rendered from the models. Scenery in `brawl/props/` is bundled from KayKit Medieval Hexagon, City Builder, Furniture, Restaurant and Dungeon packs (all CC0). Pan/zoom camera, tap-to-inspect, bloom on desktop. Nothing just vanishes when it dies: the rules say what finished each troop and where the blow came from (a `dead` event), and the view picks how the body takes it (thrown clear by a blast or a big hit, toppled, frozen where it stands, dropped out of the sky, flattened by a trap) and what is left of it (burnt to ash, shattered ice, a puddle, lightning that lights it up from the inside, and by type: bones, scrap and sparks, falling leaves, flying paperwork, a column of light, a shadow that swallows it, a soul that leaves). Loose pieces come from two instanced pools, and with reduced motion on everything simply fades. Troops take orders: tap one of yours (or a building that shoots), then tap an enemy troop, building or tower, and it goes for that, past anything nearer, until one of them is gone (`order` in `sim.js`; a guest's order goes to the host the way a card does, a taunt still cannot be ignored, and tapping the troop again calls it off). A troop that finishes three enemies in one life goes on a rampage and gets a perk set by its type (`RAMPAGE` in `cards.js`: Dragon Fury, Wildfire, Cold Snap, Mana Surge, Soul Feast, Smoke, On the Scent, Overgrowth, War Frenzy, Rally, Overclock, Coffee Break), and steps up again at six. The perks ride on a small buff engine in the rules (a list on the unit, totals the rules read) that Boost cards will share. Every card has four goals that each pay coins once, 992 in all (`goalsOf` in `cards.js`: times played, wins with it in the deck, enemies it finished, towers it finished, with stand-ins for cards that cannot do those). The rules keep count per card, including whatever a card summons and whatever its fire or poison finishes; the counts reach a guest in the `over` event, and progress lives in the save. Boosts are a second, small deck that costs no Mana: 504 of them (`BOOSTS` in `cards.js`: fourteen effects, from Lightning Speed and Iron Skin to Second Chance, each for every one of the twelve types, in three strengths). A Boost is dropped on a spot and reaches every troop of its side standing there, whatever its type; troops of the Boost's own type get half as much again. A player keeps a Boost deck of eight for each deck slot, is dealt one every 30 seconds of a match and holds six at most (with a full hand nothing more arrives). Everyone is given twelve plain ones for the types of their deck; the Market sells a Boost Box and every Boost singly. BDB brings his own from the eleventh rung of the ladder up, and uses them: the ones that mend on troops that are hurt, the ones that protect or hit harder on troops in a fight. A guest's Boost deck travels with its hello, and its plays go to the host the way cards do. A player's first match waits for their first card and shows four tips as they come to matter. While a match loads, both sides are shown on name plates with a tip under them, and the result screen names the troop that did the most damage. The game can be added to a phone's home screen (`brawl/manifest.webmanifest`), where it opens without the browser around it. A service worker (`brawl/sw.js`) keeps a copy of the game on the device: the page is asked for fresh each time, files with a version in their address come straight from the copy, and models and pictures are shown from the copy and refreshed behind the scenes, so the game opens at once and plays against BDB with no signal (open it once with `?nosw=1` to throw the copy away). Sound is in `brawl/audio.js`: one file of effects and one looping battle theme in `brawl/snd/` (where each came from is in `brawl/snd/CREDITS.md`), balanced against each other by measured loudness; in the menus the music is muffled, as if the match were next door. Coins, crowns, chests, the trophy and the Mana crystal in `brawl/ui/` are pictures of Tripo models. Accounts, cloud saves, the online list, invites, trading and the league table (everyone with an account, by ladder level, then trophies) go through the SQL functions in `brawl/supabase.sql` (run it once in the Supabase SQL editor; the project URL and anon key are in `brawl/config.js`). Without it the game falls back to saves on the device. Battle Royale puts you and four BDBs in the Octagon, each with a King Tower and two guard towers, no teams and Mana x2 from the start: lose your King Tower and you are out, last one standing wins (`maps/ring.glb` is the arena: made in Tripo, then levelled, sized so its inner wall is the edge of play, and thinned to 40k triangles). Tapping a player in Who's on or the league table opens their profile (level, record, milestones, decks), and from there a trade offer: up to five cards and some coins each way, answered whenever the other player is next on (accept, counter or turn down). What an offer gives is held on the server until it is answered (`brawl_offers` and `brawl_mail` in `supabase.sql`); deliveries reach the save once, by id.

New games start from `assets/TEMPLATE.html`, which uses the shared `assets/kit.css` and `assets/kit.js`.

## Credits
- Chess engine: [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL, see `chess/engine/LICENSE.txt`)
- Chess rules: [chess.js](https://github.com/jhlywa/chess.js) (BSD, see `chess/vendor/chess.js.LICENSE.txt`)
- 3D: [three.js](https://threejs.org) (MIT, see `chess/vendor/three.LICENSE.txt`)
- City builder: [Fable Cities](https://github.com/rawprogress/fable-cities) by raw (MIT, see `city/LICENSE-fable-cities.txt`), its art CC0 from ambientCG, Poly Haven and Kenney (see `city/assets/CREDITS.md`)
- Online play: [Trystero](https://github.com/dmotz/trystero) (MIT, see `chess/vendor/trystero.LICENSE.txt`). Add `?net=local` to test two tabs without internet.
