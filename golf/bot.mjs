/* BDB's caddie brain. He tries a few hundred shots in his head with the real ball physics (wind included),
   keeps the ones that leave the easiest next shot, then checks which still work when his swing comes off a bit wrong.
   plan() is a generator so the page can spread the work across frames. */
import {grace, CLUBS, launch, simulate, PUTT_MAX} from './ball.mjs';
import {GREEN, FRINGE, FAIRWAY, ROUGH, DEEP, SAND, PATH, TEE, surfaceAt} from './terrain.mjs';

export const LEVELS = {
  rec: {name: 'Rec League', acc: .52, power: .105, putt: 1.05, puttPower: .25},
  pro: {name: 'Varsity', acc: .37, power: .072, putt: .74, puttPower: .17},
  goat: {name: 'Tour Pro', acc: .17, power: .040, putt: .44, puttPower: .105},
};

// a rough guess at how many more strokes a spot needs
export function strokesFrom(H, x, z, lie){
  const d = Math.hypot(x - H.pin.x, z - H.pin.z);
  if (lie === GREEN) return 1 + Math.min(1.25, d / 11);
  const n = H.nearest(x, z), route = Math.max(d, H.len - n.s);
  let e = (route < 25 ? 1.9 + route / 60 : 2.3 + route / 190);
  if (lie === ROUGH) e += .22; else if (lie === DEEP) e += .6; else if (lie === SAND) e += route < 40 ? .35 : .55; else if (lie === FRINGE) e -= .15;
  return e;
}
function score(H, r, from){
  if (r.end === 'holed') return 0;
  if (r.end === 'water' || r.end === 'ob') return 1.1 + strokesFrom(H, from.x, from.z, from.lie) + (r.end === 'ob' ? .3 : 0);
  return strokesFrom(H, r.x, r.z, r.lie);
}
export const aimTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
const gauss = rnd => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

export function* plan(H, x, z, lie, wind, level = 'pro', per = 12){
  const from = {x, z, lie};
  const L = LEVELS[level] || LEVELS.pro;
  const d = Math.hypot(H.pin.x - x, H.pin.z - z);
  const base = aimTo(x, z, H.pin.x, H.pin.z);
  const tries = [];
  let n = 0;
  if (lie === GREEN || (lie === FRINGE && d < 14)){
    for (let a = -9; a <= 9; a += 1) for (let p = .03; p <= 1; p += .03){
      const sh = {club: 12, ang: base + a * Math.PI / 180, power: p, acc: 0};
      const r = simulate(H, x, z, launch(CLUBS[12], p, sh.ang, 0, lie), wind);
      tries.push({...sh, v: score(H, r, from) + (r.end === 'rest' ? Math.hypot(r.x - H.pin.x, r.z - H.pin.z) * .01 : 0)});
      if (++n % per === 0) yield n;
    }
  } else {
    // clubs that could reach somewhere useful
    const yds = d / .9144;
    let clubs = CLUBS.map((c, i) => i).filter(i => !CLUBS[i].putter && CLUBS[i].total > yds * .55 && CLUBS[i].carry < yds * 1.25 + 15);
    if (lie !== TEE) clubs = clubs.filter(i => i !== 0);                 // no driver off the deck
    if (lie === SAND || lie === DEEP) clubs = clubs.filter(i => i >= 6);
    if (!clubs.length) clubs = [lie === TEE ? 0 : lie === SAND || lie === DEEP ? 9 : 1];
    clubs = clubs.slice(0, 4);
    if (!clubs.includes(10) && yds < 90) clubs.push(11);
    const powers = yds < 90 ? [.15, .22, .3, .38, .46, .55, .65, .75, .87, 1] : [.45, .6, .72, .84, .94, 1];
    for (const ci of clubs) for (let a = -30; a <= 30; a += 3) for (const p of powers){
      const ang = base + a * Math.PI / 180;
      const r = simulate(H, x, z, launch(CLUBS[ci], p, ang, 0, lie), wind);
      tries.push({club: ci, ang, power: p, acc: 0, v: score(H, r, from)});
      if (++n % per === 0) yield n;
    }
  }
  tries.sort((a, b) => a.v - b.v);
  // fine tune the best few
  let best = tries[0];
  for (const t of tries.slice(0, 4)){
    const putt = CLUBS[t.club].putter;
    for (const da of putt ? [-.5, 0, .5] : [-1.5, 0, 1.5]) for (const dp of putt ? [-.015, 0, .015] : [-.04, 0, .04]){
      const sh = {club: t.club, ang: t.ang + da * Math.PI / 180, power: Math.min(1, Math.max(.02, t.power + dp)), acc: 0};
      const r = simulate(H, x, z, launch(CLUBS[sh.club], sh.power, sh.ang, 0, lie), wind);
      const v = score(H, r, from);
      if (v < best.v) best = {...sh, v};
      if (++n % per === 0) yield n;
    }
  }
  // a wedge or a short iron might sit better with some spin on it
  if (best.club >= 5 && !CLUBS[best.club].putter) for (const spin of [1, .5, -.5]) for (const dp of [-.06, 0, .05]){
    const sh = {...best, spin, power: Math.min(1, Math.max(.02, best.power + dp))}, v = score(H, simulate(H, x, z, launch(CLUBS[sh.club], sh.power, sh.ang, 0, lie, null, spin), wind), from);
    if (v < best.v - .015) best = {...sh, v};
    if (++n % per === 0) yield n;
  }
  // prefer shots that survive a shaky swing
  const pool = [best, ...tries.slice(0, 6)];
  let seedN = Math.floor(x * 131 + z * 17) >>> 0;
  const rnd = () => ((seedN = (seedN * 16807 + 7) % 2147483647) / 2147483647);
  let pick = best, pv = Infinity;
  for (const c of pool){
    let sum = 0;
    for (let k = 0; k < 5; k++){
      const s = shake(c, level, rnd, lie);
      const r = simulate(H, x, z, launch(CLUBS[s.club], s.power, s.ang, s.acc, lie, null, s.spin), wind);
      sum += score(H, r, from);
      if (++n % per === 0) yield n;
    }
    if (sum / 5 < pv){ pv = sum / 5; pick = c; }
  }
  return pick;
}

export function shake(sh, level, rnd = Math.random, lie = FAIRWAY){
  const L = LEVELS[level] || LEVELS.pro, putt = CLUBS[sh.club].putter, g = putt ? .65 + .35 / grace(lie) : .35 + .65 / grace(lie);      // the same courses and lies that squeeze your meter squeeze his swing
  const acc = Math.max(-1, Math.min(1, sh.acc + gauss(rnd) * (putt ? L.putt : L.acc) * g));
  return {club: sh.club, ang: sh.ang, spin: sh.spin || 0, power: Math.max(.02, Math.min(1.05, sh.power * (1 + gauss(rnd) * (putt ? L.puttPower : L.power) * g))), acc};
}

export function planNow(H, x, z, lie, wind, level){
  const g = plan(H, x, z, lie, wind, level, 1e9);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}
