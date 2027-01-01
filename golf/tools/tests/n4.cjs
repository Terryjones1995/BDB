const L = require('./lib.cjs');
(async () => {
  const t = await L.open({w: 1300, h: 760}), {G, pg, shot} = t; await t.start(1);
  const st = () => G(() => { const p = __golf.round.players[0]; __golf.tickFine(.05); return {club: p.club, lock: p.lock == null ? null : +p.lock.toFixed(3), need: __golf.aimHelp.need && +__golf.aimHelp.need.toFixed(3), mark: document.getElementById('mNeedTxt').textContent, hint: document.getElementById('mHint').textContent, tag: document.getElementById('landTagD').textContent, restart: document.getElementById('restartBtn').hidden ? '' : document.getElementById('restartBtn').innerText.replace('\n', ' '), stage: __golf.meter.stage}; });
  console.log('start   ', JSON.stringify(await st()));
  const r = await pg.$eval('#mBar', e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }), X = u => r[0] + r[2] * (.16 + u * .76), Y = r[1] + r[3] / 2;
  await pg.mouse.move(X(.9), Y); await pg.mouse.down(); await pg.mouse.move(X(.7), Y, {steps: 5}); console.log('drag 70%', JSON.stringify(await st())); await pg.mouse.move(X(.45), Y, {steps: 5}); console.log('drag 45%', JSON.stringify(await st())); await pg.waitForTimeout(700); await shot('n_drag'); await pg.mouse.up();
  await pg.keyboard.press('w'); console.log('longer club, same power', JSON.stringify(await st()));
  await pg.mouse.click(700, 420); await G(() => __golf.tickFine(1)); console.log('after a click close by   ', JSON.stringify(await st()));
  await pg.mouse.move(X(.6), Y); await pg.mouse.down(); await pg.mouse.up();
  await pg.keyboard.press('Space'); await pg.waitForTimeout(500); console.log('swinging', JSON.stringify(await st())); await pg.click('#restartBtn'); console.log('restarted', JSON.stringify(await st()));
  await pg.keyboard.press('Space'); await pg.waitForFunction(() => __golf.meter.stage === 2, null, {polling: 5}); await pg.keyboard.press('Escape'); console.log('Esc on the way back', JSON.stringify(await st()));
  await pg.keyboard.press('Space'); await pg.waitForFunction(() => __golf.meter.stage === 2 && __golf.meter.u < .08, null, {polling: 5}); await pg.keyboard.press('Space'); console.log('two presses: power', await G(() => __golf.meter.power.toFixed(3) + ' line error ' + __golf.meter.hitU.toFixed(3) + ' strokes ' + __golf.round.players[0].strokes));
  await G(() => { __golf.skipShot(); __golf.skipShot(); }); await pg.waitForFunction(() => __golf.round.phase === 'aim', null, {timeout: 30000}); console.log('next shot', JSON.stringify(await st()));
  await G(() => { dispatchEvent(new KeyboardEvent('keydown', {key: 'z'})); __golf.tickFine(1); dispatchEvent(new KeyboardEvent('keyup', {key: 'z'})); }); console.log('held Z 1s', JSON.stringify(await st())); await pg.keyboard.press('r'); await G(() => __golf.tickFine(1)); console.log('reset    ', JSON.stringify(await st()));
  await t.done();
})();
