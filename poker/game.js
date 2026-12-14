import {newGame,play,viewFor,isValid} from './rules.mjs';
import {chooseAction} from './bots.mjs';
import {createCode,connect} from './online.mjs';
import {money} from './cards.js';
import {renderer} from './render.js';
import {credit,loadPrefs} from './stats.mjs';
import {$,el,btn,text,row,entry,input,icon,modal,close,toast,choice,avatar,rank,showRanks,editProfile,styleTable,tableSetup,rules} from './ui.js';
import {seats,showHand,raisePanel,history as handHistory,streetName,resultText} from './hud.js';
import * as sound from './sounds.js';

BDB.init({game:'velvet-ace'});
const PREF='velvet-prefs-v1',SOLO='velvet-table-v1';
const local=new URLSearchParams(location.search).get('net')==='local';
const read=key=>{try{return JSON.parse(BDB.store.get(key))}catch{return null}};
let prefs=loadPrefs(read(PREF));
let state=null,view=null,room=null,matchId,level='normal',botTimer,nextTimer,sending=false;
const me=()=>room?.seat??0;
const hero=()=>view?.players[me()];
const host=()=>room?.role==='host';
const onlineCount=()=>room?.connected?.filter(Boolean).length??0;
const canPlay=()=>!room||(room.status==='connected'&&onlineCount()>=2);
const gameSettings=()=>({small:prefs.game.small,big:prefs.game.big});
const myProfile=()=>{const {name,avatar,color,wins}=prefs.profile;return {name,avatar,color,wins}};
const display=renderer($('stage'),L=>{if(view)seats(view,me(),L,room?.connected,prefs.profile.wins)});
function draw(animate=false){
  display({state:view,lobby:!view,me:me(),prefs:{...prefs.style,skin:prefs.profile.skin},animate});
}
function savePrefs(){
  const data=JSON.stringify(prefs);
  BDB.store.set(PREF,data);
  if(BDB.store.get(PREF)!==data)toast('Browser storage is unavailable. Progress will last for this visit.');
}
function loadTable(){
  const data=read(SOLO);
  if(data&&isValid(data.state)&&typeof data.id==='string'&&/^[0-9a-f]{32}$/.test(data.id)
    &&['easy','normal','hard'].includes(data.level)&&data.state.result?.champion==null)return data;
  return null;
}
function saveTable(){
  if(!state||room)return;
  const data=JSON.stringify({id:matchId,state,level});
  BDB.store.set(SOLO,data);
  if(BDB.store.get(SOLO)!==data)toast('Unable to save. Keep this tab open.');
}
function profileBadge(){
  const p=prefs.profile,info=el('span');
  info.append(el('strong','',p.name),el('small','',rank(p.wins)+' · '+p.wins+' wins'));
  $('profile').replaceChildren(avatar(p),info,icon('pencil'));
}
function goHome(){
  const old=room;
  state=view=room=null;matchId=null;sending=false;
  old?.link?.close();clearTimeout(botTimer);clearTimeout(nextTimer);
  if(location.hash)history.replaceState(null,'',location.pathname+location.search);
  if($('modal').open)close();
  $('app').classList.remove('playing');
  $('home').lastChild.textContent='All games';
  $('lobby').hidden=false;
  for(const id of ['hud','stakes','controls','history-btn'])$(id).hidden=true;
  $('resume').hidden=!loadTable();
  profileBadge();draw();
}
$('home').onclick=e=>{
  if(!room&&!view)return;
  e.preventDefault();
  if(room)askLeave();else goHome();
};
function askLeave(){
  if(!room)return;
  if(!view||view.result?.champion!=null)return goHome();
  choice('Leave the table?',host()?'Leaving as host disconnects everyone. Refresh this tab instead if you want to rejoin.':'Leaving disconnects your seat. To rejoin, refresh your original tab instead.','Leave table',goHome);
}
$('profile').onclick=()=>editProfile(prefs.profile,p=>{
  prefs.profile=p;savePrefs();profileBadge();draw();sound.tick();
});
$('ranks').onclick=$('hero').onclick=()=>showRanks(prefs.profile);
$('table-look').onclick=()=>styleTable(prefs.style,style=>{
  prefs.style=style;savePrefs();draw();
});
$('history-btn').onclick=()=>handHistory(view,me(),prefs.style.four);
$('rules').onclick=rules;
$('strength').onclick=$('peek').onclick=()=>showHand(view,me(),prefs.style.four);
function audioStatus(){
  $('sound').setAttribute('aria-label',BDB.sfx.muted?'Enable sound':'Mute sound');
  $('sound').querySelector('use').setAttribute('href',BDB.sfx.muted?'#mute':'#speaker');
}
$('sound').onclick=()=>{BDB.sfx.toggle();audioStatus();sound.unlock();sound.chips()};
document.addEventListener('pointerdown',sound.unlock,{passive:true});
document.addEventListener('keydown',sound.unlock);
audioStatus();

