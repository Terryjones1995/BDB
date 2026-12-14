import { openTransport } from '../chess/net.js';

// The invite is only a discovery key.  A host gives the first guest a second,
// direct-channel key so a later tab can prove that it owns the same seat.
const TOKEN = /^[0-9a-f]{32}$/;
const token = (value) => typeof value === 'string' && TOKEN.test(value);
const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

export const createCode = () => hex(crypto.getRandomValues(new Uint8Array(16)));

async function proof(pair, role, from, to) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pair),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const message = encoder.encode(JSON.stringify([role, from, to]));
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC', key, message)));
}

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const clone = (value) => structuredClone(value);

/*
 * The rules adapter deliberately owns all game-specific decisions:
 *
 *   validateOrder(state, action) — validates the raw order sent by a client
 *   canSubmit(state, action, remote) — maps the order to the seat that may act
 *   apply(state, action, remote) — host-only resolution, returning {state, action}
 *   replay(state, action) — deterministic guest replay of the resolved action
 *   isValid(state) — validates a snapshot before it crosses the wire
 *
 * This keeps the protocol (including its seat proof and revision checks) the
 * same for every game while allowing a game such as Conquest to keep dice and
 * other nondeterminism exclusively on the host.
 */
export function createPeerRoom({ role, code, initial, local, onUpdate }, rules) {
  const host = role === 'host';
  const {
    namespace,
    storagePrefix,
    maxRevision = 1000000,
    maxSnapshotBytes = 65536,
    validateOrder,
    canSubmit,
    apply,
    replay,
    isValid,
  } = rules;
  let room;
  let net;
  let storage;
  let pair = null;
  let peer = null;
  let state = null;
  let rev = 0;
  let status = 'waiting';
  let closed = false;
  let heartbeat;
  let pending;
  let lastSeen = 0;
  const storageKey = `${storagePrefix}:${role}:${code}`;

  const validRev = (value) => Number.isSafeInteger(value) && value >= 0 && value <= maxRevision;
  const validState = (value) => {
    try {
      return isValid(value) && JSON.stringify(value).length < maxSnapshotBytes;
    } catch {
      return false;
    }
  };
  const validSnapshot = (value) => isRecord(value) && validRev(value.rev) && validState(value.state);

  const emit = (next, action = null) => {
    if (closed) return;
    status = next;
    clearTimeout(pending);
    pending = null;
    onUpdate({ status, state: clone(state), action });
  };

  function save() {
    try {
      storage.setItem(storageKey, JSON.stringify({ state, rev, pair }));
      return true;
    } catch {
      emit('error');
      return false;
    }
  }

  function send(type, data, target = peer) {
    if (!closed && room && target) room.send(type, data, target);
  }

  function sync(action = null) {
    send('board', { state, rev, action });
  }

  function applyOrder(action, remote) {
    if (!host || !canSubmit(state, action, remote) || !validateOrder(state, action)) return null;
    const result = apply(state, action, remote);
    if (!result || !isRecord(result) || !validState(result.state) || !isRecord(result.action)) return null;
    return result;
  }

  function commit(result) {
    state = result.state;
    rev += 1;
    if (!validRev(rev) || !save()) return false;
    sync(result.action);
    emit('connected', result.action);
    return true;
  }

  function submit(action) {
    if (closed || status !== 'connected' || !peer || pending) return false;
    if (host) {
      const result = applyOrder(action, false);
      return result ? commit(result) : false;
    }
    if (!canSubmit(state, action, true) || !validateOrder(state, action)) return false;
    pending = setTimeout(() => send('sync', {}), 4700);
    send('order', { action, rev });
    return true;
  }

  function left(id) {
    if (closed || id !== peer) return;
    peer = null;
    emit('disconnected');
  }

  async function knock(id) {
    if (closed || host || typeof id !== 'string' || status === 'full') return;
    const signature = pair ? await proof(pair, 'join', net.selfId, id) : null;
    send('knock', { signature }, id);
  }

  async function welcome(data, from) {
    if (!host || status === 'error') return;
    let first = false;
    if (pair) {
      if (!data.signature || data.signature !== await proof(pair, 'join', from, net.selfId)) {
        send('full', {}, from);
        return;
      }
    } else {
      if (data.signature !== null) return;
      first = true;
      pair = createCode();
      if (!save()) return;
    }
    const signature = first ? null : await proof(pair, 'host', net.selfId, from);
    if (closed || !room.peers().includes(from)) return;
    peer = from;
    lastSeen = Date.now();
    send('welcome', { pair: first ? pair : null, signature, state, rev }, from);
    if (status !== 'connected') emit('connected');
  }

  async function join(data, from) {
    if (host || !validSnapshot(data) || data.rev < rev) return;
    if (pair) {
      if (data.signature !== await proof(pair, 'host', from, net.selfId)) return;
    } else {
      if (!token(data.pair)) return;
      pair = data.pair;
    }
    if (closed || !room.peers().includes(from) || data.rev < rev) return;
    peer = from;
    lastSeen = Date.now();
    state = data.state;
    rev = data.rev;
    if (save()) emit('connected');
  }

  function receive(data) {
    if (!validSnapshot(data) || data.rev < rev) return;
    if (data.action !== null) {
      if (data.rev === rev || !isRecord(data.action)) return;
      const expected = replay(state, data.action);
      if (data.rev !== rev + 1 || !expected || JSON.stringify(expected) !== JSON.stringify(data.state)) {
        send('sync', {});
        return;
      }
    }
    state = data.state;
    rev = data.rev;
    if (save()) emit('connected', data.action);
  }

  function message(type, data, from) {
    if (closed || typeof from !== 'string' || !isRecord(data) || status === 'error') return;
    if (type === 'knock') return welcome(data, from);
    if (type === 'welcome') return join(data, from);
    if (type === 'full' && !host && !peer && !pair) return emit('full');
    if (from !== peer || status !== 'connected') return;
    lastSeen = Date.now();
    if (type === 'bye') left(from);
    if (type === 'sync' && host) sync();
    if (type === 'order' && host) {
      if (data.rev !== rev) sync();
      else {
        const result = applyOrder(data.action, true);
        if (result) commit(result);
        else sync();
      }
    }
    if (type === 'board' && !host) receive(data);
    if (type === 'pulse' && !host && validRev(data.rev) && data.rev > rev) send('sync', {});
  }

  function close() {
    if (closed) return;
    send('bye', {});
    closed = true;
    clearTimeout(pending);
    clearInterval(heartbeat);
    room?.leave();
  }

  async function start() {
    if (!token(code) || (!host && role !== 'join') || !crypto.subtle
      || typeof namespace !== 'string' || typeof storagePrefix !== 'string') throw Error('Invalid room');
    storage = globalThis.sessionStorage;
    const saved = JSON.parse(storage.getItem(storageKey));
    if (saved) {
      if (!validSnapshot(saved) || (saved.pair !== null && !token(saved.pair))) throw Error('Invalid save');
      ({ state, rev, pair } = saved);
    } else if (host) {
      if (!validState(initial)) throw Error('Missing host save');
      state = clone(initial);
      if (!save()) return;
    }
    emit(pair ? 'disconnected' : 'waiting');
    net = typeof local?.join === 'function' ? local : await openTransport(local);
    if (closed) return;
    room = net.join(`${namespace}${code}`, () => { if (!peer) emit('error'); });
    room.onMessage(message);
    room.onJoin(knock);
    room.onLeave(left);
    heartbeat = setInterval(() => {
      if (peer && Date.now() - lastSeen > 30000) left(peer);
      if (peer) send('pulse', { rev });
      else if (!host && status !== 'error') room.peers().forEach(knock);
    }, 5000);
  }

  start().catch(() => emit('error'));
  return { submit, close };
}
