import test from 'node:test';
import assert from 'node:assert/strict';
import {HOLES, PAR, GOOD, COURSES, deal, holeOf, holeYards} from './course.mjs';
import {buildHole, heightAt, surfaceAt, TEE, GREEN, WATER, PATH} from './terrain.mjs';
import {CLUBS, launch, simulate, setRules, carries, cleanStats, DEFAULT_STATS, STAT_BUDGET} from './ball.mjs';
import {planNow} from './bot.mjs';

test('the course is 18 holes, par 72, with a tee box and a green on every hole', () => {
  assert.equal(HOLES.length, 18);
  assert.equal(PAR, 72);
  for (const [i, def] of HOLES.entries()){
    const H = buildHole(def, i);
    assert.equal(surfaceAt(H, H.tee.x, H.tee.z), TEE, `hole ${i + 1} tee`);
    assert.equal(surfaceAt(H, H.pin.x, H.pin.z), GREEN, `hole ${i + 1} pin`);
  }
});

test('clubs go shorter down the bag and power changes distance', () => {
  for (let i = 1; i < CLUBS.length - 1; i++) assert.ok(CLUBS[i].carry < CLUBS[i - 1].carry, CLUBS[i].id);
  assert.ok(CLUBS[0].carry > 220 && CLUBS[0].carry < 250);
  const weak = carries({...DEFAULT_STATS, power: 1})[0].carry, strong = carries({...DEFAULT_STATS, power: 10})[0].carry;
  assert.ok(weak < CLUBS[0].carry && strong > CLUBS[0].carry);
});

test('stats stay inside the 25 point budget', () => {
  assert.deepEqual(cleanStats({power: 10, accuracy: 10, control: 10, putting: 10, recovery: 10}), DEFAULT_STATS);
  const s = cleanStats({power: 9, accuracy: 3, control: 4, putting: 4, recovery: 5});
  assert.equal(Object.values(s).reduce((a, b) => a + b, 0), STAT_BUDGET);
  assert.equal(cleanStats({power: 0, accuracy: 1}).power, 1);
  assert.equal(cleanStats({power: 0, accuracy: 1}).accuracy, 1);
});

test('the same swing always lands in the same place (online replays depend on it)', () => {
  const H = buildHole(HOLES[0], 0), wind = {x: 1.5, z: -2};
  const a = simulate(H, H.tee.x, H.tee.z, launch(0, .95, .02, .3, TEE, {power: 8, accuracy: 4, control: 4, putting: 5, recovery: 4}), wind);
  const b = simulate(H, H.tee.x, H.tee.z, launch(0, .95, .02, .3, TEE, {power: 8, accuracy: 4, control: 4, putting: 5, recovery: 4}), wind);
  assert.deepEqual([a.x, a.z, a.end], [b.x, b.z, b.end]);
});

test('every hole can be finished by a steady player, on the hardest course too', () => {
  for (const lv of [0, 2]) for (const [i, par] of HOLES.map(h => h.par).entries()){
    setRules(lv); const def = holeOf(i, lv), H = buildHole(def, i, 77 + i), wind = {x: 0, z: 0};
    let x = H.tee.x, z = H.tee.z, lie = TEE, n = 0, done = false;
    while (n < 8 && !done){
      const s = planNow(H, x, z, lie, wind, null);
      const r = simulate(H, x, z, launch(CLUBS[s.club], s.power, s.ang, 0, lie, null, s.spin || 0), wind);
      n += r.end === 'water' || r.end === 'ob' ? 2 : 1;
      if (r.end === 'holed') done = true;
      else if (r.end === 'rest'){ x = r.x; z = r.z; lie = r.lie; }
    }
    assert.ok(done, `hole ${i + 1} not finished in 8`);
    assert.ok(n <= par + 1 + (lv > 1), `hole ${i + 1}: ${n} strokes on a par ${par}, level ${lv}`);
  }
  setRules(0);
});

