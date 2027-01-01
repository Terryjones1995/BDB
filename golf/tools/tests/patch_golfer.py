import re
p='/home/claude/bdb/golf/game.js'; s=open(p).read()
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
rep("import {makeGolfer} from './golfer.js';","import {makeGolfer, loadGolfers} from './golfer.js';")
rep("""function dress(p, i){
  const bdb = p.kind === 'bot';
  p.golfer = makeGolfer({shirt: bdb ? BDB_SHIRT : p.color, pants: bdb ? '#1d1d24' : ['#2b2d42', '#f4f1e8', '#3d405b', '#264653'][i % 4], hat: bdb ? '#ff8a2b' : p.color, face: bdb ? 'bdb' : 'plain', faceImg: BDB.faceImg, seed: i + 1});
  scene.add(p.golfer.root);
""","""function dress(p, i){
  const bdb = p.kind === 'bot';
  p.look = {shirt: bdb ? BDB_SHIRT : p.color, pants: bdb ? '#23242c' : ['#cbbd9f', '#3a4256', '#e6e2d8', '#4d5a52'][i % 4], hat: p.color, face: bdb ? 'bdb' : 'plain', seed: i};
  loadGolfers().then(() => addGolfer(p)).catch(e => console.error(e));
""")
rep("""function undress(p){
  if (p.golfer){""","""function addGolfer(p){
  if (p.golfer || !p.mesh || !round || !round.players.includes(p)) return;
  p.golfer = makeGolfer(p.look); scene.add(p.golfer.root);
  if (H && p.ball){ p.golfer.club(clubKind(p.club)); p.golfer.place(p.ball.x, heightAt(H, p.ball.x, p.ball.z), p.ball.z, p.aim, ground); }
}
const ground = (x, z) => heightAt(H, x, z);
function undress(p){
  if (p.golfer){""")
rep("Promise.all([loadScenery(theme, renderer), new Promise(r => setTimeout(r, 30))]).then(() => {","Promise.all([loadScenery(theme, renderer), loadGolfers(), new Promise(r => setTimeout(r, 30))]).then(() => {")
rep("if (p.golfer){ p.golfer.swing = 0; p.golfer.club(clubKind(p.club)); p.golfer.react(null); }","addGolfer(p); p.swingAnim = null; if (p.golfer){ p.golfer.club(clubKind(p.club)); p.golfer.address(); }")
rep("function clubKind(i){ return CLUBS[i].putter ? 'putter' : i <= 2 ? 'wood' : 'iron'; }","function clubKind(i){ return CLUBS[i].putter ? 'putter' : i <= 2 ? 'wood' : i <= 8 ? 'iron' : 'wedge'; }")
rep("if (p.golfer){ p.golfer.club(clubKind(p.club)); p.golfer.swing = 0; }","p.swingAnim = null; if (p.golfer){ p.golfer.club(clubKind(p.club)); p.golfer.address(); }")
rep("const p = active(); if (p && p.golfer) p.golfer.swing = 0; }","const p = active(); if (p && p.golfer) p.golfer.address(); }")
rep("p.golfer.place(p.prev.x, heightAt(H, p.prev.x, p.prev.z), p.prev.z, sh.ang, CLUBS[sh.club].putter); p.swingAnim = {t: 0, from: p.golfer.swing}; }","p.golfer.place(p.prev.x, heightAt(H, p.prev.x, p.prev.z), p.prev.z, sh.ang, ground); p.golfer.strike(Math.min(1.1, meter.who === p && meter.power ? meter.power : sh.power)); p.swingAnim = {t: 0}; }")
a=s.index("      if (p.swingAnim){\n        p.swingAnim.t += dt;"); b=s.index("      g.update(dt);\n",a)
s=s[:a]+"""      if (p.swingAnim){
        p.swingAnim.t += dt;     // he holds his finish and watches it
        if (p.swingAnim.t > 1.6 && !p.flying) p.swingAnim = null;
      } else if (meter.who === p && (meter.stage === 1 || meter.stage === 2)){
        g.place(b.x, heightAt(H, b.x, b.z), b.z, p.aim, ground);
        if (meter.stage === 1) g.back(Math.min(1.1, meter.u)); else g.down(1 - Math.max(0, meter.u) / Math.max(.01, meter.power), Math.min(1.1, meter.power));
      } else if (!p.flying && !p.done){
        g.place(b.x, heightAt(H, b.x, b.z), b.z, p.aim, ground);
        if (!g.mood) g.address();
      }
"""+s[b:]
open(p,'w').write(s)
