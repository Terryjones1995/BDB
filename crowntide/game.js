import { ISLANDS, GOAL, CAP, newGame, isValid, preview, play, chooseAction } from './rules.mjs';
import { chart } from './chart.js';
import { connect, createCode } from './online.mjs';

BDB.init({game:'crowntide'});
const $=id=>document.getElementById(id);
const sheet=$('sheet'), primary=$('primary');
const classes=['blue','red','gold'];
const SAVE='bdb-crowntide-v1';
const local=new URLSearchParams(location.search).get('net')==='local';
const map=chart(select,deselect);
let state, match=null, from=null, to=null, amount=0, pending=false;
let botTimer, toastTimer, panel, records=[], latest='', saved=true;
const me=()=>match?.role==='join'?2:0;
const names=()=>!match?['You','BDB','Pip']:me()===0?['You','BDB','Guest']:['Host','BDB','You'];
const connected=()=>!match||match.status==='connected';
const finished=()=>state.winner!==null;
const myTurn=()=>connected()&&!pending&&!finished()&&state.turn===me();
const automatic=()=>!finished()&&connected()&&(!match?state.turn!==0:match.role==='host'&&state.turn===1);
const count=(i)=>state.islands.filter(s=>s.owner===i).length;
const recruit=()=>({type:'recruit',to:from});
const sail=(n=amount,destination=to)=>({type:'sail',from,to:destination,amount:n});
const islandName=i=>ISLANDS[i].name;

function toast(message) {
  clearTimeout(toastTimer);
  $('toast').textContent=message;
  $('toast').hidden=!message;
  toastTimer=setTimeout(()=>$('toast').hidden=true,2200);
}
function open(id,title) {
  panel=id;
  $('title').textContent=title;
  for (const el of sheet.querySelectorAll('.sheet-inner > div')) el.hidden=el.id!==id;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop=0;
}
function close() { sheet.close(); }
$('close').onclick=$('understood').onclick=close;
sheet.addEventListener('close',()=>{panel=null;schedule()});
sheet.onclick=e=>{if(e.target===sheet)close()};
$('help').onclick=()=>open('instructions','How to play');
$('settings').onclick=()=>{
  for (const option of document.querySelectorAll('input[name=skill]')) option.checked=option.value===state.difficulty;
  $('new-warning').textContent=match?'Leave this room to start a new solo game.':saved?'Starting a new game replaces your solo save.':'This browser is blocking saves. Keep this tab open to keep playing.';
  $('newGame').disabled=!!match;
  open('options','Game options');
};
const soundLabel=()=>$('mute').textContent=BDB.sfx.muted?'Sound off · Enable':'Sound on · Mute';
$('mute').onclick=()=>{BDB.sfx.toggle();soundLabel();BDB.sfx.pop()};
soundLabel();

function save() {
  const raw=JSON.stringify(state);
  BDB.store.set(SAVE,raw);
  const stored=BDB.store.get(SAVE)===raw;
  if (!stored && saved) toast('Storage unavailable. Keep this tab open.');
  saved=stored;
}
function solo(create=false) {
  const chosen=document.querySelector('input[name=skill]:checked').value;
  let previous;
  if (!create) {
    try { previous=JSON.parse(BDB.store.get(SAVE)); } catch { /* Corrupt save. */ }
  }
  state=isValid(previous)?previous:newGame(Date.now(),chosen);
  if (!isValid(previous)) save();
  for (const option of document.querySelectorAll('input[name=skill]')) option.checked=option.value===state.difficulty;
  resetBoard();
  paint();
  if (finished()) results();
  schedule();
}
function resetBoard(){
  clearTimeout(botTimer);
  map.stop();
  from=to=null;
  pending=false;
  records=[];
  latest='';
  toast('');
}
$('newGame').onclick=()=>{if (!match) {close();solo(true);BDB.sfx.pop()}};

