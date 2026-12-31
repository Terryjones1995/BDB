/* BDB Golf: the round, the swing meter, cameras, HUD, BDB's turns and online rounds.
   terrain.mjs makes the land, ball.mjs flies the ball, world.js and golfer.js draw it, net.mjs connects friends. */
import * as THREE from 'three';
import {HOLES, holeYards} from './course.mjs';
import {buildHole, heightAt, surfaceAt, LIE, YD, GREEN, FRINGE, TEE, WATER, OB, SAND, ROUGH, DEEP, PATH, FAIRWAY} from './terrain.mjs';
import {CLUBS, launch, newBall, strike, step, simulate, DT, STATS, STAT_BUDGET, STAT_MIN, STAT_MAX, DEFAULT_STATS, cleanStats, mods, carries} from './ball.mjs';
import {plan, shake, LEVELS} from './bot.mjs';
import {buildWorld, makeSky, rng} from './world.js';
import {makeGolfer} from './golfer.js';
import {openRoom, newCode, validCode} from './net.mjs';

const $ = id => document.getElementById(id);
const store = BDB.store;
const COLORS = ['#ff8a2b', '#4cc9f0', '#f72585', '#7bd34f', '#ffd23f', '#9b5de5', '#f4f4f4', '#e63946'];
const BDB_SHIRT = '#1f4186', BDB_UI = '#7fa6ff';
const SETS = {all: [...HOLES.keys()], front: [0, 1, 2, 3, 4, 5, 6, 7, 8], back: [9, 10, 11, 12, 13, 14, 15, 16, 17]};
const MAX_STROKES = 10;
const PUTTER = CLUBS.length - 1;
const local = new URLSearchParams(location.search).get('net') === 'local';
const yd = m => Math.round(m / YD);

const LINES = {
  ace: ["Hole in one! BDB has never even made a hole in five.", "ACE! Somebody call the clubhouse, drinks are on you.", "One swing. One stroke. BDB is filing a complaint."],
  eagle: ["Eagle. That's 2.0 under. BDB's favourite number, wrong direction.", "Eagle! BDB has never seen one in the wild."],
  good: ["Birdie. That's 2.0 better than BDB's average.", "Birdie! He'd have three-putted that and blamed the greenskeeper.", "Under par. BDB has never been under anything except pressure."],
  bad: ["That hole had BDB written all over it.", "Rough one. Even BDB was embarrassed for you.", "That's a 2.0 PPG kind of hole."],
  water: ["Splash. That ball is swimming with BDB's NBA dreams.", "In the water. It's a stroke, and a lifestyle.", "Wet. BDB does that every Friday."],
  ob: ["Out of bounds. BDB lives out there.", "That one left the property. So did BDB's career."],
  sand: ["Bunker. BDB calls it his office.", "Sand. Get a wedge and your dignity out."],
  tree: ["Off the tree. BDB says the tree moved.", "Timber! That pine had it coming."],
  great: ["Pured it.", "Right down Broadway.", "That's a highlight-reel swing. BDB has none."],
  botIn: ["BDB drains it. He'll talk about this one at work for years.", "In the hole. First time he's finished anything all week."],
  botBad: ["BDB says the wind changed. There is no wind.", "He's blaming the clubs. They're rentals.", "BDB: \"That was a practice swing.\""],
};

/* ---------------- renderer ---------------- */
const cv = $('cv'), stage = $('stage');
const renderer = new THREE.WebGLRenderer({canvas: cv, antialias: true, powerPreference: 'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, .05, 4000);
const sky = makeSky(scene, renderer);
function resize(){
  const r = stage.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage); resize();

/* ---------------- sound ---------------- */
let actx = null;
function ac(){
  if (BDB.sfx.muted) return null;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch(e){ return null; }
  return actx;
}
function blip(freq, dur, type, vol, slide = 0, delay = 0){
  const a = ac(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02);
}
function hiss(dur, vol, freq, delay = 0, q = .8, attack = 0){
  const a = ac(); if (!a) return;
  const b = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (attack ? Math.min(1, i / (d.length * attack)) * (1 - i / d.length) : (1 - i / d.length));
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + delay;
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination); s.start(t);
}
const sfx = {
  whoosh(){ hiss(.25, .25, 900, 0, .6, .5); },
  drive(){ blip(180, .12, 'sine', .35, -90); hiss(.08, .6, 3000); blip(1600, .05, 'triangle', .1); },
  iron(){ hiss(.06, .5, 4200, 0, 2); blip(2400, .04, 'triangle', .12); blip(220, .08, 'sine', .2, -80); },
  putt(p){ blip(1200 - p * 300, .06, 'triangle', .16); hiss(.04, .25, 2600); },
  land(v){ blip(140, .08, 'sine', Math.min(.2, .04 + v * .01), -50); },
  tree(){ hiss(.35, .35, 1800, 0, .5); blip(300, .05, 'square', .04); },
  splash(){ hiss(.6, .55, 800); hiss(.35, .35, 260, .05); },
  cup(){ blip(700, .08, 'triangle', .14, -300); blip(520, .1, 'triangle', .12, -250, .09); blip(340, .14, 'sine', .12, -150, .2); },
  cheer(n = 1){ hiss(2.2 * n, .35, 1400, 0, .3, .25); hiss(1.8 * n, .25, 700, .1, .4, .3); },
  aww(){ blip(330, .7, 'sawtooth', .025, -120); hiss(1.2, .15, 500, 0, .4, .3); },
  ace(){ [523, 659, 784, 1046, 1318].forEach((f, i) => blip(f, .16, 'square', .045, 0, i * .09)); },
  tick(){ blip(900, .03, 'square', .02); },
  bird(){ const f = 2400 + Math.random() * 1500; blip(f, .09, 'sine', .015, 600); blip(f * 1.1, .08, 'sine', .012, -500, .12); },
};

/* ---------------- state ---------------- */
let round = null;            // {mode, holes, hi, players, turn, phase, room, seed}
let H = null, world = null, wind = {dir: 0, speed: 0}, windV = {x: 0, z: 0};
let phaseT = 0, introT = 0, loadingHole = false;
const cam = {mode: 'title', pos: new THREE.Vector3(0, 40, -60), look: new THREE.Vector3(), over: false, follow: null, holdT: 0, yawOff: 0, pitch: 0};
const meter = {stage: 0, u: 0, power: 0, acc: 0, who: null, auto: null};
let keys = new Set(), botJob = null;

const holeNo = () => round.hi + 1;
const toParOf = p => { let s = 0, any = false; round.holes.forEach((hix, i) => { const v = p.cards[i]; if (v != null){ s += v - HOLES[hix].par; any = true; } }); return any ? s : null; };
const parText = v => v == null ? 'E' : v === 0 ? 'E' : v > 0 ? '+' + v : String(v);
const total = p => p.cards.reduce((s, v) => s + (v || 0), 0);
function scoreName(n, par){
  if (n === 1) return 'HOLE IN ONE';
  const d = n - par;
  return d <= -3 ? 'ALBATROSS' : d === -2 ? 'EAGLE' : d === -1 ? 'BIRDIE' : d === 0 ? 'PAR' : d === 1 ? 'BOGEY' : d === 2 ? 'DOUBLE BOGEY' : d === 3 ? 'TRIPLE BOGEY' : `+${d}`;
}
const active = () => !round ? null : round.mode === 'online' ? round.players.find(p => p.me) : round.players[round.turn];

function newPlayer(o){
  return {id: o.id || Math.random().toString(36).slice(2, 10), name: o.name, color: o.color, kind: o.kind || 'human', level: o.level || 'pro', me: !!o.me,
    remote: o.kind === 'remote', cards: o.cards ? o.cards.slice() : [], strokes: 0, done: false, ball: null, lie: TEE, club: 0, aim: 0, prev: null, on: true,
    golfer: null, mesh: null, tag: null, trail: null, trailN: 0, swingAnim: null, shotPending: null, ...statBits(o.kind === 'bot' ? null : o.stats)};
}
function statBits(st){ const stats = cleanStats(st); return {stats, mods: mods(stats), carry: carries(stats)}; }

/* ---------------- visuals per player ---------------- */
const ballGeo = new THREE.SphereGeometry(.04, 16, 12);
const faceTex = new THREE.TextureLoader().load('../assets/face.jpg'); faceTex.colorSpace = THREE.SRGBColorSpace;
const haloTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.9)'); g.addColorStop(.6, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const pegGeo = new THREE.CylinderGeometry(.008, .004, .05, 6), pegMat = new THREE.MeshStandardMaterial({color: 0xff8a2b});
function tagTex(text, color){
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.font = '800 30px Figtree, system-ui, sans-serif';
  const tw = Math.min(236, x.measureText(text).width + 34);
  x.fillStyle = 'rgba(6,13,30,.82)'; x.beginPath(); x.roundRect((256 - tw) / 2, 8, tw, 46, 23); x.fill();
  x.fillStyle = color; x.beginPath(); x.arc((256 - tw) / 2 + 20, 31, 8, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(text, (256 - tw) / 2 + 34, 32, tw - 44);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function dress(p, i){
  const bdb = p.kind === 'bot';
  p.golfer = makeGolfer({shirt: bdb ? BDB_SHIRT : p.color, pants: bdb ? '#1d1d24' : ['#2b2d42', '#f4f1e8', '#3d405b', '#264653'][i % 4], hat: bdb ? '#ff8a2b' : p.color, face: bdb ? 'bdb' : 'plain', faceImg: BDB.faceImg, seed: i + 1});
  scene.add(p.golfer.root);
  const mat = bdb ? new THREE.MeshStandardMaterial({map: faceTex, roughness: .35}) : new THREE.MeshStandardMaterial({color: 0xffffff, roughness: .3, emissive: new THREE.Color(p.color), emissiveIntensity: .12});
  p.mesh = new THREE.Mesh(ballGeo, mat); p.mesh.castShadow = true; scene.add(p.mesh);
  p.halo = new THREE.Sprite(new THREE.SpriteMaterial({map: haloTex, color: new THREE.Color(bdb ? '#ffd23f' : '#ffffff'), depthWrite: false, transparent: true})); p.halo.renderOrder = 6; scene.add(p.halo);
  p.peg = new THREE.Mesh(pegGeo, pegMat); scene.add(p.peg);
  p.tag = new THREE.Sprite(new THREE.SpriteMaterial({map: tagTex(p.name, bdb ? BDB_UI : p.color), depthTest: false, transparent: true})); p.tag.renderOrder = 10; scene.add(p.tag);
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(400 * 3), 3));
  p.trail = new THREE.Line(tg, new THREE.LineBasicMaterial({color: bdb ? 0xffd23f : new THREE.Color(p.color), transparent: true, opacity: 0})); p.trail.frustumCulled = false; scene.add(p.trail);
}
function undress(p){
  if (p.golfer){ scene.remove(p.golfer.root); p.golfer.dispose(); }
  for (const o of [p.halo, p.peg]) if (o){ scene.remove(o); if (o.isSprite) o.material.dispose(); }
  p.halo = p.peg = null;
  for (const o of [p.mesh, p.tag, p.trail]) if (o){ scene.remove(o); if (o.geometry !== ballGeo) o.geometry && o.geometry.dispose(); if (o.material.map && o.material.map !== faceTex) o.material.map.dispose(); o.material.dispose(); }
  p.golfer = p.mesh = p.tag = p.trail = null;
}

