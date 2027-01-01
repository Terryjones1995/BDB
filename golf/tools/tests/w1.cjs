// the others watching: usage w1.cjs HOLE  -> screenshots of a putt, a holed putt with the celebration, and a fairway shot with BDB nearby
const L = require('./lib.cjs');
(async () => {
  const hole = Number(process.argv[2] || 5), t = await L.open({w: Number(process.env.W || 1600), h: Number(process.env.H || 900), hold: true}), {G, pg, shot} = t; await t.start(hole, false); await G(() => document.querySelector('#gfxSeg button[data-v="high"]').click());
  await G(() => { if (__golf.round.phase === 'intro') __golf.skipIntro(); __golf.tick(1); });
  const put = (hx, hz, bx, bz, done) => G(async ([hx, hz, bx, bz, done]) => { const T = await import('./terrain.mjs'), g = __golf, R = g.round, [a, b] = R.players, H = g.H, set = (p, x, z) => { p.ball = {...p.ball, x: H.pin.x + x, z: H.pin.z + z, vx: 0, vy: 0, vz: 0, mode: 'rest'}; p.ball.y = T.heightAt(H, p.ball.x, p.ball.z); p.strokes = 2; p.lie = T.surfaceAt(H, p.ball.x, p.ball.z); }; set(a, hx, hz); set(b, bx, bz); b.done = !!done; if (done) b.cards[R.hi] = 3; R.turn = 0; g.cam.mode = 'x'; g.beginTurn(); g.tick(3); }, [hx, hz, bx, bz, done]);
  await put(1.2, -5.2, -3, 2.4, false); await shot('w_putt'); await put(.4, -3.0, 0, 0, true); await shot('w_putt_done');
  // hole it and catch the celebration
  const info = await G(async () => { const B = await import('./bot.mjs'), g = __golf, R = g.round, p = R.players[0], q = B.planNow(g.H, p.ball.x, p.ball.z, p.lie, g.wind, null); g.hit(q.club, q.power, q.ang, 0); let n = 0; while (n++ < 60 && g.cam.mode !== 'react') g.tick(.1); g.tick(.62); return {mode: g.cam.mode, done: p.done, strokes: p.strokes, n}; }); console.log(JSON.stringify(info)); await shot('w_cheer'); await G(() => __golf.tick(1.35)); await shot('w_cheer2'); await G(() => __golf.tick(1.1)); await shot('w_cheer3');
  await t.done();
})();
