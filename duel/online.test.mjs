import test from 'node:test';
import assert from 'node:assert/strict';
import { connect, createCode } from './online.mjs';

class MemoryStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

class FakeNetwork {
  constructor() { this.rooms = new Map(); this.nextId = 0; }
  transport() {
    const id = `fake-${++this.nextId}`;
    return { selfId: id, join: (roomId) => this.join(roomId, id) };
  }
  join(roomId, id) {
    const peers = this.rooms.get(roomId) || new Map();
    this.rooms.set(roomId, peers);
    const callbacks = { message: null, join: null, leave: null };
    const peer = { id, callbacks, closed: false };
    peers.set(id, peer);
    const later = (fn) => queueMicrotask(() => { if (!peer.closed) fn(); });
    for (const [otherId, other] of peers) {
      if (otherId === id) continue;
      later(() => other.callbacks.join?.(id));
      later(() => callbacks.join?.(otherId));
    }
    return {
      send: (type, data, target) => {
        for (const [otherId, other] of peers) {
          if (otherId === id || (target && target !== otherId) || other.closed) continue;
          queueMicrotask(() => other.callbacks.message?.(type, data, id));
        }
      },
      onMessage: (fn) => { callbacks.message = fn; },
      onJoin: (fn) => { callbacks.join = fn; },
      onLeave: (fn) => { callbacks.leave = fn; },
      peers: () => [...peers.keys()].filter((otherId) => otherId !== id),
      leave: () => {
        if (peer.closed) return;
        peer.closed = true;
        peers.delete(id);
        for (const other of peers.values()) queueMicrotask(() => other.callbacks.leave?.(id));
        if (!peers.size) this.rooms.delete(roomId);
      },
    };
  }
}

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const deck = (offset = 0) => ({
  main: [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 24 + offset, 24 + offset, 25 + offset, 25 + offset],
  extra: [40, 41, 42, 43],
});

function last(events, status = null) {
  const matching = status ? events.filter((event) => event.status === status) : events;
  return matching.at(-1);
}

test('createCode produces unguessable lowercase invite codes', () => {
  assert.match(createCode(), /^[0-9a-f]{32}$/);
  assert.notEqual(createCode(), createCode());
});

test('host and guest receive redacted views, reject stale orders, and reconnect', async () => {
  const oldStorage = globalThis.sessionStorage;
  const hostStorage = new MemoryStorage();
  const guestStorage = new MemoryStorage();
  const network = new FakeNetwork();
  const code = createCode();
  const hostEvents = [];
  const guestEvents = [];
  globalThis.sessionStorage = hostStorage;
  const host = connect({ role: 'host', code, deck: deck(), local: network.transport(), onUpdate: (event) => hostEvents.push(event) });
  globalThis.sessionStorage = guestStorage;
  const guest = connect({ role: 'join', code, deck: deck(1), local: network.transport(), onUpdate: (event) => guestEvents.push(event) });
  try {
    await wait(20);
    assert.equal(last(hostEvents).status, 'connected');
    assert.equal(last(guestEvents).status, 'connected');
    const hostView = last(hostEvents).view;
    const guestView = last(guestEvents).view;
    assert.ok(hostView && guestView);
    assert.equal(hostView.players[1].hand.every((id) => id === -1), true);
    assert.equal(guestView.players[0].hand.every((id) => id === -1), true);
    assert.equal(hostView.players[1].deck.every((id) => id === -1), true);
    assert.equal(guestView.players[0].deck.every((id) => id === -1), true);
    assert.deepEqual(hostView.players[1].extra, [-1, -1, -1, -1]);
    assert.deepEqual(guestView.players[0].extra, [-1, -1, -1, -1]);
    assert.equal(hostView.seed, undefined);
    assert.equal(guestView.seed, undefined);

    const opening = hostView.actions.find((action) => action.type === 'end') || hostView.actions[0];
    assert.ok(opening);
    assert.equal(host.submit(opening), true);
    await wait(10);
    assert.equal(last(guestEvents).status, 'connected');
    const afterHostMove = last(hostEvents).view;
    assert.equal(last(guestEvents).view.turn, afterHostMove.turn);
    assert.equal(last(guestEvents).view.actor, afterHostMove.actor);
    assert.deepEqual(last(guestEvents).view.log, afterHostMove.log);

    // A duplicate/out-of-date order must not advance the authoritative board.
    const room = [...network.rooms.values()][0];
    const peers = [...room.values()];
    const hostPeer = peers.find((peer) => peer.id.startsWith('fake-1'));
    const guestPeer = peers.find((peer) => peer.id.startsWith('fake-2'));
    const beforeStale = JSON.stringify(last(hostEvents).view);
    hostPeer.callbacks.message('order', { rev: 0, action: opening }, guestPeer.id);
    await wait(5);
    assert.equal(JSON.stringify(last(hostEvents).view), beforeStale);

    const guestAction = last(guestEvents).view.actions.find((action) => action.type === 'end')
      || last(guestEvents).view.actions[0];
    assert.ok(guestAction);
    const eventCount = guestEvents.length;
    assert.equal(guest.submit(guestAction), true);
    assert.equal(guestEvents.length, eventCount);
    await wait(10);
    assert.equal(last(hostEvents).view.turn, last(guestEvents).view.turn);

    guest.close();
    await wait(5);
    assert.equal(last(hostEvents).status, 'disconnected');
    globalThis.sessionStorage = guestStorage;
    const resumedEvents = [];
    const resumed = connect({ role: 'join', code, local: network.transport(), onUpdate: (event) => resumedEvents.push(event) });
    await wait(20);
    assert.equal(last(resumedEvents).status, 'connected');
    assert.equal(last(resumedEvents).view.turn, last(hostEvents).view.turn);
    assert.equal(last(resumedEvents).view.actor, last(hostEvents).view.actor);
    assert.deepEqual(last(resumedEvents).view.log, last(hostEvents).view.log);

    const strangerEvents = [];
    globalThis.sessionStorage = new MemoryStorage();
    const stranger = connect({ role: 'join', code, deck: deck(1), local: network.transport(), onUpdate: (event) => strangerEvents.push(event) });
    await wait(15);
    assert.equal(last(strangerEvents).status, 'full');
    stranger.close();
    resumed.close();
  } finally {
    guest.close();
    host.close();
    globalThis.sessionStorage = oldStorage;
  }
});

