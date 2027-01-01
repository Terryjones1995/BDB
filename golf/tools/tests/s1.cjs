const L = require('./lib.cjs');
(async () => {
  const hole = Number(process.argv[2] || 0), views = (process.argv[3] || 'ball').split(','), t = await L.open({w: Number(process.env.W || 1920), h: Number(process.env.H || 1080), log: !!process.env.LOG, hold: true}), {G, pg, shot} = t; const t0 = Date.now(); await t.start(hole, !process.env.BDB); console.log('loaded', Date.now() - t0, 'ms');
  if (process.env.NOHUD) await pg.addStyleTag({content: '.k-float,.tag3d,.k-top{visibility:hidden!important}'});
  if (process.env.JS) await G(process.env.JS);
  for (const v of views){ await G(v => { __golf.cam.view = v; __golf.tick(2); }, v); await shot(`s_${hole + 1}_${v}`); console.log(v, 'draw ms', Math.round(await G(() => window.__drawMs))); }
  console.log(await G(() => { const i = __golf.renderer.info; return JSON.stringify({calls: i.render.calls, tris: i.render.triangles, tex: i.memory.textures, plants: __golf.world.plants.length}); })); await t.done();
})();
