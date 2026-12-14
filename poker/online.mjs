import { openTransport } from '../chess/net.js';
import { forfeit, isValid, legal, newGame, play, validView, viewFor } from './rules.mjs';

const CODE = /^[0-9a-f]{32}$/;
const MAX_SEATS = 6;
const MAX_REVISION = 1000000;
const MAX_MESSAGE_BYTES = 120000;
const TURN_MS = 30000;
const PREFLOP_GRACE_MS = 3000;
const STREET_GRACE_MS = 1100;
const MAX_TIMER_MS = 60000;
const CHAT_INTERVAL_MS = 500;
const PREFIX = 'velvet-ace-poker:v1';
const ROOM_PREFIX = 'velvet-ace-poker-v1-';
const memoryStorage = new Map();

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const clone = value => structuredClone(value);
const token = value => typeof value === 'string' && CODE.test(value);
const revision = value => Number.isSafeInteger(value) && value >= 0 && value <= MAX_REVISION;
const jsonSizeOk = value => { try { return JSON.stringify(value).length <= MAX_MESSAGE_BYTES; } catch { return false; } };

function randomToken() {
  if (!globalThis.crypto?.getRandomValues) throw new Error('Secure randomness is unavailable');
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function createCode() { return randomToken(); }
const validInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const validProfile = value => isRecord(value) && typeof value.name === 'string' && value.name.length >= 1 && value.name.length <= 16
  && validInt(value.avatar, 0, 16) && validInt(value.color, 0, 7) && validInt(value.wins, 0, 10000000)
  && (value.outfit === undefined || validInt(value.outfit, 0, 255));
const profile = value => validProfile(value) ? { name: value.name, avatar: value.avatar, color: value.color, wins: value.wins, outfit: value.outfit ?? 0 } : null;
const validSettings = value => isRecord(value) && validInt(value.small, 1, 10000) && validInt(value.big, 1, 10000) && value.small < value.big;
const settings = value => validSettings(value) ? { small: value.small, big: value.big } : null;

function validState(value) { try { return isRecord(value) && jsonSizeOk(value) && isValid(value); } catch { return false; } }
function validViewSnapshot(value, seat) { try { return isRecord(value) && jsonSizeOk(value) && validView(value, seat); } catch { return false; } }
function validActionShape(action) {
  if (!isRecord(action) || typeof action.type !== 'string') return false;
  if (['fold', 'check', 'call', 'allin', 'start', 'next', 'skip'].includes(action.type)) return Object.keys(action).length === 1;
  if (action.type === 'raise') return Object.keys(action).length === 2 && validInt(action.to, 1, 100000000);
  if (action.type === 'show' || action.type === 'muck') return Object.keys(action).length === 2 && validInt(action.seat, 0, MAX_SEATS - 1);
  return false;
}
function validRoomData(data) { return isRecord(data) && jsonSizeOk(data); }
const uncontestedWinner = result => result?.uncontested && !result.mucked && Array.isArray(result.awards) && Number.isInteger(result.awards[0]?.seat)
  ? result.awards[0].seat : null;
function storeFor(key) {
  try { if (globalThis.sessionStorage?.getItem) return globalThis.sessionStorage; } catch {}
  if (!memoryStorage.has(key)) memoryStorage.set(key, new Map());
  const values = memoryStorage.get(key);
  return { getItem: name => values.has(name) ? values.get(name) : null, setItem: (name, value) => values.set(name, String(value)), removeItem: name => values.delete(name) };
}

async function hmac(secret, label, ...parts) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || !token(secret)) throw new Error('HMAC unavailable');
  const key = await subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await subtle.sign('HMAC', key, new TextEncoder().encode(JSON.stringify([label, ...parts])));
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('');
}
function sameToken(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let result = 0; for (let i = 0; i < a.length; i += 1) result |= a.charCodeAt(i) ^ b.charCodeAt(i); return result === 0;
}
function hasPeer(room, id) { try { return room.peers().includes(id); } catch { return true; } }

