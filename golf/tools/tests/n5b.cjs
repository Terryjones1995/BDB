const L = require('./lib.cjs');
(async () => {
  const t = await L.open({w: 900, h: 560}), {G, pg, shot} = t; await G(() => { try { localStorage.setItem('golf-gfx', 'low'); } catch {} }); await t.start(1);
  const look = () => G(() => { __golf.tickFine(.05); return {ticks: document.getElementById('mTicks').innerText.replace(/\s+/g, ' '), mark: document.getElementById('mNeedTxt').textContent, tag: document.getElementById('landTagD').textContent}; });
  console.log('7 iron', JSON.stringify(await look())); for (const u of [.25, .5, .75, 1, 1.08]){ await G(u => { __golf.round.players[0].lock = u; }, u); const q = await look(), r = await G(() => (Math.hypot(__golf.preview.rest.x - __golf.H.tee.x, __golf.preview.rest.z - __golf.H.tee.z) / .9144).toFixed(0)); console.log(' bar', u, q.mark, '| comes to rest', r, 'yds out', '| lands', q.tag); if (u === .75){ await pg.waitForTimeout(500); await shot('n_even'); } }
  // putts: drag to the mark's own spot, two presses, count what drops
  let made = 0; for (let i = 0; i < 6; i++){
    await G(async i => { const m = await import('/golf/terrain.mjs'); const p = __golf.round.players[0], H = __golf.H, a = i * 1.1, d = 1.2 + i * 1.5; p.done = false; p.holedT = 0; p.cards = []; p.strokes = 2; p.lock = null; p.ball = {...p.ball, x: H.pin.x - Math.sin(a) * d, z: H.pin.z - Math.cos(a) * d, vx: 0, vy: 0, vz: 0, mode: 'rest'}; p.ball.y = m.heightAt(H, p.ball.x, p.ball.z); p.lie = 5; p.club = 12; document.getElementById('card').hidden = true; __golf.round.phase = 'aim'; __golf.meter.stage = 0; __golf.meter.note = null; __golf.clearTimers(); p.aim = Math.atan2(H.pin.x - p.ball.x, H.pin.z - p.ball.z); __golf.tickFine(.2);
      const a0 = p.aim; for (let k = 0; k < 60 && !__golf.preview.drops; k++){ p.aim = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .003; __golf.tickFine(.034); } }, i);
    const q = await look(); await pg.keyboard.press('Space'); await pg.waitForFunction(() => __golf.meter.u >= __golf.aimHelp.need - .025, null, {polling: 5}); await pg.keyboard.press('Space'); await pg.waitForFunction(() => __golf.meter.stage === 2 && __golf.meter.u < .06, null, {polling: 5}); await pg.keyboard.press('Space'); await pg.waitForTimeout(60); const e = await G(() => `${__golf.aimHelp.need.toFixed(2)} stopped ${__golf.meter.power.toFixed(2)} line ${__golf.meter.hitU.toFixed(3)}`); await G(() => __golf.skipShot()); const ok = await G(() => __golf.round.players[0].holedT > 0); made += ok; console.log('putt', q.mark, '| bar', q.ticks, '| mark', e, ok ? 'IN' : 'missed');
  }
  console.log('made', made, 'of 6'); await t.done();
})();
