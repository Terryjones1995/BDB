import { initNet, clean, rid, okCode } from './table.js';

/* =========================================================
   BDB Tycoon: panels, the animation queue, BDB on the mic, bots, save/resume and online tables.
   The board is the 3D table in board3d.js (WebGL, loaded on demand); the flat DOM board in here is the fallback.
   Rules live in engine.js (pure), bot brains in bots.js. This file never changes game state directly:
   everything goes through E.step on this device (local / host) or is sent to the host (guest).
   ========================================================= */

const {data:D, engine:E, bot:BOT} = window.TY;
const S = D.spaces, GR = D.groups;
const $ = id => document.getElementById(id);
const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const money = n => '$' + Math.round(n).toLocaleString('en-CA');
const wait = ms => new Promise(r => setTimeout(r, ms));
const params = new URLSearchParams(location.search);
const LOCAL_NET = params.get('net') === 'local';
BDB.init({game:'tycoon', extra:D.extra});

/* ---------- icons (static markup only) ---------- */
const ICON = {
  ball:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6c3.2 3.4 3.2 9.4 0 12.8M18.4 5.6c-3.2 3.4-3.2 9.4 0 12.8"/>',
  lanyard:'<path d="M7 2l5 9 5-9"/><rect x="7" y="11" width="10" height="11" rx="2"/><path d="M10 16h4M10 19h3"/>',
  coffee:'<path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 11h2a2.5 2.5 0 0 1 0 5h-2"/><path d="M8 2.5c0 2 2 2 2 4M12 2.5c0 2 2 2 2 4"/>',
  clock:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6M12 2v3"/>',
  sneaker:'<path d="M2 17v-6l4-1 3 3 4-1 5 3c2.2.6 4 1.6 4 3v1H2z"/><path d="M2 19.5h20M8 12.5l1.2-2M11 12l1.2-2"/>',
  whistle:'<circle cx="9" cy="14" r="6"/><path d="M12.5 9.2L21 5v4.5l-5.6 2.4"/><circle cx="9" cy="14" r="1.6"/>',
  phone:'<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2M3 8c0-2 1-3.5 2-4.5M21 8c0-2-1-3.5-2-4.5"/>',
  fridge:'<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M6 9h12M9 4.5v2.5M9 12v4"/>',
  bus:'<rect x="4" y="3" width="16" height="15" rx="2.5"/><path d="M4 11h16M8 18v3M16 18v3M9 6.5h6"/><circle cx="8" cy="14.5" r=".9"/><circle cx="16" cy="14.5" r=".9"/>',
  vend:'<rect x="5" y="2" width="14" height="20" rx="1.5"/><path d="M8 6h5M8 9.5h5M8 13h5M16 6v7M8 18h8"/>',
  receipt:'<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
  bench:'<path d="M3 9h18M3 13h18M5 13v7M19 13v7M6 9V5h12v4"/>',
  couch:'<path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M2 12a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2z"/><path d="M5 17v2.5M19 17v2.5"/>',
  arrow:'<path d="M19 12H5M11 6l-6 6 6 6"/>',
  cooler:'<path d="M8 2h8v6H8z"/><path d="M6 8h12v13H6z"/><path d="M10 13h4M12 13v3"/>',
  trophy:'<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8 21h8M9 17h6"/>',
  crown:'<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path d="M5 19h14"/>',
  mic:'<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/>',
  pizza:'<path d="M3 5c6-2 12-2 18 0L12 22z"/><path d="M4.5 8c5-1.5 10-1.5 15 0"/><circle cx="10" cy="11" r="1.2"/><circle cx="14" cy="14" r="1.2"/><circle cx="12" cy="17.5" r="1"/>',
  controller:'<path d="M7 7h10a5 5 0 0 1 5 5v1a4 4 0 0 1-7 2.5L14 14h-4l-1 1.5A4 4 0 0 1 2 13v-1a5 5 0 0 1 5-5z"/><path d="M6.5 10v3M5 11.5h3"/><circle cx="16" cy="10.5" r=".8"/><circle cx="18" cy="12.5" r=".8"/>',
  headphones:'<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="2.5" y="14" width="4" height="7" rx="1.5"/><rect x="17.5" y="14" width="4" height="7" rx="1.5"/>',
  duck:'<path d="M8 10a4 4 0 1 1 6.5 2c3 .2 5.5 1 6.5 2.5-1 4-5 6.5-9.5 6.5S3.5 18.5 4 15c.3-2 2.2-3.2 4-5z"/><path d="M14.5 8.5h3.5"/><circle cx="11" cy="8" r=".8"/>',
  cone:'<path d="M9.5 3h5l4.5 16h-14z"/><path d="M3 20h18M7.6 11.5h8.8M8.6 7.5h6.8"/>'
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ''}</svg>`;
const TOKEN_IDS = D.tokens.map(t => t.id);
const utilIcon = sp => /coffee/i.test(sp.name) ? 'coffee' : /cooler|water/i.test(sp.name) ? 'cooler' : 'vend';
const spIcon = sp => sp.k === 'card' ? (sp.deck === 'scout' ? 'phone' : 'fridge') : sp.k === 'transit' ? 'bus' : sp.k === 'util' ? utilIcon(sp) :
  sp.k === 'tax' ? 'receipt' : sp.k === 'go' ? 'clock' : sp.k === 'jail' ? 'bench' : sp.k === 'free' ? 'couch' : sp.k === 'gojail' ? 'whistle' : '';
const tokIcon = id => svg(TOKEN_IDS.includes(id) ? id : 'ball');

/* ---------- state ---------- */
const SPEEDS = [{n:'Chill', bot:1400, step:200, anim:1.3}, {n:'Normal', bot:800, step:135, anim:1}, {n:'Fast', bot:330, step:80, anim:.6}, {n:'Turbo', bot:70, step:26, anim:.22}];
let mode = 'menu';            // menu | play | over
let role = 'local';           // local | host | guest
let state = null;             // the real game (local/host) or the host's latest copy (guest)
let shown = null;             // what the screen shows; lags behind state while tokens move
let seats = [];               // per pid: {kind:'you'|'human'|'bot'|'remote'|'open', level, name, token, color, peer, tok, away}
let mySeat = -1;
let speed = +(BDB.store.get('ty-speed') ?? 1); if (!SPEEDS[speed]) speed = 1;
let paused = false;
let busy = false;
const Q = [];
let vpos = [], vjail = [];
let slot = null;              // centre card: {k:'card', deck, id}
let lastLogN = 0;
let nextBotAt = 0, awayHold = 0;      // awayHold: after the host comes back, give phones a moment to rejoin before bots cover their seats
const botMem = [];
const clock = {acc:0, since:null};
let overShown = false;
let lastTradeSeen = 0;

/* ---------- which board: the 3D table (WebGL) or the flat one ---------- */
const FORCE_FLAT = params.get('board') === 'flat';
let boardPref = BDB.store.get('ty-board') === 'flat' ? 'flat' : '3d';
let camFollow = BDB.store.get('ty-cam') !== 'stay';          // camera follows the tokens, or stays put
let B3mod = null, B3 = null, b3Bad = false, b3Wait = null;
const glOK = (() => { try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch(e){ return false; } })();
const can3D = () => glOK && !b3Bad && !FORCE_FLAT;
const want3D = () => can3D() && boardPref === '3d';
function loadB3(){
  if (B3mod || !want3D()) return Promise.resolve(B3mod);
  return b3Wait || (b3Wait = import('./board3d.js?v=1221').then(m => { B3mod = m; return m; }).catch(e => { console.warn('3D board unavailable, using the flat one', e); b3Bad = true; return null; }));
}

/* extra sounds for the table (the kit has beeps; these are the wooden ones). Follows the kit's mute. */
const snd = (() => {
  let ac = null, nz = null;
  const ctx = () => { if (BDB.sfx.muted) return null; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; } catch(e){ return null; } };
  function tone(f, dur, type, vol, slide = 0, at = 0){
    const c = ctx(); if (!c) return;
    try { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
      o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .02); } catch(e){}
  }
  function noise(dur, vol, freq, q = 1.2, sweep = 0){
    const c = ctx(); if (!c) return;
    try {
      if (!nz){ nz = c.createBuffer(1, c.sampleRate * .5, c.sampleRate); const d = nz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
      src.buffer = nz; f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(60, freq + sweep), t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); src.connect(f).connect(g).connect(c.destination); src.start(t); src.stop(t + dur + .02);
    } catch(e){}
  }
  return {
    tap(){ tone(210, .07, 'triangle', .1, -110); noise(.03, .06, 2200); },
    dice(){ noise(.04, .14, 3000, .8); tone(760 + Math.random() * 300, .03, 'square', .025); },
    coin(){ tone(1568, .08, 'triangle', .05); tone(2093, .16, 'triangle', .05, 0, .06); },
    thud(){ tone(120, .18, 'sine', .16, -70); noise(.08, .08, 400); },
    whoosh(){ noise(.42, .08, 500, .9, 1800); },
    card(){ noise(.12, .07, 1800, .7, 2400); }
  };
})();

/* ---------- setup screen ---------- */
const SEAT_TYPES = [['you','You'], ['human','Local player'], ['bot1','Bot: Rec League'], ['bot2','Bot: Varsity'], ['bot3','Bot: Pro Scout'], ['open','Open (online)'], ['off','Empty']];
const NA = ['Bench','Lanyard','Clock-In','Break Room','Air Ball','Free Throw','Fast Break','Rec League','Sixth Man','Shot Clock'];
const NB = ['Legend','Warmer','Prospect','Specialist','Captain','Rookie','Phenom','Walk-On','Scout','MVP'];
let myName = clean(BDB.store.get('ty-name'), 20) || `${BDB.pick(NA)} ${BDB.pick(NB)}`;
let setup = null;
try { setup = JSON.parse(BDB.store.get('ty-setup')); } catch(e){}
if (!setup || !Array.isArray(setup.seats) || setup.seats.length !== 6) setup = {
  seats:[{type:'you'}, {type:'bot2', name:'Bench BDB'}, {type:'bot2', name:'Night Shift BDB'}, {type:'off'}, {type:'off'}, {type:'off'}],
  tok:[0, 1, 2, 3, 4, 5], cash:1500, limit:'0', auctions:'1', jackpot:'1', v:2
};
if (setup.v !== 2){ setup.v = 2; setup.jackpot = '1'; }          // fees now feed the Break Room by default
if (!['40', '48', '56'].includes(setup.board)) setup.board = '40';
if (!['0', '1', '2'].includes(setup.offers)) setup.offers = '1';
/* custom street names and prices, per board size */
let custom = {};
try { custom = JSON.parse(BDB.store.get('ty-custom')) || {}; } catch(e){ custom = {}; }
const saveCustom = () => BDB.store.set('ty-custom', JSON.stringify(custom));
const boardFromSetup = () => D.makeBoard(+setup.board, custom[setup.board]);
setup.seats.forEach((s, i) => { if (!SEAT_TYPES.some(t => t[0] === s.type)) s.type = 'off'; s.name = clean(s.name, 20); if (!Number.isInteger(setup.tok[i]) || !D.tokens[setup.tok[i]]) setup.tok[i] = i; });
const saveSetup = () => BDB.store.set('ty-setup', JSON.stringify(setup));

function defaultName(i, type){
  if (type === 'you') return myName;
  if (type.startsWith('bot')) return D.botNames[i];
  if (type === 'open') return 'Open seat';
  return 'Player ' + (i + 1);
}
/* a little picture of a board: one tick per space, streets in their set colour */
function boardSvg(n){
  const b = D.makeBoard(n, custom[n]), L = n / 4, m = L - 1, S0 = 100, c = 14, u = (S0 - 2 * c) / m;
  const parts = [`<rect x="1" y="1" width="${S0 - 2}" height="${S0 - 2}" rx="5" fill="#0b1731" stroke="rgba(255,255,255,.12)"/>`];
  b.spaces.forEach((sp, i) => {
    const side = Math.floor(i / L), k = i % L;
    const fill = sp.k === 'prop' ? b.groups[sp.g].color : sp.k === 'go' ? '#ff8a2b' : sp.k === 'jail' ? '#f3c95d' : sp.k === 'free' ? '#8fd6a7' : sp.k === 'gojail' ? '#ee7b69' : 'rgba(232,204,152,.4)';
    let x, y, w, h;
    if (k === 0){ w = h = c - 2; x = side === 0 || side === 3 ? S0 - c : 1; y = side === 0 || side === 1 ? S0 - c : 1; x += side === 0 || side === 3 ? 1 : 1; y += 1; if (side >= 2) y = 1 + 1; if (side < 2) y = S0 - c + 1; }
    else {
      const t = c + (k - 1) * u;
      if (side === 0){ x = S0 - t - u + .6; y = S0 - c + 1; w = u - 1.2; h = c - 2; }
      else if (side === 1){ x = 1 + 1; y = S0 - t - u + .6; w = c - 2; h = u - 1.2; }
      else if (side === 2){ x = t + .6; y = 2; w = u - 1.2; h = c - 2; }
      else { x = S0 - c + 1; y = t + .6; w = c - 2; h = u - 1.2; }
    }
    parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="1.4" fill="${fill}"/>`);
  });
  return `<svg viewBox="0 0 ${S0} ${S0}" aria-hidden="true">${parts.join('')}</svg>`;
}
let lobTab = ['players', 'board', 'rules', 'online'].includes(BDB.store.get('ty-tab2')) ? BDB.store.get('ty-tab2') : 'online';
function showTab(t){
  lobTab = t; BDB.store.set('ty-tab2', t);
  document.querySelectorAll('.lob-tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  document.querySelectorAll('.lob-pane').forEach(p => { p.hidden = p.dataset.pane !== t; });
}
document.querySelectorAll('.lob-tabs [data-tab]').forEach(b => { b.onclick = () => showTab(b.dataset.tab); });
showTab(lobTab);
$('addSeat').onclick = () => { const i = setup.seats.findIndex(s => s.type === 'off'); if (i < 0) return; setup.seats[i].type = 'bot2'; setup.seats[i].name = ''; saveSetup(); renderSetup(); };
function renderSetup(){
  const box = $('seats'); box.innerHTML = '';
  const filled = setup.seats.filter(s => s.type !== 'off').length;
  setup.seats.forEach((st, i) => {
    if (st.type === 'off') return;
    const row = mk('div', 'seat'); row.style.setProperty('--pc', D.colors[i]);
    const tb = mk('button', 'stok'); tb.type = 'button'; tb.style.setProperty('--pc', D.colors[i]);
    tb.innerHTML = tokIcon(D.tokens[setup.tok[i]].id); tb.setAttribute('aria-label', `Seat ${i + 1} token: ${D.tokens[setup.tok[i]].name}. Tap to change`);
    tb.onclick = () => openSheet('pick', i);
    const inp = mk('input', 'inp'); inp.maxLength = 20; inp.autocomplete = 'off'; inp.setAttribute('aria-label', `Seat ${i + 1} name`);
    inp.value = st.type === 'you' ? myName : (st.name || defaultName(i, st.type));
    inp.disabled = st.type === 'open';
    inp.onchange = () => {
      const v = clean(inp.value, 20);
      if (st.type === 'you'){ if (v){ myName = v; BDB.store.set('ty-name', v); $('myName').value = v; } }
      else st.name = v;
      saveSetup(); renderSetup();
    };
    const sel = mk('select', 'sel'); sel.setAttribute('aria-label', `Seat ${i + 1} type`);
    for (const [v, l] of SEAT_TYPES){ if (v === 'off') continue; const o = mk('option', null, l); o.value = v; sel.appendChild(o); }
    sel.value = st.type;
    sel.onchange = () => {
      if (sel.value === 'you') setup.seats.forEach(s => { if (s.type === 'you') s.type = 'human'; });
      st.type = sel.value;
      if (!st.name || D.botNames.includes(st.name) || /^Player \d$/.test(st.name)) st.name = '';
      saveSetup(); renderSetup();
    };
    const x = mk('button', 'x2', '×'); x.type = 'button'; x.setAttribute('aria-label', `Remove seat ${i + 1}`); x.disabled = filled <= 2;
    x.onclick = () => { st.type = 'off'; saveSetup(); renderSetup(); };
    row.append(tb, inp, sel, x); box.appendChild(row);
  });
  $('addSeat').hidden = filled >= 6;
  const on = setup.seats.filter(s => s.type !== 'off');
  const open = on.filter(s => s.type === 'open').length;
  $('seatCount').textContent = `${on.length} of 6`;
  const note = $('setNote');
  note.className = 'setnote';
  if (on.length < 2){ note.textContent = 'You need at least 2 players.'; note.classList.add('bad'); }
  else if (open && NET && NET.failed){ note.textContent = "Online play couldn't start in this browser, so open seats won't work here."; note.classList.add('bad'); }
  else if (open) note.textContent = `${open} open ${open === 1 ? 'seat' : 'seats'}: you'll get an invite link. Seats nobody takes get a BDB bot.`;
  else if (!on.some(s => s.type === 'you' || s.type === 'human')) note.textContent = 'All bots. Sit back and watch BDB lose to himself.';
  else note.textContent = `${on.length} players on the ${D.BOARDS.find(b => b.n === +setup.board).name} board, ${money(setup.cash)} each.`;
  $('play').textContent = open ? 'Open online table' : on.some(s => s.type === 'human') ? 'Play on this device' : 'Play here with bots';
  $('play').disabled = on.length < 2;
  $('optCash').value = String(setup.cash); $('optLimit').value = setup.limit; $('optAuction').value = setup.auctions; $('optJackpot').value = setup.jackpot;
  $('optOffers').value = setup.offers;
  const pick = $('boardPick'); pick.innerHTML = '';
  for (const bo of D.BOARDS){
    const b = mk('button', 'bopt'); b.type = 'button'; b.setAttribute('aria-pressed', String(bo.n) === setup.board);
    b.innerHTML = boardSvg(bo.n); b.append(mk('b', null, bo.name), mk('small', null, `${bo.n} spaces · ${D.makeBoard(bo.n).groups.length} sets`));
    b.onclick = () => { setup.board = String(bo.n); saveSetup(); renderSetup(); };
    pick.appendChild(b);
  }
  const bd = boardFromSetup(), info = D.BOARDS.find(b => b.n === bd.n), cust = /custom/.test(bd.name);
  $('boardNote').textContent = (cust ? 'Your custom streets. ' : '') + info.blurb;
  $('boardTab').textContent = info.name + (cust ? ' *' : '');
  $('factGo').textContent = money(bd.goExact);
  $('optSpeed').value = String(speed);
  const rv = role === 'local' ? loadRoom() : null;
  $('resumeRoom').hidden = !rv;
  if (rv) $('resumeRoom').textContent = `Resume room ${rv.code.toUpperCase()} · round ${rv.state.round}`;
  const sv = loadSave();
  $('resume').hidden = !sv;
  if (sv) $('resume').textContent = `Resume round ${sv.state.round}`;
}
for (const [id, key] of [['optCash', 'cash'], ['optLimit', 'limit'], ['optAuction', 'auctions'], ['optJackpot', 'jackpot'], ['optOffers', 'offers']])
  $(id).onchange = () => { setup[key] = key === 'cash' ? +$(id).value : $(id).value; saveSetup(); renderSetup(); };
$('editBoard').onclick = () => { edit = null; openSheet('board'); };
$('optSpeed').onchange = () => setSpeed(+$('optSpeed').value);
$('myName').value = myName;
$('myName').onchange = () => { const v = clean($('myName').value, 20); if (v){ myName = v; BDB.store.set('ty-name', v); } $('myName').value = myName; renderSetup(); };

function optsFromSetup(){
  const lim = setup.limit;
  return {cash:setup.cash, auctions:setup.auctions === '1', jackpot:setup.jackpot === '1', offers:+setup.offers,
    limitMin: lim[0] === 't' ? +lim.slice(1) : 0, limitRounds: lim[0] === 'r' ? +lim.slice(1) : 0};
}
function seatsFromSetup(){
  const out = [];
  setup.seats.forEach((st, i) => {
    if (st.type === 'off') return;
    const name = st.type === 'you' ? myName : (st.name || defaultName(i, st.type));
    out.push({kind: st.type.startsWith('bot') ? 'bot' : st.type, level: st.type.startsWith('bot') ? +st.type[3] : 0,
      name, token: D.tokens[setup.tok[i]].id, color: D.colors[i]});
  });
  return out;
}

/* ---------- board ---------- */
const board = $('board'), wrap = $('wrap'), panel = $('panel');
const spEls = [];
let flatKey = '';
// grid cell [row, column] for space i; n = cells per side including both corners
function cellOf(i){
  const L = D.SIDE, n = L + 1;
  return i === 0 ? [n, n] : i < L ? [n, n - i] : i === L ? [n, 1] : i < 2 * L ? [n + L - i, 1] : i === 2 * L ? [1, 1] : i < 3 * L ? [1, i - 2 * L + 1] : i === 3 * L ? [1, n] : [i - 3 * L + 1, n];
}
const sideOf = i => { const L = D.SIDE; return i % L === 0 ? 'c' : i < L ? 'b' : i < 2 * L ? 'l' : i < 3 * L ? 't' : 'r'; };
function buildBoard(){
  if (flatKey === D.boardKey()) return;
  flatKey = D.boardKey();
  board.querySelectorAll('.sp').forEach(e => e.remove()); spEls.length = 0;
  const m = D.SIDE - 1;
  board.style.gridTemplateColumns = board.style.gridTemplateRows = `var(--c) repeat(${m},var(--u)) var(--c)`;
  $('center').style.gridRow = $('center').style.gridColumn = `2/${m + 2}`;
  S.forEach((sp, i) => {
    const [r, c] = cellOf(i);
    const d = mk('div', `sp ${sideOf(i)} ${sp.k}`); d.style.gridRow = r; d.style.gridColumn = c; d.dataset.i = i;
    d.setAttribute('role', 'button'); d.setAttribute('aria-label', sp.name); d.tabIndex = -1;
    const inn = mk('div', 'in'); d.appendChild(inn);
    const e = {el:d, band:null, own:null, pr:null, key:''};
    if (sp.k === 'prop'){
      e.band = mk('div', 'band'); e.band.style.background = GR[sp.g].color;
      inn.append(e.band, mk('div', 'nm', sp.sh), (e.pr = mk('div', 'pr', '$' + sp.price)));
    } else if (i % D.SIDE === 0){
      const ic = mk('div', 'ic'); ic.innerHTML = svg(spIcon(sp));
      inn.append(ic, mk('div', 'nm', sp.name));
      if (sp.k === 'go') inn.append(mk('div', 'sub', `Collect ${money(D.GO)}`));
      if (sp.k === 'jail'){ inn.innerHTML = ''; const cell = mk('div', 'cell'); cell.append(ic, mk('div', 'nm', sp.name)); d.insertBefore(cell, inn); inn.append(mk('div', 'sub', 'Just visiting')); }
      if (sp.k === 'free') inn.append((e.pr = mk('div', 'sub', 'Rest stop')));
      if (sp.k === 'gojail') inn.append(mk('div', 'sub', 'Go to Benched'));
    } else {
      const ic = mk('div', 'ic'); ic.innerHTML = svg(spIcon(sp));
      inn.append(mk('div', 'nm', sp.sh), ic, (e.pr = mk('div', 'pr', sp.price ? '$' + sp.price : sp.amt ? '$' + sp.amt : '')));
    }
    if (E.isOwnable(i)){ e.own = mk('i', 'ownr'); e.own.hidden = true; inn.appendChild(e.own); }
    d.onclick = () => openSheet('deed', i);
    board.appendChild(d); spEls[i] = e;
  });
}
buildBoard();

let U = 50, C = 80, TS = 28;
function layout(){
  const r = $('stage').getBoundingClientRect(), W = r.width, H = r.height;
  const side = W >= 760 && W >= H * 1.05;
  wrap.classList.toggle('stack', !side);
  if (wrap.classList.contains('v3d')){ layout3D(W, H, side); return; }
  let size;
  if (side){
    const pw = Math.round(Math.max(290, Math.min(390, W * .3)));
    size = Math.floor(Math.min(H - 20, W - pw - 38));
    panel.style.width = pw + 'px'; panel.style.height = size + 'px';
  } else {
    size = Math.floor(Math.max(Math.min(W - 12, 300), Math.min(W - 12, H - 236)));
    panel.style.width = Math.min(W - 12, 640) + 'px'; panel.style.height = Math.max(150, H - size - 22) + 'px';
  }
  const n = state ? state.players.length : 4;
  $('players').classList.toggle('one', !side && (H - size - 22) - 150 >= n * 58);
  fitMarket(side, size, n);
  U = size / (D.SIDE + 2.2); C = U * 1.6; TS = Math.max(15, Math.min(34, U * .62));
  board.style.setProperty('--u', U + 'px'); board.style.setProperty('--c', C + 'px'); board.style.setProperty('--ts', TS + 'px');
  const fx = $('fx'), dpr = Math.min(devicePixelRatio || 1, 2);
  fx.width = Math.round(W * dpr); fx.height = Math.round(H * dpr); fxc.setTransform(dpr, 0, 0, dpr, 0, 0);
  placeTokens();
}
const fxc = $('fx').getContext('2d');
new ResizeObserver(layout).observe($('stage'));

// the who-owns-what grid only shows when the panel has room for it next to every player and a bit of log
function fitMarket(side, ph, n){ const rows = GR.length + 2; $('market').hidden = !side || ph - 58 - 64 - n * 76 - 120 < rows * 20 + 18; }
/* 3D layout: the table takes the stage, the panel sits beside it (wide) or under it (phones).
   The speech bubble floats over the table; the log lives in the panel when there is room, behind the Log button when there is not. */
function layout3D(W, H, side){
  const v = $('view3d'), n = state ? state.players.length : 4, log = $('log');
  v.style.width = v.style.height = ''; panel.style.width = panel.style.height = '';
  $('players').classList.remove('one');
  $('players').style.setProperty('--np', n > 4 ? 3 : n);
  $('market').hidden = false;
  if (log.parentNode !== $('v3logbox')){ $('v3logbox').appendChild(log); log.scrollTop = log.scrollHeight; }
  if ($('chatForm').parentNode !== $('v3logbox')) $('v3logbox').appendChild($('chatForm'));
  requestAnimationFrame(hudInsets);
}
/* tell the camera which parts of the screen the HUD covers, so the whole board sits in the open part */
function hudInsets(){
  if (!B3 || !wrap.classList.contains('v3d')) return;
  const st = $('stage').getBoundingClientRect(), phone = wrap.classList.contains('stack');
  let t = 64, b = phone ? 230 : 150;
  if (phone){
    const pr = $('players').getBoundingClientRect();
    if (pr.height){ const top = Math.round(pr.bottom - st.top + 8); $('view3d').style.setProperty('--hudTop', top + 'px'); t = top + 58; }
  }
  B3.setInsets({t, b, l:0, r:0});
}
function setLogOpen(on){
  const box = $('v3logbox'); box.hidden = !on; $('v3log').setAttribute('aria-expanded', on ? 'true' : 'false');
  if (on){ const log = $('log'); log.scrollTop = log.scrollHeight; }
}
$('v3log').onclick = () => { const on = $('v3logbox').hidden; setLogOpen(on); if (on) setSetsOpen(false); };
function setSetsOpen(on){ $('market').classList.toggle('pop', on); $('v3sets').setAttribute('aria-expanded', on ? 'true' : 'false'); if (on){ marketKey = ''; if (shown) renderMarket(shown); } }
$('v3sets').onclick = () => { const on = !$('market').classList.contains('pop'); setSetsOpen(on); if (on) setLogOpen(false); };
$('v3reset').onclick = () => { if (B3) B3.resetView(); };
// put the bubble and the log where the current board wants them
function mountHud(v3){
  const say = $('say'), log = $('log'), centre = $('center');
  if (v3){ if (say.parentNode !== $('view3d')) $('view3d').appendChild(say); return; }
  $('market').classList.remove('pop'); $('v3sets').setAttribute('aria-expanded', 'false'); $('deedPop').hidden = true;
  if ($('chatForm').parentNode !== panel) panel.appendChild($('chatForm'));
  if (say.parentNode !== centre) centre.insertBefore(say, centre.querySelector('.cmid'));
  if (log.parentNode !== centre){ centre.appendChild(log); log.scrollTop = log.scrollHeight; }
  setLogOpen(false);
}
// build, rebuild or drop the 3D table so it matches the setting, then redraw whichever board is showing
function applyBoard(){
  const on = want3D() && !!B3mod && mode !== 'menu' && !!shown;
  const key = D.boardKey() + '|' + (shown && shown.opts.jackpot ? 1 : 0);
  if (B3 && (!on || B3.boardKey !== key)){ B3.dispose(); B3 = null; }   // a different board needs a new table
  wrap.classList.toggle('v3d', on);
  mountHud(on);
  layout();
  if (on && !B3){
    try {
      B3 = B3mod.createBoard3D({host:$('v3gl'), floatLayer:$('v3fl'), cardEl:$('v3card'), data:D, engine:E, icons:ICON, face:BDB.faceImg, reduced:BDB.reduced, sfx:snd, jackpot:!!shown.opts.jackpot, follow:camFollow,
        onSpace:i => openSheet('deed', i), onToken:pid => openSheet('player', pid),
        onLost:() => { b3Bad = true; applyBoard(); toast('The 3D table stopped working on this device, so the board switched to flat.', true); }});
      B3.boardKey = key;
    } catch(e){
      console.warn('3D board failed, using the flat one', e); b3Bad = true; B3 = null;
      wrap.classList.remove('v3d'); mountHud(false); layout();
    }
  }
  if (B3) B3.reset(shown, vpos, vjail);
  if (shown) render();
}
function setBoardPref(v){
  boardPref = v === 'flat' ? 'flat' : '3d'; BDB.store.set('ty-board', boardPref);
  if (want3D() && !B3mod) loadB3().then(() => { applyBoard(); if (sheet && sheet.kind === 'menu') drawSheet(true); }); else applyBoard();
}

function cellRect(i){
  const [r, c] = cellOf(i);
  const n = D.SIDE + 1, at = k => k === 1 ? 0 : k === n ? C + (n - 2) * U : C + (k - 2) * U;
  const sz = k => k === 1 || k === n ? C : U;
  return {x:at(c), y:at(r), w:sz(c), h:sz(r)};
}
function spaceCentre(i){ const b = cellRect(i); return {x:b.x + b.w / 2, y:b.y + b.h / 2}; }

/* ---------- tokens ---------- */
const tokEls = [];
function buildTokens(s){
  $('tokens').innerHTML = ''; tokEls.length = 0;
  s.players.forEach((p, i) => {
    const t = mk('div', 'tok'); t.style.setProperty('--pc', p.color); t.innerHTML = tokIcon(p.token);
    $('tokens').appendChild(t); tokEls[i] = t;
  });
}
function placeTokens(){
  const s = shown || state; if (!s) return;
  if (B3){ B3.place(vpos, vjail, true); return; }
  const groups = new Map();
  s.players.forEach((p, i) => {
    if (!tokEls[i]) return;
    tokEls[i].hidden = p.out;
    if (p.out) return;
    const key = vpos[i] + (vpos[i] === D.JAIL && vjail[i] ? 'j' : '');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  });
  for (const [key, list] of groups){
    const i = parseInt(key, 10), b = cellRect(i);
    let cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (i === D.JAIL){ if (key.endsWith('j')){ cx = b.x + b.w * .67; cy = b.y + b.h * .33; } else { cx = b.x + b.w * .3; cy = b.y + b.h * .74; } }
    else if (i % D.SIDE){ // nudge away from the colour band
      const side = sideOf(i), k = U * .12;
      if (side === 'b') cy += k; else if (side === 't') cy -= k; else if (side === 'l') cx -= k; else cx += k;
    }
    const n = list.length, cols = n <= 1 ? 1 : n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), g = TS * .58;
    list.forEach((pid, k) => {
      const col = k % cols, row = Math.floor(k / cols);
      const x = cx + (col - (cols - 1) / 2) * g, y = cy + (row - (rows - 1) / 2) * g;
      tokEls[pid].style.transform = `translate(${(x - TS / 2).toFixed(1)}px,${(y - TS / 2).toFixed(1)}px)`;
    });
  }
  tokEls.forEach((t, i) => t && t.classList.toggle('on', s.phase !== 'over' && i === s.cur));
}

