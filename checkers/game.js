import * as THREE from 'three';
import { OrbitControls } from '../chess/vendor/OrbitControls.js';
import { RoomEnvironment } from '../chess/vendor/RoomEnvironment.js';
import { initOnline, initials, backdropClose } from '../chess/online.js?v=1205';

/* =========================================================
   Charleston Checkers: 3D checkers vs BDB, or vs friends online.
   Same arena, dock, rail and lobby as Charleston Chess. Rules: rules.js (American checkers, forced jumps).
   Opponent: ai.js in a Web Worker, or a real person through ../chess/online.js (its own 'checkers' lobby).
   Colours: 'w' is Orange (moves first, starts on squares 1 to 12), 'b' is Ivory.
   ========================================================= */

const CK = window.CK;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);
const store = {
  get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  set(k,v){ try { localStorage.setItem(k,v); } catch(e){} }
};
const CNAME = {w:'Orange', b:'Ivory'};
const SIDE = c => c === 'w' ? 1 : -1;
const COLOR = side => side > 0 ? 'w' : 'b';
const other = c => c === 'w' ? 'b' : 'w';

/* ---------- levels ---------- */
const LEVELS = [
  {key:'rec',     name:'Rec League', short:'REC', ai:{depth:2, blunder:.3,  margin:80}, note:'Plays like BDB on a Tuesday. Leaves pieces hanging.'},
  {key:'jv',      name:'JV',         short:'JV',  ai:{depth:4, blunder:.1,  margin:30}, note:'Sees your jump coming. Sometimes.'},
  {key:'varsity', name:'Varsity',    short:'VAR', ai:{depth:6, blunder:.02, margin:8},  note:'Looks six moves ahead and takes every free piece.'},
  {key:'d1',      name:'D1',         short:'D1',  ai:{ms:800},                          note:'Strong. Most people lose here.'},
  {key:'pro',     name:'Pro',        short:'PRO', ai:{ms:2000},                         note:'Thinks hard every move and sets traps. BDB never made it to the pros. His engine did.'}
];
const HINT_LEVELS = ['rec','jv','varsity'];

/* ---------- settings ---------- */
const TCS = [
  {key:'off',   name:'No clock'},
  {key:'1+0',   name:'Bullet 1+0',  base:60,  inc:0},
  {key:'3+2',   name:'Blitz 3+2',   base:180, inc:2},
  {key:'5+0',   name:'Blitz 5+0',   base:300, inc:0},
  {key:'10+0',  name:'Rapid 10+0',  base:600, inc:0},
  {key:'15+10', name:'Rapid 15+10', base:900, inc:10}
];
const DEFAULTS = {v:1, tc:'off', anim:'full', talk:'normal', cam:'free', evalbar:true, legal:true};
let settings = {...DEFAULTS};
try { Object.assign(settings, JSON.parse(store.get('ck-settings') || '{}'), {v:1}); } catch(e){}
const saveSettings = () => store.set('ck-settings', JSON.stringify(settings));
const tcOf = k => TCS.find(t => t.key === k) || TCS[0];
const animScale = () => settings.anim === 'off' ? 0 : settings.anim === 'fast' ? .5 : 1;
const noFx = () => REDUCED || settings.anim === 'off';

/* ---------- trash talk ---------- */
const L = {
  start:["Tip-off. BDB says checkers is his real sport. It isn't.",
    "BDB's been practising on the break room board. Two pieces are missing and he still lost.",
    "New game. BDB's confidence: 99. His checkers record: classified.",
    "BDB says he's never lost at checkers. He's only played his nephew. His nephew is six."],
  think:["BDB is thinking. Rare.","Hold on, he's counting squares on his fingers.","Thinking. Same face he makes at the time clock.",
    "He's calculating. First time since he added up his points per game.","BDB is asking the scout. The scout is a computer."],
  youJump:["You jumped him. BDB says that piece was a bench player anyway.","Jumped. BDB hasn't been hopped over like that since tryouts.",
    "One down. That piece had more minutes than he did.","You took one. BDB is blaming the ref.","BDB lost a piece. He's acting like he meant to."],
  youMulti:[n=>`${n} in one move. BDB is asking for a recount.`, n=>`${n} piece jump. BDB just got posterized on his own board.`,
    n=>`You took ${n} at once. That's more than he scored all season.`],
  heJumps:["BDB jumped you and celebrated like it was a buzzer beater.","BDB took one. He's calling his mom about it.",
    "First steal of his career. He's going to talk about this one at work.","BDB hopped your piece. Somebody check the engine, this can't be him."],
  heMulti:[n=>`BDB took ${n} in one move. He's going to tell this story for 10 years.`, n=>`${n} piece jump by BDB. Added to his highlight reel. It's still 9 seconds long.`,
    n=>`BDB took ${n}. He's doing a lap around the break room.`],
  crownYou:["You got kinged. Bigger glow-up than BDB's whole career.","King me. BDB has never heard those words about himself.","Crowned. Now that piece has BDB's face on it. Sorry."],
  crownHim:["BDB got kinged. Only promotion he's ever gotten.","BDB has a king. He's going to wear the crown to work.","King me, says BDB. Nobody has ever called him king before."],
  mustJump:["You have to jump. Rules. BDB checked, first rulebook he's ever read.","Forced jump. Even BDB knows that one.","There's a jump on the board. You have to take it."],
  stuck:["That piece can't move. Like BDB can't go to his left.","Stuck. Boxed in like BDB on a fast break."],
  bad:["Can't go there. Like BDB can't go to his left.","Illegal. BDB knows that word from his jump shot.","Nope. Travelling."],
  undo:["Takeback? BDB asks for those every shift.","Undo. BDB wishes he had that button in Florida."],
  hint:["The scout says this one. First time a scout's talked to anyone around here.","Hint's lit up. BDB is furious, he never got coaching."],
  winFor:[n=>`Win in ${n}. Trash can.`, n=>`BDB's engine sees the win in ${n}. BDB doesn't, but the engine does.`, n=>`Win in ${n}. Start packing up, trash can.`,
    n=>`Win in ${n}. First time BDB's ever been ahead of schedule.`, n=>`Win in ${n}. Clock out early, it's over.`],
  winOne:["Win in 1. Trash can. Say goodnight.","Win in 1. BDB's already practising his celebration. It's bad."],
  winAgainst:[n=>`Uh oh. BDB's engine sees him losing in ${n}.`, n=>`You win in ${n}. BDB's asking if he can clock out early.`, n=>`The engine says BDB's done in ${n}. Feels like Florida.`],
  crushing:["BDB's engine says you're cooked. Trash can energy.","Engine says you're down big. Worse than BDB's tryout, and that's saying something."],
  losing:["BDB's engine says he's losing badly. Classic BDB.","Engine says BDB's down big. Feels like home for him."],
  win:["You beat BDB. He's calling it a moral victory.","Game over. BDB wants a rematch and a better ref.","BDB's out of moves. He's averaging zero wins per game now."],
  lose:["BDB won. Nobody tell him, he'll never shut up.","BDB cleaned you out. He's taking a victory lap around the break room.","BDB got you. He's bringing this up every shift."],
  flagYou:["Out of time. BDB's never been early to anything, but he beat the clock.","You flagged. Even BDB watched the clock better than that, and it's his best stat."],
  flagHim:["BDB ran out of time. Clock-watching rated 100, apparently not this clock.","BDB flagged. First time he's ever lost track of a clock."],
  pvpStart:[o=>`Online match. You vs ${o}. BDB's on commentary, the closest he's ever gotten to a broadcast job.`,
    o=>`${o} has entered the arena. BDB is calling this one from the break room.`,
    o=>`You vs ${o}. Winner gets bragging rights. Loser gets compared to BDB.`],
  pvpYouJump:[(o,n)=>n > 1 ? `You took ${n} of ${o}'s pieces in one move. ${o} is playing defence like BDB.` : `You jumped ${o}. That's a BDB-level turnover.`,
    (o,n)=>n > 1 ? `${n} at once. ${o} got posterized.` : `${o} just lost a piece. BDB says he's seen worse. He's done worse.`],
  pvpOppJump:[(o,n)=>n > 1 ? `${o} took ${n} in one move. You're getting cooked like BDB in Florida.` : `${o} jumped you. You're getting cooked like BDB in Florida.`,
    (o,n)=>n > 1 ? `${n} piece jump by ${o}. BDB felt that one in his knees.` : `${o} grabbed one. That's more steals than BDB had all season.`],
  pvpCrown:[w=>`${w} got kinged. That's more promotions than BDB's ever gotten.`, w=>`King me, says ${w}. BDB is jealous.`],
  pvpWin:[o=>`You beat ${o}. ${o} is officially the BDB of this lobby.`, o=>`Game over. ${o} is asking BDB for tips. Bad idea.`],
  pvpLose:[o=>`${o} got you. BDB says welcome to the club.`, o=>`${o} cleaned you out. You just had a full BDB moment.`],
  pvpDraw:[o=>`Draw with ${o}. Everybody's a little bit BDB today.`, o=>`Nobody wins. BDB calls that a moral victory for both of you.`],
  draw:["Draw. BDB's counting it as a win anyway.","Nobody wins. BDB's used to that."]
};
const JUMP1 = [{name:'POSTERIZED', sub:'Jumped'}, {name:'HOPPED', sub:'Over the top'}, {name:'DUNKED ON', sub:'Off the board'}];
const COMBO = {2:{name:'DOUBLE JUMP', sub:'Two for one'}, 3:{name:'TRIPLE JUMP', sub:'Hat trick'}, 4:{name:'CLEARED THE BENCH', sub:'Everybody goes'}};
const pick = a => a[Math.floor(Math.random()*a.length)];