function routes() {
  const paths=new Map();
  if (from===null) return paths;
  for (const id of ISLANDS[from].neighbors) {
    const amounts=[];
    for (let n=1;n<state.islands[from].ships;n++) {
      if (preview(state,sail(n,id))) amounts.push(n);
    }
    if (amounts.length) paths.set(id,amounts);
  }
  return paths;
}
function deselect() {
  if (from===null) return;
  from=to=null;
  paint();
}
function select(i) {
  if (!myTurn()) return;
  const own=state.islands[i].owner===me();
  if (from===i) {deselect();return}
  const choices=routes().get(i);
  if (choices) {
    to=to===i?null:i;
    amount=choices.at(-1);
  } else if (own) {
    from=i;to=null;
  } else {
    const hint=from===null?'Choose one of your islands first.':state.islands[from].ships===1?'Recruit here first. One ship must stay behind.':'Choose a highlighted neighbor.';
    toast(islandName(i)+' · '+hint);
    return;
  }
  toast('');
  BDB.sfx.tick();
  paint();
}
$('cancel').onclick=deselect;
document.addEventListener('keydown',e=>{
  if (sheet.open||from===null) return;
  if (e.key==='Escape') {
    const id=from;
    if (to!==null) {to=null;paint()} else deselect();
    $('isle-'+id).focus();
  }
});
function adjust(delta) {
  if (!myTurn()||to===null) return;
  if (preview(state,sail(amount+delta))) {
    amount+=delta;
    BDB.sfx.tick();
    paint();
  }
}
$('less').onclick=()=>adjust(-1);
$('more').onclick=()=>adjust(1);

function message(title,detail,button,enabled=true,arrow=false){
  $('headline').textContent=title;
  $('detail').textContent=detail;
  primary.firstElementChild.textContent=button;
  primary.lastElementChild.style.display=arrow?'block':'none';
  primary.disabled=!enabled;
}
function controls(paths) {
  const player=state.turn;
  const sending=to!==null;
  $('dock').classList.toggle('sending',sending);
  $('cancel').hidden=from===null;
  $('amount').hidden=!sending;
  if (!connected()) return message('Online match paused','Open the room for connection details.','Room');
  if (finished()) return message('Voyage complete',resultLine(),'Results');
  if (pending) return message('Sending order…','Waiting for confirmation.','Sending',false);
  if (!myTurn()) {
    const watching=!count(me());
    return message(watching?'Your fleet is out':names()[player]+' is sailing',latest||'Waiting for the next order…','Voyage log');
  }
  if (from===null) {
    const color=me()===0?'blue':'gold';
    return message('Select a '+color+' island',state.recruited?'Choose a neighbor to move or capture.':'Hold lighthouses to earn '+GOAL+' crowns.','End turn',true,true);
  }
  if (!sending) {
    const result=preview(state,recruit());
    const source=state.islands[from];
    const detail=paths.size?'Choose a highlighted island to sail.':result?'Recruit ships here to set sail.':'Pick a different island to sail from.';
    return message(islandName(from)+' · '+source.ships+(source.ships===1?' ship':' ships'),detail,result?'Recruit +'+result.amount:state.recruited?'Recruited':'Full fleet',!!result);
  }
  const result=preview(state,sail());
  const choices=paths.get(to);
  $('less').disabled=amount===choices[0];
  $('more').disabled=amount===choices.at(-1);
  $('ships').textContent=amount;
  const verb={capture:'Capture',move:'Move',raid:'Raid'}[result.kind];
  const support=result.support?' + '+result.support+' support':'';
  const attack=amount+support+' vs '+state.islands[to].ships;
  const detail=result.kind==='move'?'Reinforce to '+result.remaining+' of '+CAP+' ships.':
    attack+' · '+(result.kind==='raid'?result.remaining+(result.remaining===1?' defender left':' defenders left'):result.remaining+(result.remaining===1?' survives':' survive'));
  message(islandName(from)+' → '+islandName(to),detail,verb);
}
function paint() {
  const playerNames=names();
  document.querySelectorAll('.captain').forEach((el,i)=>{
    el.querySelector('.name').textContent=playerNames[i];
    el.querySelector('b').textContent=state.crowns[i];
    el.classList.toggle('active',!finished()&&i===state.turn);
    el.classList.toggle('eliminated',!count(i));
    el.setAttribute('aria-label',playerNames[i]+', '+state.crowns[i]+' crowns, '+count(i)+' islands');
  });
  $('round').textContent=state.round;
  $('online').querySelector('span').textContent=match?(connected()?'Online':'Room'):'Play online';
  $('online').setAttribute('aria-label',match?'Online room':'Play online');
  $('turn').parentElement.className='turn '+classes[state.turn];
  $('turn').textContent=finished()?'Final':state.turn===me()?'Your turn':playerNames[state.turn]+'’s turn';
  document.querySelectorAll('.pips i').forEach((el,i)=>el.classList.toggle('lit',i<state.orders));
  document.querySelector('.pips').setAttribute('aria-label',state.orders+' orders left');
  const paths=routes();
  controls(paths);
  map.update({state,from,to,names:playerNames,targets:paths});
}