/* ---------- render ---------- */
function render(){
  const s = shown;
  if (!s) return;
  try {
    renderBoard(s); renderPlayers(s); renderTurn(s); renderDeedPop(s); renderCentre(s); renderMarket(s); placeTokens();
    $('roundN').textContent = s.round;
    if (sheet) drawSheet(false);
    drawAuction();
  } catch(e){ console.warn('render', e); }
}
function renderBoard(s){
  if (B3){ B3.sync(s, Q.length < 2 && !document.hidden); return; }
  const hl = s.phase === 'buy' ? s.buy : s.phase === 'auction' && s.auction ? s.auction.sp : -1;
  for (let i = 0; i < S.length; i++){
    const e = spEls[i]; if (!e) continue;
    e.el.classList.toggle('hl', i === hl);
    if (!e.own) continue;
    const o = s.own[i];
    e.el.classList.toggle('owned', o >= 0);
    e.el.classList.toggle('mort', !!s.mort[i]);
    e.own.hidden = o < 0;
    if (o >= 0) e.own.style.setProperty('--oc', s.players[o].color);
    if (e.band){
      const key = String(s.bld[i]);
      if (e.key !== key){ e.key = key; e.band.innerHTML = s.bld[i] === 5 ? '<i class="H"></i>' : '<i></i>'.repeat(s.bld[i]); }
    }
  }
  const fr = spEls[D.FREE];
  if (fr && fr.pr) fr.pr.textContent = s.opts.jackpot ? `Jackpot ${money(s.jackpot)}` : 'Rest stop';
}
const plEls = [];
const prevCash = [];
function kindLabel(pid){
  const st = seats[pid]; if (!st) return '';
  if (st.kind === 'bot') return 'BDB bot · ' + (D.levels[st.level] || D.levels[2]).name;
  if (st.kind === 'you') return role === 'local' ? 'You' : 'You · host';
  if (st.kind === 'human') return 'Pass and play';
  if (st.kind === 'remote') return st.away ? 'Away · bot covering' : (role === 'guest' && pid === mySeat ? 'You' : 'Online');
  if (st.kind === 'guest') return pid === mySeat ? 'You' : 'Online';
  if (st.kind === 'host') return 'Host';
  if (st.kind === 'local') return "On the host's device";
  if (st.kind === 'away') return 'Away · bot covering';
  return '';
}
function renderPlayers(s){
  const box = $('players');
  if (plEls.length !== s.players.length){
    box.innerHTML = ''; plEls.length = 0;
    s.players.forEach((p, i) => {
      const b = mk('button', 'pl'); b.type = 'button'; b.style.setProperty('--pc', p.color);
      const tk = mk('span', 'ptok'); tk.innerHTML = tokIcon(p.token);
      const pn = mk('span', 'pn'); pn.append(mk('b'), mk('small'));
      const pc = mk('span', 'pc');
      const ch = mk('span', 'chips'), pp = mk('span', 'pp');
      b.append(tk, pn, pc, pp, ch); b.onclick = () => openSheet('player', i);
      box.appendChild(b); plEls[i] = {b, pn, pc, ch, pp, key:''};
    });
  }
  s.players.forEach((p, i) => {
    const e = plEls[i];
    e.b.classList.toggle('on', s.phase !== 'over' && i === s.cur);
    e.b.classList.toggle('out', p.out);
    e.pn.firstChild.textContent = p.name;
    const bits = [];
    if (p.out) bits.push('Bankrupt'); else { if (p.jail) bits.push('Benched'); bits.push(kindLabel(i)); }
    e.pn.lastChild.textContent = bits.filter(Boolean).join(' · ');
    const cash = money(p.cash);
    if (e.pc.textContent !== cash){ e.pc.textContent = cash; if (prevCash[i] != null){ e.pc.classList.remove('flash'); void e.pc.offsetWidth; e.pc.classList.add('flash'); } prevCash[i] = p.cash; }
    const key = s.own.map((o, j) => o === i ? j + ':' + s.bld[j] + (s.mort[j] ? 'm' : '') : '').join(',') + '|' + p.cards.length;
    if (key !== e.key){
      e.key = key; e.ch.innerHTML = '';
      for (let j = 0; j < S.length; j++) if (s.own[j] === i){
        const c = mk('i'); c.style.setProperty('--gc', S[j].k === 'prop' ? GR[S[j].g].color : S[j].k === 'transit' ? '#cfd6e6' : '#8a93a8');
        if (s.mort[j]) c.classList.add('m'); if (s.bld[j] === 5) c.classList.add('h'); else if (s.bld[j]) c.classList.add('b');
        c.title = S[j].name; e.ch.appendChild(c);
      }
      if (p.cards.length) e.ch.appendChild(mk('i', 'gj', `+${p.cards.length} card`));
    }
  });
}
function actorPid(){
  const s = state; if (!s) return -1;
  if (role === 'guest') return mySeat >= 0 && !s.players[mySeat].out ? mySeat : -1;
  if (controls(s.cur) && !s.players[s.cur].out) return s.cur;
  const you = seats.findIndex((x, i) => x.kind === 'you' && !s.players[i].out);
  if (you >= 0) return you;
  return seats.findIndex((x, i) => controls(i) && !s.players[i].out);
}
function btn(label, cls, fn, dis){ const b = mk('button', 'k-btn' + (cls ? ' ' + cls : ''), label); b.type = 'button'; b.onclick = fn; if (dis) b.disabled = true; return b; }
function renderTurn(s){
  const tb = $('turnbar'), ac = $('actions');
  tb.innerHTML = ''; ac.innerHTML = '';
  const cur = s.players[s.cur];
  let who = s.cur, prompt = '';
  const wait = busy || Q.length > 0;
  if (s.phase === 'over'){
    const w = s.players[s.over.winner];
    who = s.over.winner; prompt = 'Wins on ' + (s.over.why === 'last' ? 'last one standing' : 'net worth');
  } else if (s.phase === 'debt'){
    const d = s.debts[0]; who = d.pid;
    prompt = `Owes ${money(d.items.reduce((t, x) => t + x.amt, 0))}. Mortgage or sell, then pay. Or go bankrupt.`;
  } else if (s.phase === 'auction'){
    const a = s.auction;
    prompt = `Auction: ${S[a.sp].name}. ${a.by >= 0 ? `High bid ${money(a.high)} by ${s.players[a.by].name}` : 'No bids yet'}`;
  } else if (s.phase === 'buy'){
    prompt = `Landed on ${S[s.buy].name}. Buy it for ${money(S[s.buy].price)} or send it to ${s.opts.auctions ? 'auction' : 'the bank'}.`;
  } else if (s.phase === 'roll'){
    prompt = cur.jail ? `Benched. Roll doubles, pay ${money(E.JAIL_FEE)}${cur.cards.length ? ' or use your card' : ''}.` : s.dbl ? 'Doubles. Roll again.' : 'Roll the dice.';
  } else if (s.phase === 'end') prompt = 'Build, trade or mortgage. Then end the turn.';
  const wp = s.players[who];
  const tk = mk('span', 'mtok'); tk.style.setProperty('--pc', wp.color); tk.innerHTML = tokIcon(wp.token);
  const tt = mk('div', 'tt');
  const mine = controls(who) && s.phase !== 'over';
  tt.append(mk('b', null, s.phase === 'over' ? `${wp.name} wins` : (mine && seats.filter((x, i) => controls(i)).length > 1 ? `${wp.name}, you're up` : mine ? 'Your turn' : `${wp.name}'s turn`)),
    mk('small', null, !mine && isBotSeat(who) && s.phase !== 'over' ? (paused ? 'Bots paused. Press P to resume.' : 'BDB bot is thinking…') : prompt));
  const tm = mk('div', 'tm');
  const lim = s.opts.limitMin ? Math.max(0, s.opts.limitMin * 60000 - elapsed()) : null;
  tm.innerHTML = '';
  if (lim != null){ tm.append(mk('b', null, BDB.fmtTime(lim)), document.createElement('br'), document.createTextNode('left')); tm.id = 'tleft'; }
  else if (s.opts.limitRounds){ tm.append(mk('b', null, `${s.round}/${s.opts.limitRounds}`), document.createElement('br'), document.createTextNode('rounds')); }
  else { tm.append(mk('b', null, String(s.round)), document.createElement('br'), document.createTextNode('round')); }
  tb.append(tk, tt, tm);
  // the 3D HUD has no turn bar on wide screens: the prompt sits in the card of whoever the game is waiting on
  const line = s.phase === 'over' ? '' : !mine && isBotSeat(who) ? (paused ? 'Bots paused. P resumes.' : 'Thinking…') : prompt;
  plEls.forEach((e, i) => { if (e && e.pp) e.pp.textContent = i === who ? line : ''; });

  if (s.phase === 'over'){
    ac.append(btn(role === 'guest' ? 'Ask for a rematch' : 'Run it back', 'primary', rematch), btn('Results', '', showOver), btn('New game', '', backToSetup));
    return;
  }
  const me = actorPid();
  if (s.phase === 'roll' && controls(s.cur)){
    ac.append(rollButton(s.cur, wait));
    if (cur.jail){
      ac.append(btn(`Pay ${money(E.JAIL_FEE)}`, '', () => act(s.cur, {t:'jailPay'}), wait || cur.cash < E.JAIL_FEE));
      if (cur.cards.length) ac.append(btn('Use card', '', () => act(s.cur, {t:'jailCard'}), wait));
    }
  } else if (s.phase === 'buy' && controls(s.cur)){
    const pr = S[s.buy].price;
    if (!hud()) ac.append(btn(`Buy ${money(pr)}`, 'primary', () => act(s.cur, {t:'buy'}), wait || cur.cash < pr),
      btn(s.opts.auctions ? 'Auction it' : 'Pass', '', () => act(s.cur, {t:'decline'}), wait));
  } else if (s.phase === 'end' && controls(s.cur)){
    ac.append(btn('End turn', 'primary', () => act(s.cur, {t:'end'}), wait));
  } else if (s.phase === 'debt' && controls(s.debts[0].pid)){
    const d = s.debts[0], tot = d.items.reduce((t, x) => t + x.amt, 0), p = s.players[d.pid];
    ac.append(btn(`Pay ${money(tot)}`, 'primary', () => act(d.pid, {t:'pay'}), wait || p.cash < tot),
      btn('Go bankrupt', '', () => confirmSheet(`Go bankrupt, ${p.name}?`, E.liquid(s, d.pid) >= tot ? `You could still raise ${money(E.liquid(s, d.pid))} by selling and mortgaging. Bankrupt anyway?` : "You can't raise enough. BDB will hold your lanyard.", 'Go bankrupt', () => act(d.pid, {t:'bankrupt'})), wait));
  } else if (s.phase === 'auction' && s.auction.active.some(controls)){
    ac.append(btn('Open auction', 'primary', () => { aucHidden = false; drawAuction(); }));
  }
  if (me >= 0){
    const inc = s.trades.filter(t => controls(t.to)), out = s.trades.filter(t => controls(t.from));
    if (inc.length) ac.append(btn(inc.length > 1 ? `Offers (${inc.length})` : 'See offer', 'sm hot r', () => inc.length > 1 || out.length ? openSheet('offers') : openSheet('offer', inc[0].id)));
    else if (out.length) ac.append(btn(out.length > 1 ? `Your offers (${out.length})` : 'Your offer', 'sm r', () => openSheet('offers')));
    ac.append(btn('Trade', 'sm l', () => openTrade(me), s.phase === 'auction'));
    ac.append(btn(hud() ? 'Properties' : controls(s.cur) && s.cur !== me ? 'Properties' : 'My properties', 'sm l', () => openSheet('player', me)));
  }
  // 3D HUD on wide screens: the main action sits dead centre, helpers either side of it
  if (hud() && !wrap.classList.contains('stack')){
    const L = mk('div', 'grp gl'), M = mk('div', 'grp gm'), Rt = mk('div', 'grp gr');
    for (const b of [...ac.children]) (b.classList.contains('l') ? L : b.classList.contains('r') || b.classList.contains('sm') ? Rt : M).appendChild(b);
    ac.append(L, M, Rt);
  }
}

