import test from 'node:test';
import assert from 'node:assert/strict';
import { createCode, connect } from './online.mjs';
import { newGame, validOrder } from './rules.mjs';

class MemoryStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
}

class FakeNetwork {
  constructor() { this.rooms = new Map(); this.nextId = 0; }
  transport() {
    const selfId = `fake-${++this.nextId}`;
    return { selfId, join: (roomId) => this.join(roomId, selfId) };
  }
  join(roomId, selfId) {
    const peers = this.rooms.get(roomId) || new Map();
    this.rooms.set(roomId, peers);
    const callbacks = { message: null, join: null, leave: null };
    const peer = { id: selfId, callbacks, closed: false };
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

function attackOrder(state) {
  for (let from = 0; from < state.countries.length; from += 1) {
    for (let to = 0; to < state.countries.length; to += 1) {
      for (let dice = 1; dice <= 3; dice += 1) {
        const action = { type: 'attack', from, to, dice };
        if (validOrder(state, action)) return action;
      }
    }
  }
  return null;
}

async function finishHostTurn(host, events) {
  let state = events.at(-1).state;
  while (state.phase === 'deploy') {
    const to = state.countries.findIndex((country) => country.owner === state.turn);
    assert.notEqual(to, -1);
    assert.equal(host.submit({ type: 'deploy', to, amount: state.reserve }), true);
    state = events.at(-1).state;
  }
  assert.equal(host.submit({ type: 'fortify' }), true);
  assert.equal(host.submit({ type: 'end' }), true);
}

async function finishDraftAndSetup(host, guest, hostEvents, guestEvents) {
  let state = hostEvents.at(-1).state;
  while (state.phase === 'draft' || state.phase === 'setup') {
    const actor = state.turn === 2 ? guest : host;
    const action = state.phase === 'draft'
      ? { type: 'draw', slot: state.draft.findIndex((card) => card === -1) }
      : { type: 'spread' };
    assert.notEqual(action.slot, -1);
    assert.equal(actor.submit(action), true);
    await wait(2);
    state = hostEvents.at(-1).state;
    assert.deepEqual(guestEvents.at(-1).state, state);
  }
  return state;
}

test('createCode is a lowercase 128-bit invite code', () => {
  const code = createCode();
  assert.match(code, /^[0-9a-f]{32}$/);
  assert.notEqual(code, createCode());
});

test('host synchronizes authoritative attack rolls and rejects forged guest rolls', async () => {
  const oldStorage = globalThis.sessionStorage;
  const hostStorage = new MemoryStorage();
  const guestStorage = new MemoryStorage();
  const network = new FakeNetwork();
  const code = createCode();
  const hostEvents = [];
  const guestEvents = [];
  globalThis.sessionStorage = hostStorage;
  const host = connect({ role: 'host', code, initial: newGame(2026, 'normal'), local: network.transport(), onUpdate: (event) => hostEvents.push(event) });
  globalThis.sessionStorage = guestStorage;
  const guest = connect({ role: 'join', code, local: network.transport(), onUpdate: (event) => guestEvents.push(event) });
  try {
    await wait(10);
    assert.equal(hostEvents.at(-1).status, 'connected');
    assert.equal(guestEvents.at(-1).status, 'connected');

    assert.equal(guest.submit({ type: 'draw', slot: 0 }), false);
    assert.ok(host.submit({ type: 'draw', slot: 0 }));
    assert.ok(host.submit({ type: 'draw', slot: 1 }));
    await wait(5);
    assert.equal(guestEvents.at(-1).state.turn, 2);
    const forgedPick = { type: 'draw', slot: 2, country: 0 };
    assert.equal(guest.submit(forgedPick), false);
    const [server, client] = [...network.rooms.values()][0].values();
    const hand = hostEvents.at(-1).state;
    server.callbacks.message('order', { rev: 2, action: forgedPick }, client.id);
    await wait(5);
    assert.deepEqual(hostEvents.at(-1).state, hand);
    assert.deepEqual(guestEvents.at(-1).state, hand);
    await finishDraftAndSetup(host, guest, hostEvents, guestEvents);
    await finishHostTurn(host, hostEvents);
    await finishHostTurn(host, hostEvents);
    await wait(5);
    let guestState = guestEvents.at(-1).state;
    while (guestState.phase === 'deploy') {
      const to = guestState.countries.findIndex((country) => country.owner === guestState.turn);
      assert.notEqual(to, -1);
      assert.equal(guest.submit({ type: 'deploy', to, amount: guestState.reserve }), true);
      await wait(5);
      guestState = guestEvents.at(-1).state;
    }
    const raw = attackOrder(guestState);
    assert.ok(raw, 'the initial map has a legal guest attack');
    const forged = { ...raw, roll: { attack: [6], defense: [1] } };
    assert.equal(guest.submit(forged), false);
    const peers = [...network.rooms.values()][0];
    const [hostPeer, guestPeer] = [...peers.values()];
    const revision = JSON.parse(guestStorage.getItem(`conquest:v1:join:${code}`)).rev;
    const before = hostEvents.at(-1).state;
    hostPeer.callbacks.message('order', { rev: revision, action: forged }, guestPeer.id);
    await wait(5);
    assert.deepEqual(hostEvents.at(-1).state, before);
    const forgedResolved = {
      ...raw,
      roll: {
        attack: Array.from({ length: raw.dice }, () => 6),
        defense: [1, 1],
      },
    };
    guestPeer.callbacks.message('board', { state: before, rev: revision + 1, action: forgedResolved }, hostPeer.id);
    await wait(5);
    assert.deepEqual(guestEvents.at(-1).state, before);

    const beforeGuest = guestEvents.length;
    assert.equal(guest.submit(raw), true);
    assert.equal(guestEvents.length, beforeGuest);
    await wait(10);
    const hostAttack = hostEvents.at(-1);
    const guestAttack = guestEvents.at(-1);
    assert.equal(hostAttack.action.type, 'attack');
    assert.deepEqual(guestAttack.action, hostAttack.action);
    assert.deepEqual(guestAttack.state, hostAttack.state);
    assert.ok(hostAttack.action.roll.attack.every((roll) => roll >= 1 && roll <= 6));
    assert.ok(hostAttack.action.roll.defense.every((roll) => roll >= 1 && roll <= 6));

    guest.close();
    await wait(5);
    const reconnectEvents = [];
    globalThis.sessionStorage = guestStorage;
    const reconnected = connect({ role: 'join', code, local: network.transport(), onUpdate: (event) => reconnectEvents.push(event) });
    try {
      await wait(10);
      assert.equal(reconnectEvents.at(-1).status, 'connected');
      assert.deepEqual(reconnectEvents.at(-1).state, hostEvents.at(-1).state);
    } finally {
      reconnected.close();
    }
  } finally {
    guest.close();
    host.close();
    globalThis.sessionStorage = oldStorage;
  }
});
