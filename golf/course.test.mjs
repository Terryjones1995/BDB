import test from 'node:test';
import assert from 'node:assert/strict';
import {HOLES, PAR} from './course.mjs';
import {buildHole, heightAt, surfaceAt, TEE, GREEN, WATER} from './terrain.mjs';
import {CLUBS, launch, simulate, carries, cleanStats, DEFAULT_STATS, STAT_BUDGET} from './ball.mjs';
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

test('every hole can be finished by a steady player', () => {
  for (const [i, def] of HOLES.entries()){
    const H = buildHole(def, i), wind = {x: 0, z: 0};
    let x = H.tee.x, z = H.tee.z, lie = TEE, n = 0, done = false;
    while (n < 8 && !done){
      const s = planNow(H, x, z, lie, wind, null);
      const r = simulate(H, x, z, launch(CLUBS[s.club], s.power, s.ang, 0, lie), wind);
      n += r.end === 'water' || r.end === 'ob' ? 2 : 1;
      if (r.end === 'holed') done = true;
      else if (r.end === 'rest'){ x = r.x; z = r.z; lie = r.lie; }
    }
    assert.ok(done, `hole ${i + 1} not finished in 8`);
    assert.ok(n <= def.par + 1, `hole ${i + 1}: ${n} strokes on a par ${def.par}`);
  }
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
