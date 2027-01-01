/* BDB National: 18 holes, par 72. Everything is in yards, measured from the tee.
   path   centre line of the hole, tee first, middle of the green last ([x, y], +x is right, +y is toward the green)
   fw     fairway width            fwStart  where the fairway begins (yards from the tee)
   green  {r radius, tilt [right, forward] in % slope, elev metres above the tee}
   bunkers [s, off, r, stretch]  s = yards along the path (negative = back from the green), off = yards right (+) or left (-)
   water   {pond: [s, off, r, stretch]} · {creek: [s, width]} · {side: [from, to, off, width]}
   ocean   {side: 'left'|'right', off}  the sea past that distance from the centre line
   theme   park · pine · coast        hills  how rolling the land is (metres)        gap  rough before the tree line (yards) */

export const HOLES = [
  {name: 'Opening Drive', par: 4, theme: 'park', hills: 2.5, gallery: [{line: [-4, 19], l: 9.5, rows: 2}, {line: [-4, 19], l: -11.5, rows: 2}],
    marks: [{k: 'balloon1', s: 1, f: 250, l: -92, up: 50, size: 1.5}, {k: 'balloon2', s: 1, f: 430, l: 96, up: 92, size: 1.4}, {k: 'balloon3', s: 1, f: 520, l: -60, up: 128, size: 1.4}],
    tip: 'Nice easy par 4 to start. BDB has bogeyed it eleven years in a row.',
    path: [[0, 0], [0, 255], [16, 385]], fw: 36,
    green: {r: 15, tilt: [1, -1.2]},
    bunkers: [[238, -23, 12, 1.6], [262, 21, 10, 1.4], [-13, -19, 8, 1], [-7, 19, 7, 1.2]]},
  {name: 'Lakeside', par: 3, theme: 'park', hills: 1.5,
    marks: [{k: 'boathouse', f: -33, l: -29}, {k: 'balloon2', f: 190, l: 100, up: 70, size: 1.4}],
    tip: 'All carry over the lake. BDB keeps a spare sleeve of balls just for this one.',
    path: [[0, 0], [0, 165]], fwStart: 140,
    green: {r: 14, tilt: [-1, -1.5], elev: 1},
    water: [{pond: [92, 0, 40, 1.25]}],
    bunkers: [[-6, -18, 7, 1], [-2, 17, 7, 1.2]]},
  {name: 'The Long Haul', par: 5, theme: 'pine', hills: 3,
    marks: [{k: 'truck', s: 128, l: -33, turn: -1.5708}, {k: 'bridge', s: 318, l: 15}],
    tip: 'Long par 5 bending left, with a creek right where your second shot wants to land.',
    path: [[0, 0], [-8, 270], [-58, 420], [-74, 535]], fw: 34, dip: 5,
    green: {r: 15, tilt: [1.5, 0]},
    water: [{creek: [318, 9]}],
    bunkers: [[252, 23, 13, 1.6], [430, 20, 10, 1.3], [-15, -18, 8, 1], [-6, 20, 9, 1.2]]},
  {name: 'Pine Alley', par: 4, theme: 'pine', hills: 2, gap: 8,
    marks: [{k: 'lookout', f: 44, l: -13}],
    tip: 'Narrow chute through the pines. Driver is optional. Ego is not.',
    path: [[0, 0], [0, 410]], fw: 28, dip: 4,
    green: {r: 14, tilt: [0, -2]},
    bunkers: [[268, -16, 10, 1.6], [-14, 18, 9, 1], [-5, -19, 8, 1.2]]},
  {name: 'Clock-In Corner', par: 4, theme: 'pine', hills: 2.5, gap: 10,
    marks: [{k: 'clocktower', s: 200, f: 78, l: 4}],
    tip: 'Hard right at the corner, like BDB leaving the second his shift ends.',
    path: [[0, 0], [0, 215], [70, 300], [102, 352]], fw: 32,
    green: {r: 14, tilt: [-1.5, -1]},
    bunkers: [[232, -21, 12, 1.4], [-11, -17, 8, 1], [-4, 18, 7, 1]]},
  {name: 'Sand Trap Hill', par: 3, theme: 'pine', hills: 2,
    marks: [{k: 'sandcastle', f: 37, l: 2}],
    tip: 'Uphill to a green with sand on every side. Take one more club.',
    path: [[0, 0], [0, 188]], fwStart: 150, dip: 5,
    green: {r: 13, tilt: [0, 2], elev: 7},
    bunkers: [[-15, -16, 7, 1.2], [-15, 16, 7, 1.2], [-1, -20, 6, 1.3], [-1, 20, 6, 1.3], [-30, 0, 8, .8]]},
  {name: 'Break Room', par: 4, theme: 'park', hills: 2,
    marks: [{k: 'pavilion', f: 32, l: -3}, {k: 'balloon3', s: 1, f: 380, l: -120, up: 80, size: 1.4}],
    tip: 'Water all down the left. BDB calls it his lunch spot.',
    path: [[0, 0], [10, 300], [0, 430]], fw: 34,
    green: {r: 15, tilt: [-1, -1]},
    water: [{side: [110, 412, -34, 22]}],
    bunkers: [[272, 24, 12, 1.5], [-12, 20, 8, 1]]},
  {name: 'Two Point Oh', par: 5, theme: 'park', hills: 3,
    marks: [{k: 'hoop', f: 33}, {k: 'balloon1', s: 1, f: 330, l: 120, up: 74, size: 1.5}],
    tip: 'Double dogleg. Named after his scoring average, not the par.',
    path: [[0, 0], [28, 240], [-10, 400], [0, 505]], fw: 34,
    green: {r: 15, tilt: [1, -1.5]},
    water: [{pond: [452, -34, 18, 1.2]}],
    bunkers: [[236, -13, 11, 1.3], [250, 40, 10, 1.2], [392, 26, 12, 1.4], [-14, -18, 8, 1], [-4, 19, 8, 1]]},
  {name: 'Clubhouse Turn', par: 4, theme: 'park', hills: 2, gallery: [{arc: [-58, 58], r: 8.5, rows: 3}], marks: [{k: 'clubhouse', f: 50}],
    tip: 'Uphill to the clubhouse green. The gallery has seen BDB putt. They came anyway.',
    path: [[0, 0], [0, 400]], fw: 34, dip: 4,
    green: {r: 15, tilt: [0, 2.2], elev: 6},
    bunkers: [[250, -20, 12, 1.5], [272, 21, 11, 1.4], [-12, -18, 8, 1], [-12, 18, 8, 1]]},
  {name: 'Seaside Start', par: 4, theme: 'coast', hills: 1.5,
    marks: [{k: 'lighthouse', s: 235, l: 92}, {k: 'sailboat', s: 120, l: 170}, {k: 'sailboat', s: 330, l: 260}, {k: 'sailboat', s: 400, l: 140}],
    tip: 'Ocean all down the right. The slice BDB calls a power fade lives out there.',
    path: [[0, 0], [-14, 250], [0, 390]], fw: 34, ocean: {side: 'right', off: 46}, cliff: 8,
    green: {r: 15, tilt: [1.5, -.5]},
    bunkers: [[232, -24, 12, 1.5], [-10, -19, 8, 1]]},
  {name: 'Dune Buggy', par: 4, theme: 'coast', hills: 2.5,
    marks: [{k: 'buggy', f: 13, l: -19, turn: .9}, {k: 'buggy', s: 24, l: 12, turn: .9}],
    tip: 'Big sandy waste areas. Pretend you are at the beach, then get out of it.',
    path: [[0, 0], [20, 230], [10, 365]], fw: 32,
    green: {r: 14, tilt: [-1, -1]},
    bunkers: [[150, -30, 20, 2.2], [205, 32, 18, 2], [272, -24, 13, 1.2], [-20, 0, 7, .9], [-4, -20, 8, 1.2]]},
  {name: 'Cliffhanger', par: 3, theme: 'coast', hills: 1.5,
    marks: [{k: 'lighthouse', f: -18, l: -86}, {k: 'sailboat', f: 60, l: -210}, {k: 'sailboat', f: 200, l: -150}],
    tip: 'Short iron over the inlet. Short is wet. Long is also, somehow, wet.',
    path: [[0, 0], [18, 150]], fwStart: 130, ocean: {side: 'left', off: 36}, cliff: 13,
    green: {r: 13, tilt: [-1.5, -1], elev: 2},
    water: [{pond: [76, 6, 31, 1.25]}],
    bunkers: [[-4, 18, 7, 1.2]]},
  {name: 'Palm Run', par: 5, theme: 'coast', hills: 2,
    marks: [{k: 'cabanas', f: 32}, {k: 'bridge', s: 382, l: 15}],
    tip: 'Downhill the whole way. Let it rip, then lay up before the creek.',
    path: [[0, 0], [0, 545]], fw: 36,
    green: {r: 16, tilt: [0, -1.5], elev: -7},
    water: [{creek: [382, 8]}],
    bunkers: [[262, -20, 12, 1.4], [282, 22, 12, 1.4], [462, -18, 12, 1.5], [-14, 18, 9, 1], [-6, -19, 8, 1]]},
  {name: 'Bunker Mentality', par: 4, theme: 'coast', hills: 2,
    marks: [{k: 'pillbox', f: 31, l: 6}],
    tip: 'Sand everywhere. BDB spent his whole twenties in bunkers. The break room kind.',
    path: [[0, 0], [-10, 420]], fw: 34,
    green: {r: 15, tilt: [1, -1]},
    bunkers: [[198, -20, 10, 1.3], [222, 18, 10, 1.3], [246, -4, 8, 1], [272, 24, 11, 1.4], [302, -22, 10, 1.3], [-16, -15, 8, 1], [-16, 16, 8, 1]]},
  {name: 'The Moat', par: 3, theme: 'coast', hills: 1,
    marks: [{k: 'castle', f: 54}],
    tip: 'Island green. Hit the green or hit the water. There is no third option.',
    path: [[0, 0], [0, 172]], fwStart: 999,
    green: {r: 15, tilt: [0, -1]},
    water: [{pond: [172, 0, 31, 1.05]}, {pond: [110, 0, 20, 1.6]}]},
  {name: 'Long Way Home', par: 5, theme: 'coast', hills: 2.5,
    marks: [{k: 'mill', f: 42, l: 8}],
    tip: 'Cut the corner over the pond if you are brave. BDB is not brave.',
    path: [[0, 0], [0, 238], [70, 400], [90, 520]], fw: 34,
    green: {r: 15, tilt: [-1, -1.5]},
    water: [{pond: [262, 46, 34, 1.4]}],
    bunkers: [[228, -24, 12, 1.4], [432, -20, 11, 1.3], [-12, 18, 8, 1], [-5, -18, 8, 1]]},
  {name: 'No Defence', par: 4, theme: 'coast', hills: 1.5, gap: 12,
    marks: [{k: 'lighthouse', s: 290, l: 84}, {k: 'sailboat', s: 170, l: 150}, {k: 'sailboat', s: 380, l: 230}],
    tip: 'Long and narrow with the ocean on the right. Named after BDB’s game.',
    path: [[0, 0], [0, 445]], fw: 28, ocean: {side: 'right', off: 40},
    green: {r: 14, tilt: [1, -1]},
    bunkers: [[262, -18, 11, 1.6], [-14, -17, 8, 1], [-4, 18, 8, 1]]},
  {name: 'Buzzer Beater', par: 4, theme: 'coast', hills: 2, gallery: [{arc: [-30, 30], r: 9, rows: 3}],
    marks: [{k: 'standr', f: 25, l: -25, turn: .72}, {k: 'standl', f: 25, l: 25, turn: -.72}, {k: 'board', f: 38}, {k: 'bridge', s: 404, l: -13}, {k: 'sailboat', s: 200, l: -190}, {k: 'sailboat', s: 420, l: -150}],
    tip: 'Last hole. Creek in front of the green and the whole gallery watching. No pressure.',
    path: [[0, 0], [-20, 280], [0, 440]], fw: 34, ocean: {side: 'left', off: 58},
    green: {r: 15, tilt: [0, -1.5]},
    water: [{creek: [404, 8]}],
    bunkers: [[262, 24, 13, 1.5], [-8, -20, 8, 1], [-2, 20, 8, 1]]},
];

