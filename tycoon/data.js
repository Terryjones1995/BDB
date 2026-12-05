/* BDB Tycoon: board, cards and BDB's announcer lines. Plain data, loads in the browser and in Node. */
(function(G){
'use strict';
const TY = G.TY = G.TY || {};

/* Every street group a board can use, cheapest to priciest. Classic uses 8 of them, Big League 10, Mega 12.
   st: street names, sh: the short names printed on the board */
const MASTER = [
  {name:'Bench Seats',    color:'#a08b74', st:['End of the Bench', 'Rec League Gym', 'Water Jug Corner'], sh:['End of Bench', 'Rec Gym', 'Water Jug']},
  {name:'Rec League',     color:'#4fc7bd', st:['Driveway Hoop', 'Open Gym Night', 'Community Centre Court'], sh:['Driveway Hoop', 'Open Gym', 'Community Ct']},
  {name:'Locker Room',    color:'#ff9a3c', st:['Lost and Found Bin', 'Locker 23', 'Shower Shoe Row'], sh:['Lost + Found', 'Locker 23', 'Shower Row']},
  {name:'Break Room',     color:'#c08af0', st:['Snack Shelf', 'Microwave Line', 'The Good Chair'], sh:['Snack Shelf', 'Microwave', 'Good Chair']},
  {name:'Staff Lot',      color:'#7d95ff', st:['Staff Parking Lot', 'Employee Entrance', 'Time Clock Hallway'], sh:['Staff Lot', 'Staff Door', 'Clock Hall']},
  {name:'Front Office',   color:'#c9d3e3', st:['Mail Room', 'Copy Machine Corner', 'Manager\'s Office'], sh:['Mail Room', 'Copy Corner', 'Manager']},
  {name:'Casino Floor',   color:'#ff6b6b', st:['Slot Row', 'The Buffet Line', 'Table Games Pit'], sh:['Slot Row', 'Buffet Line', 'Tables Pit']},
  {name:'Upstairs',       color:'#ffd166', st:['High Limit Lounge', 'Show Lounge Stage', 'Penthouse Elevator'], sh:['High Limit', 'Show Lounge', 'Penthouse']},
  {name:'Tournament Row', color:'#b5e655', st:['Bracket Board', 'Media Day Tent', 'Trophy Case'], sh:['Bracket', 'Media Tent', 'Trophy Case']},
  {name:'The Arena',      color:'#3fbf6e', st:['Pro Arena Tunnel', 'Courtside Seats', 'Centre Court'], sh:['Arena Tunnel', 'Courtside', 'Centre Court']},
  {name:'Broadcast Booth',color:'#b04aa8', st:['Camera Row', 'Halftime Desk', 'Jumbotron'], sh:['Camera Row', 'Halftime', 'Jumbotron']},
  {name:'Florida Dream',  color:'#ff7eb6', st:['Recruiting Office', 'Signing Day Stage', 'Scholarship Hall'], sh:['Recruiting', 'Signing Day', 'Scholarship']}
];
const GROUP_HC = (g, G) => 50 * (1 + Math.floor(g * 4 / G));   // house cost: 50, 100, 150 or 200 by quarter of the board

/* the classic 40 space board, exactly the original game's money */
const P = (name, sh, g, price, rent) => ({k:'prop', name, sh, g, price, rent});
const CLASSIC = [
  {k:'go', name:'Clock In', sh:'Clock In'},
  P('End of the Bench', 'End of Bench', 0, 60, [2,10,30,90,160,250]),
  {k:'card', deck:'fridge', name:'Break Room Fridge', sh:'Fridge'},
  P('Rec League Gym', 'Rec Gym', 0, 60, [4,20,60,180,320,450]),
  {k:'tax', name:'Union Dues', sh:'Union Dues', amt:200},
  {k:'transit', name:'Night Bus', sh:'Night Bus', price:200},
  P('Driveway Hoop', 'Driveway Hoop', 1, 100, [6,30,90,270,400,550]),
  {k:'card', deck:'scout', name:'Scout Call', sh:'Scout Call'},
  P('Open Gym Night', 'Open Gym', 1, 100, [6,30,90,270,400,550]),
  P('Community Centre Court', 'Community Ct', 1, 120, [8,40,100,300,450,600]),
  {k:'jail', name:'Benched', sh:'Benched'},
  P('Snack Shelf', 'Snack Shelf', 2, 140, [10,50,150,450,625,750]),
  {k:'util', name:'Coffee Machine', sh:'Coffee', price:150},
  P('Microwave Line', 'Microwave', 2, 140, [10,50,150,450,625,750]),
  P('The Good Chair', 'Good Chair', 2, 160, [12,60,180,500,700,900]),
  {k:'transit', name:'Staff Shuttle', sh:'Shuttle', price:200},
  P('Staff Parking Lot', 'Staff Lot', 3, 180, [14,70,200,550,750,950]),
  {k:'card', deck:'fridge', name:'Break Room Fridge', sh:'Fridge'},
  P('Employee Entrance', 'Staff Door', 3, 180, [14,70,200,550,750,950]),
  P('Time Clock Hallway', 'Clock Hall', 3, 200, [16,80,220,600,800,1000]),
  {k:'free', name:'Break Room', sh:'Break Room'},
  P('Slot Row', 'Slot Row', 4, 220, [18,90,250,700,875,1050]),
  {k:'card', deck:'scout', name:'Scout Call', sh:'Scout Call'},
  P('The Buffet Line', 'Buffet Line', 4, 220, [18,90,250,700,875,1050]),
  P('Table Games Pit', 'Tables Pit', 4, 240, [20,100,300,750,925,1100]),
  {k:'transit', name:'Carpool Lane', sh:'Carpool', price:200},
  P('High Limit Lounge', 'High Limit', 5, 260, [22,110,330,800,975,1150]),
  P('Show Lounge Stage', 'Show Lounge', 5, 260, [22,110,330,800,975,1150]),
  {k:'util', name:'Vending Machine', sh:'Vending', price:150},
  P('Penthouse Elevator', 'Penthouse', 5, 280, [24,120,360,850,1025,1200]),
  {k:'gojail', name:'Coach Says Sit Down', sh:'Sit Down'},
  P('Pro Arena Tunnel', 'Arena Tunnel', 6, 300, [26,130,390,900,1100,1275]),
  P('Courtside Seats', 'Courtside', 6, 300, [26,130,390,900,1100,1275]),
  {k:'card', deck:'fridge', name:'Break Room Fridge', sh:'Fridge'},
  P('Centre Court', 'Centre Court', 6, 320, [28,150,450,1000,1200,1400]),
  {k:'transit', name:'Ride Home', sh:'Ride Home', price:200},
  {k:'card', deck:'scout', name:'Scout Call', sh:'Scout Call'},
  P('Recruiting Office', 'Recruiting', 7, 350, [35,175,500,1100,1300,1500]),
  {k:'tax', name:'Jersey Dry Cleaning', sh:'Dry Cleaning', amt:100},
  P('Scholarship Hall', 'Scholarship', 7, 400, [50,200,600,1400,1700,2000])
];
const CLASSIC_GROUPS = [0, 1, 3, 4, 6, 7, 9, 11];

/* bigger boards: one string per side, corners left out. 0-9 a b: street group, * card, T tax, R transit, U utility */
const LAYOUTS = {
  48: {groups:[0, 1, 2, 3, 4, 5, 6, 7, 9, 11], sides:['0*00TR1*1U1', '2*223R33444', '55U56R66777', '88*8*R9T9*9']},
  56: {groups:[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], sides:['0*00T1R11*222', '3U334*R4455T5', '6*6677R7U88*8', '99*9aaRaUbTbb']}
};
const BOARDS = [
  {n:40, name:'Classic', blurb:'40 spaces, 8 sets. The original.'},
  {n:48, name:'Big League', blurb:'48 spaces, 10 sets. Longer laps, more to buy.'},
  {n:56, name:'Mega', blurb:'56 spaces, 12 sets, three dice. Clock In pays $500, or $800 if you land on it. Doubles still means the two white dice match.'}
];
const TAXES = {2:[['Union Dues', 'Union Dues', 200], ['Jersey Dry Cleaning', 'Dry Cleaning', 100]],
  3:[['Union Dues', 'Union Dues', 200], ['Tournament Entry Fee', 'Entry Fee', 150], ['Jersey Dry Cleaning', 'Dry Cleaning', 100]]};
const TRANSIT = [['Night Bus', 'Night Bus'], ['Staff Shuttle', 'Shuttle'], ['Carpool Lane', 'Carpool'], ['Ride Home', 'Ride Home']];
const UTILS = [['Coffee Machine', 'Coffee'], ['Water Cooler', 'Cooler'], ['Vending Machine', 'Vending']];
const CORNERS = [['go', 'Clock In'], ['jail', 'Benched'], ['free', 'Break Room'], ['gojail', 'Coach Says Sit Down', 'Sit Down']];

/* rent for any price, read off the classic streets so every board pays like the original */
const RENT_TABLE = CLASSIC.filter(s => s.k === 'prop').map(s => [s.price, s.rent]).sort((a, b) => a[0] - b[0])
  .filter((x, i, a) => !i || x[0] !== a[i - 1][0]);
function rentsFor(price){
  const T = RENT_TABLE; let lo = T[0], hi = T[T.length - 1];
  for (let i = 0; i < T.length - 1; i++) if (price >= T[i][0] && price <= T[i + 1][0]){ lo = T[i]; hi = T[i + 1]; break; }
  if (price < T[0][0]) hi = lo; else if (price > hi[0]) lo = hi;
  const f = hi[0] === lo[0] ? price / lo[0] : (price - lo[0]) / (hi[0] - lo[0]);
  return lo[1].map((r, k) => {
    const v = hi[0] === lo[0] ? r * f : r + (hi[1][k] - r) * f;
    return v < 50 ? Math.max(1, Math.round(v)) : Math.round(v / 5) * 5;
  });
}
const round10 = v => Math.round(v / 10) * 10;

function generate(n){
  if (n === 40){
    const groups = CLASSIC_GROUPS.map((m, g) => ({name:MASTER[m].name, color:MASTER[m].color, hc:GROUP_HC(g, 8)}));
    return {spaces:CLASSIC.map(s => Object.assign({}, s, s.rent ? {rent:s.rent.slice()} : {})), groups};
  }
  const L = LAYOUTS[n], G = L.groups.length;
  const groups = L.groups.map((m, g) => ({name:MASTER[m].name, color:MASTER[m].color, hc:GROUP_HC(g, G)}));
  const spaces = [], seen = Array(G).fill(0);
  let cards = 0, taxes = 0, rails = 0, utils = 0;
  const nTax = L.sides.join('').split('T').length - 1, nUtil = L.sides.join('').split('U').length - 1;
  const utilNames = nUtil === 2 ? [UTILS[0], UTILS[2]] : UTILS;
  L.sides.forEach((side, k) => {
    const c = CORNERS[k]; spaces.push({k:c[0], name:c[1], sh:c[2] || c[1]});
    for (const ch of side){
      if (ch === '*'){ const deck = cards++ % 2 ? 'scout' : 'fridge'; spaces.push({k:'card', deck, name:deck === 'scout' ? 'Scout Call' : 'Break Room Fridge', sh:deck === 'scout' ? 'Scout Call' : 'Fridge'}); }
      else if (ch === 'T'){ const t = TAXES[nTax][taxes++]; spaces.push({k:'tax', name:t[0], sh:t[1], amt:t[2]}); }
      else if (ch === 'R'){ const t = TRANSIT[rails++]; spaces.push({k:'transit', name:t[0], sh:t[1], price:200}); }
      else if (ch === 'U'){ const t = utilNames[utils++]; spaces.push({k:'util', name:t[0], sh:t[1], price:150}); }
      else {
        const g = parseInt(ch, 16), m = MASTER[L.groups[g]], j = seen[g]++;
        const first = g === G - 1 ? 350 : round10(60 + 290 * g / (G - 1));
        const price = g === G - 1 ? [350, 375, 400][j] : g === 0 ? 60 : first + (j === 2 ? 20 : 0);
        spaces.push({k:'prop', name:m.st[j], sh:m.sh[j], g, price, rent:rentsFor(price)});
      }
    }
  });
  return {spaces, groups};
}

/* custom: {names:{i:name}, prices:{i:price}, groups:{g:name}} on top of a board size. Prices move the rents with them. */
const cleanName = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>\u2013\u2014]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
function shortOf(name){
  if (name.length <= 13) return name;
  const w = name.split(' ').filter(x => !/^(the|of|and|a)$/i.test(x));
  let out = '';
  for (const x of w){ if ((out + ' ' + x).trim().length > 13) break; out = (out + ' ' + x).trim(); }
  return out || name.slice(0, 13);
}
function makeBoard(n, custom){
  n = BOARDS.some(b => b.n === n) ? n : 40;
  const b = generate(n), cu = custom && typeof custom === 'object' ? custom : {};
  const names = cu.names || {}, prices = cu.prices || {}, gnames = cu.groups || {};
  let changed = false;
  b.spaces.forEach((s, i) => {
    const nm = cleanName(names[i], 30);
    if (nm && (s.k === 'prop' || s.k === 'transit' || s.k === 'util') && nm !== s.name){ s.name = nm; s.sh = shortOf(nm); changed = true; }
    const p = Number(prices[i]);
    if (s.k === 'prop' && Number.isInteger(p) && p >= 20 && p <= 1000 && p !== s.price){ s.price = p; s.rent = rentsFor(p); changed = true; }
  });
  b.groups.forEach((g, i) => { const nm = cleanName(gnames[i], 18); if (nm && nm !== g.name){ g.name = nm; changed = true; } });
  // Clock In pay: passing it, and landing right on it. Mega pays more because laps are longer and prices climb higher
  let go = n === 56 ? 500 : 200, goExact = n === 56 ? 800 : 400;
  const cg = Number(cu.go), cx = Number(cu.goExact);
  if (Number.isInteger(cg) && cg >= 0 && cg <= 5000 && cg !== go){ go = cg; changed = true; }
  if (Number.isInteger(cx) && cx >= 0 && cx <= 10000 && cx !== goExact){ goExact = cx; changed = true; }
  const board = {n, name:(BOARDS.find(x => x.n === n).name) + (changed ? ' (custom)' : ''), spaces:b.spaces, groups:b.groups, go, goExact};
  board.key = n + ':' + hash(JSON.stringify([b.spaces, b.groups, go, goExact]));
  return board;
}
function hash(str){ let h = 2166136261; for (let i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

/* the live board. spaces and groups stay the same arrays for the life of the page (other files hold on to them),
   their contents are swapped when a game on another board loads */
const spaces = [], groups = [];
const live = {key:''};
function useBoard(b){
  if (!b || !Array.isArray(b.spaces)) b = makeBoard(40);
  if (b.key && b.key === live.key) return false;
  spaces.length = 0; groups.length = 0;
  b.groups.forEach(g => groups.push({name:g.name, color:g.color, hc:g.hc, sp:[]}));
  b.spaces.forEach((s, i) => { const x = Object.assign({}, s, {i}); if (x.rent) x.rent = x.rent.slice(); spaces.push(x); if (x.k === 'prop') groups[x.g].sp.push(i); });
  const n = spaces.length;
  // boards saved before GO pay was stored: Mega pays 500 (800 on the corner), the rest 200 (400)
  const GO = Number.isInteger(b.go) ? b.go : n === 56 ? 500 : 200, GO2 = Number.isInteger(b.goExact) ? b.goExact : n === 56 ? 800 : GO * 2;
  // Mega rolls three dice: the gold third die only adds distance, doubles still means the two white dice match
  Object.assign(TY.data, {N:n, SIDE:n / 4, JAIL:n / 4, FREE:n / 2, GOJAIL:n * 3 / 4, boardName:b.name || 'Classic', GO, GO2, DICE:n === 56 ? 3 : 2});
  live.key = b.key || ('raw' + Math.random());
  return true;
}

/* card kinds:
   goto(to: go | top | rail1 | s<side>p<n>, the nth street on that side) | near(w) | nearProp | fwd(n) | back(n) | jail | again
   money(amt) | free | repair(h, H) | each(amt: + collect, - pay) | perProp(amt) | rich(amt) | poor(amt) | pot
   {sp} in the text is the target space, {go} the Clock In pay, {go2} the pay for landing on it exactly */
const cards = {
  scout: [
    {k:'goto', to:'go', x:'A scout wants to meet at the time clock. Advance to Clock In. You land right on it, so collect ${go2}.'},
    {k:'goto', to:'top', x:'A recruiter swears you are a lock. Advance to {sp}.'},
    {k:'goto', to:'s2p3', x:'Free buffet pass. Advance to {sp}. Pass Clock In, collect ${go}.'},
    {k:'goto', to:'s1p1', x:'Break room meeting. Advance to {sp}. Pass Clock In, collect ${go}.'},
    {k:'near', w:'util', x:'Running on fumes. Go to the nearest machine. If someone owns it, roll and pay 10 times the dice.'},
    {k:'near', w:'transit', x:'Missed your ride. Go to the nearest transit stop. If someone owns it, pay double.'},
    {k:'near', w:'transit', x:'Scout says the gym is across town. Go to the nearest transit stop. Owned? Pay double.'},
    {k:'money', amt:50, x:'Your highlight tape hit 40 views. Collect $50.'},
    {k:'free', x:'Coach owes you one. Get off the bench free. Keep this card until you need it.'},
    {k:'back', n:3, x:'You forgot your lanyard. Go back 3 spaces.'},
    {k:'jail', x:'Coach caught you on your phone during the huddle. Go straight to Benched. No pay.'},
    {k:'repair', h:25, H:100, x:'The gym floor needs refinishing. Pay $25 per house and $100 per hotel.'},
    {k:'money', amt:-15, x:'Late for practice. Pay a $15 fine.'},
    {k:'goto', to:'rail1', x:'Catch the {sp} to tryouts. Pass Clock In, collect ${go}.'},
    {k:'each', amt:25, x:'You got named team captain. Everybody chips in for your new jersey. Collect $25 from each player.'},
    {k:'money', amt:150, x:'Your old rec league jersey sold online. Collect $150.'},
    {k:'fwd', n:5, x:'Fast break! Sprint ahead 5 spaces.'},
    {k:'nearProp', x:'A scout spotted an empty gym. Advance to the nearest street nobody owns. It is yours if you want it.'},
    {k:'again', x:'Coach calls your number again. Roll one more time.'},
    {k:'rich', amt:75, x:'Charity shootout. The richest other player pays you $75.'},
    {k:'money', amt:100, x:'A local gym wants to sponsor you. Collect $100.'},
    {k:'pot', x:'You found the Break Room tip jar. Take half of the jackpot.'},
    {k:'money', amt:-25, x:'Technical foul for arguing with the ref. Pay $25.'},
    {k:'goto', to:'s3p1', x:'Tryouts moved to {sp}. Advance there. Pass Clock In, collect ${go}.'}
  ],
  fridge: [
    {k:'goto', to:'go', x:'Someone set the break room clock forward. Advance to Clock In. Land right on it and collect ${go2}.'},
    {k:'money', amt:200, x:'Payroll error in your favour. Collect $200.'},
    {k:'money', amt:-50, x:'Your sneakers squeak in every meeting. New pair. Pay $50.'},
    {k:'money', amt:50, x:'You sold your spare lanyard. Collect $50.'},
    {k:'free', x:'Coupon taped inside the fridge door: get off the bench free. Keep this card.'},
    {k:'jail', x:'You microwaved fish in the break room. Go straight to Benched. No pay.'},
    {k:'money', amt:100, x:'The holiday bonus came through. Collect $100.'},
    {k:'money', amt:20, x:'Uniform deposit refund. Collect $20.'},
    {k:'each', amt:10, x:'It is your birthday. Everybody chips in for cake. Collect $10 from each player.'},
    {k:'money', amt:100, x:'You won the break room chili cook off. Collect $100.'},
    {k:'money', amt:-100, x:'Court rental for your comeback tour. Pay $100.'},
    {k:'money', amt:-50, x:'Gym membership renewal. Pay $50.'},
    {k:'money', amt:25, x:'You coached a weekend skills camp. Collect $25.'},
    {k:'repair', h:40, H:115, x:'Parking lot pothole repairs. Pay $40 per house and $115 per hotel.'},
    {k:'money', amt:10, x:'Second place in the free throw contest. Collect $10.'},
    {k:'money', amt:100, x:'Found $100 in your old warmup jacket. Collect $100.'},
    {k:'fwd', n:2, x:'Somebody left the fridge door open. Slide ahead 2 spaces.'},
    {k:'again', x:'That energy drink kicked in. Roll again.'},
    {k:'poor', amt:50, x:'Team spirit. Give $50 to the player with the least cash.'},
    {k:'perProp', amt:10, x:'Property inspection went great. Collect $10 for every property you own.'},
    {k:'pot', x:'Somebody left their lunch money in the Break Room. Take half of the jackpot.'},
    {k:'each', amt:25, x:'You won the office fantasy league. Collect $25 from each player.'},
    {k:'money', amt:-75, x:'Your phone fell in the mop bucket. Pay $75 for a new screen.'},
    {k:'back', n:2, x:'You left your lunch in the fridge. Go back 2 spaces.'}
  ]
};
const deckName = {scout:'Scout Call', fridge:'Break Room Fridge'};

const tokens = [
  {id:'ball', name:'Basketball'}, {id:'lanyard', name:'Lanyard'}, {id:'coffee', name:'Coffee Cup'},
  {id:'clock', name:'Time Clock'}, {id:'sneaker', name:'Sneaker'}, {id:'whistle', name:'Whistle'},
  {id:'trophy', name:'Trophy'}, {id:'crown', name:'Crown'}, {id:'mic', name:'Microphone'}, {id:'pizza', name:'Pizza Slice'},
  {id:'controller', name:'Controller'}, {id:'headphones', name:'Headphones'}, {id:'duck', name:'Rubber Duck'}, {id:'cone', name:'Traffic Cone'}
];
const colors = ['#ff8a2b', '#4fb3ff', '#4ade80', '#ff6fae', '#b18cff', '#f2c14e'];
const botNames = ['Bot BDB', 'Bench BDB', 'Night Shift BDB', 'Lanyard BDB', 'Two Point BDB', 'Scout Ready BDB'];
const levels = [null, {name:'Rec League'}, {name:'Varsity'}, {name:'Pro Scout'}];

/* BDB the announcer. {p} player, {o} other player, {sp} space, {g} colour set, {amt} dollars */
const lines = {
  start: [
    "Welcome to BDB Tycoon. BDB owns nothing, as usual. Let's go.",
    "Grab a token. BDB already called dibs on the lanyard.",
    "New game. Same BDB. Different league.",
    "BDB put his whole scholarship fund into this game. It was twelve dollars.",
    "Board's set. BDB says he's the commissioner. Nobody voted."
  ],
  buy: [
    "{p} buys {sp}. BDB tried to put that on layaway.",
    "{sp} sold to {p}. BDB is pretending he wasn't interested.",
    "{p} owns {sp} now. That's more real estate than BDB has ever had.",
    "Done deal. {p} grabs {sp}. BDB is still reading the deed.",
    "{p} picks up {sp}. Smart. BDB would have bought a jersey instead.",
    "{sp} goes to {p}. BDB wanted it for the view of the vending machine."
  ],
  buyBig: [
    "{p} drops ${amt} on {sp}. BDB has never seen that much money outside a dream.",
    "{sp} for ${amt}. BDB just checked his bank app and closed it real quick.",
    "Big spender alert. {p} buys {sp}. BDB is asking if it comes with a parking spot."
  ],
  rent: [
    "{p} pays {o} ${amt}. BDB says rent is a state of mind.",
    "${amt} to {o}. BDB would ask for an extension and a high five.",
    "{p} hands over ${amt}. BDB respects paying on time. He has never done it.",
    "Rent paid. {o} is up ${amt}. BDB wants a finder's fee.",
    "{p} pays up at {sp}. BDB tried paying rent in basketball stories once."
  ],
  rentBig: [
    "{p} just paid ${amt} at {sp}. BDB felt that in his lanyard.",
    "${amt}! {p} got cooked at {sp}. BDB is screaming in the break room.",
    "Ouch. ${amt} for {sp}. That's BDB's whole signing bonus. The imaginary one.",
    "{o} cashes ${amt} from {p}. BDB calls that a fast break.",
    "{p} walked into {sp} and walked out ${amt} lighter. BDB has seen worse. On his own stat sheet."
  ],
  go: [
    "{p} clocks in. ${amt}. BDB's favourite part of any job.",
    "Payday for {p}. BDB clocks in like that, minus the part after.",
    "Another lap, another ${amt}. BDB would already be on break."
  ],
  goExact: [
    "{p} lands right on Clock In. Double pay, ${amt}! BDB has never been on time for anything.",
    "Exactly on Clock In! {p} takes ${amt}. BDB punches in four minutes late, minimum."
  ],
  again: [
    "{p} gets another roll. BDB asked coach for one of those. Still waiting."
  ],
  pot: [
    "{p} dips into the Break Room jackpot for ${amt}. BDB checks the couch cushions daily."
  ],
  doubles: [
    "Doubles! {p} goes again. BDB has never had a second chance at anything.",
    "Doubles for {p}. BDB calls that an and-one.",
    "{p} rolls doubles. BDB rolled doubles once and told the story for a year."
  ],
  speeding: [
    "Three doubles in a row. Coach says sit down, {p}. BDB knows that bench well.",
    "Three doubles? Too hot. {p} gets Benched. BDB was never in danger of that."
  ],
  jail: [
    "{p} is Benched. BDB saved you a seat. He's been warming it since tryouts.",
    "Benched! {p} joins BDB in his natural habitat.",
    "{p} gets sat down. BDB says the bench is undefeated.",
    "Benched. {p}, BDB recommends the end seat. Best view of the water jug."
  ],
  jailOut: [
    "{p} is off the bench. BDB is still waiting for his number to get called.",
    "{p} rolls out of Benched. BDB took four seasons to do that.",
    "Back in the game, {p}. BDB is jealous."
  ],
  set: [
    "Full set! {p} owns all of {g}. BDB has never completed anything but a clock-in streak.",
    "{p} locks up {g}. BDB is calling his scout. Straight to voicemail.",
    "That's the whole {g} set for {p}. Houses are coming. BDB is nervous.",
    "{p} runs the table on {g}. BDB averaged 2.0 points. This is worse."
  ],
  build: [
    "{p} builds on {sp}. BDB once built a pillow fort in the break room.",
    "House on {sp}. BDB says it needs a hoop out front.",
    "Construction on {sp}. BDB is asking if they need a forward."
  ],
  hotel: [
    "Hotel on {sp}. BDB is asking about the employee rate.",
    "{p} drops a hotel on {sp}. BDB would sleep through checkout."
  ],
  mortgage: [
    "{p} mortgages {sp}. BDB has been broke with confidence for years. Welcome.",
    "{sp} goes to the bank. BDB calls that a strategic timeout."
  ],
  auction: [
    "Nobody wants {sp}? Auction time. BDB bids one high five.",
    "{sp} hits the auction block. BDB is bidding in snack shelf coupons."
  ],
  won: [
    "{p} wins {sp} for ${amt}. BDB would have bid his whole lanyard.",
    "Sold to {p} for ${amt}. BDB is still raising his hand."
  ],
  nobid: [
    "No bids on {sp}. Even BDB passed, and he buys anything on sale."
  ],
  trade: [
    "Trade done. {p} and {o} shake on it. BDB wants a cut.",
    "{p} and {o} make a deal. BDB calls it a sign and trade.",
    "Deal! BDB hasn't been involved in a trade since his rec league draft. Nobody took him."
  ],
  reject: [
    "Offer declined. BDB knows rejection. Ask any scout.",
    "{o} says no. BDB heard that from every college in Florida."
  ],
  bankrupt: [
    "{p} is bankrupt. BDB says welcome to the club. Meetings are on Tuesday.",
    "That's it for {p}. BDB will hold your lanyard.",
    "{p} is out of cash and out of the game. BDB relates on a spiritual level."
  ],
  card: [
    "{p} takes a Scout Call. BDB has been waiting by the phone for years.",
    "Fridge card for {p}. BDB's leftovers have been in there since spring."
  ],
  tax: [
    "{p} pays ${amt}. BDB just learned what dues are.",
    "Fees for {p}. BDB pays his in basketball stories."
  ],
  jackpot: [
    "{p} cleans out the Break Room jackpot. ${amt}! BDB has never left the break room that happy."
  ],
  rest: [
    "{p} hits the Break Room. BDB's home court. Take a nap.",
    "Break Room for {p}. BDB has his name carved in the good chair."
  ],
  timeup: [
    "Time! Final turn. BDB is already clocking out."
  ],
  win: [
    "{p} wins BDB Tycoon. BDB is already asking for a loan.",
    "Game over. {p} owns the board. BDB owns a lanyard.",
    "{p} takes the title. BDB says he let you win. He did not."
  ],
  youLose: [
    "Tough one. BDB says you played like a true 2.0 points per game guy.",
    "You lost. BDB is printing the box score for the break room."
  ]
};

/* extra deck roasts for BDB.roast() in this game */
const extra = [
  "BDB's net worth is one lanyard and a very confident attitude.",
  "BDB tried to mortgage his highlight tape. The bank said it's worth $2.",
  "BDB once landed on Scholarship Hall and asked if they were still hiring scouts.",
  "BDB says he invests in real estate. He means he sits on the break room couch.",
  "BDB plays property games like he played defence. Mostly watching.",
  "BDB's financial plan is waiting for a scout to call with a signing bonus."
];

TY.data = {groups, spaces, cards, deckName, tokens, colors, botNames, levels, lines, extra, BOARDS, MASTER, makeBoard, useBoard, rentsFor, cleanName, boardKey:() => live.key};
useBoard(makeBoard(40));
})(typeof window !== 'undefined' ? window : globalThis);
