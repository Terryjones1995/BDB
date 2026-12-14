import test from 'node:test';
import assert from 'node:assert/strict';
import { presence, LOUNGE_ROOM } from './presence.mjs';

class FakeNetwork {
  constructor() { this.rooms = new Map(); this.nextId = 0; }
  transport() {
    const id = `peer-${++this.nextId}`;
    return { selfId: id, join: room => this.join(room, id) };
  }
  join(roomId, id) {
    const peers = this.rooms.get(roomId) || new Map();
    this.rooms.set(roomId, peers);
    const callbacks = { message: null, join: null, leave: null };
    const peer = { id, callbacks, closed: false };
    peers.set(id, peer);
    const later = fn => queueMicrotask(() => { if (!peer.closed) fn(); });
    for (const [otherId, other] of peers) if (otherId !== id) {
      later(() => other.callbacks.join?.(id));
      later(() => callbacks.join?.(otherId));
    }
    return {
      send: (type, data, target) => {
        for (const [otherId, other] of peers) if (otherId !== id && (!target || target === otherId) && !other.closed) {
          queueMicrotask(() => other.callbacks.message?.(type, data, id));
        }
      },
      onMessage: fn => { callbacks.message = fn; },
      onJoin: fn => { callbacks.join = fn; },
      onLeave: fn => { callbacks.leave = fn; },
      peers: () => [...peers.keys()].filter(otherId => otherId !== id),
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

const wait = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));
const profile = name => ({ name, avatar: 2, color: 3, wins: 4, outfit: 5, buyIn: 999999 });
const listed = (code = '0123456789abcdef0123456789abcdef') => ({ code, small: 10, big: 20, count: 2, listed: true });
const last = (events, status = 'online') => events.filter(item => item.status === status).at(-1);

test('presence connects simulated browsers, sanitizes profiles, and exposes only listed table metadata', async () => {
  const network = new FakeNetwork();
  const hostEvents = [], guestEvents = [];
  const host = presence({ local: network.transport(), onChange: event => hostEvents.push(event) });
  const guest = presence({ local: network.transport(), onChange: event => guestEvents.push(event) });
  try {
    assert.equal(hostEvents[0].status, 'connecting');
    assert.equal(host.update({ profile: profile('Host'), table: listed() }), true);
    assert.equal(guest.update({ profile: profile('Guest'), table: null }), true);
    await wait(15);
    const guestHost = last(guestEvents).players.find(item => item.profile.name === 'Host');
    assert.deepEqual(guestHost.table, { small: 10, big: 20, count: 2 });
    assert.equal('code' in guestHost.table, false);
    assert.deepEqual(guestHost.profile, { name: 'Host', avatar: 2, color: 3, wins: 4, outfit: 5 });
    assert.equal('buyIn' in guestHost.profile, false);
  } finally { guest.close(); host.close(); }
});

test('guest requests a listed seat, host approves by targeted invite, and decline is targeted', async () => {
  const network = new FakeNetwork();
  const hostEvents = [], guestEvents = [], invites = [], notices = [];
  const host = presence({ local: network.transport(), onChange: event => hostEvents.push(event), onNotice: message => notices.push(`host:${message}`) });
  const guest = presence({ local: network.transport(), onChange: event => guestEvents.push(event), onInvite: invite => invites.push(invite), onNotice: message => notices.push(`guest:${message}`) });
  const stranger = presence({ local: network.transport() });
  try {
    host.update({ profile: profile('Host'), table: listed('0123456789abcdef0123456789abcdee') });
    guest.update({ profile: profile('Guest'), table: null });
    stranger.update({ profile: profile('Stranger'), table: null });
    await wait(15);
    const hostPlayer = guestEvents.at(-1).players.find(item => item.profile.name === 'Host');
    assert.ok(hostPlayer);
    assert.equal(guest.request(hostPlayer.id), true);
    await wait(10);
    assert.equal(hostEvents.at(-1).players.find(item => item.profile.name === 'Guest').requested, true);
    const guestId = hostEvents.at(-1).players.find(item => item.profile.name === 'Guest').id;
    assert.equal(host.invite(guestId), true);
    await wait(10);
    assert.deepEqual(invites, [{ id: hostPlayer.id, profile: { name: 'Host', avatar: 2, color: 3, wins: 4, outfit: 5 }, code: '0123456789abcdef0123456789abcdee', small: 10, big: 20 }]);
    assert.equal(guest.decline(hostPlayer.id), true);
    await wait(10);
    assert.ok(notices.some(message => message.includes('declined')));
    assert.equal(stranger.close(), true);
  } finally { guest.close(); host.close(); stranger.close(); }
});

test('unlisted hosts can directly invite, requests bind to listing identity, and peers leave cleanly', async () => {
  const network = new FakeNetwork();
  const invites = [], guestEvents = [], hostEvents = [];
  const host = presence({ local: network.transport(), onChange: event => hostEvents.push(event) });
  const guest = presence({ local: network.transport(), onChange: event => guestEvents.push(event), onInvite: invite => invites.push(invite) });
  try {
    host.update({ profile: profile('Host'), table: { ...listed('0123456789abcdef0123456789abcdea'), listed: false } });
    guest.update({ profile: profile('Guest'), table: null });
    await wait(15);
    const hostPlayer = guestEvents.at(-1).players.find(item => item.profile.name === 'Host');
    assert.equal(hostPlayer.table, null);
    assert.equal(guest.request(hostPlayer.id), false);
    const guestId = [...network.rooms.get(LOUNGE_ROOM).keys()].find(id => id !== hostPlayer.id);
    assert.equal(host.invite(guestId), true);
    await wait(10);
    assert.equal(invites[0].code, '0123456789abcdef0123456789abcdea');
    host.update({ profile: profile('Host'), table: { ...listed('0123456789abcdef0123456789abcdeb'), listed: true } });
    await wait(10);
    assert.equal(guest.request(hostPlayer.id), true);
    host.update({ profile: profile('Host'), table: { ...listed('0123456789abcdef0123456789abcdec'), listed: true } });
    await wait(10);
    assert.equal(host.decline(guestId), false);
    assert.equal(guest.close(), true);
    await wait(10);
    assert.equal(hostEvents.at(-1).players.length, 0);
  } finally { guest.close(); host.close(); }
});

test('invalid profiles, table settings, and room codes never enter the lounge', async () => {
  const network = new FakeNetwork();
  const events = [];
  const link = presence({ local: network.transport(), onChange: event => events.push(event) });
  try {
    assert.equal(link.update({ profile: { name: '', buyIn: 50 }, table: null }), false);
    assert.equal(link.update({ profile: profile('Player'), table: { ...listed(), code: 'not-a-room-code' } }), false);
    assert.equal(link.update({ profile: profile('Player'), table: { ...listed(), small: 20, big: 10 } }), false);
    assert.equal(link.update({ profile: profile('Player'), table: null }), true);
    await wait(10);
    assert.equal(events.at(-1).players.length, 0);
  } finally { link.close(); }
});


test('an outstanding offer expires and cannot follow a host to a different table',async()=>{
  const net=new FakeNetwork(),events=[],offers=[];
  const host=presence({local:net.transport()});
  const guest=presence({local:net.transport(),onChange:e=>events.push(e),onInvite:offer=>offers.push(offer)});
  try{
    host.update({profile:profile('Host'),table:listed()});
    guest.update({profile:profile('Guest'),table:null});
    await wait(15);
    const peer=last(events).players[0];
    assert.equal(peer.hosting,true);
    const other=[...net.rooms.get(LOUNGE_ROOM).keys()].find(id=>id!==peer.id);
    assert.ok(host.invite(other));await wait(5);
    assert.equal(last(events).players[0].incoming,true);
    assert.equal(offers.length,1);
    host.update({profile:profile('Host'),table:listed('a'.repeat(32))});await wait(5);
    assert.equal(last(events).players[0].incoming,false);
    assert.ok(!host.invite(other),'rapid invitation rejected');
    assert.equal(offers.length,1);
  }finally{host.close();guest.close()}
});

test('a heartbeat re-announces availability after a suspended tab was aged out',async t=>{
  t.mock.timers.enable({apis:['Date','setInterval'],now:1730000000000});
  const net=new FakeNetwork(),events=[];
  const host=presence({local:net.transport()});
  const guest=presence({local:net.transport(),onChange:e=>events.push(e)});
  try{
    host.update({profile:profile('Host'),table:listed()});
    guest.update({profile:profile('Guest'),table:null});
    await wait(10);
    assert.equal(last(events).players.length,1);
    t.mock.timers.tick(25000);
    assert.equal(last(events).players.length,0);
    await wait(10);
    assert.equal(last(events).players[0].profile.name,'Host');
    assert.equal(last(events).players[0].table.count,2);
  }finally{guest.close();host.close()}
});