/* ---------------- aim preview ---------------- */
const dotGeo = new THREE.SphereGeometry(.12, 8, 6);
const dots = [];
for (let i = 0; i < 40; i++){ const m = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: .85, depthWrite: false})); m.visible = false; m.renderOrder = 5; scene.add(m); dots.push(m); }
const reticle = new THREE.Group();
{
  const r1 = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 40), new THREE.MeshBasicMaterial({color: 0xffd23f, transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide}));
  const r2 = new THREE.Mesh(new THREE.RingGeometry(.25, .5, 24), new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide}));
  r1.rotation.x = r2.rotation.x = -Math.PI / 2; reticle.add(r1, r2); reticle.renderOrder = 5; reticle.visible = false; scene.add(reticle);
}
let preview = {key: '', path: null, land: null, rest: null};
function updatePreview(p){
  const putt = CLUBS[p.club].putter;
  const pw = meter.stage === 1 ? Math.max(.05, meter.u) : meter.stage >= 2 ? meter.power : 1;
  const key = [p.id, p.ball.x.toFixed(2), p.ball.z.toFixed(2), p.club, p.aim.toFixed(4), pw.toFixed(2)].join();
  if (key !== preview.key){
    preview.key = key;
    const r = simulate(H, p.ball.x, p.ball.z, launch(CLUBS[p.club], pw, p.aim, 0, p.lie, p.stats), {x: 0, z: 0}, true);
    preview.path = r.path; preview.rest = r;
    // first landing point along the path
    let land = null;
    if (!putt) for (let i = 3; i < r.path.length; i += 3){ const x = r.path[i], y = r.path[i + 1], z = r.path[i + 2]; if (r.path[i + 4] !== undefined && y <= heightAt(H, x, z) + .05 && i > 9){ land = {x, y, z}; break; } }
    preview.land = land || {x: r.x, y: r.y, z: r.z};
  }
  const show = canSwing() || (meter.stage > 0 && meter.who === p && !p.remote);
  reticle.visible = show && !putt;
  dots.forEach(d => d.visible = false);
  if (!show) return;
  if (putt){
    const dist = Math.hypot(preview.rest.x - p.ball.x, preview.rest.z - p.ball.z);
    const n = Math.min(dots.length, Math.max(3, Math.round(dist / .6)));
    for (let i = 0; i < n; i++){
      const k = (i + 1) / n * dist, x = p.ball.x + Math.sin(p.aim) * k, z = p.ball.z + Math.cos(p.aim) * k;
      const d = dots[i]; d.visible = true; d.position.set(x, heightAt(H, x, z) + .04, z); d.scale.setScalar(.35); d.material.opacity = .9 - i / n * .5;
    }
    return;
  }
  const L = preview.land; reticle.position.set(L.x, heightAt(H, L.x, L.z) + .08, L.z);
  const dist = camera.position.distanceTo(reticle.position); reticle.scale.setScalar(Math.max(.6, dist / 60));
  // the arc, up to the landing point
  const pts = [];
  for (let i = 0; i < preview.path.length; i += 3){ pts.push(i); if (preview.path[i] === L.x && preview.path[i + 2] === L.z) break; const x = preview.path[i], z = preview.path[i + 2]; if (Math.hypot(x - L.x, z - L.z) < 1) break; }
  const stepN = Math.max(1, Math.floor(pts.length / dots.length));
  let k = 0;
  for (let j = 2; j < pts.length && k < dots.length; j += stepN){
    const i = pts[j], d = dots[k++];
    d.visible = true; d.position.set(preview.path[i], preview.path[i + 1], preview.path[i + 2]);
    const cd = camera.position.distanceTo(d.position); d.scale.setScalar(Math.max(.2, Math.min(1.4, cd / 45)));
    d.material.opacity = .85;
  }
}

/* ---------------- club picking ---------------- */
function allowed(i, lie){
  if (lie === GREEN) return i === PUTTER;
  if (i === 0) return lie === TEE;
  return true;
}
function pickClub(p){
  const d = Math.hypot(H.pin.x - p.ball.x, H.pin.z - p.ball.z), yds = d / YD;
  if (p.lie === GREEN || (p.lie === FRINGE && d < 18)) return PUTTER;
  let best = null;
  for (let i = PUTTER - 1; i >= 0; i--){ if (!allowed(i, p.lie)) continue; if (p.carry[i].total >= yds * .98){ best = i; break; } }
  if (best === null) best = p.lie === TEE ? 0 : 1;
  if (p.lie === SAND && best < 6) best = Math.max(best, d < 40 ? 10 : best);
  return best;
}
function pickAim(p){
  const d = Math.hypot(H.pin.x - p.ball.x, H.pin.z - p.ball.z);
  const reach = (p.carry[p.club].total || 30) * YD;
  if (CLUBS[p.club].putter || d < reach * 1.05) return Math.atan2(H.pin.x - p.ball.x, H.pin.z - p.ball.z);
  // too far to reach: follow the fairway
  const n = H.nearest(p.ball.x, p.ball.z), q = H.along(Math.min(H.len, n.s + reach * .95));
  return Math.atan2(q.x - p.ball.x, q.z - p.ball.z);
}

/* ---------------- holes ---------------- */
function startRound(mode, players, holes, startHi = 0, seed = (Math.random() * 2 ** 31) >>> 0){
  if (round) for (const p of round.players) undress(p);
  round = {mode, holes, hi: startHi, players: players.map(newPlayer), turn: 0, phase: 'load', room: round && round.mode === 'online' ? round.room : null, seed};
  round.players.forEach((p, i) => dress(p, i));
  BDB.hideSplash(); hide('end'); hide('card');
  $('chat').hidden = mode !== 'online';
  loadHole(startHi);
}

function loadHole(hi){
  round.hi = hi; round.phase = 'load';
  loadingHole = true;
  $('loading').hidden = false; $('loadingTxt').textContent = BDB.pick(['Mowing the fairway…', 'Raking the bunkers…', 'Cutting the cup…', 'Chasing the geese off the green…']);
  setTimeout(() => {
    const hix = round.holes[hi];
    if (world) world.dispose();
    H = buildHole(HOLES[hix], hix);
    world = buildWorld(scene, H, {number: hi + 1, yards: holeYards(HOLES[hix]), face: BDB.faceImg});
    const r = rng((round.seed ^ (hix * 2654435761)) >>> 0);
    wind = {dir: r() * Math.PI * 2, speed: r() < .15 ? 0 : 1 + r() * 4.6};
    windV = {x: Math.sin(wind.dir) * wind.speed, z: Math.cos(wind.dir) * wind.speed};
    for (const p of round.players){
      p.strokes = 0; p.done = round.mode === 'online' && p.cards[hi] != null;
      p.ball = newBall(H.tee.x, H.tee.z, H); p.ball.y += .03; p.lie = TEE; p.prev = null; p.trailN = 0; p.holedT = 0;
      p.club = pickClub(p); p.aim = pickAim(p);
      if (p.trail) p.trail.material.opacity = 0;
      if (p.golfer){ p.golfer.swing = 0; p.golfer.club(clubKind(p.club)); p.golfer.react(null); }
    }
    drawMiniBase();
    round.turn = 0; botJob = null; meter.stage = 0; meter.who = null;
    $('holeName').innerHTML = `<b>Hole ${hi + 1}</b> · ${esc(H.name)}`;
    $('loading').hidden = true; loadingHole = false;
    hide('card'); clearInterval(cardTimer);
    round.phase = 'intro'; introT = 0; cam.mode = 'intro'; cam.over = false;
    showBanner(`Hole ${hi + 1} · Par ${H.par} · ${holeYards(HOLES[hix])} yds`, H.name, '', false, 3.2);
    BDB.say(H.tip, `Hole ${hi + 1} of ${round.holes.length}`);
    refreshUI();
    if (round.mode === 'online') sendPos();
  }, 30);
}
function endIntro(){
  if (!round || round.phase !== 'intro') return;
  round.phase = 'aim'; cam.mode = 'address';
  if (round.mode !== 'online') round.turn = nextTurn(true);
  beginTurn();
}
function clubKind(i){ return CLUBS[i].putter ? 'putter' : i <= 2 ? 'wood' : 'iron'; }

// who plays next: tee shots in order, then whoever is furthest from the hole
function nextTurn(){
  const ps = round.players;
  const onTee = ps.findIndex(p => !p.done && p.strokes === 0);
  if (onTee >= 0) return onTee;
  let best = -1, bd = -1;
  ps.forEach((p, i) => { if (p.done) return; const d = Math.hypot(p.ball.x - H.pin.x, p.ball.z - H.pin.z); if (d > bd){ bd = d; best = i; } });
  return best;
}
function beginTurn(){
  const p = active();
  if (!p || p.done){ refreshUI(); return; }
  round.phase = 'aim';
  p.club = pickClub(p); p.aim = pickAim(p);
  if (p.golfer){ p.golfer.club(clubKind(p.club)); p.golfer.swing = 0; }
  cam.mode = 'address'; cam.over = false; cam.yawOff = 0;
  world.arrows.visible = p.lie === GREEN || p.lie === FRINGE;
  world.tufts(p.ball.x, p.ball.z, perf.level >= 2 ? 700 : 2400);
  meter.stage = 0; meter.who = p;
  botJob = null;
  refreshUI();
}