/* ---------- buy decision in the 3D HUD: the deed slides in, the camera drops down beside the space (mockups B) ---------- */
const hud = () => wrap.classList.contains('v3d');
let deedKey = '';
function renderDeedPop(s){
  const box = $('deedPop'), on = hud() && mode === 'play' && s.phase === 'buy' && controls(s.cur) && S[s.buy];
  if (!on){ box.hidden = true; deedKey = ''; if (B3 && B3.closeUpOn >= 0 && !(s.phase === 'buy')) B3.release(); return; }
  const wait = busy || Q.length > 0, cur = s.players[s.cur], pr = S[s.buy].price, key = s.buy + '|' + wait + '|' + (cur.cash >= pr);
  if (B3 && !wait) B3.closeUp(s.buy);
  if (key === deedKey && !box.hidden) return;
  deedKey = key; box.innerHTML = ''; box.hidden = false;
  box.appendChild(deedCard(s, s.buy));
  const row = mk('div', 'row');
  row.append(btn(`Buy ${money(pr)}`, 'primary', () => act(s.cur, {t:'buy'}), wait || cur.cash < pr), btn(s.opts.auctions ? 'Auction' : 'Pass', '', () => act(s.cur, {t:'decline'}), wait));
  box.appendChild(row);
  const g = S[s.buy].k === 'prop' ? S[s.buy].g : -1;
  let tip = cur.cash < pr ? `You need ${money(pr - cur.cash)} more. Mortgage something or send it to auction.` : 'B buys, A sends it to auction.';
  if (g >= 0){ const owners = new Set(GR[g].sp.filter(i => i !== s.buy).map(i => s.own[i]).filter(o => o >= 0 && o !== s.cur)); if (owners.size === 1 && GR[g].sp.filter(i => i !== s.buy).every(i => s.own[i] >= 0 && s.own[i] !== s.cur)) tip = `${s.players[[...owners][0]].name} owns the rest of this set. Buying it blocks them. ` + tip; else if (GR[g].sp.filter(i => i !== s.buy).every(i => s.own[i] === s.cur)) tip = 'This finishes your set. ' + tip; }
  box.appendChild(mk('p', 'note', tip));
}

/* ---------- hold to roll: the longer you hold, the harder the throw. The meter swings up and down, so timing counts ---------- */
let charge = null;                 // {pid, t0, p}
const POW_PERIOD = 1100;
function powNow(t0){ const k = ((performance.now() - t0) / POW_PERIOD) % 2; return k < 1 ? k : 2 - k; }
function rollButton(pid, dis){
  const b = btn('', 'primary roll', null, dis);
  b.append(mk('span', 'rl', 'Roll dice'), mk('span', 'rh', 'Hold for power'));
  b.style.setProperty('--pow', charge && charge.pid === pid ? charge.p : 0);
  if (charge && charge.pid === pid) b.classList.add('charging');
  b.addEventListener('pointerdown', e => { if (e.button > 0 || b.disabled) return; e.preventDefault(); startCharge(pid); });
  b.addEventListener('click', e => { if (e.detail === 0 && !charge) act(pid, {t:'roll', pow:.5}); });   // keyboard press on the focused button
  b.addEventListener('contextmenu', e => e.preventDefault());
  return b;
}
function startCharge(pid){
  const s = state;
  if (charge || !s || s.phase !== 'roll' || s.cur !== pid || !controls(pid) || busy || Q.length || mode !== 'play') return;
  charge = {pid, t0:performance.now(), p:0};
  const tick = () => {
    if (!charge) return;
    charge.p = powNow(charge.t0);
    const b = document.querySelector('#actions .roll');
    if (b){ b.classList.add('charging'); b.style.setProperty('--pow', charge.p.toFixed(3)); const h = b.querySelector('.rh'); if (h) h.textContent = `Power ${Math.round(charge.p * 100)}%`; const l = b.querySelector('.rl'); if (l) l.textContent = 'Let go to roll'; }
    if (B3) B3.charge(charge.p);
    charge.raf = requestAnimationFrame(tick);
  };
  tick();
}
function releaseCharge(cancel){
  if (!charge) return;
  const c = charge; charge = null; cancelAnimationFrame(c.raf);
  if (B3) B3.charge(null);
  const held = performance.now() - c.t0;
  if (cancel){ render(); return; }
  act(c.pid, {t:'roll', pow: held < 170 ? .45 + Math.random() * .2 : Math.max(.05, c.p)});
}
addEventListener('pointerup', () => releaseCharge(false));
addEventListener('pointercancel', () => releaseCharge(true));
addEventListener('blur', () => releaseCharge(true));

/* ---------- who owns what, set by set (desktop panel) ---------- */
let marketKey = '';
function renderMarket(s){
  const box = $('market'); if (!box || (box.offsetParent === null && !box.classList.contains('pop'))) { marketKey = ''; return; }
  const key = D.boardKey() + '|' + s.own.join(',') + '|' + s.bld.join('') + '|' + s.mort.map(m => m ? 1 : 0).join('') + '|' + s.players.map(p => p.color + (p.out ? 'x' : '')).join('');
  if (key === marketKey) return; marketKey = key;
  box.innerHTML = '';
  const row = (color, label, list) => {
    const r = mk('div', 'mrow'); const sw = mk('i', 'msw'); sw.style.background = color; r.append(sw);
    const cells = mk('div', 'mcells');
    for (const i of list){
      const o = s.own[i], c = mk('button', 'mc' + (o >= 0 ? ' own' : '') + (s.mort[i] ? ' m' : '')); c.type = 'button';
      c.title = S[i].name + (o >= 0 ? ` · ${s.players[o].name}` : ' · for sale');
      if (o >= 0) c.style.setProperty('--oc', s.players[o].color);
      if (s.bld[i]) c.textContent = s.bld[i] === 5 ? 'H' : String(s.bld[i]);
      c.onclick = () => openSheet('deed', i); cells.appendChild(c);
    }
    r.append(mk('small', null, label), cells); box.appendChild(r);
  };
  GR.forEach(g => row(g.color, g.name, g.sp));
  row('#cfd6e6', 'Transit', S.filter(x => x.k === 'transit').map(x => x.i));
  row('#aab3c6', 'Machines', S.filter(x => x.k === 'util').map(x => x.i));
}
function renderCentre(s){
  if (B3){
    B3.setDice(s.dice);
    const info = $('v3info'); info.textContent = '';
    info.append(document.createTextNode('Bank '), mk('b', null, String(s.bank.h)), document.createTextNode(' houses · '), mk('b', null, String(s.bank.H)), document.createTextNode(' hotels'));
    syncLog(s);
    return;
  }
  setDice(s.dice);
  renderCard(s);
  const info = $('cinfo'); info.innerHTML = '';
  if (s.opts.jackpot){ info.append(document.createTextNode('Jackpot '), mk('b', null, money(s.jackpot)), document.createElement('br')); }
  info.append(document.createTextNode(`Bank: ${s.bank.h} houses · ${s.bank.H} hotels`));
  syncLog(s);
}
function renderCard(s){
  s = s || shown; const box = $('cardslot');
  let key = '', node = null;
  if (s && s.phase === 'buy'){
    const sp = S[s.buy]; key = 'sale' + s.buy;
    if (box.dataset.key !== key){
      node = mk('div', 'gcard sale'); node.style.setProperty('--gb', sp.k === 'prop' ? GR[sp.g].color : '#cfd6e6');
      node.append(mk('small', null, 'For sale'), mk('p', null, sp.name), mk('div', 'gp', money(sp.price)));
    }
  } else if (slot && slot.k === 'card'){
    key = 'card' + slot.deck + slot.id + ':' + slot.n;
    if (box.dataset.key !== key){
      const c = D.cards[slot.deck][slot.id], chip = cardChip(c);
      node = mk('div', 'gcard ' + slot.deck); node.append(mk('small', null, D.deckName[slot.deck]), mk('p', null, E.cardText(slot.deck, slot.id)));
      if (chip) node.appendChild(mk('div', 'gchip' + (chip.bad ? ' bad' : chip.good ? ' good' : ''), chip.t));
    }
  }
  if (box.dataset.key === key) return;
  box.dataset.key = key; box.innerHTML = '';
  if (node) box.appendChild(node);
}
/* the short line under a card: what it does in a word or two */
function cardChip(c){
  if (!c) return null;
  switch (c.k){
    case 'money': return {t:(c.amt > 0 ? '+' : '-') + money(Math.abs(c.amt)), good:c.amt > 0, bad:c.amt < 0};
    case 'each': return {t:(c.amt > 0 ? '+' : '-') + money(Math.abs(c.amt)) + ' each player', good:c.amt > 0, bad:c.amt < 0};
    case 'perProp': return {t:(c.amt > 0 ? '+' : '-') + money(Math.abs(c.amt)) + ' per property', good:c.amt > 0, bad:c.amt < 0};
    case 'repair': return {t:`-${money(c.h)} a house, -${money(c.H)} a hotel`, bad:true};
    case 'rich': return {t:'+' + money(c.amt), good:true};
    case 'poor': return {t:'-' + money(c.amt), bad:true};
    case 'pot': return {t:'Half the jackpot', good:true};
    case 'free': return {t:'Keep this card', good:true};
    case 'jail': return {t:'Benched', bad:true};
    case 'again': return {t:'Roll again', good:true};
    case 'fwd': return {t:`Ahead ${c.n}`};
    case 'back': return {t:`Back ${c.n}`};
    case 'goto': return c.to === 'go' ? {t:'Double pay', good:true} : {t:'Advance'};
    case 'near': case 'nearProp': return {t:'Advance'};
  }
  return null;
}
let feedLen = 0;
function addFeed(text, cls, color, batch){
  const li = mk('li', cls || null);
  if (Array.isArray(text)){ li.append(mk('b', null, text[0] + ': '), document.createTextNode(text[1])); }
  else li.textContent = text;
  if (color) li.style.setProperty('--pc', color);
  const log = $('log');
  const stick = batch || log.scrollTop + log.clientHeight >= log.scrollHeight - 40;
  log.appendChild(li);
  while (log.children.length > 140) log.firstChild.remove();
  if (stick) log.scrollTop = log.scrollHeight;
}
function syncLog(s){
  const log = $('log'), stick = !log.clientHeight || log.scrollTop + log.clientHeight >= log.scrollHeight - 40;
  for (const l of s.log){ if (l.n > lastLogN){ addFeed(l.x, null, null, stick); lastLogN = l.n; } }
}

/* ---------- dice ---------- */
const PIPS = {1:[4], 2:[0, 8], 3:[0, 4, 8], 4:[0, 2, 6, 8], 5:[0, 2, 4, 6, 8], 6:[0, 2, 3, 5, 6, 8]};
const dieEls = [$('d0'), $('d1'), $('d2')];
for (const d of dieEls) for (let k = 0; k < 9; k++) d.appendChild(mk('i'));
function face(el, n){ [...el.children].forEach((p, k) => p.classList.toggle('on', !!n && PIPS[n].includes(k))); }
// the third (gold) die only shows on boards that roll three
function setDice(d){ $('d2').hidden = (D.DICE || 2) < 3; dieEls.forEach((el, k) => face(el, d[k] || 0)); }
async function rollDice(d, m, pow){
  if (!m){ setDice(d); return; }
  $('d2').hidden = d.length < 3;
  const els = dieEls.slice(0, d.length);
  els.forEach(el => el.classList.remove('roll')); void els[0].offsetWidth; els.forEach(el => el.classList.add('roll'));
  const end = performance.now() + 480 * m * (pow == null ? 1 : .75 + pow * .7);
  while (performance.now() < end){ els.forEach(el => face(el, 1 + (Math.random() * 6 | 0))); BDB.sfx.tick(); await wait(60); }
  setDice(d);
}