const regulars=['Theo','Simone','Kenji','Ruby','Dev','Ivy','Andre','Mila','Max','Vera','Vincent','June','Fable','Onyx','Pearl','Bruno'];
function offline(){
  tableSetup(prefs.game,true,settings=>{
    prefs.game=settings;savePrefs();
    const profiles=[myProfile()];
    const choices=regulars.map((name,avatar)=>({name,avatar})).filter(b=>b.avatar!==prefs.profile.avatar);
    while(profiles.length<settings.size){
      const [bot]=choices.splice(Math.floor(Math.random()*choices.length),1);
      profiles.push({...bot,color:(bot.avatar+3)%8,wins:0});
    }
    matchId=createCode();level=settings.level;
    state=newGame(profiles,gameSettings());
    saveTable();paint(viewFor(state,0),true);
  });
  if(loadTable())$('content').insertBefore(text('Dealing a new table replaces your offline save.','hint'),$('deal'));
}
$('offline').onclick=offline;
$('resume').onclick=()=>{
  const saved=loadTable();
  if(!saved)return goHome();
  state=saved.state;level=saved.level;matchId=saved.id;
  paint(viewFor(state,0),false);
};

function act(action){
  if(sending)return;
  if(room){
    sending=room.role==='join';
    if(!room.link.submit(action)){
      sending=false;toast('Action unavailable. Check the current turn and connection.');
    }
    if(sending&&view)controls();
    return;
  }
  const next=play(state,action);
  if(!next){toast('That action is unavailable.');return}
  state=next;saveTable();
  paint(viewFor(state,0),true);
}
function aiTurn(){
  return !room&&state&&state.street!=='result'&&state.actor!==0&&!document.hidden&&!$('modal').open;
}
function schedule(){
  clearTimeout(botTimer);
  if(!aiTurn())return;
  botTimer=setTimeout(()=>{
    if(!aiTurn())return;
    const action=chooseAction(viewFor(state,state.actor),level);
    if(action)act(action);
  },BDB.reduced?260:780+Math.random()*480);
}
document.addEventListener('visibilitychange',schedule);
$('modal').addEventListener('close',()=>{
  if(!$('modal').open&&room&&!view&&$('modal').dataset.page==='room')goHome();
  else schedule();
});

const move=(type,label,style,note)=>{
  const b=btn(label,()=>act({type}),style,type);
  if(note)b.append(el('small','',note));
  return b;
};
function revealable(){
  return view.result?.uncontested&&!view.result.mucked&&view.result.awards[0].seat===me();
}
function controls(){
  clearTimeout(nextTimer);
  const v=view,p=hero(),moves=$('moves');
  const title=(a,b='')=>$('readout').replaceChildren(el('b','',a),el('span','',b));
  moves.replaceChildren();
  if(!canPlay()){
    title('Table paused','Waiting for players to reconnect.');
    moves.append(btn('Room',lobby,'primary','room-info'));
    return;
  }
  if(sending){title('Confirming your action…');return}
  if(v.result){
    const champion=v.result.champion;
    const won=v.result.awards.some(a=>a.seat===me());
    const show=revealable();
    title(champion!=null?(champion===me()?'You won the table!':v.players[champion].name+' won the table'):
      won?'You won this hand':p.stack?'Hand complete':'Out of chips',
      show?'Everyone folded. Reveal your hand or keep it private.':
      v.result.uncontested?(v.players[v.result.awards[0].seat].revealed?'Winner showed their cards.':'Uncontested pot.'):
      v.result.awards.map(a=>a.rank).filter((r,i,arr)=>arr.indexOf(r)===i).join(' · '));
    if(show){
      for(const type of ['muck','show'])moves.append(btn(type==='show'?'Show cards':'Muck',()=>act({type,seat:me()}),type==='show'?'primary':'',type));
      return;
    }
    moves.append(btn('Results',$('history-btn').onclick,'solo','results'));
    if(champion!=null||(!room&&!p.stack)){
      moves.append(btn('Leave table',goHome,'primary','finish'));
    }else if(!room||host()){
      const next=move('next','Next hand','primary');
      const remaining=(room?.nextAt??0)-Date.now();
      if(remaining>0){
        next.disabled=true;
        next.textContent='Next hand · '+Math.ceil(remaining/1000);
        nextTimer=setTimeout(()=>{if(view===v)controls()},Math.min(1000,remaining+20));
      }
      moves.append(next);
    }else moves.append(el('span','waiting','Host deals next'));
    return;
  }
  if(v.actor!==me()){
    const actor=v.players[v.actor];
    const away=room&&room.connected[v.actor]===false;
    title(actor.name+(away?' is away':' to act'),v.log[0]||streetName(v.street));
    if(away&&host())moves.append(move('skip','Skip away seat','primary'));
    else if(room)moves.append(btn('Room',lobby,'solo','room-info'));
    else moves.append(btn('Hand history',$('history-btn').onclick,'solo'));
    return;
  }
  const legal=v.legal;
  if(!legal){title('Updating table…');return}
  const cost=legal.call;
  title('Your turn',cost?money(cost)+' to call · '+money(v.pot)+' pot':'Check or bet · '+money(v.pot)+' pot');
  if(legal.fold)moves.append(move('fold','Fold','red'));
  if(legal.check)moves.append(move('check','Check','green'));
  if(cost>0)moves.append(move('call',cost===p.stack?'Call all in':'Call','green',money(cost)));
  if(legal.raise){
    const raise=btn(v.currentBet?'Raise':'Bet',()=>raisePanel(v,me(),act),'primary','raise');
    raise.append(el('small','','From '+money(legal.min)));
    moves.append(raise);
  }
  if(legal.allin&&p.stack>cost){
    moves.append(btn('All in',()=>choice('Go all in?','Commit your remaining '+money(p.stack)+' in play chips?','Go all in',()=>act({type:'allin'})),'muted','allin'));
  }
}