/* ---------------- the swing ---------------- */
function canSwing(){
  if (!round || round.phase !== 'aim' || anyOpen() || loadingHole) return false;
  const p = active();
  return p && p.kind === 'human' && !p.done && p.ball.mode === 'rest' && meter.stage === 0;
}
function press(){
  if (!round) return;
  if (round.phase === 'intro'){ endIntro(); return; }
  const p = active();
  if (!p || p.kind !== 'human' || p.done || round.phase !== 'aim' && round.phase !== 'swing') return;
  if (meter.stage === 0){ if (!canSwing()) return; meter.stage = 1; meter.u = 0; meter.who = p; round.phase = 'swing'; cam.over = false; sfx.tick(); }
  else if (meter.stage === 1){ meter.power = Math.max(.03, meter.u); meter.stage = 2; sfx.tick(); }
  else if (meter.stage === 2) impact(p, meter.u);
}
function cancelSwing(){
  if (meter.stage === 1 && round){ meter.stage = 0; round.phase = 'aim'; const p = active(); if (p && p.golfer) p.golfer.swing = 0; }
}
// how fast the marker moves: Control (full swings) and Putting (the putter) slow it down
function meterSpeed(p){ return CLUBS[p.club].putter ? .72 * p.mods.puttMeter : 1.05 * p.mods.meter; }
function returnSpeed(p){ return CLUBS[p.club].putter ? 1.16 * p.mods.puttMeter : 1.6 * p.mods.meter; }
function runMeter(dt){
  const p = meter.who;
  if (!p || meter.stage === 0 || meter.auto) return;
  if (meter.stage === 1){
    meter.u += meterSpeed(p) * dt;
    if (meter.u >= 1.1){ meter.u = 1.1; meter.power = 1.1; meter.stage = 2; }
  } else if (meter.stage === 2){
    meter.u -= returnSpeed(p) * dt;
    if (meter.u <= -.15) impact(p, -.15);
  }
}
// the third press: on the line is straight; early pulls and hooks left, late pushes and slices right. Accuracy widens the sweet spot.
function impact(p, u){
  const win = p.mods.window * (CLUBS[p.club].putter ? 1.5 : 1);
  let acc = Math.abs(u) < win ? 0 : Math.max(-1, Math.min(1, -(u - Math.sign(u) * win) / .15));
  if (meter.power > 1) acc += (Math.random() - .5) * (meter.power - 1) * 6;
  swingNow(p, {club: p.club, power: Math.min(1.1, meter.power), ang: p.aim, acc});
}
// a swing happens (mine, BDB's, or a friend's replayed from the network)
function swingNow(p, sh, fromNet){
  if (!fromNet){ meter.stage = 3; meter.acc = sh.acc; }
  p.prev = {x: p.ball.x, z: p.ball.z, lie: p.lie};
  const l = launch(CLUBS[sh.club], sh.power, sh.ang, sh.acc, p.lie, p.stats);
  p.club = sh.club; p.aim = sh.ang;
  strike(p.ball, l);
  p.strokes++;
  p.trailN = 0; p.flying = true; p.lastShot = sh; p.treeHit = false;
  if (p.golfer){ p.golfer.club(clubKind(sh.club)); p.golfer.place(p.prev.x, heightAt(H, p.prev.x, p.prev.z), p.prev.z, sh.ang, CLUBS[sh.club].putter); p.swingAnim = {t: 0, from: p.golfer.swing}; }
  const putt = CLUBS[sh.club].putter;
  if (putt) sfx.putt(sh.power); else if (sh.club <= 2) sfx.drive(); else sfx.iron();
  if (!fromNet && round.mode !== 'online') round.phase = 'flight';
  if (!fromNet){
    cam.mode = putt ? 'putt-watch' : 'flight'; cam.follow = p; cam.holdT = 0;
    if (round.mode === 'online') round.room.shot({hi: round.hi, n: p.strokes, x: p.prev.x, z: p.prev.z, club: sh.club, power: sh.power, ang: sh.ang, acc: sh.acc, lie: p.prev.lie, st: p.stats});
    if (!putt && Math.abs(sh.acc) < .05 && sh.power > .85 && p.kind === 'human' && Math.random() < .35) BDB.line(LINES.great, 'Nice swing');
  }
  refreshUI();
}

/* ---------------- ball in motion ---------------- */
let acc = 0;
function physics(dt){
  const fast = window.__golfFast || 1;   // automated checks speed the ball up
  acc += dt * fast;
  let n = 0;
  while (acc >= DT && n < 30 * fast){
    acc -= DT; n++;
    for (const p of round.players){
      if (!p.ball || p.ball.mode === 'rest' || !p.flying) continue;
      const ev = step(H, p.ball, windV);
      if (ev === 'land' || ev === 'bounce'){ const v = Math.hypot(p.ball.vx, p.ball.vy, p.ball.vz); if (near(p)) sfx.land(v); }
      if (ev === 'tree'){ p.treeHit = true; if (near(p)) sfx.tree(); }
      if (ev === 'water' || ev === 'ob' || ev === 'holed' || ev === 'rest' || p.ball.mode === 'rest') settle(p, ev === 'rest' || !ev ? 'rest' : ev);
    }
  }
  if (n >= 30 * fast) acc = 0;
}
const near = p => p === cam.follow || camera.position.distanceTo(p.mesh.position) < 60;

function settle(p, how){
  p.flying = false;
  const mine = !p.remote;
  if (how === 'water' || how === 'ob'){
    if (near(p)) how === 'water' ? sfx.splash() : sfx.aww();
    if (mine){
      p.strokes++;   // penalty stroke
      if (how === 'ob'){ p.ball = newBall(p.prev.x, p.prev.z, H); p.lie = p.prev.lie; if (p.lie === TEE) p.ball.y += .03; }
      else { const d = dropSpot(p); p.ball = newBall(d.x, d.z, H); p.lie = surfaceAt(H, d.x, d.z); }
      showBanner(how === 'water' ? 'Water hazard' : 'Out of bounds', '+1 STROKE', p.name, true, 2.2);
      if (round.mode !== 'online' || p.me) BDB.line(p.kind === 'bot' ? LINES.botBad : how === 'water' ? LINES.water : LINES.ob, 'Penalty');
    }
  } else if (how === 'holed'){
    p.ball.mode = 'rest'; p.holedT = .001;
    if (near(p)) sfx.cup();
    if (mine) holed(p);
  } else {
    p.lie = surfaceAt(H, p.ball.x, p.ball.z);
    if (mine && p.lie === GREEN && Math.hypot(p.ball.x - H.pin.x, p.ball.z - H.pin.z) < .5){
      // tap-in: count the stroke and pick it up
      p.strokes++; p.holedT = .001; showBanner('Tap-in', '', p.name, false, 1.2);
      setTimeout(() => { sfx.cup(); }, 300);
      holed(p);
    } else if (mine){
      const lieName = LIE[p.lie];
      if (round.mode !== 'online' || p.me){
        if (p.lie === SAND && Math.random() < .5) BDB.line(LINES.sand, 'Bunker');
        else if (p.treeHit && Math.random() < .6) BDB.line(LINES.tree, 'Timber');
        else if (p.kind === 'bot' && p.lie !== GREEN && p.lie !== FAIRWAY && Math.random() < .5) BDB.line(LINES.botBad, 'BDB');
      }
      if (p.golfer && p.lastShot && !CLUBS[p.lastShot.club].putter) p.golfer.react(p.lie === FAIRWAY || p.lie === GREEN || p.lie === FRINGE ? 'cheer' : (p.lie === SAND || p.lie === DEEP) ? 'sulk' : null);
      void lieName;
    }
  }
  if (mine && !p.done && p.strokes >= MAX_STROKES){
    p.done = true; p.cards[round.hi] = MAX_STROKES; showBanner('Picked up', `${MAX_STROKES} on the card`, p.name, true, 2);
    if (round.mode === 'online') round.room.finish(round.hi, MAX_STROKES);
  }
  if (!mine) return;
  if (round.mode === 'online'){ sendPos(); setTimeout(() => { if (round && !p.done){ meter.stage = 0; round.phase = 'aim'; beginTurn(); } else refreshUI(); }, 1500); return; }
  round.phase = 'result';
  cam.holdT = 0;
  setTimeout(() => {
    if (!round || round.mode === 'online' || round.phase !== 'result') return;
    if (round.players.every(q => q.done)) return holeDone();
    round.turn = nextTurn();
    beginTurn();
    if (active().kind === 'human' && round.players.filter(q => q.kind === 'human').length > 1) showBanner('', `${active().name.toLowerCase() === 'you' ? 'Your' : active().name + '’s'} shot`, '', false, 1.3);
  }, p.done ? 2600 : 1700);
  refreshUI();
}
// where to drop after water: back along the flight, on dry land
function dropSpot(p){
  const pts = p.trailPts || [];
  for (let i = pts.length - 3; i >= 0; i -= 3){
    const x = pts[i], z = pts[i + 2], t = surfaceAt(H, x, z);
    if (t !== WATER && t !== OB){
      const dx = p.prev.x - x, dz = p.prev.z - z, d = Math.hypot(dx, dz) || 1;
      for (let back = 2.5; back < 30; back += 1.5){
        const qx = x + dx / d * back, qz = z + dz / d * back, q = surfaceAt(H, qx, qz);
        if (q !== WATER && q !== OB) return {x: qx, z: qz};
      }
      return {x, z};
    }
  }
  return {x: p.prev.x, z: p.prev.z};
}
function holed(p){
  p.done = true;
  const n = p.strokes, par = H.par, name = scoreName(n, par);
  p.cards[round.hi] = n;
  const y = heightAt(H, H.pin.x, H.pin.z);
  const big = n - par <= -1;
  if (round.mode !== 'online' || p.me || big){
    showBanner(p.name, n === 1 ? 'ACE!' : name, n === 1 ? 'Hole in one!' : `${n} stroke${n > 1 ? 's' : ''}`, n - par >= 2, 2.6);
    if (n === 1){ sfx.ace(); sfx.cheer(1.5); world.cheer(); BDB.line(LINES.ace, 'ACE'); }
    else if (n - par <= -2){ sfx.cheer(1.3); world.cheer(); BDB.line(LINES.eagle, name); }
    else if (n < par){ sfx.cheer(); world.cheer(); if (p.kind === 'bot') BDB.line(LINES.botIn, 'BDB'); else BDB.line(LINES.good, name); }
    else if (n - par >= 2){ if (p.kind === 'bot') BDB.line(LINES.botBad, 'BDB'); else if (Math.random() < .5) BDB.line(LINES.bad, name); else BDB.roast(); }
    else if (p.kind === 'bot' && Math.random() < .5) BDB.line(LINES.botIn, 'BDB');
  }
  if (p.golfer) p.golfer.react(n <= par ? 'cheer' : 'sulk');
  if (round.mode === 'online'){ sendPos(); round.room.finish(round.hi, n); }
  void y;
}
function holeDone(){
  round.phase = 'card';
  if (round.mode !== 'online') saveRound(round.hi + 1);
  showCard(round.hi + 1 >= round.holes.length ? 'Last hole done' : `Hole ${round.hi + 1} done`);
}
function nextHole(){
  if (round.mode === 'online') return;
  if (round.hi + 1 >= round.holes.length) return finishRound();
  loadHole(round.hi + 1);
}