/* ---------- fx: particles + floating money ---------- */
const parts = []; let fxRaf = 0;
function boardToStage(x, y){ const br = board.getBoundingClientRect(), sr = $('stage').getBoundingClientRect(); return {x: x + br.left - sr.left, y: y + br.top - sr.top}; }
function burst(i, color, n = 22){
  if (BDB.reduced) return;
  const c = spaceCentre(i), p = boardToStage(c.x, c.y);
  for (let k = 0; k < n; k++){ const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 160; parts.push({x:p.x, y:p.y, vx:Math.cos(a) * v, vy:Math.sin(a) * v - 60, life:.9 + Math.random() * .4, c:color, r:2 + Math.random() * 3}); }
  runFx();
}
function floatText(i, text, color){
  const c = spaceCentre(i), p = boardToStage(c.x, c.y);
  parts.push({x:p.x, y:p.y - 6, vx:0, vy:-38, life:1.5, c:color, text});
  runFx();
}
function runFx(){ if (!fxRaf){ let last = performance.now(); const tick = now => { const dt = Math.min(.05, (now - last) / 1000); last = now; drawFx(dt); fxRaf = parts.length ? requestAnimationFrame(tick) : 0; }; fxRaf = requestAnimationFrame(tick); } }
function drawFx(dt){
  const r = $('stage').getBoundingClientRect();
  fxc.clearRect(0, 0, r.width, r.height);
  for (let k = parts.length - 1; k >= 0; k--){
    const p = parts[k]; p.life -= dt;
    if (p.life <= 0){ parts.splice(k, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    fxc.globalAlpha = Math.min(1, p.life * 1.6);
    if (p.text){
      fxc.font = `600 ${Math.max(20, U * .55)}px Teko, "Arial Narrow", sans-serif`; fxc.textAlign = 'center';
      fxc.lineWidth = 4; fxc.strokeStyle = 'rgba(5,12,28,.9)'; fxc.strokeText(p.text, p.x, p.y); fxc.fillStyle = p.c; fxc.fillText(p.text, p.x, p.y);
    } else { p.vy += 420 * dt; fxc.fillStyle = p.c; fxc.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r * 1.6); }
  }
  fxc.globalAlpha = 1;
}
function shake(){ if (BDB.reduced) return; board.classList.remove('shake'); void board.offsetWidth; board.classList.add('shake'); }

/* ---------- animation queue ---------- */
function enqueue(s, ev){ Q.push({s, ev}); if (!busy) pump(); }
let playGen = 0;                // bumped when a game starts or stops, so animation left over from the last one cannot touch the new one
async function pump(){
  const gen = playGen;
  busy = true; renderTurnSafe();
  while (Q.length){
    const {s, ev} = Q.shift();
    try { await playEvents(s, ev); } catch(e){ console.warn('anim', e); }
    if (gen !== playGen) return;
    shown = s;
    s.players.forEach((p, i) => { vpos[i] = p.pos; vjail[i] = !!p.jail; });
    render();
    try { react(ev, s); } catch(e){ console.warn('react', e); }
  }
  busy = false;
  render();
  checkPrompts();
  if (B3) B3.relax();
  if (shown && shown.phase === 'over') setTimeout(showOver, B3 && !BDB.reduced && SPEEDS[speed].anim > .3 ? 2600 : 900);
}
function renderTurnSafe(){ try { if (shown) renderTurn(shown); } catch(e){} }
/* The same events on the 3D table. Every await in here is a tween (time-based, finished by a watchdog if frames stop)
   or a plain timer, so the game can never hang on an animation. m = 0 means "just show the end state". */
const RED = '#ff7a6b', GREEN = '#4ade80', BANK_AT = {x:0, y:.3, z:1.9};
async function playEvents3D(V, s, ev){
  const m = (Q.length > 2 || document.hidden) ? 0 : SPEEDS[speed].anim;
  const P = s.players, done = new Set();
  let viaCard = false;
  if (!m){                        // fast-forward: skip the confetti of floaters and bursts, keep the end state
    V = Object.assign(Object.create(V), {floatTok(){}, floatSp(){}, burstSpace(){}, shake(){}, passGo(){}, coins:() => Promise.resolve()});
  }
  const gen = playGen;
  for (let k = 0; k < ev.length; k++){
    const e = ev[k], nx = ev[k + 1];
    if (V.dead || gen !== playGen) return;
    switch (e.t){
      case 'roll': await V.roll(e.d, m, e.pow); if (m) await wait(150 * m); break;
      case 'move': {
        const go = nx && nx.t === 'go' && nx.pid === e.pid ? nx : null;
        if (go) done.add(go);
        vjail[e.pid] = false; vpos[e.pid] = e.to;
        await V.move(e.pid, e.from, e.n, e.to, {m, quick:viaCard, onGo: go ? () => V.passGo(e.pid, go.amt, go.exact) : null});
        if (m) await wait(90 * m);
        break;
      }
      case 'jail': vpos[e.pid] = D.JAIL; vjail[e.pid] = true; BDB.sfx.bad(); await V.toJail(e.pid, m); if (m) await wait(220 * m); break;
      case 'unjail':
        vjail[e.pid] = false;
        if (e.how === 'paid' || e.how === 'forced') V.floatTok(e.pid, '-' + money(E.JAIL_FEE), RED);
        if (!ev.slice(k + 1).some(x => x.t === 'move' && x.pid === e.pid)) await V.leaveJail(e.pid, m);   // otherwise the move itself hops out over the bars
        break;
      case 'card': {
        const c = D.cards[e.deck][e.id]; viaCard = true;
        BDB.sfx.pop();
        await V.card(e.deck, D.deckName[e.deck], E.cardText(e.deck, e.id), m, cardChip(c), (s.players[e.pid] || {}).name || '');
        if (c.k === 'money'){ V.floatTok(e.pid, (c.amt > 0 ? '+' : '-') + money(Math.abs(c.amt)), c.amt > 0 ? GREEN : RED); if (c.amt > 0) V.coins(BANK_AT, V.tokPos(e.pid), 5, m); else V.coins(V.tokPos(e.pid), s.opts.jackpot ? V.spPos(D.FREE, .2) : BANK_AT, 4, m); }
        break;
      }
      case 'pot': V.coins(V.spPos(D.FREE, .2), V.tokPos(e.pid), 8, m); V.floatTok(e.pid, '+' + money(e.amt), GREEN); BDB.sfx.good(); break;
      case 'again': BDB.sfx.good(); break;
      case 'pick': if (s.players[e.pid] && s.players[e.by]){ const a = e.pays ? e.pid : e.by, z = e.pays ? e.by : e.pid; V.coins(V.tokPos(a), V.tokPos(z), 5, m); V.floatTok(a, '-' + money(e.amt), RED); V.floatTok(z, '+' + money(e.amt), GREEN); } break;
      case 'go': if (!done.has(e)) V.passGo(e.pid, e.amt, e.exact); break;
      case 'turn': viaCard = false; V.hideCard(); break;
      case 'buy': case 'won': V.burstSpace(e.sp, P[e.pid].color); V.floatTok(e.pid, '-' + money(e.amt), RED); BDB.sfx.good(); break;
      case 'rent':
        V.floatTok(e.pid, '-' + money(e.amt), RED);
        if (e.to >= 0){ V.coins(V.tokPos(e.pid), V.tokPos(e.to), 3 + e.amt / 70, m).then(() => { if (!V.dead) V.floatTok(e.to, '+' + money(e.amt), GREEN); }); }
        if (e.amt >= 400) V.shake(.18, .4);
        BDB.sfx.bad(); if (m) await wait(480 * m);
        break;
      case 'tax': V.floatTok(e.pid, '-' + money(e.amt), RED); V.coins(V.tokPos(e.pid), s.opts.jackpot ? V.spPos(D.FREE, .2) : BANK_AT, 5, m); if (m) await wait(260 * m); break;
      case 'jackpot': V.coins(V.spPos(D.FREE, .2), V.tokPos(e.pid), 12, m); V.floatTok(e.pid, '+' + money(e.amt), GREEN); V.burstSpace(D.FREE, '#f2c14e', 40); BDB.sfx.big(); break;
      case 'build': V.burstSpace(e.sp, e.n === 5 ? '#ff5a4a' : '#2fbf5b', 12); BDB.sfx.pop(); break;
      case 'sell': V.floatSp(e.sp, '+' + money(e.amt), GREEN); BDB.sfx.pop(); break;
      case 'mortgage': V.floatSp(e.sp, '+' + money(e.amt), GREEN); snd.tap(); break;
      case 'unmortgage': V.floatSp(e.sp, '-' + money(e.amt), RED); snd.tap(); break;
      case 'paid': V.floatTok(e.pid, '-' + money(e.amt), RED); break;
      case 'set': BDB.sfx.big(); V.glowGroup(e.g, m); if (m) await wait(340 * m); break;
      case 'bankrupt': BDB.sfx.bad(); await V.bankrupt(e.pid, m); break;
      case 'trade': BDB.sfx.good(); V.coins(V.tokPos(e.pid), V.tokPos(e.to), 4, m); V.coins(V.tokPos(e.to), V.tokPos(e.pid), 4, m); break;
      case 'over': V.celebrate(e.pid); break;
    }
  }
}
async function playEvents(s, ev){
  if (B3) return playEvents3D(B3, s, ev);
  const m = (Q.length > 2 || document.hidden) ? 0 : SPEEDS[speed].anim;
  const step = SPEEDS[speed].step;
  for (const e of ev){
    switch (e.t){
      case 'roll': await rollDice(e.d, m, e.pow); if (m) await wait(120 * m); break;
      case 'move': {
        const dir = Math.sign(e.n) || 1, n = Math.abs(e.n);
        vjail[e.pid] = false;
        if (!m || n === 0){ vpos[e.pid] = e.to; placeTokens(); break; }
        for (let k = 1; k <= n; k++){
          vpos[e.pid] = ((e.from + dir * k) % S.length + S.length) % S.length;
          placeTokens();
          const se = spEls[vpos[e.pid]]; if (se && !BDB.reduced){ se.el.style.setProperty('--pc', s.players[e.pid].color); se.el.classList.remove('step', 'land'); void se.el.offsetWidth; se.el.classList.add(k === n ? 'land' : 'step'); }
          const t = tokEls[e.pid]; if (t){ t.classList.remove('hop'); void t.offsetWidth; t.classList.add('hop'); }
          if (k % 2) BDB.sfx.tick();
          await wait(step);
        }
        await wait(90 * m);
        break;
      }
      case 'jail': vpos[e.pid] = D.JAIL; vjail[e.pid] = true; placeTokens(); BDB.sfx.bad(); if (m) await wait(420 * m); break;
      case 'unjail': vjail[e.pid] = false; placeTokens(); break;
      case 'card': slot = {k:'card', deck:e.deck, id:e.id, n:Math.random()}; renderCard(s); BDB.sfx.pop(); if (m) await wait(1500 * m); break;
      case 'turn': slot = null; break;
      case 'go': floatText(0, '+$' + e.amt, '#f2c14e'); if (e.exact) burst(0, '#f2c14e', 40); break;
      case 'pot': floatText(D.FREE, '-' + money(e.amt), '#f2c14e'); break;
      case 'buy': case 'won': burst(e.sp, s.players[e.pid].color); BDB.sfx.good(); break;
      case 'rent': floatText(e.sp, '-' + money(e.amt), '#ff7a6b'); if (e.amt >= 400) shake(); BDB.sfx.bad(); break;
      case 'tax': floatText(e.sp, '-' + money(e.amt), '#ff7a6b'); break;
      case 'jackpot': floatText(D.FREE, '+' + money(e.amt), '#4ade80'); burst(D.FREE, '#f2c14e', 40); BDB.sfx.big(); break;
      case 'build': burst(e.sp, e.n === 5 ? '#ff5a4a' : '#2fbf5b', 12); BDB.sfx.pop(); break;
      case 'set': BDB.sfx.big(); for (const i of GR[e.g].sp) burst(i, GR[e.g].color, 14); if (m) await wait(300 * m); break;
      case 'bankrupt': shake(); BDB.sfx.bad(); break;
      case 'trade': BDB.sfx.good(); break;
    }
  }
}

/* ---------- BDB on the mic ---------- */
let lastSay = 0, turnsQuiet = 0;
const lastPick = {};
let talk = BDB.store.get('ty-talk') === 'on';                // BDB's commentary bubble: off unless switched on in the menu
document.body.classList.toggle('nosay', !talk);
function say(key, vars, tag){
  if (!talk) return;
  const arr = D.lines[key]; if (!arr) return;
  let k; do { k = Math.floor(Math.random() * arr.length); } while (arr.length > 1 && k === lastPick[key]);
  lastPick[key] = k;
  const text = arr[k].replace(/\{(\w+)\}/g, (_, v) => vars[v] != null ? vars[v] : '');
  BDB.say(text, tag || 'BDB on the mic'); lastSay = performance.now(); turnsQuiet = 0;
}
function react(ev, s){
  let best = null;
  const P = i => (s.players[i] || {}).name || '';
  const cand = (pri, key, vars, opt = {}) => { if (opt.chance != null && Math.random() > opt.chance) return; if (!best || pri > best.pri) best = {pri, key, vars, ...opt}; };
  for (const e of ev){
    const v = {p:P(e.pid), o:e.to != null && e.to >= 0 ? P(e.to) : 'the bank', sp: e.sp != null ? S[e.sp].name : '', amt: e.amt != null ? Math.round(e.amt).toLocaleString('en-CA') : '', g: e.g != null ? GR[e.g].name : ''};
    switch (e.t){
      case 'over': cand(100, 'win', {p:P(e.pid)}, {crit:true}); break;
      case 'timeup': cand(95, 'timeup', v, {crit:true, shout:'FINAL TURN'}); break;
      case 'bankrupt': cand(90, 'bankrupt', v, {crit:true, shout:'BANKRUPT', bad:true}); break;
      case 'set': cand(85, 'set', v, {crit:true, shout:'FULL SET'}); break;
      case 'jail': cand(e.why === 'speeding' ? 80 : 70, e.why === 'speeding' ? 'speeding' : 'jail', v, {crit:true, shout:'BENCHED', bad:true}); break;
      case 'trade': cand(75, 'trade', v, {crit:true}); break;
      case 'rent': if (e.amt >= 300) cand(72, 'rentBig', v, {crit:true}); else cand(38, 'rent', v, {chance:.55}); break;
      case 'jackpot': cand(68, 'jackpot', v, {crit:true, shout:'JACKPOT'}); break;
      case 'auction': cand(60, 'auction', v, {crit:true}); break;
      case 'won': cand(58, 'won', v); break;
      case 'nobid': cand(50, 'nobid', v); break;
      case 'build': if (e.n === 5) cand(55, 'hotel', v, {shout:'HOTEL'}); else cand(28, 'build', v, {chance:.45}); break;
      case 'buy': if (e.amt >= 300) cand(52, 'buyBig', v); else cand(45, 'buy', v, {chance:.75}); break;
      case 'reject': cand(44, 'reject', {o:P(e.to)}); break;
      case 'unjail': if (e.how !== 'forced') cand(40, 'jailOut', v, {chance:.7}); break;
      case 'roll': if (!e.util && e.d[0] === e.d[1]) cand(36, 'doubles', v, {chance:.55, shout:'DOUBLES'}); break;
      case 'mortgage': cand(34, 'mortgage', v, {chance:.5}); break;
      case 'card': cand(30, 'card', v, {chance:.3}); break;
      case 'tax': cand(30, 'tax', v, {chance:.6}); break;
      case 'go': if (e.exact) cand(66, 'goExact', v, {crit:true, shout:'DOUBLE PAY'}); else cand(25, 'go', v, {chance:.3}); break;
      case 'again': cand(48, 'again', v, {shout:'ROLL AGAIN'}); break;
      case 'pot': cand(46, 'pot', v); break;
      case 'rest': cand(20, 'rest', v, {chance:.6}); break;
      case 'turn': turnsQuiet++; break;
    }
  }
  const now = performance.now();
  if (best && best.shout) BDB.shout(best.shout, best.bad);
  if (best && (best.crit || now - lastSay > 4500)) say(best.key, best.vars);
  else if (talk && !best && turnsQuiet >= 8 && now - lastSay > 6000){ BDB.roast(); lastSay = now; turnsQuiet = 0; }
}

/* ---------- acting ---------- */
function controls(pid){
  const st = seats[pid]; if (!st || !state) return false;
  if (role === 'guest') return pid === mySeat;
  return st.kind === 'you' || st.kind === 'human';
}
function isBotSeat(pid){
  const st = seats[pid]; if (!st) return false;
  return st.kind === 'bot' || ((st.kind === 'remote' || st.kind === 'away') && !!st.away) || st.kind === 'away';
}
const isBot = pid => role !== 'guest' && isBotSeat(pid);
const MGMT = new Set(['build', 'sell', 'mortgage', 'unmortgage', 'propose', 'accept', 'reject', 'cancel', 'bid', 'pass']);
function act(pid, a){
  if (!state || pid < 0 || !controls(pid) || mode !== 'play') return;
  if ((busy || Q.length) && !MGMT.has(a.t)) return;
  if (role === 'guest'){ if (room && hostPeer) room.send('act', {a}, hostPeer); return; }
  commit(pid, a);
}
function commit(pid, a, peer){
  const r = E.step(state, pid, a);
  if (r.err){
    if (peer){ room && room.send('err', {msg:r.err}, peer); }
    else if (pid >= 0 && !isBot(pid)) toast(r.err, true);
    return false;
  }
  state = r.state;
  if (role === 'host'){ broadcastState(r.ev); saveRoom(); }
  if (role === 'local') saveGame();
  enqueue(state, r.ev);
  return true;
}
/* a new offer for a seat on this device: a toast with a button, never a pop up in the middle of your turn */
function checkPrompts(){
  const s = state; if (!s || mode !== 'play') return;
  for (const t of s.trades){
    if (t.id <= lastTradeSeen) continue;
    lastTradeSeen = Math.max(lastTradeSeen, t.id);
    if (!controls(t.to)) continue;
    const multi = seats.filter((x, i) => controls(i)).length > 1;
    toast(`${s.players[t.from].name} ${t.counter ? 'countered' : 'sent ' + (multi ? s.players[t.to].name : 'you') + ' an offer'}.`, false, {label:'See offer', fn:() => openSheet('offer', t.id)});
  }
  if (sheet && (sheet.kind === 'offer' || sheet.kind === 'offers')) drawSheet(false);
}

/* ---------- sheets ---------- */
let sheet = null;               // {kind, arg}
let tr = null;                  // trade being written
function openSheet(kind, arg){ if (mode === 'menu' && !['room', 'board', 'pick'].includes(kind)) return; sheet = {kind, arg}; drawSheet(true); $('sheetWrap').hidden = false; }
function closeSheet(){ sheet = null; $('sheetWrap').hidden = true; $('sheet').innerHTML = ''; }
$('sheetWrap').addEventListener('pointerdown', e => { $('sheetWrap')._down = e.target === $('sheetWrap'); });
$('sheetWrap').addEventListener('click', e => { if ($('sheetWrap')._down && e.target === $('sheetWrap') && !(sheet && sheet.kind === 'room')) closeSheet(); });
function head(title, sub){
  const hd = mk('div', 'sh-head'); const t = mk('div'); t.style.flex = '1'; t.style.minWidth = '0';
  const h3 = mk('h3', null, title); t.appendChild(h3); if (sub) t.appendChild(mk('div', 'sub', sub));
  const x = mk('button', 'x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.onclick = () => { if (sheet && sheet.kind === 'room') leaveTable(); else closeSheet(); };
  hd.append(t, x); return hd;
}
function drawSheet(force){
  if (!sheet) return;
  if (!force && (sheet.kind === 'trade' || sheet.kind === 'menu' || sheet.kind === 'confirm' || sheet.kind === 'board')) return;
  const box = $('sheet');
  const scroll = box.querySelector('.sh-body') ? box.querySelector('.sh-body').scrollTop : 0;
  const ae = document.activeElement, refocus = ae && box.contains(ae) && ae.id ? ae.id : '';
  box.innerHTML = '';
  const fn = {deed:sheetDeed, player:sheetPlayer, trade:sheetTrade, offer:sheetOffer, offers:sheetOffers, menu:sheetMenu, room:sheetRoom, confirm:sheetConfirm, board:sheetBoard, pick:sheetPick}[sheet.kind];
  if (!fn || fn(box) === false){ closeSheet(); return; }
  const b = box.querySelector('.sh-body'); if (b && (!force || sheet.kind === 'room')) b.scrollTop = scroll;
  if (refocus && $(refocus)){ const el = $(refocus); el.focus(); if (el.setSelectionRange && el.value != null) try { el.setSelectionRange(el.value.length, el.value.length); } catch(e){} }
}
const gcol = i => S[i].k === 'prop' ? GR[S[i].g].color : S[i].k === 'transit' ? '#cfd6e6' : S[i].k === 'util' ? '#aab3c6' : '#efe3cc';
function deedCard(s, i){
  const sp = S[i], d = mk('div', 'deed');
  const db = mk('div', 'db'); db.style.setProperty('--gc', gcol(i));
  db.append(mk('small', null, sp.k === 'prop' ? GR[sp.g].name : sp.k === 'transit' ? 'Transit' : sp.k === 'util' ? 'Utility' : 'Space'), mk('b', null, sp.name));
  d.appendChild(db);
  const tb = mk('table'), row = (a, b, now) => { const r = mk('tr', now ? 'now' : null); r.append(mk('td', null, a), mk('td', null, b)); tb.appendChild(r); };
  const o = s ? s.own[i] : -1;
  if (sp.k === 'prop'){
    const set = o >= 0 && E.ownsGroup(s, o, sp.g), b = o >= 0 ? s.bld[i] : -1;
    row('Rent', money(sp.rent[0]), b === 0 && !set);
    row('With the full set', money(sp.rent[0] * 2), b === 0 && set);
    for (let k = 1; k <= 4; k++) row(`With ${k} house${k > 1 ? 's' : ''}`, money(sp.rent[k]), b === k);
    row('With a hotel', money(sp.rent[5]), b === 5);
    d.appendChild(tb);
    const f = mk('div', 'df'); f.innerHTML = '';
    f.append(mk('b', null, `Houses ${money(GR[sp.g].hc)} each`), document.createTextNode(`. A hotel is 4 houses plus ${money(GR[sp.g].hc)}. Buildings sell back for half. `),
      mk('b', null, `Mortgage ${money(E.mortVal(i))}`), document.createTextNode(`, unmortgage ${money(E.unmortCost(i))}.`));
    d.appendChild(f);
  } else if (sp.k === 'transit'){
    const n = o >= 0 ? E.countKind(s, o, 'transit') : 0;
    [1, 2, 3, 4].forEach(k => row(`${k} transit owned`, money(25 * (1 << (k - 1))), n === k));
    d.appendChild(tb);
    const f = mk('div', 'df'); f.append(mk('b', null, `Price ${money(sp.price)}`), document.createTextNode(`. Mortgage ${money(E.mortVal(i))}, unmortgage ${money(E.unmortCost(i))}.`)); d.appendChild(f);
  } else if (sp.k === 'util'){
    const n = o >= 0 ? E.countKind(s, o, 'util') : 0;
    row('One machine owned', '4 × dice', n === 1); row(S.filter(x => x.k === 'util').length > 2 ? 'Two or more owned' : 'Both machines owned', '10 × dice', n >= 2);
    d.appendChild(tb);
    const f = mk('div', 'df'); f.append(mk('b', null, `Price ${money(sp.price)}`), document.createTextNode(`. Mortgage ${money(E.mortVal(i))}, unmortgage ${money(E.unmortCost(i))}.`)); d.appendChild(f);
  } else {
    const txt = {go:`Collect ${money(D.GO)} every time you pass. Land right on it and collect ${money(D.GO2)}. BDB says this is the only lap he finishes.`,
      jail:'Just visiting, or Benched. Get out by rolling doubles (3 tries), paying $50, or using a get-off-the-bench card. On the third miss you pay $50 and move.',
      free: s && s.opts.jackpot ? `Land here to take the Break Room jackpot. Right now: ${money(s.jackpot)}.` : 'Free rest stop. Nothing happens. BDB naps here.',
      gojail:`Go straight to Benched. Do not pass Clock In, do not collect ${money(D.GO)}.`,
      tax:`Pay ${money(sp.amt || 0)}${!s || s.opts.jackpot ? ' into the Break Room jackpot' : ''}.`,
      card:`Draw a ${D.deckName[sp.deck]} card and do what it says.`}[sp.k];
    const f = mk('div', 'df', txt); d.appendChild(f);
  }
  return d;
}
function sheetDeed(box){
  const s = shown || state, i = sheet.arg, sp = S[i];
  box.appendChild(head(sp.name, sp.k === 'prop' ? GR[sp.g].name + ' set' : null));
  const body = mk('div', 'sh-body'); box.appendChild(body);
  body.appendChild(deedCard(s, i));
  if (!s || !E.isOwnable(i)) return;
  const o = s.own[i];
  const ow = mk('div', 'owner');
  if (o >= 0){ const dot = mk('i'); dot.style.setProperty('--pc', s.players[o].color); ow.append(dot, document.createTextNode(`Owned by ${s.players[o].name}${s.mort[i] ? ' · mortgaged' : ''}${s.bld[i] ? ` · ${s.bld[i] === 5 ? 'hotel' : s.bld[i] + ' house' + (s.bld[i] > 1 ? 's' : '')}` : ''}`)); }
  else ow.textContent = 'Owned by the bank. Land on it to buy it.';
  body.appendChild(ow);
  if (o >= 0 && controls(o) && s.phase !== 'over'){
    const note = mk('p', 'note'); body.appendChild(note);
    const foot = mk('div', 'sh-foot'); box.appendChild(foot);
    const mkb = (label, a, err) => { const b = btn(label, '', () => act(o, {t:a, sp:i}), !!err); if (err) b.title = err; return b; };
    if (sp.k === 'prop'){
      const eb = E.canBuild(s, o, i), es = E.canSell(s, o, i);
      foot.append(mkb(s.bld[i] === 4 ? `Build hotel ${money(GR[sp.g].hc)}` : `Build house ${money(GR[sp.g].hc)}`, 'build', eb), mkb(`Sell ${money(GR[sp.g].hc / 2)}`, 'sell', es));
      if (eb && eb !== 'Already has a hotel') note.textContent = eb === 'You need the full set first' ? 'Own the whole set to build here.' : eb + '.';
    }
    if (s.mort[i]){ const e = E.canUnmortgage(s, o, i); foot.append(mkb(`Unmortgage ${money(E.unmortCost(i))}`, 'unmortgage', e)); }
    else { const e = E.canMortgage(s, o, i); foot.append(mkb(`Mortgage +${money(E.mortVal(i))}`, 'mortgage', e)); if (e && !note.textContent) note.textContent = e + '.'; }
    if (!note.textContent) note.remove();
  }
}
function sheetPlayer(box){
  const s = shown || state, pid = sheet.arg, p = s.players[pid];
  if (!p) return false;
  box.appendChild(head(p.name, p.out ? 'Bankrupt' : kindLabel(pid)));
  const body = mk('div', 'sh-body'); box.appendChild(body);
  const st = mk('div', 'statrow'); const j = mk('div', 'k-jumbo');
  for (const [a, b] of [['Cash', money(p.cash)], ['Net worth', money(E.worth(s, pid))], ['Cards', String(p.cards.length)]]){ const c = mk('div', 'cell'); c.append(mk('small', null, a), mk('b', null, b)); j.appendChild(c); }
  st.appendChild(j); body.appendChild(st);
  const port = mk('div', 'port');
  for (let i = 0; i < S.length; i++) if (s.own[i] === pid){
    const m = mk('button', 'mini' + (s.mort[i] ? ' m' : '')); m.type = 'button'; m.style.setProperty('--gc', gcol(i));
    m.append(mk('i', 'mb'), mk('b', null, S[i].name), mk('small', null, s.mort[i] ? 'Mortgaged' : s.bld[i] === 5 ? 'Hotel' : s.bld[i] ? `${s.bld[i]} house${s.bld[i] > 1 ? 's' : ''}` : `Rent ${money(E.rentFor(s, i, {dice:7}))}${S[i].k === 'util' ? ' at 7' : ''}`));
    m.onclick = () => openSheet('deed', i);
    port.appendChild(m);
  }
  if (!port.children.length) body.appendChild(mk('p', 'note', p.out ? 'Out of the game.' : 'No property yet. BDB can relate.'));
  else body.appendChild(port);
  if (controls(pid) && port.children.length) body.appendChild(mk('p', 'note', 'Tap a property to build, sell or mortgage.'));
  const me = actorPid();
  if (s.phase !== 'over' && me >= 0 && me !== pid && !p.out && s.phase !== 'auction'){
    const foot = mk('div', 'sh-foot'); foot.appendChild(btn(`Trade with ${p.name}`, 'primary', () => openTrade(me, pid))); box.appendChild(foot);
  }
}
/* choose a piece for a seat on the setup screen */
function sheetPick(box){
  const i = sheet.arg, st = setup.seats[i]; if (!st) return false;
  box.appendChild(head('Pick a piece', st.type === 'you' ? myName : (st.name || defaultName(i, st.type))));
  const body = mk('div', 'sh-body'); box.appendChild(body);
  const grid = mk('div', 'tokpick'); grid.style.setProperty('--pc', D.colors[i]);
  D.tokens.forEach((t, k) => {
    const owner = setup.seats.findIndex((s, j) => j !== i && s.type !== 'off' && setup.tok[j] === k);
    const b = mk('button', 'tk'); b.type = 'button'; b.innerHTML = tokIcon(t.id); b.setAttribute('aria-label', t.name); b.setAttribute('aria-pressed', setup.tok[i] === k);
    if (owner >= 0) b.title = 'Seat ' + (owner + 1) + ' has it. Pick it to swap.';
    b.onclick = () => { if (owner >= 0) setup.tok[owner] = setup.tok[i]; setup.tok[i] = k; if (st.type === 'you') BDB.store.set('ty-tok', t.id); saveSetup(); renderSetup(); closeSheet(); };
    const w = mk('span', 'tkw' + (owner >= 0 ? ' used' : '')); w.append(b, mk('small', null, t.name)); grid.appendChild(w);
  });
  body.append(grid, mk('p', 'note', 'A piece another seat has gets swapped over.'));
}
function confirmSheet(title, text, yes, fn){ sheet = {kind:'confirm', arg:{title, text, yes, fn}}; drawSheet(true); $('sheetWrap').hidden = false; }
function sheetConfirm(box){
  const a = sheet.arg;
  box.appendChild(head(a.title));
  const body = mk('div', 'sh-body'); body.appendChild(mk('p', 'note', a.text)); box.appendChild(body);
  const foot = mk('div', 'sh-foot'); foot.append(btn(a.yes, 'primary', () => { closeSheet(); a.fn(); }), btn('Never mind', '', closeSheet)); box.appendChild(foot);
}

/* trade editor */
function openTrade(from, to, pre){
  const s = state; if (!s || s.phase === 'over') return;
  const others = s.players.map((p, i) => i).filter(i => i !== from && !s.players[i].out);
  if (!others.length) return;
  tr = pre || {from, to: to != null ? to : others[0], give:{cash:0, props:new Set(), cards:0}, get:{cash:0, props:new Set(), cards:0}};
  openSheet('trade');
}
const sideOut = x => ({cash: Math.max(0, Math.floor(+x.cash || 0)), props:[...x.props].sort((a, b) => a - b), cards:x.cards});
function sheetTrade(box){
  const s = state, A = s.players[tr.from], B = s.players[tr.to];
  if (!A || !B || A.out) return false;
  const multi = seats.filter((x, i) => controls(i)).length > 1;
  box.appendChild(head(multi ? `${A.name}'s trade` : 'Make a trade', 'Pick what moves each way, then send it.'));
  const body = mk('div', 'sh-body'); box.appendChild(body);
  const who = mk('div', 'who');
  s.players.forEach((p, i) => {
    if (i === tr.from || p.out) return;
    const b = mk('button'); b.type = 'button'; b.setAttribute('aria-pressed', i === tr.to);
    const tk = mk('span', 'ptok'); tk.style.setProperty('--pc', p.color); tk.innerHTML = tokIcon(p.token);
    b.append(tk, document.createTextNode(p.name));
    b.onclick = () => { if (i !== tr.to){ tr.to = i; tr.get = {cash:0, props:new Set(), cards:0}; drawSheet(true); } };
    who.appendChild(b);
  });
  body.appendChild(who);
  const cols = mk('div', 'tcols');
  const col = (title, owner, side) => {
    const c = mk('div', 'tcol'); c.appendChild(mk('h5', null, title));
    const chips = mk('div', 'tchips');
    for (let i = 0; i < S.length; i++) if (s.own[i] === owner){
      const b = mk('button', 'tchip' + (s.mort[i] ? ' m' : ''), S[i].sh); b.type = 'button'; b.style.setProperty('--gc', gcol(i)); b.title = S[i].name;
      const built = S[i].k === 'prop' && E.groupBuilt(s, S[i].g);
      b.disabled = built; if (built) b.title = 'Sell the buildings in this set first';
      b.setAttribute('aria-pressed', side.props.has(i));
      b.onclick = () => { if (side.props.has(i)) side.props.delete(i); else side.props.add(i); b.setAttribute('aria-pressed', side.props.has(i)); validate(); };
      chips.appendChild(b);
    }
    if (!chips.children.length) chips.appendChild(mk('span', 'note', 'No property'));
    c.appendChild(chips);
    const cr = mk('div', 'cashrow');
    const minus = mk('button', null, '−'), plus = mk('button', null, '+'), inp = mk('input');
    minus.type = plus.type = 'button'; inp.inputMode = 'numeric'; inp.value = side.cash ? String(side.cash) : ''; inp.placeholder = '$0'; inp.setAttribute('aria-label', title + ' cash');
    const max = s.players[owner].cash;
    const setC = v => { side.cash = Math.max(0, Math.min(max, Math.round(v) || 0)); inp.value = side.cash ? String(side.cash) : ''; validate(); };
    minus.onclick = () => setC(side.cash - 50); plus.onclick = () => setC(side.cash + 50);
    inp.oninput = () => { side.cash = Math.max(0, Math.min(max, parseInt(inp.value.replace(/\D/g, ''), 10) || 0)); validate(); };
    inp.onchange = () => setC(side.cash);
    cr.append(minus, inp, plus); c.appendChild(cr);
    c.appendChild(mk('span', 'note', `Has ${money(max)}`));
    if (s.players[owner].cards.length){
      const cb = mk('button', 'tchip', `Get-off-the-bench card`); cb.type = 'button'; cb.style.setProperty('--gc', '#f2c14e');
      cb.setAttribute('aria-pressed', side.cards > 0);
      cb.onclick = () => { side.cards = side.cards ? 0 : 1; cb.setAttribute('aria-pressed', side.cards > 0); validate(); };
      c.appendChild(cb);
    }
    return c;
  };
  cols.append(col(multi ? `${A.name} gives` : 'You give', tr.from, tr.give), col(`${B.name} gives`, tr.to, tr.get));
  body.appendChild(cols);
  const note = mk('p', 'note'); body.appendChild(note);
  const foot = mk('div', 'sh-foot');
  const send = btn(tr.re ? 'Send counter' : 'Send offer', 'primary', () => {
    const a = {t:'propose', to:tr.to, give:sideOut(tr.give), get:sideOut(tr.get)};
    if (tr.re) a.re = tr.re;
    act(tr.from, a); closeSheet();
  });
  foot.append(send, btn('Cancel', '', closeSheet)); box.appendChild(foot);
  function validate(){
    const e = state.phase === 'auction' ? 'Wait for the auction to finish' : E.validTrade(state, tr.from, tr.to, E.cleanSide(sideOut(tr.give)), E.cleanSide(sideOut(tr.get)));
    const replaces = !tr.re && state.trades.some(t => t.from === tr.from && t.to === tr.to);
    note.textContent = e ? e + '.' : (isBotSeat(tr.to) ? 'BDB bots answer right away. Make it worth their while.' : `${B.name} gets to accept, counter or decline.`) + (replaces ? ` This replaces your open offer to ${B.name}.` : '');
    note.className = 'note' + (e ? ' bad' : '');
    send.disabled = !!e;
  }
  validate();
}
const tradeLines = (s, side) => {
  const out = side.props.map(i => S[i].name + (s.mort[i] ? ' (mortgaged)' : ''));
  if (side.cash) out.push(money(side.cash));
  if (side.cards) out.push('Get-off-the-bench card');
  return out.length ? out : ['Nothing'];
};
function sheetOffer(box){
  const s = state, t = s && s.trades.find(x => x.id === sheet.arg);
  if (!t || !controls(t.to)) return false;
  const A = s.players[t.from], B = s.players[t.to];
  const multi = seats.filter((x, i) => controls(i)).length > 1;
  box.appendChild(head(`${t.counter ? 'Counter' : 'Offer'} from ${A.name}`, multi ? `For ${B.name}` : null));
  const body = mk('div', 'sh-body'); box.appendChild(body);
  const list = (title, side) => {
    const w = mk('div', 'tcol'); w.appendChild(mk('h5', null, title));
    const ul = mk('ul', 'tlist');
    for (const i of side.props){ const li = mk('li', null, S[i].name + (s.mort[i] ? ' (mortgaged, 10% interest due)' : '')); li.style.setProperty('--gc', gcol(i)); ul.appendChild(li); }
    if (side.cash) ul.appendChild(mk('li', null, money(side.cash)));
    if (side.cards) ul.appendChild(mk('li', null, 'Get-off-the-bench card'));
    if (!ul.children.length) ul.appendChild(mk('li', null, 'Nothing'));
    w.appendChild(ul); return w;
  };
  const cols = mk('div', 'tcols'); cols.append(list(multi ? `${B.name} gets` : 'You get', t.give), list(multi ? `${B.name} gives` : 'You give', t.get)); body.appendChild(cols);
  const e = E.validTrade(s, t.from, t.to, t.give, t.get);
  if (e) body.appendChild(mk('p', 'note bad', e + '.'));
  const others = s.trades.filter(x => x !== t && controls(x.to)).length;
  if (others) body.appendChild(mk('p', 'note', `${others} more ${others === 1 ? 'offer is' : 'offers are'} waiting. They stay open while you decide on this one.`));
  const foot = mk('div', 'sh-foot');
  foot.append(btn('Accept', 'primary', () => { act(t.to, {t:'accept', id:t.id}); nextOffer(t.id); }, !!e),
    btn('Counter', '', () => { openTrade(t.to, t.from, {from:t.to, to:t.from, re:t.id, give:{cash:t.get.cash, props:new Set(t.get.props), cards:t.get.cards}, get:{cash:t.give.cash, props:new Set(t.give.props), cards:t.give.cards}}); }),
    btn('Decline', '', () => { act(t.to, {t:'reject', id:t.id}); nextOffer(t.id); }));
  box.appendChild(foot);
}
// after answering one offer, show the next one waiting (if any)
function nextOffer(done){
  const n = state && state.trades.find(x => x.id !== done && controls(x.to));
  if (n) openSheet('offer', n.id); else closeSheet();
}
function sheetOffers(box){
  const s = state; if (!s) return false;
  const inc = s.trades.filter(t => controls(t.to)), out = s.trades.filter(t => controls(t.from));
  if (!inc.length && !out.length) return false;
  box.appendChild(head('Offers', 'Every open deal on this device'));
  const body = mk('div', 'sh-body'); box.appendChild(body);
  const card = (t, mine) => {
    const c = mk('div', 'ocard'), A = s.players[t.from], B = s.players[t.to];
    const h = mk('div', 'oh'); const dot = mk('i'); dot.style.setProperty('--pc', (mine ? B : A).color);
    h.append(dot, mk('b', null, mine ? `To ${B.name}` : `From ${A.name}${t.counter ? ' (counter)' : ''}`));
    c.appendChild(h);
    const g = mk('div', 'og');
    g.append(mk('small', null, mine ? 'You give' : 'You get'), mk('span', null, tradeLines(s, t.give).join(', ')),
      mk('small', null, mine ? 'You get' : 'You give'), mk('span', null, tradeLines(s, t.get).join(', ')));
    c.appendChild(g);
    const r = mk('div', 'orow');
    if (mine) r.append(btn('Cancel offer', 'sm', () => act(t.from, {t:'cancel', id:t.id})));
    else r.append(btn('Look at it', 'sm primary', () => openSheet('offer', t.id)), btn('Decline', 'sm', () => act(t.to, {t:'reject', id:t.id})));
    c.appendChild(r);
    return c;
  };
  if (inc.length){ body.appendChild(mk('div', 'k-label', 'Waiting on you')); inc.forEach(t => body.appendChild(card(t, false))); }
  if (out.length){ body.appendChild(mk('div', 'k-label', 'You sent')); out.forEach(t => body.appendChild(card(t, true))); }
}

/* ---------- custom board: rename streets, set prices, pick the size ---------- */
let edit = null;
function sheetBoard(box){
  const n = +setup.board, def = D.makeBoard(n), cu = custom[n] || (custom[n] = {names:{}, prices:{}, groups:{}});
  for (const k of ['names', 'prices', 'groups']) cu[k] = cu[k] || {};
  box.appendChild(head('Board', 'Pick a size, rename anything, set street prices'));
  const body = mk('div', 'sh-body'); box.appendChild(body);
  const seg = mk('div', 'k-seg');
  D.BOARDS.forEach(b => { const x = mk('button', null, b.name); x.type = 'button'; x.setAttribute('aria-pressed', b.n === n); x.onclick = () => { setup.board = String(b.n); saveSetup(); renderSetup(); drawSheet(true); }; seg.appendChild(x); });
  body.append(seg, mk('p', 'note', D.BOARDS.find(b => b.n === n).blurb + ' Rent follows the price you set, the same way it does on the classic board.'));
  const commit = () => { const keep = {}; for (const k of ['names', 'prices', 'groups']) if (Object.keys(cu[k]).length) keep[k] = cu[k]; for (const k of ['go', 'goExact']) if (cu[k] != null) keep[k] = cu[k]; if (Object.keys(keep).length) custom[n] = keep; else delete custom[n]; saveCustom(); renderSetup(); };
  const nameIn = (val, max, label, onset) => { const i = mk('input', 'inp'); i.value = val; i.maxLength = max; i.setAttribute('aria-label', label); i.onchange = () => { onset(D.cleanName(i.value, max)); commit(); }; return i; };
  def.groups.forEach((g, gi) => {
    const sec = mk('div', 'bgrp'); sec.style.setProperty('--gc', g.color);
    const gh = mk('div', 'bgh'); gh.append(mk('i', 'bsw'), nameIn(cu.groups[gi] || g.name, 18, `Set ${gi + 1} name`, v => { if (v && v !== g.name) cu.groups[gi] = v; else delete cu.groups[gi]; }), mk('small', null, `Houses ${money(g.hc)}`));
    sec.appendChild(gh);
    def.spaces.forEach((sp, i) => {
      if (sp.k !== 'prop' || sp.g !== gi) return;
      const r = mk('div', 'brow');
      const pr = mk('input', 'inp pr'); pr.inputMode = 'numeric'; pr.value = String(cu.prices[i] || sp.price); pr.setAttribute('aria-label', `${sp.name} price`);
      const rent = mk('small', 'brent');
      const showRent = () => { const p = +pr.value; const rr = D.rentsFor(p >= 20 && p <= 1000 ? p : sp.price); rent.textContent = `Rent ${money(rr[0])} · hotel ${money(rr[5])}`; };
      pr.onchange = () => { let p = Math.round((parseInt(pr.value.replace(/\D/g, ''), 10) || sp.price) / 10) * 10; p = Math.max(20, Math.min(1000, p)); pr.value = String(p); if (p !== sp.price) cu.prices[i] = p; else delete cu.prices[i]; showRent(); commit(); };
      showRent();
      r.append(nameIn(cu.names[i] || sp.name, 30, `Street ${i} name`, v => { if (v && v !== sp.name) cu.names[i] = v; else delete cu.names[i]; }), mk('span', 'bdol', '$'), pr, rent);
      sec.appendChild(r);
    });
    body.appendChild(sec);
  });
  const gob = mk('div', 'bgrp'); gob.style.setProperty('--gc', '#ff8a2b');
  gob.appendChild(mk('div', 'k-label', 'Clock In pay'));
  for (const [key, label, def0] of [['go', 'Passing it', def.go], ['goExact', 'Landing right on it', def.goExact]]){
    const r = mk('div', 'brow one'), inp = mk('input', 'inp pr'); inp.inputMode = 'numeric'; inp.value = String(cu[key] != null ? cu[key] : def0); inp.setAttribute('aria-label', label);
    inp.onchange = () => { let v = parseInt(inp.value.replace(/\D/g, ''), 10); if (!Number.isInteger(v)) v = def0; v = Math.max(0, Math.min(key === 'go' ? 5000 : 10000, Math.round(v / 10) * 10)); inp.value = String(v); if (v !== def0) cu[key] = v; else delete cu[key]; commit(); };
    r.append(mk('span', 'brent', label), inp); gob.appendChild(r);
  }
  body.appendChild(gob);
  const other = mk('div', 'bgrp'); other.style.setProperty('--gc', '#cfd6e6');
  other.appendChild(mk('div', 'k-label', 'Transit and machines'));
  def.spaces.forEach((sp, i) => {
    if (sp.k !== 'transit' && sp.k !== 'util') return;
    const r = mk('div', 'brow one'); r.append(nameIn(cu.names[i] || sp.name, 30, `${sp.name} name`, v => { if (v && v !== sp.name) cu.names[i] = v; else delete cu.names[i]; }), mk('small', 'brent', sp.k === 'transit' ? 'Transit · $200' : 'Machine · $150'));
    other.appendChild(r);
  });
  body.appendChild(other);
  const foot = mk('div', 'sh-foot');
  foot.append(btn('Done', 'primary', closeSheet), btn('Reset this board', '', () => { delete custom[n]; saveCustom(); renderSetup(); drawSheet(true); }));
  box.appendChild(foot);
}
function sheetMenu(box){
  box.appendChild(head('Menu'));
  const body = mk('div', 'sh-body'); box.appendChild(body);
  const sp = mk('div', 'k-seg');
  SPEEDS.forEach((x, i) => { const b = mk('button', null, x.n); b.type = 'button'; b.setAttribute('aria-pressed', i === speed); b.onclick = () => { setSpeed(i); drawSheet(true); }; sp.appendChild(b); });
  const l1 = mk('div', 'k-label', 'Bot and animation speed'); body.append(l1, sp);
  const bd = mk('div', 'k-seg');
  for (const [v, label] of [['3d', '3D table'], ['flat', 'Flat board']]){
    const b = mk('button', null, label); b.type = 'button'; b.setAttribute('aria-pressed', (v === '3d') === want3D());
    if (v === '3d' && !can3D()) b.disabled = true;
    b.onclick = () => { setBoardPref(v); drawSheet(true); };
    bd.appendChild(b);
  }
  const cs = mk('div', 'k-seg');
  for (const [v, label] of [[true, 'Follow the action'], [false, 'Stay where I put it']]){
    const b = mk('button', null, label); b.type = 'button'; b.setAttribute('aria-pressed', camFollow === v);
    b.onclick = () => { camFollow = v; BDB.store.set('ty-cam', v ? 'follow' : 'stay'); if (B3) B3.setFollow(v); drawSheet(true); };
    cs.appendChild(b);
  }
  const ts = mk('div', 'k-seg');
  for (const [v, label] of [[false, 'Off'], [true, 'On']]){
    const b = mk('button', null, label); b.type = 'button'; b.setAttribute('aria-pressed', talk === v);
    b.onclick = () => { talk = v; BDB.store.set('ty-talk', v ? 'on' : 'off'); document.body.classList.toggle('nosay', !v); drawSheet(true); };
    ts.appendChild(b);
  }
  body.append(mk('div', 'k-label', 'BDB commentary'), ts);
  body.append(mk('div', 'k-label', 'Camera'), cs, mk('p', 'note', 'Turn or zoom the table yourself and it stays there either way. The reset button puts it back.'));
  body.append(mk('div', 'k-label', 'Board'), bd, mk('p', 'note', FORCE_FLAT ? 'This link forces the flat board.' : !can3D() ? "The 3D table needs WebGL, which this browser isn't offering. You get the flat board." :
    'Drag the table to turn it, pinch or scroll to zoom. Flat is easier on older phones. Remembered on this device.'));
  const rules = mk('ul', 'k-how');
  const o = state ? state.opts : optsFromSetup();
  for (const t of [`${state ? D.boardName : D.BOARDS.find(b => b.n === +setup.board).name} board. Start with ${money(o.cash)}. Pass Clock In for ${money(state ? D.GO : boardFromSetup().go)}, land right on it for ${money(state ? D.GO2 : boardFromSetup().goExact)}.`,
    `Auctions ${o.auctions ? 'on' : 'off'}. Break Room jackpot ${o.jackpot ? 'on: taxes, fines and fees pile up there for whoever lands on it' : 'off'}.`,
    o.limitMin ? `${o.limitMin} minute game, highest net worth wins.` : o.limitRounds ? `${o.limitRounds} rounds, highest net worth wins.` : 'No time limit: last one solvent wins.',
    'Full set doubles rent on empty streets. Build evenly. 32 houses, 12 hotels.', 'Mortgage for half the price, unmortgage for that plus 10%.', 'Benched: doubles, $50 or a card. Three doubles in a row gets you Benched.',
    'Hold the roll button (or R) for a harder throw. Let go to roll.'])
    rules.appendChild(mk('li', null, t));
  body.append(mk('div', 'k-label', 'Rules'), rules);
  const foot = mk('div', 'sh-foot');
  if (role !== 'guest' && mode === 'play' && state && state.phase !== 'over') foot.appendChild(btn(paused ? 'Resume bots' : 'Pause bots', '', () => { togglePause(); drawSheet(true); }));
  foot.appendChild(btn(role === 'host' ? 'Close the table' : role === 'guest' ? 'Leave the table' : 'Save and quit', '', () => {
    closeSheet();
    if (role === 'local') backToSetup();
    else confirmSheet(role === 'host' ? 'Close the table?' : 'Leave the table?', role === 'host' ? 'Everyone at the table gets sent home. The game ends.' : 'A BDB bot takes your seat. Rejoin from this browser to take it back.', role === 'host' ? 'Close it' : 'Leave', () => { leaveTable(); });
  }));
  foot.appendChild(btn('Close', 'primary', closeSheet));
  box.appendChild(foot);
}

/* ---------- auction sheet ---------- */
let aucHidden = false, aucSp = -1;
const auc = {key:'', deadline:0, botAt:{}, total:1};
const AUC_MS = 60000;              // auction clock when a person is bidding
let aucTimerEl = null;
let aucDom = null;               // built once per auction, then updated in place so buttons never vanish under a finger
function drawAuction(){
  const s = shown, w = $('aucWrap'), box = $('auc');
  if (!s || s.phase !== 'auction' || !s.auction || mode !== 'play'){ w.hidden = true; aucSp = -1; aucDom = null; return; }
  const a = s.auction;
  if (a.sp !== aucSp){ aucSp = a.sp; aucHidden = false; aucDom = null; }
  if (aucHidden){ w.hidden = true; return; }
  w.hidden = false;
  const mine = s.players.map((p, i) => i).filter(i => !s.players[i].out && controls(i) && (a.active.includes(i) || a.by === i));
  const key = a.sp + '|' + mine.join(',') + '|' + s.players.map(p => p.out ? 1 : 0).join('');
  if (!aucDom || aucDom.key !== key){
    box.innerHTML = '';
    const d = aucDom = {key, rows:[]};
    const hd = head('Auction', S[a.sp].name); hd.querySelector('.x').onclick = () => { aucHidden = true; drawAuction(); }; box.appendChild(hd);
    const body = mk('div', 'sh-body'); box.appendChild(body);
    const top = mk('div', 'au-top');
    const mini = mk('button', 'mini'); mini.type = 'button'; mini.style.width = '130px'; mini.style.flex = 'none'; mini.style.setProperty('--gc', gcol(a.sp));
    mini.append(mk('i', 'mb'), mk('b', null, S[a.sp].name), mk('small', null, `List ${money(S[a.sp].price)}`)); mini.onclick = () => openSheet('deed', a.sp);
    const hi = mk('div', 'au-high'); d.high = mk('b'); d.by = mk('span'); hi.append(mk('small', null, 'High bid'), d.high, d.by);
    top.append(mini, hi); body.appendChild(top);
    const bar = mk('div', 'au-bar'); aucTimerEl = mk('i'); bar.appendChild(aucTimerEl); body.appendChild(bar);
    d.ppl = mk('div', 'au-ppl'); body.appendChild(d.ppl);
    d.pp = [];
    s.players.forEach((p, i) => { if (p.out) return; const sp = mk('span'); const dot = mk('i'); dot.style.setProperty('--pc', p.color); sp.append(dot, document.createTextNode(p.name)); d.ppl.appendChild(sp); d.pp[i] = sp; });
    const meBox = mk('div', 'au-me');
    const named = mine.length > 1 || seats.filter((x, i) => controls(i)).length > 1;
    for (const pid of mine){
      const row = mk('div', 'au-row'), r = {pid, bids:[]};
      if (named){ r.nm = mk('div', 'nmx'); row.appendChild(r.nm); }
      for (const inc of [10, 50, 100]){
        const b = btn('', inc === 10 ? 'primary' : '', () => {
          const au = state && state.auction; if (!au) return;
          const want = +b.dataset.amt;
          act(pid, {t:'bid', amt: want > au.high ? want : au.high + inc});
        });
        b.dataset.inc = inc; row.appendChild(b); r.bids.push(b);
      }
      r.pass = btn('Pass', '', () => act(pid, {t:'pass'})); row.appendChild(r.pass);
      // or type your own number
      const own = mk('form', 'au-own'); own.onsubmit = e => { e.preventDefault(); const au = state && state.auction; const v = Math.floor(+String(r.inp.value).replace(/[^0-9]/g, ''));
        if (!au || !v) return; if (v <= au.high){ toast(`Bid more than ${money(au.high)}`, true); return; } act(pid, {t:'bid', amt:v}); r.inp.value = ''; r.inp.blur(); };
      r.inp = mk('input', 'inp'); r.inp.type = 'text'; r.inp.inputMode = 'numeric'; r.inp.autocomplete = 'off'; r.inp.setAttribute('aria-label', 'Your bid in dollars');
      r.own = btn('Bid', 'primary'); r.own.type = 'submit';
      own.append(mk('span', 'cur', '$'), r.inp, r.own); row.appendChild(own);
      if (s.own.some(o => o === pid)){ r.cash = btn('Raise cash', 'cashb', () => openSheet('player', pid)); r.cash.title = 'Mortgage or sell buildings without leaving the auction'; row.appendChild(r.cash); }
      meBox.appendChild(row); d.rows.push(r);
    }
    if (mine.length) body.appendChild(meBox);
    else body.appendChild(mk('p', 'note', controls(s.cur) || role === 'guest' ? "You're out of this one. Watch the bidding." : 'Bidding in progress.'));
  }
  const d = aucDom;
  d.high.textContent = money(a.high);
  d.by.textContent = a.by >= 0 ? s.players[a.by].name : 'No bids yet';
  d.pp.forEach((sp, i) => { if (sp) sp.className = a.by === i ? 'hi' : a.active.includes(i) ? '' : 'outp'; });
  for (const r of d.rows){
    const p = s.players[r.pid], inIt = a.active.includes(r.pid);
    if (r.nm) r.nm.textContent = p.name + (a.by === r.pid ? ' · high bid' : !inIt ? ' · passed' : '');
    if (r.cash){ r.cash.textContent = `Raise cash · ${money(p.cash)} on hand`; r.cash.disabled = !inIt && a.by !== r.pid; }
    for (const b of r.bids){ const amt = a.high + +b.dataset.inc; b.dataset.amt = amt; b.textContent = money(amt); b.disabled = !inIt || a.by === r.pid || amt > p.cash; }
    r.pass.disabled = !inIt || a.by === r.pid;
    if (r.inp){ const off = !inIt || a.by === r.pid; r.inp.disabled = off; r.own.disabled = off; r.inp.placeholder = `${a.high + 1} or more`; r.inp.max = p.cash; }
  }
  updateAucBar();
}
function updateAucBar(){
  if (!aucTimerEl || $('aucWrap').hidden) return;
  const left = Math.max(0, auc.deadline - performance.now());
  aucTimerEl.style.transform = `scaleX(${Math.min(1, left / (auc.total || 1)).toFixed(3)})`;
}

/* ---------- bots + timers ---------- */
const botShared = {};               // what every bot on this device has learned about offers (who said no to what)
function mem(pid){
  const m = botMem[pid] || (botMem[pid] = {shared:botShared});
  m.humans = seats.map((x, i) => i).filter(i => !isBotSeat(i));
  m.offerRate = state && state.opts.offers != null ? state.opts.offers : 1;
  return m;
}
function botDelay(a){
  const b = SPEEDS[speed].bot;
  return ['build', 'sell', 'mortgage', 'unmortgage'].includes(a.t) ? b * .45 : a.t === 'end' ? b * .55 : a.t === 'accept' || a.t === 'reject' ? b * .8 : b;
}
const FALLBACK = {roll:{t:'roll'}, end:{t:'end'}, buy:{t:'decline'}, debt:{t:'bankrupt'}};
function elapsed(){ return clock.acc + (clock.since != null ? Date.now() - clock.since : 0); }
function clockRun(on){ if (on && clock.since == null) clock.since = Date.now(); if (!on && clock.since != null){ clock.acc += Date.now() - clock.since; clock.since = null; } }
function loop(){
  if (mode !== 'play' || !state) return;
  updateAucBar();
  const tl = $('tleft'); if (tl && state.opts.limitMin && shown) tl.firstChild.textContent = BDB.fmtTime(Math.max(0, state.opts.limitMin * 60000 - elapsed()));
  if (role === 'guest' || state.phase === 'over') return;
  const hidden = document.hidden && role === 'local';
  clockRun(!paused && !hidden);
  if (paused || hidden || busy || Q.length) return;
  const now = performance.now();
  if (state.opts.limitMin && !state.timeUp && elapsed() >= state.opts.limitMin * 60000){ commit(-1, {t:'timeUp'}); return; }
  if (state.phase === 'auction') return auctionLoop(now);
  auc.key = '';
  if (now < nextBotAt) return;
  const order = [];
  for (const t of state.trades) if (isBot(t.to) && !order.includes(t.to)) order.push(t.to);    // bots answer offers first
  if (state.phase === 'debt') order.push(state.debts[0].pid); else order.push(state.cur);
  for (const pid of order){
    if (!isBot(pid)) continue;
    if (seats[pid].kind === 'remote' && now < awayHold) continue;
    const lv = seats[pid].level || 2;
    let a = null;
    try { a = BOT.decide(state, pid, lv, mem(pid)); } catch(e){ console.warn('bot', e); }
    if (!a) continue;
    nextBotAt = now + botDelay(a);
    if (!commit(pid, a)){
      const m = mem(pid); m.fails = (m.fails || 0) + 1;
      if (m.fails > 2 && pid === state.cur && FALLBACK[state.phase]){ m.fails = 0; commit(pid, FALLBACK[state.phase]); }
      const inc = E.offersTo(state, pid)[0]; if (inc) commit(pid, {t:'reject', id:inc.id});
    } else mem(pid).fails = 0;
    return;
  }
}
function auctionLoop(now){
  const a = state.auction;
  // one key per bid or pass (not per move: mortgaging to raise cash mid auction must not reset the clock)
  const key = a.sp + ':' + a.n;
  if (key !== auc.key){
    const fresh = !auc.key || a.n === 0;
    auc.key = key;
    const humans = a.active.filter(p => !isBot(p) && p !== a.by);
    // people get a full minute (time to mortgage or sell for cash); a late bid leaves at least 15 seconds to answer it
    if (!humans.length){ auc.total = 2500; auc.deadline = now + 2500; }
    else if (fresh || auc.total !== AUC_MS){ auc.total = AUC_MS; auc.deadline = now + AUC_MS; }
    else auc.deadline = Math.max(auc.deadline, now + 15000);
    auc.botAt = {};
    for (const p of a.active) auc.botAt[p] = now + SPEEDS[speed].bot * (.5 + Math.random() * .9) * (humans.length ? 1 : .6);
    if (role === 'host') broadcastAuction();
  }
  for (const pid of a.active){
    if (!isBot(pid) || pid === a.by || now < auc.botAt[pid]) continue;
    let d = null;
    try { d = BOT.decide(state, pid, seats[pid].level || 2, mem(pid)); } catch(e){}
    auc.botAt[pid] = Infinity;
    if (d && commit(pid, d)) return;
    if (!d || d.t !== 'pass'){ if (commit(pid, {t:'pass'})) return; }
  }
  if (now >= auc.deadline) commit(-1, {t:'auctionEnd'});
}
setInterval(loop, 60);
function togglePause(){
  if (mode !== 'play' || role === 'guest' || !state || state.phase === 'over') return;
  paused = !paused;
  auc.key = '';
  let tag = document.querySelector('.paused-tag');
  if (paused && !tag){ tag = mk('div', 'paused-tag', 'Bots paused · P to resume'); (B3 ? $('view3d') : $('stage')).appendChild(tag); }
  if (!paused && tag) tag.remove();
  render();
}
function setSpeed(i){ speed = SPEEDS[i] ? i : 1; BDB.store.set('ty-speed', String(speed)); $('optSpeed').value = String(speed); }

/* ---------- local save ---------- */
function saveGame(){
  if (role !== 'local' || !state) return;
  if (state.phase === 'over'){ BDB.store.set('ty-save', ''); return; }
  BDB.store.set('ty-save', JSON.stringify({v:2, state, seats: seats.map(x => ({kind:x.kind, level:x.level, name:x.name})), elapsed: elapsed()}));
}
function loadSave(){
  try {
    const sv = JSON.parse(BDB.store.get('ty-save'));
    if (!sv || (sv.v !== 1 && sv.v !== 2) || !sv.state) return null;
    sv.state = E.migrate(sv.state);
    if (!validState(sv.state) || sv.state.phase === 'over' || !Array.isArray(sv.seats) || sv.seats.length !== sv.state.players.length) return null;
    return sv;
  } catch(e){ return null; }
}
/* ---------- online save: the host's page keeps the room so a refresh picks the game back up ---------- */
function saveRoom(){
  if (role !== 'host' || !started || !state) return;
  if (state.phase === 'over'){ BDB.store.set('ty-online', ''); return; }
  hostTab(tableCode);
  BDB.store.set('ty-online', JSON.stringify({v:1, code:tableCode, at:Date.now(), state, elapsed:elapsed(),
    seats: seats.map(x => ({kind:x.kind, level:x.level || 0, name:x.name, token:x.token, color:x.color, tok:x.tok || null}))}));
}
function hostTab(code){
  try { if (code !== undefined){ if (code) sessionStorage.setItem('ty-host', code); else sessionStorage.removeItem('ty-host'); } return sessionStorage.getItem('ty-host'); } catch(e){ return null; }
}
function loadRoom(){
  try {
    const sv = JSON.parse(BDB.store.get('ty-online'));
    if (!sv || sv.v !== 1 || !okCode(sv.code) || !sv.state || !(Date.now() - sv.at < 3 * 3600e3)) return null;
    sv.state = E.migrate(sv.state);
    if (!validState(sv.state) || sv.state.phase === 'over' || !Array.isArray(sv.seats) || sv.seats.length !== sv.state.players.length) return null;
    return sv;
  } catch(e){ return null; }
}
async function resumeRoom(sv){
  sv = sv || loadRoom(); if (!sv) return;
  const ok = await NET.ready;
  if (!ok){ toast("Online play couldn't start in this browser.", true); return; }
  if (role !== 'local' || mode === 'play') return;
  role = 'host'; tableCode = sv.code; started = true;
  state = sv.state; roomOpts = state.opts; roomBoard = state.board;
  seats = sv.seats.map((x, i) => {
    const p = state.players[i];
    const base = {level: [1, 2, 3].includes(x.level) ? x.level : 2, name:p.name, token:p.token, color:p.color};
    if (x.kind === 'remote' && typeof x.tok === 'string' && /^[a-z0-9]{8,24}$/.test(x.tok)) return {...base, kind:'remote', tok:x.tok, peer:null, away:true};
    if (x.kind === 'you' || x.kind === 'human') return {...base, kind:x.kind, level:0};
    return {...base, kind:'bot'};
  });
  mySeat = seats.findIndex(x => x.kind === 'you');
  if (state.phase === 'auction') auc.key = '';
  clock.acc = +sv.elapsed || 0; clock.since = null;
  wireHostRoom();
  announce();
  beginPlay(true);
  awayHold = performance.now() + 20000;
  broadcastState([]);
  saveRoom();
  toast(`Room ${tableCode.toUpperCase()} is back. Phones reconnect on their own.`);
}
function resumeGame(){
  const sv = loadSave(); if (!sv) return;
  role = 'local';
  seats = sv.seats.map((x, i) => ({kind: ['you', 'human', 'bot'].includes(x.kind) ? x.kind : 'bot', level: [1, 2, 3].includes(x.level) ? x.level : 2, name: sv.state.players[i].name}));
  state = sv.state;
  if (state.phase === 'auction') auc.key = '';
  clock.acc = +sv.elapsed || 0; clock.since = null;
  beginPlay(true);
}

/* ---------- start / end ---------- */
function newSeed(){ return crypto.getRandomValues(new Uint32Array(1))[0] || 1; }
function beginPlay(resumed){
  mode = 'play'; overShown = false; paused = false; Q.length = 0; busy = false; playGen++;
  E.bind(state); buildBoard(); releaseCharge(true); marketKey = '';
  for (const k of Object.keys(botShared)) delete botShared[k];
  document.querySelector('.paused-tag')?.remove();
  BDB.hideSplash(); BDB.hideEnd(); closeSheet();
  shown = state; vpos = state.players.map(p => p.pos); vjail = state.players.map(p => !!p.jail);
  slot = null; lastLogN = 0; $('log').innerHTML = ''; plEls.length = 0; prevCash.length = 0; botMem.length = 0;
  lastTradeSeen = state.trades.reduce((m, t) => Math.max(m, t.id), 0);
  if (!resumed && role !== 'guest'){ clock.acc = 0; clock.since = null; }
  nextBotAt = performance.now() + 900;
  spEls.forEach(e => e.key = '');
  $('cardslot').dataset.key = '';
  buildTokens(state);
  $('chatForm').hidden = role === 'local';
  applyBoard();
  if (want3D() && !B3mod) loadB3().then(() => { if (mode !== 'menu' && !B3) applyBoard(); });
  say('start', {});
  BDB.sfx.big();
  checkPrompts();
}
function startFromSetup(){
  const cfg = seatsFromSetup();
  if (cfg.length < 2) return;
  if (cfg.some(x => x.kind === 'open')){ hostTable(cfg); return; }
  role = 'local'; seats = cfg; mySeat = seats.findIndex(x => x.kind === 'you');
  state = E.newGame({players: seats.map(x => ({name:x.name, token:x.token, color:x.color})), opts: optsFromSetup(), seed: newSeed(), board: boardFromSetup()});
  beginPlay();
}
/* Run it back: same seats, same rules, same board, new dice. Online, the table stays open and everyone stays seated. */
function rematch(){
  BDB.hideEnd();
  if (!state){ backToSetup(); return; }
  if (role === 'guest'){
    if (room && hostPeer){ room.send('again', {}, hostPeer); toast('Asked the host to run it back.'); }
    else backToSetup();
    return;
  }
  if (role === 'host' && (!room || !started)){ backToSetup(); return; }
  const players = state.players.map(p => ({name:p.name, token:p.token, color:p.color}));
  state = E.newGame({players, opts: state.opts, seed: newSeed(), board: state.board});
  beginPlay();
  if (role === 'host'){ broadcastState([]); saveRoom(); hostSys('Run it back! Same table, new game.'); }
}
function backToSetup(){
  if (role === 'host' || role === 'guest') leaveTable(true);
  saveGame();
  mode = 'menu'; role = 'local'; state = null; shown = null; Q.length = 0; busy = false; playGen++;
  applyBoard();                 // drops the 3D table and its GPU memory; the flat board sits behind the setup screen
  closeSheet(); $('aucWrap').hidden = true; BDB.hideEnd();
  document.querySelector('.paused-tag')?.remove();
  renderSetup(); renderTables(); BDB.showSplash();
}
function myPid(){ return role === 'guest' ? mySeat : seats.findIndex(x => x.kind === 'you'); }
function showOver(){
  const s = shown; if (!s || s.phase !== 'over') return;
  const first = !overShown; overShown = true; mode = 'play';
  const w = s.over.winner, me = myPid();
  const myW = me >= 0 ? s.over.worth[me] : null;
  let res = null;
  if (first && me >= 0){ res = BDB.addScore(myW); $('best').textContent = BDB.fmt(res.list[0].s); }
  else if (me >= 0) res = {rank:-1, isBest:false, list:BDB.scores()};
  if (first){ if (me === w) BDB.sfx.big(); else BDB.sfx.bad(); }
  const youWon = me >= 0 && me === w;
  BDB.showEnd({
    eyebrow: s.over.why === 'last' ? 'Last one standing' : s.over.why === 'time' ? 'Time is up' : 'Final round',
    title: youWon ? 'You win BDB Tycoon' : `${s.players[w].name} wins`,
    line: youWon ? BDB.pick(["BDB is already asking you for a loan.", "Real estate mogul. BDB still rents a locker.", "You own the board. BDB owns a lanyard."]) : me >= 0 ? BDB.pick(D.lines.youLose) : BDB.pick(D.lines.win).replace('{p}', s.players[w].name),
    stats: [['Winner', money(s.over.worth[w])]].concat(me >= 0 && me !== w ? [['You', money(myW)]] : []).concat([['Rounds', String(s.round)]]),
    scores: res, format: v => money(v)
  });
  $('again').textContent = role === 'guest' ? 'Ask for a rematch' : 'Run it back';
  if (first) say('win', {p:s.players[w].name});
  BDB.store.set('ty-save', '');
  if (role === 'host') BDB.store.set('ty-online', '');
}
$('again').onclick = rematch;
$('endBoard').onclick = () => { BDB.hideEnd(); if (B3) B3.orbit(12000); };
$('play').onclick = startFromSetup;
$('hostRoom').onclick = hostRoom;
function joinByCode(v){
  const code = String(v || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!okCode(code)){ toast('Room codes are 4 letters or numbers.', true); return; }
  joinTable(code, null);
}
for (const [inp, b] of [['joinCode', 'joinBtn'], ['joinCode2', 'joinBtn2']]){
  $(b).onclick = () => joinByCode($(inp).value);
  $(inp).addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); joinByCode($(inp).value); } });
}
$('resume').onclick = resumeGame;
$('resumeRoom').onclick = () => resumeRoom();
$('menuBtn').onclick = () => { if (mode === 'menu') return; openSheet('menu'); };
$('mute').onclick = () => { $('mute').textContent = BDB.sfx.toggle() ? 'Sound off' : 'Sound on'; };
$('mute').textContent = BDB.sfx.muted ? 'Sound off' : 'Sound on';
$('best').textContent = BDB.fmt((BDB.scores()[0] || {s:0}).s);