function paint(next,animate){
  const old=view;view=next;
  $('lobby').hidden=true;
  $('app').classList.add('playing');
  $('home').lastChild.textContent=room?'Leave':'Lobby';
  for(const id of ['hud','stakes','controls','history-btn'])$(id).hidden=false;
  $('stakes').replaceChildren(el('b','',money(view.small)+' / '+money(view.big)),el('span','','Hand '+view.hand+' · '+streetName(view.street)));
  const message=$('announcement');message.hidden=!view.result;
  if(view.result){
    const oldRank=rank(prefs.profile.wins);
    const won=credit(prefs,matchId,view.hand,me(),view.result.awards);
    if(won){savePrefs();sound.win()}
    const localWin=view.result.awards.some(a=>a.seat===me());
    message.className=localWin?'win':'';
    const label=view.result.uncontested?'Everyone else folded':view.result.awards[0].rank;
    const promotion=rank(prefs.profile.wins)!==oldRank?' · Promoted to '+rank(prefs.profile.wins):'';
    message.replaceChildren(el('strong','',resultText(view,me())),el('span','',label+promotion));
    if(localWin&&won&&!BDB.reduced){
      message.animate([{opacity:0,scale:.72},{opacity:1,scale:1.09,offset:.6},{scale:1}],{duration:520});
    }
  }
  if(animate){
    if(!old||view.hand!==old.hand)sound.deal(Math.min(7,view.players.length*2));
    else if(old.board.length<view.board.length)sound.deal(view.board.length-old.board.length);
    else if(old.pot!==view.pot)sound.chips();
    else sound.tick();
  }
  draw(animate);controls();schedule();
}


