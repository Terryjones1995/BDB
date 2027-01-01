const L = require('./lib.cjs');
(async () => { const t = await L.open({w: 960, h: 540, hold: true}), {G, pg} = t; await t.start(0, true);
  const cdp = await pg.context().newCDPSession(pg); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', {interval: 2000});
  for (const h of (process.argv[2] || '1,2,3').split(',').map(Number)){
    if (process.env.PLAY) await G(async () => { const B = await import('./bot.mjs'), g = __golf, R = g.round; let n = 0; if (R.phase === 'intro') g.skipIntro(); while (R.phase !== 'card' && n++ < 200){ const p = R.players[R.turn]; if (R.phase === 'aim' && g.canSwing()){ const q = B.planNow(g.H, p.ball.x, p.ball.z, p.lie, g.wind, null); g.hit(q.club, q.power, q.ang, 0); } g.tick(.4); } });
    await cdp.send('Profiler.start'); const a = Date.now(); await G(async h => { __golf.loadHole(h); while (!(__golf.round.hi === h && __golf.round.phase === 'intro')) await new Promise(r => setTimeout(r, 50)); }, h); const ms = Date.now() - a; const {profile} = await cdp.send('Profiler.stop');
    const self = {}, dt = profile.timeDeltas, idx = Object.fromEntries(profile.nodes.map(n => [n.id, n])); profile.samples.forEach((s, i) => { const f = idx[s].callFrame, k = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`; self[k] = (self[k] || 0) + dt[i] / 1000; });
    console.log('hole', h + 1, ms, 'ms |', Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => k + ' ' + v.toFixed(0)).join(' | ')); }
  await t.done(); })();