const sayEl = $('sayText'), tallyEl = $('tally'), avEl = $('av'), speechEl = $('speech'), feedEl = $('feed');
let typeId = null, msgId = 0, quietT = null;
function moveTag(){ return 'Move ' + (game ? Math.floor(game.moves.length/2) + 1 : 1); }
function post(kind, text, meta, who){
  const li = document.createElement('li');
  if (kind === 'bdb'){ li.className = 'msg'; li.innerHTML = '<span class="mav" aria-hidden="true"></span><div class="mb"><span class="meta"></span><span class="t"></span></div>'; }
  else if (kind === 'you'){ li.className = 'msg you'; li.innerHTML = '<div class="mb"><span class="meta"></span><span class="t"></span></div>'; }
  else if (kind === 'opp'){ li.className = 'msg oppmsg'; li.innerHTML = '<span class="mav opp" aria-hidden="true"></span><div class="mb"><span class="meta"></span><span class="t"></span></div>'; li.querySelector('.mav').textContent = initials(who || '?'); }
  else { li.className = 'msg event ' + (kind === 'sys' ? 'sys' : (who && who !== 'you' ? 'bdb' : '')); li.innerHTML = '<span class="ev"></span>'; }
  if (kind === 'bdb' || kind === 'you' || kind === 'opp'){ li.querySelector('.meta').textContent = meta || ''; li.querySelector('.t').textContent = text; }
  else li.querySelector('.ev').textContent = text;
  feedEl.appendChild(li);
  while (feedEl.children.length > 140) feedEl.firstChild.remove();
  const pane = $('paneTalk'); pane.scrollTop = pane.scrollHeight;
}
function sayText(t, tag){
  msgId++;
  tallyEl.textContent = tag || '';
  post('bdb', t, (tag ? tag + ' · ' : 'BDB · ') + moveTag());
  clearInterval(typeId); clearTimeout(quietT);
  speechEl.classList.remove('quiet','pop'); void speechEl.offsetWidth; speechEl.classList.add('pop');
  if (!pvp){ avEl.classList.remove('talk'); void avEl.offsetWidth; avEl.classList.add('talk'); }
  quietT = setTimeout(()=>speechEl.classList.add('quiet'), 7000 + t.length*40);
  if (REDUCED){ sayEl.textContent = t; return; }
  let i = 0; sayEl.textContent = ''; sayEl.classList.add('typing');
  typeId = setInterval(()=>{ i = Math.min(t.length, i+2); sayEl.textContent = t.slice(0,i);
    if (i >= t.length){ clearInterval(typeId); sayEl.classList.remove('typing'); } }, 18);
}
const say = arr => sayText(pick(arr));
function sayThen(line, next){
  sayText(line);
  const id = msgId;
  setTimeout(()=>{ if (id === msgId) (typeof next === 'string' ? sayText(next) : roast()); }, 2600 + line.length*25);
}
// the shared roast deck (the chess-only lines stay in chess)
const ROASTS = window.ROASTS || [];
let roastOrder = null, roastPos = 0;
function shuffleRoasts(){ roastOrder = ROASTS.map((_,i)=>i); for (let i=roastOrder.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [roastOrder[i],roastOrder[j]]=[roastOrder[j],roastOrder[i]]; } roastPos = 0; }
try { const o = JSON.parse(store.get('ck-roasts')); if (o && o.order && o.order.length===ROASTS.length){ roastOrder=o.order; roastPos=o.pos||0; } } catch(e){}
if (!roastOrder) shuffleRoasts();
function roast(){
  if (!ROASTS.length) return;
  if (roastPos >= roastOrder.length) shuffleRoasts();
  const n = roastOrder[roastPos++];
  store.set('ck-roasts', JSON.stringify({order:roastOrder,pos:roastPos}));
  sayText(ROASTS[n], `Roast ${roastPos} / ${ROASTS.length}`);
}

/* ---------- rules wrapper ---------- */
class Game {
  constructor(){
    this.b = CK.start(); this.turn = 1; this.moves = []; this.quiet = 0; this.stack = [];
    this.keys = [CK.hash(this.b, 1)[0]];
    this.refresh();
  }
  refresh(){
    this.legal = CK.moves(this.b, this.turn);
    this.result = null;
    if (!this.legal.length){
      const left = this.b.some(v => v && (v > 0) === (this.turn > 0));
      this.result = {type:'win', winner:COLOR(-this.turn), why: left ? 'blocked' : 'wiped'};
    } else if (this.keys.filter(k => k === this.keys[this.keys.length-1]).length >= 3) this.result = {type:'draw', why:'repetition'};
    else if (this.quiet >= 80) this.result = {type:'draw', why:'quiet'};
  }
  get color(){ return COLOR(this.turn); }
  find(from, path){ return this.legal.find(m => m.from === from && m.path.length === path.length && m.path.every((s, i) => s === path[i])) || null; }
  play(mv){
    this.stack.push({b:this.b.slice(), turn:this.turn, quiet:this.quiet});
    CK.make(this.b, mv);
    this.quiet = (mv.caps.length || Math.abs(mv.piece) === 1) ? 0 : this.quiet + 1;
    this.turn = -this.turn;
    this.moves.push({...mv, color:COLOR(-this.turn)});
    this.keys.push(CK.hash(this.b, this.turn)[0]);
    this.refresh();
    return this.moves[this.moves.length-1];
  }
  undo(){
    const s = this.stack.pop(); if (!s) return;
    this.b = s.b; this.turn = s.turn; this.quiet = s.quiet;
    this.moves.pop(); this.keys.pop();
    this.refresh();
  }
  count(c){ let n = 0; for (const v of this.b) if (v && (v > 0) === (c === 'w')) n++; return n; }
  get over(){ return !!this.result; }
}

/* ---------- engine (BDB's brain in a worker) ---------- */
class Engine {
  constructor(){
    this.pending = null; this.id = 0; this.w = null;
    try {
      this.w = new Worker('ai.js?v=1205');
      this.w.onmessage = e => { const d = e.data; if (this.pending && d.id === this.id){ const r = this.pending; this.pending = null; r(d); } };
      this.w.onerror = () => { this.w = null; if (this.pending){ const r = this.pending; this.pending = null; r(null); } };
    } catch(e){ this.w = null; }
  }
  best(g, lvl){
    this.cancel();
    return new Promise(res => {
      if (!this.w){ res(null); return; }
      this.pending = res; this.id++;
      const [h1, h2] = CK.hash(g.b, g.turn);
      this.w.postMessage({id:this.id, board:Array.from(g.b), side:g.turn, keys:g.keys.slice(-120), h1, h2, lvl});
    });
  }
  cancel(){ if (this.pending){ const r = this.pending; this.pending = null; this.id++; r(null); } }
}
const engine = new Engine();

/* ---------- renderer / scene (same arena as chess) ---------- */
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = .82;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x050c1c, 22, 46);
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose(); }
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
camera.position.set(0, 10.5, 10.2);
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, {enablePan:false, enableDamping:true, dampingFactor:.08, minDistance:8, maxDistance:34,
  minPolarAngle:.2, maxPolarAngle:1.28, rotateSpeed:.6, autoRotateSpeed:.7});
controls.target.set(0, 0, 0);

scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x120c06, .25));
const key = new THREE.DirectionalLight(0xfff1dc, 2.6);
key.position.set(4, 12, 6); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, {left:-7, right:7, top:7, bottom:-7, near:1, far:32});
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
scene.add(key);
const fill = new THREE.DirectionalLight(0x9fc0ff, .55); fill.position.set(-6, 5, -8); scene.add(fill);
for (const x of [-10, 10]){
  const s = new THREE.SpotLight(0x6aa2ff, 220, 40, .45, .6, 1.4);
  s.position.set(x, 11, -7); scene.add(s);
}
const warm = new THREE.PointLight(0xff8a2b, 30, 26, 1.6); warm.position.set(0, 3, 10); scene.add(warm);

/* ---------- textures ---------- */
function canvasTex(size, draw){
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function woodTex(base, streak, vertical){
  return canvasTex(256, x => {
    x.fillStyle = base; x.fillRect(0,0,256,256);
    for (let i=0;i<80;i++){
      x.strokeStyle = streak; x.globalAlpha = Math.random()*.16; x.lineWidth = Math.random()*3+.5;
      const o = Math.random()*256; x.beginPath();
      for (let k=0;k<=256;k+=8){ const w = o + Math.sin(k*.025+i)*4; vertical ? x.lineTo(w,k) : x.lineTo(k,w); }
      x.stroke();
    }
  });
}
function dotTex(){
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); const g = x.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(.35,'rgba(255,255,255,.7)'); g.addColorStop(1,'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(c);
}
const numTex = n => canvasTex(64, x => { x.fillStyle = '#f2c14e'; x.font = '700 26px Figtree, system-ui, sans-serif'; x.textAlign = 'left'; x.textBaseline = 'top'; x.fillText(String(n), 6, 5); });
// Orange tops are basketballs; Ivory tops carry his 2.0 PPG
const ballTex = canvasTex(256, (x, S) => {
  const g = x.createRadialGradient(S*.42, S*.38, 10, S/2, S/2, S*.55);
  g.addColorStop(0, '#ff9d4a'); g.addColorStop(1, '#d9620f'); x.fillStyle = g; x.fillRect(0, 0, S, S);
  x.globalAlpha = .18; x.fillStyle = '#7a3305';
  for (let i = 0; i < 900; i++){ x.beginPath(); x.arc(Math.random()*S, Math.random()*S, 1.4, 0, 7); x.fill(); }
  x.globalAlpha = 1; x.strokeStyle = '#2a1203'; x.lineWidth = 7; x.lineCap = 'round';
  x.beginPath(); x.moveTo(S/2, 0); x.lineTo(S/2, S); x.moveTo(0, S/2); x.lineTo(S, S/2); x.stroke();
  x.beginPath(); x.arc(-S*.18, S/2, S*.52, -1.1, 1.1); x.stroke();
  x.beginPath(); x.arc(S*1.18, S/2, S*.52, Math.PI-1.1, Math.PI+1.1); x.stroke();
});
const ppgDraw = (x, S) => {
  x.fillStyle = '#efe3cc'; x.fillRect(0, 0, S, S);
  x.strokeStyle = 'rgba(120,96,60,.35)'; x.lineWidth = 3;
  for (const r of [.47, .40]){ x.beginPath(); x.arc(S/2, S/2, S*r, 0, 7); x.stroke(); }
  x.fillStyle = '#183d88'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '400 92px "Bowlby One", "Arial Black", Impact, sans-serif'; x.fillText('2.0', S/2, S*.46);
  x.font = '800 30px Figtree, system-ui, sans-serif'; x.fillStyle = '#a34c0c'; x.fillText('PPG', S/2, S*.73);
};
const ppgTex = canvasTex(256, ppgDraw);
// the "2.0" uses the page's display font, which may still be loading: draw it again once it's in
if (document.fonts && document.fonts.ready) document.fonts.load('400 92px "Bowlby One"').then(() => {
  const c = ppgTex.image, x = c.getContext('2d'); ppgDraw(x, c.width); ppgTex.needsUpdate = true;
}).catch(() => {});
const DOT = dotTex();
const faceTex = new THREE.TextureLoader().load('../assets/face.jpg'); faceTex.colorSpace = THREE.SRGBColorSpace;

/* ---------- board ---------- */
const sqPos = s => { const [r, c] = CK.RC(s); return new THREE.Vector3(c - 3.5, 0, 3.5 - r); };
const tiles = [];
{
  const geo = new THREE.BoxGeometry(1, .2, 1);
  const light = [false, true].map(v => new THREE.MeshStandardMaterial({map:woodTex('#c99b5f','#6e4216',v), roughness:.5, envMapIntensity:.45}));
  const dark = [false, true].map(v => new THREE.MeshStandardMaterial({map:woodTex('#183d88','#081a3e',v), roughness:.42, envMapIntensity:.55}));
  const lg = new THREE.PlaneGeometry(.34, .34);
  for (let c=0;c<8;c++) for (let r=0;r<8;r++){
    const isDark = (c + r) % 2 === 0;
    const m = new THREE.Mesh(geo, (isDark ? dark : light)[(c*3+r)%2]);
    m.position.set(c-3.5, -.1, 3.5-r); m.receiveShadow = true;
    m.userData.sq = isDark ? CK.IDX(r, c) : -1;
    scene.add(m); tiles.push(m);
    if (isDark){
      // small square numbers, the same ones the move list uses
      const n = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({map:numTex(CK.num(CK.IDX(r, c))), transparent:true, opacity:.55, depthWrite:false}));
      n.rotation.x = -Math.PI/2; n.position.set(c-3.5-.31, .004, 3.5-r-.31); n.userData.label = true; scene.add(n);
    }
  }
  const frameMat = new THREE.MeshStandardMaterial({map:woodTex('#3e240b','#1a0e03',false), roughness:.38, envMapIntensity:.7});
  const goldMat = new THREE.MeshStandardMaterial({color:0xf2c14e, metalness:.85, roughness:.3});
  const bar = (w,d,x,z,mat,h=.36,y=-.12) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat); b.position.set(x,y,z); b.receiveShadow = b.castShadow = true; scene.add(b); };
  bar(9.3,.65,0,4.33,frameMat); bar(9.3,.65,0,-4.33,frameMat); bar(.65,8,4.33,0,frameMat); bar(.65,8,-4.33,0,frameMat);
  bar(8.12,.06,0,4.03,goldMat,.05,.04); bar(8.12,.06,0,-4.03,goldMat,.05,.04); bar(.06,8.12,4.03,0,goldMat,.05,.04); bar(.06,8.12,-4.03,0,goldMat,.05,.04);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({color:0x060d1d, roughness:.85, envMapIntensity:.2}));
  floor.rotation.x = -Math.PI/2; floor.position.y = -.31; floor.receiveShadow = true; scene.add(floor);
  const ring = new THREE.Mesh(new THREE.RingGeometry(6.6, 6.7, 96), new THREE.MeshBasicMaterial({color:0x2a4a86, transparent:true, opacity:.5}));
  ring.rotation.x = -Math.PI/2; ring.position.y = -.3; scene.add(ring);
}

