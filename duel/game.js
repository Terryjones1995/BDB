import {CARDS,STARTERS} from './cards.mjs';
import {newGame,play,isValid,viewFor,validView} from './rules.mjs';
import {chooseAction} from './ai.mjs';
import {connect,createCode} from './online.mjs';
import {$,el,btn,card,modal,inspect,close,toast,confirmChoice,onDismiss} from './ui.js';
import {decks,selected,deckSelect,equip,openBuilder,leaveBuilder} from './decks.js';
import {createTable} from './table.js';
import {snapshot,animateDuel,stopEffects} from './motion.js';

BDB.init({game:'sigil-duel'});
const SAVE='sigil-solo-v1';
const local=new URLSearchParams(location.search).get('net')==='local';
const table=createTable(submit,finish);
const levels=['easy','normal','hard'];
let mode='home',state=null,view=null,level='normal',room=null;
let botTimer,resultTimer,pending=false;
const self=()=>room?.role==='join'?1:0;
const status=()=>room?.status||'solo';
const connected=()=>!room||room.status==='connected';
const canThink=()=>!room&&mode==='duel'&&state?.actor===1&&state.phase!=='over'&&!document.hidden&&!$('modal').open;
function stored(){
  try{
    const saved=JSON.parse(BDB.store.get(SAVE));
    if(levels.includes(saved?.level)&&isValid(saved.state)&&saved.state.phase!=='over')return saved;
  }catch{}
  return null;
}
function save(){
  const raw=JSON.stringify({state,level});
  BDB.store.set(SAVE,raw);
  if(BDB.store.get(SAVE)!==raw)toast('Storage unavailable. Keep this tab open to play.');
}
function refreshHome(){
  $('resume').hidden=!stored();
  $('select-deck').querySelector('b').textContent=selected().name;
}
function screen(name){
  mode=name;
  for(const id of ['home','builder','duel'])$(id).hidden=id!==name;
  $('journal').hidden=name!=='duel';
  $('back').lastElementChild.textContent=name==='home'?'All games':'Menu';
  $('brand').classList.toggle('lobby',name==='home');
  $('shell').dataset.screen=name;
}
function home(){
  clearTimeout(botTimer);clearTimeout(resultTimer);stopEffects();
  const old=room;room=null;
  old?.connection?.close();
  state=view=null;pending=false;
  if(location.hash)history.replaceState(null,'',location.pathname+location.search);
  if($('modal').open)close();
  screen('home');refreshHome();
}
$('back').onclick=e=>{
  if(room){
    e.preventDefault();
    if(view&&view.phase!=='over')confirmChoice('Leave the duel?','Your friend will lose the connection. Keep this tab open if you want to resume.','Leave room',home);
    else home();
  }else if(mode==='builder'){e.preventDefault();leaveBuilder(home)}
  else if(mode==='duel'){e.preventDefault();home()}
};
$('library').onclick=()=>{screen('builder');openBuilder(home)};
function soundLabel(){
  $('audio').setAttribute('aria-label',BDB.sfx.muted?'Enable sound':'Mute sound');
  $('audio').querySelector('use').setAttribute('href',BDB.sfx.muted?'#silence':'#sound');
}
$('audio').onclick=()=>{BDB.sfx.toggle();soundLabel();BDB.sfx.pop()};
soundLabel();

function chooseDeck(){
  const select=el('select');
  select.setAttribute('aria-label','Select a deck');
  deckSelect(select);
  const label=el('label','','Deck');label.append(select);
  return {label,select};
}
$('select-deck').onclick=()=>{
  const {label,select}=chooseDeck();
  const preview=el('div','stack-list choices');
  function render(){
    const deck=decks()[select.value];
    preview.replaceChildren(...deck.extra.map(id=>{
      const holder=btn('',()=>{inspect(id,[btn('Back',()=>$('select-deck').click())])},'bare');
      holder.append(card(id));return holder;
    }));
  }
  select.onchange=render;render();
  modal('Choose deck',label,el('small','','Fusion cards'),preview,btn('Equip deck',()=>{equip(Number(select.value));close();refreshHome()},'primary'));
};
$('how').onclick=()=>{
  modal('How to duel',el('p','','Reduce your rival’s 24 life to zero. If a player must draw from an empty deck, that player loses.'),
    ...[
      ['Build','Use 20 main cards with at least 8 creatures and at most 2 of each card. Pick 4 different Fusions. Starter decks are ready to play.'],
      ['Main','Summon one creature face up or set it in hidden defense. Cast one spell, set up to two traps in the outside spaces, and change each older creature’s stance once.'],
      ['Fusion','Once per turn, combine two matching creatures. At least one must be face up on your field. Use the other from your hand or field. Both go to the grave.'],
      ['Battle','The first turn skips battle. Each attacker can strike once. Attack life directly when the opposing field has no creatures.'],
      ['Attack vs attack','Higher ATK wins. The weaker creature goes to the grave and its player loses the difference in life. A tie destroys both.'],
      ['Attack vs defense','Flip the defender and compare ATK with DEF. Beat its DEF to destroy it. Fall short and lose the difference in life. A tie leaves both standing.'],
      ['Traps','When attacked, use one of your traps or pass. Hidden cards and unused traps stay concealed.'],
      ['Turns','End your turn to let your opponent draw and play. Tap any visible card for its effect. Tap the preview to enlarge it.']
    ].map(([title,text])=>{
      const row=el('div','rule');row.append(el('b','',title+'   '),document.createTextNode(text));return row;
    }),btn('Got it',close,'primary'));
};
$('journal').onclick=()=>{
  const history=el('div','history');
  for(const line of view.log)history.append(el('p','',line));
  if(!history.childElementCount)history.textContent='The opening hands have been dealt.';
  modal('Duel log',el('p','caption','You are '+(self()===0?'Sun':'Moon')+'. Most recent play first.'),history);
};

