// put the ball somewhere and look. usage: a1.cjs HOLE place:view,place:view  places: a<yds from pin>, g<feet from pin>, bunker, rough, water
const L = require('./lib.cjs');
(async () => {
  const hole = Number(process.argv[2] || 0), list = (process.argv[3] || 'a120:ball').split(','), t = await L.open({w: Number(process.env.W || 1920), h: Number(process.env.H || 1080), hold: true}), {G, pg, shot} = t; await t.start(hole, !process.env.BDB);
  if (process.env.NOHUD) await pg.addStyleTag({content: '.k-float,.tag3d,.k-top{visibility:hidden!important}'});
  for (const it of list){ const [pl, v] = it.split(':');
    const r = await G(async ([pl, v]) => { const T = await import('./terrain.mjs'), g = __golf, H = g.H, p = g.round.players[0], T_ = T; let x, z;
      const find = (ok) => { let best = null; for (let i = 0; i < H.typ.length; i++){ if (!ok(H.typ[i])) continue; const xx = H.x0 + i % H.W + .5, zz = H.z0 + Math.floor(i / H.W) + .5, d = Math.hypot(xx - H.pin.x, zz - H.pin.z); if (d < 9) continue; if (!best || d < best.d) best = {d, xx, zz}; } return best; };
      if (pl[0] === 'a'){ const s = H.len - Number(pl.slice(1)) * .9144, q = H.along(s); x = q.x; z = q.z; } else if (pl[0] === 'g' && pl !== 'g'){ const d = Number(pl.slice(1)) * .3048, a = 2.6; x = H.pin.x + Math.sin(a) * d; z = H.pin.z + Math.cos(a) * d; } else { const b = find(t => t === (pl === 'bunker' ? T_.SAND : pl === 'rough' ? T_.ROUGH : T_.DEEP)); x = b.xx; z = b.zz; }
      p.ball.x = x; p.ball.z = z; p.ball.y = T.heightAt(H, x, z); p.ball.mode = 'rest'; p.lie = T.surfaceAt(H, x, z); p.strokes = 1; p.flying = false; g.beginTurn ? g.beginTurn() : 0; g.round.phase = 'aim'; p.swingAnim = null; g.resetShot && 0; g.cam.view = v; g.tick(2.5); return [pl, p.lie, x.toFixed(1), z.toFixed(1)].join(' '); }, [pl, v]);
    console.log(r); await shot(`a_${hole + 1}_${pl}_${v}`); }
  await t.done();
})();
