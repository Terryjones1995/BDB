// phone view: title, tee, putt, intro plaque and card. ph.cjs HOLE
const L = require('./lib.cjs');
(async () => { const hole = Number(process.argv[2] || 5), t = await L.open({w: 390, h: 760, hold: true, ctx: {deviceScaleFactor: 2, hasTouch: true, isMobile: true}}), {G, pg, shot} = t; await pg.evaluate(() => document.fonts.ready); await G(() => { __golf.show && __golf.tickFine(2); }); await shot('ph_0');
  await t.start(hole, false); await G(() => { __golf.beginTurn(); __golf.tick(1.2); }); await shot('ph_1');
  await G(h => __golf.loadHole(h), hole); await pg.waitForFunction(() => __golf.round.phase === 'intro', null, {polling: 100}); await G(() => __golf.tick(2.2)); await shot('ph_2'); await G(() => { __golf.skipIntro(); __golf.tick(2); });
  await G(async () => { const T = await import('./terrain.mjs'), g = __golf, H = g.H, p = g.round.players[0], d = 4.2; g.clearTimers(); p.ball.x = H.pin.x + Math.sin(3.1) * d; p.ball.z = H.pin.z + Math.cos(3.1) * d; p.ball.y = T.heightAt(H, p.ball.x, p.ball.z); p.ball.mode = 'rest'; p.flying = false; p.lie = T.surfaceAt(H, p.ball.x, p.ball.z); p.strokes = 2; g.round.turn = 0; g.beginTurn(); g.tick(2); }); await shot('ph_3');
  const m = await pg.$('#mapBtn, #viewBtn, #overBtn'); if (m){ await m.click(); await G(() => __golf.tick(1.5)); await shot('ph_4'); } else console.log('buttons', await G(() => [...document.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.id || b.textContent.trim().slice(0, 18)).join(' | ')));
  await t.done(); })();