function describe(prev,action) {
  const r=preview(prev,action);
  if (!r) return '';
  const captain=names()[prev.turn];
  if (r.kind==='end') return captain+' ended the turn';
  const where=islandName(r.to);
  if (r.kind==='recruit') return captain+' recruited '+r.amount+' at '+where;
  const verb={capture:'captured',raid:'raided',move:'reinforced'}[r.kind];
  return captain+' '+verb+' '+where+' from '+islandName(r.from);
}
function accept(next,action) {
  const prev=state;
  const delta=describe(prev,action);
  state=next;
  from=to=null;
  if (delta) {
    latest=delta;
    records.unshift({owner:prev.turn,text:delta});
    records.length=Math.min(24,records.length);
  }
  if (!match) save();
  paint();
  if (delta) {
    map.animate(action,prev.turn);
    const earned=state.crowns[state.turn]-prev.crowns[state.turn];
    if (earned>0) toast(names()[state.turn]+' earned '+earned+' crown'+(earned===1?'':'s'));
    else if (!finished()&&prev.turn!==me()&&state.turn===me()) toast(delta);
    else if (prev.turn===me()&&action.type!=='end'&&!finished()) toast(delta);
    if (!finished()) {
      if (state.turn===me()&&prev.turn!==me()) BDB.sfx.good();
      else if (action.type!=='end') BDB.sfx.pop();
    }
  }
  if (finished()) {
    if (!match) BDB.addScore(state.crowns[me()]);
    if (state.winner===me()) BDB.sfx.big(); else BDB.sfx.bad();
    results();
  }
  schedule();
}
function submit(action) {
  if (!preview(state,action)||!connected()||pending) return;
  if (!match) return accept(play(state,action),action);
  pending=match.role==='join';
  if (!match.connection.submit(action)) {
    pending=false;
    toast('Order not sent. Check your connection.');
  }
  paint();
}
primary.onclick=()=>{
  if (!connected()) return lobby();
  if (finished()) return results();
  if (!myTurn()) return journal();
  submit(from===null?{type:'end'}:to===null?recruit():sail());
};
function schedule() {
  clearTimeout(botTimer);
  if (!automatic()||(!match&&(document.hidden||sheet.open))) return;
  botTimer=setTimeout(()=>{
    if (automatic()&&(match||(!sheet.open&&!document.hidden))) submit(chooseAction(state));
  },BDB.reduced?360:850);
}
document.addEventListener('visibilitychange',schedule);

function journal(){
  $('summary').textContent='Round '+state.round+' · '+state.difficulty+' rivals · '+(records.length?'Latest orders this visit':'No orders this visit yet');
  $('events').replaceChildren(...records.map(({text,owner})=>{
    const row=document.createElement('li');
    row.className=classes[owner];
    row.textContent=text;
    return row;
  }));
  open('history','Voyage log');
}
$('journal').onclick=journal;
function resultLine() {
  if (state.winner===-1) return 'The fleets finished level.';
  const why={'seven crowns':'won the crown race','last captain standing':'outlasted every other captain','round limit tiebreak':'won on the final count'};
  return names()[state.winner]+' '+why[state.reason]+'.';
}
function results(){
  $('outcome').textContent=resultLine()+' Round '+state.round+'.';
  $('quip').textContent=state.winner===1?'“Two points a game. Seven crowns a voyage.”':state.winner===-1?'“Overtime? I just clocked out.”':'“I was saving my good ships for the playoffs.”';
  $('scores').replaceChildren(...names().map((name,i)=>{
    const row=document.createElement('li');
    const score=document.createElement('b');
    score.textContent=state.crowns[i]+(state.crowns[i]===1?' crown':' crowns')+' · '+count(i)+(count(i)===1?' island':' islands');
    row.append(name,score);
    return row;
  }));
  $('again').textContent=match?'Return to solo':'Play again';
  open('finish',state.winner===me()?'Victory!':state.winner===-1?'A draw':'Defeat');
}
$('again').onclick=()=>{if (match) leave();else {close();solo(true)}};

