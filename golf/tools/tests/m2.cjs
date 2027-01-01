// every landmark close up: m2.cjs "hole:mark:dist:height:angle,..."
const L = require('./lib.cjs');
(async () => {
  const list = process.argv[2].split(',').map(s => s.split(':').map(Number)), t = await L.open({w: 900, h: 640, hold: true}), {G, pg, shot} = t; await t.start(list[0][0] - 1, true); await pg.addStyleTag({content: '.k-float,.tag3d,.k-top,#plaque{visibility:hidden!important}'}); await G(() => document.querySelector('#gfxSeg button[data-v="high"]').click()); let n = 0;
  for (const [h, mi, D, up, an] of list){ await G(h => { const R = __golf.round; if (R.hi !== h || R.phase === 'card'){ R.phase = 'load'; __golf.loadHole(h); } }, h - 1); await pg.waitForFunction(h => __golf.round.hi === h && ['intro', 'aim'].includes(__golf.round.phase), h - 1, {timeout: 60000}); await G(() => { if (__golf.round.phase === 'intro') __golf.skipIntro(); __golf.tick(.3); });
    await G(async ([mi, D, up, an]) => { const g = __golf, m = g.H.marks[mi], C = g.camera, a = m.ry + an, k = m.size || 1; C.position.set(m.x + Math.sin(a) * D * k, m.y + up * k, m.z + Math.cos(a) * D * k); C.fov = 40; C.clearViewOffset && C.clearViewOffset(); C.updateProjectionMatrix(); C.lookAt(m.x, m.y + up * .45 * k, m.z); C.updateMatrixWorld(); g.sky.focus(C.position.x, C.position.y, C.position.z); g.world.update(4, .01, {x: 2, z: 1}, C, 900); }, [mi, D, up, an]); await shot(`k_${n++}`); }
  await t.done();
})();
