/* Online rounds for up to 8 friends. Everyone plays the hole at the same time on their own copy of it;
   balls never touch, so each player hits their own ball and sends the swing. Ball flight is deterministic,
   so everyone else replays the same shot (same wind, from the room's seed) and sees it fly.
   The room's creator keeps the scorecard and moves everyone to the next hole. If they drop out, the
   next player in the list takes over the card (everyone already has a copy).

   Transport: ../chess/net.js (WebRTC through Trystero, or ?net=local for tabs in one browser).
   Messages: hi {pid,name,color} · st {state} · shot {pid,hi,x,z,club,power,ang,acc,l,lie,n} · pos {pid,hi,x,z,s,d} · fin {pid,hi,n} · chat {pid,text} */
import {openTransport} from '../chess/net.js';

export const MAX_PLAYERS = 8;
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const COLOR = /^#[0-9a-f]{6}$/i;
const PID = /^[a-z0-9]{8,16}$/;

export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
export const validCode = c => /^[a-z0-9]{6,16}$/.test(c || '');

export async function openRoom({code, host, me, local, set, level, air, deal, on}){
  const transport = await openTransport(local);
  const room = transport.join('bdbgolf-v8-' + code, () => on.status && on.status('error'));
  const peerPid = new Map();                 // transport peer id -> player id
  const lastPos = new Map();                 // pid -> last pos message (to settle stragglers)
  const newSeed = () => (Math.random() * 2 ** 31) >>> 0;
  let state = host ? {v: 1, seq: 1, host: me.pid, phase: 'lobby', set, level, air, holes: deal(set, 1), hi: 0, seed: newSeed(),
    players: [{pid: me.pid, name: me.name, color: me.color, on: true}], cards: {[me.pid]: []}} : null;
  let closed = false, advanceT = null;
  const isHost = () => !!state && state.host === me.pid;

  const send = (t, d, target) => { if (!closed) room.send(t, d, target); };
  const publish = () => { state.seq++; send('st', {state}); on.state(structuredClone(state)); checkHole(); };
  const hello = target => send('hi', {pid: me.pid, name: me.name, color: me.color}, target);

  function addPlayer(p){
    let pl = state.players.find(x => x.pid === p.pid);
    if (!pl){
      if (state.players.length >= MAX_PLAYERS) return false;
      pl = {pid: p.pid, name: p.name, color: p.color, on: true};
      state.players.push(pl);
      state.cards[p.pid] = Array(state.phase === 'play' ? state.hi : 0).fill(null);
    }
    pl.name = p.name; pl.color = p.color; pl.on = true;
    return true;
  }
  // host: when everyone still here has a score for this hole, move on after a short look at the card
  function checkHole(){
    if (!isHost() || state.phase !== 'play') return;
    const live = state.players.filter(p => p.on);
    const done = live.every(p => state.cards[p.pid] && state.cards[p.pid][state.hi] != null);
    if (!done || !live.length){ clearTimeout(advanceT); advanceT = null; return; }
    if (advanceT) return;
    const hi = state.hi;
    advanceT = setTimeout(() => {
      advanceT = null;
      if (!isHost() || state.hi !== hi || state.phase !== 'play') return;
      if (hi + 1 >= state.holes.length) state.phase = 'over'; else state.hi = hi + 1;
      publish();
    }, 5200);
  }
  function score(pid, hi, n){
    if (!state || state.phase !== 'play' || hi !== state.hi || !state.cards[pid]) return;
    if (!Number.isInteger(n) || n < 1 || n > 20) return;
    const card = state.cards[pid];
    while (card.length < hi) card.push(null);
    if (card[hi] != null) return;
    card[hi] = n;
    publish();
  }

  room.onMessage((t, d, from) => {
    if (closed || !d || typeof d !== 'object') return;
    if (t === 'hi'){
      if (!PID.test(d.pid || '')) return;
      peerPid.set(from, d.pid);
      if (isHost()){
        const ok = addPlayer({pid: d.pid, name: clean(d.name, 16) || 'Golfer', color: COLOR.test(d.color) ? d.color : '#ffffff'});
        if (!ok){ send('full', {}, from); return; }
        publish();
      }
      return;
    }
    if (t === 'st'){
      const s = d.state;
      if (!s || s.v !== 1 || !Array.isArray(s.players) || !Array.isArray(s.holes) || !s.holes.every(Number.isInteger) || typeof s.cards !== 'object' || ![0, 1, 2].includes(s.level) || !['any', 'fair'].includes(s.air)) return;
      if (state && s.seq <= state.seq && s.host === state.host) return;
      if (state && s.seq < state.seq) return;
      state = s;
      on.state(structuredClone(state));
      checkHole();
      return;
    }
    if (t === 'full'){ if (!state) on.status && on.status('full'); return; }
    const pid = peerPid.get(from);
    if (!pid || d.pid !== pid) return;
    if (t === 'pos'){
      if (![d.x, d.z].every(Number.isFinite)) return;
      lastPos.set(pid, d);
      on.pos(pid, d);
    } else if (t === 'shot'){
      // l is how the ball left the club: speed in three directions, backspin, sidespin, chosen spin
      if (!Array.isArray(d.l) || d.l.length !== 6 || !d.l.every(v => Number.isFinite(v) && Math.abs(v) < 120)) return;
      if (![d.x, d.z, d.power, d.ang, d.acc].every(Number.isFinite) || !Number.isInteger(d.club) || !Number.isInteger(d.hi)) return;
      on.shot(pid, d);
    } else if (t === 'fin'){
      if (isHost()) score(pid, d.hi, d.n);
    } else if (t === 'chat'){
      const text = clean(d.text, 120);
      if (text) on.chat(pid, text);
    }
  });
  room.onJoin(id => { hello(id); if (isHost() && state) send('st', {state}, id); });
  room.onLeave(id => {
    const pid = peerPid.get(id);
    peerPid.delete(id);
    if (!pid || !state) return;
    const wasHost = pid === state.host;
    const pl = state.players.find(p => p.pid === pid);
    if (wasHost){
      // the next one in the list who is still connected takes over the scorecard
      const here = new Set([me.pid, ...peerPid.values()]);
      const next = state.players.find(p => p.pid !== pid && here.has(p.pid));
      if (next && next.pid === me.pid){
        state.host = me.pid;
        if (pl) pl.on = false;
        publish();
        on.status && on.status('host');
      }
      return;
    }
    if (isHost() && pl){ pl.on = false; publish(); }
    else on.state(structuredClone(state));
  });
  setTimeout(() => hello(), 50);
  if (host) setTimeout(() => on.state(structuredClone(state)), 0);
  // keep saying hello until a host answers (relays can be slow to introduce everyone)
  const knock = setInterval(() => { if (state) clearInterval(knock); else hello(); }, 3000);

  return {
    get state(){ return state && structuredClone(state); },
    get host(){ return isHost(); },
    get pid(){ return me.pid; },
    setLevel(v){ if (isHost() && state.phase === 'lobby'){ state.level = v; publish(); } },
    setAir(v){ if (isHost() && state.phase === 'lobby'){ state.air = v; publish(); } },
    setHoles(v){ if (isHost() && state.phase === 'lobby'){ state.set = v; state.holes = deal(v, state.seed); publish(); } },
    start(){
      if (!isHost() || state.phase === 'play') return;
      state.phase = 'play'; state.hi = 0; state.seed = newSeed(); state.holes = deal(state.set, state.seed);      // a fresh course every game
      for (const p of state.players) state.cards[p.pid] = [];
      publish();
    },
    again(){
      if (!isHost()) return;
      state.phase = 'lobby'; state.hi = 0; state.seed = newSeed();
      state.players = state.players.filter(p => p.on);
      for (const p of state.players) state.cards[p.pid] = [];
      publish();
    },
    pos(d){ send('pos', {pid: me.pid, ...d}); },
    shot(d){ send('shot', {pid: me.pid, ...d}); },
    finish(hi, n){
      if (isHost()) score(me.pid, hi, n); else send('fin', {pid: me.pid, hi, n});
    },
    // host: anyone still putting takes what they have plus two, capped
    wrapUp(cap){
      if (!isHost() || state.phase !== 'play') return;
      let changed = false;
      for (const p of state.players){
        const card = state.cards[p.pid] || (state.cards[p.pid] = []);
        while (card.length < state.hi) card.push(null);
        if (card[state.hi] == null){
          const s = (lastPos.get(p.pid) || {}).s || 0;
          card[state.hi] = Math.min(cap, s + 2);
          changed = true;
        }
      }
      if (changed) publish();
    },
    chat(text){ const t = clean(text, 120); if (t) send('chat', {pid: me.pid, text: t}); return t; },
    leave(){ closed = true; clearInterval(knock); clearTimeout(advanceT); try { room.leave(); } catch(e){} },
  };
}