/* ---------- pieces ---------- */
const MAT = {
  w: new THREE.MeshPhysicalMaterial({color:0xe8701c, roughness:.55, clearcoat:.25, clearcoatRoughness:.4, envMapIntensity:.8}),
  b: new THREE.MeshPhysicalMaterial({color:0xefe3cc, roughness:.36, clearcoat:.5, clearcoatRoughness:.2, envMapIntensity:.9}),
  topw: new THREE.MeshStandardMaterial({map:ballTex, roughness:.7}),
  topb: new THREE.MeshPhysicalMaterial({map:ppgTex, roughness:.36, clearcoat:.5, clearcoatRoughness:.2}),
  ridgew: new THREE.MeshStandardMaterial({color:0x2a1203, roughness:.6}),
  ridgeb: new THREE.MeshStandardMaterial({color:0xff8a2b, roughness:.4}),
  gold: new THREE.MeshStandardMaterial({color:0xf2c14e, metalness:.85, roughness:.25}),
  face: new THREE.MeshStandardMaterial({map:faceTex, roughness:.55}),
  contact: new THREE.MeshBasicMaterial({map:DOT, color:0x000000, transparent:true, opacity:.55, depthWrite:false})
};
const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 48);
const H = .17;   // one disc
const GEO = {
  disc: lathe([[0,0],[.385,0],[.405,.015],[.41,.05],[.41,.12],[.405,.155],[.385,.17],[.345,.17],[.33,.158],[0,.158]]),
  top: new THREE.CircleGeometry(.33, 48),
  ridge: new THREE.TorusGeometry(.412, .012, 8, 64),
  crownBand: new THREE.TorusGeometry(.25, .03, 10, 48),
  spike: new THREE.ConeGeometry(.045, .12, 12),
  medal: new THREE.CircleGeometry(.2, 40),
  contact: new THREE.PlaneGeometry(1.05, 1.05)
};
function mesh(geo, mat, x=0, y=0, z=0){ const m = new THREE.Mesh(geo, mat); m.position.set(x,y,z); m.castShadow = true; m.receiveShadow = true; return m; }
const innerOf = o => o.children[0];
let playerColor = 'w';

function disc(color, withTop){
  const g = new THREE.Group();
  g.add(mesh(GEO.disc, MAT[color]));
  for (const y of [.055, .115]){ const r = mesh(GEO.ridge, MAT['ridge'+color], 0, y, 0); r.rotation.x = Math.PI/2; g.add(r); }
  if (withTop){ const t = new THREE.Mesh(GEO.top, MAT['top'+color]); t.rotation.x = -Math.PI/2; t.position.y = .159; t.receiveShadow = true; g.add(t); }
  return g;
}
// the cap that turns a man into a king: a second disc with a gold crown around BDB's face
function kingCap(color){
  const cap = disc(color, false);
  const band = mesh(GEO.crownBand, MAT.gold, 0, .19, 0); band.rotation.x = Math.PI/2; cap.add(band);
  for (let k=0;k<8;k++){ const a = k*Math.PI/4; cap.add(mesh(GEO.spike, MAT.gold, Math.sin(a)*.25, .26, Math.cos(a)*.25)); }
  const face = new THREE.Mesh(GEO.medal, MAT.face); face.rotation.x = -Math.PI/2; face.position.y = .161; cap.add(face);
  return cap;
}
function makePiece(v, s){
  const color = v > 0 ? 'w' : 'b', king = Math.abs(v) === 2;
  const outer = new THREE.Group(), inner = new THREE.Group();
  outer.add(inner);
  inner.add(disc(color, true));
  if (king){ const cap = kingCap(color); cap.position.y = H; inner.add(cap); inner.userData.cap = cap; }
  const contact = new THREE.Mesh(GEO.contact, MAT.contact); contact.rotation.x = -Math.PI/2; contact.position.y = .003; contact.renderOrder = 1; outer.add(contact);
  inner.rotation.y = playerColor === 'w' ? 0 : Math.PI;    // the "2.0" and the face read the right way up for you
  outer.userData = {v, sq:s};
  outer.position.copy(sqPos(s));
  scene.add(outer);
  return outer;
}

/* ---------- markers ---------- */
const overlayGeo = new THREE.PlaneGeometry(1, 1);
function tileOverlay(color, opacity){
  const m = new THREE.Mesh(overlayGeo, new THREE.MeshBasicMaterial({color, transparent:true, opacity, depthWrite:false}));
  m.rotation.x = -Math.PI/2; m.position.y = .004; m.visible = false; m.renderOrder = 1; scene.add(m); return m;
}
const lastFrom = tileOverlay(0xf2c14e, .28), lastTo = tileOverlay(0xf2c14e, .38);
const hintFrom = tileOverlay(0x4ade80, .45), hintTo = tileOverlay(0x4ade80, .45);
const selRing = new THREE.Mesh(new THREE.RingGeometry(.44, .5, 48), new THREE.MeshBasicMaterial({color:0xf2c14e, transparent:true, opacity:.95, depthWrite:false}));
selRing.rotation.x = -Math.PI/2; selRing.position.y = .006; selRing.visible = false; scene.add(selRing);
const dotGeo = new THREE.CircleGeometry(.14, 32), stopGeo = new THREE.CircleGeometry(.09, 24), capGeo = new THREE.RingGeometry(.36, .46, 48);
const dotMat = new THREE.MeshBasicMaterial({color:0xf2c14e, transparent:true, opacity:.85, depthWrite:false});
const stopMat = new THREE.MeshBasicMaterial({color:0xff6b3d, transparent:true, opacity:.6, depthWrite:false});
const capMat = new THREE.MeshBasicMaterial({color:0xff6b3d, transparent:true, opacity:.9, depthWrite:false});
const mustMat = new THREE.MeshBasicMaterial({color:0xff6b3d, transparent:true, opacity:.9, depthWrite:false});
const targetGroup = new THREE.Group(); scene.add(targetGroup);
const mustGroup = new THREE.Group(); scene.add(mustGroup);

/* ---------- tiny animation kit ---------- */
const tweens = [];
const ease = {
  io: p => p<.5 ? 2*p*p : 1-Math.pow(-2*p+2,2)/2,
  out: p => 1-Math.pow(1-p,3),
  in: p => p*p*p,
  lin: p => p,
  back: p => { const c=1.70158, c3=c+1; return 1 + c3*Math.pow(p-1,3) + c*Math.pow(p-1,2); }
};
function tween(dur, fn, e = ease.io){
  dur *= animScale();
  if (REDUCED || dur <= 0){ fn(1, 1); return Promise.resolve(); }
  return new Promise(res => tweens.push({t:0, dur, fn, e, res}));
}
const wait = s => tween(s, ()=>{}, ease.lin);
const updaters = new Set();
let shakeAmt = 0, shakeDecay = 0;
function shake(a, d){ if (REDUCED) return; shakeAmt = Math.max(shakeAmt, a); shakeDecay = a / d; }