function lobby(){
  if(!room)return;
  const {profiles=[],connected=[],status,settings}=room;
  const nodes=[];
  if(status==='full'||status==='error'){
    nodes.push(text(status==='full'?'This table is full or the first hand has already started.':'Unable to open this room. Use the original tab and check that storage is enabled.'));
  }else{
    if(settings)nodes.push(text(money(settings.small)+' / '+money(settings.big)+' blinds · $10,000 per seat','info'));
    if(profiles.length){
      const rows=el('div','list');rows.id='guests';
      profiles.forEach((p,i)=>{
        if(!p)return;
        const item=entry(p.name+(i===room.seat?' (you)':''),!connected[i]?'Away':i===0?'Host':rank(p.wins));
        item.prepend(avatar(p));rows.append(item);
      });
      nodes.push(rows);
    }
    if(host()&&!view){
      const portable=['localhost','127.0.0.1','[::1]',''].includes(location.hostname);
      const link=input(portable?'Room code':'Private invitation','', 'invite');
      const field=link.lastChild;
      field.value=portable?room.code:location.href.split('#')[0]+'#join='+room.code;
      field.readOnly=true;field.onclick=()=>field.select();
      const copy=btn(portable?'Copy room code':'Copy invite link',async()=>{
        try{await navigator.clipboard.writeText(field.value);copy.textContent='Copied'}
        catch{field.select();copy.textContent='Select and copy above'}
      },'green','copy-invite');
      nodes.push(link,copy,text('Invite 1–5 friends. Seats lock when you deal. Keep this tab open as host.','hint'));
      const start=btn('Start table · '+onlineCount()+' / 6',()=>act({type:'start'}),'primary','start-table');
      start.disabled=onlineCount()<2;
      nodes.push(start);
    }else if(!canPlay()){
      nodes.push(text(status==='disconnected'?'Connection lost. Waiting for the host to return.':'Waiting for players to connect…'),
        text('Direct play can be blocked on some networks. If joining takes more than 30 seconds, try reconnecting.','hint'),
        btn('Reconnect',()=>location.reload(),'green','retry'));
    }else if(!view)nodes.push(text('Your seat is ready. The host deals the first hand.','info'));
    else nodes.push(btn('Back to table',close,'primary'));
  }
  nodes.push(btn('Leave room',askLeave,'text-button','leave'));
  modal('room',view?'Table players':host()?'Private table':'Join a table',...nodes);
}
function enter(role,code,settings){
  room?.link?.close();
  // Keep the private invitation out of persistent win receipts.
  const key='velvet-score:'+role+':'+code;
  matchId=createCode();
  try{
    matchId=sessionStorage.getItem(key)||matchId;
    sessionStorage.setItem(key,matchId);
  }catch{}
  const current={role,code,profiles:[],connected:[],seat:role==='host'?0:null,status:'waiting',settings};
  room=current;
  history.replaceState(null,'','#'+role+'='+code);
  lobby();
  current.link=connect({role,code,settings,profile:myProfile(),local,onUpdate(update){
    if(room!==current)return;
    const before=room.status;
    const paused=view&&!canPlay();
    current.nextAt=0;
    Object.assign(current,update);
    sending=false;
    if(update.message)toast(update.message);
    if(update.view){
      const changed=JSON.stringify(update.view)!==JSON.stringify(view);
      if((!view||(paused&&canPlay()&&$('modal').dataset.page==='room'))&&$('modal').open)close();
      if(changed&&$('modal').open&&['raise','confirm'].includes($('modal').dataset.page))close();
      paint(update.view,changed);
      if(!canPlay()||($('modal').open&&$('modal').dataset.page==='room'))lobby();
      else if(before==='disconnected')toast('Reconnected');
    }else if(!view)lobby();
    else controls();
  }});
}
function joinDialog(code=''){
  const link=input('Room code or invite link',code,'room-code');
  const error=text('','error');error.hidden=true;
  const join=btn('Take my seat',()=>{
    const m=/(?:^|#join=)([a-f0-9]{32})$/i.exec(link.lastChild.value.trim());
    if(!m){error.hidden=false;error.textContent='Paste the full invite link or 32-character room code.';return}
    const name=$('join-name').value.trim();
    if(!name){$('join-name').focus();return}
    prefs.profile.name=name;savePrefs();profileBadge();close();enter('join',m[1].toLowerCase());
  },'primary','take-seat');
  link.lastChild.onkeydown=e=>{if(e.key==='Enter')join.click()};
  const name=input('Display name',prefs.profile.name,'join-name');name.lastChild.maxLength=16;
  modal('join','Join a table',name,link,text('Use a trusted host. Their browser deals the cards. Keep your original tab open to rejoin.','hint'),error,join);
}
$('online').onclick=()=>{
  modal('online','Play online',text('Seat 2 to 6 friends at a private table. Everyone starts with $10,000 in play chips.'),
    btn('Host a table',()=>tableSetup(prefs.game,false,settings=>{
      prefs.game=settings;savePrefs();enter('host',createCode(),gameSettings());
    }),'primary','host'),
    btn('Join with a code',()=>joinDialog(),'green','join'),
    text('The host runs the table and handles the deck. Use a trusted host. Other players only receive their own private cards.','hint'));
};
function route(){
  const m=/^#(host|join)=([0-9a-f]{32})$/.exec(location.hash);
  goHome();
  if(!m)return;
  const [,role,code]=m;
  let known=false;
  try{known=!!sessionStorage.getItem('velvet-ace-poker:v1:'+role+':'+code)}catch{}
  if(role==='join'&&!known)joinDialog(code);
  else enter(role,code);
}
window.addEventListener('hashchange',route);
window.addEventListener('pagehide',()=>room?.link?.close());
window.addEventListener('pageshow',e=>{if(e.persisted&&room)route()});
route();
window.__game={
  get view(){return structuredClone(view)},
  get seat(){return me()},
  get status(){return room?.status||'offline'},
  get busy(){return sending},
  get seated(){return onlineCount()}
};
