const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), FD = '/home/claude/golftest/fonts';   // localfonts: the site's own faces, served from disk
const face = (fam, w) => { const d = fs.readdirSync(FD).find(x => x.startsWith('x_') && x.includes(fam)); return path.join(FD, d, 'package/files', `${fam}-latin-${w}-normal.woff2`); };
const FONTS = [['Bowlby One', 'bowlby-one', 400], ['Teko', 'teko', 500], ['Teko', 'teko', 600], ['Figtree', 'figtree', 400], ['Figtree', 'figtree', 600], ['Figtree', 'figtree', 700], ['Figtree', 'figtree', 800], ['Caveat', 'caveat', 700]];
const css = FONTS.map(([n, f, w]) => `@font-face{font-family:'${n}';font-weight:${w};font-style:normal;font-display:swap;src:url(https://fonts.gstatic.com/local/${f}/${w}.woff2) format('woff2')}`).join('\n');
module.exports.fonts = async ctx => { await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({contentType: 'text/css', headers: {'access-control-allow-origin': '*'}, body: css})); await ctx.route('https://fonts.gstatic.com/**', r => { const [, f, w] = r.request().url().match(/local\/([^/]+)\/(\d+)/) || []; f ? r.fulfill({contentType: 'font/woff2', headers: {'access-control-allow-origin': '*'}, body: fs.readFileSync(face(f, w))}) : r.abort(); }); };
const URL_ = `http://localhost:${process.env.PORT || 8777}/golf/`;
module.exports.open = async (o = {}) => {
  const b = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const ctx = await b.newContext({viewport:{width:o.w||1920,height:o.h||1080}, ...(o.ctx||{})});
  await module.exports.fonts(ctx); const pg = await ctx.newPage(); const errs = [];
  pg.on('console', m => { if ((m.type()==='error' || m.type()==='warning') && !/ERR_TUNNEL|ERR_CONNECTION|fonts|GPU stall|GL Driver|GroupMarker/.test(m.text())) errs.push(m.type()+': '+m.text()); else if (o.log) console.log('LOG', m.text()); });
  pg.on('pageerror', e => errs.push('pageerror: '+e.message+' '+(e.stack||'').split('\n').slice(1,3).join(' ')));
  if (o.hold) await pg.addInitScript(() => { window.__golfHold = true; });
  await pg.goto(URL_+(o.q||'')); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForFunction(() => window.__golf && __golf.H, null, {timeout: 120000});
  const G = (f, a) => pg.evaluate(f, a), shot = async n => { if (o.hold) await G(() => new Promise(r => requestAnimationFrame(() => { const t = performance.now(); __golf.draw(); window.__drawMs = performance.now() - t; requestAnimationFrame(() => r()); }))); await pg.screenshot({path:`/home/claude/golftest/shots/${n}.png`, timeout: 120000}); };
  const start = async (hole = 0, solo = true) => { if (solo){ const x = await pg.$('#roster .x[aria-label="Remove BDB"]'); if (x) await x.click(); } await G(() => document.getElementById('play').click()); await pg.waitForFunction(() => __golf.round && __golf.round.phase === 'intro', null, {timeout: 120000}); if (hole){ await G(i => __golf.loadHole(i), hole); await pg.waitForFunction(i => __golf.round.hi === i && __golf.round.phase === 'intro', hole, {timeout: 120000}); } await G(() => { __golf.skipIntro(); __golf.tick(3); }); };
  return {b, pg, errs, G, shot, start, done: async () => { console.log(errs.length ? [...new Set(errs)].slice(0, 12).join('\n') : 'no errors'); await b.close(); }};
};