export function connect({ role, code, profile: suppliedProfile, settings: suppliedSettings, local, onUpdate, onChat }) {
  const host = role === 'host';
  const callback = typeof onUpdate === 'function' ? onUpdate : () => {};
  const chatCallback = typeof onChat === 'function' ? onChat : () => {};
  const givenProfile = profile(suppliedProfile);
  const givenSettings = suppliedSettings === undefined ? null : settings(suppliedSettings);
  let net = null, room = null, storage = null, closed = false, status = 'waiting';
  let currentView = null, currentProfiles = host && givenProfile ? [givenProfile] : [], tableSettings = host ? givenSettings : null;
  let currentConnected = Array.from({ length: MAX_SEATS }, (_, i) => host && i === 0);
  let state = null, started = false, rev = 0, seat = host ? 0 : null, pair = null, peer = null, pending = null, heartbeat = null;
  let nextBlockedUntil = 0;
  let turnAt = 0, turnRemaining = 0, turnTimer = null;
  let leaving = false, ended = false, lastChatAt = 0, leaveTimer = null;
  let lastSeen = Date.now();
  const invitations = new Set();
  const peers = new Map(); // seat -> { id, pair, lastSeen }
  const tokens = [];
  const challenges = new Map(); // transport peer id -> one-use host challenge
  const storageKey = `${PREFIX}:${role}:${code}`;
  const connected = () => Array.from({ length: MAX_SEATS }, (_, i) => i === 0 ? host && !ended : !!peers.get(i));
  const emit = (next, view = currentView, message) => {
    if (closed) return;
    status = next;
    callback({ status: next, seat, profiles: clone(currentProfiles), connected: clone(host ? connected() : currentConnected), settings: tableSettings ? clone(tableSettings) : null,
      view: view ? clone(view) : null, turnAt, turnRemaining: host && turnAt ? Math.max(0, turnAt - Date.now()) : turnRemaining,
      ...(message ? { message } : {}), ...(nextBlockedUntil ? { nextAt: nextBlockedUntil } : {}) });
  };
  const save = (quiet = false) => {
    try {
      const value = host ? { state, started, rev, profiles: currentProfiles, settings: tableSettings, tokens, nextBlockedUntil, turnAt, turnRemaining }
        : { seat, pair, rev, view: currentView, profiles: currentProfiles, settings: tableSettings, started, turnAt, turnRemaining };
      storage.setItem(storageKey, JSON.stringify(value)); return true;
    } catch { if (!quiet) emit('error'); return false; }
  };
  const send = (type, data, target) => { if (!closed && room && typeof target === 'string') room.send(type, data, target); };
  const viewForSeat = target => {
    if (!state || !validState(state)) return null;
    try { const view = viewFor(state, target); return validViewSnapshot(view, target) ? view : null; } catch { return null; }
  };
  const boardFor = target => {
    const view = viewForSeat(target);
    return view ? { rev, view, profiles: currentProfiles, settings: tableSettings, connected: connected(), started,
      turnAt, turnRemaining: turnAt ? Math.max(0, turnAt - Date.now()) : turnRemaining,
      ...(nextBlockedUntil ? { nextAt: nextBlockedUntil } : {}) } : null;
  };
  const sendBoard = target => { const record = peers.get(target); const board = record && boardFor(target); if (board) send('board', board, record.id); };
  const clearTurnTimer = () => { if (turnTimer) clearTimeout(turnTimer); turnTimer = null; };
  const timerRemaining = () => turnAt ? Math.max(0, turnAt - Date.now()) : turnRemaining;
  const timerData = () => ({ turnAt, turnRemaining: timerRemaining() });
  const scheduleTurn = () => {
    clearTurnTimer();
    if (!host || closed || ended || !state || state.street === 'result' || connected().filter(Boolean).length < 2 || !turnAt) return;
    const waitFor = Math.max(0, turnAt - Date.now());
    turnTimer = setTimeout(() => {
      turnTimer = null;
      if (turnAt && Date.now() < turnAt) { scheduleTurn(); return; }
      turnAt = 0; turnRemaining = 0;
      if (!state || state.street === 'result' || connected().filter(Boolean).length < 2 || state.actor === null) return;
      const info = legal(state, state.actor);
      const next = applyAction(info?.check ? { type: 'check' } : { type: 'fold' }, state.actor);
      if (next) commit(next);
    }, waitFor);
  };
  const pauseTurn = () => {
    if (!host || !turnAt) return;
    turnRemaining = Math.min(MAX_TIMER_MS, timerRemaining());
    turnAt = 0;
    clearTurnTimer();
    save();
  };
  const resumeTurn = () => {
    if (!host || !state || state.street === 'result' || connected().filter(Boolean).length < 2 || turnAt) return;
    turnAt = Date.now() + Math.min(MAX_TIMER_MS, Math.max(1, turnRemaining));
    scheduleTurn();
    save();
  };
  const configureTurn = (previous, next, initial = false) => {
    clearTurnTimer();
    turnAt = 0;
    if (!next || next.street === 'result' || connected().filter(Boolean).length < 2) {
      turnRemaining = 0;
      return;
    }
    const duration = TURN_MS + (initial || previous?.hand !== next.hand ? PREFLOP_GRACE_MS
      : previous.street !== next.street ? STREET_GRACE_MS : 0);
    turnRemaining = duration;
    turnAt = Date.now() + duration;
    scheduleTurn();
  };
  const updateTurnAvailability = () => {
    if (!host || !state || state.street === 'result') return;
    if (connected().filter(Boolean).length < 2) pauseTurn();
    else resumeTurn();
  };
  const sendLobby = target => {
    const record = peers.get(target); if (!record) return;
    hmac(record.pair, 'lobby', target, rev, net.selfId, record.id).then(mac => send('lobby', {
      rev, profiles: currentProfiles, settings: tableSettings, connected: connected(), started, ...timerData(), ...(nextBlockedUntil ? { nextAt: nextBlockedUntil } : {}), mac,
    }, record.id)).catch(() => {});
  };
  const broadcastLobby = () => peers.forEach((_, target) => sendLobby(target));
  const broadcast = () => { peers.forEach((_, target) => sendBoard(target)); currentView = host && state ? viewForSeat(0) : currentView; if (host) emit('connected', currentView); };
  const clearPending = () => { if (pending) clearTimeout(pending); pending = null; };
  const markDisconnected = id => {
    if (closed || ended) return;
    challenges.delete(id); invitations.delete(id);
    for (const [target, record] of peers) if (record.id === id) {
      peers.delete(target); if (host) {
        updateTurnAvailability();
        if (state) broadcast(); else broadcastLobby();
        emit(peers.size ? 'connected' : 'waiting', currentView);
      } else { clearPending(); if (leaveTimer) clearTimeout(leaveTimer); leaveTimer = null; leaving = false; peer = null; turnAt = 0; emit('disconnected'); } return;
    }
    if (!host && id === peer) { peer = null; currentConnected[0] = false; clearPending(); if (leaveTimer) clearTimeout(leaveTimer); leaveTimer = null; leaving = false; turnAt = 0; emit('disconnected'); }
  };
  const lobbyAvailable = () => !started && peers.size < MAX_SEATS - 1;

  const applyAction = (action, actor) => {
    if (!state || !validActionShape(action) || !peers.size) return null;
    if (action.type === 'next') {
      if (state.street !== 'result') return null;
      try { const next = play(state, action); return validState(next) ? next : null; } catch { return null; }
    }
    if (action.type === 'show' || action.type === 'muck') {
      if (state.street !== 'result' || !state.result || uncontestedWinner(state.result) !== actor || action.seat !== actor) return null;
    } else if (action.type === 'skip') {
      if (actor===0 || actor===null || state.actor !== actor || peers.has(actor)) return null;
      action = { type: legal(state,actor)?.check ? 'check' : 'fold' };
    } else {
      if (state.actor !== actor || ['start', 'next'].includes(action.type)) return null;
      const info = legal(state, actor); if (!info) return null;
      if (action.type === 'raise' && (!info.raise || action.to < info.min || action.to > info.max)) return null;
      if (action.type === 'fold' && !info.fold || action.type === 'check' && !info.check || action.type === 'call' && !info.call || action.type === 'allin' && !info.allin) return null;
    }
    try { const next = play(state, action); return validState(next) ? next : null; } catch { return null; }
  };
  const allowReveal = () => {
    const winner = uncontestedWinner(state.result);
    nextBlockedUntil = winner !== null && winner !== 0 ? Date.now() + 6000 : 0;
  };
  const commit = next => {
    const previous = state;
    state = next;
    allowReveal();
    configureTurn(previous, state);
    rev += 1; if (!revision(rev) || !save()) return false; broadcast(); return true;
  };
  const startGame = () => {
    if (!host || started || !peers.size || peers.size >= MAX_SEATS) return false;
    // A guest who left the waiting room doesn't keep the table hostage.
    // Compact before the deal. In-play seat indices never change.
    const seated = [...peers].sort((a,b) => a[0]-b[0]);
    const players = [currentProfiles[0], ...seated.map(([i])=>currentProfiles[i])];
    const next = newGame(players,tableSettings);
    if (!validState(next))return false;
    const compact = players.length!==currentProfiles.length;
    if(compact){
      currentProfiles=players;
      peers.clear();tokens.length=0;
      seated.forEach(([,record],i)=>{peers.set(i+1,record);tokens[i+1]=record.pair});
    }
    state=next;started=true;rev++;
    configureTurn(null, state, true);
    if(!save())return false;
    if(compact){
      peers.forEach((record,i)=>sendWelcome(i,record.id));
      currentView=viewForSeat(0);emit('connected',currentView);
    }else broadcast();
    return true;
  };

  const submit = action => {
    if (closed || leaving || ended || !validActionShape(action)) return false;
    if (host) {
      if (action.type === 'start') return startGame();
      if (action.type === 'next' && (!state || state.street !== 'result' || Date.now() < nextBlockedUntil || connected().filter(Boolean).length < 2)) return false;
      const actor = action.type === 'skip' ? state?.actor : 0;
      const next = applyAction(action, actor); if (!next) return false;
      return commit(next);
    }
    if (status !== 'connected' || !peer || seat === null || !currentView) return false;
    if (['start', 'next', 'skip'].includes(action.type)) return false;
    if (action.type === 'show' || action.type === 'muck') { if (uncontestedWinner(currentView.result) !== seat || action.seat !== seat) return false; }
    else {
      const info = currentView.legal; if (currentView.actor !== seat || !info) return false;
      if (action.type === 'fold' && !info.fold || action.type === 'check' && !info.check || action.type === 'call' && !info.call || action.type === 'allin' && !info.allin) return false;
      if (action.type === 'raise' && (!info.raise || action.to < info.min || action.to > info.max)) return false;
    }
    if (pending) return false;
    pending = setTimeout(() => { pending = null; send('sync', { rev }, peer); }, 4700);
    const version=rev,order=clone(action),destination=peer;
    hmac(pair,'order',seat,version,order,destination,net.selfId).then(mac=>{
      if (!closed && peer===destination && version===rev) send('order',{ seat,rev:version,action:order,mac },peer);
    }).catch(clearPending);
    return true;
  };

  const validChatIndex = value => validInt(value, 0, 11);
  const relayChat = (fromSeat, index) => {
    chatCallback({ seat: fromSeat, index });
    peers.forEach((record) => {
      hmac(record.pair, 'chat-relay', fromSeat, index, net.selfId, record.id).then(mac => {
        send('chat', { seat: fromSeat, index, mac }, record.id);
      }).catch(() => {});
    });
  };
  const chat = index => {
    if (closed || ended || leaving || !validChatIndex(index) || Date.now() - lastChatAt < CHAT_INTERVAL_MS) return false;
    if (host) { lastChatAt = Date.now(); relayChat(0, index); return true; }
    if (status !== 'connected' || !peer || seat === null || !pair) return false;
    const destination = peer, sender = seat;
    lastChatAt = Date.now();
    hmac(pair, 'chat', sender, index, destination, net.selfId).then(mac => {
      if (!closed && !leaving && peer === destination && seat === sender) send('chat', { seat: sender, index, mac }, destination);
    }).catch(() => { lastChatAt = 0; });
    return true;
  };

  const leaveReject = async (record, target, from) => {
    if (!record) return;
    try {
      const mac = await hmac(record.pair, 'leave-reject', target, rev, net.selfId, from);
      send('leave-reject', { seat: target, rev, mac }, from);
    } catch {}
  };
  const hostProcessLeave = async (data, from) => {
    if (!host || ended || leaving || !validRoomData(data) || !hasPeer(room, from)) return;
    const found = [...peers.entries()].find(([, record]) => record.id === from);
    if (!found) return;
    const [target, record] = found;
    if (record.departing || data.seat !== target || !revision(data.rev) || data.rev !== rev || typeof data.mac !== 'string') {
      leaveReject(record, target, from); return;
    }
    record.departing = true;
    const expected = await hmac(record.pair, 'leave', target, rev, net.selfId, from);
    if (!sameToken(expected, data.mac) || peers.get(target) !== record || closed || ended || leaving || data.rev !== rev) { record.departing = false; leaveReject(record, target, from); return; }
    const previous = state;
    const profileBefore = currentProfiles[target], deadline = turnAt, remaining = timerRemaining(), revealAt = nextBlockedUntil;
    let next = state;
    if (state && started) {
      try { next = forfeit(state, target); } catch { next = null; }
      if (!next || !validState(next)) { record.departing = false; leaveReject(record, target, from); return; }
      state = next;
      if (previous.actor !== state.actor || previous.street !== state.street) configureTurn(previous, state);
      if (!previous.result && state.result) allowReveal();
    }
    peers.delete(target);
    tokens[target] = null;
    if (!started) currentProfiles[target] = null;
    rev += 1;
    if (!peers.size && turnAt) {
      turnRemaining = timerRemaining(); turnAt = 0; clearTurnTimer();
    }
    if (!save(true)) {
      // Departures revoke the pairing key and move chips together. A failed
      // write must leave the old seat, deadline, and hand available to retry.
      state = previous; rev -= 1; currentProfiles[target] = profileBefore;
      record.departing = false; peers.set(target, record); tokens[target] = record.pair;
      turnAt = deadline; turnRemaining = remaining; nextBlockedUntil = revealAt; scheduleTurn();
      leaveReject(record, target, from); return;
    }
    const leftView = state ? viewForSeat(target) : null;
    const payload = { seat: target, rev, view: leftView, profiles: currentProfiles, settings: tableSettings,
      connected: connected(), started, ...timerData(), ...(nextBlockedUntil ? { nextAt: nextBlockedUntil } : {}) };
    try { payload.mac = await hmac(record.pair, 'left', target, rev, net.selfId, from); } catch { return; }
    send('left', payload, from);
    if (state) broadcast(); else broadcastLobby();
    emit(peers.size ? 'connected' : 'waiting', currentView);
  };
  const settleForEnd = initial => {
    let next = initial, guard = 0;
    while (next && next.street !== 'result' && guard < MAX_SEATS * 12) {
      const info = legal(next, next.actor);
      const action = info?.check ? { type: 'check' } : { type: 'fold' };
      const applied = play(next, action);
      if (!applied || !validState(applied)) break;
      next = applied; guard += 1;
    }
    return next;
  };
  const hostLeave = async () => {
    if (closed || ended || leaving) return;
    leaving = true;
    clearTurnTimer();
    const previous = state;
    let next = state;
    if (state && started) {
      try { next = forfeit(state, 0); } catch { next = null; }
      if (next && validState(next)) next = settleForEnd(next);
      if (next && validState(next)) { state = next; configureTurn(previous, state); rev += 1; }
    }
    ended = true;
    try { storage.removeItem(storageKey); } catch {}
    const records = [...peers.entries()];
    const finalRev = rev;
    await Promise.all(records.map(async ([target, record]) => {
      try {
        const data = { seat: target, rev: finalRev, view: state ? viewForSeat(target) : null, profiles: currentProfiles,
          settings: tableSettings, connected: connected(), started, ...timerData(), ...(nextBlockedUntil ? { nextAt: nextBlockedUntil } : {}) };
        data.mac = await hmac(record.pair, 'ended', target, finalRev, net.selfId, record.id);
        send('ended', data, record.id);
      } catch {}
    }));
    if (closed) return;
    leaving = false;
    emit('ended', state ? viewForSeat(0) : null);
    closed = true; clearPending(); clearInterval(heartbeat); clearTurnTimer(); room?.leave();
  };
  const leave = () => {
    if (closed || ended || leaving) return false;
    if (host) { hostLeave(); return true; }
    if (status !== 'connected' || !peer || seat === null || !pair) return false;
    leaving = true;
    const destination = peer, target = seat, version = rev;
    leaveTimer = setTimeout(() => {
      if (!closed && leaving && peer === destination) { leaving = false; emit('connected', currentView, 'Leave request timed out. Try again.'); }
      leaveTimer = null;
    }, 5000);
    hmac(pair, 'leave', target, version, destination, net.selfId).then(mac => {
      if (!closed && leaving && peer === destination && seat === target) send('leave', { seat: target, rev: version, mac }, destination);
    }).catch(() => { if (leaveTimer) clearTimeout(leaveTimer); leaveTimer = null; leaving = false; emit('error', currentView, 'Unable to leave table'); });
    return true;
  };

  const sendWelcome = async (targetSeat, target) => {
    const record = peers.get(targetSeat); if (!record) return;
    const board = boardFor(targetSeat);
    send('welcome', { seat: targetSeat, pair: record.pair, rev, profiles: currentProfiles, settings: tableSettings,
      connected: connected(), started, view: board?.view ?? null, ...timerData(), ...(nextBlockedUntil ? { nextAt: nextBlockedUntil } : {}), mac: await hmac(record.pair, 'welcome', targetSeat, rev, net.selfId, target) }, target);
  };

  const hostAccept = async (data, from) => {
    if (!host || !validRoomData(data) || typeof from !== 'string' || !hasPeer(room, from)) return;
    if (data.seat === undefined) {
      if (!lobbyAvailable()) { send('full', {}, from); return; }
      const incoming = profile(data.profile);
      if (!incoming || (data.settings !== undefined && data.settings !== null && !validSettings(data.settings))) { send('error', {}, from); return; }
      const existing = [...peers.entries()].find(([, record]) => record.id === from);
      if (existing) { sendWelcome(existing[0], from); return; }
      const target = [1,2,3,4,5].find(index=>!peers.has(index)&&!currentProfiles[index]) ??
        [1,2,3,4,5].find(index=>!peers.has(index));
      if (target === undefined) { send('full', {}, from); return; }
      const secret=createCode(); tokens[target]=secret;
      if(currentProfiles.some(p=>p?.name===incoming.name))incoming.name=incoming.name.slice(0,13)+' #'+(target+1);
      currentProfiles[target] = incoming; peers.set(target, { id: from, pair: secret, lastSeen: Date.now() }); save();
      await sendWelcome(target, from); broadcastLobby(); emit('connected', currentView); return;
    }
    const target = data.seat, record = peers.get(target);
    if (!record || record.id !== from || typeof data.mac !== 'string') return;
    const expected = await hmac(record.pair, 'accept', target, rev, net.selfId, from); if (!sameToken(expected, data.mac)) return;
    sendBoard(target);
  };

  const hostRejoin = async (data, from) => {
    if (!host || !validRoomData(data) || !validInt(data.seat, 1, MAX_SEATS - 1) || typeof data.mac !== 'string' || !hasPeer(room, from)) return;
    const target = data.seat, secret = tokens[target], challenge = challenges.get(from); if (!secret || !challenge) return;
    const expected = await hmac(secret, 'rejoin', target, challenge, net.selfId, from); if (!sameToken(expected, data.mac)) return;
    challenges.delete(from);
    if(closed || tokens[target]!==secret || !hasPeer(room,from))return;
    peers.set(target, { id: from, pair: secret, lastSeen: Date.now() });
    resumeTurn();
    await sendWelcome(target,from);
    if(state)broadcast();else {broadcastLobby();emit('connected',currentView)}
  };

  const receiveChat = async (data, from) => {
    if (host || from !== peer || !validRoomData(data) || !validChatIndex(data.index)
      || !validInt(data.seat, 0, MAX_SEATS - 1) || typeof data.mac !== 'string') return;
    const expected = await hmac(pair, 'chat-relay', data.seat, data.index, from, net.selfId);
    if (!sameToken(expected, data.mac) || closed || from !== peer) return;
    chatCallback({ seat: data.seat, index: data.index });
  };
  const finishGuestStatus = async (next, data, from) => {
    if (host || from !== peer || !validRoomData(data) || data.seat !== seat || !revision(data.rev)
      || data.rev < rev || !Array.isArray(data.profiles) || data.profiles.length > MAX_SEATS
      || data.profiles.some(item => item !== null && !validProfile(item)) || !validSettings(data.settings)
      || !Array.isArray(data.connected) || data.connected.length !== MAX_SEATS
      || data.connected.some(item => typeof item !== 'boolean') || typeof data.mac !== 'string'
      || (data.view !== null && !validViewSnapshot(data.view, seat))) return;
    const origin = peer;
    const expected = await hmac(pair, next, seat, data.rev, from, net.selfId);
    if (!sameToken(expected, data.mac) || closed || (peer && peer !== origin) || data.rev < rev) return;
    currentProfiles = data.profiles.map(item => item && profile(item));
    tableSettings = settings(data.settings); currentConnected = data.connected.slice(); started = data.started === true;
    rev = data.rev; currentView = data.view;
    turnRemaining = validInt(data.turnRemaining, 0, MAX_TIMER_MS) ? data.turnRemaining : 0;
    turnAt = turnRemaining ? Date.now() + turnRemaining : 0;
    clearPending(); if (leaveTimer) clearTimeout(leaveTimer); leaveTimer = null;
    try { storage.removeItem(storageKey); } catch {}
    leaving = false;
    emit(next, currentView);
    ended = next === 'ended'; closed = true;
    clearInterval(heartbeat); clearTurnTimer(); room?.leave();
  };
  const receiveLeaveReject = async (data, from) => {
    if (host || from !== peer || !validRoomData(data) || data.seat !== seat || !revision(data.rev) || typeof data.mac !== 'string') return;
    const expected = await hmac(pair, 'leave-reject', seat, data.rev, from, net.selfId);
    if (!sameToken(expected, data.mac) || closed || from !== peer) return;
    if (leaveTimer) clearTimeout(leaveTimer); leaveTimer = null; leaving = false; send('sync', { rev }, peer); emit('connected', currentView, 'The hand changed. Confirm again to leave.');
  };

  const guestWelcome = async (data, from) => {
    if (peer && from!==peer || pair && (!sameToken(pair,data.pair) || data.rev<rev || started && data.seat!==seat))return;
    if(!pair&&!invitations.has(from))return;
    if (host || !validRoomData(data) || !validInt(data.seat, 1, MAX_SEATS - 1) || !token(data.pair) || !revision(data.rev) || !hasPeer(room, from)) return;
    if (!Array.isArray(data.profiles) || data.profiles.length > MAX_SEATS || data.profiles.some(item => item !== null && !validProfile(item)) || !validSettings(data.settings)
      || !Array.isArray(data.connected) || data.connected.length !== MAX_SEATS || data.connected.some(item => typeof item !== 'boolean')) return;
    if (data.view !== null && !validViewSnapshot(data.view, data.seat)) return;
    if ((data.turnAt !== undefined && !validInt(data.turnAt, 0, Number.MAX_SAFE_INTEGER))
      || (data.turnRemaining !== undefined && !validInt(data.turnRemaining, 0, MAX_TIMER_MS))) return;
    const expected = await hmac(data.pair, 'welcome', data.seat, data.rev, from, net.selfId); if (!sameToken(expected, data.mac)) return;
    if(closed || (peer && from!==peer) || (pair && !sameToken(pair,data.pair)) || data.rev<rev)return;
    seat = data.seat; pair = data.pair; peer = from; invitations.clear(); rev = data.rev; currentProfiles = data.profiles.map(item => item && profile(item));
    currentConnected = data.connected.slice();
    tableSettings = settings(data.settings); started = data.started === true; nextBlockedUntil = validInt(data.nextAt, 0, Number.MAX_SAFE_INTEGER) ? data.nextAt : 0;
    turnRemaining = validInt(data.turnRemaining, 0, MAX_TIMER_MS) ? data.turnRemaining : 0;
    turnAt = turnRemaining ? Date.now() + turnRemaining : 0;
    currentView = data.view; if (!save()) return;
    const mac = await hmac(pair, 'accept', seat, rev, peer, net.selfId); send('accept', { seat, mac }, peer);
    clearPending(); lastSeen = Date.now(); emit('connected', currentView);
  };

  const receiveBoard = data => {
    if (host || !validRoomData(data) || !revision(data.rev) || data.rev < rev || !Array.isArray(data.profiles)
      || data.profiles.length > MAX_SEATS || data.profiles.some(item => item !== null && !validProfile(item)) || !validSettings(data.settings) || !Array.isArray(data.connected)
      || data.connected.length !== MAX_SEATS || data.connected.some(item => typeof item !== 'boolean') || !validViewSnapshot(data.view, seat)
      || (data.turnAt !== undefined && !validInt(data.turnAt, 0, Number.MAX_SAFE_INTEGER))
      || (data.turnRemaining !== undefined && !validInt(data.turnRemaining, 0, MAX_TIMER_MS))) return;
    // Full, seat-targeted snapshots can bridge missed revisions on reconnect.
    currentView = data.view; rev = data.rev; currentProfiles = data.profiles.map(item => item && profile(item)); tableSettings = settings(data.settings); started = data.started === true;
    currentConnected = data.connected.slice(); nextBlockedUntil = validInt(data.nextAt, 0, Number.MAX_SAFE_INTEGER) ? data.nextAt : 0;
    turnRemaining = validInt(data.turnRemaining, 0, MAX_TIMER_MS) ? data.turnRemaining : 0;
    turnAt = turnRemaining ? Date.now() + turnRemaining : 0;
    clearPending(); if (save()) emit('connected', currentView);
  };
  const receiveLobby = async (data, from) => {
    if (host || started || from !== peer || !validRoomData(data) || !revision(data.rev) || data.rev < rev || !Array.isArray(data.profiles)
      || data.profiles.length > MAX_SEATS || data.profiles.some(item => item !== null && !validProfile(item)) || !validSettings(data.settings)
      || !Array.isArray(data.connected) || data.connected.length !== MAX_SEATS || data.connected.some(item => typeof item !== 'boolean') || typeof data.mac !== 'string'
      || (data.turnAt !== undefined && !validInt(data.turnAt, 0, Number.MAX_SAFE_INTEGER))
      || (data.turnRemaining !== undefined && !validInt(data.turnRemaining, 0, MAX_TIMER_MS))) return;
    const expected = await hmac(pair, 'lobby', seat, data.rev, from, net.selfId); if (!sameToken(expected, data.mac) || started || closed || data.rev<rev || from!==peer) return;
    currentProfiles = data.profiles.map(item => item && profile(item)); tableSettings = settings(data.settings); currentConnected = data.connected.slice(); started = data.started === true;
    nextBlockedUntil = validInt(data.nextAt, 0, Number.MAX_SAFE_INTEGER) ? data.nextAt : 0;
    if (save()) emit('connected', currentView);
  };

  const message = (type, data, from) => {
    if (closed || ended || typeof from !== 'string' || !validRoomData(data)) return;
    if (type === 'probe' && host) {
      if (lobbyAvailable() || tokens.some(Boolean) || [...peers.values()].some(record => record.id === from)) {
        const challenge = createCode(); challenges.set(from, challenge); send('offer', { challenge }, from);
      }
      else send('full', {}, from);
      return;
    }
    if (type === 'offer' && !host && !peer && status !== 'full') {
      if (!token(data.challenge)) return;
      invitations.add(from);
      if (seat !== null && pair) hmac(pair, 'rejoin', seat, data.challenge, from, net.selfId).then(mac => send('rejoin', { seat, mac }, from)).catch(() => {});
      else if (givenProfile) send('knock', { profile: givenProfile, settings: givenSettings }, from);
      else emit('error', null, 'Profile required');
      return;
    }
    if (type === 'knock' && host) { hostAccept(data, from); return; }
    if (type === 'rejoin' && host) { hostRejoin(data, from); return; }
    if (type === 'welcome' && !host) { guestWelcome(data, from); return; }
    if (type === 'accept' && host) { hostAccept(data, from); return; }
    if (type === 'full' && !host && !peer) { emit('full', null); return; }
    if (from !== peer && !(host && [...peers.values()].some(record => record.id === from))) return;
    if (type === 'bye') { markDisconnected(from); return; }
    if (type === 'leave' && host) { hostProcessLeave(data, from); return; }
    if (type === 'left' && !host) { finishGuestStatus('left', data, from); return; }
    if (type === 'ended' && !host) { finishGuestStatus('ended', data, from); return; }
    if (type === 'leave-reject' && !host) { receiveLeaveReject(data, from); return; }
    if (type === 'chat') {
      if (host) {
        const found = [...peers.entries()].find(([, record]) => record.id === from);
        if (leaving || ended || !found || found[1].departing || !validChatIndex(data.index) || data.seat !== found[0] || typeof data.mac !== 'string'
          || Date.now() - (found[1].lastChatAt || 0) < CHAT_INTERVAL_MS) return;
        const [sender, record] = found;
        hmac(record.pair, 'chat', sender, data.index, net.selfId, from).then(expected => {
          if (closed || leaving || ended || peers.get(sender) !== record || !sameToken(expected, data.mac)) return;
          record.lastChatAt = Date.now(); relayChat(sender, data.index);
        }).catch(() => {});
      } else receiveChat(data, from);
      return;
    }
    if (type === 'sync' && host) { const found = [...peers.entries()].find(([, record]) => record.id === from); if (found) { found[1].lastSeen = Date.now(); sendBoard(found[0]); } return; }
    if (type === 'pulse') {
      lastSeen = Date.now();
      if (host) { const found = [...peers.values()].find(record => record.id === from); if (found) found.lastSeen = lastSeen; }
      else if (revision(data.rev) && data.rev > rev) send('sync', { rev }, peer);
      return;
    }
    if (type === 'order' && host) {
      const found = [...peers.entries()].find(([, record]) => record.id === from);
      if (leaving || ended || !found || found[1].departing || ['next','skip','start'].includes(data.action?.type) || !revision(data.rev) || data.rev !== rev || data.seat !== found[0] || !validActionShape(data.action) || typeof data.mac !== 'string') { if (found) sendBoard(found[0]); return; }
      const [actor, record] = found; record.lastSeen = Date.now();
      hmac(record.pair, 'order', actor, rev, data.action, net.selfId, from).then(expected => {
        if (closed || leaving || ended || !sameToken(expected,data.mac) || peers.get(actor)!==record || data.rev!==rev)return;
        const next = applyAction(data.action, actor); if (next) commit(next); else sendBoard(actor);
      }).catch(() => {});
      return;
    }
    if (type === 'board' && !host && from === peer) receiveBoard(data);
    if (type === 'lobby' && !host && from === peer) receiveLobby(data, from);
  };

  const knock = id => {
    if (closed || host || typeof id !== 'string' || status === 'full') return;
    send('probe', {}, id);
  };

  const close = () => {
    if (closed || ended) return;
    if (room) { if (host) peers.forEach(record => send('bye', {}, record.id)); else if (peer) send('bye', {}, peer); }
    closed = true; clearPending(); if (leaveTimer) clearTimeout(leaveTimer); leaveTimer = null; clearInterval(heartbeat); clearTurnTimer(); room?.leave();
  };

  const start = async () => {
    if (!token(code) || (role !== 'host' && role !== 'join') || !globalThis.crypto?.subtle) throw new Error('Invalid room');
    storage = storeFor(storageKey);
    let saved = null; try { const raw = storage.getItem(storageKey); saved = raw ? JSON.parse(raw) : null; } catch { throw new Error('Invalid save'); }
    if (saved !== null) {
      if (!isRecord(saved) || !revision(saved.rev) || !Array.isArray(saved.profiles) || saved.profiles.some(item => item !== null && !validProfile(item))) throw new Error('Invalid save');
      currentProfiles = saved.profiles.map(item => item && profile(item)); tableSettings = settings(saved.settings); if (!tableSettings) throw new Error('Invalid save');
      rev = saved.rev; started = saved.started === true;
      if (host) {
        if (saved.state !== null && !validState(saved.state)) throw new Error('Invalid save'); state = saved.state;
        if (!Array.isArray(saved.tokens) || saved.tokens.length > MAX_SEATS || saved.tokens.some(value => value !== undefined && value !== null && !token(value))) throw new Error('Invalid save');
        saved.tokens.forEach((value, index) => { tokens[index] = value; }); currentView = state ? viewForSeat(0) : null;
        nextBlockedUntil=validInt(saved.nextBlockedUntil,0,Number.MAX_SAFE_INTEGER)?saved.nextBlockedUntil:0;
        // Legacy rooms had no clock. Restore a paused interval or honor the
        // saved deadline even if it passed while the host was reloading.
        turnRemaining = validInt(saved.turnRemaining, 0, MAX_TIMER_MS) ? saved.turnRemaining : TURN_MS;
        if (validInt(saved.turnAt, 1, Number.MAX_SAFE_INTEGER)) turnRemaining = Math.max(0, Math.min(MAX_TIMER_MS, saved.turnAt - Date.now()));
        turnAt = 0;
      } else {
        if (!validInt(saved.seat, 1, MAX_SEATS - 1) || !token(saved.pair) || (saved.view !== null && !validViewSnapshot(saved.view, saved.seat))) throw new Error('Invalid save');
        seat = saved.seat; pair = saved.pair; currentView = saved.view;
        turnRemaining = validInt(saved.turnRemaining, 0, MAX_TIMER_MS) ? saved.turnRemaining : 0;
        turnAt = validInt(saved.turnAt, 0, Number.MAX_SAFE_INTEGER) && saved.turnAt > Date.now() ? saved.turnAt : 0;
      }
    } else if (host) {
      if (!givenProfile || !givenSettings) throw new Error('Profile required');
      currentProfiles = [givenProfile]; tableSettings = givenSettings; state = null; started = false; rev = 0; if (!save()) return;
    }
    emit(host ? (peers.size ? 'connected' : 'waiting') : (seat !== null ? 'disconnected' : 'waiting'), currentView);
    net = local && typeof local.join === 'function' ? local : await openTransport(local); if (closed) return;
    room = net.join(`${ROOM_PREFIX}${code}`, () => { if (!closed) emit('error'); }); room.onMessage(message); room.onJoin(id => { if (!host) knock(id); }); room.onLeave(markDisconnected);
    heartbeat = setInterval(() => {
      if (host) {
        for (const [target, record] of peers) { if (Date.now() - record.lastSeen > 30000) { markDisconnected(record.id); continue; } send('pulse', { rev }, record.id); }
      } else if (peer && Date.now() - lastSeen > 30000) markDisconnected(peer);
      if (!host && peer) send('pulse', { rev }, peer);
      else if (!host) { try { room.peers().forEach(knock); } catch {} }
    }, 5000);
    if (!host) { try { room.peers().forEach(knock); } catch {} }
  };
  start().catch(error => emit('error', null, error?.message === 'Profile required' ? 'Profile required' : 'Invalid room'));
  return { submit, chat, leave, close };
}
