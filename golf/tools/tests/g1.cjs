// close looks at a golfer in the game. usage: g1.cjs HOLE CLUB poses views   env WHO=0|1
const L = require('./lib.cjs');
(async () => {
  const hole = Number(process.argv[2] || 0), club = Number(process.argv[3] || 5), poses = (process.argv[4] || 'address').split(','), views = (process.argv[5] || 'front').split(','), who = Number(process.env.WHO || 0);
  const t = await L.open({w: Number(process.env.W || 1920), h: Number(process.env.H || 1080), log: !!process.env.LOG, hold: true}), {G, pg, shot} = t; const t0 = Date.now(); await t.start(hole, !who); console.log('loaded', Date.now() - t0, 'ms');
  await pg.addStyleTag({content: '.k-float,.tag3d,.k-top,#keys,#meter{visibility:hidden!important}'});
  for (const po of poses) for (const v of views){
    await G(([po, v, who, club]) => {
      const g = __golf, R = g.round, p = R.players[who], q = p.golfer, H = g.H; for (const o of R.players) if (o !== p && o.golfer) o.golfer.root.visible = false; R.players.forEach(o => { o.halo.visible = o.tag.visible = false; });
      const K = club === 11 || club === 10 || club === 9 ? 'wedge' : club <= 2 ? 'wood' : club === 12 || club === 13 ? 'putter' : 'iron'; q.club(K);
      const b = p.ball, gr = (x, z) => H.hAt ? H.hAt(x, z) : b.y; q.root.visible = true; q.place(b.x, b.y - .03, b.z, p.aim);
      q.address(); for (let i = 0; i < 40; i++) q.update(1 / 30);
      const run = (n, f) => { for (let i = 0; i < n; i++){ if (f) f(i / (n - 1)); q.update(1 / 60); } };
      if (po === 'half') run(40, u => q.back(u * .5)); if (po === 'top') run(60, u => q.back(u)); if (po === 'down'){ run(60, u => q.back(u)); run(20, u => q.down(u * .72, 1)); } if (po === 'hit'){ run(60, u => q.back(u)); run(20, u => q.down(u, 1)); } if (/^thru/.test(po)){ run(60, u => q.back(u)); run(20, u => q.down(u, 1)); q.strike(1); run(Number(po.slice(4) || 12)); } if (po === 'finish'){ run(60, u => q.back(u)); run(20, u => q.down(u, 1)); q.strike(1); run(150); } if (po === 'cheer'){ q.react('cheer'); run(40); } if (po === 'sulk'){ q.react('sulk'); run(90); }
      const a = p.aim, dx = Math.sin(a), dz = Math.cos(a), lx = dz, lz = -dx, r = q.root.position, C = g.camera, S = {front: [.4, 3.3, 1.25, .95, 30], face: [.25, 1.15, 1.62, 1.55, 24], game: [-6.4, 1.1, 2.4, .9, 50], behind: [-3.2, .2, 1.4, .95, 34], side: [2.6, 2.2, 1.3, .95, 30], back: [-1.6, -2.8, 1.5, .95, 32], hands: [.5, 1.35, 1.0, .82, 24], feet: [.5, 1.9, .5, .15, 26], far: [3.2, .5, 1.5, 1.0, 32]}[v];
      // the golfer's belly points along his own +z; the ball is on that side
      const fx = Math.cos(q.root.rotation.y - 0) * 0 + Math.sin(q.root.rotation.y), fz = Math.cos(q.root.rotation.y), cx = r.x + .0, cz = r.z + .0;
      const px = cx + dx * S[0] + fx * S[1], pz = cz + dz * S[0] + fz * S[1]; C.position.set(px, r.y + S[2], pz); C.fov = S[4]; C.clearViewOffset && C.clearViewOffset(); C.updateProjectionMatrix(); C.lookAt(cx + fx * .12, r.y + S[3], cz + fz * .12); g.sky.focus(b.x, b.y, b.z);
    }, [po, v, who, club]);
    await shot(`g_${who ? 'bdb' : 'pl'}_${po}_${v}`); 
  }
  await t.done();
})();