/* ---------- keyboard ---------- */
addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
  const k = e.key.toLowerCase();
  if (k === 'escape'){ if (sheet && sheet.kind !== 'room') closeSheet(); else if (!$('aucWrap').hidden){ aucHidden = true; drawAuction(); } return; }
  if (mode === 'menu'){ if (k === 'enter' && document.activeElement === document.body){ e.preventDefault(); startFromSetup(); } return; }
  if (!$('end').hidden){ if (k === 'enter'){ e.preventDefault(); $('again').click(); } return; }
  const s = state; if (!s) return;
  if (k === ' ' || k === 'p'){ e.preventDefault(); togglePause(); return; }
  if (sheet) return;
  if ((k === 'enter' || k === 'r') && controls(s.cur)){ if (s.phase === 'roll'){ e.preventDefault(); if (!e.repeat) startCharge(s.cur); } else if (s.phase === 'end' && !e.repeat){ e.preventDefault(); act(s.cur, {t:'end'}); } }
  else if (k === 'e' && s.phase === 'end') act(s.cur, {t:'end'});
  else if (k === 'b' && s.phase === 'buy') act(s.cur, {t:'buy'});
  else if (k === 'a' && s.phase === 'buy') act(s.cur, {t:'decline'});
  else if (k === 't'){ const me = actorPid(); if (me >= 0 && s.phase !== 'auction') openTrade(me); }
  else if (k === 'o'){ if (s.trades.some(t => controls(t.to) || controls(t.from))) openSheet('offers'); }
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); if ((k === 'enter' || k === 'r') && charge) releaseCharge(false); });
document.addEventListener('visibilitychange', () => { if (document.hidden && role === 'local' && mode === 'play') saveGame(); });

