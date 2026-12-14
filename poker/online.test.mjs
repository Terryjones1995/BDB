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
  inject(roomId, from, type, data, target) {
    const peers = this.rooms.get(roomId); const receiver = peers?.get(target);
    if (receiver && !receiver.closed) queueMicrotask(() => receiver.callbacks.message?.(type, data, from));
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

test('the host owns a persisted turn deadline and pauses it below two connected seats', async () => {
  const previous = globalThis.sessionStorage; const network = new FakeNetwork(); const code = createCode();
  const hostStorage = new MemoryStorage(); const guestStorage = new MemoryStorage(); const hostEvents = [], guestEvents = [];
  globalThis.sessionStorage = hostStorage;
  const host = connect({ role: 'host', code, profile: person(0), settings, local: network.transport(), onUpdate: event => hostEvents.push(event) });
  globalThis.sessionStorage = guestStorage;
  const guest = connect({ role: 'join', code, profile: person(1), local: network.transport(), onUpdate: event => guestEvents.push(event) });
  try {
    await wait(35); assert.equal(host.submit({ type: 'start' }), true); await wait(20);
    const started = last(hostEvents, 'connected'); const guestStarted = last(guestEvents, 'connected');
    assert.ok(started.turnAt - Date.now() > 30000); assert.ok(started.turnRemaining > 30000);
    assert.ok(guestStarted.turnAt - Date.now() > 29000); assert.ok(guestStarted.turnRemaining > 29000);
    guest.close(); await wait(15);
    const paused = last(hostEvents, 'connected');
    assert.equal(paused.turnAt, 0); assert.ok(paused.turnRemaining > 29000);
  } finally { guest.close(); host.close(); globalThis.sessionStorage = previous; }
});

test('guest leave is authenticated, permanent, and removes the guest save', async () => {
  const previous = globalThis.sessionStorage; const network = new FakeNetwork(); const code = createCode();
  const hostStorage = new MemoryStorage(); const guestStorage = new MemoryStorage(); const hostEvents = [], guestEvents = [];
  globalThis.sessionStorage = hostStorage;
  const host = connect({ role: 'host', code, profile: person(0), settings, local: network.transport(), onUpdate: event => hostEvents.push(event) });
  globalThis.sessionStorage = guestStorage;
  const guest = connect({ role: 'join', code, profile: person(1), local: network.transport(), onUpdate: event => guestEvents.push(event) });
  try {
    await wait(35); assert.equal(host.submit({ type: 'start' }), true); await wait(20);
    assert.equal(guest.leave(), true); assert.equal(guest.leave(), false); await wait(30);
    assert.equal(last(guestEvents, 'left').status, 'left');
    assert.equal(last(hostEvents, 'connected').connected[1], false);
    assert.equal(last(hostEvents, 'connected').view.players[1].last, 'Left');
    assert.equal(guestStorage.getItem(`velvet-ace-poker:v1:join:${code}`), null);
    assert.equal(guest.submit({ type: 'check' }), false);
  } finally { guest.close(); host.close(); globalThis.sessionStorage = previous; }
});

test('chat uses fixed indexes, peer-bound authentication, and no game update', async () => {
  const previous = globalThis.sessionStorage; const network = new FakeNetwork(); const code = createCode();
  const hostChats = [], guestChats = []; globalThis.sessionStorage = new MemoryStorage();
  const hostNet = network.transport();
  const host = connect({ role: 'host', code, profile: person(0), settings, local: hostNet, onChat: event => hostChats.push(event) });
  globalThis.sessionStorage = new MemoryStorage();
  const guestNet = network.transport();
  const guest = connect({ role: 'join', code, profile: person(1), local: guestNet, onChat: event => guestChats.push(event) });
  try {
    await wait(35);
    assert.equal(guest.chat(-1), false); assert.equal(guest.chat(12), false); assert.equal(guest.chat(3), true);
    await wait(20);
    assert.deepEqual(hostChats, [{ seat: 1, index: 3 }]); assert.deepEqual(guestChats, [{ seat: 1, index: 3 }]);
    network.inject(`velvet-ace-poker-v1-${code}`, guestNet.selfId, 'chat', { seat: 0, index: 4, mac: '00' }, hostNet.selfId);
    await wait(10); assert.deepEqual(hostChats, [{ seat: 1, index: 3 }]);
    assert.equal(host.chat(11), true); await wait(20);
    assert.deepEqual(guestChats.at(-1), { seat: 0, index: 11 });
  } finally { guest.close(); host.close(); globalThis.sessionStorage = previous; }
});

test('host leave ends a multi-seat hand with final guest views', async () => {
  const previous = globalThis.sessionStorage; const network = new FakeNetwork(); const code = createCode();
  const stores = [new MemoryStorage(), new MemoryStorage(), new MemoryStorage()]; const events = [[], [], []]; const clients = [];
  try {
    for (let i = 0; i < 3; i += 1) {
      globalThis.sessionStorage = stores[i];
      clients.push(connect({ role: i ? 'join' : 'host', code, profile: person(i), settings: i ? undefined : settings,
        local: network.transport(), onUpdate: event => events[i].push(event) }));
      await wait(20);
    }
    assert.equal(clients[0].submit({ type: 'start' }), true); await wait(20);
    assert.equal(clients[0].leave(), true); await wait(40);
    assert.equal(last(events[0], 'ended').status, 'ended');
    assert.equal(last(events[1], 'ended').status, 'ended'); assert.equal(last(events[2], 'ended').status, 'ended');
    assert.equal(last(events[1], 'ended').view.street, 'result'); assert.equal(last(events[2], 'ended').view.street, 'result');
  } finally { clients.forEach(client => client.close()); globalThis.sessionStorage = previous; }
});

test('turn clock folds to a bet, checks a free option and restarts after dealing', async t=>{
  const previous=globalThis.sessionStorage,network=new FakeNetwork(),code=createCode(),events=[];
  globalThis.sessionStorage=new MemoryStorage();
  const host=connect({role:'host',code,profile:person(0),settings,local:network.transport(),onUpdate:v=>events.push(v)});
  globalThis.sessionStorage=new MemoryStorage();
  const guest=connect({role:'join',code,profile:person(1),local:network.transport()});
  try{
    await wait(45);
    t.mock.timers.enable({apis:['Date','setTimeout'],now:Date.now()});
    assert.ok(host.submit({type:'start'}));
    t.mock.timers.tick(32999);
    assert.equal(last(events).view.actor,0);
    t.mock.timers.tick(1);
    assert.equal(last(events).view.result.awards[0].seat,1);
    t.mock.timers.tick(6001);
    assert.ok(host.submit({type:'next'}));
    assert.equal(last(events).turnRemaining,33000);
    t.mock.timers.tick(33000);
    assert.equal(last(events).view.result.awards[0].seat,0);
    assert.ok(host.submit({type:'next'}));
    assert.ok(host.submit({type:'call'}));
    assert.equal(last(events).view.actor,1);
    t.mock.timers.tick(30000);
    assert.equal(last(events).view.street,'flop');
    assert.equal(last(events).turnRemaining,31100);
    assert.match(last(events).view.log[0],/checks/);
    t.mock.timers.tick(31100);
    assert.equal(last(events).view.actor,0);
  }finally{guest.close();host.close();globalThis.sessionStorage=previous}
});

test('a failed guest forfeit keeps the seat, pairing, bets and original clock intact until retry',async()=>{
  const previous=globalThis.sessionStorage,network=new FakeNetwork(),code=createCode();
  const storage=new MemoryStorage(),h=[],g=[];
  globalThis.sessionStorage=storage;
  const host=connect({role:'host',code,profile:person(0),settings,local:network.transport(),onUpdate:event=>h.push(event)});
  globalThis.sessionStorage=new MemoryStorage();
  const guest=connect({role:'join',code,profile:person(1),local:network.transport(),onUpdate:event=>g.push(event)});
  try{
    await wait(40);
    assert.ok(host.submit({type:'start'}));await wait(15);
    const original=last(h);
    storage.setItem=()=>{throw Error('Storage full')};
    assert.ok(guest.leave());await wait(35);
    assert.ok(g.some(u=>u.message));
    assert.deepEqual(last(g).view.players.map(p=>p.total),[10,20]);
    assert.equal(last(g).status,'connected');
    delete storage.setItem;
    assert.ok(guest.leave());await wait(35);
    assert.equal(last(g).status,'left');
    assert.equal(last(h).view.players[1].last,'Left');
    assert.equal(last(h).view.result.champion,0);
    assert.ok(original.turnAt>0);
  }finally{guest.close();host.close();globalThis.sessionStorage=previous}
});
