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
  transport() { const id = `fake-${++this.nextId}`; return { selfId: id, join: room => this.join(room, id) }; }
  join(roomId, id) {
    const peers = this.rooms.get(roomId) || new Map(); this.rooms.set(roomId, peers);
    const callbacks = { message: null, join: null, leave: null }; const peer = { id, callbacks, closed: false }; peers.set(id, peer);
    const later = fn => queueMicrotask(() => { if (!peer.closed) fn(); });
    for (const [otherId, other] of peers) if (otherId !== id) { later(() => other.callbacks.join?.(id)); later(() => callbacks.join?.(otherId)); }
    return {
      send: (type, data, target) => { for (const [otherId, other] of peers) if (otherId !== id && (!target || target === otherId) && !other.closed) queueMicrotask(() => other.callbacks.message?.(type, data, id)); },
      onMessage: fn => { callbacks.message = fn; }, onJoin: fn => { callbacks.join = fn; }, onLeave: fn => { callbacks.leave = fn; },
      peers: () => [...peers.keys()].filter(otherId => otherId !== id),
      leave: () => { if (peer.closed) return; peer.closed = true; peers.delete(id); for (const other of peers.values()) queueMicrotask(() => other.callbacks.leave?.(id)); if (!peers.size) this.rooms.delete(roomId); },
    };
  }
}

const wait = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));
const settings = { small: 10, big: 20 };
const person = (n) => ({ name: `Player ${n}`, avatar: n % 17, color: n % 8, wins: 0 });
const last = (events, status) => events.filter(event => !status || event.status === status).at(-1);

test('createCode is a fresh 32-character lowercase hex invite', () => {
  assert.match(createCode(), /^[0-9a-f]{32}$/);
  assert.notEqual(createCode(), createCode());
});

test('two seats receive targeted redacted views and can submit a legal order', async () => {
  const oldStorage = globalThis.sessionStorage; const hostStorage = new MemoryStorage(); const guestStorage = new MemoryStorage();
  const network = new FakeNetwork(); const code = createCode(); const hostEvents = []; const guestEvents = [];
  globalThis.sessionStorage = hostStorage;
  const host = connect({ role: 'host', code, profile: person(0), settings, local: network.transport(), onUpdate: event => hostEvents.push(event) });
  globalThis.sessionStorage = guestStorage;
  const guest = connect({ role: 'join', code, profile: person(1), local: network.transport(), onUpdate: event => guestEvents.push(event) });
  try {
    await wait(30);
    assert.equal(last(hostEvents, 'connected').seat, 0);
    assert.equal(last(guestEvents, 'connected').seat, 1);
    assert.equal(host.submit({ type: 'start' }), true);
    await wait(30);
    const hostView = last(hostEvents, 'connected').view; const guestView = last(guestEvents, 'connected').view;
    assert.equal(hostView.players[1].hole.every(card => card === -1), true);
    assert.equal(guestView.players[0].hole.every(card => card === -1), true);
    assert.ok(guestView.players[1].hole.every(card => card >= 0 && card <= 51));
    assert.equal(guestView.deck, undefined); assert.equal(guestView.pair, undefined);
    const action = guestView.actor === 1 ? (guestView.legal.check ? { type: 'check' } : { type: 'call' }) : { type: 'fold' };
    if (guestView.actor === 1) assert.equal(guest.submit(action), true);
    else assert.equal(host.submit(action), true);
    await wait(25);
    assert.equal(last(hostEvents, 'connected').view.log.length, last(guestEvents, 'connected').view.log.length);
  } finally { guest.close(); host.close(); globalThis.sessionStorage = oldStorage; }
});

test('six seats remain ordered and an unrelated seventh visitor is full', async () => {
  const oldStorage = globalThis.sessionStorage; const stores = Array.from({ length: 7 }, () => new MemoryStorage()); const network = new FakeNetwork(); const code = createCode();
  const events = []; globalThis.sessionStorage = stores[0]; const host = connect({ role: 'host', code, profile: person(0), settings, local: network.transport(), onUpdate: event => events.push(event) });
  const guests = [];
  try {
    for (let i = 1; i < 6; i += 1) { globalThis.sessionStorage = stores[i]; const guestEvents = []; guests.push({ connection: connect({ role: 'join', code, profile: person(i), local: network.transport(), onUpdate: event => guestEvents.push(event) }), events: guestEvents }); }
    await wait(80);
    assert.deepEqual(last(events, 'connected').connected.slice(0, 6), [true, true, true, true, true, true]);
    assert.deepEqual(guests.map(item => last(item.events, 'connected').seat), [1, 2, 3, 4, 5]);
    assert.equal(last(guests[0].events, 'connected').profiles.length, 6);
    assert.equal(host.submit({ type: 'start' }), true); await wait(40);
    for (const item of guests) {
      const view = last(item.events, 'connected').view;
      assert.ok(view && view.players.length === 6);
      assert.ok(view.players.every((player, index) => index === last(item.events, 'connected').seat
        ? player.hole.every(card => card >= 0 && card <= 51) : player.hole.every(card => card === -1)));
    }
    globalThis.sessionStorage = new MemoryStorage(); const strangerEvents = [];
    const stranger = connect({ role: 'join', code, profile: person(9), local: network.transport(), onUpdate: event => strangerEvents.push(event) });
    await wait(25); assert.equal(last(strangerEvents).status, 'full'); stranger.close();
  } finally { guests.forEach(item => item.connection.close()); host.close(); globalThis.sessionStorage = oldStorage; }
});