/* ---------- toasts ---------- */
function toast(text, bad, action){
  const t = mk('div', 'toast' + (bad ? ' bad' : ''), text);
  if (action){ const b = btn(action.label, 'sm primary', () => { t.remove(); action.fn(); }); t.classList.add('act'); t.appendChild(b); }
  $('toasts').appendChild(t);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, action ? 7000 : 3200);
}

/* =========================================================
   Online tables
   Host: authoritative. Guests send intents ('act'), host runs E.step and broadcasts the full state ('st').
   ========================================================= */
let NET = null, room = null, tableCode = null, hostPeer = null, expectHost = null, started = false, joinTimer = null, roomOpts = null, roomBoard = null;
let guestSeats = [];
const chatRate = new Map(), actRate = new Map();
function renderTables(list){
  list = list || (NET ? NET.list() : []);
  const box = $('tables'); box.innerHTML = '';
  const st = $('netStatus');
  st.textContent = !NET ? 'Off' : NET.failed ? 'Unavailable in this browser' : NET.selfId ? `${list.length} open` : 'Connecting…';
  const open = list.filter(t => !t.started && t.code !== tableCode);
  if (!open.length){ box.appendChild(mk('div', 'tempty', NET && NET.failed ? "Online play couldn't start here." : 'No open rooms right now. Hit Host a room, or type a code above.')); return; }
  for (const t of open){
    const r = mk('div', 'trow'), m = mk('div', 'tm');
    m.append(mk('b', null, `${t.name}'s room`), mk('small', null, `Code ${t.code.toUpperCase()} · ${t.n} of ${t.max} seats taken`));
    r.append(m, btn('Join', 'primary', () => joinTable(t.code, t.peer), t.n >= t.max));
    box.appendChild(r);
  }
}
NET = initNet({local:LOCAL_NET, onTables:renderTables, onStatus:() => { renderTables(); renderSetup(); }});