function solo(){
  const {label,select}=chooseDeck();
  const difficulty=el('select');difficulty.id='difficulty';
  levels.forEach(l=>difficulty.add(new Option(l[0].toUpperCase()+l.slice(1),l)));
  difficulty.value=level;
  const opponent=el('label','','BDB’s skill');opponent.append(difficulty);
  const start=btn('Start duel',()=>{
    equip(Number(select.value));level=difficulty.value;
    close();
    const deck=STARTERS[Math.floor(Math.random()*STARTERS.length)];
    state=newGame(selected(),deck,crypto.getRandomValues(new Uint32Array(1))[0]);
    save();
    update(viewFor(state,0),null,true);
  },'primary');
  start.id='start';
  modal('Play vs BDB',label,opponent,el('p','caption',stored()?'A new duel replaces your current solo save.':'You play first as Sun. BDB draws a starter deck at random.'),start);
}
$('computer').onclick=solo;
$('resume').onclick=()=>{
  const saved=stored();
  if(!saved){refreshHome();return}
  level=saved.level;state=saved.state;update(viewFor(state,0));
};

function schedule(){
  clearTimeout(botTimer);
  if(!canThink())return;
  botTimer=setTimeout(()=>{
    if(!canThink())return;
    const action=chooseAction(viewFor(state,1),level);
    if(action)submit(action);
  },BDB.reduced?230:view.phase==='response'?870:view.log[0]?.includes('fused into')?1480:1040);
}
document.addEventListener('visibilitychange',schedule);
$('modal').addEventListener('close',schedule);
function submit(action){
  if(!action||pending||!connected()||view?.phase==='over')return;
  if(room){
    if(view.actor!==self())return;
    pending=true;
    if(!room.connection.submit(action)){pending=false;toast('Move not sent. Check your connection.')}
    return;
  }
  const next=play(state,action);
  if(!next)return;
  state=next;save();update(viewFor(state,0),action);
}
function update(next,action=null,deal=false){
  if(!next||!validView(next,self()))return;
  const before=view;
  const old=snapshot();
  view=next;pending=false;
  if(mode!=='duel')screen('duel');
  table.render(view,self(),!!room,connected());
  if(connected())animateDuel(old,before,view,self(),action,deal);
  if(next.phase==='over'&&before?.phase!=='over'){
    clearTimeout(botTimer);clearTimeout(resultTimer);
    resultTimer=setTimeout(finish,BDB.reduced?0:900);
    if(next.winner===self())BDB.sfx.big();else BDB.sfx.bad();
  }else schedule();
}
function finish(){
  if(!view||view.phase!=='over')return;
  const outcome=view.winner===-1?'Draw':view.winner===self()?'Victory!':'Defeat';
  const summary=el('div','hero-stats');
  for(const i of [self(),1-self()]){
    const item=el('span');
    item.append(el('small','',i===self()?'Your life':room?'Rival life':'BDB life'),el('strong','',view.players[i].life));
    summary.append(item);
  }
  const deckOut=/draw|deck/i.test(view.reason||'');
  modal(outcome,el('p','','Turn '+view.number+' · '+(deckOut?'No cards left to draw.':'Life reached zero.')),summary,
    btn(room?'New invitation':'Play again',()=>{const wasOnline=!!room;home();if(wasOnline)onlineMenu();else solo()},'primary'),
    btn('Back to menu',home));
}

