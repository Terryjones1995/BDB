/* BDB Golf: the round, the swing meter, cameras, HUD, BDB's turns and online rounds.
   terrain.mjs makes the land, ball.mjs flies the ball, scenery.js, golfer.js and effects.js draw it, net.mjs connects friends. */
import * as THREE from 'three';
import {HOLES, COURSES, holeOf, windFor, deal, dice, holeYards} from './course.mjs';
import {makeWeather, forecast, blow, SKIES, WX} from './weather.js';
import {buildHole, heightAt, surfaceAt, slopeAt, treesNear, LIE, YD, GREEN, FRINGE, TEE, WATER, OB, SAND, ROUGH, DEEP, PATH, FAIRWAY} from './terrain.mjs';
import {CLUBS, launch, setRules, grace, tempo, readLie, lieWords, newBall, strike, step, simulate, DT, STATS, STAT_BUDGET, STAT_MIN, STAT_MAX, DEFAULT_STATS, cleanStats, mods, carries, puttNeed, puttRange, puttPower, rollOf, powerTable, powerFor, distAt, CUP} from './ball.mjs';
import {plan, shake, LEVELS} from './bot.mjs';
import {buildWorld, makeSky, makeBag, loadScenery, preload, rng, clouds as cloudPics} from './scenery.js';
import {makeGolfer, loadGolfers, traits} from './golfer.js';
import {makeTracer, makeEffects} from './effects.js';
import {makeFilm, overlay} from './film.js';
import {openRoom, newCode, validCode} from './net.mjs';

const $ = id => document.getElementById(id);
const store = BDB.store;
const COLORS = ['#ff8a2b', '#4cc9f0', '#f72585', '#7bd34f', '#ffd23f', '#9b5de5', '#f4f4f4', '#e63946'];
const BDB_SHIRT = '#1f4186', BDB_UI = '#7fa6ff';
// how long a round is. Every new game deals a fresh course; 'og' is the original eighteen, in order
const SETS = ['18', '9', '3', 'og'], setOf = v => SETS.includes(v) ? v : v === 'front' || v === 'back' ? '9' : '18', dealt = (set, seed) => set === 'og' ? [...HOLES.keys()] : deal(Number(set) || 18, seed), newSeed = () => (Math.random() * 2 ** 31) >>> 0;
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
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.CustomToneMapping;   // the film curve lives in scenery.js
renderer.toneMappingExposure = 1.18;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, .12, 8000);
const sky = makeSky(scene, renderer), fx = makeEffects(scene), film = makeFilm(renderer);
let round = null;            // {mode, holes, hi, players, turn, phase, room, seed}

/* ---------------- picture quality ---------------- */
// a ladder from best to lightest. Auto starts where this graphics chip should be happy and steps down if it isn't.
const RUNGS = [{px: 1.5, blades: 1, shadow: 2048, near: 15, film: {on: true, aa: 4, dof: true, sharp: .35}}, {px: 1, blades: .7, shadow: 1536, near: 12, film: {on: true, aa: 4, dof: true, sharp: .35}}, {px: 1, blades: .4, shadow: 1024, near: 8, film: {on: true, aa: 2, dof: false, sharp: .3}}, {px: .85, blades: .2, shadow: 768, near: 6, film: {on: false}}, {px: .7, blades: 0, shadow: 512, near: 4, film: {on: false}}], FIXED = {high: 0, medium: 2, low: 4};
const chip = (() => { try { const g = renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); } catch(e){ return ''; } })();
const gfx = {pref: ['high', 'medium', 'low'].includes(store.get('golf-gfx')) ? store.get('golf-gfx') : 'auto', rung: 0, tried: [], locked: false};
const firstRung = () => { const s = parseInt(store.get('golf-gfx-auto'), 10); return s >= 0 && s < RUNGS.length ? s : /swiftshader|llvmpipe|software|basic render/i.test(chip) ? 3 : /mali|adreno|powervr/i.test(chip) ? 2 : /intel/i.test(chip) && !/arc|iris|xe/i.test(chip) ? 1 : 0; };
function setRung(i){
  gfx.rung = i; const q = RUNGS[i], m = sky.sun.shadow; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.px));
  if (m.mapSize.x !== q.shadow){ m.mapSize.set(q.shadow, q.shadow); if (m.map){ m.map.dispose(); m.map = null; } }
  film.set(q.film); if (world) world.blades(q.blades); weather.detail([1, .8, .55, .35, .25][i]); resize();
}
function setGfx(v){ gfx.pref = v; store.set('golf-gfx', v); gfx.tried = []; gfx.locked = false; if (v === 'auto') store.set('golf-gfx-auto', ''); setRung(v === 'auto' ? firstRung() : FIXED[v]); drawGfx(); }
function drawGfx(){ for (const b of document.querySelectorAll('#gfxSeg button')) b.setAttribute('aria-pressed', String(b.dataset.v === gfx.pref)); }

const bufSize = new THREE.Vector2(1920, 1080);
function resize(){
  const r = stage.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height); bufSize.set(w, h);
  document.body.classList.toggle('titling', !round); stage.style.setProperty('--s', Math.max(.68, Math.min(1.15, h / 930, w / 1460)).toFixed(3));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // sit the picture a little high so the ball stays clear of the swing bar; on the title, slide it right to make room for the sign-in sheet
  camera.setViewOffset(w, h, round || w < 900 ? 0 : Math.round(-w * .20), Math.round(h * (round ? .128 : .03)), w, h); camera.updateProjectionMatrix();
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
// rain and wind in the background: one loop of noise through two filters, faded up and down with the weather
let airs = null;
function airLoop(){
  const a = ac(); if (!a) return null; if (airs) return airs;
  const R = a.sampleRate, b = a.createBuffer(2, R * 3, R); for (let c = 0; c < 2; c++){ const d = b.getChannelData(c), fade = R * .25; for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; for (let i = 0; i < 900; i++){ const o = Math.floor(Math.random() * (d.length - 90)), v = .8 + Math.random() * 2; for (let j = 0; j < 60; j++) d[o + j] += Math.sin(j * (.5 + v * .12)) * Math.exp(-j / 14) * v; } for (let i = 0; i < fade; i++){ const k = i / fade; d[i] = d[i] * k + d[d.length - fade + i | 0] * (1 - k); } }
  const line = (type, f, q) => { const s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; s.loop = true; s.loopEnd = 2.75; s.playbackRate.value = type === 'lowpass' ? .5 : 1; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(a.destination); s.start(0, Math.random() * 2); return {fl, g}; };
  return airs = {rain: line('highpass', 1700, .3), low: line('bandpass', 620, .5), wind: line('lowpass', 340, 2.2), t: 0};
}
/* the sound of the strike: a few ringing tones that die at once, a burst of noise, whatever the club digs up, and for the driver a slap back off the trees */
const HITS = {
  drive: {ring: [[1510, .55, .050], [2680, .80, .042], [3950, .62, .034], [5630, .40, .024], [7480, .22, .016], [318, .55, .030], [158, .95, .050]], crack: [1.25, .0048, .75], dig: [0, .05, .1], echo: .20, len: .75},
  iron: {ring: [[2870, .34, .016], [4730, .46, .012], [6950, .30, .008], [236, .62, .028], [112, .95, .042]], crack: [1.1, .0040, .85], dig: [.42, .060, .10], echo: .09, len: .55},
  thick: {ring: [[2100, .10, .010], [205, .60, .034], [96, 1.0, .055]], crack: [.45, .0060, .40], dig: [.95, .115, .24], echo: .04, len: .5},
  sand: {ring: [[170, .55, .030], [84, .80, .050]], crack: [.35, .0060, .45], dig: [1.10, .150, .55], echo: .03, len: .55},
  putt: {ring: [[1180, .55, .024], [2410, .30, .014], [430, .42, .026], [3900, .12, .008]], crack: [.28, .0022, .6], dig: [0, .02, .1], echo: 0, len: .18},
};
const hitBufs = {};
function strikeSound(kind, vol, pitch = 1){
  const a = ac(); if (!a) return; let b = hitBufs[kind];
  if (!b){ const H_ = HITS[kind], R = a.sampleRate, n = Math.floor(R * H_.len), d = new Float32Array(n); let lo = 0, last = 0; for (let i = 0; i < n; i++){ const t = i / R, at = Math.min(1, t / .0004); let v = 0; for (const [f, g, dec] of H_.ring) v += g * Math.sin(6.2832 * f * t) * Math.exp(-t / dec); const w = Math.random() * 2 - 1, hp = w - last; last = w; v += H_.crack[0] * Math.exp(-t / H_.crack[1]) * (w * (1 - H_.crack[2]) + hp * H_.crack[2] * .7); lo += (w - lo) * H_.dig[2]; v += H_.dig[0] * Math.exp(-t / H_.dig[1]) * Math.min(1, t / .004) * lo * 1.9; d[i] = v * at; }
    if (H_.echo){ let q = 0; const src = d.slice(); for (const [dt, g] of [[.083, 1], [.137, .7], [.229, .45], [.331, .25]]){ const o = Math.floor(dt * R); q = 0; for (let i = 0; i + o < n; i++){ q += (src[i] - q) * .22; d[i + o] += q * H_.echo * g * 2; } } }
    let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] / m * 1.5) * .8 * Math.min(1, (n - i) / (R * .03)); b = hitBufs[kind] = a.createBuffer(1, n, R); b.getChannelData(0).set(d); }
  const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; s.playbackRate.value = pitch; g.gain.value = vol; s.connect(g).connect(a.destination); s.start();
}
const sfx = {
  air(rain, wind, dt){
    if (BDB.sfx.muted || document.hidden){ if (airs) for (const k of ['rain', 'low', 'wind']) airs[k].g.gain.value = 0; return; } const want = rain > .02 || wind > 4; if (!airs && (!want || !actx)) return; const q = airLoop(); if (!q) return; q.t += dt;
    const k = Math.min(1, dt * 1.5), to = (n, v) => { n.value += (v - n.value) * k; }, gust = .6 + .4 * Math.sin(q.t * .7) * Math.sin(q.t * .31 + 1); to(q.rain.g.gain, rain * .055); to(q.low.g.gain, rain * .05); to(q.wind.g.gain, Math.max(0, Math.min(1, (wind - 3) / 9)) * .22 * gust); q.wind.fl.frequency.value = 240 + 260 * gust;
  },
  thunder(near){ const a = ac(); if (!a) return; const R = a.sampleRate, L = 3.6 + (1 - near) * 2, b = a.createBuffer(1, Math.floor(R * L), R), d = b.getChannelData(0), rolls = Array.from({length: 7}, (_, i) => [i * .32 + Math.random() * .5, .3 + Math.random() * .8]); let lp = 0, l2 = 0; for (let i = 0; i < d.length; i++){ const t = i / R; let e = Math.exp(-t * 7) * 1.6 * near; for (const [s, v] of rolls) if (t > s) e += v * Math.exp(-(t - s) * 2.3); const c = .012 + .22 * near * Math.exp(-t * 5); lp += ((Math.random() * 2 - 1) - lp) * c; l2 += (lp - l2) * .4; d[i] = l2 * e * Math.min(1, (L - t) * 1.2) * 5; } const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; g.gain.value = .25 + .45 * near; s.connect(g).connect(a.destination); s.start(); },
  whoosh(){ hiss(.25, .25, 900, 0, .6, .5); },
  // club on ball, and what was under the ball. how hard, 0 to 1
  drive(k = 1){ strikeSound('drive', .30 + .55 * k, .97 + Math.random() * .06); },
  iron(k = 1, lie = FAIRWAY){ strikeSound(lie === SAND ? 'sand' : lie === ROUGH || lie === DEEP ? 'thick' : 'iron', .26 + .52 * k, .95 + Math.random() * .1); },
  putt(p){ strikeSound('putt', .22 + .4 * Math.min(1, p), 1.04 - .08 * p); },
  land(v){ blip(140, .08, 'sine', Math.min(.2, .04 + v * .01), -50); },
  tree(){ hiss(.35, .35, 1800, 0, .5); blip(300, .05, 'square', .04); },
  splash(){ hiss(.6, .55, 800); hiss(.35, .35, 260, .05); },
  cup(){ blip(700, .08, 'triangle', .14, -300); blip(520, .1, 'triangle', .12, -250, .09); blip(340, .14, 'sine', .12, -150, .2); },
  cheer(n = 1){ hiss(2.2 * n, .35, 1400, 0, .3, .25); hiss(1.8 * n, .25, 700, .1, .4, .3); },
  aww(){ blip(330, .7, 'sawtooth', .025, -120); hiss(1.2, .15, 500, 0, .4, .3); },
  // a crowd clapping: a few hundred little slaps, thick at first and then thinning out
  applause(vol = 1){ const a = ac(); if (!a) return; const R = a.sampleRate, L = 2.9, b = a.createBuffer(2, Math.floor(R * L), R); for (let c = 0; c < 2; c++){ const d = b.getChannelData(c); for (let i = 0; i < 300; i++){ const t = L * .92 * Math.random() ** 1.35, n = 120 + Math.random() * 260 | 0, o = Math.floor(t * R), v = (.15 + Math.random() * .5) * Math.min(1, t * 5 + .2) * (1 - t / L); let s = 0; for (let q = 0; q < n * 3 && o + q < d.length; q++){ s = s * .45 + (Math.random() * 2 - 1) * .55; d[o + q] += s * v * Math.exp(-q / n); } } } const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = .45; g.gain.value = .55 * vol; s.connect(f).connect(g).connect(a.destination); s.start(a.currentTime + .12); },
  ace(){ [523, 659, 784, 1046, 1318].forEach((f, i) => blip(f, .16, 'square', .045, 0, i * .09)); },
  tick(){ blip(900, .03, 'square', .02); },
  // the press: bright when it was in the green, duller the further out it was
  click(a){ if (!a){ blip(1320, .05, 'sine', .07); blip(1980, .10, 'sine', .05, 0, .045); } else blip(a < .18 ? 880 : a < .5 ? 560 : 330, .07, 'triangle', .07); },
  lip(){ blip(900, .05, 'triangle', .1); blip(640, .05, 'triangle', .07, 0, .05); },
  bird(){ const f = 2400 + Math.random() * 1500; blip(f, .09, 'sine', .015, 600); blip(f * 1.1, .08, 'sine', .012, -500, .12); },
};

