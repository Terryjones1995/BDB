import { openTransport } from '../chess/net.js';

const LOUNGE_ROOM = 'velvet-ace-poker-lounge-v1';
const MAX_PLAYERS = 128;
const MAX_MESSAGE_BYTES = 8192;
const HEARTBEAT_MS = 5000;
const STALE_MS = 20000;
const REQUEST_MS = 15000;
const INVITE_MS = 30000;
const SPAM_MS = 2000;
const LISTING_RE = /^[0-9a-f]{24}$/;
const CODE_RE = /^[0-9a-f]{32}$/;

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const clone = value => {
  try { return structuredClone(value); } catch { return JSON.parse(JSON.stringify(value)); }
};
const validInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const validId = value => typeof value === 'string' && value.length > 0 && value.length <= 128;
const validString = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max
  && !/[\u0000-\u001f\u007f]/.test(value);
const boundedMessage = value => {
  try { return JSON.stringify(value).length <= MAX_MESSAGE_BYTES; } catch { return false; }
};

function newListing(){
  const values=globalThis.crypto.getRandomValues(new Uint8Array(12));
  return Array.from(values,value=>value.toString(16).padStart(2,'0')).join('');
}

function sanitizeProfile(value) {
  if (!isRecord(value) || !validString(value.name, 24)) return null;
  const fields = { name: value.name };
  const numbers = [
    ['avatar', 0, 16, 0],
    ['color', 0, 7, 0],
    ['wins', 0, 10000000, 0],
    ['outfit', 0, 255, 0],
  ];
  for (const [key, min, max, fallback] of numbers) {
    if (value[key] !== undefined && !validInt(value[key], min, max)) return null;
    fields[key] = value[key] === undefined ? fallback : value[key];
  }
  return fields;
}

function sanitizeTable(value) {
  if (value === null) return null;
  if (!isRecord(value) || typeof value.code !== 'string' || !CODE_RE.test(value.code)
    || !validInt(value.small, 1, 10000) || !validInt(value.big, 1, 10000)
    || value.small >= value.big || !validInt(value.count, 0, 6)
    || typeof value.listed !== 'boolean') return null;
  return {
    code: value.code,
    small: value.small,
    big: value.big,
    count: value.count,
    listed: value.listed,
  };
}

function publicTable(value) {
  if (!value || !value.listed || value.count >= 6) return null;
  return { small: value.small, big: value.big, count: value.count };
}

function validPublicTable(value) {
  return value === null || (isRecord(value) && Object.keys(value).every(key => ['small', 'big', 'count'].includes(key))
    && Object.keys(value).length === 3 && validInt(value.small, 1, 10000)
    && validInt(value.big, 1, 10000) && value.small < value.big && validInt(value.count, 0, 5));
}

