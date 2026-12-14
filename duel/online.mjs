import { validDeck } from './cards.mjs';
import { openTransport } from '../chess/net.js';
import { isValid, legalActions, newGame, play, validView, viewFor } from './rules.mjs';

const CODE = /^[0-9a-f]{32}$/;
const MAX_REVISION = 1000000;
const MAX_MESSAGE_BYTES = 65536;
const PREFIX = 'sigil-duel:v1';

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const token = (value) => typeof value === 'string' && CODE.test(value);
const clone = (value) => structuredClone(value);
const isRevision = (value) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_REVISION;

function randomCode() {
  if (!globalThis.crypto || typeof globalThis.crypto.getRandomValues !== 'function') {
    throw new Error('Secure randomness is unavailable');
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function createCode() {
  return randomCode();
}

async function proof(pair, role, from, to) {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pair),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const message = new TextEncoder().encode(JSON.stringify([role, from, to]));
  const signature = await globalThis.crypto.subtle.sign('HMAC', key, message);
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function same(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, i) => same(item, b[i]));
  if (!isRecord(a) || !isRecord(b)) return false;
  const ak = Object.keys(a).sort();
  const bk = Object.keys(b).sort();
  return ak.length === bk.length && ak.every((key, i) => key === bk[i] && same(a[key], b[key]));
}

function safeDeck(deck) {
  return validDeck(deck) ? {main:[...deck.main], extra:[...deck.extra]} : null;
}

function validViewSnapshot(value, seat) {
  try {
    return isRecord(value) && JSON.stringify(value).length < MAX_MESSAGE_BYTES && validView(value, seat);
  } catch {
    return false;
  }
}

function validStateSnapshot(value) {
  try {
    return isValid(value) && JSON.stringify(value).length < MAX_MESSAGE_BYTES;
  } catch {
    return false;
  }
}

function actionIsLegal(state, action) {
  if (!isRecord(action)) return false;
  try {
    return legalActions(state).some((candidate) => same(candidate, action));
  } catch {
    return false;
  }
}

function viewActionIsLegal(view, action) {
  if (!isRecord(view) || !Array.isArray(view.actions) || !isRecord(action)) return false;
  return view.actions.some((candidate) => same(candidate, action));
}

function roomHasPeer(room, id) {
  try { return room.peers().includes(id); } catch { return true; }
}