function seatInfo(){
  return seats.map(x => ({name:x.name, color:x.color, token:x.token, level:x.level || 0,
    kind: x.kind === 'remote' ? (x.away ? 'away' : 'guest') : x.kind === 'you' ? 'host' : x.kind === 'human' ? 'local' : x.kind}));
}
function inviteUrl(){
  const u = new URL(location.href); u.search = ''; u.hash = '';
  u.searchParams.set('t', tableCode); if (NET.selfId) u.searchParams.set('h', NET.selfId); if (LOCAL_NET) u.searchParams.set('net', 'local');
  return u.toString();
}
async function hostTable(cfg){
  $('play').disabled = true;
  const ok = await NET.ready; $('play').disabled = false;
  if (!ok){ toast("Online play couldn't start in this browser.", true); return; }
  role = 'host'; tableCode = rid(4); started = false; roomOpts = optsFromSetup(); roomBoard = boardFromSetup();
  seats = cfg.map(x => x.kind === 'open' ? {...x, name:'Open seat'} : x);
  mySeat = seats.findIndex(x => x.kind === 'you');
  wireHostRoom();
  announce();
  openSheet('room');
}
function wireHostRoom(){
  room = NET.room(tableCode);
  room.onJoin(id => { if (room) room.send('hi', {code:tableCode}, id); });
  room.onLeave(id => hostPeerLeft(id));
  room.onMessage((t, d, from) => { try { hostMsg(t, d && typeof d === 'object' ? d : {}, from); } catch(e){ console.warn('host msg', e); } });
}
/* Host a room: everyone in the room grabs their phone, scans the code (or types it) and gets a seat. Seats appear as people arrive. */
function hostRoom(){
  const cfg = seatsFromSetup().filter(x => x.kind !== 'open');
  if (!cfg.some(x => x.kind === 'you')) cfg.unshift({kind:'you', level:0, name:myName, token:D.tokens[0].id, color:D.colors[0]});
  hostTable(cfg.slice(0, 6));
}
const freeLook = () => {
  const color = D.colors.find(c => !seats.some(x => x.color === c)) || D.colors[seats.length % 6];
  const token = (D.tokens.find(t => !seats.some(x => x.token === t.id)) || D.tokens[seats.length % 6]).id;
  return {color, token};
};
// seat numbers moved (someone left or a bot was removed before the start): tell every guest their new seat
function reseat(){ mySeat = seats.findIndex(x => x.kind === 'you'); seats.forEach((x, i) => { if (x.kind === 'remote' && x.peer && room) room.send('welcome', {seat:i, token:x.tok, code:tableCode}, x.peer); }); }
// pick a game piece for a seat; if a bot or an open seat has it, they swap. Another person's piece is off limits
function setSeatToken(pid, id){
  if (!TOKEN_IDS.includes(id) || !seats[pid]) return false;
  const j = seats.findIndex((y, k) => k !== pid && y.token === id);
  if (j >= 0 && !['bot', 'open'].includes(seats[j].kind)) return false;
  if (j >= 0) seats[j].token = seats[pid].token;
  seats[pid].token = id; return true;
}
function setMyLook(name, token){
  if (name){ const v = clean(name, 20); if (v){ myName = v; BDB.store.set('ty-name', v); $('myName').value = v; } }
  if (token) BDB.store.set('ty-tok', token);
  if (role === 'host' && !started && seats[mySeat]){
    if (name && !seats.some((y, j) => j !== mySeat && y.name === myName)) seats[mySeat].name = myName;
    if (token) setSeatToken(mySeat, token);
    broadcastTable(); announce();
  } else if (role === 'guest' && room && hostPeer){
    if (name) room.send('name', {name:myName}, hostPeer);
    if (token) room.send('tok', {token}, hostPeer);
  }
}
function addRoomBot(){
  if (role !== 'host' || started || seats.length >= 6) return;
  const used = new Set(seats.map(x => x.name)), name = D.botNames.find(n => !used.has(n)) || 'BDB ' + (seats.length + 1);
  seats.push({kind:'bot', level:2, name, ...freeLook()}); broadcastTable(); announce();
}
function dropRoomSeat(i){
  if (role !== 'host' || started || !seats[i] || seats[i].kind === 'you' || seats[i].kind === 'remote') return;
  seats.splice(i, 1); reseat(); broadcastTable(); announce();
}
function announce(){
  if (role !== 'host') return;
  NET.announce({code:tableCode, name:myName, n:seats.filter(x => x.kind !== 'open').length, max:seats.length, started});
}
function broadcastTable(){ if (room) room.send('table', {code:tableCode, started, seats:seatInfo()}); if (sheet && sheet.kind === 'room') drawSheet(true); }
function broadcastState(ev, to){
  if (!room || !started) return;
  room.send('st', {s:state, ev:ev || [], seats:seatInfo(), aLeft: state.phase === 'auction' ? Math.max(0, auc.deadline - performance.now()) : 0, aTotal:auc.total}, to);
}
function broadcastAuction(){ if (room && started) room.send('auc', {left:Math.max(0, auc.deadline - performance.now()), total:auc.total, seq:state.seq}); }
function hostSys(text){ addFeed(text, 'sys'); if (room) room.send('sys', {text}); }
const SAFE_ACTS = new Set(['roll', 'jailPay', 'jailCard', 'buy', 'decline', 'bid', 'pass', 'end', 'build', 'sell', 'mortgage', 'unmortgage', 'pay', 'bankrupt', 'propose', 'accept', 'reject', 'cancel']);
function sanitizeAct(a){
  if (!a || typeof a !== 'object' || typeof a.t !== 'string' || !SAFE_ACTS.has(a.t)) return null;
  const o = {t:a.t};
  if (['build', 'sell', 'mortgage', 'unmortgage'].includes(a.t)){ if (!Number.isInteger(a.sp) || a.sp < 0 || a.sp >= S.length) return null; o.sp = a.sp; }
  if (a.t === 'bid'){ if (!Number.isInteger(a.amt) || a.amt < 1 || a.amt > 1e6) return null; o.amt = a.amt; }
  if (a.t === 'roll' && typeof a.pow === 'number' && a.pow >= 0 && a.pow <= 1) o.pow = a.pow;
  if (['accept', 'reject', 'cancel'].includes(a.t) && Number.isInteger(a.id)) o.id = a.id;
  if (a.t === 'propose'){ if (!Number.isInteger(a.to) || a.to < 0 || a.to > 5) return null; o.to = a.to; o.give = E.cleanSide(a.give); o.get = E.cleanSide(a.get); if (Number.isInteger(a.re)) o.re = a.re; }
  return o;
}
function hostMsg(t, d, from){
  if (role !== 'host') return;
  const seatOf = () => seats.findIndex(x => x.kind === 'remote' && x.peer === from && !x.away);
  if (t === 'join'){
    const name = clean(d.name, 20) || 'Guest';
    const tokens = Array.isArray(d.tokens) ? d.tokens.filter(x => typeof x === 'string' && /^[a-z0-9]{8,24}$/.test(x)).slice(0, 8) : [];
    let pid = seats.findIndex(x => x.peer === from);
    if (pid < 0) pid = seats.findIndex(x => x.kind === 'remote' && x.away && tokens.includes(x.tok));
    if (pid >= 0 && seats[pid].peer !== from){
      const x = seats[pid]; x.peer = from; x.away = false;
      hostSys(`${x.name} is back and takes their seat from the bot.`);
    } else if (pid < 0 && !started){
      pid = seats.findIndex(x => x.kind === 'open');
      if (pid < 0 && seats.length < 6){ seats.push({kind:'open', name:'Open seat', level:0, ...freeLook()}); pid = seats.length - 1; }
      if (pid >= 0){
        let nm = name, k = 2;
        while (seats.some(y => y.kind !== 'open' && y.name === nm)) nm = `${name.slice(0, 17)} ${k++}`;
        const x = seats[pid]; x.kind = 'remote'; x.peer = from; x.tok = rid(12); x.name = nm; x.away = false; addFeed(`${nm} sat down.`, 'sys');
        if (TOKEN_IDS.includes(d.pick) && !seats.some((y, j) => j !== pid && y.kind !== 'open' && y.token === d.pick)){
          const clash = seats.findIndex((y, j) => j !== pid && y.token === d.pick);
          if (clash >= 0) seats[clash].token = x.token;             // an open seat had it: swap
          x.token = d.pick;
        }
      }
    }
    room.send('welcome', {seat:pid, token: pid >= 0 ? seats[pid].tok : null, code:tableCode}, from);
    broadcastTable(); announce();
    if (started){ broadcastState([]); render(); saveRoom(); }
    return;
  }
  if (t === 'act'){
    if (!started) return;
    const now = Date.now(), r = actRate.get(from) || {t:now, n:0};
    if (now - r.t > 1000){ r.t = now; r.n = 0; }
    if (++r.n > 15) return;                       // flood guard: 15 moves a second is plenty
    actRate.set(from, r);
    const pid = seatOf(); if (pid < 0) return;
    const a = sanitizeAct(d.a); if (!a) return;
    commit(pid, a, from);
    return;
  }
  if (t === 'chat'){
    const text = clean(d.text, 140); if (!text) return;
    const now = Date.now(); if (now - (chatRate.get(from) || 0) < 800) return; chatRate.set(from, now);
    const pid = seats.findIndex(x => x.peer === from);
    const name = pid >= 0 ? seats[pid].name : 'Spectator', color = pid >= 0 ? seats[pid].color : '#8fa3cc';
    room.send('chat', {name, color, text});
    addFeed([name, text], 'chat', color);
    return;
  }
  if (t === 'again'){
    if (!started || !state || state.phase !== 'over') return;
    const pid = seats.findIndex(x => x.peer === from);
    const now = Date.now(); if (now - (chatRate.get('again' + from) || 0) < 4000) return; chatRate.set('again' + from, now);
    const name = pid >= 0 ? seats[pid].name : 'Someone';
    hostSys(`${name} wants to run it back.`);
    toast(`${name} wants to run it back.`, false, {label:'Run it back', fn:rematch});
    return;
  }
  if (t === 'tok'){
    const pid = seats.findIndex(x => x.peer === from && x.kind === 'remote');
    if (pid < 0 || started || !setSeatToken(pid, d.token)) return;
    broadcastTable();
    return;
  }
  if (t === 'name'){
    const pid = seats.findIndex(x => x.peer === from && x.kind === 'remote'), v = clean(d.name, 20);
    if (pid < 0 || started || !v || seats.some((y, j) => j !== pid && y.name === v)) return;
    seats[pid].name = v; broadcastTable();
    return;
  }
  if (t === 'bye') hostPeerLeft(from);
}
function hostPeerLeft(id){
  if (role !== 'host') return;
  const pid = seats.findIndex(x => x.peer === id);
  if (pid < 0) return;
  const x = seats[pid];
  if (!started){ seats.splice(pid, 1); reseat(); addFeed(`${x.name} left.`, 'sys'); broadcastTable(); announce(); return; }
  x.away = true; x.peer = null;
  hostSys(`${x.name} dropped out. A BDB bot is holding the seat until they're back.`);
  broadcastState([]); render(); saveRoom();
}
function startOnline(){
  if (role !== 'host' || started) return;
  seats = seats.filter(x => x.kind !== 'open' || seats.filter(y => y.kind !== 'open').length < 2);
  if (seats.length < 2) addRoomBot();
  reseat();
  let b = 0;
  seats = seats.map((x, i) => x.kind === 'open' ? {kind:'bot', level:2, name:D.botNames.find(n => !seats.some(y => y.name === n)) || 'BDB ' + (++b), token:x.token, color:x.color} : x);
  state = E.newGame({players: seats.map(x => ({name:x.name, token:x.token, color:x.color})), opts: roomOpts, seed:newSeed(), board: roomBoard});
  started = true; announce();
  broadcastTable();
  beginPlay();
  broadcastState([]);
  saveRoom();
}
let qrLib = null, roomDraft = null, joinStarted = 0;
function loadQR(){ return qrLib || (qrLib = new Promise(res => { const s = document.createElement('script'); s.src = 'vendor/qrcode.js'; s.onload = () => res(window.qrcode || null); s.onerror = () => res(null); document.head.appendChild(s); })); }
function qrInto(el, text){
  loadQR().then(lib => {
    if (!lib || !el.isConnected) return;
    try {
      const q = lib(0, 'M'); q.addData(text); q.make();
      const n = q.getModuleCount(); let d = '';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
      el.innerHTML = `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" role="img" aria-label="QR code for the room link" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#0b1430"/></svg>`;
    } catch(e){}
  });
}
const siteAddress = () => (location.host + location.pathname).replace(/index\.html$/, '');
function sheetRoom(box){
  const host = role === 'host';
  const info = host ? seatInfo() : guestSeats;
  const code = (tableCode || '').toUpperCase();
  box.appendChild(head(host ? 'Your room' : 'Room ' + code, host ? 'Everyone in the room: scan this or type the code' : (hostPeer ? (mySeat >= 0 ? "You're in. Waiting for the host to start" : 'Waiting for the host') : 'Finding the room…')));
  const body = mk('div', 'sh-body'); box.appendChild(body);
  if (!host && !hostPeer){
    const secs = Math.round((Date.now() - joinStarted) / 1000);
    body.appendChild(mk('p', 'note', secs < 8 ? 'Connecting to the host. This usually takes a few seconds.' :
      `Still looking (${secs}s). Check the code with the host and keep their game open on the room screen. Phones on the same Wi-Fi connect fastest.`));
  }
  if (host){
    const inv = mk('div', 'invite');
    const qr = mk('div', 'qr'); qr.appendChild(mk('span', 'note', 'Loading…'));
    const side = mk('div', 'inv-side');
    side.append(mk('small', 'k-label', 'Room code'), mk('div', 'rcode', code),
      mk('p', 'note', `Point a phone camera at the code. Or open ${siteAddress()} and type ${code}.`));
    const row = mk('div', 'inv-btns');
    const url = inviteUrl();
    const cp = btn('Copy link', '', async () => { try { await navigator.clipboard.writeText(url); cp.textContent = 'Copied'; } catch(e){ cp.textContent = 'Copy failed'; } setTimeout(() => cp.textContent = 'Copy link', 1600); });
    row.appendChild(cp);
    if (navigator.share) row.appendChild(btn('Share', '', () => { navigator.share({title:'BDB Tycoon', text:`Join my BDB Tycoon room: ${code}`, url}).catch(() => {}); }));
    side.appendChild(row);
    inv.append(qr, side); body.appendChild(inv);
    qrInto(qr, url);
  }
  const me = info[mySeat];
  if (me && !started){
    const you = mk('div', 'you-box'); you.style.setProperty('--pc', me.color);
    const nr = mk('div', 'namerow'), lab = mk('label', null, 'Your name'), inp = mk('input', 'inp');
    lab.htmlFor = 'roomName'; inp.id = 'roomName'; inp.maxLength = 20; inp.value = roomDraft != null ? roomDraft : me.name; inp.autocomplete = 'off';
    inp.oninput = () => { roomDraft = inp.value; };
    inp.onchange = () => { roomDraft = null; setMyLook(inp.value, null); };
    inp.onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); inp.blur(); } };
    nr.append(lab, inp); you.appendChild(nr);
    const pick = mk('div', 'tokpick'); pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', 'Your game piece');
    for (const t of D.tokens){
      const owner = info.findIndex((x, j) => j !== mySeat && x.token === t.id && !['bot', 'open'].includes(x.kind));
      const b = mk('button', 'tk'); b.type = 'button'; b.innerHTML = tokIcon(t.id); b.title = owner >= 0 ? `${t.name}: ${info[owner].name} has it` : t.name;
      b.setAttribute('aria-label', t.name); b.setAttribute('aria-pressed', me.token === t.id); b.disabled = owner >= 0;
      b.onclick = () => setMyLook(null, t.id);
      const w = mk('span', 'tkw'); w.append(b, mk('small', null, t.name)); pick.appendChild(w);
    }
    you.append(mk('div', 'k-label', 'Your piece'), pick); body.appendChild(you);
  }
  const rs = mk('div', 'rseats');
  info.forEach((x, i) => {
    const r = mk('div', 'rseat' + (x.kind === 'open' ? ' wait' : '') + (i === mySeat ? ' me' : ''));
    const tk = mk('span', 'ptok'); tk.style.setProperty('--pc', x.color); tk.innerHTML = tokIcon(x.token);
    const lbl = {open:'Joining…', guest:'Phone', host:'Host', local:'This device', bot:'BDB bot', away:'Away', you:'Host', human:'This device', remote:'Phone'}[x.kind] || '';
    r.append(tk, document.createTextNode(x.kind === 'open' ? 'Someone is joining' : x.name), mk('small', null, (i === mySeat ? 'You · ' : '') + lbl));
    if (host && !started && (x.kind === 'bot' || x.kind === 'local')){ const xb = mk('button', 'x2', '×'); xb.type = 'button'; xb.setAttribute('aria-label', `Remove ${x.name}`); xb.onclick = () => dropRoomSeat(i); r.appendChild(xb); }
    rs.appendChild(r);
  });
  body.appendChild(rs);
  if (host && !started && info.length < 6) body.appendChild(btn('Add a BDB bot', 'lob-add', addRoomBot));
  if (host) body.appendChild(mk('p', 'note', info.length < 2 ? 'Waiting for someone to join. You can also add a bot.' : 'Start whenever everyone is in. If you leave, the room closes for everyone.'));
  else if (hostPeer && mySeat < 0) body.appendChild(mk('p', 'note', 'The room is full, so you are watching.'));
  const foot = mk('div', 'sh-foot');
  if (host) foot.append(btn(`Start game${info.length > 1 ? ` · ${info.length} players` : ''}`, 'primary', startOnline, info.filter(x => x.kind !== 'open').length < 1), btn('Close room', '', () => leaveTable()));
  else foot.append(btn('Leave', '', () => leaveTable()));
  box.appendChild(foot);
}
function leaveTable(quiet){
  if (role === 'host' && room){ room.send('end', {why:'host'}); NET.unannounce(); BDB.store.set('ty-online', ''); hostTab(''); }
  if (role === 'guest' && room && hostPeer) room.send('bye', {}, hostPeer);
  const r = room; room = null; if (r) setTimeout(() => r.leave(), 300);
  clearTimeout(joinTimer); clearTimeout(lostTimer); clearInterval(knockT); lostAt = 0; lostTag(false);
  tableCode = null; hostPeer = null; started = false; guestSeats = [];
  if (params.has('t')){ params.delete('t'); params.delete('h'); history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : '')); }
  if (!quiet){ role = 'local'; closeSheet(); if (mode === 'play' && state && state.phase !== 'over'){ backToSetup(); } else if (mode === 'menu'){ renderSetup(); } }
  role = 'local';
}
// a refresh is not a goodbye: a started game is saved, so tell phones to hang on. Only a room that never started closes.
addEventListener('pagehide', () => {
  if (role === 'host' && room){ if (started && state && state.phase !== 'over'){ saveRoom(); room.send('brb', {}); } else room.send('end', {why:'host'}); }
  if (role === 'guest' && room && hostPeer) room.send('bye', {}, hostPeer);
});

