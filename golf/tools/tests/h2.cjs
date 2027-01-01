// close-up of the right hand in an act: h2.cjs HOLE act:time,...  env WHO, D, YAW
const L = require('./lib.cjs');
(async () => {
  const hole = Number(process.argv[2] || 5), list = (process.argv[3] || 'cheer:.5').split(','), who = Number(process.env.WHO || 0), D = Number(process.env.D || .8), side = process.env.SIDE || 'R', yaws = (process.env.YAW || '.2,1.8').split(',').map(Number), club = process.env.CLUB || 'iron';
  const t = await L.open({w: 600, h: 600, hold: true}), {G, pg, shot} = t; await t.start(hole, !who); await pg.addStyleTag({content: '.k-float,.tag3d,.k-top,#keys,#meter,#board,#info,#swingBtn,#plaque{visibility:hidden!important}'});
  for (const it of list) for (const yaw of yaws){ const [act, at] = it.split(':'); await G(([act, at, who, D, yaw, club, side]) => { const g = __golf, R = g.round, p = R.players[who], q = p.golfer; for (const o of R.players) if (o !== p && o.golfer) o.golfer.root.visible = false; R.players.forEach(o => { o.halo.visible = o.tag.visible = false; });
      q.club(club); const b = p.ball; q.root.visible = true; q.place(b.x, b.y - .03, b.z, p.aim); q.address(); const run = (s, f) => { const n = Math.round(s * 60); for (let i = 0; i < n; i++){ if (f) f((i + 1) / n); q.update(1 / 60); } }; run(.6); q.strike(1); run(2.2); if (act === 'wait') q.wait(); else q.react(act); run(Number(at));
      q.root.updateMatrixWorld(true); let h; q.root.traverse(o => { if (o.isBone && o.name === 'middle1.' + side) h = o; }); const V = q.root.position.constructor, c = h.getWorldPosition(new V()), a = p.aim + yaw, C = g.camera; C.position.set(c.x + Math.sin(a) * D, c.y + .12, c.z + Math.cos(a) * D); C.fov = 24; C.near = .05; C.clearViewOffset && C.clearViewOffset(); C.updateProjectionMatrix(); C.lookAt(c); g.sky.focus(b.x, b.y, b.z); }, [act, at, who, D, yaw, club, side]);
    await shot(`h_${who ? 'bdb' : 'pl'}_${act}_${at}_${yaw}`); }
  await t.done();
})();
