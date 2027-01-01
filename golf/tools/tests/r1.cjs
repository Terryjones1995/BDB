// play whole rounds by the caddie brain through the real page. usage: r1.cjs solo|bdb HOLES(all|front|back|n)
const L = require('./lib.cjs');
(async () => {
  const mode = process.argv[2] || 'solo', max = Number(process.argv[3] || 18), t = await L.open({w: 960, h: 540, hold: true}), {G, pg, shot} = t; await t.start(0, mode === 'solo'); const t0 = Date.now(); const cards = [];
  for (let h = 0; h < max; h++){
    { const w0 = Date.now(); let ok = false; while (!ok && Date.now() - w0 < 200000){ const a = Date.now(); ok = await G(h => !!__golf.round && __golf.round.hi === h && ['intro', 'aim'].includes(__golf.round.phase), h); const d = Date.now() - a; if (d > 2500) console.log('hole', h + 1, 'page busy', d, 'ms'); if (!ok) await new Promise(r => setTimeout(r, 200)); } if (Date.now() - w0 > 4000) console.log('hole', h + 1, 'took', Date.now() - w0, 'ms to load'); if (!ok){ console.log('stuck at', h + 1); process.exit(1); } }
    await G(() => { if (__golf.round.phase === 'intro') __golf.skipIntro(); });
    const r = await G(async () => { const B = await import('./bot.mjs'), g = __golf, R = g.round, log = []; let n = 0; const seen = new Set();
      while (R.phase !== 'card' && n++ < 1500){ seen.add(g.cam.mode); const p = R.players[R.turn]; if (R.phase === 'aim' && p && p.kind === 'human' && !p.done && g.canSwing()){ const q = B.planNow(g.H, p.ball.x, p.ball.z, p.lie, g.wind, null); g.hit(q.club, q.power, q.ang, q.acc || 0); log.push(q.club); } g.tick(.4); }
      return {phase: R.phase, n, scores: R.players.map(p => p.cards[R.hi]), log: log.join(','), cams: [...seen].join(' ')}; });
    cards.push(r.scores); const raf = await Promise.race([G(() => new Promise(r => { const t = performance.now(); requestAnimationFrame(() => r(performance.now() - t | 0)); })), new Promise(r => setTimeout(() => r('no frame in 8 s'), 8000))]); if (typeof raf === 'string' || raf > 1500) console.log('hole', h + 1, 'frame wait', raf); if (h % 3 === 0 || r.phase !== 'card'){ await G(() => __golf.draw()); const i = await G(() => { const q = __golf.renderer.info; return `${q.memory.geometries} geo ${q.memory.textures} tex ${q.programs.length} prog ${q.render.calls} calls`; }); console.log('hole', h + 1, JSON.stringify(r), i); }
    if (r.phase !== 'card') break; if (h < max - 1) await G(() => document.getElementById('cardNext').click()); else if (max === 18){ await G(() => document.getElementById('cardNext').click()); await pg.waitForTimeout(400); await shot('r_end'); console.log('end:', await G(() => document.getElementById('endTitle').textContent + ' | ' + document.getElementById('endLine').textContent)); }
  }
  console.log('scores', cards.map(c => c.join('/')).join(' '), 'secs', ((Date.now() - t0) / 1000).toFixed(0)); await t.done();
})();
