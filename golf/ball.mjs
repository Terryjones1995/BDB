/* Ball flight, bounce and roll. A fixed 1/120 s step, so the same shot always ends up in the same place.
   Flight: gravity, air drag, lift from backspin, curve from sidespin, wind. Ground: bounce and roll by surface. */
import {OB, DEEP, ROUGH, FAIRWAY, FRINGE, GREEN, SAND, WATER, TEE, PATH, heightAt, slopeAt, surfaceAt, treesNear, YD} from './terrain.mjs';

export const DT = 1 / 120;
export const CUP = .108;              // twice a real cup, and the same size as the one drawn on the green
export let BREAK = .4;                // how much of the slope a rolling ball feels on the greens (setRules changes it)
export const PUTT_MAX = 6.2;          // m/s at full power with the putter (about 30 m on a flat green)
export const AERO = {K: .0191, CD: .23, KS: .0042};   // K = air density x ball area / (2 x mass)
const G = 9.81;

/* speed m/s at 100%, launch angle, backspin (thousand rpm); carry is what it flies in yards on a calm day (filled in below) */
export const CLUBS = [
  {id: 'DR', name: 'Driver', speed: 69.1, launch: 11.5, spin: 2.6},
  {id: '3W', name: '3 Wood', speed: 60.9, launch: 12.5, spin: 3.4},
  {id: '5W', name: '5 Wood', speed: 56.2, launch: 14, spin: 4.2},
  {id: '4I', name: '4 Iron', speed: 53.0, launch: 15, spin: 4.8},
  {id: '5I', name: '5 Iron', speed: 51.1, launch: 16.5, spin: 5.4},
  {id: '6I', name: '6 Iron', speed: 49.7, launch: 18, spin: 6.1},
  {id: '7I', name: '7 Iron', speed: 48.5, launch: 20, spin: 6.9},
  {id: '8I', name: '8 Iron', speed: 46.4, launch: 22.5, spin: 7.8},
  {id: '9I', name: '9 Iron', speed: 43.6, launch: 25, spin: 8.6},
  {id: 'PW', name: 'Pitching Wedge', speed: 40.2, launch: 28, spin: 9.3},
  {id: 'SW', name: 'Sand Wedge', speed: 34.2, launch: 33, spin: 10},
  {id: 'LW', name: 'Lob Wedge', speed: 28.6, launch: 40, spin: 10.5},
  {id: 'PT', name: 'Putter', speed: PUTT_MAX, launch: 0, spin: 0, putter: true},
];

// how each surface treats the ball: bounce, keep (share of speed kept along the ground on impact), roll (slowing, m/s²)
const GROUND = [];
GROUND[OB] = {e: .25, keep: .5, roll: 4};
GROUND[DEEP] = {e: .12, keep: .32, roll: 7.5};
GROUND[ROUGH] = {e: .18, keep: .45, roll: 5};
GROUND[FAIRWAY] = {e: .3, keep: .6, roll: 2.5};
GROUND[FRINGE] = {e: .28, keep: .58, roll: 1.4};
GROUND[GREEN] = {e: .25, keep: .62, roll: .62};
GROUND[SAND] = {e: .04, keep: .14, roll: 13};
GROUND[WATER] = {e: 0, keep: 0, roll: 99};
GROUND[TEE] = {e: .3, keep: .6, roll: 2.5};
GROUND[PATH] = {e: .55, keep: .9, roll: .8};
// how much a lie takes off a full swing
export const LIE_POWER = [1, .68, .88, 1, .97, 1, .78, 1, 1, .96];

/* how hard the course plays: 0 Casual, 1 Tough, 2 Brutal. Quicker greens that break more, and thicker rough and deeper sand that cost more distance. */
const RULES = [
  {roll: .62, brk: .40, deep: .68, rough: .88, sand: .78, out: .94, curve: 1.5,  zone: 1.25, loss: .62, beat: 1.07},
  {roll: .54, brk: .44, deep: .60, rough: .83, sand: .71, out: .89, curve: 1.95, zone: .95,  loss: 1,   beat: 1},
  {roll: .46, brk: .50, deep: .50, rough: .76, sand: .62, out: .82, curve: 2.35, zone: .72,  loss: 1.28, beat: .92}];
