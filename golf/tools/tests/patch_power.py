import sys
R=sys.argv[1]
class F:
    def __init__(s,p): s.p=p; s.t=open(f'{R}/golf/{p}').read()
    def rep(s,a,b,c=1): assert s.t.count(a)==c,(s.p,a[:100],s.t.count(a)); s.t=s.t.replace(a,b)
    def cut(s,a,b,n): i=s.t.index(a); j=s.t.index(b,i); s.t=s.t[:i]+n+s.t[j:]
    def save(s): open(f'{R}/golf/{s.p}','w').write(s.t)
g=F('game.js')
g.rep("isPutt(p) ? p.aim.toFixed(3) : '', t ? t.x.toFixed(1) + t.z.toFixed(1) : ''].join();","isPutt(p) ? p.aim.toFixed(3) : '', t ? t.x.toFixed(1) + t.z.toFixed(1) : '', p.lock == null ? '' : p.lock.toFixed(4)].join();")
g.rep("    aimHelp.need = n !== null && n <= 1.04 ? n : null;\n  }\n  return aimHelp;","    aimHelp.need = n !== null && n <= 1.04 ? n : null;\n  }\n  aimHelp.reach = aimHelp.need;                       // what gets to the target; need is where the mark sits\n  if (p.lock != null) aimHelp.need = p.lock;\n  return aimHelp;")
g.cut("function aimAtSpot(x, z){","function setClub(p, i){","""function aimAtSpot(x, z){
  const p = active(); if (!p || !canSwing()) return;
  const dx = x - p.ball.x, dz = z - p.ball.z, d = Math.hypot(dx, dz); if (d < .15) return;
  const nearPin = Math.hypot(x - H.pin.x, z - H.pin.z) < 10, pd = pinDist(p);
  p.aimTo = nearPin ? Math.atan2(H.pin.x - p.ball.x, H.pin.z - p.ball.z) : Math.atan2(dx, dz); sfx.tick();
  if (isPutt(p) || d < 32 && pd > 55) return;          // a click close by only turns you
  const want = nearPin ? pd : d;
  if (p.handClub){      // you picked this club, so it stays: aim there, and mark the power if it can reach
    p.target = nearPin || distAt(powerTable(p.club, p.lie, p.stats), 1.04) < want ? null : {x, z}; p.lock = null; return;
  }
  p.target = nearPin ? null : {x, z}; p.lock = null; let best = null;
  for (let i = PUTTER - 1; i >= 0; i--) if (allowed(i, p.lie) && !(p.lie === SAND && i < 6)){ const t = powerTable(i, p.lie, p.stats); if (distAt(t, 1) >= want * .99){ best = i; break; } }
  setClub(p, best ?? (p.lie === TEE ? 0 : p.lie === SAND ? 6 : 1));
}
// back to the suggested club, aim and power
function resetShot(){
  const p = active(); if (!p) return;
  if (meter.stage === 1 || meter.stage === 2){ cancelSwing(); return; }
  if (!canSwing()) return;
  p.target = null; p.lock = null; p.handClub = false; p.aimTo = null; turn.v = 0; setClub(p, pickClub(p)); p.aimTo = pickAim(p); sfx.tick();
}
const changed = p => p.lock != null || p.handClub || !!p.target;
""")
g.rep("p.target = null; p.aimTo = null; p.club = pickClub(p); p.aim = pickAim(p);\n      if (p.trail)","p.target = null; p.aimTo = null; p.lock = null; p.handClub = false; p.club = pickClub(p); p.aim = pickAim(p);\n      if (p.trail)")
g.rep("p.target = null; p.aimTo = null; p.club = pickClub(p); p.aim = pickAim(p); if (p.kind","p.target = null; p.aimTo = null; p.lock = null; p.handClub = false; p.club = pickClub(p); p.aim = pickAim(p); if (p.kind")
g.rep("  else if (meter.stage === 1){ meter.power = Math.max(.03, meter.u); meter.stage = 2; sfx.tick(); }","  else if (meter.stage === 1){ if (p.lock != null) return; meter.power = Math.max(.03, meter.u); meter.stage = 2; sfx.tick(); }")
g.rep("function cancelSwing(){\n  if (meter.stage === 1 && round){","// stop a swing before the ball is hit: club, aim and power stay as they were\nfunction cancelSwing(){\n  if ((meter.stage === 1 || meter.stage === 2) && round && !meter.auto){")
g.rep("    meter.u += meterSpeed(p) * dt;\n    if (need","    meter.u += meterSpeed(p) * dt * (p.lock != null ? 1.35 : 1);\n    if (p.lock != null && meter.u >= p.lock){ meter.u = meter.power = p.lock; meter.stage = 2; sfx.tick(); return; }   // power was set on the slider\n    if (need")
g.rep("  if (meter.stage === 1) meter.u = Math.max(0, Math.min(1.1, meter.u + meterSpeed(meter.who) * d)); else","  if (meter.stage === 1){ if (meter.who.lock == null) meter.u = Math.max(0, Math.min(1.1, meter.u + meterSpeed(meter.who) * d)); } else")
g.rep("meter.acc = sh.acc; p.target = null; p.aimTo = null; }","meter.acc = sh.acc; p.target = null; p.aimTo = null; p.lock = null; }")
g.rep("  const tgt = isPutt(p) ? 'Hole' : p.target ? 'Target' : 'Pin'; if","  const far = u => isPutt(p) ? `${Math.round(rollFeet(u * aimHelp.full))} ft` : `${Math.round(distAt(aimHelp.table || powerTable(p.club, p.lie, p.stats), u) / YD)} yds`;\n  nd.classList.toggle('locked', p.lock != null);\n  const goal = isPutt(p) ? 'hole' : p.target ? 'target' : 'pin', tgt = p.lock != null ? far(p.lock) : `${goal[0].toUpperCase() + goal.slice(1)} ${need !== null ? far(need) : ''}`; if")
g.rep("need !== null ? 'Stop at the mark to reach the ' + tgt.toLowerCase() : 'Full swing. You can’t reach it from here.';","p.lock != null ? `Power set to ${Math.round(p.lock * 100)}%. Swing, then press once on the white line.` : need !== null ? `Stop at the mark to reach the ${goal}, or drag the bar to set your own power` : 'Too far to reach. Swing full, or drag the bar to set your power';")
g.rep("isPutt(p) ? (preview.drops ? 'On line. Match the mark to drop it.' : 'Turn until the line goes green') :","isPutt(p) && p.lock == null ? (preview.drops ? 'On line. Match the mark to drop it.' : 'Turn until the line goes green') :")
g.rep("  else if (st === 1) t = 'Press again to set the power';","  else if (st === 1) t = p.lock != null ? 'Get ready for the white line' : 'Press again to set the power';")
g.rep("b.disabled = !!meter.auto || st >= 3;\n","b.disabled = !!meter.auto || st >= 3 || st === 1 && p.lock != null;\n  const rs = $('restartBtn'), live_ = (st === 1 || st === 2) && !meter.auto, rt = live_ ? 'Restart swing' : 'Reset shot'; rs.hidden = !(live_ || st === 0 && changed(p)); if (rs.firstChild.textContent !== rt){ rs.firstChild.textContent = rt; rs.lastChild.textContent = live_ ? 'Esc' : 'R'; }\n  mt.classList.toggle('drag', st === 0 && canSwing());\n")
g.rep("st === 1 ? 'Set power' : 'Hit';","st === 1 ? (p.lock != null ? 'Wait' : 'Set power') : 'Hit';")
g.rep("  power: [[['Space', 'swing'], 'Set the power'], [['Esc', 'cancel'], 'Start over']],\n  strike: [[['Space', 'swing'], 'Hit it on the line']],","  power: [[['Space', 'swing'], 'Set the power'], [['Esc', 'cancel'], 'Restart, or change club']],\n  strike: [[['Space', 'swing'], 'Hit it on the line'], [['Esc', 'cancel'], 'Restart, or change club']],")
g.rep("[['W', 'up'], ['S', 'down'], 'Change club'],","[['W', 'up'], ['S', 'down'], 'Change club'], [['Z', 'less'], ['X', 'more'], 'Power'],")
g.rep("  putt: [[['A', 'left'], ['D', 'right'], 'Aim'], ","  putt: [[['A', 'left'], ['D', 'right'], 'Aim'], [['Z', 'less'], ['X', 'more'], 'Power'], ")
g.rep("  if (p.lie !== GREEN || i === PUTTER){ setClub(p, i); sfx.tick(); }","  if (p.lie !== GREEN || i === PUTTER){ setClub(p, i); p.handClub = true; sfx.tick(); }")
g.rep("$('swingBtn').addEventListener('pointerdown'","""/* the bar is a slider until you swing: drag it to the power you want and watch the yards */
let barDrag = false;
function setPower(p, u){
  u = Math.max(.04, Math.min(1.1, u)); const r = updateHelp(p).reach;
  p.lock = r !== null && Math.abs(u - r) < .012 ? r : u;     // it catches on the power that reaches the target
}
const barU = e => { const r = $('mBar').getBoundingClientRect(); return ((e.clientX - r.left) / r.width * 100 - 16) / 76; };
$('mBar').addEventListener('pointerdown', e => {
  e.preventDefault(); if (e.button) return;
  if (!canSwing()){ press(e.timeStamp); return; }
  barDrag = true; $('mBar').setPointerCapture(e.pointerId); setPower(active(), barU(e)); sfx.tick();
});
$('mBar').addEventListener('pointermove', e => { if (barDrag && canSwing()) setPower(active(), barU(e)); });
for (const ev of ['pointerup', 'pointercancel']) $('mBar').addEventListener(ev, () => { barDrag = false; });
$('restartBtn').addEventListener('click', () => { resetShot(); $('restartBtn').blur(); });
$('swingBtn').addEventListener('pointerdown'""")
g.rep("    if (meter.stage === 1){ cancelSwing(); return; }","    if (meter.stage === 1 || meter.stage === 2){ cancelSwing(); return; }")
g.rep("  if (k === 'f' && !e.repeat","  if (k === 'r' && !e.repeat){ resetShot(); return; }\n  if (k === 'f' && !e.repeat")
g.rep("d: 'right', shift: 'fine'};","d: 'right', shift: 'fine', z: 'less', x: 'more', '-': 'less', '=': 'more'};")
g.rep("  if (dir){\n    p.aimTo = null;","  const pw = (on('more') ? 1 : 0) - (on('less') ? 1 : 0);\n  if (pw){ turn.p = Math.min(1, turn.p + dt); const h = updateHelp(p); setPowerFree(p, (p.lock ?? h.need ?? 1) + pw * dt * (fine ? .05 : .10 + .45 * turn.p * turn.p)); } else turn.p = 0;\n  if (dir){\n    p.aimTo = null;")
g.rep("const turn = {v: 0, t: 0};","const turn = {v: 0, t: 0, p: 0};\nconst setPowerFree = (p, u) => { p.lock = Math.max(.04, Math.min(1.1, u)); };")
g.rep("tick(sec){","resetShot, tick(sec){"); g.save()
h=F('index.html')
h.rep('''      <button type="button" class="swing" id="swingBtn">''','''      <button type="button" class="restart" id="restartBtn" hidden><span>Restart swing</span><kbd>Esc</kbd></button>
      <button type="button" class="swing" id="swingBtn">''')