function presence({ local, onChange, onInvite, onNotice } = {}) {
  const change = typeof onChange === 'function' ? onChange : () => {};
  const inviteCallback = typeof onInvite === 'function' ? onInvite : () => {};
  const notice = typeof onNotice === 'function' ? onNotice : () => {};
  let selfId;
  let room = null;
  let closed = false;
  let status = 'connecting';
  let timer = null;
  let currentProfile = null;
  let currentTable = null;
  let currentListing = null;
  let currentTableKey = null;
  let ownHosting = false;
  const peers = new Map();

  const emit = nextStatus => {
    if (closed) return;
    status = nextStatus;
    const players = [...peers.values()].map(peer => ({
      id: peer.id,
      profile: clone(peer.profile),
      table: peer.table ? clone(peer.table) : null,
      requested: !!peer.requested,
      asking: !!peer.asking,
      invited: !!peer.invited,
      hosting: peer.host,
      incoming: peer.receivedInviteUntil>Date.now(),
    }));
    change({ status: nextStatus, players });
  };

  const send = (type, data, target) => {
    if (closed || !room || !boundedMessage(data)) return false;
    try { room.send(type, data, target); return true; } catch { return false; }
  };

  const live = peer => peer && Date.now() - peer.seen <= STALE_MS;
  const clearPeerState = peer => {
    peer.requested = false;
    peer.asking = false;
    peer.invited = false;
    peer.requestUntil = 0;
    peer.inviteUntil = 0;
    peer.receivedInviteUntil = 0;
  };
  const removePeer = (id, announce = true) => {
    const peer = peers.get(id);
    if (!peer) return false;
    peers.delete(id);
    if (announce) emit(status === 'error' ? 'error' : 'online');
    return true;
  };

  const announce = target => {
    if (!currentProfile || !room) return false;
    const data = {
      v: 1,
      profile: clone(currentProfile),
      table: publicTable(currentTable),
      host: ownHosting,
      // This is an opaque binding for seat requests, never the private room code.
      listing: ownHosting ? currentListing : null,
      ...(target ? { to: target } : {}),
    };
    return send('presence', data, target);
  };

  const announceAll = () => { if (room) announce(); };

  const validAnnouncement = (data, from) => isRecord(data) && data.v === 1 && validId(from)
    && from !== selfId && boundedMessage(data) && sanitizeProfile(data.profile)
    && validPublicTable(data.table) && typeof data.host === 'boolean'
    && (data.listing === null || (typeof data.listing === 'string' && LISTING_RE.test(data.listing)))
    && (!data.to || data.to === selfId);

  const receiveAnnouncement = (data, from) => {
    if (!validAnnouncement(data, from)) return false;
    if (!peers.has(from) && peers.size >= MAX_PLAYERS) return false;
    const profile = sanitizeProfile(data.profile);
    const previous = peers.get(from);
    const listing = data.listing;
    const peer = previous || {id:from};
    if (!previous || previous.listing!==listing) clearPeerState(peer);
    else if(JSON.stringify(profile)===JSON.stringify(peer.profile)
      && JSON.stringify(data.table)===JSON.stringify(peer.table)&&peer.host===data.host){
      peer.seen=Date.now();
      return true;
    }
    peer.profile = profile;
    peer.table = data.table ? { small: data.table.small, big: data.table.big, count: data.table.count } : null;
    peer.listing = listing;
    peer.host = data.host;
    peer.seen = Date.now();
    peers.set(from, peer);
    emit(status === 'error' ? 'error' : 'online');
    return true;
  };

  const validTargetMessage = (data, from) => isRecord(data) && data.v === 1 && data.to === selfId
    && validId(from) && from !== selfId && boundedMessage(data) && peers.has(from) && live(peers.get(from));

  const receiveRequest = (data, from) => {
    if (!validTargetMessage(data, from) || typeof data.listing !== 'string' || !LISTING_RE.test(data.listing)) return false;
    if (!ownHosting || !currentTable || !currentTable.listed || currentTable.count >= 6 || data.listing !== currentListing || peers.get(from).host) return false;
    const peer = peers.get(from);
    if (peer.requested && peer.requestUntil > Date.now()) return false;
    if (peer.lastRequestAt && Date.now() - peer.lastRequestAt < SPAM_MS) return false;
    const pending = [...peers.values()].filter(item => item.requested && item.requestUntil > Date.now()).length;
    if (pending >= 5) return false;
    peer.requested = true;
    peer.requestUntil = Date.now() + REQUEST_MS;
    peer.lastRequestAt = Date.now();
    emit('online');
    return true;
  };

  const receiveInvite = (data, from) => {
    if (!validTargetMessage(data, from) || typeof data.code !== 'string' || !CODE_RE.test(data.code)
      || !validInt(data.small, 1, 10000) || !validInt(data.big, 1, 10000)
      || data.small >= data.big || typeof data.listing !== 'string' || !LISTING_RE.test(data.listing)) return false;
    const peer = peers.get(from);
    if (!peer.host || data.listing !== peer.listing || peer.receivedInviteUntil > Date.now()) return false;
    peer.receivedInviteUntil = Date.now() + INVITE_MS;
    peer.asking = false;
    peer.requestUntil = 0;
    emit('online');
    inviteCallback({ id: from, profile: clone(peer.profile), code: data.code, small: data.small, big: data.big });
    return true;
  };

  const receiveDecline = (data, from) => {
    if (!validTargetMessage(data, from) || !['request', 'invite'].includes(data.kind)) return false;
    const peer = peers.get(from);
    const wasAsking = peer.asking;
    const wasInvited = peer.invited;
    clearPeerState(peer);
    emit('online');
    if (wasAsking || wasInvited) notice(data.kind === 'request' ? 'Your seat request was declined.' : 'Your invitation was declined.');
    return true;
  };

  const receive = (type, data, from) => {
    if (closed || !validId(from) || from === selfId) return;
    if (type === 'presence') { receiveAnnouncement(data, from); return; }
    if (type === 'presence-request') { receiveRequest(data, from); return; }
    if (type === 'presence-invite') { receiveInvite(data, from); return; }
    if (type === 'presence-decline') { receiveDecline(data, from); return; }
    if (type === 'presence-bye') removePeer(from);
  };

  const sweep = () => {
    if (closed) return;
    const now = Date.now();
    let changed = false;
    for (const [id, peer] of peers) {
      if (!live(peer)) { peers.delete(id); changed = true; continue; }
      if (peer.requested && peer.requestUntil <= now) { peer.requested = false; peer.requestUntil = 0; changed = true; }
      if (peer.asking && peer.requestUntil <= now) { peer.asking = false; peer.requestUntil = 0; changed = true; }
      if (peer.invited && peer.inviteUntil <= now) { peer.invited = false; peer.inviteUntil = 0; changed = true; }
      if (peer.receivedInviteUntil && peer.receivedInviteUntil <= now) { peer.receivedInviteUntil = 0; changed = true; }
    }
    if (changed) emit(status === 'error' ? 'error' : 'online');
    // Re-announce after a sleeping tab wakes or the initial handshake was missed.
    announceAll();
  };

  const fail = () => {
    if (closed) return;
    if (timer) clearInterval(timer);
    timer = null;
    emit('error');
  };

  const start = source => {
    const resolved = source && typeof source.join === 'function' ? Promise.resolve(source) : openTransport(source === undefined ? false : source);
    resolved.then(nextTransport => {
      if (closed) return;
      if (!nextTransport || typeof nextTransport.join !== 'function') throw new Error('Presence transport is unavailable');
      if(!validId(nextTransport.selfId))throw Error('Unknown transport identity');
      selfId=nextTransport.selfId;
      room=nextTransport.join(LOUNGE_ROOM,problem=>{
        if(validId(problem?.peerId)&&!room?.peers().includes(problem.peerId))removePeer(problem.peerId);
      });
      if (!room || typeof room.send !== 'function') throw new Error('Presence room is unavailable');
      room.onMessage?.(receive);
      room.onJoin?.(id => { if (validId(id) && id !== selfId) announce(id); });
      room.onLeave?.(id => removePeer(id));
      status = 'online';
      emit('online');
      announceAll();
      timer = setInterval(sweep, HEARTBEAT_MS);
    }).catch(fail);
  };

  const update = value => {
    if (closed || !isRecord(value)) return false;
    const profile = sanitizeProfile(value.profile);
    const rawTable = value.table === undefined ? null : value.table;
    const table = sanitizeTable(rawTable);
    if (!profile || rawTable !== null && table === null) return false;
    const nextTableKey = table ? `${table.code}\u0000${table.small}\u0000${table.big}\u0000${table.listed}` : null;
    const becameUnavailable = !!currentTable && !!table
      && currentTable.count < 6 && table.count >= 6;
    const changed=nextTableKey!==currentTableKey||becameUnavailable;
    if (changed) {
      currentListing = table ? newListing() : null;
      for (const peer of peers.values()) {
        peer.requested = false;
        peer.invited = false;
        peer.requestUntil = 0;
        peer.inviteUntil = 0;
      }
    }
    currentTableKey = nextTableKey;
    currentProfile = profile;
    currentTable = table;
    ownHosting = !!table;
    if (room)announceAll();
    if(changed)emit(status);
    return true;
  };

  const request = id => {
    if (closed || status !== 'online' || !validId(id) || id === selfId) return false;
    const peer = peers.get(id);
    if (!live(peer) || !peer.host || !peer.table || !peer.listing || peer.table.count >= 6) return false;
    const now = Date.now();
    if (peer.asking && peer.requestUntil > now) return false;
    if (peer.lastRequestAt && now - peer.lastRequestAt < SPAM_MS) return false;
    peer.asking = true;
    peer.requestUntil = now + REQUEST_MS;
    peer.lastRequestAt = now;
    if (!send('presence-request', { v: 1, to: id, listing: peer.listing }, id)) {
      peer.asking = false;
      peer.requestUntil = 0;
      return false;
    }
    emit('online');
    return true;
  };

  const invite = id => {
    if (closed || status !== 'online' || !validId(id) || id === selfId || !ownHosting || !currentTable
      || !currentTable.code || currentTable.count >= 6) return false;
    const peer = peers.get(id);
    if (!live(peer)||peer.host) return false;
    const now = Date.now();
    if (peer.invited && peer.inviteUntil > now) return false;
    if (peer.lastInviteAt && now - peer.lastInviteAt < SPAM_MS) return false;
    const payload = { v: 1, to: id, code: currentTable.code, small: currentTable.small, big: currentTable.big, listing: currentListing };
    if (!send('presence-invite', payload, id)) return false;
    peer.invited = true;
    peer.inviteUntil = now + INVITE_MS;
    peer.lastInviteAt = now;
    peer.requested = false;
    peer.requestUntil = 0;
    emit('online');
    return true;
  };

  const decline = id => {
    if (closed || status !== 'online' || !validId(id) || id === selfId) return false;
    const peer = peers.get(id);
    if (!live(peer)) return false;
    let kind = null;
    if (peer.requested || peer.invited) kind = peer.requested ? 'request' : 'invite';
    else if (peer.asking || peer.receivedInviteUntil > Date.now()) kind = peer.asking ? 'request' : 'invite';
    if (!kind) return false;
    if (!send('presence-decline', { v: 1, to: id, kind }, id)) return false;
    peer.requested = false;
    peer.asking = false;
    peer.invited = false;
    peer.requestUntil = 0;
    peer.inviteUntil = 0;
    peer.receivedInviteUntil = 0;
    emit('online');
    return true;
  };

  const close = () => {
    if (closed) return false;
    closed = true;
    if (timer) clearInterval(timer);
    timer = null;
    try { room?.send('presence-bye', { v: 1 }); } catch {}
    try { room?.leave?.(); } catch {}
    peers.clear();
    return true;
  };

  emit('connecting');
  start(local);
  return { update, request, invite, decline, close };
}

export { LOUNGE_ROOM };
export { presence };
