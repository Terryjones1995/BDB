// hit a shot and film it. usage: h1.cjs HOLE place club power accuracy t1,t2,...  place: tee | a<yds> | bunker | rough | g<feet>   env TARGET=water
const L = require('./lib.cjs');
(async () => {
  const [, , hole = 0, place = 'tee', club = 0, power = 1, acc = 0, times = '0.05,0.5,1.0,2,4,7'] = process.argv, t = await L.open({w: Number(process.env.W || 1280), h: Number(process.env.H || 720), hold: true}), {G, pg, shot} = t; await t.start(Number(hole), !process.env.BDB);
  if (process.env.NOHUD) await pg.addStyleTag({content: '.k-float,.tag3d,.k-top{visibility:hidden!important}'});
  await G(async ([pl, club, power, acc, tgt]) => { const T = await import('./terrain.mjs'), g = __golf, H = g.H, p = g.round.players[0]; g.clearTimers();
    const near = (k) => { let b = null; for (let i = 0; i < H.typ.length; i++){ if (H.typ[i] !== k) continue; const x = H.x0 + i % H.W + .5, z = H.z0 + Math.floor(i / H.W) + .5, d = Math.hypot(x - H.pin.x, z - H.pin.z); if (d > 8 && (!b || d < b.d)) b = {d, x, z}; } return b; };
    if (pl !== 'tee'){ let x, z; if (pl[0] === 'a'){ const q = H.along(H.len - Number(pl.slice(1)) * .9144); x = q.x; z = q.z; } else if (pl[0] === 'g'){ const d = Number(pl.slice(1)) * .3048; x = H.pin.x + Math.sin(2.6) * d; z = H.pin.z + Math.cos(2.6) * d; } else { const b = near(pl === 'bunker' ? T.SAND : T.ROUGH); x = b.x; z = b.z; } p.ball.x = x; p.ball.z = z; p.ball.y = T.heightAt(H, x, z); p.lie = T.surfaceAt(H, x, z); p.strokes = 1; g.beginTurn(); }
    g.tick(1.5); let ang = p.aim; if (tgt === 'water'){ const w = near(T.WATER); ang = Math.atan2(w.x - p.ball.x, w.z - p.ball.z); } if (tgt === 'auto'){ const B = await import('./bot.mjs'), q = B.planNow(H, p.ball.x, p.ball.z, p.lie, g.wind, null); club = q.club; power = q.power; ang = q.ang; acc = q.acc || 0; p.club = club; } g.hit(Number(club), Number(power), ang, Number(acc)); }, [place, club, power, acc, process.env.TARGET || '']);
  let at = 0, i = 0; for (const s of times.split(',').map(Number)){ await G(d => __golf.tickFine(d), Math.max(.017, s - at)); at = s; await shot(`h_${i++}`); }
  console.log(await G(() => { const p = __golf.round.players[0]; return JSON.stringify({phase: __golf.round.phase, cam: __golf.cam.mode, lie: p.lie, x: p.ball.x, z: p.ball.z}); })); await t.done();
})();
