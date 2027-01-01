// portraits: camera in front of the face, wherever it points. usage: f1.cjs HOLE poses  env WHO, D (distance), YAW, UP
const L = require('./lib.cjs');
(async () => {
  const hole = Number(process.argv[2] || 0), poses = (process.argv[3] || 'finish').split(','), who = Number(process.env.WHO || 0), dist = Number(process.env.D || .95), yaw = Number(process.env.YAW || .35), upv = Number(process.env.UP || 0);
  const t = await L.open({w: Number(process.env.W || 900), h: Number(process.env.H || 900), hold: true}), {G, pg, shot} = t; await t.start(hole, !who); await pg.addStyleTag({content: '.k-float,.tag3d,.k-top,#keys,#meter{visibility:hidden!important}'});
  for (const po of poses){ await G(([po, who, dist, yaw, upv]) => { const g = __golf, R = g.round, p = R.players[who], q = p.golfer; for (const o of R.players) if (o !== p && o.golfer) o.golfer.root.visible = false; R.players.forEach(o => { o.halo.visible = o.tag.visible = false; }); q.club('iron'); const b = p.ball; q.root.visible = true; q.place(b.x, b.y - .03, b.z, p.aim); q.address(); for (let i = 0; i < 40; i++) q.update(1 / 30); const run = (n, f) => { for (let i = 0; i < n; i++){ if (f) f(i / (n - 1)); q.update(1 / 60); } };
      if (po === 'finish'){ run(60, u => q.back(u)); run(20, u => q.down(u, 1)); q.strike(1); run(150); } if (po === 'cheer'){ run(60, u => q.back(u)); run(20, u => q.down(u, 1)); q.strike(1); run(150); q.react('cheer'); run(40); }
      if (po === 'sulk'){ run(60, u => q.back(u)); run(20, u => q.down(u, 1)); q.strike(1); run(150); q.react('sulk'); run(100); } if (po === 'blink'){ for (let i = 0; i < 900; i++){ q.update(1 / 60); let z = 0; q.root.traverse(o => { if (o.isSkinnedMesh && o.material.userData.face) z = o.material.userData.face.z; }); if (z > .97) break; } }
      q.root.updateMatrixWorld(true); let head; q.root.traverse(o => { if (o.isBone && o.name === 'head') head = o; }); const V = head.position.constructor, c = head.localToWorld(new V(0, .085, .06)), f = head.localToWorld(new V(Math.sin(yaw), .085 + upv, .06 + Math.cos(yaw))).sub(c).normalize(), C = g.camera; C.position.copy(c).addScaledVector(f, dist); C.fov = 26; C.clearViewOffset && C.clearViewOffset(); C.updateProjectionMatrix(); C.lookAt(c); g.sky.focus(b.x, b.y, b.z); }, [po, who, dist, yaw, upv]);
    await shot(`f_${who ? 'bdb' : 'pl'}_${po}`); }
  await t.done();
})();