function glide(obj, to, arc = .3, dur = .42){
  const from = obj.position.clone();
  return tween(dur, p => { obj.position.lerpVectors(from, to, p); obj.position.y = from.y + (to.y-from.y)*p + Math.sin(Math.PI*p)*arc; });
}
function ownMaterials(obj){
  obj.traverse(m => { if (m.isMesh && !m.userData.own){ m.material = m.material.clone(); m.material.transparent = true; m.userData.own = true; } });
}
function fade(obj, dur, delay = 0){
  ownMaterials(obj);
  return wait(delay).then(()=>tween(dur, p => obj.traverse(m => { if (m.isMesh) m.material.opacity = 1-p; }), ease.lin));
}
function dispose(obj){
  scene.remove(obj);
  obj.traverse(m => { if (m.isMesh && m.userData.own) m.material.dispose(); });
}
function burst({pos, count = 40, color = 0xffffff, speed = 3, up = 2, gravity = 6, size = .14, life = 1, spread = 1, rise = 0, additive = true}){
  if (REDUCED) return;
  const g = new THREE.BufferGeometry();
  const P = new Float32Array(count*3), V = new Float32Array(count*3);
  for (let i=0;i<count;i++){
    P[i*3] = pos.x + (Math.random()-.5)*.2*spread; P[i*3+1] = pos.y + Math.random()*.2; P[i*3+2] = pos.z + (Math.random()-.5)*.2*spread;
    const a = Math.random()*Math.PI*2, s = speed*(.4+Math.random()*.8);
    V[i*3] = Math.cos(a)*s*spread; V[i*3+1] = up*(.3+Math.random()) + rise; V[i*3+2] = Math.sin(a)*s*spread;
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const m = new THREE.PointsMaterial({color, size, map:DOT, transparent:true, depthWrite:false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending});
  const pts = new THREE.Points(g, m); scene.add(pts);
  let t = 0;
  updaters.add(function u(dt){
    t += dt;
    for (let i=0;i<count;i++){
      V[i*3+1] -= gravity*dt; V[i*3] *= .985; V[i*3+2] *= .985;
      P[i*3] += V[i*3]*dt; P[i*3+1] += V[i*3+1]*dt; P[i*3+2] += V[i*3+2]*dt;
      if (P[i*3+1] < .02 && gravity > 0){ P[i*3+1] = .02; V[i*3+1] *= -.3; }
    }
    g.attributes.position.needsUpdate = true;
    m.opacity = Math.max(0, 1 - t/life);
    if (t >= life){ scene.remove(pts); g.dispose(); m.dispose(); updaters.delete(u); }
  });
}
const shardGeo = new THREE.TetrahedronGeometry(.08);
function shatter(victim, count = 26, power = 3){
  if (REDUCED) return;
  const base = victim.position.clone();
  const sm = MAT[victim.userData.v > 0 ? 'w' : 'b'].clone(); sm.transparent = true;
  const parts = [];
  for (let i=0;i<count;i++){
    const s = new THREE.Mesh(shardGeo, sm); s.castShadow = true;
    s.position.set(base.x + (Math.random()-.5)*.5, .05 + Math.random()*.25, base.z + (Math.random()-.5)*.5);
    s.scale.setScalar(.6 + Math.random()*1.1);
    const a = Math.random()*Math.PI*2, sp = power*(.4+Math.random());
    parts.push({s, v:new THREE.Vector3(Math.cos(a)*sp, 2+Math.random()*power*1.2, Math.sin(a)*sp), w:new THREE.Vector3(Math.random()*12, Math.random()*12, Math.random()*12)});
    scene.add(s);
  }
  let t = 0;
  updaters.add(function u(dt){
    t += dt;
    for (const p of parts){
      p.v.y -= 9.8*dt; p.s.position.addScaledVector(p.v, dt);
      p.s.rotation.x += p.w.x*dt; p.s.rotation.y += p.w.y*dt; p.s.rotation.z += p.w.z*dt;
      const onBoard = Math.abs(p.s.position.x) < 4.6 && Math.abs(p.s.position.z) < 4.6;
      const floorY = onBoard ? .05 : -.27;
      if (p.s.position.y < floorY){ p.s.position.y = floorY; p.v.y *= -.35; p.v.x *= .6; p.v.z *= .6; p.w.multiplyScalar(.6); }
    }
    sm.opacity = t < 1.1 ? 1 : Math.max(0, 1 - (t-1.1)/.6);
    if (t > 1.75){ parts.forEach(p => scene.remove(p.s)); sm.dispose(); updaters.delete(u); }
  });
}
function shockwave(pos, color, maxScale = 5, dur = .6){
  if (REDUCED) return;
  const r = new THREE.Mesh(new THREE.RingGeometry(.3, .42, 64), new THREE.MeshBasicMaterial({color, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide}));
  r.rotation.x = -Math.PI/2; r.position.set(pos.x, .03, pos.z); scene.add(r);
  tween(dur, p => { r.scale.setScalar(1 + p*maxScale); r.material.opacity = 1-p; }, ease.out).then(()=>{ scene.remove(r); r.geometry.dispose(); r.material.dispose(); });
}
function flash(pos, color, intensity = 60, dur = .35){
  if (REDUCED) return;
  const l = new THREE.PointLight(color, intensity, 9, 1.5); l.position.set(pos.x, 1.2, pos.z); scene.add(l);
  tween(dur, p => { l.intensity = intensity*(1-p); }, ease.out).then(()=>scene.remove(l));
}
function bolt(from, to){
  const pts = [from.clone()];
  for (let i=1;i<9;i++){ const p = from.clone().lerp(to, i/9); p.x += (Math.random()-.5)*.55; p.z += (Math.random()-.5)*.55; pts.push(p); }
  pts.push(to.clone());
  const path = new THREE.CurvePath();
  for (let i=0;i<pts.length-1;i++) path.add(new THREE.LineCurve3(pts[i], pts[i+1]));
  return new THREE.Mesh(new THREE.TubeGeometry(path, 60, .035, 5, false),
    new THREE.MeshBasicMaterial({color:0xcfe9ff, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false}));
}
function launch(V, dir){
  const v = new THREE.Vector3(dir.x*7, 7.5, dir.z*7), w = new THREE.Vector3(8 + Math.random()*6, Math.random()*4, 6);
  let t = 0;
  ownMaterials(V);
  updaters.add(function u(dt){
    t += dt; v.y -= 12*dt;
    V.position.addScaledVector(v, dt);
    V.rotation.x += w.x*dt; V.rotation.z += w.z*dt;
    if (t > .9) V.traverse(m => { if (m.isMesh) m.material.opacity = Math.max(0, 1-(t-.9)/.5); });
    if (t > 1.4){ dispose(V); updaters.delete(u); }
  });
  if (REDUCED) dispose(V);
}
function sink(V){
  const vi = innerOf(V);
  tween(.85, p => { vi.rotation.y += .5 + p*.8; V.position.y = -1.4*p*p; }, ease.lin).then(()=>dispose(V));
}
const whoName = who => who === 'you' ? 'You' : who === 'opp' && pvp ? pvp.oppName : 'BDB';
function banner(b, who){
  if (REDUCED){ post('event', `${whoName(who)} · ${b.name}`, null, who); return; }
  const d = document.createElement('div');
  d.className = 'kill' + (who !== 'you' ? ' bdb' : '');
  d.innerHTML = `${b.name}<small></small>`;
  d.querySelector('small').textContent = who === 'opp' ? `${whoName(who)} · ${b.sub}` : b.sub;
  stage.parentElement.appendChild(d); setTimeout(()=>d.remove(), 1300);
  post('event', `${whoName(who)} · ${b.name} · ${b.sub}`, null, who);
}

/* ---------- what happens to a jumped piece (changes with each hop of a combo) ---------- */
const HITS = [
  // stomp: flattened and shattered
  (V, at) => {
    const vi = innerOf(V);
    tween(.12, p => { vi.scale.set(1+.5*p, 1-.85*p, 1+.5*p); }, ease.out).then(()=>fade(V, .25).then(()=>dispose(V)));
    shatter(V, 22, 2.6); shockwave(at, 0xff8a2b, 4, .55);
    burst({pos:at.clone(), count:45, color:0xffe6a8, speed:3.5, up:2, life:.8}); flash(at, 0xffd38a, 55); shake(.16, .3);
  },
  // kicked off the court
  (V, at, dir) => {
    launch(V, dir);
    burst({pos:at.clone(), count:40, color:0xc89a5a, speed:3, up:1, gravity:4, size:.16, life:.8, additive:false});
    shockwave(at, 0xffffff, 3.5, .45); flash(at, 0xff8a2b, 60); shake(.2, .35);
  },
  // lightning from above
  (V, at) => {
    const top = at.clone().setY(7.5), hit = at.clone().setY(.2);
    if (!REDUCED){ const b = bolt(top, hit); scene.add(b); setTimeout(()=>{ scene.remove(b); b.geometry.dispose(); b.material.dispose(); }, 110); }
    dispose(V);
    burst({pos:hit, count:140, color:0x9fe0ff, speed:1.8, up:.6, gravity:-1.4, size:.12, life:1.2, spread:.9});
    shockwave(at, 0x7cc8ff, 4, .6); flash(at, 0x9fd4ff, 110, .2); shake(.18, .35);
  },
  // spun into the floor
  (V, at) => {
    sink(V);
    burst({pos:at.clone(), count:60, color:0xf2c14e, speed:3.5, up:2, life:.9});
    shockwave(at, 0xf2c14e, 4.5, .6); flash(at, 0xf2c14e, 70); shake(.2, .35);
  }
];

/* ---------- game state ---------- */
let game = new Game();
let level = LEVELS[3];
let pieces = new Map();
let busy = false, over = false, selected = null, targets = [], token = 0, splashUp = true;

function rebuildPieces(){
  for (const o of pieces.values()) dispose(o);
  pieces = new Map();
  game.b.forEach((v, s) => { if (v) pieces.set(s, makePiece(v, s)); });
}
function setOverlay(m, s){ if (s === null || s === undefined || s < 0){ m.visible = false; return; } const p = sqPos(s); m.position.x = p.x; m.position.z = p.z; m.visible = true; }
function refreshMarks(){
  const last = game.moves[game.moves.length-1];
  setOverlay(lastFrom, last ? last.from : null); setOverlay(lastTo, last ? last.to : null);
}
function refreshHud(){
  $('hLevel').textContent = pvp ? 'LIVE' : level.short; $('lvlBadge').textContent = pvp ? 'Online' : level.name;
  if (pvp){
    const db = $('drawBtn');
    db.disabled = over || busy || pvp.drawOffered || game.moves.length < 2;
    db.querySelector('span').textContent = pvp.drawOffered ? 'Offered' : 'Draw';
    $('resignBtn').disabled = over;
  }
  $('hMove').textContent = Math.floor(game.moves.length/2) + 1;
  $('youColor').textContent = CNAME[playerColor];
  $('youDisc').className = 'chk-' + playerColor;
  const opp = other(playerColor);
  const lostOpp = 12 - game.count(opp), lostYou = 12 - game.count(playerColor);
  const fill = (el, n, c) => { el.innerHTML = ''; for (let i=0;i<n;i++){ const d = document.createElement('i'); d.className = 'chk-' + c; el.appendChild(d); } };
  fill($('trayYou'), lostOpp, opp); fill($('trayBdb'), lostYou, playerColor);
  const diff = game.count(playerColor) - game.count(opp);
  $('advYou').textContent = diff > 0 ? '+' + diff : '';
  $('advBdb').textContent = diff < 0 ? '+' + (-diff) : '';
  $('undoBtn').disabled = busy || !!clock || !game.moves.length;
  $('undoBtn').title = clock ? 'No takebacks with the clock on' : '';
  const hintsOk = HINT_LEVELS.includes(level.key);
  const hb = $('hintBtn');
  hb.disabled = busy || over || game.color !== playerColor || !hintsOk;
  hb.lastChild.textContent = hintsOk ? 'Hint' : 'No hints';
  hb.title = hintsOk ? '' : `No hints on ${level.name}. BDB never got coaching either.`;
  // move list, Orange first
  const tb = $('moves'); tb.innerHTML = '';
  const h = game.moves;
  for (let i=0, n=1; i<h.length; n++, i+=2){
    const tr = document.createElement('tr');
    tr.innerHTML = '<td></td><td></td><td></td>';
    tr.children[0].textContent = n + '.'; tr.children[1].textContent = CK.note(h[i]); tr.children[2].textContent = h[i+1] ? CK.note(h[i+1]) : '';
    tb.appendChild(tr);
  }
  const lastTd = tb.lastElementChild && (tb.lastElementChild.children[2].textContent ? tb.lastElementChild.children[2] : tb.lastElementChild.children[1]);
  if (lastTd) lastTd.classList.add('last');
  $('movesEmpty').hidden = h.length > 0;
  const mp = $('paneMoves'); if (!mp.hidden) mp.scrollTop = mp.scrollHeight;
}
function setStatus(kind, text){
  const cy = $('cardYou'), cb = $('cardBdb');
  cy.classList.toggle('turn', kind === '' || kind === 'jump' || kind === 'scout');
  cy.classList.toggle('check', kind === 'jump');
  cb.classList.toggle('thinking', kind === 'think');
  cb.classList.toggle('turn', kind === 'think');
  $('statusText').textContent = kind === 'think' ? 'Waiting' : text;
  $('stateBdb').textContent = kind === 'think' ? (pvp ? 'Their move' : 'Thinking') : (kind === 'over' ? '' : 'Waiting');
}
function setEvalColors(){
  const bar = $('evalbar');
  bar.style.setProperty('--evbot', playerColor === 'w' ? '#e8701c' : '#efe3cc');
  bar.style.setProperty('--evtop', playerColor === 'w' ? '#efe3cc' : '#e8701c');
}
const WIN = 30000;
function updateEval(score, stm){
  const fill = $('evalFill'), top = $('evalTop'), bot = $('evalBot');
  if (score === null || score === undefined){ fill.style.height = '50%'; top.textContent = ''; bot.textContent = '0.0'; return; }
  const sc = score * (stm === playerColor ? 1 : -1);
  let pct, label;
  if (Math.abs(sc) > WIN - 200){ pct = sc > 0 ? 100 : 0; label = 'W' + Math.ceil((WIN - Math.abs(sc))/2); }
  else { pct = 50 + 50*(2/(1+Math.exp(-sc/180))-1); label = (Math.abs(sc)/100).toFixed(1); }
  fill.style.height = pct + '%';
  if (pct >= 50){ bot.textContent = label; top.textContent = ''; } else { top.textContent = label; bot.textContent = ''; }
}
const mustJumpNow = () => game.legal.length && game.legal[0].caps.length > 0;
function statusForTurn(){
  if (over) return;
  if (pvp && game.color !== playerColor){ clockStart(other(playerColor)); setStatus('think', 'Their move'); return; }
  if (game.color === playerColor && !splashUp) clockStart(playerColor);
  if (game.color === playerColor){ const j = mustJumpNow(); setStatus(j ? 'jump' : '', j ? 'You must jump' : 'Your move'); }
}

/* ---------- moving ---------- */
async function animateMove(mv, who){
  const A = pieces.get(mv.from);
  if (!A){ rebuildPieces(); refreshMarks(); return; }
  const victims = mv.caps.map(s => pieces.get(s));
  pieces.delete(mv.from); mv.caps.forEach(s => pieces.delete(s));
  pieces.set(mv.to, A); A.userData.sq = mv.to;
  innerOf(A).position.y = 0;
  const n = mv.caps.length;
  if (!n) await glide(A, sqPos(mv.to), .22, .38);
  else if (noFx()){
    post('event', `${whoName(who)} · ${n > 1 ? (COMBO[Math.min(n, 4)].name) : 'Jump'}`, null, who);
    victims.forEach(v => v && dispose(v)); A.position.copy(sqPos(mv.to));
  } else {
    banner(n > 1 ? COMBO[Math.min(n, 4)] : pick(JUMP1), who);
    const start = n > 1 ? Math.floor(Math.random()*HITS.length) : Math.floor(Math.random()*2);
    for (let i = 0; i < n; i++){
      const from = A.position.clone(), to = sqPos(mv.path[i]), V = victims[i];
      const at = sqPos(mv.caps[i]), dir = to.clone().sub(from).setY(0).normalize();
      const ai = innerOf(A);
      let hit = false;
      await tween(i ? .42 : .5, p => {
        A.position.lerpVectors(from, to, p); A.position.y = Math.sin(Math.PI*p)*1.15;
        ai.rotation.x = Math.sin(Math.PI*p) * .35 * (dir.z || 1);
        if (p > .62 && !hit){ hit = true; if (V) HITS[(start + i) % HITS.length](V, at, dir); }
      }, ease.io);
      ai.rotation.x = 0;
      await tween(.14, p => { ai.scale.set(1+.12*(1-p), 1-.2*(1-p), 1+.12*(1-p)); }, ease.out);
    }
    if (n > 1){ shockwave(sqPos(mv.to), 0xf2c14e, 6, .7); shake(.3, .5); }
  }
  A.position.copy(sqPos(mv.to));
  if (mv.crown) await crown(A, mv, who);
  refreshMarks();
}
async function crown(A, mv, who){
  const color = mv.piece > 0 ? 'w' : 'b', at = sqPos(mv.to), inner = innerOf(A);
  A.userData.v = mv.piece * 2;
  const cap = kingCap(color); inner.add(cap); inner.userData.cap = cap;
  if (noFx()){ cap.position.y = H; post('event', `${whoName(who)} · KINGED`, null, who); return; }
  banner({name:'KINGED', sub:'Crowned'}, who);
  cap.position.y = 3.2;
  await tween(.45, p => { cap.position.y = H + (3.2 - H) * (1 - p); cap.rotation.y = (1 - p) * 4; }, ease.in);
  burst({pos:at.clone().setY(.4), count:90, color:0xf2c14e, speed:2.5, up:3, life:1.1});
  shockwave(at, 0xf2c14e, 3, .5); flash(at, 0xf2c14e, 90, .6); shake(.14, .3);
  await tween(.2, p => { inner.scale.set(1+.15*(1-p), 1-.22*(1-p), 1+.15*(1-p)); }, ease.out);
}
let evalState = 0;
function engineCall(score){
  if (score === null || score === undefined) return null;
  if (Math.abs(score) > WIN - 200){
    const n = Math.ceil((WIN - Math.abs(score))/2);
    if (score > 0) return n <= 1 ? pick(L.winOne) : pick(L.winFor)(n);
    return pick(L.winAgainst)(n);
  }
  // score is from BDB's side (he was to move). Only call it when it crosses a big line.
  if (score >= 250 && evalState !== 1){ evalState = 1; return pick(L.crushing); }
  if (score <= -250 && evalState !== -1){ evalState = -1; return pick(L.losing); }
  if (Math.abs(score) < 120) evalState = 0;
  return null;
}
function talkAfter(mv, who, score){
  const you = who === 'you', n = mv.caps.length;
  if (game.over) return;
  if (pvp){
    const o = pvp.oppName;
    if (n) return sayThen(pick(you ? L.pvpYouJump : L.pvpOppJump)(o, n));
    if (settings.talk === 'quiet') return;
    if (mv.crown) return sayText(pick(L.pvpCrown)(you ? 'You' : o));
    if (Math.random() < (settings.talk === 'nonstop' ? .55 : .2)) roast();
    return;
  }
  const call = you ? null : engineCall(score);
  if (n) return sayThen(n > 1 ? pick(you ? L.youMulti : L.heMulti)(n) : pick(you ? L.youJump : L.heJumps), call || undefined);
  if (call) return sayText(call);
  if (mv.crown) return say(you ? L.crownYou : L.crownHim);
  if (settings.talk === 'quiet') return;
  const odds = settings.talk === 'nonstop' ? (you ? .6 : 1) : (you ? .18 : .45);
  if (Math.random() < odds) roast();
}
function checkEnd(){
  const r = game.result;
  if (!r) return false;
  const o = pvp && pvp.oppName;
  if (r.type === 'win'){
    const youWon = r.winner === playerColor;
    const eyebrow = r.why === 'wiped' ? 'Wiped out' : 'Out of moves';
    finish(eyebrow, youWon ? (o ? `You beat ${o}` : 'You beat BDB') : (o ? `${o} wins` : 'BDB got you'),
      o ? pick(youWon ? L.pvpWin : L.pvpLose)(o) : pick(youWon ? L.win : L.lose), youWon, 1400);
  } else {
    finish(r.why === 'repetition' ? 'Draw by repetition' : 'Draw, 40 moves without a jump', 'Nobody wins', o ? pick(L.pvpDraw)(o) : pick(L.draw), false, 1400);
  }
  return true;
}
// one place that ends every game: out of moves, draw, time, resign, opponent leaving
function finish(eyebrow, title, line, confetti, delay = 900){
  over = true; busy = false; clearSelection(); clockStop(false);
  if (confetti && !noFx()){
    for (let i=0;i<5;i++) setTimeout(()=>burst({pos:new THREE.Vector3((Math.random()-.5)*6, 1, (Math.random()-.5)*6), count:80, color:pick([0xf2c14e,0xff8a2b,0xffffff,0x6aa2ff]), speed:4, up:6, life:1.6}), i*220);
  }
  post('sys', `${eyebrow} · ${title}`);
  sayText(line);
  setStatus('over', eyebrow);
  $('endEyebrow').textContent = eyebrow; $('endTitle').textContent = title; $('endLine').textContent = line;
  if (pvp){ pvp.rematch = null; online.setStatus('idle'); }
  paintEnd();
  setTimeout(()=>{ if (over) $('end').hidden = false; }, REDUCED ? 0 : delay);
  refreshHud();
}
async function playerMove(mv){
  mv = game.play(mv);
  clockStop(true);
  if (pvp){
    online.send('move', {ply:game.moves.length, from:mv.from, path:mv.path, clock: clock ? {w:Math.round(clock.w), b:Math.round(clock.b)} : null});
    if (pvp.drawOffered) pvp.drawOffered = false;
  }
  clearSelection(); busy = true; refreshHud();
  const tok = token;
  await animateMove(mv, 'you');
  if (tok !== token) return;
  talkAfter(mv, 'you');
  if (pvp){ busy = false; refreshHud(); if (checkEnd()) return; statusForTurn(); drainRemote(); return; }
  refreshHud();
  if (checkEnd()) return;
  bdbMove();
}

/* ---------- online match ---------- */
let pvp = null;            // {mid, oppName, tc, drawOffered, rematch}
const remoteQ = [];
const cleanPath = p => Array.isArray(p) && p.length >= 1 && p.length <= 12 && p.every(s => Number.isInteger(s) && s >= 0 && s < 32) ? p : null;
function onRemoteMove(d){
  if (!d || !Number.isInteger(d.from) || !cleanPath(d.path)) return;
  remoteQ.push(d); drainRemote();
}
async function drainRemote(){
  if (!pvp || busy || over || !remoteQ.length) return;
  const d = remoteQ.shift();
  if (d.ply !== game.moves.length + 1 || game.color === playerColor){ online.send('sync-req', {}); return; }
  const legal = game.find(d.from, d.path);
  if (!legal){ online.send('sync-req', {}); return; }
  const mv = game.play(legal);
  clockStop(false);
  if (clock && d.clock && Number.isFinite(d.clock[mv.color])) clock[mv.color] = Math.max(0, d.clock[mv.color]);
  busy = true; refreshHud();
  const tok = token;
  await animateMove(mv, 'opp');
  if (tok !== token) return;
  talkAfter(mv, 'opp');
  busy = false; refreshHud();
  if (checkEnd()) return;
  statusForTurn();
  drainRemote();
}
const moveList = () => game.moves.map(m => [m.from, ...m.path]);
function adoptMoves(list, clk){
  const g = new Game();
  for (const a of list){
    if (!Array.isArray(a) || !Number.isInteger(a[0]) || !cleanPath(a.slice(1))) return;
    const m = g.find(a[0], a.slice(1)); if (!m) return;
    g.play(m);
  }
  token++; remoteQ.length = 0;
  game = g; busy = false;
  if (clock && clk){ clock.w = clk.w; clock.b = clk.b; clock.run = null; }
  clearSelection(); rebuildPieces(); refreshMarks(); refreshHud();
  if (!checkEnd()) statusForTurn();
}
function onRemote(t, d){
  if (!pvp) return;
  const o = pvp.oppName;
  switch (t){
    case 'move': onRemoteMove(d); break;
    case 'chat': {
      const text = String(d.text || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 140);
      if (text) post('opp', text, `${o} · ${moveTag()}`, o);
      break;
    }
    case 'sync-req': online.send('sync', {moves:moveList(), clock: clock ? {w:Math.round(clock.w), b:Math.round(clock.b)} : null}); break;
    case 'sync': if (Array.isArray(d.moves) && d.moves.length >= game.moves.length) adoptMoves(d.moves.slice(0, 600), d.clock); break;
    case 'resign': if (!over) finish('Resigned', `You beat ${o}`, `${o} resigned. Didn't even make it to the final buzzer.`, true); break;
    case 'leave': if (!over) finish('Opponent left', `You beat ${o}`, `${o} left the game. BDB calls that a forfeit. He'd know.`, true); else { post('sys', `${o} left`); pvp.gone = true; paintEnd(); } break;
    case 'flag': if (!over){ if (clock) clock[other(playerColor)] = 0; drawClocks(); finish('Out of time', `You beat ${o} on time`, `${o} ran out of time. Clock-watching rated 100? Not today.`, true); } break;
    case 'flag-claim': if (!over && clock){ clockStop(false); const left = clock[playerColor]; if (left < 1500){ clock[playerColor] = 0; drawClocks(); finish('Out of time', `${o} wins on time`, pick(L.flagYou), false); } else online.send('sync', {moves:moveList(), clock:{w:Math.round(clock.w), b:Math.round(clock.b)}}); } break;
    case 'draw-offer':
      if (over) break;
      post('sys', `${o} offered a draw`);
      online.toast({title:`${o} offers a draw`, sub:'Take the split, or keep playing.', timeout:20000, actions:[
        {label:'Accept draw', primary:true, fn:() => { if (over) return; online.send('draw-yes', {}); finish('Draw agreed', 'Nobody wins', pick(L.pvpDraw)(o)); }},
        {label:'Keep playing', fn:() => { online.send('draw-no', {}); post('sys', 'You declined the draw'); }}
      ], onTimeout:() => online.send('draw-no', {})});
      break;
    case 'draw-yes': if (!over && pvp.drawOffered) finish('Draw agreed', 'Nobody wins', pick(L.pvpDraw)(o)); break;
    case 'draw-no': pvp.drawOffered = false; post('sys', `${o} wants to keep playing`); refreshHud(); break;
    case 'rematch':
      if (!over) break;
      if (pvp.rematch === 'sent'){ online.acceptRematch(); break; }
      pvp.rematch = 'got'; paintEnd();
      post('sys', `${o} wants a rematch`);
      online.toast({title:`${o} wants a rematch`, sub:'Colours swap.', timeout:30000, actions:[
        {label:'Run it back', primary:true, fn:() => { if (pvp && over) online.acceptRematch(); }},
        {label:'No thanks', fn:() => {}}
      ]});
      break;
  }
}
function oppLeft(){
  if (!pvp) return;
  const o = pvp.oppName;
  pvp.gone = true;
  if (!over) finish('Opponent left', `You beat ${o}`, `${o} disconnected. BDB calls that a forfeit. He'd know.`, true);
  else { post('sys', `${o} left`); paintEnd(); }
}
function startMatch({mid, myColor, tc, oppName}){
  token++; engine.cancel(); remoteQ.length = 0;
  pvp = {mid, oppName, tc, drawOffered:false, rematch:null, gone:false};
  playerColor = myColor;
  game = new Game(); over = false; busy = false; evalState = 0;
  currentTc = tc; resetClock(tc);
  splashUp = false; controls.autoRotate = false;
  const s = $('splash'); if (!s.hidden){ s.classList.add('gone'); setTimeout(()=>{ s.hidden = true; }, REDUCED ? 0 : 450); }
  $('end').hidden = true; $('settings').hidden = true;
  clearSelection(); setOverlay(hintFrom, null); setOverlay(hintTo, null);
  rebuildPieces(); refreshMarks(); applyMode(); refreshHud(); setEvalColors(); updateEval(null);
  post('sys', `Online match · You vs ${oppName} · You're ${CNAME[myColor]}` + (clock ? ` · ${tcOf(tc).name}` : ''));
  sayText(pick(L.pvpStart)(oppName));
  statusForTurn();
  flyTo(VIEW(playerColor));
}
function exitPvp(){
  if (!pvp) return;
  if (!over) online.send('resign', {});
  online.leaveMatch();
  pvp = null; remoteQ.length = 0;
  applyMode();
}
function applyMode(){
  const on = !!pvp;
  $('oppName').textContent = on ? pvp.oppName : 'BDB';
  $('av').className = 'pav ' + (on ? 'opp' : 'bdb');
  $('oppIni').textContent = on ? initials(pvp.oppName) : '';
  $('lvlBadge').textContent = on ? 'Online' : level.name;
  $('ppgBadge').hidden = on;
  speechEl.classList.toggle('announcer', on);
  for (const id of ['undoBtn','hintBtn']) $(id).hidden = on;
  for (const id of ['drawBtn','resignBtn']) $(id).hidden = !on;
  $('newBtn').querySelector('span').textContent = on ? 'Lobby' : 'New';
  $('levelPill').firstChild.textContent = on ? 'Match ' : 'Level ';
  $('chatForm').hidden = !on;
  $('setNew').hidden = on;
  for (const id of ['evalbar','evalTop','evalBot']) $(id).hidden = on || !settings.evalbar;
  paintChips();
  paintEnd();
}
function paintEnd(){
  const again = $('againBtn'), lvl = $('lvlBtn');
  if (!pvp){ again.textContent = 'Run it back'; again.disabled = false; lvl.textContent = 'Change level'; return; }
  lvl.textContent = 'Back to lobby';
  again.disabled = pvp.gone || pvp.rematch === 'sent';
  again.textContent = pvp.gone ? 'Opponent left' : pvp.rematch === 'sent' ? 'Waiting…' : pvp.rematch === 'got' ? 'Accept rematch' : 'Rematch';
}
function armed(btn, label, fn){
  if (btn.classList.contains('armed')){ btn.classList.remove('armed'); btn.querySelector('span').textContent = btn.dataset.label; fn(); return; }
  btn.dataset.label = btn.querySelector('span').textContent;
  btn.classList.add('armed'); btn.querySelector('span').textContent = label;
  setTimeout(()=>{ if (btn.classList.contains('armed')){ btn.classList.remove('armed'); btn.querySelector('span').textContent = btn.dataset.label; } }, 3000);
}
const fallbackMove = () => { const ms = game.legal.slice().sort((a, b) => b.caps.length - a.caps.length); return ms[0] && ms[0].caps.length ? ms[0] : ms[Math.floor(Math.random()*ms.length)]; };
async function bdbMove(){
  const tok = token;
  busy = true; refreshHud();
  setStatus('think', 'BDB is thinking');
  if (settings.talk !== 'quiet' && Math.random() < (settings.talk === 'nonstop' ? .6 : .3)) say(L.think);
  const started = performance.now();
  clockStart(other(playerColor));
  const lvl = {...level.ai};
  if (clock && lvl.ms) lvl.ms = Math.round(Math.max(150, Math.min(lvl.ms, clock[other(playerColor)]/30 + clock.inc*.7)));
  const res = await engine.best(game, lvl);
  if (tok !== token) return;
  clockStop(true);
  const elapsed = performance.now() - started;
  if (!clock && elapsed < 500) await wait((500 - elapsed)/1000);
  if (tok !== token) return;
  const score = res ? res.score : null;
  if (score !== null && score !== undefined) updateEval(score, game.color);
  const pickMv = res && res.idx >= 0 && game.legal[res.idx] ? game.legal[res.idx] : fallbackMove();
  if (!pickMv) return;
  const mv = game.play(pickMv);
  await animateMove(mv, 'bdb');
  if (tok !== token) return;
  talkAfter(mv, 'bdb', score);
  busy = false; refreshHud();
  if (checkEnd()) return;
  statusForTurn();
}

/* ---------- selection / input ---------- */
function clearSelection(){
  if (selected !== null){ const p = pieces.get(selected); if (p) tween(.15, t => { innerOf(p).position.y = .2*(1-t); }, ease.out); }
  selected = null; targets = []; selRing.visible = false;
  while (targetGroup.children.length) targetGroup.remove(targetGroup.children[0]);
  while (mustGroup.children.length) mustGroup.remove(mustGroup.children[0]);
}
function marker(geo, mat, s, y = .008){
  const d = new THREE.Mesh(geo, mat); d.rotation.x = -Math.PI/2; const p = sqPos(s); d.position.set(p.x, y, p.z); d.renderOrder = 2; d.userData.target = s; return d;
}
function select(s){
  clearSelection();
  selected = s; targets = game.legal.filter(m => m.from === s);
  const p = pieces.get(s);
  if (p) tween(.18, t => { innerOf(p).position.y = .2*t; }, ease.out);
  setOverlay(selRing, s);
  if (!settings.legal) return;
  const finals = new Set(), stops = new Set();
  for (const m of targets){ finals.add(m.to); m.path.slice(0, -1).forEach(x => stops.add(x)); }
  for (const t of finals){ const jump = targets.some(m => m.to === t && m.caps.length); targetGroup.add(marker(jump ? capGeo : dotGeo, jump ? capMat : dotMat, t)); }
  for (const t of stops) if (!finals.has(t)) targetGroup.add(marker(stopGeo, stopMat, t));
}
// flash the pieces that have a jump, when you try to move something else
function showMustJump(){
  while (mustGroup.children.length) mustGroup.remove(mustGroup.children[0]);
  const froms = new Set(game.legal.map(m => m.from));
  for (const s of froms) mustGroup.add(marker(new THREE.RingGeometry(.44, .52, 48), mustMat, s, .007));
  const id = ++mustId; setTimeout(()=>{ if (id === mustId) while (mustGroup.children.length) mustGroup.remove(mustGroup.children[0]); }, 2200);
}
let mustId = 0;
function onSquare(s){
  if (splashUp || busy || over || game.color !== playerColor) return;
  setOverlay(hintFrom, null); setOverlay(hintTo, null);
  if (selected !== null){
    // a landing square: if two jumps end on the same square, take the bigger one
    const ms = targets.filter(m => m.to === s).sort((a, b) => b.caps.length - a.caps.length);
    if (ms.length) return playerMove(ms[0]);
  }
  const v = game.b[s];
  if (v && (v > 0) === (playerColor === 'w')){
    if (selected === s){ clearSelection(); return; }
    if (!game.legal.some(m => m.from === s)){
      clearSelection();
      const p = pieces.get(s);
      if (p) tween(.3, t => { innerOf(p).rotation.z = Math.sin(t*Math.PI*4)*.12*(1-t); }, ease.lin);
      if (mustJumpNow()){ showMustJump(); say(L.mustJump); }
      else say(L.stuck);
      return;
    }
    select(s); return;
  }
  if (selected !== null){
    const p = pieces.get(selected);
    if (p) tween(.3, t => { innerOf(p).rotation.z = Math.sin(t*Math.PI*4)*.12*(1-t); }, ease.lin);
    if (Math.random() < .6) say(L.bad);
    clearSelection();
  }
}
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
let down = null;
function squareAt(e){
  const r = renderer.domElement.getBoundingClientRect();
  ptr.set(((e.clientX-r.left)/r.width)*2-1, -((e.clientY-r.top)/r.height)*2+1);
  ray.setFromCamera(ptr, camera);
  for (const h of ray.intersectObjects([...tiles, ...pieces.values()], true)){
    let o = h.object;
    while (o && !(o.userData && Number.isInteger(o.userData.sq))) o = o.parent;
    if (o) return o.userData.sq >= 0 ? o.userData.sq : null;
  }
  return null;
}
// A press that starts on one of your pieces, or on a square you can move to, never turns the camera.
renderer.domElement.addEventListener('pointerdown', e => {
  down = {x:e.clientX, y:e.clientY};
  if (flying || splashUp) return;
  const s = squareAt(e), v = s === null ? 0 : game.b[s];
  const mine = v && (v > 0) === (playerColor === 'w') && game.color === playerColor;
  const target = selected !== null && targets.some(m => m.to === s);
  controls.enabled = !(mine || target);
}, {capture:true});
const releaseCam = () => { if (!flying) controls.enabled = true; };
window.addEventListener('pointerup', releaseCam); window.addEventListener('pointercancel', releaseCam);
renderer.domElement.addEventListener('pointerup', e => {
  if (!down) return;
  const moved = Math.hypot(e.clientX-down.x, e.clientY-down.y); down = null;
  if (moved > 8) return;
  const s = squareAt(e);
  if (s !== null) onSquare(s);
});

/* ---------- camera ---------- */
const FIT_PTS = [];
for (const x of [-4.68, 4.68]) for (const z of [-4.68, 4.68]) for (const y of [-.3, .07]) FIT_PTS.push(new THREE.Vector3(x, y, z));
for (const x of [-3.5, 3.5]) for (const z of [-3.5, 3.5]) FIT_PTS.push(new THREE.Vector3(x, .5, z));
const fitCam = new THREE.PerspectiveCamera();
function fitDistance(dir){
  fitCam.copy(camera); fitCam.updateProjectionMatrix();
  let lo = 6, hi = 40;
  for (let i=0;i<22;i++){
    const d = (lo+hi)/2;
    fitCam.position.copy(dir).multiplyScalar(d); fitCam.lookAt(0,0,0); fitCam.updateMatrixWorld();
    const ok = FIT_PTS.every(c => { const p = c.clone().project(fitCam); return Math.abs(p.x) < .9 && p.y < .74 && p.y > -.72; });
    if (ok) hi = d; else lo = d;
  }
  return hi;
}
// Orange's home rows are nearest +z
const VIEW = c => { const tall = camera.aspect < .85; const dir = new THREE.Vector3(0, tall ? 13 : 10.5, (c === 'w' ? 1 : -1) * (tall ? 6.2 : 10.2)).normalize(); return dir.multiplyScalar(fitDistance(dir)); };
let flying = false;
function flyTo(pos, dur = 1.1){
  const from = camera.position.clone();
  flying = true; controls.enabled = false; controls.autoRotate = false;
  return tween(dur, p => { camera.position.lerpVectors(from, pos, p); camera.lookAt(0,0,0); }, ease.io).then(()=>{ flying = false; controls.enabled = true; });
}

/* ---------- game lifecycle ---------- */
function newGame(){
  exitPvp(); online.setStatus('bdb');
  token++; engine.cancel();
  game = new Game(); over = false; busy = false; evalState = 0;
  currentTc = settings.tc; resetClock();
  $('end').hidden = true;
  clearSelection(); setOverlay(hintFrom, null); setOverlay(hintTo, null);
  rebuildPieces(); refreshMarks(); refreshHud();
  setEvalColors(); updateEval(null);
  post('sys', `New game · You're ${CNAME[playerColor]} · BDB on ${level.name}` + (clock ? ` · ${tcOf(settings.tc).name}` : ''));
  say(L.start);
  if (playerColor === 'b'){ setTimeout(()=>{ if (!over && game.color !== playerColor) bdbMove(); }, 700); setStatus('think', 'BDB is thinking'); }
  else statusForTurn();
}
function undo(){
  if (pvp || busy || clock || !game.moves.length) return;
  token++; engine.cancel();
  game.undo();
  while (game.color !== playerColor && game.moves.length) game.undo();
  over = false; $('end').hidden = true;
  clearSelection(); rebuildPieces(); refreshMarks(); refreshHud();
  post('sys', 'Takeback'); say(L.undo);
  if (game.color !== playerColor) bdbMove(); else statusForTurn();
}
async function hint(){
  if (pvp || busy || over || game.color !== playerColor || !HINT_LEVELS.includes(level.key)) return;
  busy = true; refreshHud(); setStatus('scout', 'Scout looking');
  const tok = token;
  const res = await engine.best(game, {ms:700});
  if (tok !== token) return;
  if (res && res.score !== null && res.score !== undefined) updateEval(res.score, game.color);
  busy = false; refreshHud(); statusForTurn();
  const m = res && game.legal[res.idx] || fallbackMove();
  if (!m) return;
  say(L.hint);
  select(m.from);
  setOverlay(hintFrom, m.from); setOverlay(hintTo, m.to);
}
{ const nb = $('newBtn'); const t = nb.lastChild; const sp = document.createElement('span'); sp.textContent = t.textContent.trim(); nb.replaceChild(sp, t); }
$('newBtn').onclick = () => {
  if (!pvp) return newGame();
  if (over){ online.openLobby(); return; }
  armed($('newBtn'), 'Resign?', () => { exitPvp(); showSplash(); online.openLobby(); });
};
$('againBtn').onclick = () => {
  if (!pvp) return newGame();
  if (pvp.gone) return;
  if (pvp.rematch === 'got'){ online.acceptRematch(); return; }
  pvp.rematch = 'sent'; online.offerRematch(); post('sys', 'Rematch offered'); paintEnd();
};
$('resignBtn').onclick = () => {
  if (!pvp || over) return;
  armed($('resignBtn'), 'Sure?', () => { online.send('resign', {}); finish('Resigned', `${pvp.oppName} wins`, 'You resigned. BDB respects it. He has been cut before too.', false); });
};
$('drawBtn').onclick = () => {
  if (!pvp || over || pvp.drawOffered) return;
  pvp.drawOffered = true; online.send('draw-offer', {}); post('sys', 'You offered a draw'); refreshHud();
};
$('playFriend').onclick = () => online.openLobby();
$('chatForm').addEventListener('submit', e => {
  e.preventDefault();
  const inp = $('chatIn'), text = inp.value.trim().slice(0, 140);
  if (!text || !pvp) return;
  online.send('chat', {text}); post('you', text, 'You · ' + moveTag()); inp.value = '';
});
$('undoBtn').onclick = undo;
$('hintBtn').onclick = hint;
$('viewBtn').onclick = () => { if (!flying) flyTo(VIEW(playerColor), .8); };
$('lvlBtn').onclick = () => {
  $('end').hidden = true;
  if (pvp){ exitPvp(); showSplash(); online.openLobby(); return; }
  showSplash();
};
$('levelPill').onclick = () => { if (pvp) online.openLobby(); else showSplash(); };
const TAUNTS = [
  {t:'2.0 points per game?', r:["It was 2.0 in a good year, thank you.","Points are a social construct.","Quality over quantity. Mostly neither."]},
  {t:'King me.', r:["Nobody's kinging anybody. I'm the king around here.","You can't get kinged. You can barely get hired."]},
  {t:'Florida called.', r:["Tell them I'm on break. Then busy.","Florida doesn't call. I checked. Constantly."]},
  {t:"You're washed.", r:["Washed? I was never dry.","I'm not washed. I'm on a different schedule."]},
  {t:'Jump this.', r:["I've been jumped before. Tryouts. Every year.","Jumping is my best skill. Ask my vertical. Actually don't."]},
  {t:'Clock in, BDB.', r:["Already did. Twice. By accident.","Clock-watching rated 100. I'm on it."]},
  {t:'GG, easy.', r:["Easy for you. I've got a shift after this.","Don't GG yet. My engine's still thinking. I'm not."]},
  {t:'Resign.', r:["BDB doesn't resign. BDB gets cut. Different thing.","I don't quit. I get released."]}
];
const PVP_TAUNTS = ['You play like BDB.', 'Clock’s ticking.', 'King me.', 'Is that your best?', 'Lucky.', 'GG', 'Rematch?', 'BDB would’ve seen that jump.'];
const chipsEl = $('chips');
let chipLock = 0;
function paintChips(){
  chipsEl.innerHTML = '';
  for (const tt of (pvp ? PVP_TAUNTS.map(t => ({t})) : TAUNTS)){
    const b = document.createElement('button'); b.type = 'button'; b.textContent = tt.t;
    b.onclick = () => {
      if (Date.now() < chipLock) return;
      chipLock = Date.now() + (pvp ? 1200 : 900);
      post('you', tt.t, 'You · ' + moveTag());
      if (pvp){ online.send('chat', {text:tt.t}); return; }
      chipsEl.querySelectorAll('button').forEach(x => x.disabled = true);
      setTimeout(()=>{ sayText(pick(tt.r)); chipsEl.querySelectorAll('button').forEach(x => x.disabled = false); }, REDUCED ? 0 : 800);
    };
    chipsEl.appendChild(b);
  }
}
paintChips();
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
  $('paneTalk').hidden = b.dataset.tab !== 'talk'; $('paneMoves').hidden = b.dataset.tab !== 'moves';
  const pane = b.dataset.tab === 'talk' ? $('paneTalk') : $('paneMoves'); pane.scrollTop = pane.scrollHeight;
});
$('chatBtn').onclick = () => $('rail').classList.toggle('open');
$('grab').onclick = () => $('rail').classList.remove('open');
$('speech').onclick = () => { if (matchMedia('(max-width:900px)').matches) $('rail').classList.add('open'); };

