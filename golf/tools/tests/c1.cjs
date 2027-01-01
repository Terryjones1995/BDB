// the golfer acting: usage c1.cjs HOLE act:time,...   env WHO, CLUB, D, YAW (camera angle round him, 0 = from the target), H0 (look height)
const L = require('./lib.cjs');
(async () => {
  const hole = Number(process.argv[2] || 5), list = (process.argv[3] || 'cheer:.5').split(','), who = Number(process.env.WHO || 0), D = Number(process.env.D || 4.2), yaw = Number(process.env.YAW || .5), h0 = Number(process.env.H0 || 1.02), club = process.env.CLUB || 'iron';
  const t = await L.open({w: Number(process.env.W || 640), h: Number(process.env.H || 900), hold: true}), {G, pg, shot} = t; await t.start(hole, !who); await pg.addStyleTag({content: '.k-float,.tag3d,.k-top,#keys,#meter,#board,#info,#swingBtn,#plaque{visibility:hidden!important}'});
  for (const it of list){ const [act, at] = it.split(':'); await G(([act, at, who, D, yaw, h0, club]) => { const g = __golf, R = g.round, p = R.players[who], q = p.golfer; for (const o of R.players) if (o !== p && o.golfer) o.golfer.root.visible = false; R.players.forEach(o => { o.halo.visible = o.tag.visible = false; });
      q.club(club); const b = p.ball; q.root.visible = true; q.place(b.x, b.y - .03, b.z, p.aim); q.address(); const run = (s, f) => { const n = Math.round(s * 60); for (let i = 0; i < n; i++){ if (f) f((i + 1) / n); q.update(1 / 60); } }; run(.6);
      if (act !== 'wait'){ run(.9, u => q.back(u)); run(.28, u => q.down(u, 1)); q.strike(1); run(act === 'through' ? Number(at) : act === 'late' ? 4 : 2.2); if (act !== 'through' && act !== 'late') { q.react(act.replace(/^p(?=cheer|sulk)/, '')); run(Number(at)); } } else { q.wait(); run(.6 + Number(at)); }
      q.root.updateMatrixWorld(true); const r = q.root.position, V = r.constructor, a = p.aim + yaw, C = g.camera, c = new V(r.x, r.y + h0, r.z); let hips; q.root.traverse(o => { if (o.isBone && o.name === 'hips') hips = o; }); if (hips){ hips.getWorldPosition(c); c.y = r.y + h0; } C.position.set(c.x + Math.sin(a) * D, c.y + .15, c.z + Math.cos(a) * D); C.fov = 30; C.clearViewOffset && C.clearViewOffset(); C.updateProjectionMatrix(); C.lookAt(c); g.sky.focus(b.x, b.y, b.z); }, [act, at, who, D, yaw, h0, club]);
    await shot(`c_${who ? 'bdb' : 'pl'}_${club}_${act}_${at}`); }
  await t.done();
})();