h.rep("<li><b>Swing:</b> press Space (or the Swing button) to start, again at the mark to set your power, and once more on the white line to hit it straight.</li>","<li><b>Power:</b> drag the bar (or hold Z and X) to pick how hard you hit it. The yards update as you go.</li>\n      <li><b>Swing:</b> press Space (or the Swing button), then press once more on the white line to hit it straight. If you didn’t set the power first, press at the mark on the way up. Esc restarts the swing.</li>")
h.rep("style.css?v=3","style.css?v=4"); h.rep("game.js?v=3","game.js?v=4"); h.save()
c=F('style.css')
c.rep(".meter .set{position:absolute;",""".meter.drag .bar{cursor:ew-resize;touch-action:none}
.meter .bar::before{content:"";position:absolute;inset:-26px 0 -20px}
.meter .need span{white-space:nowrap}
.meter .need.locked::before{left:-9px;width:18px;top:-3px;bottom:-3px;border:0;border-radius:6px;background:linear-gradient(180deg,#fff,#d9e0ea);box-shadow:0 0 0 2px #17233b,0 3px 10px rgba(0,0,0,.5)}
.meter .need.locked svg{display:none}
.meter .need.locked span{right:auto;left:0;transform:translateX(-50%);top:-34px;font:500 27px/1 var(--f-led);color:#ffd23f}
.meter .restart{position:absolute;left:18px;top:-20px;display:inline-flex;align-items:center;gap:9px;height:38px;padding:0 12px 0 15px;border:1px solid rgba(255,255,255,.25);border-radius:11px;background:var(--panel-solid);color:var(--ink);font:800 14px/1 var(--f-body);cursor:pointer;box-shadow:0 6px 16px rgba(0,0,0,.4)}
.meter .restart:hover{border-color:var(--gold);background:#12265a}
.meter .set{position:absolute;""")
c.save(); print('patched',R)