/* ---------- title screen ---------- */
let sideChoice = store.get('ck-side') || 'w';
level = LEVELS.find(l => l.key === store.get('ck-level')) || LEVELS[2];
const lvlSeg = $('lvlSeg');
for (const l of LEVELS){
  const b = document.createElement('button'); b.type = 'button'; b.textContent = l.name; b.dataset.key = l.key;
  b.onclick = () => { level = l; store.set('ck-level', l.key); paintSplash(); };
  lvlSeg.appendChild(b);
}
$('sideSeg').querySelectorAll('button').forEach(b => b.onclick = () => { sideChoice = b.dataset.side; store.set('ck-side', sideChoice); paintSplash(); });
function paintSplash(){
  lvlSeg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.key === level.key));
  $('sideSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.side === sideChoice));
  $('lvlNote').textContent = level.note;
  if (typeof paintSettings === 'function') paintSettings();
}
function showSplash(){
  exitPvp(); online.setStatus('idle');
  splashUp = true; token++; engine.cancel(); busy = false; clockStop(false);
  const s = $('splash'); s.hidden = false; s.classList.remove('gone');
  controls.autoRotate = !REDUCED; paintSplash();
}
$('play').onclick = () => {
  splashUp = false;
  const s = $('splash'); s.classList.add('gone'); setTimeout(()=>{ s.hidden = true; }, REDUCED ? 0 : 450);
  playerColor = sideChoice === 'r' ? (Math.random() < .5 ? 'w' : 'b') : sideChoice;
  controls.autoRotate = false;
  newGame();
  flyTo(VIEW(playerColor));
};
document.addEventListener('keydown', e => {
  if (!$('splash').hidden && e.key === 'Enter' && $('online').hidden && $('settings').hidden && document.activeElement.tagName !== 'INPUT'){ $('play').click(); }
  if (e.key === 'Escape') clearSelection();
});