function finishRound(){
  round.phase = 'over';
  hide('card');
  const list = round.players.filter(p => p.on || p.cards.some(v => v != null)).map(p => ({p, tp: toParOf(p) ?? 999, tot: total(p)})).sort((a, b) => a.tp - b.tp || a.tot - b.tot);
  const win = list[0];
  $('endEyebrow').textContent = `Final card · ${round.holes.length} holes`;
  const tie = list.length > 1 && list[1].tp === win.tp;
  $('endTitle').textContent = list.length === 1 ? `${win.tot} (${parText(win.tp)})` : tie ? 'It’s a tie' : win.p.name.toLowerCase() === 'you' ? 'You win' : `${win.p.name} wins`;
  $('endLine').textContent = win.p.kind === 'bot' ? 'BDB wins. Somebody check his scorecard.' : list.some(x => x.p.kind === 'bot') ? 'Beat BDB at golf. He’s calling it a moral victory.' : BDB.pick(['Handshakes on the 18th green.', 'BDB says he’d have shot a 68. Sure.']);
  const ol = $('endList'); ol.innerHTML = '';
  list.forEach((x, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="rk">${i + 1}.</span><span class="ball${x.p.kind === 'bot' ? ' face' : ''}" style="background:${x.p.color}"></span><span class="nm"></span><b>${x.tp === 999 ? '–' : parText(x.tp)}</b><small>${x.tot}</small>`;
    li.querySelector('.nm').textContent = x.p.name;
    ol.appendChild(li);
  });
  fillTable($('endTable'), -1);
  const me = round.mode === 'online' ? round.players.find(p => p.me) : round.players.find(p => p.kind === 'human');
  if (me && round.holes.length === 18 && me.cards.length === 18 && me.cards.every(v => v != null)){
    const r = BDB.addScore(total(me), {lower: true});
    showBest();
    if (r.isBest) $('endLine').textContent += ` New personal best for ${me.name}: ${total(me)}.`;
  }
  if (round.mode !== 'online') store.set('golf-save', '');
  $('again').hidden = round.mode === 'online' && !round.room.host;
  $('again').textContent = round.mode === 'online' ? 'Back to the lobby' : 'Play again';
  $('end').hidden = false;
  refreshUI();
  if (win.p.kind !== 'bot'){ sfx.ace(); sfx.cheer(1.5); } else sfx.aww();
}

/* ---------------- saving a local round ---------------- */
function saveRound(nextHi){
  if (nextHi >= round.holes.length){ store.set('golf-save', ''); return; }
  store.set('golf-save', JSON.stringify({v: 2, holes: round.holes, hi: nextHi, seed: round.seed, players: round.players.map(p => ({name: p.name, color: p.color, kind: p.kind, level: p.level, stats: p.stats, cards: p.cards}))}));
}
function loadSave(){
  try { const s = JSON.parse(store.get('golf-save') || 'null'); if (s && s.v === 2 && Array.isArray(s.holes) && s.hi < s.holes.length && s.players.length) return s; } catch(e){}
  return null;
}

/* ---------------- BDB's turn ---------------- */
function runBot(dt){
  const p = round.players[round.turn];
  if (!p || p.kind !== 'bot' || round.phase !== 'aim' || p.done || p.ball.mode !== 'rest') return;
  if (!botJob){
    botJob = {gen: plan(H, p.ball.x, p.ball.z, p.lie, windV, p.level), shot: null, wait: .9};
    if (Math.random() < .3) BDB.line(["BDB is reading the wind. He licked his finger and everything.", "He's lining it up like the pros on TV.", "BDB takes three practice swings. None of them were good."], 'BDB');
  }
  if (!botJob.shot){
    const t0 = performance.now();
    while (performance.now() - t0 < 8 * (window.__golfFast || 1)){
      const r = botJob.gen.next();
      if (r.done){ botJob.shot = shake(r.value, p.level); break; }
    }
    return;
  }
  // turn to the aim, pick the club, then swing with the meter showing
  const sh = botJob.shot;
  if (p.club !== sh.club){ p.club = sh.club; if (p.golfer) p.golfer.club(clubKind(sh.club)); }
  let d = sh.ang - p.aim; d = Math.atan2(Math.sin(d), Math.cos(d));
  p.aim += d * Math.min(1, dt * 3);
  botJob.wait -= dt;
  if (botJob.wait > 0) return;
  p.aim = sh.ang;
  round.phase = 'swing'; meter.who = p; meter.stage = 1; meter.u = 0; meter.power = sh.power; meter.auto = {sh, target: -sh.acc * .15};
}
function runBotMeter(dt){
  const m = meter.auto; if (!m) return;
  const p = meter.who;
  if (meter.stage === 1){ meter.u += meterSpeed(p) * dt; if (meter.u >= m.sh.power){ meter.u = m.sh.power; meter.stage = 2; } }
  else if (meter.stage === 2){ meter.u -= returnSpeed(p) * dt; if (meter.u <= m.target){ meter.auto = null; botJob = null; swingNow(p, m.sh); } }
}

/* ---------------- online ---------------- */
const me = (() => {
  let s = null; try { s = JSON.parse(store.get('golf-me') || 'null'); } catch(e){}
  return {name: s && s.name || 'Golfer', color: s && COLORS.includes(s.color) ? s.color : COLORS[Math.floor(Math.random() * 4)], stats: cleanStats(s && s.stats)};
})();
function myPid(){
  let id = null; try { id = sessionStorage.getItem('golf-pid'); } catch(e){}
  if (!id || !/^[a-z0-9]{8,16}$/.test(id)){ id = Array.from(crypto.getRandomValues(new Uint8Array(10)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join(''); try { sessionStorage.setItem('golf-pid', id); } catch(e){} }
  return id;
}
let room = null, roomCode = null, roomState = null, lobbyHoles = 'all', pendingJoin = null;

async function connectRoom(code, host){
  if (room){ room.leave(); room = null; }
  roomCode = code; roomState = null; pendingJoin = null;
  if (location.hash.slice(1) !== code) history.replaceState(null, '', '#' + code);
  $('inviteLink').value = location.href.split('#')[0] + '#' + code;
  $('lobbyStart').hidden = true; $('lobbyRoom').hidden = false;
  $('lobbyStatus').textContent = host ? 'Room open. Send your friends the link.' : 'Looking for the room…';
  showLobby();
  const r = await openRoom({code, host, local, holes: SETS[lobbyHoles], me: {pid: myPid(), name: me.name, color: me.color}, on: {
    state: s => onRoomState(s),
    pos: (pid, d) => onRemotePos(pid, d),
    shot: (pid, d) => onRemoteShot(pid, d),
    chat: (pid, text) => addChat(pid, text),
    status: s => {
      if (s === 'full') $('lobbyStatus').textContent = 'That room is full (8 players). Ask for a new link.';
      else if (s === 'host') BDB.say('You’re keeping the scorecard now.', 'Heads up');
      else if (s === 'error') $('lobbyStatus').textContent = 'Could not reach the online relays. Check your connection and try again.';
    },
  }});
  if (roomCode !== code){ r.leave(); return; }
  room = r;
  if (host) try { sessionStorage.setItem('golf-host-' + code, '1'); } catch(e){}
  setTimeout(() => { if (room === r && !roomState) $('lobbyStatus').textContent = 'Still looking. The person who made the room needs to have it open.'; }, 15000);
}
function dropRound(){
  if (round) for (const p of round.players) undress(p);
  round = null; $('chat').hidden = true; meter.stage = 0;
}
function leaveRoom(){
  if (room) room.leave();
  room = null; roomCode = null; roomState = null; pendingJoin = null; resetLobbyIntro();
  history.replaceState(null, '', location.pathname + location.search);
  if (round && round.mode === 'online'){ dropRound(); renderSetup(); BDB.showSplash(); }
  hide('lobby'); hide('end');
}
function onRoomState(s){
  roomState = s;
  if (s.phase === 'lobby'){
    if (round && round.mode === 'online'){ dropRound(); hide('end'); hide('card'); BDB.showSplash(); }
    renderLobby(); showLobby(); return;
  }
  if (!round || round.mode !== 'online' || round.holes.join() !== s.holes.join() || round.seed !== s.seed){
    hide('lobby');
    const players = s.players.map(p => ({id: p.pid, name: p.name, color: p.color, kind: p.pid === room.pid ? 'human' : 'remote', me: p.pid === room.pid, cards: s.cards[p.pid] || [], stats: p.pid === room.pid ? me.stats : null}));
    startRound('online', players, s.holes, Math.min(s.hi, s.holes.length - 1), s.seed);
    round.room = room;
  }
  syncPlayers(s);
  if (s.phase === 'over'){ if (round.phase !== 'over') finishRound(); return; }
  if (s.hi !== round.hi && !loadingHole){ loadHole(s.hi); return; }
  const mine = round.players.find(p => p.me);
  if (mine && mine.done && (s.cards[mine.id] || [])[s.hi] == null && mine.cards[s.hi] != null) room.finish(s.hi, mine.cards[s.hi]);
  const live = s.players.filter(p => p.on);
  if (live.length && live.every(p => (s.cards[p.pid] || [])[s.hi] != null) && round.phase !== 'card'){
    round.phase = 'card';
    showCard(s.hi + 1 >= s.holes.length ? 'Last hole done' : `Hole ${s.hi + 1} done`);
  }
  refreshUI();
}
function syncPlayers(s){
  for (const sp of s.players){
    let p = round.players.find(q => q.id === sp.pid);
    if (!p){
      p = newPlayer({id: sp.pid, name: sp.name, color: sp.color, kind: 'remote', cards: s.cards[sp.pid] || []});
      round.players.push(p); dress(p, round.players.length - 1);
      if (H){ p.ball = newBall(H.tee.x, H.tee.z, H); p.lie = TEE; p.club = pickClub(p); p.aim = pickAim(p); }
    }
    p.on = sp.on;
    const card = s.cards[sp.pid] || [];
    if (!p.me) p.cards = card.slice(); else card.forEach((v, i) => { if (v != null) p.cards[i] = v; });
    if (!p.me && card[s.hi] != null) p.done = true;
  }
}
function onRemoteShot(pid, d){
  if (!round || round.mode !== 'online' || loadingHole) return;
  const p = round.players.find(q => q.id === pid);
  if (!p || p.me || d.hi !== round.hi || !H) return;
  p.ball = newBall(d.x, d.z, H); p.lie = d.lie;
  p.strokes = d.n - 1;
  Object.assign(p, statBits(d.st));   // their stats make the ball fly the same here
  swingNow(p, {club: Math.max(0, Math.min(PUTTER, d.club)), power: d.power, ang: d.ang, acc: d.acc}, true);
  if (!active() || active().done || cam.mode === 'spectate') { cam.follow = p; cam.mode = 'flight'; }
}
function onRemotePos(pid, d){
  if (!round || round.mode !== 'online' || !H) return;
  const p = round.players.find(q => q.id === pid);
  if (!p || p.me || d.hi !== round.hi) return;
  const settleTo = () => { p.ball = newBall(d.x, d.z, H); p.lie = surfaceAt(H, d.x, d.z); p.strokes = d.s | 0; p.flying = false; if (d.d && !p.done){ p.done = true; p.holedT = .001; } refreshUI(); };
  if (p.flying) setTimeout(() => { if (p.flying){ p.flying = false; } settleTo(); }, 2500); else settleTo();
}
function sendPos(){
  if (!round || round.mode !== 'online' || !round.room) return;
  const p = round.players.find(q => q.me); if (!p || !p.ball) return;
  round.room.pos({hi: round.hi, x: +p.ball.x.toFixed(3), z: +p.ball.z.toFixed(3), s: p.strokes, d: p.done ? 1 : 0});
}
function addChat(pid, text){
  const p = round && round.players.find(q => q.id === pid) || (roomState && roomState.players.find(q => q.pid === pid));
  const li = document.createElement('li');
  const b = document.createElement('b'); b.textContent = (p ? p.name : 'Someone') + ':'; b.style.color = p ? p.color : '#fff';
  li.append(b, document.createTextNode(text));
  const log = $('chatLog'); log.appendChild(li);
  while (log.children.length > 6) log.firstChild.remove();
  setTimeout(() => li.remove(), 9000);
}

/* ---------------- HUD ---------------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const hide = id => { $(id).hidden = true; };
const anyOpen = () => ['card', 'end', 'menu', 'lobby', 'statsModal'].some(id => !$(id).hidden) || !$('splash').hidden;
let bannerT = null;
function showBanner(small, big, line, bad, secs = 2){
  const b = $('banner');
  $('bSmall').textContent = small; $('bBig').textContent = big; $('bLine').textContent = line;
  b.classList.toggle('bad', !!bad);
  b.hidden = false; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(bannerT); bannerT = setTimeout(() => { b.hidden = true; }, secs * 1000);
}
function refreshUI(){
  if (!round || !H) return;
  const a = active() || round.players[0];
  $('pHole').textContent = round.hi + 1;
  $('pName').textContent = a.name;
  $('pSub').textContent = `Par ${H.par} · ${holeYards(H.spec)} yds · ${a.done ? 'In the hole' : 'Shot ' + (a.strokes + 1)}`;
  $('pToPar').textContent = parText(toParOf(a));
  const ol = $('players'); ol.innerHTML = '';
  if (round.players.length > 1) for (const p of round.players){
    if (round.mode === 'online' && !p.on && !p.cards.some(v => v != null)) continue;
    const li = document.createElement('li');
    if (p === a) li.className = 'now';
    if (!p.on) li.classList.add('off');
    const st = p.done ? (p.cards[round.hi] != null ? `${p.cards[round.hi]} · ${scoreName(p.cards[round.hi], H.par).toLowerCase()}` : 'in') : p.on ? (p.strokes ? `${yd(Math.hypot(p.ball.x - H.pin.x, p.ball.z - H.pin.z))} yds out` : 'on the tee') : 'offline';
    li.innerHTML = `<span class="ball${p.kind === 'bot' ? ' face' : ''}" style="background:${p.color}"></span><span class="nm"></span><span class="st${p.done ? ' in' : ''}">${esc(st)}</span><span class="tot">${parText(toParOf(p))}</span>`;
    li.querySelector('.nm').textContent = p.name + (p.kind === 'bot' ? ` (${LEVELS[p.level].name})` : '');
    ol.appendChild(li);
  }
  // whose turn
  const tn = $('turn');
  if (round.mode === 'online' && a.done && round.phase !== 'card' && round.phase !== 'over'){
    const waiting = round.players.filter(p => p.on && !p.done).map(p => p.name);
    tn.hidden = !waiting.length; tn.textContent = waiting.length ? `Waiting for ${waiting.slice(0, 3).join(', ')}${waiting.length > 3 ? '…' : ''}` : '';
  } else if (round.mode !== 'online' && round.players.length > 1 && ['aim', 'swing'].includes(round.phase)){
    tn.hidden = false; tn.innerHTML = `<i style="background:${a.color}"></i>${a.kind === 'bot' ? 'BDB is up' : a.name.toLowerCase() === 'you' ? 'Your shot' : esc(a.name) + ' is up'}`;
  } else tn.hidden = true;
  $('wrapBtn').hidden = !(round.mode === 'online' && round.room && round.room.host && round.phase !== 'card' && round.players.some(p => p.on && p.done) && round.players.some(p => p.on && !p.done));
  updateClubCard();
}
function updateClubCard(){
  const p = active(); if (!p) return;
  const c = CLUBS[p.club];
  $('cName').textContent = c.name;
  if (c.putter){
    const d = Math.hypot(H.pin.x - p.ball.x, H.pin.z - p.ball.z);
    $('cCarry').textContent = `Hole is ${Math.round(d * 3.281)} ft`;
  } else $('cCarry').textContent = `Carry ${p.carry[p.club].carry} yds`;
  const lie = $('cLie'); lie.textContent = LIE[p.lie];
  lie.className = 'lie ' + ({[ROUGH]: 'rough', [DEEP]: 'deep', [SAND]: 'sand', [GREEN]: 'green', [PATH]: 'path'}[p.lie] || '');
}
let hudCache = {};
function hud(){
  const p = active(); if (!p || !H || !p.ball) return;
  const d = Math.hypot(H.pin.x - p.ball.x, H.pin.z - p.ball.z);
  const onGreen = p.lie === GREEN || p.lie === FRINGE && d < 20;
  const dv = onGreen ? Math.round(d * 3.281) : yd(d), unit = onGreen ? 'ft to the hole' : 'yds to pin';
  if (hudCache.d !== dv){ $('iDist').textContent = p.done ? '–' : dv; hudCache.d = dv; }
  if (hudCache.u !== unit){ $('iUnit').textContent = unit; hudCache.u = unit; }
  const mph = Math.round(wind.speed * 2.237);
  if (hudCache.w !== mph){ $('iWind').textContent = mph; hudCache.w = mph; }
  // arrow relative to where the camera looks
  const camYaw = Math.atan2(cam.look.x - camera.position.x, cam.look.z - camera.position.z);
  $('iWindArrow').style.transform = `rotate(${(-(wind.dir - camYaw) * 180 / Math.PI).toFixed(1)}deg)`;   // + angle is to the left on screen
  // meter
  const mt = $('meter');
  const mineSwing = canSwing() || (meter.stage > 0 && meter.stage < 3 && meter.who === p);
  mt.classList.toggle('off', !mineSwing && !meter.auto);
  const u = meter.stage === 0 ? 0 : meter.stage >= 3 ? meter.acc * -.15 : meter.u;
  $('mMark').style.left = (12 + u * 80) + '%';
  $('mFill').style.width = (Math.max(0, meter.stage === 1 ? meter.u : meter.stage >= 2 ? meter.power : 0) * 80) + '%';
  const showSet = meter.stage >= 2;
  $('mSet').hidden = !showSet; if (showSet) $('mSet').style.left = (12 + meter.power * 80) + '%';
  $('mPct').textContent = Math.round((meter.stage === 1 ? meter.u : meter.stage >= 2 ? meter.power : 0) * 100) + '%';
  $('mHint').textContent = round.phase === 'intro' ? 'Space or click to skip' : meter.auto ? 'BDB is swinging' : meter.stage === 1 ? 'Press again to set power' : meter.stage === 2 ? 'Press on the line for a straight shot' : canSwing() ? (CLUBS[p.club].putter ? 'Space or click to putt' : 'Space or click to swing') : p.done ? 'In the hole' : '';
}

/* minimap */
const mini = $('mini'), mctx = mini.getContext('2d');
let miniBase = null, miniT = null;
const MCOL = ['#2a5a2c', '#2f6a34', '#4c9a3c', '#74c95a', '#6cc24f', '#8fe06c', '#f0dca0', '#3f9be0', '#74c95a', '#cfc8b8'];
function drawMiniBase(){
  const W = mini.width, Hh = mini.height;
  const tee = H.tee, pin = H.pin;
  const th = Math.atan2(pin.x - tee.x, pin.z - tee.z), f = {x: Math.sin(th), z: Math.cos(th)}, r = {x: -Math.cos(th), z: Math.sin(th)};   // r = screen right
  const L = Math.hypot(pin.x - tee.x, pin.z - tee.z);
  let lat = 30;
  for (const [x, z] of H.pts){ lat = Math.max(lat, Math.abs((x - tee.x) * r.x + (z - tee.z) * r.z) + 30); }
  const k = Math.min((W - 10) / (2 * lat), (Hh - 20) / (L + 50));
  const c = {x: (tee.x + pin.x) / 2, z: (tee.z + pin.z) / 2};
  miniT = (x, z) => { const rx = x - c.x, rz = z - c.z; return [W / 2 + (rx * r.x + rz * r.z) * k, Hh / 2 - (rx * f.x + rz * f.z) * k]; };
  const inv = (mx, my) => { const a = (mx - W / 2) / k, b = (Hh / 2 - my) / k; return [c.x + a * r.x + b * f.x, c.z + a * r.z + b * f.z]; };
  const off = document.createElement('canvas'); off.width = W; off.height = Hh;
  const o = off.getContext('2d'), img = o.createImageData(W, Hh);
  const rgb = MCOL.map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++){
    const [wx, wz] = inv(x + .5, y + .5);
    const t = surfaceAt(H, wx, wz), cc = rgb[t] || rgb[0], i = (y * W + x) * 4;
    img.data[i] = cc[0]; img.data[i + 1] = cc[1]; img.data[i + 2] = cc[2]; img.data[i + 3] = 255;
  }
  o.putImageData(img, 0, 0);
  o.fillStyle = 'rgba(20,50,20,.9)';
  for (const t of H.trees){ const [x, y] = miniT(t.x, t.z); if (x > -2 && y > -2 && x < W + 2 && y < Hh + 2){ o.beginPath(); o.arc(x, y, 1.6, 0, 7); o.fill(); } }
  miniBase = off;
}
function drawMini(){
  if (!miniBase || !round) return;
  mctx.drawImage(miniBase, 0, 0);
  const [px, py] = miniT(H.pin.x, H.pin.z);
  mctx.strokeStyle = '#fff'; mctx.lineWidth = 2; mctx.beginPath(); mctx.moveTo(px, py); mctx.lineTo(px, py - 14); mctx.stroke();
  mctx.fillStyle = '#ff3b3b'; mctx.beginPath(); mctx.moveTo(px, py - 14); mctx.lineTo(px + 9, py - 11); mctx.lineTo(px, py - 8); mctx.fill();
  const a = active();
  if (a && a.ball && !a.done && preview.land && (canSwing() || meter.stage > 0) && !CLUBS[a.club].putter){
    const [ax, ay] = miniT(a.ball.x, a.ball.z), [lx, ly] = miniT(preview.land.x, preview.land.z);
    mctx.setLineDash([3, 3]); mctx.strokeStyle = 'rgba(255,255,255,.85)'; mctx.beginPath(); mctx.moveTo(ax, ay); mctx.lineTo(lx, ly); mctx.stroke(); mctx.setLineDash([]);
    mctx.strokeStyle = '#ffd23f'; mctx.lineWidth = 2; mctx.beginPath(); mctx.arc(lx, ly, 5, 0, 7); mctx.stroke();
  }
  for (const p of round.players){
    if (!p.ball || (p.done && p.holedT)) continue;
    const [x, y] = miniT(p.ball.x, p.ball.z);
    mctx.fillStyle = p.kind === 'bot' ? BDB_UI : p.color; mctx.strokeStyle = '#000'; mctx.lineWidth = 1.5;
    mctx.beginPath(); mctx.arc(x, y, p === a ? 4.5 : 3.5, 0, 7); mctx.fill(); mctx.stroke();
  }
}

/* scorecard */
function fillTable(tbl, cur){
  const n = round.holes.length, split = n === 18;
  const cols = [];
  for (let i = 0; i < n; i++){ cols.push({i}); if (split && i === 8) cols.push({sum: [0, 9], label: 'Out'}); }
  if (split) cols.push({sum: [9, 18], label: 'In'});
  cols.push({sum: [0, n], label: 'Tot'});
  let html = '<tr><th></th>' + cols.map(c => `<th>${c.label || c.i + 1}</th>`).join('') + '</tr>';
  html += '<tr class="yds"><td class="name">Yards</td>' + cols.map(c => c.sum ? `<td>${round.holes.slice(c.sum[0], c.sum[1]).reduce((s, h) => s + holeYards(HOLES[h]), 0)}</td>` : `<td>${holeYards(HOLES[round.holes[c.i]])}</td>`).join('') + '</tr>';
  html += '<tr class="par"><td class="name">Par</td>' + cols.map(c => c.sum ? `<td>${round.holes.slice(c.sum[0], c.sum[1]).reduce((s, h) => s + HOLES[h].par, 0)}</td>` : `<td>${HOLES[round.holes[c.i]].par}</td>`).join('') + '</tr>';
  for (const p of round.players){
    if (round.mode === 'online' && !p.on && !p.cards.some(v => v != null)) continue;
    html += `<tr><td class="name" style="color:${p.kind === 'bot' ? BDB_UI : p.color}">${esc(p.name)}</td>` + cols.map(c => {
      if (c.sum){ const v = p.cards.slice(c.sum[0], c.sum[1]).filter(x => x != null); return `<td class="sum">${v.length ? v.reduce((s, x) => s + x, 0) : ''}</td>`; }
      const v = p.cards[c.i], par = HOLES[round.holes[c.i]].par, cls = ['s'];
      if (v != null) cls.push(v === 1 ? 'ace' : v <= par - 2 ? 'eagle' : v < par ? 'under' : v > par ? 'over' : '');
      if (c.i === cur) cls.push('cur');
      return `<td class="${cls.join(' ')}">${v ?? ''}</td>`;
    }).join('') + '</tr>';
  }
  tbl.innerHTML = html;
}
let cardTimer = null;
function showCard(title){
  if (!round) return;
  clearInterval(cardTimer);
  const done = round.phase === 'card', last = round.hi + 1 >= round.holes.length;
  $('cardEyebrow').textContent = title || 'Scorecard';
  fillTable($('cardTable'), round.hi);
  const next = $('cardNext');
  if (round.mode === 'online'){
    next.hidden = true; $('cardClose').hidden = done;
    if (done){
      let left = 5;
      const say = () => { $('cardNote').textContent = left > 0 ? (last ? `Final scores in ${left}…` : `Next hole in ${left}…`) : ''; };
      say(); cardTimer = setInterval(() => { left--; say(); if (left <= 0) clearInterval(cardTimer); }, 1000);
    } else $('cardNote').textContent = '';
  } else {
    next.hidden = !done; next.textContent = last ? 'See final card' : 'Next hole';
    $('cardClose').hidden = done;
    $('cardNote').textContent = done && !last ? `Up next: ${HOLES[round.holes[round.hi + 1]].name}, par ${HOLES[round.holes[round.hi + 1]].par}, ${holeYards(HOLES[round.holes[round.hi + 1]])} yds` : '';
  }
  $('card').hidden = false;
  if (done && round.mode !== 'online') setTimeout(() => next.focus(), 60);
}
function showBest(){ const s = BDB.scores(); $('best').textContent = s.length ? s[0].s : '–'; }

/* ---------------- title screen ---------------- */
let setup = (() => {
  try { const s = JSON.parse(store.get('golf-setup') || 'null'); if (s && Array.isArray(s.players) && s.players.length) return s; } catch(e){}
  return {players: [{name: 'You', color: COLORS[0], kind: 'human'}, {name: 'BDB', color: BDB_UI, kind: 'bot', level: 'pro'}], holes: 'all'};
})();
function saveSetup(){ store.set('golf-setup', JSON.stringify(setup)); }
function renderSetup(){
  const ul = $('roster'); ul.innerHTML = '';
  setup.players.forEach((p, i) => {
    const li = document.createElement('li');
    if (p.kind === 'bot'){
      li.innerHTML = `<span class="dot face"></span><span class="who">BDB<small>Computer</small></span><span class="lv">${Object.entries(LEVELS).map(([k, L]) => `<button type="button" data-lv="${k}" aria-pressed="${p.level === k}">${L.name}</button>`).join('')}</span><button type="button" class="x" aria-label="Remove BDB">×</button>`;
      li.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { p.level = b.dataset.lv; saveSetup(); renderSetup(); });
    } else {
      li.innerHTML = `<button type="button" class="dot" aria-label="Change shirt colour" style="background:${p.color}"></button><input maxlength="16" aria-label="Player ${i + 1} name"><button type="button" class="build" title="Player stats">${statChip(p.stats)}</button><button type="button" class="x" aria-label="Remove player">×</button>`;
      const inp = li.querySelector('input'); inp.value = p.name;
      li.querySelector('.build').onclick = () => openStats(p.name || `Player ${i + 1}`, p.stats, st => { p.stats = st; saveSetup(); renderSetup(); });
      inp.oninput = () => { p.name = inp.value.slice(0, 16); saveSetup(); };
      li.querySelector('.dot').onclick = () => {
        const used = setup.players.filter(q => q !== p).map(q => q.color);
        let k = COLORS.indexOf(p.color);
        for (let n = 0; n < COLORS.length; n++){ k = (k + 1) % COLORS.length; if (!used.includes(COLORS[k])) break; }
        p.color = COLORS[k]; saveSetup(); renderSetup();
      };
    }
    li.querySelector('.x').onclick = () => { setup.players.splice(i, 1); if (!setup.players.some(q => q.kind === 'human')) setup.players.unshift({name: 'You', color: COLORS[0], kind: 'human'}); saveSetup(); renderSetup(); };
    ul.appendChild(li);
  });
  $('addPlayer').disabled = setup.players.filter(p => p.kind === 'human').length >= 4;
  $('addBot').disabled = setup.players.some(p => p.kind === 'bot');
  $('holesSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === setup.holes));
  const sv = loadSave();
  $('resume').hidden = !sv;
  if (sv) $('resume').textContent = `Resume round · hole ${sv.hi + 1} of ${sv.holes.length}`;
}
$('addPlayer').onclick = () => {
  const used = setup.players.map(p => p.color), n = setup.players.filter(p => p.kind === 'human').length + 1;
  const botAt = setup.players.findIndex(p => p.kind === 'bot');
  const np = {name: `Player ${n}`, color: COLORS.find(c => !used.includes(c)) || COLORS[n], kind: 'human', stats: {...DEFAULT_STATS}};
  if (botAt >= 0) setup.players.splice(botAt, 0, np); else setup.players.push(np);
  saveSetup(); renderSetup();
  const ins = $('roster').querySelectorAll('input'); ins[ins.length - 1].select();
};
/* player card: spend the points */
function statChip(st){
  st = cleanStats(st);
  return `<span class="bars">${STATS.map(k => `<i style="height:${st[k.key] * 10}%"></i>`).join('')}</span><span>Stats</span>`;
}
const PRESETS = [
  {name: 'Balanced', s: {power: 5, accuracy: 5, control: 5, putting: 5, recovery: 5}},
  {name: 'Big hitter', s: {power: 9, accuracy: 3, control: 4, putting: 4, recovery: 5}},
  {name: 'Sniper', s: {power: 3, accuracy: 9, control: 6, putting: 4, recovery: 3}},
  {name: 'Short game', s: {power: 4, accuracy: 5, control: 5, putting: 9, recovery: 2}},
  {name: 'Grinder', s: {power: 4, accuracy: 5, control: 4, putting: 5, recovery: 7}},
];
let statsEdit = null;
function openStats(name, st, onDone){
  statsEdit = {st: cleanStats(st), onDone};
  $('statsTitle').textContent = name;
  renderStats();
  $('statsModal').hidden = false;
}
function renderStats(){
  const st = statsEdit.st, used = STATS.reduce((s, k) => s + st[k.key], 0), left = STAT_BUDGET - used;
  $('statsLeft').textContent = left;
  const ul = $('statsList'); ul.innerHTML = '';
  for (const k of STATS){
    const li = document.createElement('li');
    li.innerHTML = `<div class="lab"><b>${k.name}</b><small>${k.help}</small></div><button type="button" class="pm" data-d="-1" aria-label="Less ${k.name}">−</button><span class="pips" role="img" aria-label="${k.name} ${st[k.key]} of 10">${Array.from({length: STAT_MAX}, (_, i) => `<i class="${i < st[k.key] ? 'on' : ''}" data-v="${i + 1}"></i>`).join('')}</span><button type="button" class="pm" data-d="1" aria-label="More ${k.name}">+</button><span class="val">${st[k.key]}</span>`;
    const set = v => { v = Math.max(STAT_MIN, Math.min(STAT_MAX, v)); const room = left + st[k.key]; st[k.key] = Math.min(v, room); renderStats(); };
    li.querySelectorAll('.pm').forEach(b => b.onclick = () => set(st[k.key] + Number(b.dataset.d)));
    li.querySelectorAll('.pips i').forEach(b => b.onclick = () => set(Number(b.dataset.v)));
    ul.appendChild(li);
  }
  const pr = $('statsPresets'); pr.innerHTML = '';
  for (const p of PRESETS){ const b = document.createElement('button'); b.type = 'button'; b.textContent = p.name; b.onclick = () => { statsEdit.st = {...p.s}; renderStats(); }; pr.appendChild(b); }
  const c = carries(st);
  $('statsNote').textContent = `Driver carries about ${c[0].carry} yds, 7 iron ${c[6].carry} yds.` + (left > 0 ? ` ${left} point${left > 1 ? 's' : ''} still to spend.` : '');
}
$('statsDone').onclick = () => { $('statsModal').hidden = true; if (statsEdit) statsEdit.onDone(cleanStats(statsEdit.st)); statsEdit = null; };

$('addBot').onclick = () => { setup.players.push({name: 'BDB', color: BDB_UI, kind: 'bot', level: 'pro'}); saveSetup(); renderSetup(); };
$('holesSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; setup.holes = b.dataset.v; saveSetup(); renderSetup(); };
$('play').onclick = () => {
  setup.players.forEach((p, i) => { if (p.kind === 'human' && !p.name.trim()) p.name = `Player ${i + 1}`; });
  saveSetup(); store.set('golf-save', '');
  startRound('local', setup.players.map(p => ({...p, name: p.name.trim()})), SETS[setup.holes] || SETS.all);
};
$('resume').onclick = () => { const sv = loadSave(); if (sv) startRound('local', sv.players, sv.holes, sv.hi, sv.seed); };

/* lobby */
function swatches(){
  const box = $('mySwatches'); box.innerHTML = '';
  for (const c of COLORS){
    const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', 'Shirt colour ' + c); b.setAttribute('aria-pressed', c === me.color);
    b.disabled = !!roomCode;
    b.onclick = () => { me.color = c; saveMe(); swatches(); };
    box.appendChild(b);
  }
}
function saveMe(){ store.set('golf-me', JSON.stringify(me)); }
function showLobby(){
  $('myName').value = me.name; $('myName').disabled = !!roomCode; swatches();
  $('myStats').innerHTML = statChip(me.stats); $('myStats').disabled = !!roomCode;
  $('lobby').hidden = false;
  $('lobbyHide').hidden = !(round && round.mode === 'online');
}
function renderLobby(){
  const s = roomState; if (!s) return;
  const host = room && room.host;
  $('lobbyTitle').textContent = host ? 'Your room' : 'Friend’s room';
  const ul = $('lobbyPlayers'); ul.innerHTML = '';
  for (const p of s.players){
    const li = document.createElement('li'); if (!p.on) li.className = 'off';
    li.innerHTML = `<span class="dot" style="background:${p.color}"></span><span class="who"></span>${p.pid === s.host ? '<span class="tag">Host</span>' : ''}${p.pid === (room && room.pid) ? '<span class="tag">You</span>' : ''}`;
    li.querySelector('.who').textContent = p.name;
    ul.appendChild(li);
  }
  const hostName = (s.players.find(p => p.pid === s.host) || {}).name || 'the host';
  $('lobbyStatus').textContent = host ? (s.players.length > 1 ? `${s.players.length} players in. Start when everyone’s here.` : 'Room open. Send your friends the link.') : `In the room. Waiting for ${hostName} to start.`;
  const set = Object.keys(SETS).find(k => SETS[k].join() === s.holes.join()) || 'all';
  $('lobbyHoles').querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.v === set); b.disabled = !host; });
  $('startOnline').hidden = !host;
}
function resetLobbyIntro(){
  $('lobbyTitle').textContent = 'Your room';
  $('lobbyIntro').textContent = 'Make a room and send your friends the link. Up to 8 players, everyone plays the hole at the same time.';
  $('makeRoom').textContent = 'Make a room';
}
$('online').onclick = () => { $('lobbyStart').hidden = !!room; $('lobbyRoom').hidden = !room; showLobby(); };
$('lobbyCancel').onclick = () => { hide('lobby'); if (pendingJoin && !room){ pendingJoin = null; history.replaceState(null, '', location.pathname + location.search); resetLobbyIntro(); } };
$('lobbyHide').onclick = () => hide('lobby');
$('myStats').onclick = () => openStats(me.name, me.stats, st => { me.stats = st; saveMe(); $('myStats').innerHTML = statChip(st); });
$('myName').oninput = () => { me.name = $('myName').value.trim().slice(0, 16) || 'Golfer'; saveMe(); };
$('makeRoom').onclick = () => { if (pendingJoin) connectRoom(pendingJoin, false); else connectRoom(newCode(), true); };
$('copyLink').onclick = async () => {
  const inp = $('inviteLink');
  try { await navigator.clipboard.writeText(inp.value); $('copyLink').textContent = 'Copied'; setTimeout(() => $('copyLink').textContent = 'Copy link', 1500); } catch(e){ inp.select(); }
};
$('lobbyHoles').onclick = e => { const b = e.target.closest('button'); if (!b || !room || !room.host) return; lobbyHoles = b.dataset.v; room.setHoles(SETS[lobbyHoles]); };
$('startOnline').onclick = () => { if (room && room.host) room.start(); };
$('leaveRoom').onclick = leaveRoom;

const QUICK = ['Nice shot', 'Unlucky', 'Hurry up', 'BDB hits it further than that'];
for (const t of QUICK){ const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => sayChat(t); $('quick').appendChild(b); }
function sayChat(text){ if (!round || !round.room) return; const t = round.room.chat(text); if (t) addChat(round.room.pid, t); }
$('chatForm').onsubmit = e => { e.preventDefault(); const v = $('chatIn').value; $('chatIn').value = ''; $('chatIn').blur(); if (v.trim()) sayChat(v); };

/* buttons */
$('cardBtn').onclick = () => { if (round) showCard(null); };
$('cardClose').onclick = () => hide('card');
$('cardNext').onclick = () => { hide('card'); nextHole(); };
$('viewBtn').onclick = () => { cam.over = !cam.over; };
$('wrapBtn').onclick = () => { if (round && round.room) round.room.wrapUp(MAX_STROKES); };
$('menuBtn').onclick = () => { if (!round) return; $('menuNote').textContent = round.mode === 'online' ? 'Leaving takes you out of the online round.' : 'Your round is saved after every hole.'; $('menu').hidden = false; };
$('menuBack').onclick = () => hide('menu');
$('menuQuit').onclick = () => { hide('menu'); if (round && round.mode === 'online'){ leaveRoom(); return; } dropRound(); renderSetup(); BDB.showSplash(); };
$('again').onclick = () => {
  hide('end');
  if (round && round.mode === 'online'){ if (round.room.host) round.room.again(); return; }
  startRound('local', round.players.map(p => ({name: p.name, color: p.color, kind: p.kind, level: p.level, stats: p.stats})), round.holes);
};
$('toMenu').onclick = () => { hide('end'); if (round && round.mode === 'online'){ leaveRoom(); return; } dropRound(); renderSetup(); BDB.showSplash(); };
document.querySelectorAll('.k-pill, .clubcard button').forEach(b => b.addEventListener('click', () => b.blur()));
$('mute').onclick = () => { $('mute').textContent = BDB.sfx.toggle() ? 'Sound off' : 'Sound on'; };
$('mute').textContent = BDB.sfx.muted ? 'Sound off' : 'Sound on';
function changeClub(dir){
  const p = active(); if (!canSwing() || !p) return;
  let i = p.club;
  for (let n = 0; n < CLUBS.length; n++){ i = (i + dir + CLUBS.length) % CLUBS.length; if (allowed(i, p.lie) || (p.lie === GREEN && i === PUTTER)) break; }
  if (p.lie !== GREEN || i === PUTTER){ p.club = i; if (p.golfer) p.golfer.club(clubKind(i)); sfx.tick(); updateClubCard(); }
}
$('clubPrev').onclick = () => changeClub(-1);
$('clubNext').onclick = () => changeClub(1);

/* ---------------- controls ---------------- */
cv.addEventListener('contextmenu', e => e.preventDefault());
let drag = null;
cv.addEventListener('pointerdown', e => {
  if (!round) return;
  if (e.button === 0){ press(); return; }
  drag = {x: e.clientX, y: e.clientY}; cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
  const p = active();
  // aim angles grow toward the player's left, so dragging right turns the aim down
  if (canSwing() && p) p.aim -= dx * (CLUBS[p.club].putter ? .0012 : .0025);
  else cam.yawOff -= dx * .005;
  cam.pitch = Math.max(-.6, Math.min(.9, cam.pitch + dy * .004));
});
cv.addEventListener('pointerup', () => { drag = null; });
cv.addEventListener('wheel', e => { e.preventDefault(); if (Math.abs(e.deltaY) > 4) changeClub(e.deltaY > 0 ? 1 : -1); }, {passive: false});
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === 'tab' && round && $('splash').hidden){ e.preventDefault(); if ($('card').hidden) showCard(null); else if (round.phase !== 'card') hide('card'); return; }
  if (k === 'escape'){
    if (meter.stage === 1){ cancelSwing(); return; }
    if (!$('statsModal').hidden){ $('statsDone').click(); return; }
    for (const id of ['menu', 'lobby']) if (!$(id).hidden){ hide(id); return; }
    if (!$('card').hidden && round && round.phase !== 'card'){ hide('card'); return; }
    if (round && $('end').hidden && $('splash').hidden) $('menuBtn').click();
    return;
  }
  if (k === 'enter' && !$('card').hidden && !$('cardNext').hidden){ e.preventDefault(); $('cardNext').click(); return; }
  if (!round || anyOpen()) return;
  if (k === ' '){ e.preventDefault(); if (!e.repeat) press(); return; }
  if (k === 'v'){ cam.over = !cam.over; return; }
  if (k === 't' && round.mode === 'online'){ e.preventDefault(); $('chatIn').focus(); return; }
  if (k === 'w' || k === 'arrowup'){ e.preventDefault(); changeClub(-1); return; }
  if (k === 's' || k === 'arrowdown'){ e.preventDefault(); changeClub(1); return; }
  if (['arrowleft', 'arrowright', 'a', 'd', 'shift'].includes(k)){ e.preventDefault(); keys.add(k); }
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
function controls(dt){
  const p = active();
  if (!p || !canSwing()) return;
  const sp = (keys.has('shift') ? .12 : .6) * (CLUBS[p.club].putter ? .35 : 1);
  if (keys.has('arrowleft') || keys.has('a')) p.aim += sp * dt;
  if (keys.has('arrowright') || keys.has('d')) p.aim -= sp * dt;
}

/* ---------------- cameras ---------------- */
const tP = new THREE.Vector3(), tL = new THREE.Vector3();
function updateCamera(dt){
  if (!round || !H){
    // title: slow drift over a hole
    if (!H) return;
    const t = performance.now() / 1000 * .03, q = H.along(H.len * (.35 + .3 * Math.sin(t)));
    tP.set(q.x + Math.cos(t * 3) * 60, heightAt(H, q.x, q.z) + 35, q.z - 80); tL.set(H.pin.x, H.pin.y, H.pin.z);
    cam.pos.lerp(tP, 1 - Math.exp(-dt * .8)); cam.look.lerp(tL, 1 - Math.exp(-dt * .8));
    camera.position.copy(cam.pos); camera.lookAt(cam.look); skyFollow(dt); return;
  }
  const p = active();
  let k = 4;
  if (round.phase === 'intro'){
    introT += dt;
    const u = Math.min(1, introT / 4.6), s = H.len * (1 - u) + 0;
    const q = H.along(Math.max(0, s));
    tP.set(q.x - q.dx * 30, heightAt(H, q.x, q.z) + 34 - u * 12, q.z - q.dz * 30);
    tL.set(q.x + q.dx * 40, heightAt(H, q.x, q.z), q.z + q.dz * 40);
    if (introT < .05){ cam.pos.copy(tP); cam.look.copy(tL); }
    k = 3;
    if (u >= 1) endIntro();
  } else if (cam.follow && (cam.follow.flying || cam.holdT < 1.1) && ['flight', 'putt-watch'].includes(cam.mode)){
    const f = cam.follow, b = f.ball;
    if (!f.flying) cam.holdT += dt;
    const hv = Math.hypot(b.vx, b.vz), dx = hv > .5 ? b.vx / hv : Math.sin(f.aim), dz = hv > .5 ? b.vz / hv : Math.cos(f.aim);
    const g = heightAt(H, b.x, b.z);
    if (cam.mode === 'putt-watch'){ tP.set(b.x - dx * 3.2, g + 1.5, b.z - dz * 3.2); tL.set(b.x, b.y, b.z); k = 3; }
    else { const up = Math.max(0, b.y - g); tP.set(b.x - dx * 12, b.y + 3.5 + up * .15, b.z - dz * 12); tL.set(b.x, b.y, b.z); k = b.mode === 'air' ? 2.2 : 2.6; }
  } else if (p && p.ball){
    if (!p.done || round.mode !== 'online'){
      const putt = CLUBS[p.club].putter, a = p.aim + cam.yawOff, ax = Math.sin(a), az = Math.cos(a), b = p.ball;
      const g = heightAt(H, b.x, b.z);
      if (cam.over){
        const L = preview.land && !putt ? preview.land : {x: H.pin.x, z: H.pin.z};
        const mx = (b.x + L.x) / 2, mz = (b.z + L.z) / 2, d = Math.hypot(L.x - b.x, L.z - b.z) + 20;
        tP.set(mx - ax * d * .45, g + d * .55 + 12, mz - az * d * .45); tL.set(mx, heightAt(H, mx, mz), mz); k = 2.5;
      } else if (putt){
        const back = 3.6 * (1 + cam.pitch * .3), side = .55;
        tP.set(b.x - ax * back - az * side, g + 1.4 + cam.pitch * 1.5, b.z - az * back + ax * side); tL.set(b.x + ax * 6, g + .2, b.z + az * 6);
      } else {
        // stand behind and a little right of the ball so the golfer is off to the left, side-on
        const back = 6.4, side = 1.1;
        tP.set(b.x - ax * back - az * side, g + 2.4 + cam.pitch * 3, b.z - az * back + ax * side); tL.set(b.x + ax * 45, g + 3 - cam.pitch * 6, b.z + az * 45);
      }
    } else {
      // done online: watch the green
      tP.set(H.pin.x - 24, H.pin.y + 16, H.pin.z - 24); tL.set(H.pin.x, H.pin.y, H.pin.z); k = 1.5;
    }
  }
  const gy = heightAt(H, tP.x, tP.z) + 1.2;
  if (tP.y < gy) tP.y = gy;
  cam.pos.lerp(tP, 1 - Math.exp(-dt * k)); cam.look.lerp(tL, 1 - Math.exp(-dt * k));
  camera.position.copy(cam.pos); camera.lookAt(cam.look);
  // shadows follow the action
  const fo = cam.follow && cam.follow.flying ? cam.follow.ball : p && p.ball ? p.ball : H.tee;
  sky.sun.position.set(fo.x + 60, (fo.y || 0) + 120, fo.z - 40); sky.sun.target.position.set(fo.x, fo.y || 0, fo.z);
  skyFollow(dt);
}
// the sun and the clouds stay put relative to the camera, like the sky does
function skyFollow(dt){
  sky.disc.position.set(camera.position.x + 600, camera.position.y + 1200, camera.position.z - 400); sky.disc.lookAt(camera.position);
  sky.clouds.position.set(camera.position.x, 0, camera.position.z); sky.clouds.rotation.y += dt * .002;
}

/* ---------------- drawing players ---------------- */
function drawPlayers(dt){
  const a = active();
  for (const p of round.players){
    if (!p.mesh || !p.ball) continue;
    const b = p.ball;
    // ball
    let y = b.y + .04;
    if (p.holedT){ p.holedT = Math.min(1, p.holedT + dt * 2); y = heightAt(H, H.pin.x, H.pin.z) + .04 - p.holedT * .15; }
    p.mesh.position.set(b.x, y, b.z);
    p.mesh.visible = p.on !== false && !(p.holedT >= 1) && !(round.mode === 'online' && p.done && !p.flying);
    const cd = camera.position.distanceTo(p.mesh.position);
    p.mesh.scale.setScalar(Math.max(1, cd / 10));
    // a soft glow so the ball can be followed in the air and found from far away
    p.halo.visible = p.mesh.visible && (p.flying || cd > 18);
    p.halo.position.copy(p.mesh.position); p.halo.scale.setScalar(Math.max(.25, cd * .014));
    p.peg.visible = p.mesh.visible && p.lie === TEE && !p.flying && p.ball.mode === 'rest';
    p.peg.position.set(b.x, heightAt(H, b.x, b.z) + .02, b.z);
    // trail while it flies
    if (p.flying){
      const arr = p.trail.geometry.attributes.position;
      if (p.trailN < 400 && (p.trailN === 0 || Math.hypot(arr.array[(p.trailN - 1) * 3] - b.x, arr.array[(p.trailN - 1) * 3 + 1] - b.y, arr.array[(p.trailN - 1) * 3 + 2] - b.z) > .6)){
        arr.array[p.trailN * 3] = b.x; arr.array[p.trailN * 3 + 1] = b.y + .04; arr.array[p.trailN * 3 + 2] = b.z; p.trailN++; arr.needsUpdate = true; p.trail.geometry.setDrawRange(0, p.trailN);
        p.trailPts = arr.array.slice(0, p.trailN * 3);
      }
      p.trail.material.opacity = .9;
    } else p.trail.material.opacity = Math.max(0, p.trail.material.opacity - dt * .35);
    // golfer: at his ball when it's resting, otherwise where he swung from
    const g = p.golfer;
    if (g){
      const at = a && (a.flying || a.swingAnim) && a.prev ? a.prev : a && a.ball;   // where the player in play is standing
      const crowded = p !== a && at && !a.done && Math.hypot(at.x - b.x, at.z - b.z) < 2.5 && !p.swingAnim;
      const show = p.on !== false && !(p.done && !p.swingAnim && !g.mood) && !crowded;
      g.root.visible = show;
      if (p.swingAnim){
        p.swingAnim.t += dt;
        const putt = CLUBS[p.club].putter, end = putt ? -.55 : -2.5;
        const t = p.swingAnim.t / (putt ? .45 : .35);
        g.swing = t < 1 ? p.swingAnim.from + (end - p.swingAnim.from) * Math.min(1, t * 1.4) : end;
        if (p.swingAnim.t > 1.6){ p.swingAnim = null; g.swing = 0; }
      } else if (meter.who === p && (meter.stage === 1 || meter.stage === 2)){
        const putt = CLUBS[p.club].putter, top = putt ? .6 : 2.35;
        g.swing = meter.stage === 1 ? Math.min(1.1, meter.u) * top : Math.max(0, meter.u) / Math.max(.01, meter.power) * Math.min(1.1, meter.power) * top;
        g.place(b.x, heightAt(H, b.x, b.z), b.z, p.aim, putt);
      } else if (!p.flying && !p.done){
        g.place(b.x, heightAt(H, b.x, b.z), b.z, p.aim, CLUBS[p.club].putter);
        if (!g.mood) g.swing = 0;
      }
      g.update(dt);
    }
    // name tags for everyone but the player whose shot it is
    p.tag.visible = p.mesh.visible && round.players.length > 1 && (p !== a || cam.over || round.phase === 'intro') && !(p !== a && a && a.ball && Math.hypot(a.ball.x - b.x, a.ball.z - b.z) < 2.5 && !cam.over);
    p.tag.position.set(b.x, y + (g && g.root.visible ? 2.2 : .5), b.z);
    const s = Math.max(1, cd / 9) * .9; p.tag.scale.set(s, s * .25, 1);
  }
}

/* ---------------- main loop ---------------- */
let last = performance.now(), clock = 0, birdT = 4;
// if frames are slow, step the picture down: fewer pixels first, then smaller shadows
const perf = {t: 0, n: 0, level: 0};
function watchSpeed(raw){
  if (loadingHole || document.hidden || raw > .5) return;
  perf.t += raw; perf.n++;
  if (perf.t < 3) return;
  const fps = perf.n / perf.t; perf.t = 0; perf.n = 0;
  if (fps < 28 && perf.level === 0){ perf.level = 1; renderer.setPixelRatio(1); resize(); }
  else if (fps < 24 && perf.level === 1){ perf.level = 2; cv.style.filter = 'none'; sky.sun.shadow.mapSize.set(1024, 1024); if (sky.sun.shadow.map){ sky.sun.shadow.map.dispose(); sky.sun.shadow.map = null; } }
  else if (fps < 20 && perf.level === 2){ perf.level = 3; renderer.setPixelRatio(.8); resize(); }
}
function frame(now){
  const raw = (now - last) / 1000;
  const dt = Math.min(.05, raw); last = now; clock += dt;
  watchSpeed(raw);
  if (round && H && !loadingHole){
    controls(dt);
    runMeter(dt);
    if (round.mode !== 'online'){ runBot(dt); runBotMeter(dt); }
    physics(dt);
    drawPlayers(dt);
    const p = active();
    if (p && p.ball && !p.done && (round.phase === 'aim' || round.phase === 'swing')) updatePreview(p); else { reticle.visible = false; dots.forEach(d => d.visible = false); }
    world.update(clock, dt, windV);
    hud();
    drawMini();
    if (p && world.pole){ const near = p.ball && Math.hypot(p.ball.x - H.pin.x, p.ball.z - H.pin.z) < 6 && CLUBS[p.club].putter; world.pole.material.opacity = world.flag.material.opacity = near ? .3 : 1; world.beacon.visible = !near && Math.hypot(camera.position.x - H.pin.x, camera.position.z - H.pin.z) > 40; }
    birdT -= dt; if (birdT < 0){ birdT = 3 + Math.random() * 8; if (H.theme !== 'coast' || Math.random() < .4) sfx.bird(); }
  } else if (world && H) world.update(clock, dt, windV);
  updateCamera(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ---------------- start ---------------- */
BDB.init({game: 'golf', extra: [
  "BDB says golf doesn't count because there's no defence.",
  "He tried to dunk the ball into the cup. Twice.",
  "BDB's handicap is officially 'yes'.",
  "He yelled 'Fore!' on the putting green.",
  "BDB calls his slice a 'power fade'. It's a slice.",
  "BDB replaced a divot once. It was someone else's.",
]});
showBest();
renderSetup();
// a hole behind the title screen
setTimeout(() => {
  if (round) return;
  H = buildHole(HOLES[0], 0);
  world = buildWorld(scene, H, {number: 1, yards: holeYards(HOLES[0]), face: BDB.faceImg});
  cam.pos.set(H.tee.x - 60, 40, H.tee.z - 60); cam.look.set(H.pin.x, 0, H.pin.z);
}, 0);
function joinFromHash(){
  const code = location.hash.slice(1).toLowerCase();
  if (!validCode(code) || code === roomCode) return;
  let host = false; try { host = sessionStorage.getItem('golf-host-' + code) === '1'; } catch(e){}
  if (host || pendingJoin === code) return connectRoom(code, host);
  pendingJoin = code;
  $('lobbyTitle').textContent = 'You’re invited';
  $('lobbyIntro').textContent = 'Pick your name and shirt colour, then jump in. Everyone plays the hole at the same time.';
  $('makeRoom').textContent = 'Join the room';
  $('lobbyStart').hidden = false; $('lobbyRoom').hidden = true;
  showLobby();
  setTimeout(() => $('myName').select(), 50);
}
joinFromHash();
addEventListener('hashchange', joinFromHash);
requestAnimationFrame(frame);

// hook for automated checks
window.__golf = {
  get round(){ return round; }, get H(){ return H; }, get wind(){ return windV; }, get meter(){ return meter; }, get cam(){ return cam; }, get room(){ return room; },
  canSwing, skipIntro: endIntro,
  hit(club, power, ang, acc = 0){ if (!canSwing()) return false; const p = active(); meter.power = power; swingNow(p, {club, power, ang, acc}); return true; },
  loadHole: i => loadHole(i),
};