test('host reload restores its seat and authoritative revision', async () => {
  const oldStorage = globalThis.sessionStorage;
  const hostStorage = new MemoryStorage();
  const guestStorage = new MemoryStorage();
  const network = new FakeNetwork();
  const code = createCode();
  const firstHostEvents = [];
  globalThis.sessionStorage = hostStorage;
  const firstHost = connect({ role: 'host', code, deck: deck(), local: network.transport(), onUpdate: (event) => firstHostEvents.push(event) });
  globalThis.sessionStorage = guestStorage;
  const guestEvents = [];
  const guest = connect({ role: 'join', code, deck: deck(1), local: network.transport(), onUpdate: (event) => guestEvents.push(event) });
  try {
    await wait(20);
    const firstAction = last(firstHostEvents).view.actions[0];
    assert.ok(firstAction);
    assert.equal(firstHost.submit(firstAction), true);
    await wait(10);
    const beforeReload = last(guestEvents).view;
    firstHost.close();
    await wait(5);
    globalThis.sessionStorage = hostStorage;
    const reloadedEvents = [];
    const reloadedHost = connect({ role: 'host', code, local: network.transport(), onUpdate: (event) => reloadedEvents.push(event) });
    await wait(20);
    assert.equal(last(reloadedEvents).status, 'connected');
    assert.equal(last(reloadedEvents).view.turn, beforeReload.turn);
    assert.equal(last(reloadedEvents).view.actor, beforeReload.actor);
    assert.equal(last(reloadedEvents).view.number, beforeReload.number);
    assert.deepEqual(last(reloadedEvents).view.log, beforeReload.log);
    reloadedHost.close();
  } finally {
    guest.close();
    firstHost.close();
    globalThis.sessionStorage = oldStorage;
  }
});

test('a new visitor cannot block the original host reconnecting to the paired guest', async () => {
  const old = globalThis.sessionStorage;
  const hostStore = new MemoryStorage(), network = new FakeNetwork();
  const code = createCode(), hostEvents = [], guestEvents = [], strangers = [];
  let host, guest, third;
  const join = (role, store, events, cards) => {
    globalThis.sessionStorage = store;
    return connect({role, code, deck:cards, local:network.transport(), onUpdate:e=>events.push(e)});
  };
  try {
    host=join('host',hostStore,hostEvents,deck());
    guest=join('join',new MemoryStorage(),guestEvents,deck(1));
    await wait(20);
    assert.equal(last(guestEvents).status,'connected');
    const view=last(guestEvents).view;
    host.close();
    await wait(5);
    assert.equal(last(guestEvents).status,'disconnected');
    third=join('join',new MemoryStorage(),strangers,deck(1));
    await wait(12);
    host=join('host',hostStore,hostEvents);
    await wait(40);
    assert.equal(last(hostEvents).status,'connected');
    assert.equal(last(guestEvents).status,'connected');
    assert.deepEqual(last(guestEvents).view,view);
    assert.equal(last(strangers).status,'full');
    assert.ok(strangers.every(e=>!e.view));
  } finally {
    third?.close();guest?.close();host?.close();globalThis.sessionStorage=old;
  }
});