/* ---------- clocks ---------- */
let clock = null; // {w, b, inc, run, last} in ms
function resetClock(k){
  const tc = tcOf(k || settings.tc);
  clock = tc.base ? {w:tc.base*1000, b:tc.base*1000, inc:tc.inc*1000, run:null, last:0} : null;
  $('clockYou').hidden = $('clockBdb').hidden = !clock;
  drawClocks();
}
function clockStart(c){ if (!clock || over) return; clockStop(false); clock.run = c; clock.last = performance.now(); drawClocks(); }
function clockStop(addInc){
  if (!clock || !clock.run) return;
  clock[clock.run] -= performance.now() - clock.last;
  if (addInc && clock[clock.run] > 0) clock[clock.run] += clock.inc;
  clock.run = null; drawClocks();
}
function fmtClock(ms){
  ms = Math.max(0, ms);
  if (ms < 10000) return (ms/1000).toFixed(1);
  const s = Math.ceil(ms/1000); return Math.floor(s/60) + ':' + String(s%60).padStart(2,'0');
}
function drawClocks(){
  if (!clock) return;
  const now = performance.now();
  for (const c of ['w','b']){
    let ms = clock[c]; if (clock.run === c) ms -= now - clock.last;
    const el = c === playerColor ? $('clockYou') : $('clockBdb');
    const t = fmtClock(ms); if (el.textContent !== t) el.textContent = t;
    el.classList.toggle('run', clock.run === c); el.classList.toggle('low', ms < 20000);
    const grace = pvp && c !== playerColor ? -2500 : 0;
    if (ms <= grace && clock.run === c && !over) flag(c);
  }
}
function flag(c){
  if (pvp){
    clock[c] = 0; clock.run = null; drawClocks();
    const o = pvp.oppName;
    if (c === playerColor){ online.send('flag', {}); finish('Out of time', `${o} wins on time`, pick(L.flagYou), false); }
    else { online.send('flag-claim', {}); finish('Out of time', `You beat ${o} on time`, `${o} ran out of time. Clock-watching rated 100? Not today.`, true); }
    return;
  }
  clock[c] = 0; clock.run = null; drawClocks();
  token++; engine.cancel();
  const youLost = c === playerColor;
  finish('Out of time', youLost ? 'BDB wins on time' : 'You win on time', pick(youLost ? L.flagYou : L.flagHim), !youLost);
}