test('ground that looks wet plays as water, and nothing dry does', () => {
  for (const [i, def] of HOLES.entries()){
    const H = buildHole(def, i);
    if (H.waterY < -40) continue;
    for (let z = H.z0 + 4; z < H.z0 + H.H - 4; z += 1.5) for (let x = H.x0 + 4; x < H.x0 + H.W - 4; x += 1.5){
      const y = heightAt(H, x, z), wet = surfaceAt(H, x, z) === WATER;
      if (y < H.waterY - .03 && !wet && surfaceAt(H, x, z) !== 0) assert.fail(`hole ${i + 1}: under water but dry at ${x}, ${z}`);
      if (y > H.waterY + .03 && wet) assert.fail(`hole ${i + 1}: above water but wet at ${x}, ${z}`);
    }
  }
});

test('the cart path stays dry, except on a bridge', () => {
  for (const id of [...HOLES.keys(), ...GOOD.filter((_, i) => i % 9 === 0)]) for (const lv of [0, 2]){
    const H = buildHole(holeOf(id, lv), id), bridges = H.marks.filter(m => m.k === 'bridge');
    assert.ok(H.road.length > 9, `hole ${id} has a path`);
    let paved = 0; for (let i = 1; i < H.road.length; i++) for (let t = 0; t < 1; t += .2){
      const a = H.road[i - 1], b = H.road[i], x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, s = surfaceAt(H, x, z);
      if (bridges.some(m => Math.hypot(m.x - x, m.z - z) < 11)) continue;
      assert.notEqual(s, WATER, `hole ${id}, level ${lv}: the path is under water at ${x.toFixed(0)}, ${z.toFixed(0)}`); if (s === PATH) paved++;
    }
    assert.ok(paved > H.road.length * 3, `hole ${id}, level ${lv}: the path is broken`);
  }
});

test('every game deals a new course that adds up', () => {
  assert.ok(GOOD.length >= 100, `${GOOD.length} made holes`);
  const seen = new Set();
  for (const [n, par] of [[18, 72], [9, 36], [3, 12]]) for (let seed = 1; seed <= 60; seed++){
    const ids = deal(n, seed * 7919), holes = ids.map(id => holeOf(id));
    assert.equal(ids.length, n); assert.equal(new Set(ids).size, n); assert.equal(new Set(holes.map(h => h.name)).size, n, 'no name twice');
    assert.equal(holes.reduce((s, h) => s + h.par, 0), par); assert.deepEqual(ids, deal(n, seed * 7919)); seen.add(ids.join());
  }
  assert.ok(seen.size > 150, 'they are different from each other');
});

test('harder courses are tighter, and the cup moves every round', () => {
  for (const id of [...HOLES.keys(), ...GOOD.slice(0, 20)]){
    const [a, b, c] = COURSES.map((_, lv) => holeOf(id, lv));
    assert.ok((a.fw || 34) > b.fw && b.fw > c.fw, 'fairway'); assert.ok((a.green.r || 15) > b.green.r && b.green.r >= c.green.r, 'green'); assert.ok(b.bunkers.length >= (a.bunkers || []).length, 'sand'); assert.equal(holeYards(a), holeYards(c));
  }
  const pins = new Set(); for (let r = 1; r <= 8; r++){ const H = buildHole(holeOf(3, 1), 3, r * 1001); pins.add(H.pin.x.toFixed(1)); assert.equal(surfaceAt(H, H.pin.x, H.pin.z), GREEN); }
  assert.ok(pins.size >= 5, `${pins.size} different spots`);
});

test('backspin comes back and topspin runs on', () => {
  const H = {x0: -50, z0: -50, W: 100, H: 400, hgt: new Float32Array(101 * 401), typ: new Uint8Array(100 * 400).fill(GREEN), pin: {x: 1e6, z: 1e6}, treeGrid: new Map(), trees: []}, wind = {x: 0, z: 0};
  const hit = spin => simulate(H, 0, 0, launch(CLUBS[10], 1, 0, 0, TEE, null, spin), wind), [top, flat, back] = [-1, 0, 1].map(hit);
  assert.ok(top.z > flat.z + 8, 'topspin'); assert.ok(back.z < flat.z - 2, 'backspin'); assert.ok(back.z < back.carry, 'it zips back past where it landed');
});