/* ---------------- a different course every game ----------------
   Any number of 100 or more makes its own hole, the same one on every machine. The ones listed in GOOD have been built and played
   by a computer caddie to check they are fair. A new game deals from those and from the 18 above. The last digit of the number
   says what the hole is for: 1 opens a round (crowd at the tee), 8 closes one (grandstands and the leaderboard), the rest go in between. */
export const dice = id => { let s = Math.imul(id, 2654435761) >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const NAMES = {
  any: ['Airball Alley', 'Bench Warmer', 'Garbage Time', 'Pump Fake', 'Full Court Press', 'Pick and Roll', 'Free Throw', 'Double Dribble', 'Sixth Man', 'No Look', 'Sky Hook', 'Box Out', 'Fast Break', 'Triple Threat', 'Jump Ball', 'Turnover', 'Cold Streak', 'Ball Hog', 'Technical Foul', 'Load Management', 'Ten Day Contract', 'Undrafted', 'Practice Squad', 'Halftime Show', 'Shot Clock', 'The Bricklayer', 'Night Shift', 'Overtime', 'Sick Day', 'Payday', 'Forklift Certified', 'Hard Hat', 'Steel Toes', 'Punch Card', 'Double Shift', 'Long Weekend', 'Double Double', 'Two Four', 'Cottage Country', 'Toque Weather', 'Lawn Chair', 'Group Chat', 'Left on Read', 'Low Battery', 'No Refunds', 'Warm Beer', 'Gas Station Sushi', 'Dad Shoes', 'Cargo Shorts', 'Participation Trophy'],
  water: ['Soggy Socks', 'The Deep End', 'Wet Shoes', 'Lost and Drowned', 'Fish Food', 'Splash Zone', 'The Bathtub', 'No Lifeguard', 'Bring a Towel', 'Duck Tax', 'Ball Pond', 'Belly Flop'],
  creek: ['Creek Freak', 'Up the Creek', 'Puddle Jumper', 'Rubber Boots', 'Little Trickle', 'Leaky Faucet', 'Wet Floor Sign'],
  sand: ['Litter Box', 'Beach Day', 'Sand in the Shorts', 'The Sandbox', 'Bring a Shovel', 'Dust Bowl', 'Cat Heaven', 'Shake Your Shoes'],
  left: ['Hook Shot', 'Left Out', 'The Elbow', 'Wrong Turn', 'Blind Corner', 'Around the Bend'], right: ['Hard Right', 'Right of Way', 'The Banana', 'Exit Only', 'Blind Corner', 'Around the Bend'],
  snake: ['The Crossover', 'Ankle Breaker', 'Euro Step', 'Garden Hose', 'Side Streets', 'Drunk Uncle'],
  up: ['Stairmaster', 'The Climb', 'Bad Knees', 'Nosebleeds', 'Top Bunk', 'Base Camp'], down: ['Free Fall', 'The Drop', 'Slip and Slide', 'Brake Check', 'The Elevator', 'Bunny Hill'],
  island: ['All or Nothing', 'Dry Land', 'Castaway', 'Lonely Green', 'Man Overboard'], sea: ['Salt Bath', 'Gull Country', 'High Tide', 'Undertow', 'Sea Legs', 'Fish and Chips', 'Motion Sickness', 'Sunscreen'],
  narrow: ['Bowling Alley', 'Tight Jeans', 'The Hallway', 'Mail Slot', 'One Lane Road', 'Middle Seat'], long: ['The Commute', 'Road Trip', 'Are We There Yet', 'Bring a Snack', 'The 401', 'Leg Day'],
  short: ['Fun Size', 'Go For It', 'Snack Break', 'Low Hanging Fruit', 'Drive Thru', 'Quick Lunch'], tiny: ['Dinner Plate', 'The Thimble', 'The Coaster', 'Bottle Cap'], huge: ['The Parking Lot', 'Airport Runway', 'King Size'],
  open: ['First Coffee', 'Warm Up', 'Roll Call', 'Morning Breath', 'Opening Tip', 'Snooze Button', 'Cold Start'], last: ['Last Call', 'Final Whistle', 'Winner Buys', 'Loser Drives', 'One for the Road', 'Closing Time', 'Walk Off']};
const TIPS = {
  any: ['Nothing tricky here. BDB will find a way.', 'Fair and square. So no excuses, BDB.', 'Hit it straight, hit it again, pretend it was easy.', 'BDB calls this one a birdie hole. He has never birdied it.', 'Pick a spot, trust it, and do not listen to anyone talking.'],
  water: ['Water by the landing area. Aim away from it, unlike BDB.', 'The lake is undefeated. BDB is 0 and 14.', 'There are more balls in that water than fish.'],
  greenwater: ['Water guards the green. Long is fine. Wet is not.', 'The pond by the green has a BDB section.'],
  carry: ['All carry over the water. Take enough club and forget it is there.', 'The ball has to clear the pond. So does your confidence.'],
  creek: ['A creek cuts across at {n} yards. Lay up or send it.', 'Mind the creek {n} yards out. BDB never does.'],
  sand: ['Bunkers everywhere you want to be.', 'Sand on both sides. Straight is the only way through.'],
  left: ['Bends left. A safe shot up the right side opens up the green.', 'Dogleg left. Do not cut it too fine.'], right: ['Bends right. Stay left off the tee for a clear look.', 'Dogleg right. BDB always tries to cut the corner. Always.'],
  snake: ['Left, then right, then left again. Position beats power here.', 'It wiggles. Two good shots beat one hero shot.'],
  up: ['Uphill all the way. Take one more club than you think.', 'The green sits way up there. Short rolls back to your feet.'], down: ['Way downhill. The ball hangs forever, so take one less club.', 'It plays shorter than it looks. Let gravity do the work.'],
  island: ['Island green. Hit it or get wet.', 'Land on the green or swim for it.'], sea: ['Ocean down the whole {side} side. The wind and the gulls are not your friends.', 'Anything {side} is in the sea. Anything else is fine.'],
  narrow: ['Tight between the trees. Leave the driver in the bag if you have doubts.', 'Skinny fairway. Breathe in.'], long: ['A long one. Three solid shots and nobody gets hurt.', 'Bring a snack, this takes a while.'],
  short: ['Short enough to go for it, and that is the trap.', 'You can drive this green. You can also lose two balls trying.'], tiny: ['The green is about the size of a dinner table. Be precise.', 'Tiny green. Take dead aim.'], huge: ['Huge green. Getting on is easy, two putting is not.', 'You could land a plane on this green. Then putt for ten minutes.'],
  open: ['First hole. Everyone is watching, no pressure.', 'Easy does it. BDB is still stretching.'], last: ['Last hole. The crowd came to see someone choke.', 'This is for bragging rights. BDB has never had any.']};
const made = new Map();
export function makeHole(id){
  if (made.has(id)) return made.get(id);
  const r = dice(id), R = (a, b) => a + (b - a) * r(), I = (a, b) => Math.round(R(a, b)), pick = a => a[Math.floor(r() * a.length)], odds = p => r() < p, sgn = () => r() < .5 ? -1 : 1, role = id % 10, first = role === 1, last = role === 8;
  const theme = pick(['park', 'pine', 'coast']), q = r(), par = first ? (q < .8 ? 4 : 5) : last ? (q < .6 ? 4 : 5) : q < .30 ? 3 : q < .72 ? 4 : 5, tags = [], h = {name: '', par, theme, hills: +R(1, theme === 'coast' ? 2.5 : 3.6).toFixed(1), fw: I(30, 38), green: {r: I(13, 16), tilt: [+R(-1.8, 1.8).toFixed(1), +R(-1.8, 1).toFixed(1)]}, bunkers: [], water: [], marks: []};
  // the line of the hole: legs of so many yards, each after a turn in degrees (+ is right)
  const walk = legs => { let x = 0, y = 0, a = 0; const p = [[0, 0]]; for (const [turn, len] of legs){ a += turn * .0174533; x += Math.sin(a) * len; y += Math.cos(a) * len; p.push([Math.round(x), Math.round(y)]); } return p; };
  const bend = (a, L1, t, L2) => [[a, L1 - 24], [t * .5, 48], [t * .5, L2 - 24]];
  let way = 0, corner = 0;
  if (par === 3) h.path = walk([[R(-7, 7), I(132, 205)]]);
  else if (par === 4){
    const k = r(); way = sgn();
    if (k < .30) h.path = walk([[0, I(355, 450)]]);
    else if (k < .62){ corner = I(222, 262); h.path = walk(bend(0, corner, way * I(18, 34), I(120, 185))); tags.push(way < 0 ? 'left' : 'right'); }
    else if (k < .78){ corner = I(206, 232); h.path = walk(bend(0, corner, way * I(40, 56), I(112, 150))); tags.push(way < 0 ? 'left' : 'right'); }
    else if (k < .88){ h.path = walk([[0, I(150, 175)], [way * 15, I(105, 125)], [-way * 26, I(110, 140)]]); tags.push('snake'); }
    else { h.path = walk([[0, 180], [way * R(0, 10), I(98, 128)]]); tags.push('short'); way = 0; }
  } else {
    const k = r(); way = sgn();
    if (k < .24) h.path = walk([[0, I(505, 565)]]);
    else if (k < .58){ corner = I(232, 258); h.path = walk([...bend(0, corner, way * I(18, 28), 150), [-way * I(20, 34), I(118, 152)]]); tags.push('snake'); }
    else if (k < .82){ corner = I(236, 262); h.path = walk([...bend(0, corner, way * I(24, 34), 140), [way * I(20, 30), I(110, 145)]]); tags.push(way < 0 ? 'left' : 'right'); }
    else { corner = I(262, 290); h.path = walk(bend(0, corner, way * I(28, 42), I(212, 250))); tags.push(way < 0 ? 'left' : 'right'); }
    if (holeYards(h) > 535) tags.push('long');
  }
  const L = holeYards(h), G = h.green;
  // how the land lies, and the size of the target
  if (!first){ const k = r(); if (k < .15){ G.elev = I(4, par === 3 ? 8 : 7); G.tilt[1] = +R(.8, 2).toFixed(1); tags.push('up'); } else if (k < .32){ G.elev = -I(5, par === 3 ? 12 : 9); tags.push('down'); } const g = r(); if (g < .12){ G.r = 11; tags.push('tiny'); } else if (g < .24){ G.r = I(18, 20); tags.push('huge'); } if (par > 3 && r() < .14){ h.fw = I(25, 28); h.gap = I(8, 11); tags.push('narrow'); } }
  // water: one kind to a hole, never under the tee, the green or the whole landing area
  const fw2 = h.fw / 2, w = r(); let side = 0, creek = 0;
  if (theme === 'coast' && w < .46){ side = par > 3 && corner ? way : sgn(); h.ocean = {side: side > 0 ? 'right' : 'left', off: I(par === 3 ? 34 : 44, 56)}; tags.push('sea'); if (odds(.62)) h.cliff = I(6, 15); if (par === 3 && odds(.5)) h.water.push({pond: [Math.round(L * .48), 0, Math.round(L * .2), 1.3]}); }
  else if (par === 3 && !G.elev && w < .58 && odds(.28)){ h.water.push({pond: [L, 0, G.r + I(15, 18), 1.05]}, {pond: [Math.round(L - G.r - 46), 0, 20, 1.6]}); h.fwStart = 999; tags.push('island'); }
  else if (w < .78 && !(G.elev > 0)){
    const k = r();
    if (par === 3){ if (k < .6) h.water.push({pond: [Math.round(L * .54), I(-6, 6), Math.round(L * R(.17, .23)), +R(1, 1.35).toFixed(2)]}); else if (k < .8) h.water.push({creek: [creek = L - G.r - I(14, 20), I(7, 9)]}); else { side = sgn(); h.water.push({pond: [L - I(4, 14), side * (G.r + I(20, 25)), I(15, 20), +R(1.1, 1.5).toFixed(2)]}); } tags.push(creek ? 'creek' : k < .6 ? 'carry' : 'greenwater'); }
    else if (k < .30){ h.water.push({creek: [creek = par === 5 && odds(.5) ? I(318, 340) : L - I(52, 88), I(7, 10)]}); tags.push('creek'); }
    else if (k < .55){ side = corner ? -way : sgn(); const a = I(110, 170); h.water.push({side: [a, Math.min(L - 22, a + I(150, 290)), side * Math.round(fw2 + I(16, 20)), I(18, 24)]}); tags.push('water'); }
    else if (k < .78){ side = sgn(); h.water.push({pond: [L - I(6, 34), side * (G.r + I(21, 27)), I(15, 21), +R(1.1, 1.5).toFixed(2)]}); tags.push('greenwater'); }
    else if (corner){ h.water.push({pond: [corner + I(0, 24), way * I(44, 54), I(22, 30), +R(1.1, 1.4).toFixed(2)]}); side = way; tags.push('water'); }
  }
  // sand: by the landing area, round the green, sometimes too much of it
  const wet = h.water.length || h.ocean, much = !tags.includes('island') && odds(wet ? .12 : .26), B = (s, o, rr, st = +R(1, 1.5).toFixed(1)) => h.bunkers.push([Math.round(s), Math.round(o), rr, st]), dry = (s, o) => !(creek && Math.abs(s - creek) < 22) && !(side && Math.sign(o) === side);
  if (par > 3){ const n = much ? 5 : I(1, 3); for (let i = 0; i < n; i++){ const s = I(much ? 175 : 228, 288), o = (i % 2 ? 1 : -1) * (corner && i === 0 ? way : 1) * (fw2 + I(2, 7)); if (dry(s, o) && s < L - 60) B(s, o, I(9, 13)); } if (par === 5) for (const o of [-1, 1]) if (odds(.55)){ const s = I(385, L - 70), x = o * (fw2 + I(2, 6)); if (dry(s, x)) B(s, x, I(9, 12)); } if (much && dry(L - 48, 0)) B(L - 44, 0, 8, .9); }
  if (!tags.includes('island')){ const spots = [[-12, -1], [-12, 1], [-3, -1], [-3, 1], [-16, -.8], [-16, .8]], n = much ? 4 : I(1, 3); for (let i = 0; i < n; i++){ const [s, o] = spots.splice(Math.floor(r() * spots.length), 1)[0], x = o * (G.r + I(4, 6)); if (dry(L + s, x)) B(s, x, I(7, 9), +R(1, 1.3).toFixed(1)); } }
  if (!h.water.length && !h.ocean && odds(par === 3 ? .55 : .42)) h.dip = I(3, par === 3 ? 9 : 7);
  if (much) tags.push('sand'); if (par === 3) h.fwStart = h.fwStart || Math.max(90, L - I(26, 48));
  // something to look at
  const M = h.marks, sky = n => { for (let i = 0; i < n; i++) M.push({k: 'balloon' + (1 + (i + id) % 3), s: 1, f: I(230, 520), l: sgn() * I(55, 125), up: I(50, 125), size: +R(1.3, 1.6).toFixed(1)}); };
  if (h.ocean){ for (let i = 0; i < 3; i++) M.push({k: 'sailboat', s: I(60, L), l: side * I(h.ocean.off + 75, h.ocean.off + 210)}); if (odds(.6)) M.push({k: 'lighthouse', s: Math.round(L * R(.55, .8)), l: side * (h.ocean.off + I(38, 46))}); }
  if (creek) M.push({k: 'bridge', s: creek, l: sgn() * Math.round(par === 3 ? 15 : fw2 - 3)});
  if (last) M.push({k: 'standr', f: 25, l: -25, turn: .72}, {k: 'standl', f: 25, l: 25, turn: -.72}, {k: 'board', f: 38});
  else if (odds(.72) && !(G.elev < -6)){ const c = {park: ['pavilion', 'hoop', 'clubhouse', 'mill', 'castle', 'clocktower'], pine: ['lookout', 'sandcastle', 'pavilion', 'castle', 'clocktower', 'hoop'], coast: ['cabanas', 'pillbox', 'mill', 'sandcastle', 'castle', 'pavilion']}[theme], k = pick(c), f = {pavilion: 33, hoop: 34, clubhouse: 51, mill: 42, castle: 55, clocktower: 40, lookout: 44, sandcastle: 38, cabanas: 33, pillbox: 32}[k]; M.push({k, f, l: k === 'lookout' ? sgn() * 13 : I(-5, 5)}); }
  if (theme !== 'coast' && odds(.45)) sky(I(1, 3));
  // people
  if (first) h.gallery = [{line: [-4, 19], l: 9.5, rows: 2}, {line: [-4, 19], l: -11.5, rows: 2}]; else if (last) h.gallery = [{arc: [-30, 30], r: 9, rows: 3}]; else if (odds(.22) && !tags.includes('island') && !tags.includes('greenwater')) h.gallery = [{arc: [-44, 44], r: 9, rows: 2}];
  for (const k of ['water', 'bunkers', 'marks']) if (!h[k].length) delete h[k];
  // a name and a word of advice that fit
  const say = first ? 'open' : last ? 'last' : ['island', 'sea', 'tiny', 'huge', 'narrow', 'up', 'down', 'creek', 'greenwater', 'carry', 'water', 'sand', 'short', 'snake', 'long', 'left', 'right'].filter(k => tags.includes(k))[0] || 'any', tipOf = tags.length && odds(.85) ? pick(tags) : say;
  h.name = pick(NAMES[say === 'greenwater' || say === 'carry' ? 'water' : odds(.62) ? say : 'any']); h.tip = pick(TIPS[first || last ? (odds(.5) ? say : tipOf) : tipOf]).replace('{n}', creek).replace('{side}', side > 0 ? 'right' : 'left');
  made.set(id, h); return h;
}
/* how hard it plays. The same hole with a tighter fairway, trees closer in, a smaller green that slopes more, extra sand where your ball wants to land, and the cup cut nearer the edge. ball.mjs does the quick greens and the thick rough. */
export const COURSES = [{name: 'Casual', note: 'Wide fairways, soft greens'}, {name: 'Tough', note: 'Tighter, quicker, more sand'}, {name: 'Brutal', note: 'Skinny fairways, glass greens, big wind'}];
const WIND = [[1, 4.6, .15], [1.8, 5.4, .06], [3.2, 6.6, 0]];      // m/s: least, how much more at most, and how often it's dead calm
export const windFor = (r, lv = 0) => { const [a, b, calm] = WIND[lv] || WIND[0], dir = r() * Math.PI * 2; return {dir, speed: r() < calm ? 0 : a + r() * b}; };
const harder = new Map();
export function holeOf(id, lv = 0){
  const h = id < 100 ? HOLES[id] : makeHole(id), key = id * 3 + lv; if (harder.has(key)) return harder.get(key);
  const o = {...h, tuck: [.34, .56, .70][lv]}; harder.set(key, o); if (!lv) return o;
  const r = dice(id * 31 + lv * 7 + 5), L = holeYards(h), fw = h.fw || 34, r0 = h.green.r || 15, island = (h.water || []).some(w => w.pond && Math.abs(w.pond[0] - L) < 6 && !w.pond[1]), G = o.green = {...h.green, r: Math.max(10, +(r0 * (island ? [1, .94, .88] : [1, .88, .78])[lv]).toFixed(1))};
  G.tilt = (G.tilt || [0, 0]).map(t => +(t * [1, 1.2, 1.4][lv]).toFixed(2)); o.fw = Math.round(fw * [1, .82, .68][lv]); o.gap = Math.max(7, Math.round((h.gap ?? 18) * [1, .84, .70][lv]));
  if (h.ocean && !(h.marks || []).some(m => m.k.startsWith('stand'))) o.ocean = {...h.ocean, off: Math.round(Math.max(o.fw / 2 + 17, G.r + 15, h.ocean.off * [1, .90, .80][lv]))};
  // the sand moves in with the edges it guards, and there is more of it
  const S = o.bunkers = (h.bunkers || []).map(([s, off, rr, st]) => { const at = s < 0 ? L + s : s, by = at > L - 34 ? r0 - G.r : Math.abs(off) > fw * .3 ? (fw - o.fw) / 2 : 0; return [s, +(Math.sign(off) * Math.max(0, Math.abs(off) - by)).toFixed(1), rr, st ?? 1]; });
  const dry = (s, off, rr) => !(h.water || []).some(w => w.pond ? Math.hypot((w.pond[0] - s) / (w.pond[3] || 1), w.pond[1] - off) < w.pond[2] * 1.25 + rr + 3 : w.creek ? Math.abs(w.creek[0] - s) < 20 + rr : Math.sign(w.side[2]) === Math.sign(off) && s > w.side[0] - 20 && s < w.side[1] + 20) && !(o.ocean && (o.ocean.side === 'right' ? 1 : -1) * off > o.ocean.off - 14 - rr);
  const clear = (s, off, rr) => S.every(b => Math.hypot((b[0] < 0 ? L + b[0] : b[0]) - s, b[1] - off) > b[2] * 1.2 + rr * 1.2 + 1.5), add = (s, off, rr, st) => { if (dry(s, off, rr) && clear(s, off, rr)){ S.push([Math.round(s), +off.toFixed(1), rr, +st.toFixed(1)]); return 1; } return 0; };
  if (h.par > 3) for (let n = 0, t = 0; n < lv && t < 14; t++){ const s = 222 + r() * 62; if (s < L - 62) n += add(s, (r() < .5 ? -1 : 1) * (o.fw / 2 + 3 + r() * 3), 8 + r() * 3, 1.1 + r() * .5); }
  if (h.par === 5) for (let n = 0, t = 0; n < lv && t < 10; t++) n += add(L - 50 - r() * 75, (r() < .5 ? -1 : 1) * (o.fw / 2 + 2 + r() * 3), 8 + r() * 2, 1.1 + r() * .5);
  if (!island) for (let n = 0, t = 0; n < lv && t < 16; t++){ const s = [-14, -5, 3][Math.floor(r() * 3)]; n += add(L + s, (r() < .5 ? -1 : 1) * (G.r + 4 + r() * 2), 6.5 + r() * 1.5, 1 + r() * .3); }
  return o;
}
export const GOOD = [
  100, 101, 102, 103, 104, 105, 107, 108, 109, 110, 111, 112, 113, 114, 115, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 133, 134, 135, 136, 137, 138, 140, 141,
  142, 144, 145, 146, 147, 148, 149, 151, 152, 153, 154, 155, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 168, 169, 170, 172, 173, 174, 175, 176, 177, 178, 179, 181, 182, 183, 184, 185,
  186, 187, 188, 190, 191, 192, 193, 194, 195, 196, 198, 199, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225,
  226, 228, 229, 230, 231, 232, 233, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 253, 254, 255, 256, 257, 258, 259, 260, 261, 262, 263, 264, 265, 267,
  269, 271, 272, 273, 274, 275, 276, 277, 278, 279, 280, 281, 282, 283, 284, 285, 286, 287, 288, 289, 290, 291, 292, 293, 294, 295, 296, 297, 298, 299, 300, 301, 302, 303, 305, 306, 308, 309,
  311, 312, 313, 314, 315, 316, 317, 319, 320, 321, 322, 323, 324, 325, 326, 327, 328, 329, 331, 332, 333, 334, 335, 336, 337, 338, 340, 341, 342, 343, 344, 345, 347, 348, 349, 350, 351, 352,
  353, 354, 357, 358, 359, 360, 361, 362, 363, 364, 365, 366, 367, 368, 369, 370, 371, 373, 374, 376, 377, 378, 379, 380, 383, 384, 385, 386, 387, 388, 390, 391, 392, 393, 395, 396, 397, 398,
  399, 400, 401, 402, 403, 404, 405, 406, 407, 408, 409, 410, 411, 412, 413, 414, 415, 416, 417, 418, 419, 420, 421, 422, 423, 424, 425, 426, 427, 428];
// deal a course: 18, 9 or 3 holes, always the same for the same seed. Par comes to 72, 36 or 12, scenery changes every few holes, and no name comes up twice.
export function deal(n, seed){
  const r = dice(seed >>> 0 || 1), mix = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--){ const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, out = [], names = new Set();
  // pars: no two threes or fives in a row, and a four or five to finish
  const bag = n >= 18 ? [3, 3, 3, 3, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4] : n >= 9 ? [3, 3, 5, 5, 4, 4, 4, 4, 4] : [3, 4, 5]; let pars = bag;
  for (let t = 0; t < 400; t++){ pars = mix(bag); if (pars[0] !== 3 && pars[n - 1] !== 3 && !pars.some((p, i) => i && p !== 4 && p === pars[i - 1]) && (n < 18 || pars.slice(0, 9).filter(p => p === 3).length === 2 && pars.slice(0, 9).filter(p => p === 5).length === 2)) break; }
  const T = []; while (T.length < n){ let b = mix(['park', 'pine', 'coast']); if (T.length && b[0] === T[T.length - 1]) b = b.reverse(); for (const t of b) for (let k = 0; k < (n < 9 ? 1 : 3); k++) T.push(t); }
  for (let i = 0; i < n; i++){
    const role = i === 0 ? 1 : i === n - 1 ? 8 : 0, ok = (id, strict) => { const h = holeOf(id); return h.par === pars[i] && !names.has(h.name) && !out.includes(id) && (strict < 1 || h.theme === T[i]) && (id < 100 ? (role === 1 ? id === 0 || id === 9 : role === 8 ? id === 17 : id !== 17) : role ? id % 10 === role : id % 10 !== 1 && id % 10 !== 8); };
    const old = [...HOLES.keys()].filter(id => ok(id, 1)), made = GOOD.filter(id => ok(id, 1)); let from = old.length && r() < .34 ? old : made; if (!from.length) from = made.length ? made : old.length ? old : [...GOOD, ...HOLES.keys()].filter(id => ok(id, 0)); if (!from.length) from = [...HOLES.keys()].filter(id => HOLES[id].par === pars[i] && !out.includes(id));
    const id = from[Math.floor(r() * from.length)]; out.push(id); names.add(holeOf(id).name);
  }
  return out;
}

export const PAR = HOLES.reduce((s, h) => s + h.par, 0);
export const holeYards = h => Math.round(h.path.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - h.path[i][0], p[1] - h.path[i][1]), 0));