/* ---------- settings panel ---------- */
function segment(el, opts, get, set){
  el.innerHTML = '';
  for (const [val, label] of opts){
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.v = val;
    b.onclick = () => { set(val); saveSettings(); paintSettings(); applySettings(); };
    el.appendChild(b);
  }
  el._get = get;
}
function toggle(el, k){ el.onclick = () => { settings[k] = !settings[k]; saveSettings(); paintSettings(); applySettings(); }; el._key = k; }
const tcOpts = TCS.map(t => [t.key, t.key === 'off' ? 'Off' : t.key]);
segment($('setTc'), tcOpts, () => settings.tc, v => settings.tc = v);
segment($('tcSeg'), tcOpts, () => settings.tc, v => settings.tc = v);
segment($('setAnim'), [['full','Full'],['fast','Fast'],['off','Off']], () => settings.anim, v => settings.anim = v);
segment($('setTalk'), [['nonstop','Nonstop'],['normal','Normal'],['quiet','Quiet']], () => settings.talk, v => settings.talk = v);
segment($('setCam'), [['locked','Locked'],['free','Free']], () => settings.cam, v => settings.cam = v);
toggle($('setEval'), 'evalbar'); toggle($('setLegal'), 'legal');
function paintSettings(){
  for (const id of ['setTc','tcSeg','setAnim','setTalk','setCam']){
    const el = $(id); el.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === el._get()));
  }
  for (const id of ['setEval','setLegal']) $(id).setAttribute('aria-checked', !!settings[$(id)._key]);
  $('setNote').textContent = (!splashUp && settings.tc !== currentTc) ? 'Clock change starts next game.' : '';
}
let currentTc = settings.tc;
function applySettings(){
  controls.enableRotate = settings.cam === 'free';
  for (const id of ['evalbar','evalTop','evalBot']) $(id).hidden = !settings.evalbar || !!pvp;
  if (!settings.legal) while (targetGroup.children.length) targetGroup.remove(targetGroup.children[0]);
  else if (selected !== null) select(selected);
}
function openSettings(){ paintSettings(); $('settings').hidden = false; $('setDone').focus(); }
function closeSettings(){ $('settings').hidden = true; }
$('setBtn').onclick = openSettings; $('setBtn2').onclick = openSettings;
$('setClose').onclick = closeSettings; $('setDone').onclick = closeSettings;
backdropClose($('settings'), closeSettings);
$('setNew').onclick = () => { closeSettings(); if (!splashUp && !pvp){ currentTc = settings.tc; newGame(); } };
paintSettings(); applySettings();