test('a host reload restores state and guests rejoin the same seats', async () => {
  const oldStorage = globalThis.sessionStorage; const hostStorage = new MemoryStorage(); const guestStorage = new MemoryStorage(); const network = new FakeNetwork(); const code = createCode();
  const hostEvents = [], guestEvents = []; globalThis.sessionStorage = hostStorage;
  let host = connect({ role: 'host', code, profile: person(0), settings, local: network.transport(), onUpdate: event => hostEvents.push(event) });
  globalThis.sessionStorage = guestStorage; const guest = connect({ role: 'join', code, profile: person(1), local: network.transport(), onUpdate: event => guestEvents.push(event) });
  try {
    await wait(30); assert.equal(host.submit({ type: 'start' }), true); await wait(30);
    const before = last(guestEvents, 'connected').view; host.close(); await wait(10); assert.equal(last(guestEvents).status, 'disconnected');
    globalThis.sessionStorage = hostStorage; const reloaded = []; host = connect({ role: 'host', code, local: network.transport(), onUpdate: event => reloaded.push(event) });
    await wait(40); assert.equal(last(reloaded, 'connected').seat, 0); assert.equal(last(guestEvents, 'connected').seat, 1); assert.deepEqual(last(guestEvents, 'connected').view, before);
  } finally { guest.close(); host.close(); globalThis.sessionStorage = oldStorage; }
});

test('a guest winner decides whether to show; the host and stale messages cannot force a reveal',async()=>{
  const previous=globalThis.sessionStorage,network=new FakeNetwork(),code=createCode();
  const h=[],g=[];
  globalThis.sessionStorage=new MemoryStorage();
  const host=connect({role:'host',code,profile:person(0),settings,local:network.transport(),onUpdate:v=>h.push(v)});
  assert.equal(host.submit({type:'start'}),false);
  globalThis.sessionStorage=new MemoryStorage();
  const guest=connect({role:'join',code,profile:person(1),local:network.transport(),onUpdate:v=>g.push(v)});
  try{
    await wait(40);
    assert.equal(host.submit({type:'start'}),true);
    await wait(12);
    assert.equal(guest.submit({type:'next'}),false);
    assert.equal(guest.submit({type:'fold'}),false);
    assert.equal(host.submit({type:'fold'}),true);
    await wait(18);
    assert.equal(last(h).view.result.awards[0].seat,1);
    assert.equal(host.submit({type:'next'}),false);
    assert.equal(host.submit({type:'show',seat:1}),false);
    assert.deepEqual(last(h).view.players[1].hole,[-1,-1]);
    assert.equal(guest.submit({type:'show',seat:1}),true);
    await wait(25);
    assert.deepEqual(last(h).view.players[1].hole,last(g).view.players[1].hole);
    assert.equal(host.submit({type:'next'}),true);
    await wait(20);
    assert.equal(last(g).view.hand,2);
    assert.equal(last(g).view.actor,1);
    assert.equal(guest.submit({type:'allin'}),true);
    await wait(20);
    assert.equal(last(h).view.actor,0);
    assert.ok(last(h).view.legal.call>0);
    assert.equal(host.submit({type:'call'}),true);
    await wait(18);
    assert.equal(last(g).view.street,'result');
    assert.deepEqual(last(h).view.result,last(g).view.result);
  }finally{host.close();guest.close();globalThis.sessionStorage=previous}
});

test('a departed guest before the deal frees a seat without changing an active game',async()=>{
  const previous=globalThis.sessionStorage,network=new FakeNetwork(),code=createCode();
  const clients=[],events=[[],[],[]];
  try{
    for(let i=0;i<3;i++){
      globalThis.sessionStorage=new MemoryStorage();
      clients.push(connect({role:i?'join':'host',code,profile:person(i),settings:i?undefined:settings,
        local:network.transport(),onUpdate:e=>events[i].push(e)}));
      await wait(20);
    }
    clients[1].close();await wait(10);
    assert.equal(clients[0].submit({type:'start'}),true);
    await wait(30);
    assert.equal(last(events[2]).seat,1);
    assert.equal(last(events[2]).view.players[1].name,'Player 2');
    assert.equal(last(events[2]).view.players.length,2);
    assert.deepEqual(last(events[2]).view.players[0].hole,[-1,-1]);
    assert.equal(clients[0].submit({type:'skip'}),false);
  }finally{for(const client of clients)client.close();globalThis.sessionStorage=previous}
});