let rule = RULES[0], ruleKey = '0';
// wet, 0 to 1: rain-soaked ground, where the ball stops sooner and bounces less
const DRY = GROUND.map(g => ({...g}));
export function setRules(level = 0, wet = 0){ rule = RULES[level] || RULES[0]; ruleKey = rule.roll + ',' + wet; DRY.forEach((d, i) => { const g = GROUND[i], k = i === FAIRWAY || i === TEE || i === FRINGE ? .42 : i === SAND || i === WATER ? 0 : .18; g.roll = d.roll * (1 + k * wet); g.e = d.e * (1 - .22 * wet); g.keep = d.keep * (1 - .10 * wet); }); GROUND[GREEN].roll = rule.roll * (1 + .20 * wet); BREAK = rule.brk; LIE_POWER[DEEP] = rule.deep; LIE_POWER[ROUGH] = rule.rough; LIE_POWER[SAND] = rule.sand; }
// how much of the meter's green is left: less on a harder course, and less again from a bad lie
export const grace = sit => rule.zone * (sit ? sit.zone : 1);
export const tempo = () => rule.beat;

/* ---------------- how the ball is sitting ----------------
   The same spot always gives the same lie. Each: how often (up to this much of 0..1), name, how it sits, power lost at best and at worst, how much of the meter's green is left,
   how much spin survives, extra launch in degrees, and how far the grass can twist the club (radians). A harder course costs more, a wedge costs less than a wood, and Recovery gets some of it back. */
