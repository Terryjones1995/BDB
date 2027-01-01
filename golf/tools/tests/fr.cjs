// does the golfer stay in frame on the tee? steps real time after the intro. fr.cjs holes
const L = require('./lib.cjs');
(async () => { const t = await L.open({w: 960, h: 540, hold: true}), {G, pg, shot} = t; const hs = process.argv[2].split(',').map(Number); await t.start(hs[0] - 1, true);
  for (const h of hs){ await G(h => { __golf.loadHole(h); }, h - 1); await pg.waitForFunction(h => __golf.round.hi === h && __golf.round.phase === 'intro', h - 1, {timeout: 60000}); await G(() => { __golf.skipIntro(); });
    const r = []; for (const s of [.5, 1, 2, 4]){ r.push(await G(s => { __golf.tickFine(s); const g = __golf, b = g.round.players[0].ball, C = g.camera; C.updateMatrixWorld(); const v = C.position.clone().set(b.x, b.y, b.z).project(C); return [s, +v.y.toFixed(2)]; }, s)); } console.log(h, JSON.stringify(r)); await shot(`fr_${h}`); }
  await t.done(); })();