const weather = makeWeather(scene, sfx);
// one light for everything: the golfers' sun and sky follow the weather, and the camera opens up a little when it gets dark
let skyKey = '';
function daylight(){ const w = weather.now; sky.light(w, WX.uWr.value.y, weather.flash); renderer.toneMappingExposure = 1.18 * (1 + .36 * (1 - Math.min(1, w.sun * .62 + w.sky * .38))); }
const SKYPIC = {
  sun: '<circle cx="12" cy="12" r="4.6" fill="#ffd23f"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" stroke="#ffd23f" stroke-width="2" stroke-linecap="round"/>',
  puff: c => `<path d="M7 19a4.2 4.2 0 0 1-.5-8.4A5.8 5.8 0 0 1 17.700 11 4 4 0 0 1 17.500 19z" fill="${c}"/>`, drops: '<path d="M8 20.500l-1 2.500M12.500 20.500l-1 2.500M17 20.500l-1 2.500" stroke="#7cc4ff" stroke-width="1.800" stroke-linecap="round"/>',
};
const skyPic = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${{sunny: SKYPIC.sun, cloudy: `<g transform="translate(5 -3) scale(.8)">${SKYPIC.sun}</g>${SKYPIC.puff('#fff')}`, grey: SKYPIC.puff('#c9d3d0'), fog: '<path d="M4 8h16M2.500 12h15M6 16h15.500M4 20h12" stroke="#dfe7e3" stroke-width="2.200" stroke-linecap="round"/>', rain: `<g transform="translate(0 -3)">${SKYPIC.puff('#c9d3d0')}${SKYPIC.drops}</g>`, storm: `<g transform="translate(0 -3)">${SKYPIC.puff('#9fb0b4')}<path d="M13 15l-4 5.500h3l-1.500 4.500 5-6.500h-3l2-3.500z" fill="#ffd23f"/></g>`, clearing: `<path d="M2.500 19a9.500 9.500 0 0 1 19 0" stroke="#ff6a5a" stroke-width="2" fill="none"/><path d="M5 19a7 7 0 0 1 14 0" stroke="#ffd23f" stroke-width="2" fill="none"/><path d="M7.500 19a4.500 4.500 0 0 1 9 0" stroke="#6fb7ff" stroke-width="2" fill="none"/>`}[k]}</svg>`;
function drawSky(){
  const k = round.sky[round.hi], n = round.sky[round.hi + 1], turn = n && n !== k && weather.t > 35, key = k + (turn ? n : ''); if (key === skyKey) return; skyKey = key;
  $('iSky').innerHTML = skyPic(k) + '<span></span>'; $('iSky').lastChild.textContent = SKIES[k].name; $('iSky').title = SKIES[k].wet ? 'Wet ground: the ball stops sooner' : ''; $('iNext').textContent = turn ? ({sunny: 'Sun coming out', cloudy: 'Breaking up', grey: 'Clouding over', fog: 'Fog coming in', rain: k === 'storm' ? 'Easing off' : 'Rain coming', storm: 'Storm coming', clearing: 'Clearing soon'}[n]) : SKIES[k].wet > .5 ? 'Wet ground' : '';
}

/* ---------------- state ---------------- */
let H = null, world = null, wind = {dir: 0, speed: 0}, windV = {x: 0, z: 0};
let phaseT = 0, introT = 0, loadingHole = false;
const cam = {mode: 'title', pos: new THREE.Vector3(0, 40, -60), look: new THREE.Vector3(), view: 'ball', follow: null, holdT: 0, yawOff: 0, pitch: 0, orbit: 0};
// stage 0: lining up. 1: the club swings back and forth, waiting for the press. 2: coming down. 3: hit.
const meter = {stage: 0, ph: 0, v: 0, w: .17, power: 0, t: 0, n: 0, pow: u => u, tm: 0, who: null, auto: null, note: null};
const BAR = u => u / 1.1 * 100;                        // power to % along the bar, which runs to 110%
const aimHelp = {key: '', reach: null, u: 1, table: null, R: 1, pow: u => u, at: u => u};      // reach: the power that gets to the target. u: the power it is set to
let keys = new Set(), botJob = null;

const holeNo = () => round.hi + 1;
const toParOf = p => { let s = 0, any = false; round.holes.forEach((hix, i) => { const v = p.cards[i]; if (v != null){ s += v - holeOf(hix).par; any = true; } }); return any ? s : null; };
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
// name plates over the other players, in the scoreboard's colours
function tagTex(text, color){
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d'); x.font = '800 54px Figtree, system-ui, sans-serif';
  const tw = Math.min(480, x.measureText(text).width + 96), l = (512 - tw) / 2;
  x.fillStyle = '#0c3b2b'; x.beginPath(); x.roundRect(l, 10, tw, 84, 18); x.fill(); x.beginPath(); x.moveTo(238, 92); x.lineTo(256, 114); x.lineTo(274, 92); x.fill();
  x.fillStyle = color; x.beginPath(); x.roundRect(l + 18, 32, 14, 40, 7); x.fill();
  x.fillStyle = '#fbf6e6'; x.textBaseline = 'middle'; x.fillText(text, l + 48, 54, tw - 72);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function dress(p, i){
  const bdb = p.kind === 'bot';
  p.look = {shirt: bdb ? BDB_SHIRT : p.color, trim: bdb ? '#ff8a2b' : ['#ffffff', '#14213d', '#ffffff', '#1b1b22'][i % 4], pattern: bdb ? 0 : [1, 3, 2, 0][i % 4], pants: bdb ? '#23242c' : ['#cbbd9f', '#3a4256', '#e6e2d8', '#4d5a52'][i % 4], hat: p.color, face: bdb ? 'bdb' : 'plain', seed: i};
  loadGolfers().then(() => addGolfer(p)).catch(e => console.error(e));
  const mat = bdb ? new THREE.MeshStandardMaterial({map: faceTex, roughness: .35}) : new THREE.MeshStandardMaterial({color: 0xffffff, roughness: .3, emissive: new THREE.Color(p.color), emissiveIntensity: .12});
  p.mesh = new THREE.Mesh(ballGeo, mat); p.mesh.castShadow = true; scene.add(p.mesh);
  p.halo = new THREE.Sprite(new THREE.SpriteMaterial({map: haloTex, color: new THREE.Color(bdb ? '#ffd23f' : '#ffffff'), depthWrite: false, transparent: true})); p.halo.renderOrder = 6; scene.add(p.halo);
  p.peg = new THREE.Mesh(pegGeo, pegMat); scene.add(p.peg);
  p.tag = new THREE.Sprite(new THREE.SpriteMaterial({map: tagTex(p.name, bdb ? BDB_UI : p.color), depthTest: false, transparent: true, toneMapped: false})); p.tag.renderOrder = 10; overlay(p.tag); scene.add(p.tag);
  p.trail = makeTracer(bdb ? '#ffb31a' : p.color); scene.add(p.trail.mesh);
  p.bag = makeBag(bdb ? BDB_SHIRT : p.color, bdb ? 'BDB' : 'GOLF'); p.bag.visible = false; scene.add(p.bag);
}
// his bag goes down a couple of steps to his left, never on the green
function dropBag(p){
  const a = p.aim, L = [Math.cos(a), -Math.sin(a)], x = p.ball.x + L[0] * 2.9 + Math.sin(a) * 2.5, z = p.ball.z + L[1] * 2.9 + Math.cos(a) * 2.5, t = surfaceAt(H, x, z); p.bagOk = ![GREEN, FRINGE, WATER, OB, SAND].includes(t) && p.lie !== GREEN; if (p.bagOk){ p.bag.position.set(x, heightAt(H, x, z), z); p.bag.rotation.y = a + 2.2; }
}
function addGolfer(p){
  if (p.golfer || !p.mesh || !round || !round.players.includes(p)) return;
  // everyone comes to the next tee looking like somebody else. Same dice for everyone in the room, so friends see the same thing
  const i = round.players.indexOf(p), r = dice((Math.imul(round.seed ^ (round.hi + 1) * 7919, 2654435761) ^ (i + 1) * 104729) >>> 0);
  p.look.look = traits(r, p.look.face === 'bdb'); p.lookAt = round.hi; p.golfer = makeGolfer(p.look); scene.add(p.golfer.root);
  if (H && p.ball){ p.golfer.club(clubKind(p.club)); p.golfer.place(p.ball.x, heightAt(H, p.ball.x, p.ball.z), p.ball.z, p.aim, ground); }
}
const ground = (x, z) => Math.max(heightAt(H, x, z), H.waterY - .05);      // nobody wades in
function undress(p){
  if (p.bag){ scene.remove(p.bag); p.bag.userData.drop(); p.bag = null; }
  if (p.golfer){ scene.remove(p.golfer.root); p.golfer.dispose(); }
  for (const o of [p.halo, p.peg]) if (o){ scene.remove(o); if (o.isSprite) o.material.dispose(); }
  p.halo = p.peg = null;
  if (p.trail){ scene.remove(p.trail.mesh); p.trail.dispose(); }
  for (const o of [p.mesh, p.tag]) if (o){ scene.remove(o); if (o.geometry !== ballGeo) o.geometry && o.geometry.dispose(); if (o.material.map && o.material.map !== faceTex) o.material.map.dispose(); o.material.dispose(); }
  p.golfer = p.mesh = p.tag = p.trail = null;
}

/* ---------------- aim preview ---------------- */
// a line that keeps the same thickness on screen, with dashes that run toward the target
function ribbon(n, color, width, opts = {}){
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), nxt = new Float32Array(n * 6), side = new Float32Array(n * 2), len = new Float32Array(n * 2), idx = [];
  for (let i = 0; i < n; i++){ side[i * 2] = 1; side[i * 2 + 1] = -1; if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('nxt', new THREE.BufferAttribute(nxt, 3)); g.setAttribute('side', new THREE.BufferAttribute(side, 1)); g.setAttribute('len', new THREE.BufferAttribute(len, 1)); g.setIndex(idx);
  const u = {color: {value: new THREE.Color(color)}, res: {value: new THREE.Vector2(1, 1)}, width: {value: width}, time: {value: 0}, dash: {value: opts.dash || 0}, alpha: {value: 1}, total: {value: 1}};
  const m = new THREE.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, depthTest: opts.depthTest !== false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `attribute vec3 nxt; attribute float side; attribute float len; uniform vec2 res; uniform float width; varying float vL; varying float vS;
      void main(){ vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.), b = projectionMatrix * modelViewMatrix * vec4(nxt, 1.); float aw = max(a.w, .05), bw = max(b.w, .05);
        vec2 d = (b.xy / bw - a.xy / aw) * res; d = length(d) > 1e-4 ? normalize(d) : vec2(0., 1.); a.xy += vec2(-d.y, d.x) * side * width / res * 2. * aw; vL = len; vS = side; gl_Position = a; }`,
    fragmentShader: `uniform vec3 color; uniform float time, dash, alpha, total; varying float vL; varying float vS;
      void main(){ float e = 1. - smoothstep(.55, 1., abs(vS)); float k = 1.; if (dash > 0.){ float f = fract(vL / dash - time); k = .28 + .72 * smoothstep(0., .12, f) * (1. - smoothstep(.55, .67, f)); }
        float fade = smoothstep(0., .06, vL / total) * (1. - .35 * vL / total); gl_FragColor = vec4(color, alpha * e * k * fade); }`});
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 5; scene.add(mesh);
  return {mesh, u, set(pts){   // pts: flat xyz list
    const c = pts.length / 3; let L = 0;
    for (let i = 0; i < n; i++){
      const q = Math.min(c - 1, i * (c - 1) / (n - 1)), k = Math.floor(q), f = q - k, k2 = Math.min(c - 1, k + 1), o = i * 6;
      for (let j = 0; j < 3; j++) pos[o + j] = pos[o + 3 + j] = pts[k * 3 + j] * (1 - f) + pts[k2 * 3 + j] * f;
    }
    for (let i = 0; i < n; i++){
      const o = i * 6, r = Math.min(n - 1, i + 1) * 6, w = Math.max(0, i - 1) * 6;
      if (i) L += Math.hypot(pos[o] - pos[w], pos[o + 1] - pos[w + 1], pos[o + 2] - pos[w + 2]);
      len[i * 2] = len[i * 2 + 1] = L;
      for (let j = 0; j < 3; j++){ const d = i < n - 1 ? pos[r + j] : pos[o + j] * 2 - pos[w + j]; nxt[o + j] = nxt[o + 3 + j] = d; }
    }
    u.total.value = Math.max(.01, L);
    for (const k of ['position', 'nxt', 'len']) g.attributes[k].needsUpdate = true;
  }};
}
const arc = ribbon(64, '#ffffff', 3.2, {dash: 9}), puttLine = ribbon(72, '#ffffff', 4, {dash: .5}), rulers = ribbon(2, '#ffffff', 2);
const ringMat = (c, o) => new THREE.MeshBasicMaterial({color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, toneMapped: false});
const flat = (g, m) => { const q = new THREE.Mesh(g, m); q.rotation.x = -Math.PI / 2; q.renderOrder = 5; return q; };
const reticle = new THREE.Group(); reticle.add(flat(new THREE.RingGeometry(1.72, 2.1, 56), ringMat(0xffd23f, .95)), flat(new THREE.CircleGeometry(1.72, 40), ringMat(0xffd23f, .16)), flat(new THREE.CircleGeometry(.26, 20), ringMat(0xffffff, .95))); reticle.visible = false; scene.add(reticle);
const stopDot = new THREE.Group(); stopDot.add(flat(new THREE.RingGeometry(.34, .5, 32), ringMat(0xffffff, .9))); stopDot.visible = false; scene.add(stopDot);
const puttMark = new THREE.Group(); puttMark.add(flat(new THREE.RingGeometry(.075, .1, 32), ringMat(0xffd23f, 1))); puttMark.visible = false; scene.add(puttMark);
for (const o of [arc.mesh, puttLine.mesh, rulers.mesh, reticle, stopDot, puttMark]) overlay(o);
const preview = {key: '', path: null, land: null, rest: null, carry: 0, drops: false};
const isPutt = p => !!CLUBS[p.club].putter;
const pinDist = p => Math.hypot(H.pin.x - p.ball.x, H.pin.z - p.ball.z);

/* what the meter should show for this shot: the power that gets to the target, and what a full bar is worth */
// play a shot out without hitting it, and say how far from here it stops. Putts pretend the hole isn't there, so the number keeps moving with the power
let open_ = null;
const trial = (p, u, aim, keep, calm) => { const h = isPutt(p) ? open_ && Object.getPrototypeOf(open_) === H ? open_ : open_ = Object.create(H, {pin: {value: {x: 1e6, z: 1e6}}}) : H; return simulate(h, p.ball.x, p.ball.z, launch(CLUBS[p.club], aimHelp.pow(u), aim, 0, p.lie, p.stats, p.spin, sitting(p, aim)), calm ? {x: 0, z: 0} : windV, keep); };
const farAt = (p, u, aim) => { const r = trial(p, u, aim); return Math.hypot(r.x - p.ball.x, r.z - p.ball.z); };
const units = (p, m) => isPutt(p) ? Math.round(m * 3.281) : yd(m);
function updateHelp(p){
  const t = p.target || null, key = [p.id, p.strokes, p.ball.x.toFixed(2), p.ball.z.toFixed(2), p.club, p.lie, isPutt(p) ? p.aim.toFixed(3) : '', t ? t.x.toFixed(1) + t.z.toFixed(1) : '', p.lock == null ? '' : p.lock.toFixed(4), p.spin, windV.x.toFixed(2), windV.z.toFixed(2)].join();
  if (aimHelp.key === key) return aimHelp;
  aimHelp.key = key;
  if (isPutt(p)){
    const R = aimHelp.R = puttRange(pinDist(p));
    aimHelp.table = null; aimHelp.pow = u => puttPower(u * R); aimHelp.at = w => rollOf(w) / R;
    aimHelp.reach = Math.min(1.08, aimHelp.at(puttNeed(H, p.ball.x, p.ball.z, p.aim)));
  } else {
    const T = aimHelp.table = powerTable(p.club, p.lie, p.stats, p.spin), R = aimHelp.R = distAt(T, 1);
    aimHelp.pow = u => u > 1 ? Math.min(1.1, u) : powerFor(T, u * R) ?? 1; aimHelp.at = w => w > 1 ? w : distAt(T, w) / R;
    // the power that really stops it there, slopes and all: play the shot out a few times and close in on it
    const g = t || H.pin, d = Math.hypot(g.x - p.ball.x, g.z - p.ball.z), a = Math.atan2(g.x - p.ball.x, g.z - p.ball.z), far = aimHelp.full = farAt(p, 1, a);
    if (far < d * .985) aimHelp.reach = null;
    else {
      let lo = 0, hi = 1, best = 1, off = Math.abs(far - d), u = Math.min(1, Math.max(.04, d / far));
      for (let i = 0; i < 9 && off > .35; i++){ const f = farAt(p, u, a); if (Math.abs(f - d) < off){ off = Math.abs(f - d); best = u; } if (f < d) lo = u; else hi = u; u = i < 3 ? Math.max(lo + (hi - lo) * .1, Math.min(hi - (hi - lo) * .1, u * d / Math.max(1, f))) : (lo + hi) / 2; }
      aimHelp.reach = best;
    }
  }
  aimHelp.u = p.lock ?? aimHelp.reach ?? 1;             // it starts at what gets there, or flat out
  return aimHelp;
}
function updatePreview(p){
  const putt = isPutt(p), help = updateHelp(p), mine = meter.who === p && meter.stage > 0;
  const uu = mine ? meter.power : help.u, pw = help.pow(uu);
  const key = [p.id, p.ball.x.toFixed(2), p.ball.z.toFixed(2), p.club, p.aim.toFixed(4), pw.toFixed(3), windV.x.toFixed(1), windV.z.toFixed(1), p.spin].join();
  if (key !== preview.key){
    preview.key = key;
    const r = simulate(H, p.ball.x, p.ball.z, launch(CLUBS[p.club], pw, p.aim, 0, p.lie, p.stats, p.spin, sitting(p)), windV, true);      // the line you see is where it really goes, wind and spin and all
    preview.path = r.path; preview.rest = r; preview.carry = r.carry; preview.drops = r.end === 'holed';
    let land = null, n = r.path.length;
    if (!putt) for (let i = 12; i < r.path.length - 3; i += 3) if (r.path[i + 1] <= heightAt(H, r.path[i], r.path[i + 2]) + .05){ land = {x: r.path[i], y: r.path[i + 1], z: r.path[i + 2]}; n = i + 3; break; }
    preview.land = land || {x: r.x, y: r.y, z: r.z};
    preview.far = putt ? farAt(p, uu, p.aim) : Math.hypot(r.x - p.ball.x, r.z - p.ball.z);     // the one number the meter and the tag both show
    if (putt) preview.drift = null;
    else {    // what the wind does to it: yards to the right (+) and yards further (+)
      const w = trial(p, uu, p.aim, false, true), dx = r.x - w.x, dz = r.z - w.z, sa = Math.sin(p.aim), ca = Math.cos(p.aim); preview.drift = r.end === 'rest' && w.end === 'rest' ? {side: (-dx * ca + dz * sa) / YD, on: (dx * sa + dz * ca) / YD} : null;
      const turnKey = [p.id, p.strokes, p.club, p.spin, Math.round(p.aim * 30)].join(); if (preview.turnKey !== turnKey){ preview.turnKey = turnKey; preview.full = farAt(p, 1, p.aim); updateClubCard(); }
    }
    if (putt){
      // the putt line hugs the green, and a better putter sees more of it
      const pts = [p.ball.x, heightAt(H, p.ball.x, p.ball.z) + .025, p.ball.z]; let L = 0; const max = p.mods.puttLine;
      for (let i = 3; i < r.path.length; i += 3){ const x = r.path[i], z = r.path[i + 2]; L += Math.hypot(x - pts[pts.length - 3], z - pts[pts.length - 1]); pts.push(x, heightAt(H, x, z) + .025, z); if (L > max) break; }
      if (pts.length > 3) puttLine.set(pts);
      puttLine.u.color.value.set(preview.drops ? '#8dff7a' : '#ffffff');
    } else arc.set(r.path.slice(0, Math.max(6, n)));
  }
  const show = canSwing() || (mine && !p.remote);
  const far = Math.hypot(preview.land.x - p.ball.x, preview.land.z - p.ball.z);
  arc.mesh.visible = show && !putt && far > 3; puttLine.mesh.visible = show && putt;
  reticle.visible = show && !putt; stopDot.visible = show && !putt && Math.hypot(preview.rest.x - preview.land.x, preview.rest.z - preview.land.z) > 3;
  puttMark.visible = show && putt; rulers.mesh.visible = false;
  if (!show) return;
  if (putt){
    // where this much power would stop
    const e = preview.rest; puttMark.position.set(e.x, heightAt(H, e.x, e.z) + .03, e.z); puttMark.scale.setScalar(preview.drops ? 1.5 : 1); puttMark.children[0].material.color.set(preview.drops ? '#8dff7a' : '#ffd23f');
    return;
  }
  const L = preview.land, up = (o, x, z, k) => { o.position.set(x, heightAt(H, x, z) + .1, z); o.scale.setScalar(Math.max(.6, camera.position.distanceTo(o.position) / k)); };
  up(reticle, L.x, L.z, 48); up(stopDot, preview.rest.x, preview.rest.z, 40);
}
function hidePreview(){ for (const o of [arc.mesh, puttLine.mesh, rulers.mesh, reticle, stopDot, puttMark]) o.visible = false; }
// aim at a spot on the ground: turn to it, and pick the club that gets there
function aimAtSpot(x, z){
  const p = active(); if (!p || !canSwing()) return;
  const dx = x - p.ball.x, dz = z - p.ball.z, d = Math.hypot(dx, dz); if (d < .15) return;
  const nearPin = Math.hypot(x - H.pin.x, z - H.pin.z) < 10, pd = pinDist(p);
  p.aimTo = nearPin ? Math.atan2(H.pin.x - p.ball.x, H.pin.z - p.ball.z) : Math.atan2(dx, dz); sfx.tick();
  if (isPutt(p) || d < 32 && pd > 55) return;          // a click close by only turns you
  const want = nearPin ? pd : d;
  if (p.handClub){      // you picked this club, so it stays: aim there, and mark the power if it can reach
    p.target = nearPin || distAt(powerTable(p.club, p.lie, p.stats, p.spin), 1.04) < want ? null : {x, z}; p.lock = null; return;
  }
  p.target = nearPin ? null : {x, z}; p.lock = null; let best = null;
  for (let i = PUTTER - 1; i >= 0; i--) if (allowed(i, p.lie) && !(p.lie === SAND && i < 6)){ const t = powerTable(i, p.lie, p.stats, p.spin); if (distAt(t, 1) >= want * .99){ best = i; break; } }
  setClub(p, best ?? (p.lie === TEE ? 0 : p.lie === SAND ? 6 : 1));
}
// back to the suggested club, aim and power
function resetShot(){
  const p = active(); if (!p) return;
  if (meter.stage === 1){ cancelSwing(); return; }
  if (!canSwing()) return;
  p.target = null; p.lock = null; p.spin = 0; p.handClub = false; p.aimTo = null; turn.v = 0; setClub(p, pickClub(p)); p.aimTo = pickAim(p); drawSpin(p); sfx.tick();
}
const changed = p => p.lock != null || p.handClub || !!p.target || !!p.spin;
/* spin: where on the ball the club hits it. Low is backspin, high is topspin. Five settings, and it goes back to none after every shot. */
const SPINS = {'-1': 'Full topspin', '-0.5': 'Topspin', 0: 'No spin', '0.5': 'Backspin', 1: 'Full backspin'};
function setSpin(v){ const p = active(); if (!p || !canSwing() || isPutt(p)) return; v = Math.max(-1, Math.min(1, Math.round(v * 2) / 2)) || 0; if (v === p.spin) return; p.spin = v; sfx.tick(); drawSpin(p); updateClubCard(); }
function drawSpin(p){ const v = p.spin || 0; $('spin').hidden = isPutt(p) || p.kind === 'bot'; $('spDot').style.top = 50 + v * 31 + '%'; say_('spTxt', SPINS[v]); $('spin').dataset.v = v > 0 ? 'back' : v < 0 ? 'top' : ''; $('spTop').disabled = v <= -1; $('spBack').disabled = v >= 1; }
function setClub(p, i){ if (p.club === i) return; p.club = i; if (p.golfer) p.golfer.club(clubKind(i)); updateClubCard(); }
// where a click on the picture meets the ground
$('spTop').onclick = () => KEYACT.top(); $('spBack').onclick = () => KEYACT.back();
{ const b = $('spBall'); let on = false; const at = e => { const q = b.getBoundingClientRect(); setSpin(((e.clientY - q.top) / q.height - .5) / .31); }; b.onpointerdown = e => { on = true; try { b.setPointerCapture(e.pointerId); } catch(_){} at(e); }; b.onpointermove = e => { if (on) at(e); }; b.onpointerup = b.onpointercancel = () => { on = false; }; }
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function groundAt(cx, cy){
  const r = cv.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera);
  const o = ray.ray.origin, d = ray.ray.direction; let t = 0, pt = 0;
  for (let i = 0; i < 900; i++){
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, h = y - heightAt(H, x, z);
    if (h <= 0){ let a = pt, b = t; for (let k = 0; k < 14; k++){ const m = (a + b) / 2; if (o.y + d.y * m > heightAt(H, o.x + d.x * m, o.z + d.z * m)) a = m; else b = m; } return {x: o.x + d.x * b, z: o.z + d.z * b}; }
    pt = t; t += Math.max(.15, Math.min(6, h * .6)); if (t > 900) break;
  }
  return null;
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
  let best = null; const a = Math.atan2(H.pin.x - p.ball.x, H.pin.z - p.ball.z);
  // the shortest club that gets there, with the wind and the hills in it
  for (let i = PUTTER - 1; i >= 0; i--){ if (!allowed(i, p.lie) || p.carry[i].total < yds * .7) continue; const r = simulate(H, p.ball.x, p.ball.z, launch(CLUBS[i], 1, a, 0, p.lie, p.stats, 0, readLie(H, p.ball.x, p.ball.z, p.lie, a, i, p.stats)), windV); if (r.end === 'holed' || r.end === 'rest' && Math.hypot(r.x - p.ball.x, r.z - p.ball.z) >= d * .985){ best = i; break; } }
  // out of reach: whatever goes furthest from this lie. A wood out of deep grass often doesn't
  if (best === null){ let far = 0; for (let i = 0; i < 9; i++) if (allowed(i, p.lie)){ const r = simulate(H, p.ball.x, p.ball.z, launch(CLUBS[i], 1, a, 0, p.lie, p.stats, 0, readLie(H, p.ball.x, p.ball.z, p.lie, a, i, p.stats)), windV), q = r.end === 'rest' ? Math.hypot(r.x - p.ball.x, r.z - p.ball.z) : 1; if (q > far * 1.02){ far = q; best = i; } } best ??= p.lie === TEE ? 0 : 5; }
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

/* ---------------- waits that the speed-up can hurry along ---------------- */
let timers = [];
const later = (sec, fn) => { timers.push({t: sec, fn}); };
function runTimers(dt){ if (!timers.length) return; const due = []; timers = timers.filter(q => (q.t -= dt) > 0 || (due.push(q), false)); for (const q of due) q.fn(); }

/* ---------------- shot speed ---------------- */
const SPEEDS = [1, 2, 4];
let speedPref = SPEEDS.includes(Number(store.get('golf-speed'))) ? Number(store.get('golf-speed')) : 1, boost = false;
const myShotLive = () => !!round && !!H && round.players.some(q => q.flying && !q.remote);
const waiting = () => !!round && (myShotLive() || round.phase === 'result' || round.mode === 'online' && round.phase === 'landed');
const botUp = () => !!round && round.mode !== 'online' && ['aim', 'swing'].includes(round.phase) && !!active() && active().kind === 'bot';
const rate = () => waiting() || botUp() ? Math.max(speedPref, boost ? 5 : 1) : 1;
function setSpeed(v){ speedPref = v; store.set('golf-speed', String(v)); boost = false; drawSpeed(); }
function toggleBoost(){ boost = !boost; sfx.tick(); drawSpeed(); }
// straight to where the ball ends up
function skipShot(){
  if (!waiting() && !botUp()) return;
  for (const p of round.players) if (p.flying && !p.remote) for (let i = 0; i < 12000 && p.flying; i++) stepBall(p, true);
  if (!myShotLive()){ if (botUp()) boost = true; else for (let i = 0; i < 6 && timers.length && waiting(); i++) runTimers(9); }
  cam.snap = true;
}

/* ---------------- holes ---------------- */
function startRound(mode, players, holes, startHi = 0, seed = newSeed(), level = 0, set = '18', air = 'any'){
  if (round) for (const p of round.players) undress(p);
  round = {mode, holes, hi: startHi, players: players.map(newPlayer), turn: 0, phase: 'load', room: round && round.mode === 'online' ? round.room : null, seed, level, set, air, sky: forecast(seed, holes.length, air)}; setRules(level);
  round.players.forEach((p, i) => dress(p, i));
  closeTitle(); resize(); BDB.hideSplash(); hide('end'); hide('card');
  $('chat').hidden = mode !== 'online';
  loadHole(startHi);
}

const SKYTALK = {
  rain: ['Rain. BDB says his grip only works wet.', 'It’s raining. The ball won’t roll as far, so hit it a bit harder.', 'BDB forgot his umbrella. And his talent.'],
  storm: ['Thunder. BDB is standing in a field holding a metal stick.', 'Big wind in this storm. Watch how the line bends.', 'Lightning golf. What could go wrong.'],
  fog: ['Can’t see a thing out there. BDB plays like this every day.', 'Fog. Trust the yardage book.'],
  grey: ['Clouds rolled in. BDB blames the lighting already.'],
  clearing: ['Rain’s done. The grass is still wet, so it won’t roll much.', 'A rainbow. BDB is checking for gold near the hole.'],
};
function loadHole(hi){
  round.hi = hi; round.phase = 'load';
  loadingHole = true;
  $('loading').hidden = false; $('loadingTxt').textContent = BDB.pick(['Mowing the fairway…', 'Raking the bunkers…', 'Cutting the cup…', 'Chasing the geese off the green…']);
  const hix = round.holes[hi], mine = round, spec = holeOf(hix, round.level), theme = spec.theme || 'park';
  Promise.all([loadScenery(theme, renderer, spec.marks, spec.cliff), loadGolfers(), new Promise(r => setTimeout(r, 30))]).then(() => {
    if (round !== mine || round.hi !== hi || round.phase !== 'load') return;
    if (world) world.dispose();
    H = buildHole(spec, hix, round.seed);
    const kind = round.sky[hi]; weather.pictures(cloudPics); weather.set(kind, round.sky[hi + 1], round.seed + hi * 17 + 1, theme); setRules(round.level, SKIES[kind].wet); skyKey = '';
    sky.set(theme); world = buildWorld(scene, H, {number: hi + 1, yards: holeYards(spec), face: BDB.faceImg}); world.blades(RUNGS[gfx.rung].blades); weather.ground(world.ground.tH, world.ground.box, world.ground.y);
    const nx = round.holes[hi + 1]; if (nx !== undefined) preload(holeOf(nx).theme || 'park', holeOf(nx).marks);
    const r = rng((round.seed ^ (hix * 2654435761)) >>> 0);
    wind = blow(windFor(r, round.level), kind);
    windV = {x: Math.sin(wind.dir) * wind.speed, z: Math.cos(wind.dir) * wind.speed};
    for (const p of round.players){
      p.strokes = 0; p.done = round.mode === 'online' && p.cards[hi] != null;
      p.ball = newBall(H.tee.x, H.tee.z, H); p.ball.y += .03; p.lie = TEE; p.prev = null; p.holedT = 0; p.lastShot = null;
      p.target = null; p.aimTo = null; p.lock = null; p.spin = 0; p.handClub = false; p.club = pickClub(p); p.aim = pickAim(p);
      if (p.trail){ p.trail.reset(); p.trail.show(p.trailA = 0); }
      if (p.golfer && p.lookAt !== hi){ scene.remove(p.golfer.root); p.golfer.dispose(); p.golfer = null; }
      addGolfer(p); p.swingAnim = null; if (p.golfer){ p.golfer.club(clubKind(p.club)); p.golfer.address(); }
    }
    fx.clear(); drawMiniBase();
    round.turn = 0; takePlaces(); botJob = null; meter.stage = 0; meter.who = null; timers = []; boost = false; aimHelp.key = '';
    $('loading').hidden = true; loadingHole = false;
    hide('card'); clearInterval(cardTimer);
    round.phase = 'intro'; introT = 0; cam.mode = 'intro'; cam.view = 'ball';
    showPlaque(3.4);
    BDB.say(hi && SKYTALK[kind] && round.sky[hi - 1] !== kind ? BDB.pick(SKYTALK[kind]) : H.tip, `Hole ${hi + 1} of ${round.holes.length}`);
    refreshUI();
    if (round.mode === 'online') sendPos();
  }).catch(e => { console.error(e); $('loadingTxt').textContent = 'Couldn’t load the course. Check your connection and refresh.'; });
}
function endIntro(){
  if (!round || round.phase !== 'intro') return;
  round.phase = 'aim'; cam.mode = 'address';
  if (round.mode !== 'online') round.turn = nextTurn(true);
  beginTurn();
}
// everyone who isn't playing stands nearby and watches: beside the tee, round the green, or by their own ball
function takePlaces(){
  const a = active(); if (!a || !a.ball || !H) return;
  const b = a.ball, pin = H.pin, off = q => Math.hypot(pin.x - q.x, pin.z - q.z), tee = a.lie === TEE, taken = [], online = round.mode === 'online';
  const put = (x, z) => { const t = surfaceAt(H, x, z); if (t === WATER || t === SAND || t === OB || Math.hypot(x - b.x, z - b.z) < 2.4 || taken.some(q => Math.hypot(q.x - x, q.z - z) < 1.3)) return null; const s = {x, z, face: Math.atan2(b.x - x, b.z - z)}; taken.push(s); return s; };
  for (const p of round.players){
    if (p === a || !p.ball || p.on === false || p.flying){ p.spot = null; continue; }
    if (!online) p.swingAnim = null;
    let s = null; const own = off(p.ball);
    if (tee && !p.done && (!online || p.lie === TEE)){ const f = Math.atan2(pin.x - b.x, pin.z - b.z), g = H.tee.aim ?? a.aim ?? f, fx_ = Math.sin(g), fz = Math.cos(g); for (const [r, u] of [[4.2, 2.7], [4.5, .3], [3.2, 4.4], [5.6, 1.7], [4.9, 4.3]]) if (s = put(b.x - fz * r + fx_ * u, b.z + fx_ * r + fz * u)) break; }
    else if (p.done || !online && off(b) < 32 && own < 40){ const f = Math.atan2(pin.x - b.x, pin.z - b.z); for (const [q, r] of [[-.66, 4.6], [.5, 5.0], [-1.15, 5.2], [1.05, 5.4], [-1.7, 5.4], [1.6, 5.6], [-.3, 6.6], [.3, 6.8]]) if (s = put(pin.x + Math.sin(f + q) * r, pin.z + Math.cos(f + q) * r)) break; }
    else if (!online){ const c = Math.cos(p.aim), d = Math.sin(p.aim), x = p.ball.x + c * .95 - d * .25, z = p.ball.z - d * .95 - c * .25; s = {x, z, face: Math.atan2(b.x - x, b.z - z)}; }
    p.spot = s; if (s && p.golfer && p.golfer.mode !== 'wait'){ p.golfer.club(clubKind(p.club)); p.golfer.wait(); }
  }
}
function clubKind(i){ return CLUBS[i].putter ? 'putter' : i <= 2 ? 'wood' : i <= 8 ? 'iron' : 'wedge'; }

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
  p.target = null; p.aimTo = null; p.lock = null; p.spin = 0; p.handClub = false; p.club = pickClub(p); p.aim = pickAim(p); if (p.kind !== 'bot') boost = false;
  p.swingAnim = null; if (p.golfer){ p.golfer.club(clubKind(p.club)); p.golfer.address(); }
  cam.snap = cam.mode !== 'intro' && cam.mode !== 'address'; cam.mode = 'address'; cam.view = 'ball'; cam.yawOff = 0; cam.who = null; cam.spot = null; stage.classList.remove('reacting');
  world.arrows.visible = p.lie === GREEN || p.lie === FRINGE; takePlaces();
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
function press(ts){
  if (!round) return;
  if (round.phase === 'intro'){ endIntro(); return; }
  if (waiting() || botUp()){ toggleBoost(); return; }
  const p = active();
  if (!p || p.kind !== 'human' || p.done || round.phase !== 'aim' && round.phase !== 'swing') return;
  if (meter.stage > 0) catchUp(ts);
  if (meter.stage === 0){
    if (!canSwing()) return;
    if (p.aimTo != null){ p.aim = p.aimTo; p.aimTo = null; }
    const h = updateHelp(p); meter.pow = h.pow; meter.power = Math.min(1.1, h.u); startMeter(p); meter.tm = ts || performance.now(); round.phase = 'swing'; cam.view = 'ball'; turn.v = 0; sfx.tick();
  }
  else if (meter.stage === 1 && meter.ph > 1.3) hitIt(p);      // not before the club is back
}
function startMeter(p){ Object.assign(meter, {stage: 1, ph: 0, v: 0, n: 0, t: 0, w: sweet(p), who: p, note: null}); }
// stop a swing before the ball is hit: club, aim and power stay as they were
function cancelSwing(){
  if (meter.stage === 1 && round && !meter.auto){ meter.stage = 0; round.phase = 'aim'; const p = active(); if (p && p.golfer) p.golfer.address(); }
}
// one swing of the club there and back, in seconds. The harder you hit it the quicker it goes. Control (full swings) and Putting (the putter) slow it down. It picks up a little if you let it go by.
const beat = p => (isPutt(p) ? 2.7 / p.mods.puttMeter : 2.5 / p.mods.meter) * (1.22 - .42 * Math.min(1, meter.power)) * tempo() * Math.max(.62, 1 - .05 * Math.max(0, meter.n - 2));
// half the green, as a share of the whole arc. Accuracy widens it. A full swing has about half the green of a little chip, a bad lie takes more off, and past 100% there is hardly any.
const sweet = p => { const u = meter.power, s = p.mods.window; return (isPutt(p) ? (.05 + s * 1.3) * (1.25 - .45 * Math.min(1, u)) : (.034 + s * 1.5) * (1.5 - .86 * Math.min(1, u) ** 1.25) * (u > 1.005 ? .62 : 1)) * grace(sitting(p)); };
// how his ball is lying for the shot he has lined up
const sitting = (p, aim = p.aim) => readLie(H, p.ball.x, p.ball.z, p.lie, aim, p.club, p.stats);
function swingOn(dt){ const was = meter.ph; meter.ph = Math.max(0, was + dt * 6.2832 / beat(meter.who)); meter.v = -Math.sin(meter.ph); const n = Math.floor(meter.ph / 3.14159); if (n > meter.n){ meter.n = n; sfx.tick(); } }      // ticks as it passes the ball
// a press counts from the moment it happened, not from the next frame, so a slow computer doesn't spoil the timing
function catchUp(ts){
  if (!ts || !meter.tm || meter.auto || meter.stage !== 1) return;
  const d = Math.max(-.08, Math.min(.12, (ts - meter.tm) / 1000)); meter.tm = ts; swingOn(d);
}
function runMeter(dt, now){
  if (!meter.who || !meter.stage || meter.auto) return;
  meter.tm = now;
  if (meter.stage === 1) swingOn(dt); else if (meter.stage === 2) comeDown(dt);
}
// the club comes down and meets the ball a moment after the press
const DOWN = .24;
function comeDown(dt){ if ((meter.t += dt) < DOWN) return; const sh = meter.shot; meter.auto = null; botJob = null; swingNow(meter.who, sh); }
// where the club was on the arc: in the green is straight, left of it goes left, right of it goes right
function hitIt(p){
  const w = meter.w, v = meter.v, a = Math.abs(v) < w ? 0 : (Math.abs(v) - w) / (1 - w), side = v > 0 ? 'right' : 'left';
  meter.note = {txt: a === 0 ? 'Perfect' : a < .18 ? `Good, a touch ${side}` : a < .5 ? `A bit ${side}` : `Way ${side}`, cls: a === 0 ? 'great' : a < .18 ? 'good' : a < .5 ? 'ok' : 'bad', t: 1.6 + DOWN};
  // even a perfect full swing isn't a machine: it starts a hair off line and a hair long or short, less so with more accuracy
  const loose = isPutt(p) ? 0 : p.mods.curve, tri = () => (Math.random() - Math.random()) * loose, sit = sitting(p), now = sit.lo + (sit.hi - sit.lo) * (.5 + (Math.random() - Math.random()) * .5);
  meter.shot = {club: p.club, spin: isPutt(p) ? 0 : p.spin, power: meter.pow(meter.power) * (1 + tri() * .018), ang: p.aim + tri() * (.014 + sit.twist), acc: Math.sign(v) * a, now, sit};
  if (!isPutt(p) && sit.hi < .97) meter.note.more = now > (sit.lo + sit.hi) / 2 ? `came out clean, ${Math.round(now * 100)}% power` : `came out heavy, ${Math.round(now * 100)}% power`; else if (!isPutt(p) && sit.hi > 1.01 && now > 1.005) meter.note.more = `a flyer, ${Math.round(now * 100)}% power`; meter.stage = 2; meter.t = 0; sfx.click(a);
  if (navigator.vibrate && a === 0) try { navigator.vibrate(18); } catch(e){}
}
// a swing happens (mine, BDB's, or a friend's replayed from the network)
function swingNow(p, sh, fromNet){
  if (!fromNet){ meter.stage = 3; p.target = null; p.aimTo = null; p.lock = null; }
  p.prev = {x: p.ball.x, z: p.ball.z, lie: p.lie};
  const l = sh.l || launch(CLUBS[sh.club], sh.power, sh.ang, sh.acc, p.lie, p.stats, sh.spin || 0, {...(sh.sit || readLie(H, p.ball.x, p.ball.z, p.lie, sh.ang, sh.club, p.stats)), now: sh.now}); p.spin = 0;
  p.club = sh.club; p.aim = sh.ang;
  strike(p.ball, l);
  p.strokes++;
  p.trail.reset(); p.trail.add(p.ball.x, p.ball.y + .03, p.ball.z); p.trailA = CLUBS[sh.club].putter ? .3 : 1; p.flying = true; p.lastShot = sh; p.treeHit = false; p.lipped = false;
  if (p.golfer){ p.golfer.club(clubKind(sh.club)); p.golfer.place(p.prev.x, heightAt(H, p.prev.x, p.prev.z), p.prev.z, sh.ang, ground); p.golfer.strike(Math.min(1.1, !fromNet && meter.who === p && meter.power ? meter.power : sh.power)); p.swingAnim = {t: 0}; }
  const putt = CLUBS[sh.club].putter; if (!fromNet) world.arrows.visible = false;
  if (!putt && near(p)){ const {x, z, lie} = p.prev, y = heightAt(H, x, z), hard = Math.min(1, sh.power);
    if (lie === SAND) fx.burst('sand', x, y, z, sh.ang, hard); else if (lie === TEE && sh.club <= 2) fx.burst('tee', x, y, z, sh.ang, hard);
    else { fx.burst('turf', x, y, z, sh.ang, hard); if (sh.club > 2 && hard > .3 && lie !== PATH){ const sl = slopeAt(H, x, z, [0, 0]) || [0, 0]; fx.mark(x + Math.sin(sh.ang) * .10, y, z + Math.cos(sh.ang) * .10, sh.ang, .07 + .03 * hard, .13 + .09 * hard, -sl[0], -sl[1]); } } }
  { const k = Math.min(1, sh.power); if (putt) sfx.putt(sh.power); else if (sh.club <= 2 && p.prev.lie !== ROUGH && p.prev.lie !== DEEP && p.prev.lie !== SAND) sfx.drive(k); else sfx.iron(k, p.prev.lie); }
  if (p.prev.lie === TEE && world.crowd && world.crowd.heart(H.tee, 32)) later(.55, () => { if (world && world.crowd){ world.crowd.react('clap', .85, H.tee); sfx.applause(.45); } });      // people round the tee
  if (!fromNet && round.mode !== 'online') round.phase = 'flight';
  if (!fromNet){
    cam.mode = putt ? 'putt-watch' : 'flight'; cam.follow = p; cam.holdT = 0; cam.ft = 0; cam.spot = null; cam.stay = putt ? 0 : .35 + .75 * Math.min(1, sh.power * CLUBS[sh.club].carry / 200); cam.view = 'ball';
    if (round.mode === 'online') round.room.shot({hi: round.hi, n: p.strokes, x: p.prev.x, z: p.prev.z, club: sh.club, power: sh.power, ang: sh.ang, acc: sh.acc, l: [l.vx, l.vy, l.vz, l.back, l.side, l.zip || 0], lie: p.prev.lie, st: p.stats});
    if (!putt && Math.abs(sh.acc) < .05 && sh.power > .85 && p.kind === 'human' && Math.random() < .35) BDB.line(LINES.great, 'Nice swing');
  }
  refreshUI();
}

/* ---------------- ball in motion ---------------- */
let acc = 0;
function stepBall(p, quiet){
  const ev = step(H, p.ball, windV);
  const b = p.ball, seen = !quiet && near(p);
  if ((ev === 'land' || ev === 'bounce') && seen){ const v = Math.hypot(b.vx, b.vy, b.vz), t = surfaceAt(H, b.x, b.z), y = heightAt(H, b.x, b.z), dir = Math.atan2(b.vx, b.vz); sfx.land(v); if (t === SAND) fx.burst('sandpuff', b.x, y, b.z, dir); else if (ev === 'land' && (t === FAIRWAY || t === ROUGH || t === DEEP) && v > 5) fx.burst('puff', b.x, y, b.z, dir); else if (ev === 'land' && t === GREEN && v > 6) fx.mark(b.x, y, b.z, dir, .045, .06); }
  if (ev === 'tree' && seen) fx.burst('leaves', b.x, b.y, b.z);
  if (ev === 'water' && !quiet && near(p)) fx.burst('splash', b.x, H.waterY, b.z, Math.atan2(b.vx, b.vz));
  if (ev === 'tree'){ p.treeHit = true; if (!quiet && near(p)) sfx.tree(); }
  if (ev === 'lip' && near(p)){ if (!quiet) sfx.lip(); p.lipped = true; }
  if (ev === 'water' || ev === 'ob' || ev === 'holed' || ev === 'rest' || p.ball.mode === 'rest') settle(p, ev === 'rest' || !ev || ev === 'lip' ? 'rest' : ev);
}
function physics(dt){
  const fast = (window.__golfFast || 1) * rate();   // automated checks speed the ball up too
  acc += dt * fast;
  let n = 0;
  while (acc >= DT && n < 30 * fast){
    acc -= DT; n++;
    for (const p of round.players) if (p.ball && p.ball.mode !== 'rest' && p.flying) stepBall(p);
  }
  if (n >= 30 * fast) acc = 0;
}
const near = p => p === cam.follow || camera.position.distanceTo(p.mesh.position) < 60;

function settle(p, how){
  p.flying = false;
  const mine = !p.remote;
  if (how === 'water' || how === 'ob'){
    if (cam.follow === p) cam.spot = {x: p.ball.x, y: how === 'water' ? H.waterY : p.ball.y, z: p.ball.z, vx: p.ball.vx, vz: p.ball.vz, vy: 0, mode: 'air'};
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
    if (mine && p.lie === GREEN && Math.hypot(p.ball.x - H.pin.x, p.ball.z - H.pin.z) < .6){
      // tap-in: count the stroke and pick it up
      p.strokes++; p.holedT = .001; showBanner('Tap-in', '', p.name, false, 1.2);
      later(.3, () => sfx.cup());
      holed(p);
    } else if (mine){
      if (round.mode !== 'online' || p.me){
        if (p.lie === SAND && Math.random() < .5) BDB.line(LINES.sand, 'Bunker');
        else if (p.treeHit && Math.random() < .6) BDB.line(LINES.tree, 'Timber');
        else if (p.kind === 'bot' && p.lie !== GREEN && p.lie !== FAIRWAY && Math.random() < .5) BDB.line(LINES.botBad, 'BDB');
      }
    }
  }
  if (mine && !p.done && p.strokes >= MAX_STROKES){
    p.done = true; p.cards[round.hi] = MAX_STROKES; showBanner('Picked up', `${MAX_STROKES} on the card`, p.name, true, 2);
    if (round.mode === 'online') round.room.finish(round.hi, MAX_STROKES);
  }
  if (p.lipped && mine && !p.done && how === 'rest') showBanner('', 'Lip out', '', true, 1.4);
  if (!mine){ galleryReacts(p, how); if (p.posWait){ const d = p.posWait; p.posWait = null; settleRemote(p, d); } return; }
  if (round.mode === 'online'){ galleryReacts(p, how); sendPos(); round.phase = 'landed'; later(1.3, () => { if (round && round.phase === 'landed') round.phase = 'aim'; if (round && !p.done){ meter.stage = 0; beginTurn(); } else refreshUI(); }); return; }
  galleryReacts(p, how);
  round.phase = 'result';
  cam.holdT = 0;
  const mood = reaction(p, how), cut = mood && p.golfer && speedPref < 4 && !boost;
  const hero = cut && p.done && mood === 'cheer' && world.crowd && world.crowd.heart(H.pin);      // with a gallery round the green, finish on them
  if (cut) later(p.done ? 1.05 : 1.1, () => { if (round && round.phase === 'result' && active() === p){ cam.mode = 'react'; cam.who = p; cam.rt = 0; cam.snap = true; cam.hero = hero; cam.turned = false; p.golfer.react(mood); } });
  // rivals enjoy it the other way round; friends only cheer
  if (mood) for (const q of round.players) if (q !== p && q.spot && q.golfer){ const m = q.kind === 'bot' || p.kind === 'bot' ? (mood === 'cheer' ? 'sulk' : 'cheer') : mood === 'cheer' ? 'cheer' : null; if (m) later(.5 + Math.random() * .5, () => { if (q.spot && q.golfer) q.golfer.react(m); }); }
  later((p.done ? 2.6 : 1.5) + (cut ? p.done ? .5 : 1.3 : 0) + (hero ? 1.9 : 0), () => {
    if (!round || round.mode === 'online' || round.phase !== 'result') return;
    if (round.players.every(q => q.done)) return holeDone();
    round.turn = nextTurn();
    beginTurn();
    if (active().kind === 'human' && round.players.filter(q => q.kind === 'human').length > 1) showBanner('', `${active().name.toLowerCase() === 'you' ? 'Your' : active().name + '’s'} shot`, '', false, 1.3);
  });
  refreshUI();
}
// what the gallery looks at: a ball on the move, or whoever is about to hit
function watched(){ const p = round && (round.players.find(q => q.flying) || active()); return p && p.ball ? p.ball : H.pin; }
// what it makes of a shot
function galleryReacts(p, how){
  const C = world && world.crowd; if (!C) return; const d = Math.hypot(p.ball.x - H.pin.x, p.ball.z - H.pin.z), from = p.prev ? Math.hypot(p.prev.x - H.pin.x, p.prev.z - H.pin.z) : 0, putt = p.lastShot && CLUBS[p.lastShot.club].putter, bot = p.kind === 'bot', n = p.strokes - H.par, big = C.folk.length > 50;
  if (p.done || how === 'holed'){ C.react(n <= 0 ? 'cheer' : 'clap', n < 0 ? 1 : n === 0 ? (bot ? .45 : .8) : .5, H.pin); if (big) sfx.applause(n < 0 ? 1 : .6); }
  else if (how === 'water' || how === 'ob' || p.lie === SAND){ C.react('groan', .75, p.ball); if (big && near(p)) sfx.aww(); }
  else if (putt && d < 1.3){ C.react('groan', .7, H.pin); if (big) sfx.aww(); }
  else if (!putt && p.lie === GREEN && from > 25){ C.react(d < 2.5 ? 'cheer' : 'clap', d < 7 ? .95 : .55, H.pin); if (big) sfx.applause(d < 7 ? .7 : .4); }
}
// how the golfer takes it: the camera cuts to him for the good ones and the bad ones
function reaction(p, how){
  const bot = p.kind === 'bot', d = Math.hypot(p.ball.x - H.pin.x, p.ball.z - H.pin.z), from = p.prev ? Math.hypot(p.prev.x - H.pin.x, p.prev.z - H.pin.z) : 0, putt = p.lastShot && CLUBS[p.lastShot.club].putter;
  if (p.done) return p.strokes <= H.par ? 'cheer' : bot || p.strokes - H.par >= 2 ? 'sulk' : null;
  if (how === 'water' || how === 'ob') return 'sulk';
  if (!putt && p.lie === GREEN && d < 3.2 && from > 45) return 'cheer';
  return putt && d < 2 && p.lipped ? 'sulk' : null;
}
// where to drop after water: back along the flight, on dry land
function dropSpot(p){
  const pts = p.trail.path(), bad = (x, z) => { const t = surfaceAt(H, x, z); return t === WATER || t === OB; };
  // room to stand, too: dry all round it and not up against a tree
  const fine = (x, z) => { if (bad(x, z)) return false; for (let a = 0; a < 8; a++) if (bad(x + Math.cos(a * .785) * 1.8, z + Math.sin(a * .785) * 1.8)) return false; let ok = true; treesNear(H, x, z, q => { if (q.trunk && Math.hypot(q.x - x, q.z - z) < q.trunk + 1.2) ok = false; }); return ok; };
  for (let i = pts.length - 3; i >= 0; i -= 3){
    const x = pts[i], z = pts[i + 2]; if (bad(x, z)) continue;
    const dx = p.prev.x - x, dz = p.prev.z - z, d = Math.hypot(dx, dz) || 1;
    for (let back = 2.5; back < d; back += 1.5) if (fine(x + dx / d * back, z + dz / d * back)) return {x: x + dx / d * back, z: z + dz / d * back};
    break;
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
    if (n === 1){ sfx.ace(); sfx.cheer(1.5); BDB.line(LINES.ace, 'ACE'); }
    else if (n - par <= -2){ sfx.cheer(1.3); BDB.line(LINES.eagle, name); }
    else if (n < par){ sfx.cheer(); if (p.kind === 'bot') BDB.line(LINES.botIn, 'BDB'); else BDB.line(LINES.good, name); }
    else if (n - par >= 2){ if (p.kind === 'bot') BDB.line(LINES.botBad, 'BDB'); else if (Math.random() < .5) BDB.line(LINES.bad, name); else BDB.roast(); }
    else if (p.kind === 'bot' && Math.random() < .5) BDB.line(LINES.botIn, 'BDB');
  }
  if (n < par) fx.burst('confetti', H.pin.x, y, H.pin.z);
  if (round.mode === 'online'){ sendPos(); round.room.finish(round.hi, n); }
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
  $('endEyebrow').textContent = `Final card, ${round.holes.length} holes`;
  const tie = list.length > 1 && list[1].tp === win.tp;
  $('endTitle').textContent = list.length === 1 ? `${win.tot} (${parText(win.tp)})` : tie ? 'It’s a tie' : win.p.name.toLowerCase() === 'you' ? 'You win' : `${win.p.name} wins`;
  $('endLine').textContent = win.p.kind === 'bot' ? 'BDB wins. Somebody check his scorecard.' : list.some(x => x.p.kind === 'bot') ? 'Beat BDB at golf. He’s calling it a moral victory.' : BDB.pick(['Handshakes on the 18th green.', 'BDB says he’d have shot a 68. Sure.']);
  const ol = $('endList'); ol.innerHTML = '';
  list.forEach((x, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="rk">${i + 1}.</span><span class="ball${x.p.kind === 'bot' ? ' face' : ''}" style="background:${x.p.color}"></span><span class="nm"></span><b class="${x.tp < 0 ? 'under' : ''}">${x.tp === 999 ? '-' : parText(x.tp)}</b><small>${x.tot}</small>`;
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
  store.set('golf-save', JSON.stringify({v: 2, level: round.level, set: round.set, air: round.air, holes: round.holes, hi: nextHi, seed: round.seed, players: round.players.map(p => ({name: p.name, color: p.color, kind: p.kind, level: p.level, stats: p.stats, cards: p.cards}))}));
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
      if (r.done){ { const v = r.value, sit = readLie(H, p.ball.x, p.ball.z, p.lie, v.ang, v.club); botJob.shot = {...shake(v, p.level, Math.random, sit), now: sit.lo + (sit.hi - sit.lo) * (.5 + (Math.random() - Math.random()) * .5)}; } break; }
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
  round.phase = 'swing'; meter.power = Math.max(.04, Math.min(1.1, updateHelp(p).at(sh.power))); startMeter(p);
  meter.auto = {v: Math.abs(sh.acc) < .02 ? 0 : Math.sign(sh.acc) * (meter.w + Math.abs(sh.acc) * (1 - meter.w))}; meter.shot = sh;
}
// he uses the same meter, and stops it where his shot says
function runBotMeter(dt){
  const m = meter.auto; if (!m) return;
  if (meter.stage === 1){ swingOn(dt); if (meter.ph > 1.6 && meter.v >= Math.min(.95, m.v) || meter.ph > 4.6){ meter.stage = 2; meter.t = 0; sfx.click(Math.abs(meter.shot.acc)); } }
  else if (meter.stage === 2) comeDown(dt);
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
let room = null, roomCode = null, roomState = null, lobbySet = '18', lobbyLevel = 1, lobbyAir = 'any', pendingJoin = null;

async function connectRoom(code, host){
  if (room){ room.leave(); room = null; }
  roomCode = code; roomState = null; pendingJoin = null;
  if (location.hash.slice(1) !== code) history.replaceState(null, '', '#' + code);
  $('inviteLink').value = location.href.split('#')[0] + '#' + code;
  $('lobbyStart').hidden = true; $('lobbyRoom').hidden = false;
  $('lobbyStatus').textContent = host ? 'Room open. Send your friends the link.' : 'Looking for the room…';
  showLobby();
  const r = await openRoom({code, host, local, set: lobbySet, level: lobbyLevel, air: lobbyAir, deal: dealt, me: {pid: myPid(), name: me.name, color: me.color}, on: {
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
  round = null; $('chat').hidden = true; meter.stage = 0; stage.classList.remove('reacting', 'flying'); openTitle();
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
    startRound('online', players, s.holes, Math.min(s.hi, s.holes.length - 1), s.seed, s.level, s.set, s.air);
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
    if (!p.me && card[s.hi] != null){ if (!p.done) later(1.2, takePlaces); p.done = true; }
  }
}
function onRemoteShot(pid, d){
  if (!round || round.mode !== 'online' || loadingHole) return;
  const p = round.players.find(q => q.id === pid);
  if (!p || p.me || d.hi !== round.hi || !H) return;
  p.posWait = null; p.ball = newBall(d.x, d.z, H); p.lie = d.lie;
  p.strokes = d.n - 1;
  Object.assign(p, statBits(d.st));   // their stats make the ball fly the same here
  swingNow(p, {club: Math.max(0, Math.min(PUTTER, d.club)), power: d.power, ang: d.ang, acc: d.acc, l: {vx: d.l[0], vy: d.l[1], vz: d.l[2], back: d.l[3], side: d.l[4], zip: d.l[5], putt: d.club === PUTTER}}, true);
  if (!active() || active().done || cam.mode === 'spectate') { cam.follow = p; cam.mode = 'flight'; }
}
function onRemotePos(pid, d){
  if (!round || round.mode !== 'online' || !H) return;
  const p = round.players.find(q => q.id === pid);
  if (!p || p.me || d.hi !== round.hi) return;
  if (p.flying){ p.posWait = d; setTimeout(() => { if (p.posWait === d){ p.posWait = null; p.flying = false; settleRemote(p, d); } }, 20000); } else settleRemote(p, d);
}
function settleRemote(p, d){
  if (!round || !H || d.hi !== round.hi) return;
  p.ball = newBall(d.x, d.z, H); p.lie = surfaceAt(H, d.x, d.z); p.strokes = d.s | 0; p.flying = false;
  if (d.d && !p.done){ p.done = true; p.holedT = .001; later(1.2, takePlaces); }
  refreshUI();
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
let plaqueT = null;
function showPlaque(secs){ const q = $('plaque'); $('plNum').textContent = round.hi + 1; $('plName').textContent = H.name; $('plPar').textContent = `Par ${H.par}, ${holeYards(H.spec)} yards`; $('banner').hidden = true; q.hidden = false; q.style.animation = 'none'; void q.offsetWidth; q.style.animation = ''; clearTimeout(plaqueT); plaqueT = setTimeout(() => { q.hidden = true; }, secs * 1000); }
function showBanner(small, big, line, bad, secs = 2){
  $('plaque').hidden = true;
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
  $('bdName').textContent = H.name; $('bdPar').textContent = `Par ${H.par}, ${holeYards(H.spec)} yds`;
  const ol = $('players'); ol.innerHTML = '';
  for (const p of round.players){
    if (round.mode === 'online' && !p.on && !p.cards.some(v => v != null)) continue;
    const li = document.createElement('li'), tp = toParOf(p), out = p.ball ? Math.hypot(p.ball.x - H.pin.x, p.ball.z - H.pin.z) : 0;
    if (p === a && !p.done) li.className = 'now';
    if (!p.on) li.classList.add('off');
    const st = p.done ? (p.cards[round.hi] != null ? scoreName(p.cards[round.hi], H.par).toLowerCase() : 'in') : !p.on ? 'offline' : !p.strokes ? 'on the tee' : p === a && !p.flying ? `shot ${p.strokes + 1}` : out < 23 ? `${Math.round(out * 3.281)} ft away` : `${yd(out)} yds out`;
    li.innerHTML = `<span class="ball${p.kind === 'bot' ? ' face' : ''}" style="background:${p.color}"></span><span class="nm"></span><span class="st">${esc(st)}</span><b class="tot${tp < 0 ? ' under' : ''}">${parText(tp)}</b>`;
    li.querySelector('.nm').textContent = p.name; if (p.kind === 'bot') li.title = `${p.name}, ${LEVELS[p.level].name}`;
    ol.appendChild(li);
  }
  // whose turn
  const tn = $('turn');
  if (round.mode === 'online' && a.done && round.phase !== 'card' && round.phase !== 'over'){
    const waiting = round.players.filter(p => p.on && !p.done).map(p => p.name);
    tn.hidden = !waiting.length; tn.textContent = waiting.length ? `Waiting for ${waiting.slice(0, 3).join(', ')}${waiting.length > 3 ? '…' : ''}` : '';
  } else if (round.mode !== 'online' && (round.players.filter(p => p.kind === 'human').length > 1 || a.kind === 'bot') && ['aim', 'swing'].includes(round.phase)){
    tn.hidden = false; tn.innerHTML = `<i style="background:${a.color}"></i>${a.kind === 'bot' ? 'BDB is up' : a.name.toLowerCase() === 'you' ? 'Your shot' : esc(a.name) + ' is up'}`;
  } else tn.hidden = true;
  $('wrapBtn').hidden = !(round.mode === 'online' && round.room && round.room.host && round.phase !== 'card' && round.players.some(p => p.on && p.done) && round.players.some(p => p.on && !p.done));
  // and the board by the last green
  if (world) world.leaders(round.players.filter(p => p.kind !== 'gone').map(p => ({name: p.name, par: parText(toParOf(p)), color: p.color, v: toParOf(p) || 0})).sort((a, b) => a.v - b.v));
  updateClubCard();
}
// the club in your hands, drawn from the side
const SHAFT = (x, y) => `<path d="M31 1 ${x} ${y}" stroke="#d9ddd8" stroke-width="1.5"/><path d="M31 1 27.6 9.4" stroke="#0a120e" stroke-width="2.7" stroke-linecap="round"/>`, STEEL = 'fill="#e9ece6" stroke="#8d978f" stroke-width=".7" stroke-linejoin="round"';
function clubPic(i){
  const c = CLUBS[i], g = c.putter ? SHAFT(19.4, 34.5) + `<path d="M4.4 34.6h18.8c1.3 0 2.1.8 2.1 2v1.8c0 1.2-.8 2-2.1 2H4.4c-1.3 0-2.1-.8-2.1-2v-1.8c0-1.2.8-2 2.1-2z" ${STEEL}/><path d="M9 37.5h9.6" stroke="#ff8a2b" stroke-width="1.5"/>`
    : i <= 2 ? SHAFT(17, 32) + `<path d="M17.4 30.6c-${i ? 5.6 : 7.6}-1.5-${i ? 11.4 : 14.8} 1-${i ? 12.2 : 15.4} 5-.4 3 1.6 4.9 5 4.9h10.4c4.4 0 6.6-1.6 6.6-4.6 0-2.7-1.9-4.6-6.6-5.3z" fill="#1c2622" stroke="#9aa69e" stroke-width=".8"/><path d="M${i ? 8.6 : 6} 37.8c4.4 1.1 9.4 1 14.6-.2" stroke="#ff8a2b" stroke-width="1.5" fill="none"/>`
    : i <= 8 ? SHAFT(18.6, 31) + `<path d="M19.6 29.6 6.4 32c-2.4.5-3.8 2.2-3.4 4.4l.4 2c.3 1.4 1.3 2.1 2.9 2.1h12.4c1.6 0 2.5-.7 2.7-2.2z" ${STEEL}/><path d="M7 35.4h11.4M6.9 37.6h11.2" stroke="#9aa49c" stroke-width=".7"/>`
    : SHAFT(18.8, 29) + `<path d="M19.8 27.6 7.2 28.4c-3 .3-4.8 2.6-4.3 5.6l.6 3.9c.3 1.8 1.4 2.7 3.4 2.7h11.8c1.8 0 2.8-.8 2.9-2.6z" ${STEEL}/><path d="M7 32.2h11.6M7 34.6h11.5M7.2 37h11.2" stroke="#9aa49c" stroke-width=".7"/>`;
  return `<svg viewBox="0 0 34 42" fill="none">${g}</svg>`;
}
function updateClubCard(){
  const p = active(); if (!p) return;
  const c = CLUBS[p.club];
  $('cName').textContent = c.name; $('cPic').innerHTML = clubPic(p.club); if ($('cBag').childElementCount !== CLUBS.length) $('cBag').innerHTML = CLUBS.map(() => '<i></i>').join(''); [...$('cBag').children].forEach((q, i) => q.classList.toggle('on', i === p.club));
  if (c.putter){
    const d = Math.hypot(H.pin.x - p.ball.x, H.pin.z - p.ball.z);
    $('cCarry').textContent = `Hole is ${Math.round(d * 3.281)} ft`;
  } else $('cCarry').textContent = p.ball && H ? `Goes ${yd(preview.turnKey && preview.turnKey.startsWith(p.id + ',' + p.strokes + ',' + p.club + ',' + p.spin + ',') ? preview.full : updateHelp(p).full)} yds` : '';
  if (!p.ball || !H) return;
  const lie = $('cLie'), sit = sitting(p), lo = Math.round(sit.lo * 100), hi = Math.round(sit.hi * 100); lie.textContent = sit.name + (hi < 100 || lo < 95 ? lo === hi ? `, ${lo}%` : `, ${lo}-${hi}%` : ''); $('cSlope').textContent = c.putter ? '' : lieWords(sit); $('cSlope').hidden = !$('cSlope').textContent;
  drawSpin(p);
  lie.className = 'lie ' + ({[ROUGH]: 'rough', [DEEP]: 'deep', [SAND]: 'sand', [GREEN]: 'green', [PATH]: 'path'}[p.lie] || '');
}
let hudCache = {};
function hud(){
  const p = active(); if (!p || !H || !p.ball) return;
  const d = Math.hypot(H.pin.x - p.ball.x, H.pin.z - p.ball.z);
  const onGreen = p.lie === GREEN || p.lie === FRINGE && d < 20;
  const dv = onGreen ? Math.round(d * 3.281) : yd(d), unit = onGreen ? 'ft to the hole' : 'yds to pin';
  if (hudCache.d !== dv){ $('iDist').textContent = p.done ? '-' : dv; hudCache.d = dv; }
  if (hudCache.u !== unit){ $('iUnit').textContent = unit; hudCache.u = unit; }
  const mph = Math.round(wind.speed * 2.237);
  if (hudCache.w !== mph){ $('iWind').textContent = mph; hudCache.w = mph; }
  // arrow relative to where the camera looks
  const camYaw = Math.atan2(cam.look.x - camera.position.x, cam.look.z - camera.position.z);
  $('iWindArrow').style.transform = `rotate(${(-(wind.dir - camYaw) * 180 / Math.PI).toFixed(1)}deg)`;   // + angle is to the left on screen
  drawMeter(p); drawTags(p); drawSky();
}

/* the swing meter: a slider for the power, and a club swinging over an arc for the timing */
let arcKey = '';
const say_ = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
// the arc is part of a big circle with its middle off the top of the panel. v runs from -1 (left end) to 1 (right end)
const ARC = {x: 320, y: -922, r: 1000, a: 16.74};
const arcTo = (a, b) => { const q = v => `${(ARC.x + ARC.r * Math.sin(v * ARC.a / 57.2958)).toFixed(1)} ${(ARC.y + ARC.r * Math.cos(v * ARC.a / 57.2958)).toFixed(1)}`; return `M${q(a)}A${ARC.r} ${ARC.r} 0 0 0 ${q(b)}`; };
function arcMarks(w, kind){
  const key = w.toFixed(3) + kind; if (key === arcKey) return; arcKey = key;
  for (const [id, v] of [['zRim', 1], ['zBad', 1], ['zOk', w + .5 * (1 - w)], ['zGood', w + .18 * (1 - w)], ['zBest', w]]) $(id).setAttribute('d', arcTo(-v, v));
  $('aClub').dataset.kind = kind === 'wedge' ? 'iron' : kind;
}
function drawMeter(p){
  const mt = $('meter'), st = meter.stage, mine = canSwing() || st > 0 && meter.who === p;
  const flying = waiting(), showing = flying && meter.note && meter.note.t > .75 && !boost;   // leave it up a moment so you see how you hit it
  mt.hidden = flying ? !showing : !mine && !(botUp() && meter.auto); $('speed').hidden = !mt.hidden || !(flying || botUp());
  if (mt.hidden) return;
  mt.classList.toggle('bot', !!meter.auto || p.kind === 'bot'); mt.dataset.stage = st;
  const putt = isPutt(p), set = st ? meter.power : aimHelp.u, reach = aimHelp.reach, auto = p.lock == null, goal = putt ? 'hole' : p.target ? 'target' : 'pin';
  const unit = putt ? 'ft' : 'yds', end = preview.rest ? preview.rest.end : 'rest', bad = end === 'water' ? 'water' : end === 'ob' ? 'ob' : '';
  say_('mNum', String(units(p, preview.far || 0))); say_('mUnit', unit); mt.classList.toggle('own', !auto && !st); mt.classList.toggle('hot', set > 1.005); mt.classList.toggle('bad', !!bad && !st);
  if (!st){
    $('mFill').style.clipPath = `inset(0 ${(100 - BAR(set)).toFixed(2)}% 0 0)`; $('mKnob').style.left = BAR(set) + '%';
    const fl = $('mFlag'); fl.hidden = reach === null; if (reach !== null) fl.style.left = BAR(reach) + '%';
    say_('mGoal', `${goal[0].toUpperCase() + goal.slice(1)} ${units(p, p.target ? Math.hypot(p.target.x - p.ball.x, p.target.z - p.ball.z) : pinDist(p))} ${unit}`);
  } else {
    arcMarks(meter.w, clubKind(p.club)); $('aClub').setAttribute('transform', `rotate(${(-meter.v * ARC.a).toFixed(2)} ${ARC.x} ${ARC.y})`);
    mt.classList.toggle('in', st === 1 && meter.ph > 1.3 && Math.abs(meter.v) < meter.w); mt.classList.toggle('ready', st === 1 && meter.ph > 1.3); $('aBall').style.opacity = st === 3 ? 0 : 1;
  }
  // what to do next, or how it went
  let t = '', c = '';
  if (st >= 2 && meter.note && !meter.auto){ c = meter.note.cls; t = meter.note.more ? meter.note.more[0].toUpperCase() + meter.note.more.slice(1) : ''; }
  else if (p.kind === 'bot') t = 'BDB is swinging';
  else if (st === 1) t = 'Press when the club is in the green';
  else if (bad) t = bad === 'water' ? 'That one ends up in the water' : 'That one goes out of bounds';
  else if (putt) t = preview.drops ? 'That line drops. Press Putt.' : auto ? 'Turn until the line goes green' : 'Your own power. Reset shot puts it back.';
  else if (set > 1.005) t = 'Past 100% goes further, but there is hardly any green';
  else if (!putt && sitting(p).hi < .9 && auto) t = `${sitting(p).name}${sitting(p).how ? ', ' + sitting(p).how.toLowerCase() : ''}: less power and a smaller green`;
  else if (!auto) t = `${Math.round(set * 100)}% power, set by you. Reset shot puts it back.`;
  else {
    const q = preview.drift, a = q ? Math.abs(Math.round(q.side)) : 0, b = q ? Math.abs(Math.round(q.on)) : 0, blow = a >= 4 && a >= b ? `wind pushes it ${a} yds ${q.side > 0 ? 'right' : 'left'}` : b >= 5 ? `wind makes it ${b} yds ${q.on > 0 ? 'longer' : 'shorter'}` : '';
    t = reach === null ? (blow ? 'Full swing, ' + blow : 'Too far to reach, so this is a full swing') : blow ? `Set to reach the ${goal}, ${blow}` : `Power is set to reach the ${goal}. Drag to change it.`;
  }
  say_('mHint', t); const r = $('mRes'), txt = c ? meter.note.txt : ''; if (r.textContent !== txt){ r.textContent = txt; r.className = 'res ' + c; }
  say_('swingTxt', st === 0 ? (putt ? 'Putt' : 'Swing') : 'Hit'); $('swingBtn').disabled = p.kind === 'bot' || st >= 2;
  const rs = $('restartBtn'), live_ = st === 1 && !meter.auto; rs.hidden = !(live_ || st === 0 && changed(p)); say_('restartTxt', live_ ? 'Stop swing' : 'Reset shot'); say_('restartKey', live_ ? 'Esc' : 'R');
}
function drawSpeed(){
  $('speed').querySelectorAll('[data-sp]').forEach(b => b.setAttribute('aria-pressed', !boost && Number(b.dataset.sp) === speedPref));
  $('boostBtn').setAttribute('aria-pressed', boost);
}
/* labels that sit on the pin and on the landing spot */
const v3 = new THREE.Vector3();
function putTag(el, x, y, z, clamp){
  v3.set(x, y, z).project(camera);
  const W = cv.clientWidth, Hh = cv.clientHeight, behind = v3.z > 1; let sx = (v3.x * .5 + .5) * W, sy = (-v3.y * .5 + .5) * Hh;
  if (behind){ sx = W - sx; sy = Hh * .4; }
  const off = behind || sx < 70 || sx > W - 70 || sy < 60 || sy > Hh - 60;
  if (off && !clamp){ el.hidden = true; return; }
  el.hidden = false; el.classList.toggle('edge', off);
  sx = Math.max(70, Math.min(W - 70, sx)); sy = Math.max(64, Math.min(Hh - 160, sy));
  if (el.id === 'pinTag') tagAt = {x: sx, y: sy}; else if (tagAt && Math.abs(tagAt.x - sx) < 110 && Math.abs(tagAt.y - sy) < 40){ $('pinTag').style.transform = `translate(${tagAt.x.toFixed(1)}px,${(sy - 42).toFixed(1)}px) translate(-50%,-100%)`; }
  el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-100%)`;
}
let tagText = {a: '', b: ''}, tagAt = null;
function drawTags(p){
  const d = pinDist(p), aiming = round.phase === 'aim' || round.phase === 'swing', ft = d < 23, showPin = !p.done && round.phase !== 'intro' && !(isPutt(p) && d < 2.2);
  tagAt = null;
  if (showPin){ putTag($('pinTag'), H.pin.x, heightAt(H, H.pin.x, H.pin.z) + (ft && isPutt(p) ? .5 : 2.6), H.pin.z, aiming); const t = ft ? `${Math.round(d * 3.281)} ft` : `${yd(d)} yds`; if (tagText.a !== t){ tagText.a = t; $('pinTagD').textContent = t; } } else $('pinTag').hidden = true;
  if (reticle.visible && preview.rest){
    const e = preview.rest, t = `${e.end === 'water' ? 'Water, ' : e.end === 'ob' ? 'Out, ' : ''}${units(p, preview.far)} yds`; putTag($('landTag'), e.x, Math.max(heightAt(H, e.x, e.z), H.waterY ?? -50) + .4, e.z, false);
    if (tagText.b !== t){ tagText.b = t; $('landTagD').textContent = t; $('landTag').classList.toggle('bad', e.end === 'water' || e.end === 'ob'); }
  } else $('landTag').hidden = true;
}

/* the keys on screen: what each one does right now. They are buttons too, so a mouse or a thumb works */
const KEYSETS = {
  aim: [[['A', 'left'], ['D', 'right'], 'Aim'], [['W', 'up'], ['S', 'down'], 'Club'], [['Z', 'less'], ['X', 'more'], 'Power'], [['B', 'back'], ['F', 'top'], 'Spin'], [['Space', 'swing'], 'Swing'], [['Shift', 'fine'], 'Tiny turns'], [['R', 'reset'], 'Start over']],
  putt: [[['A', 'left'], ['D', 'right'], 'Aim'], [['Space', 'swing'], 'Putt'], [['Z', 'less'], ['X', 'more'], 'Power'], [['Shift', 'fine'], 'Tiny turns']],
  time: [[['Space', 'swing'], 'Hit it in the green'], [['Esc', 'cancel'], 'Stop']],
  fly: [[['Space', 'boost'], 'Speed up'], [['Enter', 'skip'], 'Skip to the result']],
  none: [],
};
let keysShown = '', keysOn = store.get('golf-keys') !== 'off';
const held = new Set();
const KEYACT = {
  back: () => setSpin(((active() || {}).spin || 0) + .5), top: () => setSpin(((active() || {}).spin || 0) - .5), up: () => changeClub(-1), down: () => changeClub(1), swing: t => press(t), hole: () => setView('hole'), land: () => setView('land'), over: () => setView('over'), cancel: () => cancelSwing(), reset: () => resetShot(), boost: () => toggleBoost(), skip: () => skipShot(),
};
function drawKeys(){
  const p = active(), k = !p || anyOpen() || round.phase === 'intro' ? 'none' : waiting() || botUp() ? 'fly' : meter.stage === 1 ? 'time' : canSwing() ? (isPutt(p) ? 'putt' : 'aim') : 'none';
  const box = $('keys'); stage.classList.toggle('flying', waiting());
  if (keysShown !== k + keysOn){
    keysShown = k + keysOn; const ul = $('keyList'); ul.innerHTML = '';
    box.classList.toggle('off', !keysOn); box.hidden = k === 'none';
    requestAnimationFrame(() => stage.style.setProperty('--keysH', box.hidden || !keysOn ? '0px' : box.offsetHeight + 'px'));
    for (const row of KEYSETS[k]){
      const li = document.createElement('li');
      for (const c of row.slice(0, -1)){ const b = document.createElement('button'); b.type = 'button'; b.className = 'kcap' + (c[0].length > 1 ? ' wide' : ''); b.textContent = c[0]; b.dataset.act = c[1]; b.setAttribute('aria-label', row[row.length - 1]); li.appendChild(b); }
      const t = document.createElement('span'); t.textContent = row[row.length - 1]; li.appendChild(t); ul.appendChild(li);
    }
  }
  $('keyList').querySelectorAll('.kcap').forEach(b => { const a = b.dataset.act; b.classList.toggle('on', held.has(a) || keys.has(a) || a === cam.view || a === 'boost' && boost); });
  $('views').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', cam.view === b.dataset.view));
  $('views').hidden = !(canSwing()); 
}
function setView(v){
  if (!round || !H || round.phase === 'intro') return;
  if (!canSwing() && v !== 'ball') return;
  cam.view = cam.view === v ? 'ball' : v; cam.orbit = 0; sfx.tick();
}

/* minimap */
const mini = $('mini'), mctx = mini.getContext('2d');
let miniBase = null, miniT = null, miniInv = null;
// drawn like a page of a yardage book: tinted paper, inked edges, little ringed trees, arcs every 50 yards from the pin
const MCOL = ['#e4dcbc', '#e4dcbc', '#cfd9a6', '#a3c97a', '#8abb63', '#58a048', '#f8f0d4', '#9ccbe0', '#8abb63', '#cbc2a6'], MINK = {3: '#6b9654', 5: '#2c6833', 6: '#a88c4c', 7: '#4f8fae', 8: '#5f8f4a'};
function drawMiniBase(){
  const W = mini.width, Hh = mini.height;
  const tee = H.tee, pin = H.pin;
  const th = Math.atan2(pin.x - tee.x, pin.z - tee.z), f = {x: Math.sin(th), z: Math.cos(th)}, r = {x: -Math.cos(th), z: Math.sin(th)};   // r = screen right
  const L = Math.hypot(pin.x - tee.x, pin.z - tee.z);
  let lat = 30;
  for (const [x, z] of H.pts){ lat = Math.max(lat, Math.abs((x - tee.x) * r.x + (z - tee.z) * r.z) + 30); }
  const k = Math.min((W - 20) / (2 * lat), (Hh - 50) / (L + 50));
  const c = {x: (tee.x + pin.x) / 2, z: (tee.z + pin.z) / 2};
  miniT = (x, z) => { const rx = x - c.x, rz = z - c.z; return [W / 2 + (rx * r.x + rz * r.z) * k, Hh / 2 - (rx * f.x + rz * f.z) * k]; };
  const inv = (mx, my) => { const a = (mx - W / 2) / k, b = (Hh / 2 - my) / k; return [c.x + a * r.x + b * f.x, c.z + a * r.z + b * f.z]; };
  miniInv = inv;
  const off = document.createElement('canvas'); off.width = W; off.height = Hh;
  const o = off.getContext('2d'), img = o.createImageData(W, Hh);
  const rgb = MCOL.map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++){
    const [wx, wz] = inv(x + .5, y + .5);
    const t = surfaceAt(H, wx, wz), cc = rgb[t] || rgb[0], i = (y * W + x) * 4;
    img.data[i] = cc[0]; img.data[i + 1] = cc[1]; img.data[i + 2] = cc[2]; img.data[i + 3] = 255;
  }
  // ink a line where one surface meets another
  const typ = new Uint8Array(W * Hh); for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++){ const [wx, wz] = inv(x + .5, y + .5); typ[y * W + x] = surfaceAt(H, wx, wz); }
  for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++){ const i = y * W + x, t = typ[i], n = [typ[i - 1], typ[i + 1], typ[i - W], typ[i + W]].filter(q => q !== t); if (!n.length) continue; const m = Math.max(...n.map(q => q === 9 ? 0 : q), t === 9 ? 0 : t), c = MINK[m]; if (!c) continue; img.data[i * 4] = parseInt(c.slice(1, 3), 16); img.data[i * 4 + 1] = parseInt(c.slice(3, 5), 16); img.data[i * 4 + 2] = parseInt(c.slice(5, 7), 16); }
  for (let i = 0; i < W * Hh; i++){ const g = ((i * 7919 ^ i >> 5) * 2654435761 >>> 24) / 255 * 9 - 4.5; for (let q = 0; q < 3; q++) img.data[i * 4 + q] += g; }      // paper grain
  o.putImageData(img, 0, 0);
  o.lineWidth = 1.5; for (const t of H.trees){ const [x, y] = miniT(t.x, t.z), rr = Math.max(3.4, t.r * k * .95); if (x < -4 || y < -4 || x > W + 4 || y > Hh + 4) continue; o.beginPath(); o.arc(x, y, rr, 0, 7); o.fillStyle = 'rgba(112,150,92,.55)'; o.fill(); o.strokeStyle = 'rgba(62,98,58,.6)'; o.stroke(); }
  const [qx, qy] = miniT(pin.x, pin.z); o.font = '600 27px Teko, sans-serif'; o.textAlign = 'center'; o.textBaseline = 'middle';
  for (let y = 100; y <= 400; y += 50){ if (y * YD > L - 25) break; const rr = y * YD * k, a = Math.min(.62, 62 / rr); o.setLineDash([5, 6]); o.lineWidth = 2; o.strokeStyle = 'rgba(23,37,30,.42)'; o.beginPath(); o.arc(qx, qy, rr, Math.PI / 2 - a, Math.PI / 2 + a); o.stroke(); if (y % 100 && y !== 150) continue; const b = Math.PI / 2 - a - 24 / rr, tx = qx + Math.cos(b) * rr, ty = qy + Math.sin(b) * rr; o.setLineDash([]); o.lineWidth = 6; o.strokeStyle = 'rgba(244,237,216,.92)'; o.strokeText(y, tx, ty); o.fillStyle = '#17251e'; o.fillText(y, tx, ty); }
  o.setLineDash([]);
  miniBase = off;
}
function drawMini(){
  if (!miniBase || !round) return;
  mctx.drawImage(miniBase, 0, 0);
  const [px, py] = miniT(H.pin.x, H.pin.z);
  const a = active(), line = (d, c, w) => { mctx.setLineDash(d); mctx.lineWidth = w; mctx.strokeStyle = c; mctx.stroke(); mctx.setLineDash([]); };
  if (a && a.ball && !a.done && preview.land && (canSwing() || meter.stage > 0) && !CLUBS[a.club].putter){
    const [ax, ay] = miniT(a.ball.x, a.ball.z), [lx, ly] = miniT(preview.land.x, preview.land.z);
    mctx.beginPath(); mctx.moveTo(ax, ay); mctx.lineTo(lx, ly); line([], 'rgba(255,253,245,.85)', 6); line([9, 6], '#17251e', 2.6);
    mctx.beginPath(); mctx.arc(lx, ly, 11, 0, 7); mctx.fillStyle = 'rgba(255,138,43,.28)'; mctx.fill(); line([], '#e06a10', 4);
  }
  mctx.lineCap = 'round'; mctx.beginPath(); mctx.moveTo(px, py); mctx.lineTo(px, py - 32); line([], '#17251e', 3.4);
  mctx.fillStyle = '#c8202f'; mctx.beginPath(); mctx.moveTo(px + 1, py - 33); mctx.lineTo(px + 22, py - 25); mctx.lineTo(px + 1, py - 17); mctx.fill();
  for (const p of round.players){
    if (!p.ball || (p.done && p.holedT)) continue;
    const [x, y] = miniT(p.ball.x, p.ball.z); mctx.beginPath(); mctx.arc(x, y, p === a ? 9.5 : 7.5, 0, 7); mctx.fillStyle = p.kind === 'bot' ? '#1f4186' : p.color; mctx.fill(); line([], '#17251e', 6); line([], '#fffdf5', 3.2);
  }
}

/* scorecard */
function fillTable(tbl, cur){
  const n = round.holes.length, split = n === 18;
  const cols = [];
  for (let i = 0; i < n; i++){ cols.push({i}); if (split && i === 8) cols.push({sum: [0, 9], label: 'Out'}); }
  if (split) cols.push({sum: [9, 18], label: 'In'});
  cols.push({sum: [0, n], label: 'Total'});
  let html = '<tr><th></th>' + cols.map(c => `<th>${c.label || c.i + 1}</th>`).join('') + '</tr>';
  html += '<tr class="yds"><td class="name">Yards</td>' + cols.map(c => c.sum ? `<td>${round.holes.slice(c.sum[0], c.sum[1]).reduce((s, h) => s + holeYards(holeOf(h)), 0)}</td>` : `<td>${holeYards(holeOf(round.holes[c.i]))}</td>`).join('') + '</tr>';
  html += '<tr class="par"><td class="name">Par</td>' + cols.map(c => c.sum ? `<td>${round.holes.slice(c.sum[0], c.sum[1]).reduce((s, h) => s + holeOf(h).par, 0)}</td>` : `<td>${holeOf(round.holes[c.i]).par}</td>`).join('') + '</tr>';
  for (const p of round.players){
    if (round.mode === 'online' && !p.on && !p.cards.some(v => v != null)) continue;
    html += `<tr><td class="name"><i style="background:${p.kind === 'bot' ? '#1f4186' : p.color}"></i>${esc(p.name)}</td>` + cols.map(c => {
      if (c.sum){ const v = p.cards.slice(c.sum[0], c.sum[1]).filter(x => x != null); return `<td class="sum">${v.length ? v.reduce((s, x) => s + x, 0) : ''}</td>`; }
      const v = p.cards[c.i], par = holeOf(round.holes[c.i]).par, cls = ['s'];
      if (v != null) cls.push(v === 1 ? 'ace' : v <= par - 2 ? 'eagle' : v < par ? 'under' : v > par + 1 ? 'over dbl' : v > par ? 'over' : '');
      if (c.i === cur) cls.push('cur');
      return `<td class="${cls.join(' ')}">${v == null ? '' : `<b>${v}</b>`}</td>`;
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
    $('cardNote').textContent = done && !last ? `Up next: ${holeOf(round.holes[round.hi + 1]).name}, par ${holeOf(round.holes[round.hi + 1]).par}, ${holeYards(holeOf(round.holes[round.hi + 1]))} yds` : '';
  }
  $('card').hidden = false;
  if (done && round.mode !== 'online') setTimeout(() => next.focus(), 60);
}
function showBest(){ const s = BDB.scores(); $('best').textContent = s.length ? s[0].s : '-'; $('best').parentNode.hidden = !s.length; }

/* ---------------- title screen ---------------- */
let setup = (() => {
  try { const s = JSON.parse(store.get('golf-setup') || 'null'); if (s && Array.isArray(s.players) && s.players.length) return s; } catch(e){}
  return {players: [{name: 'You', color: COLORS[0], kind: 'human'}, {name: 'BDB', color: BDB_UI, kind: 'bot', level: 'pro'}], holes: 'all'};
})();
const drawAir = (id, v, on) => $(id).querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.v === v); b.disabled = !on; });
const drawLevel = (id, v, on) => $(id).querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', Number(b.dataset.v) === v); b.disabled = !on; });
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
  $('holesSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === setOf(setup.holes)));
  if (!['any', 'fair'].includes(setup.air)) setup.air = 'any'; drawAir('airSeg', setup.air, true); if (!COURSES[setup.level]) setup.level = 1; drawLevel('levelSeg', setup.level, true); $('levelNote').textContent = COURSES[setup.level].note;
  const sv = loadSave();
  $('resume').hidden = !sv;
  if (sv) $('resume').textContent = `Resume at hole ${sv.hi + 1} of ${sv.holes.length}`;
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
$('levelSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; setup.level = Number(b.dataset.v); saveSetup(); renderSetup(); };
$('airSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; setup.air = b.dataset.v; saveSetup(); renderSetup(); };
$('holesSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; setup.holes = b.dataset.v; saveSetup(); renderSetup(); };
$('play').onclick = () => {
  setup.players.forEach((p, i) => { if (p.kind === 'human' && !p.name.trim()) p.name = `Player ${i + 1}`; });
  saveSetup(); store.set('golf-save', '');
  const set = setOf(setup.holes), seed = newSeed(); startRound('local', setup.players.map(p => ({...p, name: p.name.trim()})), dealt(set, seed), 0, seed, setup.level, set, setup.air);
};
$('resume').onclick = () => { const sv = loadSave(); if (sv) startRound('local', sv.players, sv.holes, sv.hi, sv.seed, COURSES[sv.level] ? sv.level : 0, sv.set, sv.air || 'fair'); };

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
  const set = s.set || '18';
  $('lobbyHoles').querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.v === set); b.disabled = !host; });
  drawLevel('lobbyLevel', s.level, host); drawAir('lobbyAir', s.air, host); $('startOnline').hidden = !host;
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
$('lobbyHoles').onclick = e => { const b = e.target.closest('button'); if (!b || !room || !room.host) return; lobbySet = b.dataset.v; room.setHoles(lobbySet); };
$('lobbyLevel').onclick = e => { const b = e.target.closest('button'); if (!b || !room || !room.host) return; room.setLevel(lobbyLevel = Number(b.dataset.v)); };
$('lobbyAir').onclick = e => { const b = e.target.closest('button'); if (!b || !room || !room.host) return; room.setAir(lobbyAir = b.dataset.v); };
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
$('wrapBtn').onclick = () => { if (round && round.room) round.room.wrapUp(MAX_STROKES); };
$('menuBtn').onclick = () => { if (!round) return; $('menuNote').textContent = round.mode === 'online' ? 'Leaving takes you out of the online round.' : 'Your round is saved after every hole.'; $('menu').hidden = false; };
$('menuBack').onclick = () => hide('menu');
for (const b of document.querySelectorAll('#gfxSeg button')) b.onclick = () => { sfx.tick(); setGfx(b.dataset.v); };
setRung(gfx.pref === 'auto' ? firstRung() : FIXED[gfx.pref]); drawGfx();
$('menuQuit').onclick = () => { hide('menu'); if (round && round.mode === 'online'){ leaveRoom(); return; } dropRound(); renderSetup(); BDB.showSplash(); };
$('again').onclick = () => {
  hide('end');
  if (round && round.mode === 'online'){ if (round.room.host) round.room.again(); return; }
  const set = setOf(round.set), seed = newSeed(); startRound('local', round.players.map(p => ({name: p.name, color: p.color, kind: p.kind, level: p.level, stats: p.stats})), dealt(set, seed), 0, seed, round.level, set, round.air);      // and a new course to play it on
};
$('toMenu').onclick = () => { hide('end'); if (round && round.mode === 'online'){ leaveRoom(); return; } dropRound(); renderSetup(); BDB.showSplash(); };
document.querySelectorAll('.k-pill, .clubcard button').forEach(b => b.addEventListener('click', () => b.blur()));
$('mute').onclick = () => { $('mute').textContent = BDB.sfx.toggle() ? 'Sound off' : 'Sound on'; };
$('mute').textContent = BDB.sfx.muted ? 'Sound off' : 'Sound on';
function changeClub(dir){
  const p = active(); if (!canSwing() || !p) return;
  let i = p.club;
  for (let n = 0; n < CLUBS.length; n++){ i = (i + dir + CLUBS.length) % CLUBS.length; if (allowed(i, p.lie) || (p.lie === GREEN && i === PUTTER)) break; }
  if (p.lie !== GREEN || i === PUTTER){ setClub(p, i); p.handClub = true; sfx.tick(); }
}
$('clubPrev').onclick = () => changeClub(-1);
$('clubNext').onclick = () => changeClub(1);
$('views').onclick = e => { const b = e.target.closest('button'); if (b){ setView(b.dataset.view); b.blur(); } };
/* the bar is a slider until you swing: drag it to the power you want and watch the yards */
let barDrag = false, stepT = 0;
function setPower(p, u){
  u = Math.max(.04, Math.min(1.1, u)); const r = updateHelp(p).reach;
  p.lock = r !== null && Math.abs(u - r) < .012 ? null : u;     // it catches on the power that reaches the target
}
// one yard (or one foot for a putt) on the big number at a time
function stepPower(k){
  const p = active(); if (!p || !canSwing()) return;
  const h = updateHelp(p), one = (isPutt(p) ? .3048 : YD) / h.R * .5, from = units(p, farAt(p, h.u, p.aim)); let u = h.u;
  for (let i = 0; i < 6; i++){ u = Math.max(.04, Math.min(1.1, u + k * one)); if ((units(p, farAt(p, u, p.aim)) - from) * k >= 1) break; }
  p.lock = u; sfx.tick();
}
const barU = e => { const r = $('mBar').getBoundingClientRect(); return (e.clientX - r.left) / r.width * 1.1; };
$('mBar').addEventListener('pointerdown', e => { e.preventDefault(); if (e.button || !canSwing()) return; barDrag = true; $('mBar').setPointerCapture(e.pointerId); setPower(active(), barU(e)); sfx.tick(); });
$('mBar').addEventListener('pointermove', e => { if (barDrag && canSwing()) setPower(active(), barU(e)); });
for (const ev of ['pointerup', 'pointercancel']) $('mBar').addEventListener(ev, () => { barDrag = false; });
for (const [id, k, a] of [['mLess', -1, 'less'], ['mMore', 1, 'more']]){ const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); if (e.button) return; b.setPointerCapture(e.pointerId); stepPower(k); held.add(a); }); b.addEventListener('click', e => { if (e.detail === 0) stepPower(k); }); }
$('meter').addEventListener('wheel', e => { e.preventDefault(); const t = performance.now(); if (Math.abs(e.deltaY) > 2 && t - stepT > 45){ stepT = t; stepPower(e.deltaY < 0 ? 1 : -1); } }, {passive: false});
// once it is swinging, a press anywhere on the panel counts
$('meter').addEventListener('pointerdown', e => { if (meter.stage === 1 && !e.target.closest('button')){ e.preventDefault(); press(e.timeStamp); } });
$('restartBtn').addEventListener('click', () => { resetShot(); $('restartBtn').blur(); });
$('swingBtn').addEventListener('pointerdown', e => { e.preventDefault(); press(e.timeStamp); });
$('swingBtn').addEventListener('click', e => { if (e.detail === 0) press(e.timeStamp); });      // keyboard activation
$('speed').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; b.blur(); if (b.dataset.sp) setSpeed(Number(b.dataset.sp)); else if (b.id === 'boostBtn') toggleBoost(); else skipShot(); });
$('keysToggle').onclick = () => { keysOn = !keysOn; store.set('golf-keys', keysOn ? 'on' : 'off'); $('keysToggle').blur(); };
$('keyList').addEventListener('pointerdown', e => { const b = e.target.closest('.kcap'); if (!b) return; e.preventDefault(); const a = b.dataset.act; if (KEYACT[a]) KEYACT[a](e.timeStamp); else { held.add(a); b.setPointerCapture(e.pointerId); } });
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => held.clear());
$('mini').addEventListener('pointerdown', e => {
  if (!miniInv || !canSwing()) return;
  const r = mini.getBoundingClientRect(), [x, z] = miniInv((e.clientX - r.left) / r.width * mini.width, (e.clientY - r.top) / r.height * mini.height); aimAtSpot(x, z);
});

/* ---------------- controls ---------------- */
cv.addEventListener('contextmenu', e => e.preventDefault());
let drag = null;
cv.addEventListener('pointerdown', e => {
  if (!round) return;
  // during a swing the press itself is the timing; while lining up, a click aims and a drag turns
  if (e.button === 0 && !canSwing()){ press(e.timeStamp); return; }
  drag = {x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, b: e.button, moved: false}; cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return;
  drag.moved = true;
  const p = active();
  // aim angles grow toward the player's left, so dragging right turns the aim down
  if (canSwing() && p){ p.aimTo = null; p.aim -= dx * (isPutt(p) ? .0006 : .0009) * (e.shiftKey ? .3 : 1); }
  else cam.yawOff -= dx * .005;
  cam.pitch = Math.max(-.6, Math.min(.9, cam.pitch + dy * .003));
});
cv.addEventListener('pointerup', e => {
  const d = drag; drag = null;
  if (!d || d.moved || d.b !== 0 || !canSwing()) return;
  const g = groundAt(e.clientX, e.clientY); if (g) aimAtSpot(g.x, g.z);
});
cv.addEventListener('pointercancel', () => { drag = null; });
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
    if (round && canSwing() && cam.view !== 'ball'){ cam.view = 'ball'; return; }
    if (round && $('end').hidden && $('splash').hidden) $('menuBtn').click();
    return;
  }
  if (k === 'enter' && !$('card').hidden && !$('cardNext').hidden){ e.preventDefault(); $('cardNext').click(); return; }
  if (!round || anyOpen()) return;
  if (k === ' '){ e.preventDefault(); if (!e.repeat) press(e.timeStamp); return; }
  if (k === 'enter' && (waiting() || botUp())){ e.preventDefault(); if (!e.repeat) skipShot(); return; }
  if (k === 't' && round.mode === 'online'){ e.preventDefault(); $('chatIn').focus(); return; }
  if (!e.repeat && {q: 1, e: 1, v: 1}[k]){ setView({q: 'hole', e: 'land', v: 'over'}[k]); return; }
  if (k === 'r' && !e.repeat){ resetShot(); return; }
  if (k === 'f' && !e.repeat && (waiting() || botUp())){ toggleBoost(); return; }
  if ((k === 'b' || k === 'f') && canSwing()){ if (!e.repeat) KEYACT[k === 'b' ? 'back' : 'top'](); return; }
  if (k === 'w' || k === 'arrowup'){ e.preventDefault(); changeClub(-1); return; }
  if (k === 's' || k === 'arrowdown'){ e.preventDefault(); changeClub(1); return; }
  if (KEYNAME[k]){ e.preventDefault(); const a = KEYNAME[k]; if (!e.repeat && (a === 'less' || a === 'more')) stepPower(a === 'more' ? 1 : -1); keys.add(a); }
});
const KEYNAME = {arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', shift: 'fine', z: 'less', x: 'more', '-': 'less', '=': 'more'};
addEventListener('keyup', e => { const k = KEYNAME[e.key.toLowerCase()]; if (k) keys.delete(k); });
addEventListener('blur', () => { keys.clear(); held.clear(); });
// aiming: a tap is a nudge, holding gathers speed, and it eases to a stop
const turn = {v: 0, t: 0, p: 0};
function controls(dt){
  const p = active();
  if (!p || !canSwing()){ turn.v = 0; turn.t = 0; return; }
  const on = k => keys.has(k) || held.has(k), dir = (on('left') ? 1 : 0) - (on('right') ? 1 : 0), fine = on('fine');
  const pw = (on('more') ? 1 : 0) - (on('less') ? 1 : 0);
  if (pw){ turn.p += dt; const q = Math.min(1, Math.max(0, turn.p - .3) / 1.2); if (turn.p > .3) p.lock = Math.max(.04, Math.min(1.1, updateHelp(p).u + pw * dt * (fine ? .05 : .08 + .42 * q * q))); } else turn.p = 0;      // a tap is one step, holding runs on
  if (dir){
    p.aimTo = null;
    turn.t = Math.sign(turn.v) === dir || !turn.v ? turn.t + dt : 0;
    const q = Math.max(0, Math.min(1, (turn.t - .22) / 1.5)), top = fine ? .018 : .03 + .5 * q * q * (3 - 2 * q);
    turn.v += (dir * top - turn.v) * (1 - Math.exp(-dt * 16));
  } else { turn.t = 0; turn.v *= Math.exp(-dt * 16); if (Math.abs(turn.v) < 1e-4) turn.v = 0; }
  if (turn.v) p.aim += turn.v * dt * (isPutt(p) ? .6 : 1);
  if (p.aimTo != null){ let d = p.aimTo - p.aim; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < .0004){ p.aim += d; p.aimTo = null; } else p.aim += d * (1 - Math.exp(-dt * 9)); }
}

/* ---------------- cameras ---------------- */
const tP = new THREE.Vector3(), tL = new THREE.Vector3(), tV = new THREE.Vector3();
function updateCamera(dt){
  if (!round || !H){
    // title: behind BDB on the tee, breathing slowly
    if (!H) return;
    const t = performance.now() / 1000, a = Math.atan2(H.pin.x - H.tee.x, H.pin.z - H.tee.z), ax = Math.sin(a), az = Math.cos(a), b = H.tee, g = heightAt(H, b.x, b.z), back = 4.7 + Math.sin(t * .11) * .35, side = 1.0 + Math.sin(t * .083) * .35;
    tP.set(b.x - ax * back - az * side, g + 1.55 + Math.sin(t * .13) * .12, b.z - az * back + ax * side); tL.set(b.x + ax * 45, g + 5.2, b.z + az * 45);
    const k = cam.snap ? 1 : 1 - Math.exp(-dt * 2); cam.snap = false; cam.pos.lerp(tP, k); cam.look.lerp(tL, k); camera.position.copy(cam.pos); camera.lookAt(cam.look); sky.focus(b.x, g, b.z); return;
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
  } else if (cam.mode === 'react' && cam.who && cam.who.prev && cam.who.golfer){
    // in front of him, easing in
    cam.rt += dt; stage.classList.add('reacting'); const q = cam.who, g0 = q.golfer.root.position, a = q.lastShot ? q.lastShot.ang : q.aim, pt = q.lastShot && CLUBS[q.lastShot.club].putter, ax = Math.sin(a), az = Math.cos(a), r = 3.15 - .22 * Math.min(2, cam.rt), f = pt ? .72 : .97, sd = pt ? .70 : -.24;   // sd: toward the side he faces
    if (cam.hero && cam.rt > 1.7){      // round behind him, looking past at the crowd
      if (!cam.turned){ cam.turned = cam.snap = true; q.golfer.react('cheer'); } const c = cam.hero, l = Math.hypot(c.x - g0.x, c.z - g0.z) || 1, ux = (c.x - g0.x) / l, uz = (c.z - g0.z) / l, b = 3.9 + .35 * (cam.rt - 1.7), x = g0.x - ux * b - uz * .95, z = g0.z - uz * b + ux * .95;
      tP.set(x, heightAt(H, x, z) + 1.22, z); tL.set(g0.x + ux * 9, g0.y + 1.72, g0.z + uz * 9); k = 9;
    } else {
    tP.set(g0.x + (ax * f - az * sd) * r, g0.y + 1.45, g0.z + (az * f + ax * sd) * r); tL.set(g0.x, g0.y + 1.16, g0.z); k = 9; }
  } else if (cam.follow && (cam.follow.flying || cam.holdT < 1.1) && ['flight', 'putt-watch'].includes(cam.mode)){
    dt *= Math.min(4, rate());
    const f = cam.follow, b = !f.flying && cam.spot || f.ball;      // after a splash, keep watching the water
    if (!f.flying) cam.holdT += dt;
    const hv = Math.hypot(b.vx, b.vz), dx = hv > .5 ? b.vx / hv : Math.sin(f.aim), dz = hv > .5 ? b.vz / hv : Math.cos(f.aim);
    const g = heightAt(H, b.x, b.z);
    if (cam.mode === 'putt-watch'){      // from the open side, with the hole in the picture; short ones are watched from where you stood
      const h = H.pin, d = Math.hypot(h.x - b.x, h.z - b.z), pl = f.prev ? Math.hypot(h.x - f.prev.x, h.z - f.prev.z) : d;
      if (pl < 3.5) tP.copy(cam.pos); else { const ux = Math.sin(f.lastShot.ang), uz = Math.cos(f.lastShot.ang); tP.set(b.x - ux * 3.3 - uz * 1.15, g + 1.45, b.z - uz * 3.3 + ux * 1.15); }
      const q = Math.min(1, 1.6 / Math.max(.01, d)) * .5; tL.set(b.x + (h.x - b.x) * q, g, b.z + (h.z - b.z) * q); k = 3; }
    else if ((cam.ft += dt) < cam.stay && f.flying){      // stay with him for the start of the flight, head up
      const d = Math.hypot(b.x - cam.pos.x, b.z - cam.pos.z), q = Math.max(0, Math.min(1, (d - 14) / 50)); tP.copy(cam.pos); tL.copy(cam.look).lerp(tV.set(b.x, b.y, b.z), q); k = 5;
    } else { const up = Math.max(0, b.y - g); tP.set(b.x - dx * 12, b.y + 3.5 + up * .15, b.z - dz * 12); tL.set(b.x, b.y, b.z); k = b.mode === 'air' ? 2.4 : 2.8; }
  } else if (p && p.ball){
    if (!p.done || round.mode !== 'online'){
      const putt = isPutt(p), a = p.aim + cam.yawOff, ax = Math.sin(a), az = Math.cos(a), b = p.ball, g = heightAt(H, b.x, b.z), pd = pinDist(p);
      k = Math.abs(turn.v) > .001 || p.aimTo != null || drag && drag.moved ? 12 : 5;
      const L = putt ? H.pin : preview.land || H.pin, lx = L.x, lz = L.z, lg = heightAt(H, lx, lz);
      if (cam.view === 'over'){
        // high over the shot, aim pointing up the screen
        const far = putt ? H.pin : Math.hypot(lx - b.x, lz - b.z) > 12 ? L : H.pin, mx = (b.x + far.x) / 2, mz = (b.z + far.z) / 2, d = Math.hypot(far.x - b.x, far.z - b.z), hh = putt ? 2.2 + d * 1.05 : 24 + d * .92;
        tP.set(mx - ax * hh * .22, g + hh, mz - az * hh * .22); tL.set(mx, (g + lg) / 2, mz); k = 5;
      } else if (cam.view === 'land'){
        // hang over the landing spot and move with it while you aim
        tP.set(lx - ax * 26, lg + 15, lz - az * 26); tL.set(lx + ax * 6, lg, lz + az * 6); k = 6;
      } else if (cam.view === 'hole'){
        const q = Math.atan2(H.pin.x - b.x, H.pin.z - b.z), qx = Math.sin(q), qz = Math.cos(q), pg = heightAt(H, H.pin.x, H.pin.z);
        if (putt){ const r = Math.min(3.4, 1.6 + pd * .25); tP.set(H.pin.x + qx * r + qz * .5, pg + 1.15 + pd * .05, H.pin.z + qz * r - qx * .5); tL.set((H.pin.x + b.x) / 2, (pg + g) / 2, (H.pin.z + b.z) / 2); }   // from behind the hole, looking back at the ball
        else { cam.orbit += dt * .12; const o = q + Math.sin(cam.orbit) * .55, r = 34 + H.greenR * .6; tP.set(H.pin.x - Math.sin(o) * r, pg + 12, H.pin.z - Math.cos(o) * r); tL.set(H.pin.x, pg + .5, H.pin.z); }
        k = 4;
      } else if (putt){
        // low and close behind the ball for short ones, a step back for long ones, always with the hole in the picture
        const back = Math.min(4.7, 3.7 + pd * .09) * (1 + cam.pitch * .3), side = .72, look = Math.max(2.9, Math.min(9, pd * .72));
        tP.set(b.x - ax * back - az * side, g + 1.62 + Math.min(.5, pd * .035) + cam.pitch * 1.5, b.z - az * back + ax * side); tL.set(b.x + ax * look, heightAt(H, b.x + ax * look, b.z + az * look) + .05, b.z + az * look);
      } else {
        // stand behind and a little right of the ball so the golfer is off to the left, side-on
        const tall = camera.aspect < 1, back = tall ? 7 : 5.2, side = tall ? .15 : 1.0;      // on a phone held upright, step back so he fits
        tP.set(b.x - ax * back - az * side, g + 2.0 + cam.pitch * 3, b.z - az * back + ax * side); tL.set(b.x + ax * 45, g + 2.6 - cam.pitch * 6, b.z + az * 45);
      }
    } else {
      // done online: watch the green
      tP.set(H.pin.x - 24, H.pin.y + 16, H.pin.z - 24); tL.set(H.pin.x, H.pin.y, H.pin.z); k = 1.5;
    }
  }
  const gy = heightAt(H, tP.x, tP.z) + 1.2;
  if (tP.y < gy) tP.y = gy;
  if (cam.snap){ cam.snap = false; k = 1e3; }
  cam.pos.lerp(tP, 1 - Math.exp(-dt * k)); cam.look.lerp(tL, 1 - Math.exp(-dt * k));
  camera.position.copy(cam.pos); camera.lookAt(cam.look);
  { const close = cam.mode === 'react' && cam.who && cam.who.golfer && !(cam.hero && cam.rt > 1.7), F = film.focus; if (close){ camera.getWorldDirection(tV); const g = cam.who.golfer.root.position; F.at = Math.max(.8, (g.x - camera.position.x) * tV.x + (g.y + 1.35 - camera.position.y) * tV.y + (g.z - camera.position.z) * tV.z); } F.blur = close ? 11 : 0; }
  // the live shadow follows the golfer on screen, then the ball
  const gf = p && p.golfer && p.golfer.root.visible ? p.golfer.root.position : null, fo = cam.follow && cam.follow.flying && !(gf && cam.mode === 'flight' && cam.ft < cam.stay) ? cam.follow.ball : gf && (cam.mode === 'react' || cam.mode === 'address' || cam.mode === 'flight') ? gf : p && p.ball ? p.ball : H.tee;
  sky.focus(fo.x, fo.y || 0, fo.z);
}
/* ---------------- drawing players ---------------- */
// far balls are drawn bigger so you can still see them. Done once the camera has moved, or a cut shows one giant ball for a frame
function sizeBalls(){ for (const p of round.players) if (p.mesh && p.ball){ const cd = camera.position.distanceTo(p.mesh.position); p.mesh.scale.setScalar(Math.max(1, cd / 10)); p.halo.position.copy(p.mesh.position); p.halo.scale.setScalar(Math.max(.25, cd * .014)); } }
function drawPlayers(dt){
  const a = active();
  for (const p of round.players){
    if (!p.mesh || !p.ball) continue;
    const b = p.ball;
    // ball
    let y = b.y + .04;
    if (p.holedT){ p.holedT = Math.min(1, p.holedT + dt * 2); y = heightAt(H, H.pin.x, H.pin.z) + .04 - p.holedT * .15; }
    p.mesh.position.set(b.x, y, b.z);
    const under = p !== a && !p.flying && a && a.ball && !a.done && Math.hypot(a.ball.x - b.x, a.ball.z - b.z) < .3;    // two balls on one tee: only show the one in play
    p.mesh.visible = p.on !== false && !under && !(p.holedT >= 1) && !(round.mode === 'online' && p.done && !p.flying);
    const cd = camera.position.distanceTo(p.mesh.position);
    // a soft glow so the ball can be followed in the air and found from far away
    p.halo.visible = p.mesh.visible && (p.flying || cd > 18);
    p.peg.visible = p.mesh.visible && p.lie === TEE && !p.flying && p.ball.mode === 'rest';
    p.peg.position.set(b.x, heightAt(H, b.x, b.z) + .02, b.z);
    // the tracer follows the ball, then fades
    if (p.flying){ const l = p.trail.last; if (Math.hypot(l.x - b.x, l.y - b.y - .03, l.z - b.z) > (b.mode === 'air' ? .9 : .4)) p.trail.add(b.x, b.y + .03, b.z); } else p.trailA = Math.max(0, p.trailA - dt * .55);
    p.trail.show(p.trailA, bufSize);
    // golfer: at his ball when it's resting, otherwise where he swung from
    const g = p.golfer; let idle = false;
    if (g){
      const at = a && (a.flying || a.swingAnim || round.phase === 'result') && a.prev ? a.prev : a && a.ball;   // where the player in play is standing
      const crowded = p !== a && at && !a.done && Math.hypot(at.x - b.x, at.z - b.z) < 2.5 && (round.mode === 'online' || !p.swingAnim);
      idle = p !== a && !!p.spot && !p.flying && (round.mode !== 'online' || crowded || p.done);
      const show = p.on !== false && (idle || !(p.done && !p.swingAnim && !(p === a && round.phase === 'result')) && !crowded);
      g.root.visible = show;
      const watching = p === a && p.prev && p.lastShot && (round.phase === 'result' || round.phase === 'landed');
      if (idle){
        if (!g.mood) g.wait();
        g.stand(p.spot.x, p.spot.z, p.spot.face, ground);
      } else if (p.swingAnim || watching){
        if (p.swingAnim && (p.swingAnim.t += dt) > 1.6 && !p.flying) p.swingAnim = null;     // he holds his finish and watches it
      } else if (meter.who === p && (meter.stage === 1 || meter.stage === 2)){
        g.place(b.x, heightAt(H, b.x, b.z), b.z, p.aim, ground);
        if (meter.stage === 1) g.back(Math.max(.03, meter.power * Math.sin(Math.min(1.5708, meter.ph)))); else g.down(Math.min(1, meter.t / DOWN), meter.power);
      } else if (!p.flying && !p.done){
        g.place(b.x, heightAt(H, b.x, b.z), b.z, p.aim, ground);
        if (!g.mood || g.mode === 'wait') g.address();
      }
      if (p.bag){ if (!idle && !p.flying && !p.done && !p.swingAnim && !watching && meter.stage < 2) dropBag(p); p.bag.visible = show && !idle && p === a && !!p.bagOk; }
      if (show){ const r = g.root.position; g.lod(camera.position.distanceTo(r), RUNGS[gfx.rung].near); g.update(dt); g.shade(Math.max(Math.abs(r.x - sky.at.x), Math.abs(r.z - sky.at.z)) > sky.reach - 2 && weather.now.sun > .3, sky.sunAngle); g.soft(1 - weather.now.sun); }
    }
    // name tags for everyone but the player whose shot it is
    const over = cam.view === 'over', beside = p !== a && a && a.ball && Math.hypot(a.ball.x - b.x, a.ball.z - b.z) < 2.5 && !over;
    p.tag.visible = round.players.length > 1 && (idle && !over ? true : p.mesh.visible && (p !== a || over || round.phase === 'intro') && !beside);
    if (idle && !over) p.tag.position.set(p.spot.x, g.root.position.y + 2.16, p.spot.z); else p.tag.position.set(b.x, y + (g && g.root.visible && !idle ? 2.2 : .5), b.z);
    const s = Math.max(1, camera.position.distanceTo(p.tag.position) / 8) * 1.2; p.tag.scale.set(s, s * .25, 1);
  }
}

/* ---------------- main loop ---------------- */
let last = performance.now(), clock = 0, birdT = 4;
// if frames are slow, take the picture down a rung. If that doesn't help, the graphics aren't the problem, so go back.
const perf = {t: 0, n: 0};
function watchSpeed(raw){
  if (loadingHole || document.hidden || raw > .5 || !round || gfx.pref !== 'auto' || gfx.locked){ perf.t = perf.n = 0; return; }
  perf.t += raw; perf.n++;
  if (perf.t < 2.5) return;
  const fps = perf.n / perf.t; perf.t = perf.n = 0; gfx.fps = fps;
  if (fps > 44) return;
  const T = gfx.tried; T.push({rung: gfx.rung, fps});
  if (T.length > 2 && fps < T[T.length - 3].fps * 1.12){ gfx.locked = true; setRung(T[T.length - 3].rung); return; }
  if (gfx.rung >= RUNGS.length - 1){ gfx.locked = true; return; }
  setRung(Math.min(RUNGS.length - 1, gfx.rung + (fps < 24 ? 2 : 1))); store.set('golf-gfx-auto', String(gfx.rung));
}
function frame(now){
  const raw = (now - last) / 1000;
  last = now;
  if (window.__golfHold){ requestAnimationFrame(frame); return; }   // automated checks draw when they want to
  watchSpeed(raw);
  update(Math.min(.05, raw), now);
  if (world && world.mirror) world.mirror.render(renderer, scene, camera);
  film.render(scene, camera, clock);
  requestAnimationFrame(frame);
}
function update(dt, now){
  clock += dt;
  if (round && H && !loadingHole){
    controls(dt);
    runMeter(dt, now);
    if (round.mode !== 'online'){ const bt = dt * rate(); runBot(bt); runBotMeter(bt); }
    physics(dt);
    if (round) runTimers(dt * rate());
    if (meter.note && (meter.note.t -= dt) <= 0) meter.note = null;
    drawPlayers(dt); fx.update(dt);
    const p = active();
    if (p && p.ball && !p.done && (round.phase === 'aim' || round.phase === 'swing')) updatePreview(p); else hidePreview();
    for (const r of [arc, puttLine, rulers]){ r.u.time.value = clock * .55; r.u.res.value.set(cv.clientWidth, cv.clientHeight); }
    world.update(clock, dt, windV, camera, cv.height, watched()); { const q = active(); world.clear(q && q.ball ? q.ball.x : 0, q && q.ball ? q.ball.z : 0, !!q && !!q.ball); }
    hud(); drawKeys();
    drawMini();
    if (p && world.pole){ const near = p.ball && Math.hypot(p.ball.x - H.pin.x, p.ball.z - H.pin.z) < 6 && CLUBS[p.club].putter && cam.mode !== 'react'; world.flagFade(near ? .35 : 1); }
    birdT -= dt; if (birdT < 0){ birdT = 3 + Math.random() * 8; if (H.theme !== 'coast' || Math.random() < .4) sfx.bird(); }
  } else { if (show && !round && H) runTitle(dt); if (world && H) world.update(clock, dt, windV, camera, cv.height, H.pin); hidePreview(); $('pinTag').hidden = $('landTag').hidden = true; }
  updateCamera(dt); if (round) sizeBalls();
  if (world && H){ weather.update(clock, dt, windV, camera, sky.at); daylight(); }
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
drawSpeed();
/* behind the title: BDB on the mountain tee, working on that swing */
let show = null, showing = 0;
async function openTitle(){
  setRules(0); const mine = ++showing, h = 5, th = HOLES[h].theme || 'park';
  try {
    await loadScenery(th, renderer, HOLES[h].marks); if (round || mine !== showing) return;
    weather.pictures(cloudPics); weather.set('cloudy', 'sunny', newSeed(), th); if (world) world.dispose(); H = buildHole(HOLES[h], h); sky.set(th); fx.clear(); wind = {dir: 1.9, speed: 2.4}; windV = {x: Math.sin(wind.dir) * wind.speed, z: Math.cos(wind.dir) * wind.speed};
    world = buildWorld(scene, H, {number: h + 1, yards: holeYards(HOLES[h]), face: BDB.faceImg}); world.blades(RUNGS[gfx.rung].blades); weather.ground(world.ground.tH, world.ground.box, world.ground.y); resize(); cam.snap = true;
    await loadGolfers(); if (round || mine !== showing) return;
    const g = makeGolfer({shirt: BDB_SHIRT, trim: '#ff8a2b', pants: '#23242c', face: 'bdb', seed: 1}), ball = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({color: 0xffffff, roughness: .3})), trail = makeTracer('#ffb31a'), aim = Math.atan2(H.pin.x - H.tee.x, H.pin.z - H.tee.z);
    g.club('iron'); g.place(H.tee.x, heightAt(H, H.tee.x, H.tee.z), H.tee.z, aim, ground); ball.castShadow = true; scene.add(g.root, ball, trail.mesh); show = {g, ball, trail, aim, t: 1.2, shot: null, k: 0, a: 0};
    preload('park', HOLES[0].marks);      // the first hole
  } catch(e){ console.error(e); }
}
function closeTitle(){ showing++; if (!show) return; scene.remove(show.g.root, show.ball, show.trail.mesh); show.g.dispose(); show.trail.dispose(); show.ball.material.dispose(); show = null; }
function runTitle(dt){
  const q = show, was = q.t, T = q.t += dt, tee = H.tee, y0 = heightAt(H, tee.x, tee.z);       // address 0 to 3, back to 4.15, down to 4.42, then watch it
  if (T < 3){ q.g.address(); q.ball.position.set(tee.x, y0 + .045, tee.z); }
  else if (T < 4.15) q.g.back(Math.min(1, (T - 3) / 1.05)); else if (T < 4.42) q.g.down((T - 4.15) / .27, 1);
  else {
    if (was < 4.42){ q.g.strike(1); q.shot = simulate(H, tee.x, tee.z, launch(CLUBS[4 + Math.floor(Math.random() * 3)], .96 + Math.random() * .05, q.aim + (Math.random() - .5) * .05, (Math.random() - .5) * .7, TEE), {x: 0, z: 0}, true).path; q.k = 0; q.a = 1; q.trail.reset(); q.trail.add(tee.x, y0 + .045, tee.z); fx.burst('turf', tee.x, y0, tee.z, q.aim, .8); }
    q.k += dt * 30; const i = Math.min(q.shot.length / 3 - 1, Math.floor(q.k)); while (q.trail.count - 1 < i){ const n = q.trail.count * 3; q.trail.add(q.shot[n], q.shot[n + 1] + .03, q.shot[n + 2]); } q.ball.position.set(q.shot[i * 3], q.shot[i * 3 + 1] + .04, q.shot[i * 3 + 2]);
    if (i >= q.shot.length / 3 - 1 || T > 11) q.a = Math.max(0, q.a - dt * .8); if (T > 12.5) q.t = 0;
  }
  const d = camera.position.distanceTo(q.ball.position); q.ball.scale.setScalar(Math.max(1, d / 10)); q.trail.show(q.a, bufSize); q.g.lod(4, RUNGS[gfx.rung].near); q.g.update(dt); fx.update(dt);
}
setTimeout(() => { if (!round) openTitle(); }, 0);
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
  draw(){ if (world && world.mirror) world.mirror.render(renderer, scene, camera); film.render(scene, camera, clock); renderer.getContext().finish(); }, film, camera, renderer, scene, sky, get world(){ return world; },
  get round(){ return round; }, get show(){ return show; }, get H(){ return H; }, get wind(){ return windV; }, get meter(){ return meter; }, get cam(){ return cam; }, get room(){ return room; },
  canSwing, skipIntro: endIntro, beginTurn, setRung, weather,
  hit(club, power, ang, acc = 0){ if (!canSwing()) return false; const p = active(); meter.power = power; swingNow(p, {club, power, ang, acc}); return true; },
  loadHole: i => loadHole(i), resetShot, tick(sec){ for (let i = 0; i < sec * 30; i++) update(1 / 30, performance.now()); }, tickFine(sec){ for (let i = 0; i < sec * 60; i++) update(1 / 60, performance.now()); }, clearTimers(){ timers = []; }, press, setView, aimAtSpot, skipShot, toggleBoost, preview, aimHelp, turn,
};