/* ---------- online lobby (its own room, so chess and checkers players don't mix) ---------- */
const online = initOnline({
  store, lobbyRoom:'checkers', colorNames:CNAME,
  tcName: k => tcOf(k).name,
  tcOptions: () => TCS.map(t => [t.key, t.key === 'off' ? 'Off' : t.key]),
  validTc: k => tcOf(k).key,
  isOver: () => !pvp || over,
  startMatch, remote: onRemote, oppLeft
});

/* ---------- loop ---------- */
function resize(){
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < 520 ? 44 : 38;
  camera.updateProjectionMatrix();
  if (!flying){
    const dir = camera.position.clone().normalize(), need = fitDistance(dir);
    if (camera.position.length() < need - .01) camera.position.copy(dir.multiplyScalar(need));
  }
}
new ResizeObserver(resize).observe(stage);
resize();
const frameClock = new THREE.Clock();
const shakeOff = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const dt = Math.min(frameClock.getDelta(), .1);
  for (let i = tweens.length-1; i >= 0; i--){
    const tw = tweens[i]; tw.t += dt;
    const p = Math.min(1, tw.t / tw.dur);
    tw.fn(tw.e(p), p);
    if (p >= 1){ tweens.splice(i, 1); tw.res(); }
  }
  for (const u of [...updaters]) u(dt);
  if (selRing.visible) selRing.material.opacity = .65 + Math.sin(performance.now()/180)*.3;
  if (mustGroup.children.length) mustMat.opacity = .55 + Math.sin(performance.now()/110)*.4;
  if (clock && clock.run) drawClocks();
  if (!flying) controls.update();
  if (shakeAmt > 0){
    shakeOff.set((Math.random()-.5)*shakeAmt, (Math.random()-.5)*shakeAmt, (Math.random()-.5)*shakeAmt);
    camera.position.add(shakeOff); renderer.render(scene, camera); camera.position.sub(shakeOff);
    shakeAmt = Math.max(0, shakeAmt - shakeDecay*dt);
  } else renderer.render(scene, camera);
});

/* ---------- boot ---------- */
rebuildPieces(); refreshHud(); showSplash();
setStatus('', 'Pick a side');
// test hook for automated checks
window.__ck = { get pvp(){ return pvp; }, get color(){ return playerColor; }, get game(){ return game; }, get busy(){ return busy; }, get over(){ return over; }, get pieces(){ return pieces; },
  screenOf(s){ const p = sqPos(s).setY(.1).project(camera), r = renderer.domElement.getBoundingClientRect(); return [r.left + (p.x+1)/2*r.width, r.top + (1-p.y)/2*r.height]; },
  load(board, turn){ token++; engine.cancel(); game = new Game(); game.b = Int8Array.from(board); game.turn = turn; game.keys = [CK.hash(game.b, turn)[0]]; game.refresh(); over = false; busy = false; clearSelection(); rebuildPieces(); refreshMarks(); refreshHud(); if (game.color !== playerColor && !pvp) bdbMove(); else statusForTurn(); },
  onSquare, newGame, undo, engine, setLevel(k){ level = LEVELS.find(l => l.key === k) || level; } };
