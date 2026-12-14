import { openTransport } from '../chess/net.js';
import { ISLANDS, CAP, LIMIT, isValid, play } from './rules.mjs';

// The invitation is for discovery only. The first guest gets a separate
// pairing key over the direct channel. A reloaded tab proves it still owns
// its seat without sending that key to everyone who knows the invitation.
const TOKEN=/^[0-9a-f]{32}$/;
const token=value=>typeof value==='string' && TOKEN.test(value);
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
export const createCode=()=>hex(crypto.getRandomValues(new Uint8Array(16)));

async function proof(pair,role,from,to) {
  const encoder=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',encoder.encode(pair),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const message=encoder.encode(JSON.stringify([role,from,to]));
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC',key,message)));
}

const validRev=n=>Number.isInteger(n)&&n>=0&&n<=LIMIT*9;
const index=n=>Number.isInteger(n)&&n>=0&&n<ISLANDS.length;
function validAction(a) {
  if (!a||typeof a!=='object'||Array.isArray(a)) return false;
  const fields=Object.keys(a).length;
  if (a.type==='end') return fields===1;
  if (a.type==='recruit') return fields===2&&index(a.to);
  return a.type==='sail'&&fields===4&&index(a.from)&&index(a.to)&&
    Number.isInteger(a.amount)&&a.amount>=1&&a.amount<CAP;
}
function validSnapshot(data) {
  return data && validRev(data.rev)&&isValid(data.state)&&JSON.stringify(data.state).length<4096;
}

// Only the host advances the simulation, including BDB's red turn.
// A single ordered revision covers all three seats. Guests never predict moves.
export function connect({role,code,initial,local,onUpdate}) {
  const host=role==='host';
  const storageKey='crowntide:v1:'+role+':'+code;
  let room,net,storage,pair=null,peer=null,state=null,rev=0;
  let status='waiting',closed=false,heartbeat,pending,lastSeen=0;
  const emit=(next,action=null)=>{
    if (closed) return;
    status=next;
    clearTimeout(pending);
    pending=null;
    onUpdate({status,state:structuredClone(state),action});
  };
  function save() {
    try {
      storage.setItem(storageKey,JSON.stringify({state,rev,pair}));
      return true;
    } catch {
      emit('error');
      return false;
    }
  }
  function send(type,data,target=peer) {
    if (!closed&&room&&target) room.send(type,data,target);
  }
  function sync(action=null) {
    send('board',{state,rev,action});
  }
  function apply(action,remote) {
    if (!host||!validAction(action)||(state.turn===2)!==remote) return false;
    const next=play(state,action);
    if (!next) return false;
    state=next;
    rev++;
    if (!save()) return false;
    sync(action);
    emit('connected',action);
    return true;
  }
  function submit(action) {
    if (closed||status!=='connected'||!peer||pending) return false;
    if (host) return apply(action,false);
    if (state.turn!==2||!validAction(action)||!play(state,action)) return false;
    pending=setTimeout(()=>send('sync',{}),4700);
    send('order',{action,rev});
    return true;
  }
  function left(id) {
    if (closed||id!==peer) return;
    peer=null;
    emit('disconnected');
  }
  async function knock(id) {
    if (closed||host||typeof id!=='string'||status==='full') return;
    const signature=pair?await proof(pair,'join',net.selfId,id):null;
    send('knock',{signature},id);
  }
  async function welcome(data,from) {
    if (!host || status==='error') return;
    let first=false;
    if (pair) {
      if (!data.signature||data.signature!==await proof(pair,'join',from,net.selfId)) {
        send('full',{},from);
        return;
      }
    } else {
      if (data.signature!==null) return;
      first=true;
      pair=createCode();
      if (!save()) return;
    }
    const signature=first?null:await proof(pair,'host',net.selfId,from);
    if (closed||!room.peers().includes(from)) return;
    peer=from;
    lastSeen=Date.now();
    send('welcome',{pair:first?pair:null,signature,state,rev});
    if (status!=='connected') emit('connected');
  }
  async function join(data,from) {
    if (host||!validSnapshot(data)||data.rev<rev) return;
    if (pair) {
      if (data.signature!==await proof(pair,'host',from,net.selfId)) return;
    } else {
      if (!token(data.pair)) return;
      pair=data.pair;
    }
    if (closed||!room.peers().includes(from)||data.rev<rev) return;
    peer=from;
    lastSeen=Date.now();
    state=data.state;
    rev=data.rev;
    if (save()) emit('connected');
  }
  function receive(data) {
    if (!validSnapshot(data)||data.rev<rev) return;
    if (data.action!==null) {
      if (data.rev===rev) return;
      const expected=validAction(data.action)&&play(state,data.action);
      if (data.rev!==rev+1||!expected||JSON.stringify(expected)!==JSON.stringify(data.state)) {
        send('sync',{});
        return;
      }
    }
    state=data.state;
    rev=data.rev;
    if (save()) emit('connected',data.action);
  }
  function message(type,data,from) {
    if (closed||typeof from!=='string'||!data||typeof data!=='object'||status==='error') return;
    if (type==='knock') return welcome(data,from);
    if (type==='welcome') return join(data,from);
    if (type==='full'&&!host&&!peer&&!pair) return emit('full');
    if (from!==peer||status!=='connected') return;
    lastSeen=Date.now();
    if (type==='bye') left(from);
    if (type==='sync'&&host) sync();
    if (type==='order'&&host&&(data.rev!==rev||!apply(data.action,true))) sync();
    if (type==='board'&&!host) receive(data);
    if (type==='pulse'&&!host&&validRev(data.rev)&&data.rev>rev) send('sync',{});
  }
  function close() {
    if (closed) return;
    send('bye',{});
    closed=true;
    clearTimeout(pending);
    clearInterval(heartbeat);
    room?.leave();
  }
  async function start() {
    if (!token(code)||(!host&&role!=='join')||!crypto.subtle) throw Error('Invalid room');
    storage=globalThis.sessionStorage;
    const saved=JSON.parse(storage.getItem(storageKey));
    if (saved) {
      if (!validSnapshot(saved)||(saved.pair!==null&&!token(saved.pair))) throw Error('Invalid save');
      ({state,rev,pair}=saved);
    } else if (host) {
      if (!isValid(initial)) throw Error('Missing host save');
      state=structuredClone(initial);
      if (!save()) return;
    }
    emit(pair?'disconnected':'waiting');
    net=typeof local?.join==='function'?local:await openTransport(local);
    if (closed) return;
    room=net.join('crown-tide-v1-'+code,()=>{if (!peer) emit('error')});
    room.onMessage(message);
    room.onJoin(knock);
    room.onLeave(left);
    heartbeat=setInterval(()=>{
      if (peer && Date.now()-lastSeen>30000) left(peer);
      if (peer) send('pulse',{rev});
      else if (!host&&status!=='error') room.peers().forEach(knock);
    },5000);
  }
  start().catch(()=>emit('error'));
  return {submit,close};
}
