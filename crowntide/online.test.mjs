import test from 'node:test';
import assert from 'node:assert/strict';
import { createCode, connect } from './online.mjs';
import { newGame } from './rules.mjs';

class MemoryStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
  clear() { this.values.clear(); }
}

class FakeNetwork {
  constructor() { this.rooms = new Map(); this.nextId = 0; }
  transport() {
    const selfId = `fake-${++this.nextId}`;
    return {
      selfId,
      join: (roomId) => this.join(roomId, selfId),
    };
  }
  join(roomId, selfId) {
    const peers = this.rooms.get(roomId) || new Map();
    this.rooms.set(roomId, peers);
    const callbacks = {message: null, join: null, leave: null};
    const peer = {id: selfId, callbacks, closed: false};
    peers.set(selfId, peer);
    const later = (fn) => queueMicrotask(() => { if (!peer.closed) fn(); });
    for (const [id, other] of peers) {
      if (id === selfId) continue;
      later(() => other.callbacks.join && other.callbacks.join(selfId));
      later(() => callbacks.join && callbacks.join(id));
    }
    return {
      send: (type, data, target) => {
        for (const [id, other] of peers) {
          if (id === selfId || (target && target !== id) || other.closed) continue;
          queueMicrotask(() => other.callbacks.message && other.callbacks.message(type, data, selfId));
        }
      },
      onMessage: (fn) => { callbacks.message = fn; },
      onJoin: (fn) => { callbacks.join = fn; },
      onLeave: (fn) => { callbacks.leave = fn; },
      peers: () => [...peers.keys()].filter((id) => id !== selfId),
      leave: () => {
        if (peer.closed) return;
        peer.closed = true;
        peers.delete(selfId);
        for (const other of peers.values()) queueMicrotask(() => other.callbacks.leave && other.callbacks.leave(selfId));
        if (!peers.size) this.rooms.delete(roomId);
      },
    };
  }
}

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const states = (events, status) => events.filter((event) => event.status === status);

test('createCode is a lowercase 128-bit invite code', () => {
  const code = createCode();
  assert.match(code, /^[0-9a-f]{32}$/);
  assert.notEqual(code, createCode());
});

test('host is authoritative, guest has no optimistic move, and revisions reject duplicates', async () => {
  const oldStorage = globalThis.sessionStorage;
  globalThis.sessionStorage = new MemoryStorage();
  const network = new FakeNetwork();
  const code = createCode();
  const initial = newGame(123, 'normal');
  const hostEvents = [];
  const guestEvents = [];
  const host = connect({role: 'host', code, initial, local: network.transport(), onUpdate: (event) => hostEvents.push(event)});
  const guest = connect({role: 'join', code, local: network.transport(), onUpdate: (event) => guestEvents.push(event)});
  try {
    await wait(10);
    assert.ok(states(hostEvents, 'connected').length > 0);
    assert.ok(states(guestEvents, 'connected').length > 0);
    assert.deepEqual(guestEvents.at(-1).state, initial);

    assert.equal(host.submit({type: 'end'}), true);
    await wait(5);
    assert.equal(hostEvents.at(-1).action.type, 'end');
    assert.equal(hostEvents.at(-1).state.turn, 1);
    assert.equal(guestEvents.at(-1).state.turn, 1);

    assert.equal(host.submit({type: 'end'}), true); // host also controls the red AI seat
    await wait(5);
    assert.equal(guestEvents.at(-1).state.turn, 2);
    assert.equal(host.submit({type: 'end'}), false); // host cannot move for gold
    const beforeGuest = guestEvents.length;
    assert.equal(guest.submit({type: 'end'}), true);
    assert.equal(guestEvents.length, beforeGuest); // no optimistic guest state/action
    await wait(5);
    assert.equal(guestEvents.at(-1).action.type, 'end');
    assert.equal(guestEvents.at(-1).state.turn, 0);
    assert.equal(guest.submit({type: 'end'}), false); // not guest's turn now
    const peers = [...network.rooms.values()][0];
    const [hostPeer, guestPeer] = [...peers.values()];
    const sendOrder = (rev, action) => hostPeer.callbacks.message('order', {rev, action}, guestPeer.id);
    const after = hostEvents.at(-1).state;
    sendOrder(2, {type: 'end'}); // duplicate guest order
    sendOrder(3, {type: 'recruit', to: 7}); // out of turn even with the right revision
    assert.deepEqual(hostEvents.at(-1).state, after);
    assert.equal(host.submit({type: 'end'}), true);
    assert.equal(host.submit({type: 'end'}), true);
    const ready = hostEvents.at(-1).state;
    sendOrder(2, {type: 'end'}); // stale order from an earlier gold turn
    sendOrder(5, {type: 'sail', from: 18, to: 7, amount: 2}); // not neighbors
    sendOrder(5, {type: 'recruit', to: '18'}); // invalid payload
    await wait(5);
    assert.deepEqual(hostEvents.at(-1).state, ready);
    assert.deepEqual(guestEvents.at(-1).state, ready);

    // The next tab of the same seat must resume the current revision.
    guest.close();
    await wait(2);
    assert.equal(hostEvents.at(-1).status, 'disconnected');
    const guestAgainEvents = [];
    const guestAgain = connect({role: 'join', code, local: network.transport(), onUpdate: (event) => guestAgainEvents.push(event)});
    await wait(10);
    assert.ok(states(guestAgainEvents, 'connected').length > 0);
    assert.deepEqual(guestAgainEvents.at(-1).state, hostEvents.at(-1).state);
    guestAgain.close();
  } finally {
    host.close();
    globalThis.sessionStorage = oldStorage;
  }
});

test('a second guest is full and cannot replace the pinned reconnect key', async () => {
  const oldStorage = globalThis.sessionStorage;
  const hostStorage = new MemoryStorage();
  globalThis.sessionStorage = hostStorage;
  const network = new FakeNetwork();
  const code = createCode();
  const hostEvents = [];
  const host = connect({role: 'host', code, initial: newGame(456), local: network.transport(), onUpdate: (event) => hostEvents.push(event)});
  const guestStorage = new MemoryStorage();
  globalThis.sessionStorage = guestStorage;
  const guest = connect({role: 'join', code, local: network.transport(), onUpdate: () => {}});
  await wait(10);
  const strangerStorage = new MemoryStorage();
  globalThis.sessionStorage = strangerStorage;
  const strangerEvents = [];
  const stranger = connect({role: 'join', code, local: network.transport(), onUpdate: (event) => strangerEvents.push(event)});
  try {
    await wait(10);
    assert.ok(strangerEvents.some((event) => event.status === 'full'));
    assert.equal(strangerEvents.at(-1).state, null);
    assert.ok(hostEvents.every((event) => event.status !== 'full'));
  } finally {
    stranger.close();
    guest.close();
    host.close();
    globalThis.sessionStorage = oldStorage;
  }
});

test('fresh host without an explicit initial state cannot replace a saved host', async () => {
  const oldStorage = globalThis.sessionStorage;
  globalThis.sessionStorage = new MemoryStorage();
  const code = createCode();
  const events = [];
  const first = connect({role: 'host', code, initial: newGame(789), local: new FakeNetwork().transport(), onUpdate: () => {}});
  await wait(5);
  first.close();
  globalThis.sessionStorage = new MemoryStorage();
  const replacement = connect({role: 'host', code, local: new FakeNetwork().transport(), onUpdate: (event) => events.push(event)});
  try {
    await wait(5);
    assert.equal(events.at(-1).status, 'error');
  } finally {
    replacement.close();
    globalThis.sessionStorage = oldStorage;
  }
});