const LIES = {
  [FAIRWAY]: [[.93, 'Fairway', '', 0, 0, 1, 1, 0, 0], [1, 'Fairway', 'In a divot', .05, .14, .80, .8, -2, .006]],
  [ROUGH]: [[.22, 'Rough', 'Sitting up', -.04, .05, .94, .45, 1.5, .004], [.80, 'Rough', '', .09, .22, .80, .55, 0, .011], [1, 'Rough', 'Sitting down', .18, .35, .66, .40, -.5, .020]],
  [DEEP]: [[.15, 'Deep rough', 'Sitting up', .14, .26, .74, .45, 3, .014], [.80, 'Deep rough', '', .27, .46, .58, .35, 4, .028], [1, 'Deep rough', 'Buried', .42, .62, .46, .25, 5, .044]],
  [SAND]: [[.68, 'Bunker', 'Clean lie', .10, .22, .74, .95, 4, .006], [.90, 'Bunker', 'Sitting down', .20, .36, .62, .65, 5, .014], [1, 'Bunker', 'Plugged', .38, .58, .48, .2, 7, .030]],
  [PATH]: [[1, 'Cart path', '', 0, .05, .92, 1.1, 0, .004]], [FRINGE]: [[1, 'Fringe', '', 0, .03, .97, .95, 0, 0]],
};
const luck = (x, z) => { let h = Math.imul(Math.round(x * 40) | 0, 374761393) ^ Math.imul(Math.round(z * 40) | 0, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }, tilt = [0, 0];
export function readLie(H, x, z, surf, aim = 0, club = 6, stats = null){
  const L = LIES[surf], c = CLUBS[club] || CLUBS[6]; if (!L || c.putter) return {name: surf === TEE ? 'Tee box' : 'Green', how: '', lo: 1, hi: 1, zone: 1, spin: 1, loft: 0, side: 0, turn: 0, twist: 0, up: 0, across: 0};
  const q = luck(x, z), [, name, how, a, b, zone, spin, loft, twist] = L.find(l => q <= l[0]), wedge = c.id === 'SW' || c.id === 'LW', k = rule.loss * mods(stats).recovery * (surf === FAIRWAY || surf === PATH || surf === FRINGE ? 1 : club <= 3 ? 1.3 : club >= 9 ? surf === SAND && wedge ? .55 : .84 : 1), cost = v => v > 0 ? 1 - Math.min(.7, v * k) : 1 - v;
  // the ground under his feet: + is up toward the target, and + is up from his toes to the ball
  slopeAt(H, x, z, tilt); const s = Math.sin(aim), co = Math.cos(aim), up = Math.max(-.35, Math.min(.35, tilt[0] * s + tilt[1] * co)), across = Math.max(-.30, Math.min(.30, tilt[1] * s - tilt[0] * co));
  return {name, how, lo: cost(b), hi: cost(a), zone: zone * (1 - Math.min(.32, Math.abs(up) * .8 + Math.abs(across) * 1.4)), spin, loft: loft + Math.atan(up) * 57.3 * .5, side: -Math.max(-2.6, Math.min(2.6, across * 20)), turn: -across * .24, twist, up, across};
}
// the lie in a few words, for the club card
export const lieWords = s => { const w = [s.how, s.up > .055 ? 'uphill, flies high' : s.up < -.055 ? 'downhill, flies low' : '', s.across > .05 ? 'slope sends it left' : s.across < -.05 ? 'slope sends it right' : ''].filter(Boolean).join(', '); return w && w[0].toUpperCase() + w.slice(1); };

/* Player attributes: 1 to 10 each, 25 points to share. 5 is average.
   power: ball speed · accuracy: a wider sweet spot and less curve on a mistimed swing · control: a slower swing meter
   putting: a slower, more forgiving putting meter · recovery: less distance lost from rough, sand and deep grass */
export const STATS = [
  {key: 'power', name: 'Power', short: 'PWR', help: 'How far the ball goes'},
  {key: 'accuracy', name: 'Accuracy', short: 'ACC', help: 'Bigger sweet spot, mistimed shots curve less'},
  {key: 'control', name: 'Control', short: 'CTL', help: 'Slower swing meter, easier to time'},
  {key: 'putting', name: 'Putting', short: 'PUT', help: 'Slower putting meter, longer putt line'},
  {key: 'recovery', name: 'Recovery', short: 'REC', help: 'Lose less distance from rough and bunkers'},
];
export const STAT_BUDGET = 25, STAT_MIN = 1, STAT_MAX = 10;
export const DEFAULT_STATS = {power: 5, accuracy: 5, control: 5, putting: 5, recovery: 5};
export function cleanStats(s, budget = true){
  if (!s || typeof s !== 'object') return {...DEFAULT_STATS};
  const o = {};
  let sum = 0;
  for (const {key} of STATS){ const v = Math.round(Number(s[key])); o[key] = Number.isFinite(v) ? Math.max(STAT_MIN, Math.min(STAT_MAX, v)) : 5; sum += o[key]; }
  return budget && sum > STAT_BUDGET ? {...DEFAULT_STATS} : o;
}
export function mods(st){
  const s = cleanStats(st, false);
  return {
    speed: 1 + (s.power - 5) * .018,
    curve: 1 + (5 - s.accuracy) * .13,
    window: .020 + s.accuracy * .005,      // half the sweet spot, in meter units
    puttLine: 3 + s.putting * 1.5,           // metres of putt line shown
    meter: 1 + (5 - s.control) * .065,
    puttMeter: 1 + (5 - s.putting) * .07,
    puttCurve: 1 + (5 - s.putting) * .14,
    recovery: Math.max(.2, 1 - (s.recovery - 5) * .13),
  };
}

export function windVec(w){ return {x: Math.sin(w.dir) * w.speed, z: Math.cos(w.dir) * w.speed}; }

/* start a shot: aim = angle (radians, 0 = +z; direction is (sin, cos), so positive turns toward +x, which is the player's LEFT),
   power 0..1.1, acc -1..1 (0 = perfect, negative pulls and hooks left, positive pushes and slices right),
   spin -1..1 (the player's choice: 1 is full backspin, which flies higher, lands soft and can zip back; -1 is full topspin, which flies lower and runs out) */
export function launch(club, power, aim, acc, lie = FAIRWAY, stats = null, spin = 0, sit = null){
  const c = CLUBS[club] || club, m = mods(stats), miss = acc * (.75 + .5 * Math.abs(acc)) * rule.curve * m.curve;      // a small mistake stays small, a big one goes into the trees
  if (c.putter){
    const v = PUTT_MAX * power, a = aim - acc * .05 * m.puttCurve;
    return {vx: Math.sin(a) * v, vy: 0, vz: Math.cos(a) * v, back: 0, side: 0, putt: true};
  }
  let lp = LIE_POWER[lie] ?? 1;
  if (lie === SAND && (c.id === 'SW' || c.id === 'LW')) lp = rule.out;
  if (lie === TEE) lp = 1;
  lp = 1 - (1 - lp) * m.recovery; if (sit) lp = sit.now ?? (sit.lo + sit.hi) / 2;      // sit: what readLie() said. now: what came out of it this time
  const back = Math.max(0, spin), top = Math.max(0, -spin), thick = lie === ROUGH || lie === DEEP;      // grass between club and ball takes most of the spin off
  const v = c.speed * power * lp * m.speed * (1 - .015 * back) * (1 - .13 * Math.abs(acc) ** 1.2) * (sit ? 1 - .12 * sit.up : 1);
  const la = (c.launch + (sit ? sit.loft : lie === SAND ? 4 : lie === DEEP ? 5 : 0) + 1.3 * back - Math.min(2.6, c.launch * .11) * top) * Math.PI / 180;
  const a = aim - miss * .075 - (sit ? sit.turn : 0), grip = sit ? sit.spin : thick ? .55 : 1;
  const h = Math.cos(la) * v;
  return {vx: Math.sin(a) * h, vy: Math.sin(la) * v, vz: Math.cos(a) * h, back: c.spin * grip * (1 + .24 * back - .40 * top), zip: spin * Math.min(1, sit ? sit.spin * sit.spin : thick ? .35 : lie === SAND ? .6 : 1), side: miss * 3.6 * (power > .3 ? 1 : power / .3) + (sit ? sit.side : 0)};
}

/* the ball: {x, y, z, vx, vy, vz, back, side, mode: 'air'|'roll'|'rest', hits: Set} */
export function newBall(x, z, H){ return {x, y: heightAt(H, x, z), z, vx: 0, vy: 0, vz: 0, back: 0, side: 0, mode: 'rest', hit: -1}; }
export function strike(b, l){ b.vx = l.vx; b.vy = l.vy; b.vz = l.vz; b.back = l.back; b.side = l.side; b.zip = l.zip || 0; b.snap = 0; b.tx = b.tz = 0; b.mode = l.putt ? 'roll' : 'air'; b.hit = -1; b.t = 0; b.bounces = 0; b.lip = false; }

const sl = [0, 0];
/* one step. Returns an event or null: 'land' (first touch), 'bounce', 'tree', 'water', 'ob', 'holed', 'rest' */
export function step(H, b, wind){
  if (b.mode === 'rest') return null;
  b.t += DT;
  if (b.mode === 'air'){
    const rx = b.vx - wind.x, ry = b.vy, rz = b.vz - wind.z;
    const sp = Math.hypot(rx, ry, rz) || 1e-6, hs = Math.hypot(rx, rz) || 1e-6;
    // lift points up and back from the direction of travel; sidespin pushes sideways
    const fx = rx / sp, fy = ry / sp, fz = rz / sp;
    const rgx = -rz / hs, rgz = rx / hs;                       // right of travel, flat (three.js is right-handed: right = forward × up)
    const lx = -rgz * fy, ly = rgz * fx - rgx * fz, lz = rgx * fy;   // right × forward points up and back
    // spin ratio sets lift (and a little extra drag); sidespin curves the ball the same way
    const w = b.back * 1000 * .10472 * .02135, sr = Math.min(.45, w / sp);
    const cl = Math.min(.32, 1.99 * sr - 3.25 * sr * sr), cd = AERO.CD + .18 * sr;
    const k = AERO.K * sp;
    let ax = -k * cd * rx + k * sp * cl * lx + AERO.KS * b.side * sp * rgx;
    let ay = -G - k * cd * ry + k * sp * cl * ly;
    let az = -k * cd * rz + k * sp * cl * lz + AERO.KS * b.side * sp * rgz;
    b.vx += ax * DT; b.vy += ay * DT; b.vz += az * DT;
    b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
    const dec = Math.exp(-DT / 9); b.back *= dec; b.side *= dec;
    // trees: the canopy swallows the ball's speed, the trunk bounces it
    let ev = null;
    treesNear(H, b.x, b.z, (t, i) => {
      if (ev || i === b.hit) return;
      const dx = b.x - t.x, dz = b.z - t.z, d = Math.hypot(dx, dz), y = b.y - t.y;
      if (t.trunk && d < t.trunk + .03 && y < t.h * .55){
        const nx = dx / (d || 1), nz = dz / (d || 1), vn = b.vx * nx + b.vz * nz;
        if (vn < 0){ b.vx -= 1.6 * vn * nx; b.vz -= 1.6 * vn * nz; b.vx *= .5; b.vz *= .5; b.hit = i; ev = 'tree'; }
        return;
      }
      const cy = t.kind === 'palm' ? t.h * .9 : t.kind === 'pine' ? t.h * .55 : t.h * .62, ry2 = t.kind === 'pine' ? t.h * .45 : t.kind === 'palm' ? 1.2 : t.h * .4;
      const cr = t.kind === 'pine' ? t.r * Math.max(.15, 1 - (y - t.h * .15) / (t.h * .9)) : t.r;
      if (Math.hypot(d / cr, (y - cy) / ry2) < 1){
        const k = .28, j = ((i * 7919) % 100) / 100 - .5;
        const vx = b.vx * k, vz = b.vz * k;
        b.vx = vx * Math.cos(j) - vz * Math.sin(j); b.vz = vx * Math.sin(j) + vz * Math.cos(j);
        b.vy = Math.min(b.vy * .3, 1); b.back *= .2; b.side = 0; b.hit = i; ev = 'tree';
      }
    });
    if (ev) return ev;
    const gy = Math.max(heightAt(H, b.x, b.z), H.waterY ?? -50);      // the top of the water, over a lake
    if (b.y > gy) return null;
    // touching down
    const s = surfaceAt(H, b.x, b.z);
    if (s === WATER){ b.y = gy; b.mode = 'rest'; return 'water'; }
    if (s === OB){ b.y = gy; b.mode = 'rest'; return 'ob'; }
    const dcup = Math.hypot(b.x - H.pin.x, b.z - H.pin.z);
    if (dcup < CUP * 1.1 && Math.hypot(b.vx, b.vy, b.vz) < 11){ b.y = gy; b.mode = 'rest'; b.x = H.pin.x; b.z = H.pin.z; return 'holed'; }
    slopeAt(H, b.x, b.z, sl);
    let nx = -sl[0], ny = 1, nz = -sl[1]; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    const g = GROUND[s];
    const vn = b.vx * nx + b.vy * ny + b.vz * nz;
    let tx = b.vx - vn * nx, ty = b.vy - vn * ny, tz = b.vz - vn * nz;
    const first = b.bounces === 0;
    // backspin bites on the first bounce, harder on the green
    const bite = first ? Math.min(.55, b.back * (s === GREEN ? .06 : s === FAIRWAY || s === FRINGE ? .035 : .015)) : 0;
    // chosen spin: backspin checks up, topspin kicks on
    const up = Math.max(0, b.zip), dn = Math.max(0, -b.zip), grip = s === GREEN ? 1 : s === FRINGE ? .85 : s === FAIRWAY || s === TEE ? .65 : s === PATH ? .3 : .15;
    if (first && b.zip){ const h = Math.hypot(b.vx, b.vz) || 1; b.tx = b.vx / h; b.tz = b.vz / h; b.snap = Math.min(1, b.back / 6.4) * Math.min(1, Math.hypot(h, b.vy) / 17); }
    const keep = Math.max(.05, g.keep - bite * (1 - dn)) * (1 - .55 * up * grip) + (s === GREEN ? .13 : .25) * dn * grip * (first ? 1 : .5), e = g.e * (1 - .35 * dn * grip);
    tx *= keep; ty *= keep; tz *= keep;
    b.vx = tx - vn * e * nx; b.vy = ty - vn * e * ny; b.vz = tz - vn * e * nz;
    b.y = gy + .001; b.back *= .35; b.side *= .3; b.bounces++;
    if (-vn * e < 1.3){
      b.mode = 'roll'; b.vy = 0; b.y = gy;
      if (b.zip){ const k = up ? -2.1 * up * grip * b.snap : .9 * dn * grip; b.vx += b.tx * k; b.vz += b.tz * k; b.zip = 0; }      // and as it settles, the spin takes hold of the grass: back it comes, or on it runs
    }
    return first ? 'land' : 'bounce';
  }
  // rolling along the ground
  const s = surfaceAt(H, b.x, b.z);
  const g = GROUND[s];
  slopeAt(H, b.x, b.z, sl);
  const br = s === GREEN || s === FRINGE ? BREAK : 1;
  b.vx -= G * .714 * br * sl[0] * DT; b.vz -= G * .714 * br * sl[1] * DT;
  let sp = Math.hypot(b.vx, b.vz);
  const dcup = Math.hypot(H.pin.x - b.x, H.pin.z - b.z);
  if (dcup < CUP * 2.5 && dcup > 1e-4 && sp < 1.6){ b.vx += (H.pin.x - b.x) / dcup * 1.2 * DT; b.vz += (H.pin.z - b.z) / dcup * 1.2 * DT; sp = Math.hypot(b.vx, b.vz); }
  const ns = Math.max(0, sp - (g.roll + .04 * sp) * DT);
  if (sp > 0){ b.vx *= ns / sp; b.vz *= ns / sp; }
  b.x += b.vx * DT; b.z += b.vz * DT; b.y = heightAt(H, b.x, b.z);
  // trunks stop rolling balls too
  let ev = null;
  treesNear(H, b.x, b.z, (t, i) => {
    if (ev || !t.trunk) return;
    const dx = b.x - t.x, dz = b.z - t.z, d = Math.hypot(dx, dz);
    if (d < t.trunk + .03){ const nx = dx / d, nz = dz / d, vn = b.vx * nx + b.vz * nz; if (vn < 0){ b.vx -= 1.5 * vn * nx; b.vz -= 1.5 * vn * nz; ev = 'tree'; } }
  });
  const s2 = surfaceAt(H, b.x, b.z);
  if (s2 === WATER){ b.mode = 'rest'; return 'water'; }
  if (s2 === OB){ b.mode = 'rest'; return 'ob'; }
  const d2 = Math.hypot(H.pin.x - b.x, H.pin.z - b.z);
  if (d2 < CUP){
    // the more of the hole it crosses, the faster it can be going and still drop. Too quick and it lips out.
    const v = Math.hypot(b.vx, b.vz) || 1e-6, off = Math.min(CUP, Math.abs((H.pin.x - b.x) * b.vz - (H.pin.z - b.z) * b.vx) / v);
    if (v < Math.max(1, (2 * Math.sqrt(CUP * CUP - off * off) - .02) * 15.2)){ b.mode = 'rest'; b.x = H.pin.x; b.z = H.pin.z; b.y = heightAt(H, b.x, b.z); return 'holed'; }
    if (!b.lip){
      b.lip = true;
      const side = Math.sign((H.pin.x - b.x) * b.vz - (H.pin.z - b.z) * b.vx) || 1, a = side * .5 * off / CUP, c = Math.cos(a) * .7, q = Math.sin(a) * .7, vx = b.vx;
      b.vx = vx * c + b.vz * q; b.vz = b.vz * c - vx * q;
      return 'lip';
    }
  } else if (d2 > CUP * 1.6) b.lip = false;
  if (ns < .04){
    const pull = G * .714 * br * Math.hypot(sl[0], sl[1]);
    if (pull < g.roll * .85 + .05 || b.t > 40){ b.mode = 'rest'; b.vx = b.vz = 0; return 'rest'; }
  }
  if (b.t > 60){ b.mode = 'rest'; b.vx = b.vz = 0; return 'rest'; }
  return ev;
}

/* play a whole shot without drawing it. Returns where it stopped and how: {x, y, z, end, carry, path?} */
export function simulate(H, x, z, l, wind, keepPath = false){
  const b = newBall(x, z, H);
  strike(b, l);
  let carry = null, end = 'rest';
  const path = keepPath ? [] : null;
  for (let i = 0; i < 9000; i++){
    const ev = step(H, b, wind);
    if (keepPath && i % 4 === 0) path.push(b.x, b.y, b.z);
    if (ev === 'land' && carry === null) carry = Math.hypot(b.x - x, b.z - z);
    if (ev === 'water' || ev === 'ob' || ev === 'holed'){ end = ev; if (carry === null) carry = Math.hypot(b.x - x, b.z - z); break; }
    if (b.mode === 'rest'){ end = 'rest'; break; }
  }
  if (carry === null) carry = Math.hypot(b.x - x, b.z - z);
  return {x: b.x, y: b.y, z: b.z, end, carry, path, lie: surfaceAt(H, b.x, b.z), t: b.t};
}

// one whole shot as the course would play it, lie and all. s: {club, power, ang, acc, spin}
export const shoot = (H, x, z, s, lie, wind, stats = null, path = false) => simulate(H, x, z, launch(CLUBS[s.club], s.power, s.ang, s.acc || 0, lie, stats, s.spin || 0, readLie(H, x, z, lie, s.ang, s.club, stats)), wind, path);

/* ---------------- help for the player's meter ---------------- */
// putting: a full bar is only as long as the putt needs, so short putts aren't a hair-trigger
const PUTT_RANGES = [3, 6, 11, 19, 31];
const flatRoll = v => { const k = .04, r = GROUND[GREEN].roll; return v / k - r / (k * k) * Math.log(1 + k * v / r); };   // how far a putt rolls on the flat
export function puttPower(dist){ let lo = 0, hi = 1.1; for (let i = 0; i < 22; i++){ const m = (lo + hi) / 2; if (flatRoll(m * PUTT_MAX) < dist) lo = m; else hi = m; } return hi; }
export const rollOf = power => flatRoll(power * PUTT_MAX);      // and the other way round: metres a putt of this power rolls
export function puttRange(dist){ return PUTT_RANGES.find(r => r >= dist * 1.3) || PUTT_RANGES[PUTT_RANGES.length - 1]; }
// the power that reaches the hole on this line with a little pace left, slopes included (a light copy of the roll in step())
export function puttNeed(H, x, z, ang){
  const D = Math.hypot(H.pin.x - x, H.pin.z - z), q = [0, 0], dt = 1 / 60;
  let lo = 0, hi = 1.1;
  for (let i = 0; i < 12; i++){
    const m = (lo + hi) / 2;
    let px = x, pz = z, vx = Math.sin(ang) * m * PUTT_MAX, vz = Math.cos(ang) * m * PUTT_MAX, there = false;
    for (let n = 0; n < 1500; n++){
      const s = surfaceAt(H, px, pz), br = s === GREEN || s === FRINGE ? BREAK : 1;
      slopeAt(H, px, pz, q);
      vx -= G * .714 * br * q[0] * dt; vz -= G * .714 * br * q[1] * dt;
      const sp = Math.hypot(vx, vz), ns = Math.max(0, sp - (GROUND[s].roll + .04 * sp) * dt);
      if (Math.hypot(px - x, pz - z) >= D){ there = ns > .75; break; }
      if (ns < .03) break;
      vx *= ns / sp; vz *= ns / sp; px += vx * dt; pz += vz * dt;
    }
    if (there) hi = m; else lo = m;
  }
  return hi;
}
const CALM = {x: 0, z: 0};

// calm-day carry and total for each club on flat ground, in yards (shown on the club card); per player's power too
const FLAT = {x0: -50, z0: -50, W: 100, H: 600, hgt: new Float32Array(101 * 601), typ: new Uint8Array(100 * 600).fill(FAIRWAY), pin: {x: 1e6, z: 1e6}, treeGrid: new Map(), trees: []};
const carryCache = new Map();
export function carries(stats){
  const key = stats ? cleanStats(stats, false).power : 5;
  if (carryCache.has(key)) return carryCache.get(key);
  const out = CLUBS.map(c => {
    if (c.putter) return {carry: 0, total: Math.round(PUTT_MAX * PUTT_MAX / (2 * GROUND[GREEN].roll) / YD)};
    const r = simulate(FLAT, 0, 0, launch(c, 1, 0, 0, TEE, {...DEFAULT_STATS, power: key}), {x: 0, z: 0});
    return {carry: Math.round(r.carry / YD), total: Math.round(Math.hypot(r.x, r.z) / YD)};
  });
  carryCache.set(key, out);
  return out;
}
// how far this club goes from this lie at a few powers (flat ground, calm), so the meter can be marked in yards
const POWERS = [.1, .2, .3, .4, .5, .6, .7, .8, .9, 1, 1.1], tableCache = new Map();
export function powerTable(club, lie, stats, spin = 0){
  const s = cleanStats(stats, false), key = [club, lie, s.power, s.recovery, spin, ruleKey].join();
  if (!tableCache.has(key)) tableCache.set(key, POWERS.map(p => { const r = simulate(FLAT, 0, 0, launch(CLUBS[club], p, 0, 0, lie, {...s, accuracy: 5}, spin), CALM); return {p, d: Math.hypot(r.x, r.z)}; }));
  return tableCache.get(key);
}
export function powerFor(table, dist){
  if (dist <= table[0].d) return table[0].p * dist / Math.max(.1, table[0].d);
  for (let i = 1; i < table.length; i++) if (table[i].d >= dist) return table[i - 1].p + (table[i].p - table[i - 1].p) * (dist - table[i - 1].d) / Math.max(.01, table[i].d - table[i - 1].d);
  return null;   // out of reach
}
export function distAt(table, p){
  if (p <= table[0].p) return table[0].d * p / table[0].p;
  for (let i = 1; i < table.length; i++) if (table[i].p >= p) return table[i - 1].d + (table[i].d - table[i - 1].d) * (p - table[i - 1].p) / (table[i].p - table[i - 1].p);
  return table[table.length - 1].d;
}
carries(null).forEach((v, i) => { CLUBS[i].carry = v.carry; CLUBS[i].total = v.total; });