/* guest side */
function myTokens(code){ try { const a = JSON.parse(BDB.store.get('ty-seat-' + code)); return Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(-8) : []; } catch(e){ return []; } }
function addToken(code, tok){ const a = myTokens(code); if (!a.includes(tok)){ a.push(tok); BDB.store.set('ty-seat-' + code, JSON.stringify(a.slice(-8))); } }
async function joinTable(code, hostId){
  if (!okCode(code)) return;
  const ok = await NET.ready;
  if (!ok){ toast("Online play couldn't start in this browser.", true); return; }
  if (role !== 'local' || mode === 'play') return;
  role = 'guest'; tableCode = code; hostPeer = null; expectHost = typeof hostId === 'string' && hostId.length < 64 ? hostId : null; mySeat = -1; started = false; guestSeats = [];
  room = NET.room(code);
  const back = myTokens(code).length > 0;          // had a seat here before (a refresh): wait longer, the host may be refreshing too
  room.onJoin(hello);
  room.onLeave(id => { if (id === hostPeer) hostLost(); });
  room.onMessage((t, d, from) => { try { guestMsg(t, d && typeof d === 'object' ? d : {}, from); } catch(e){ console.warn('guest msg', e); } });
  room.peers().forEach(hello);
  knock();
  joinStarted = Date.now();
  joinTimer = setTimeout(() => { if (!hostPeer){ toast(`Couldn't find room ${code.toUpperCase()}. Check the code with whoever is hosting. The room only exists while their game is open.`, true); leaveTable(); } }, back ? 180000 : 25000);
  openSheet('room');
}
function hello(id){ if (room && role === 'guest' && !hostPeer && (!expectHost || id === expectHost)) room.send('join', {name:myName, tokens:myTokens(tableCode), pick:BDB.store.get('ty-tok') || ''}, id); }
// keep knocking until the host answers: the first hello can go out before the connection is fully up
let knockT = null;
function knock(){
  clearInterval(knockT);
  knockT = setInterval(() => { if (!room || hostPeer || role !== 'guest'){ clearInterval(knockT); return; } room.peers().forEach(hello); if (sheet && sheet.kind === 'room') drawSheet(true); }, 2000);
}
/* the host's page went away mid-game (most likely a refresh): hold on and keep knocking until they're back */
let lostAt = 0, lostTimer = null;
function hostLost(){
  if (role !== 'guest') return;
  if (!started || !state || mode !== 'play' || state.phase === 'over'){ hostGone(); return; }
  if (!hostPeer && lostAt) return;
  hostPeer = null; expectHost = null; lostAt = Date.now();
  lostTag(true);
  room.peers().forEach(hello); knock();
  clearTimeout(lostTimer);
  lostTimer = setTimeout(() => { if (!hostPeer && role === 'guest'){ lostAt = 0; lostTag(false); hostGone(); } }, 5 * 60000);
}
function lostTag(on){
  let tag = document.querySelector('.lost-tag');
  if (on && !tag){ tag = mk('div', 'lost-tag', 'Host reconnecting…'); tag.setAttribute('role', 'status'); (B3 ? $('view3d') : $('stage')).appendChild(tag); }
  if (!on && tag) tag.remove();
}
function okHex(c){ return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : '#8fa3cc'; }
function readSeats(arr, n){
  if (!Array.isArray(arr)) return [];
  return arr.slice(0, 6).map(x => ({name: clean(x && x.name, 20) || 'Player', color: okHex(x && x.color), token: TOKEN_IDS.includes(x && x.token) ? x.token : 'ball',
    kind: ['open', 'guest', 'host', 'local', 'bot', 'away'].includes(x && x.kind) ? x.kind : 'guest', level: [1, 2, 3].includes(x && x.level) ? x.level : 0}));
}
const SPACE_KINDS = new Set(['go', 'prop', 'card', 'tax', 'transit', 'util', 'jail', 'free', 'gojail']);
const okInt = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const okStr = (v, max) => typeof v === 'string' && v.length <= max;
function validBoard(b){
  if (!b || typeof b !== 'object' || !Array.isArray(b.spaces) || !Array.isArray(b.groups) || !okStr(b.key, 40) || !okStr(b.name || '', 60)) return false;
  const n = b.spaces.length;
  if (![40, 48, 56].includes(n) || b.groups.length < 1 || b.groups.length > 12) return false;
  if (!b.groups.every(g => g && okStr(g.name, 30) && /^#[0-9a-f]{6}$/i.test(g.color) && okInt(g.hc, 1, 1000))) return false;
  const seen = new Set();
  for (let i = 0; i < n; i++){
    const x = b.spaces[i];
    if (!x || !SPACE_KINDS.has(x.k) || !okStr(x.name, 40) || !okStr(x.sh, 40)) return false;
    const corner = ['go', 'jail', 'free', 'gojail'][i / (n / 4)];
    if ((i % (n / 4) === 0) !== !!corner || (corner && x.k !== corner) || (!corner && ['go', 'jail', 'free', 'gojail'].includes(x.k))) return false;
    if (x.k === 'prop'){ if (!okInt(x.g, 0, b.groups.length - 1) || !okInt(x.price, 1, 5000) || !Array.isArray(x.rent) || x.rent.length !== 6 || !x.rent.every(r => okInt(r, 0, 100000))) return false; seen.add(x.g); }
    if ((x.k === 'transit' || x.k === 'util') && !okInt(x.price, 1, 5000)) return false;
    if (x.k === 'tax' && !okInt(x.amt, 0, 5000)) return false;
    if (x.k === 'card' && x.deck !== 'scout' && x.deck !== 'fridge') return false;
  }
  return seen.size === b.groups.length && b.spaces.some(x => x.k === 'transit');
}
function validState(s){
  try {
    if (!s || typeof s !== 'object' || !Array.isArray(s.players) || s.players.length < 2 || s.players.length > 6) return false;
    if (!validBoard(s.board) || !Array.isArray(s.trades) || s.trades.length > 40) return false;
    E.bind(s);
    for (const k of ['own', 'bld', 'mort']) if (!Array.isArray(s[k]) || s[k].length !== S.length) return false;
    if (!s.own.every(o => Number.isInteger(o) && o >= -1 && o < s.players.length) || !s.bld.every(b => Number.isInteger(b) && b >= 0 && b <= 5)) return false;
    if (typeof s.phase !== 'string' || !Number.isInteger(s.cur) || s.cur < 0 || s.cur >= s.players.length || !Array.isArray(s.log) || !Array.isArray(s.dice) || s.dice.length < 2 || s.dice.length > 3 || !s.dice.every(v => okInt(v, 0, 6))) return false;
    if (!s.opts || !s.bank || !s.decks || !Array.isArray(s.debts)) return false;
    if (s.phase === 'auction' && (!s.auction || !Array.isArray(s.auction.active) || !S[s.auction.sp])) return false;
    if (s.phase === 'buy' && !E.isOwnable(s.buy)) return false;
    if (s.phase === 'debt' && (!s.debts[0] || !Array.isArray(s.debts[0].items))) return false;
    if (s.phase === 'over' && (!s.over || !Array.isArray(s.over.worth))) return false;
    if (s.card && !(D.cards[s.card.deck] && D.cards[s.card.deck][s.card.id])) return false;
    if (!s.trades.every(t => t && Number.isInteger(t.id) && okInt(t.from, 0, s.players.length - 1) && okInt(t.to, 0, s.players.length - 1) &&
      [t.give, t.get].every(x => x && Number.isFinite(x.cash) && Array.isArray(x.props) && x.props.every(i => okInt(i, 0, S.length - 1)) && Number.isInteger(x.cards)))) return false;
    return s.players.every(p => p && typeof p.name === 'string' && p.name.length <= 24 && Number.isFinite(p.cash) && Number.isInteger(p.pos) && p.pos >= 0 && p.pos < S.length &&
      /^#[0-9a-f]{6}$/i.test(p.color) && TOKEN_IDS.includes(p.token) && Array.isArray(p.cards)) && s.log.every(l => l && typeof l.x === 'string' && Number.isInteger(l.n));
  } catch(e){ return false; }
}
function cleanEvents(ev){
  if (!Array.isArray(ev)) return [];
  return ev.slice(0, 200).filter(e => e && typeof e.t === 'string' && (e.pid == null || Number.isInteger(e.pid)) && (e.sp == null || (Number.isInteger(e.sp) && S[e.sp])) &&
    (e.g == null || GR[e.g]) && (e.t !== 'roll' || (Array.isArray(e.d) && e.d.length >= 2 && e.d.length <= 3 && e.d.every(n => Number.isInteger(n) && n >= 1 && n <= 6))) &&
    (e.t !== 'move' || (Number.isInteger(e.from) && Number.isInteger(e.n) && Math.abs(e.n) < S.length && Number.isInteger(e.to))) &&
    (e.t !== 'roll' || e.pow == null || (typeof e.pow === 'number' && e.pow >= 0 && e.pow <= 1)) &&
    (e.t !== 'card' || (D.cards[e.deck] && D.cards[e.deck][e.id])));
}
function guestMsg(t, d, from){
  if (role !== 'guest') return;
  if (t === 'welcome'){
    if (hostPeer && from !== hostPeer) return;
    if (expectHost && from !== expectHost) return;
    if (d.code !== tableCode) return;
    hostPeer = from; clearTimeout(joinTimer);
    mySeat = Number.isInteger(d.seat) && d.seat >= 0 && d.seat < 6 ? d.seat : -1;
    if (typeof d.token === 'string' && /^[a-z0-9]{8,24}$/.test(d.token)) addToken(tableCode, d.token);
    if (lostAt){ lostAt = 0; clearTimeout(lostTimer); lostTag(false); toast('The host is back.'); }
    // keep the room in the address bar so a refresh rejoins the same seat (the host's id changes when they refresh, so drop it)
    if (params.get('t') !== tableCode || params.has('h')){ params.set('t', tableCode); params.delete('h'); history.replaceState(null, '', location.pathname + '?' + params); }
    if (sheet && sheet.kind === 'room') drawSheet(true);
    return;
  }
  if (t === 'hi' && !hostPeer){ hello(from); return; }
  if (from !== hostPeer) return;
  if (t === 'table'){
    guestSeats = readSeats(d.seats);
    if (!started && sheet && sheet.kind === 'room') drawSheet(true);
    return;
  }
  if (t === 'st'){
    if (!validState(d.s)) return;
    const s = d.s, ev = cleanEvents(d.ev);
    guestSeats = readSeats(d.seats);
    seats = s.players.map((p, i) => ({kind: (guestSeats[i] || {}).kind || 'guest', level:(guestSeats[i] || {}).level || 0, name:p.name, away:(guestSeats[i] || {}).kind === 'away'}));
    setAuc(d.aLeft, d.aTotal);
    if (!started || mode !== 'play' || !state || s.gid !== state.gid){ started = true; state = s; beginPlay(); return; }   // first state, or the host ran it back
    if (s.seq < state.seq) return;
    state = s; enqueue(s, ev);
    return;
  }
  if (t === 'auc'){ setAuc(d.left, d.total); return; }
  if (t === 'chat'){ const text = clean(d.text, 140); if (text) addFeed([clean(d.name, 20) || 'Someone', text], 'chat', okHex(d.color)); return; }
  if (t === 'sys'){ const text = clean(d.text, 160); if (text) addFeed(text, 'sys'); return; }
  if (t === 'err'){ toast(clean(d.msg, 120) || 'That move did not work', true); return; }
  if (t === 'brb'){ hostLost(); return; }
  if (t === 'end') hostGone();
}
function setAuc(left, total){
  if (Number.isFinite(left) && left >= 0 && left <= 120000){ auc.deadline = performance.now() + left; auc.total = Number.isFinite(total) && total > 0 && total <= 120000 ? total : AUC_MS; }
}
function hostGone(){
  if (role !== 'guest') return;
  const playing = mode === 'play' && state && state.phase !== 'over';
  const wasWaiting = !started;
  leaveTable(true);
  closeSheet(); $('aucWrap').hidden = true;
  if (playing){
    mode = 'over';
    BDB.showEnd({eyebrow:'Table closed', title:'The host left', line:"The host closed the table, so this game is over. Nobody wins. BDB calls that a moral victory.", stats:[], scores:null});
    $('again').textContent = 'Back to setup';
    $('again').onclick = () => { $('again').textContent = 'Run it back'; $('again').onclick = rematch; backToSetup(); };
  } else if (wasWaiting){ toast('The host closed the table.', true); mode = 'menu'; renderSetup(); }
}

$('chatForm').addEventListener('submit', e => {
  e.preventDefault();
  const text = clean($('chatIn').value, 140); if (!text) return;
  $('chatIn').value = '';
  if (role === 'guest' && room && hostPeer) room.send('chat', {text}, hostPeer);
  else if (role === 'host' && room){
    const me = seats[mySeat] || {name:myName, color:'#ff8a2b'};
    room.send('chat', {name:me.name, color:me.color, text}); addFeed([me.name, text], 'chat', me.color);
  }
});

/* ---------- boot ---------- */
renderSetup(); renderTables(); layout();
if (want3D()) loadB3();          // fetch three.js while the setup screen is up
// this tab was hosting (the mark lives in sessionStorage, so it survives a refresh but not a new tab): pick the room straight back up
const savedRoom = loadRoom();
if (savedRoom && hostTab() === savedRoom.code && Date.now() - savedRoom.at < 30 * 60000) resumeRoom(savedRoom);
else if (params.get('t') && okCode(params.get('t'))) joinTable(params.get('t'), params.get('h'));

window.__game = {
  get state(){ return mode === 'play' && state && state.phase === 'over' ? 'over' : mode; },
  get score(){ const s = state; const me = myPid(); return s && me >= 0 && s.players[me] ? E.worth(s, me) : 0; },
  get s(){ return state; }, get shown(){ return shown; },
  get busy(){ return busy || Q.length > 0; },
  get role(){ return role; }, get mySeat(){ return mySeat; }, get code(){ return tableCode; },
  get seats(){ return seats.map(x => ({kind:x.kind, name:x.name, away:!!x.away, level:x.level || 0})); },
  get paused(){ return paused; },
  get board(){ return B3 ? '3d' : 'flat'; }, get view(){ return B3; }, get can3D(){ return can3D(); }, setBoard: setBoardPref,
  get vpos(){ return vpos.slice(); },
  act(a, pid){ act(pid != null ? pid : actorPid(), a); },
  setSpeed, togglePause,
  force(d){ if (state && role !== 'guest') state.force = d.slice(); },
  // test-only: hand property to a seat in a local game (needs ?test in the URL)
  give(pid, sps){ if (!params.has('test') || role !== 'local' || !state) return; const s = JSON.parse(JSON.stringify(state)); sps.forEach(i => { s.own[i] = pid; }); state = s; shown = s; saveGame(); render(); },
  edit(fn){ if (!params.has('test') || role !== 'local' || !state) return; const s = JSON.parse(JSON.stringify(state)); fn(s); state = s; shown = s; render(); },
  endSoon(){ if (params.has('test') && role !== 'guest' && state) commit(-1, {t:'timeUp'}); },
  rematch, startCharge, releaseCharge, get charge(){ return charge && {pid:charge.pid, p:charge.p}; },
  inviteUrl: () => tableCode ? inviteUrl() : null
};