function roomPanel(){
  if(!room)return;
  const {status,role,code}=room;
  const host=role==='host';
  const text={
    waiting:host?'Invite one friend. You play first as Sun. They choose their deck before joining.':'Looking for your friend’s room…',
    disconnected:'Play is paused. Return to the same browser tabs to reconnect.',
    full:'This match already has two players.',
    error:'The room could not open. Use HTTPS or localhost with tab storage enabled.',
  };
  const nodes=[el('p','',text[status]||'Your opponent is connected.')];
  if(host&&status==='waiting'){
    const link=el('input');link.readOnly=true;link.id='invite';link.setAttribute('aria-label','Private invite link');
    const portable=['localhost','127.0.0.1','[::1]',''].includes(location.hostname);
    link.value=portable?code:location.href.split('#')[0]+'#join='+code;
    if(portable){
      link.setAttribute('aria-label','Room code');
      nodes.push(el('p','caption','Your friend can paste this code in Play online on their copy of the game.'));
    }
    link.onclick=()=>link.select();
    const copy=btn(portable?'Copy room code':'Copy invite link',async()=>{
      try{await navigator.clipboard.writeText(link.value);copy.textContent='Copied!'}
      catch{link.select();copy.textContent='Select and copy the link above'}
    },'primary');
    nodes.push(link,copy);
  }
  if(status==='disconnected'||status==='waiting'){
    nodes.push(el('p','caption','Some networks block peer connections. If it takes over 30 seconds, try reconnecting.'),btn('Reconnect',()=>location.reload()));
  }
  nodes.push(btn('Leave room',home));
  modal(host?'Your duel room':'Online duel',...nodes);
  onDismiss(()=>{if(room&&!connected()&&!view)home()});
}
function enter(role,code,deck){
  const current={role,code,status:'waiting'};
  room=current;
  history.replaceState(null,'','#'+role+'='+code);
  current.connection=connect({role,code,deck,local,onUpdate(event){
    if(current!==room)return;
    const previous=current.status;
    current.status=event.status;pending=false;
    if(connected()){
      if(previous!=='connected'&&$('modal').open)close();
      if(event.view)update(event.view,null,!view&&event.view.number===1);
    }else{
      if(event.view&&!view)update(event.view);
      else if(view)table.render(view,self(),true,false);
      if(view?.phase!=='over')roomPanel();
    }
  }});
}
function onlineMenu(invite){
  const {label,select}=chooseDeck();
  const join=!!invite;
  const start=btn(join?'Join duel':'Create invite link',()=>{
    const deck=decks()[select.value];
    close();enter(join?'join':'host',invite||createCode(),deck);
  },'primary');
  start.id=join?'join':'host';
  const joinByCode=btn('Join with a code',()=>{
    const input=el('input');
    input.id='code';input.placeholder='Room code or invite link';
    input.setAttribute('aria-label','Room code or invite link');
    input.autocomplete='off';input.spellcheck=false;
    const error=el('p','error');
    const submit=btn('Join duel',()=>{
      const match=/(?:^|#join=)([0-9a-f]{32})$/i.exec(input.value.trim());
      if(!match){error.textContent='Enter the full room code or invite link.';input.focus();return}
      close();enter('join',match[1].toLowerCase(),decks()[select.value]);
    },'primary');
    submit.id='join-code';
    input.onkeydown=e=>{if(e.key==='Enter')submit.click()};
    modal('Enter room code',label,input,error,submit,btn('Back',()=>onlineMenu()));
    input.focus();
  });
  modal(join?'Choose your deck':'Play online',el('p','',join?'You play as Moon. Your opponent goes first.':'Invite a friend to a private duel. Each player brings their own deck.'),label,start,
    el('p','caption','The host runs the match and handles both decks. Only play with people you trust. Keep your original tab open to rejoin.'));
  if(!join)$('contents').insertBefore(joinByCode,start.nextSibling);
  if(join)onDismiss(()=>history.replaceState(null,'',location.pathname+location.search));
}
$('online').onclick=()=>onlineMenu();
function start(){
  const m=/^#(host|join)=([0-9a-f]{32})$/.exec(location.hash);
  home();
  if(!m)return;
  const [,role,code]=m;
  let returning=false;
  try{returning=!!sessionStorage.getItem('sigil-duel:v1:'+role+':'+code)}catch{}
  if(role==='join'&&!returning){history.replaceState(null,'','#join='+code);onlineMenu(code)}
  else enter(role,code);
}
window.addEventListener('hashchange',start);
window.addEventListener('pagehide',()=>room?.connection?.close());
window.addEventListener('pageshow',e=>{if(e.persisted&&room)start()});
for(const id of [41,42,44]){
  const preview=btn('',()=>inspect(id),'bare');
  preview.append(card(id));preview.setAttribute('aria-label','View '+CARDS[id].name);$('fan').append(preview);
}
start();
window.__game={get view(){return structuredClone(view)},get status(){return status()},get seat(){return self()},get screen(){return mode},get busy(){return pending}};