export function connect({ role, code, deck, local, onUpdate }) {
  const host = role === 'host';
  const callback = typeof onUpdate === 'function' ? onUpdate : () => {};
  let room = null;
  let net = null;
  let storage = null;
  let state = null;
  let currentView = null;
  let pair = null;
  let peer = null;
  let candidate = null;
  let revision = 0;
  let status = 'waiting';
  let pending = null;
  let heartbeat = null;
  let lastSeen = 0;
  let closed = false;
  let hostDeck = safeDeck(deck);
  const storageKey = `${PREFIX}:${host ? 'host' : 'join'}:${code}`;

  const emit = (next, view = currentView) => {
    if (closed) return;
    status = next;
    callback({ status: next, view: view ? clone(view) : null });
  };

  const save = () => {
    if (!storage) return false;
    try {
      storage.setItem(storageKey, JSON.stringify({
        state: host ? state : null,
        view: host ? null : currentView,
        rev: revision,
        pair,
        deck: host ? hostDeck : null,
      }));
      return true;
    } catch {
      emit('error');
      return false;
    }
  };

  const send = (type, data, target = peer) => {
    if (!closed && room && target) room.send(type, data, target);
  };

  const clearPending = () => {
    clearTimeout(pending);
    pending = null;
  };

  const hostView = () => {
    if (!state || !validStateSnapshot(state)) return null;
    try {
      const view = viewFor(state, 0);
      return validViewSnapshot(view, 0) ? view : null;
    } catch {
      return null;
    }
  };

  const remoteView = () => {
    if (!state || !validStateSnapshot(state)) return null;
    try {
      const view = viewFor(state, 1);
      return validViewSnapshot(view, 1) ? view : null;
    } catch {
      return null;
    }
  };

  const board = () => {
    if (!host || !state || !peer) return;
    const view = remoteView();
    if (!view) return emit('error');
    send('board', { rev: revision, view, sync: true });
  };

  const setState = (next) => {
    if (!validStateSnapshot(next)) return false;
    state = next;
    revision += 1;
    if (!isRevision(revision) || !save()) return false;
    const view = hostView();
    const remote = remoteView();
    if (!view || !remote) return false;
    currentView = view;
    send('board', { rev: revision, view: remote });
    emit('connected', view);
    return true;
  };

  const apply = (action, remote) => {
    if (!state || state.phase === 'over' || state.actor !== (remote ? 1 : 0)) return null;
    if (!actionIsLegal(state, action)) return null;
    let next;
    try { next = play(state, action); } catch { return null; }
    return validStateSnapshot(next) ? next : null;
  };

  const submit = (action) => {
    if (closed || status !== 'connected' || !peer || pending) return false;
    if (host) {
      const next = apply(action, false);
      return next ? setState(next) : false;
    }
    if (!currentView || currentView.actor !== 1 || !viewActionIsLegal(currentView, action)) return false;
    // A view's action list is authoritative for the local seat, but do not let
    // a caller mutate the object retained by a transport implementation.
    const order = clone(action);
    pending = setTimeout(() => {
      pending = null;
      send('sync', {});
    }, 4700);
    send('order', { rev: revision, action: order });
    return true;
  };

  const left = (id) => {
    if (closed || (id !== peer && id !== candidate)) return;
    if (id === candidate) candidate = null;
    if (id !== peer) return;
    peer = null;
    clearPending();
    emit('disconnected');
  };

  const sendKnock = async (id) => {
    if (closed || host || status === 'full' || typeof id !== 'string') return;
    if (peer || (!pair && candidate && candidate !== id)) return;
    // Discover the host before sharing a deck. A late invitee must never
    // receive a seated player's deck via the mesh's peer-join event.
    if (!pair && !candidate) { send('probe', {}, id); return; }
    // Only the first exchange includes a deck. On reconnect the proof is
    // bound to both peer IDs, so check every peer until the host proves its seat.
    const signature = pair ? await proof(pair, 'join', net.selfId, id) : null;
    if (closed || peer || (!pair && candidate !== id) || !roomHasPeer(room, id)) return;
    send('knock', { signature, deck: pair ? null : safeDeck(deck) }, id);
  };

  const welcome = async (data, from) => {
    if (closed || !host || !isRecord(data) || typeof from !== 'string') return;
    if (peer && peer !== from && !pair) {
      send('full', {}, from);
      return;
    }
    if (pair) {
      if (data.signature !== await proof(pair, 'join', from, net.selfId)) {
        send('full', {}, from);
        return;
      }
    } else {
      if (data.signature !== null) return;
      const guestDeck = safeDeck(data.deck);
      if (!guestDeck || !hostDeck) {
        send('error', {}, from);
        return;
      }
      let next;
      try { next = newGame(hostDeck, guestDeck, crypto.getRandomValues(new Uint32Array(1))[0]); } catch { next = null; }
      if (!validStateSnapshot(next)) {
        send('error', {}, from);
        return;
      }
      state = next;
      revision = 0;
      pair = createCode();
      if (!save()) return;
    }
    if (!roomHasPeer(room, from)) return;
    peer = from;
    candidate = null;
    lastSeen = Date.now();
    const view = hostView();
    const remote = remoteView();
    if (!view || !remote) return emit('error');
    currentView = view;
    send('welcome', {
      pair: pair && data.signature === null ? pair : null,
      signature: data.signature === null ? null : await proof(pair, 'host', net.selfId, from),
      rev: revision,
      view: remote,
    }, from);
    emit('connected', view);
  };

  const join = async (data, from) => {
    if (closed || host || (candidate!==from && !pair) || !isRecord(data) || !isRevision(data.rev)
      || !validViewSnapshot(data.view, 1) || data.rev < revision) return;
    if (pair) {
      if (data.signature !== await proof(pair, 'host', from, net.selfId)) return;
    } else {
      if (!token(data.pair)) return;
      pair = data.pair;
    }
    if (!roomHasPeer(room, from) || data.rev < revision) return;
    peer = from;
    candidate = null;
    lastSeen = Date.now();
    currentView = data.view;
    revision = data.rev;
    clearPending();
    if (save()) emit('connected', currentView);
  };

  const receiveBoard = (data) => {
    if (!isRecord(data) || !isRevision(data.rev) || !validViewSnapshot(data.view, 1)) return;
    if (data.rev < revision || (data.rev === revision && data.sync !== true)) return;
    if (data.sync !== true && data.rev !== revision + 1) {
      send('sync', {});
      return;
    }
    currentView = data.view;
    revision = data.rev;
    clearPending();
    if (save()) emit('connected', currentView);
  };

  const message = (type, data, from) => {
    if (closed || typeof from !== 'string' || !isRecord(data)) return;
    if (type === 'probe' && host) {
      send(pair ? 'full' : 'offer', {}, from);
      return;
    }
    if (type === 'offer' && !host && !pair && !peer && !candidate && status==='waiting') {
      candidate=from;
      sendKnock(from);
      return;
    }
    if (type === 'knock') { welcome(data, from); return; }
    if (type === 'welcome') { join(data, from); return; }
    if (type === 'full' && !host && !peer && !pair) { candidate = null; emit('full', null); return; }
    if (type === 'error' && !host && (!peer || from === peer)) { emit('error'); return; }
    if (from !== peer || status !== 'connected') return;
    lastSeen = Date.now();
    if (type === 'bye') { left(from); return; }
    if (type === 'sync' && host) { board(); return; }
    if (type === 'order' && host) {
      if (data.rev !== revision) { board(); return; }
      const next = apply(data.action, true);
      if (!next) { board(); return; }
      setState(next);
      return;
    }
    if (type === 'board' && !host) { receiveBoard(data); return; }
    if (type === 'pulse' && !host && isRevision(data.rev) && data.rev > revision) send('sync', {});
  };

  const close = () => {
    if (closed) return;
    send('bye', {});
    closed = true;
    clearPending();
    clearInterval(heartbeat);
    room?.leave();
  };

  async function start() {
    if (!token(code) || (role !== 'host' && role !== 'join') || !globalThis.crypto?.subtle) throw Error('Invalid room');
    storage = globalThis.sessionStorage;
    const savedRaw = storage?.getItem(storageKey);
    const saved = savedRaw ? JSON.parse(savedRaw) : null;
    if (saved) {
      if (!isRecord(saved) || !isRevision(saved.rev) || (saved.pair !== null && !token(saved.pair))) throw Error('Invalid save');
      if (host) {
        if (saved.state !== null && !validStateSnapshot(saved.state)) throw Error('Invalid save');
        state = saved.state;
        revision = saved.rev;
        pair = saved.pair;
        hostDeck = safeDeck(saved.deck) || hostDeck;
        currentView = hostView();
      } else {
        if (saved.view !== null && !validViewSnapshot(saved.view, 1)) throw Error('Invalid save');
        currentView = saved.view;
        revision = saved.rev;
        pair = saved.pair;
      }
    } else if (host) {
      // Host state cannot exist until the guest has selected a deck.
      if (!hostDeck) throw Error('Missing host deck');
      revision = 0;
      pair = null;
      state = null;
      currentView = null;
      if (!save()) return;
    }
    emit(pair ? 'disconnected' : 'waiting', currentView);
    net = local && typeof local.join === 'function' ? local : await openTransport(local);
    if (closed) return;
    room = net.join(`sigil-duel-v1-${code}`, (error) => { if (!closed) emit('error'); });
    room.onMessage(message);
    room.onJoin((id) => { if (!host) sendKnock(id); });
    room.onLeave(left);
    heartbeat = setInterval(() => {
      if (peer && Date.now() - lastSeen > 30000) left(peer);
      if (peer) send('pulse', { rev: revision });
      else if (!host && status !== 'error' && status !== 'full') {
        try {
          const ids = room.peers();
          if (!pair && candidate) sendKnock(candidate);
          else ids.forEach(sendKnock);
        } catch {}
      }
    }, 5000);
  }

  start().catch(() => emit('error'));
  return { submit, close };
}
