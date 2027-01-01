// every hole from one view: tour.cjs view [list]
const L = require('./lib.cjs');
(async () => {
  const view = process.argv[2] || 'ball', list = (process.argv[3] || Array.from({length: 18}, (_, i) => i).join(',')).split(',').map(Number), t = await L.open({w: 960, h: 540, hold: true}), {G, pg, shot} = t; await t.start(0, !process.env.BDB); await pg.addStyleTag({content: '.k-float,.tag3d,.k-top,#plaque{visibility:hidden!important}'});
  for (const h of list){ await G(h => { const R = __golf.round; if (R.hi !== h || R.phase === 'card'){ R.phase = 'load'; __golf.loadHole(h); } }, h); await pg.waitForFunction(h => __golf.round.hi === h && ['intro', 'aim'].includes(__golf.round.phase), h, {timeout: 60000});
    await G(v => { if (__golf.round.phase === 'intro') __golf.skipIntro(); __golf.cam.view = v; __golf.tick(3); }, view); await shot(`t_${view}_${h + 1}`); }
  await t.done();
})();