// Room links use the URL fragment so the game host never receives the code.
// Solo progress remains separate from each tab's online match.
const inviteURL=code=>location.href.split('#')[0]+'#join='+code;
function lobby() {
  const status=match?.status;
  const host=match?.role==='host';
  const notes={
    waiting:host?'Send the link to one friend. You’re blue. They’ll command gold.':'Looking for the host. You’ll command gold.',
    connected:'You command '+(host?'blue':'gold')+'. BDB commands red. Both players are connected.',
    disconnected:'Connection lost. Orders are paused until both captains return.',
    full:'The gold fleet already has a captain. Ask your friend to create a new room.',
    error:'This room could not open. Check your connection and tab storage, or start a new room.'
  };
  $('net-note').textContent=notes[status]||'Invite one friend to command gold. You play blue, BDB plays red, and your solo game stays saved.';
  $('net-detail').textContent=!match?'Both players need this game open. The invite uses a direct browser connection.':
    status==='connected'?'You can refresh this tab to rejoin. Keep the tab open until the match ends.':
    status==='waiting'||status==='disconnected'?'If it takes more than 30 seconds, reconnect. Some networks block direct play.':'';
  $('host').hidden=!!match;
  $('leave').hidden=!match;
  $('retry').hidden=!['waiting','error','disconnected'].includes(status);
  $('linkBox').hidden=!host||status!=='waiting';
  if (host) $('share').value=inviteURL(match.code);
  $('copy').textContent='Copy link';
  open('lobby',!match?'Play online':status==='connected'?'Captains online':host?'Your room':'Join a friend');
}
function enter(role,code,initial) {
  match?.connection?.close();
  resetBoard();
  const room={role,code,status:'waiting'};
  match=room;
  state=initial||newGame();
  history.replaceState(null,'','#'+role+'='+code);
  lobby();
  paint();
  room.connection=connect({role,code,initial,local,onUpdate(update) {
    if (match!==room) return;
    pending=false;
    const previous=room.status;
    room.status=update.status;
    if (update.state && update.action && connected()) {
      accept(update.state,update.action);
      return;
    }
    if (update.state) state=update.state;
    from=to=null;
    paint();
    if (connected()) {
      if (panel==='lobby') close();
      if (previous!=='connected') toast('Connected · You command '+(me()===0?'blue':'gold'));
      if (finished()) results();
    } else if (!finished()&&(panel==='lobby'||previous!==room.status)) lobby();
    schedule();
  }});
}
function leave() {
  const connection=match?.connection;
  match=null;
  connection?.close();
  history.replaceState(null,'',location.pathname+location.search);
  close();
  solo();
}
$('online').onclick=lobby;
$('host').onclick=()=>enter('host',createCode(),newGame(Date.now(),state.difficulty));
$('leave').onclick=leave;
$('retry').onclick=()=>{if (match) location.reload()};
$('share').onclick=()=>$('share').select();
$('copy').onclick=async()=>{
  try {
    await navigator.clipboard.writeText($('share').value);
    $('copy').textContent='Link copied';
  } catch {
    $('share').select();
    $('copy').textContent='Select and copy the link above';
  }
};
function route() {
  const invite=/^#(host|join)=([0-9a-f]{32})$/.exec(location.hash);
  if (invite) enter(invite[1],invite[2]);
  else if (match) leave();
  else solo();
}
window.addEventListener('hashchange',route);
window.addEventListener('pageshow',e=>{if(e.persisted&&match)route()});
window.addEventListener('pagehide',()=>{match?.connection?.close()});
route();

// A read-only snapshot for the arcade's browser checks.
window.__game={get state(){return structuredClone(state)},get status(){return match?.status||'solo'},get seat(){return me()}};
