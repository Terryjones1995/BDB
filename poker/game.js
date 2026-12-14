import {newGame,play,viewFor,isValid} from './rules.mjs';
import {chooseAction} from './bots.mjs';
import {createCode,connect} from './online.mjs';
import {money} from './cards.js';
import {renderer} from './render.js';
import {credit,loadPrefs} from './stats.mjs';
import {$,el,btn,text,row,entry,input,icon,modal,close,toast,choice,avatar,rank,showRanks,editProfile,styleTable,tableSetup,rules} from './ui.js';
import {seats,showHand,raisePanel,history as handHistory,streetName} from './hud.js';
import {dealPlan} from './deal.mjs';
import {autoHands} from './auto.mjs';
import {turnClock,payout,departure} from './effects.js';
import {social} from './social.js';
import {shop} from './shop.js';
import * as sound from './sounds.js';

BDB.init({game:'velvet-ace'});
const PREF='velvet-prefs-v1',SOLO='velvet-table-v1';
const local=new URLSearchParams(location.search).get('net')==='local';
const read=key=>{try{return JSON.parse(BDB.store.get(key))}catch{return null}};
let prefs=loadPrefs(read(PREF));
let state=null,view=null,room=null,matchId,level='normal',botTimer,nextTimer,sending=false;
let autoSeconds=null;
const me=()=>room?.seat??0;
const hero=()=>view?.players[me()];
const host=()=>room?.role==='host';
const onlineCount=()=>room?.connected?.filter(Boolean).length??0;
const canPlay=()=>!room||(room.status==='connected'&&onlineCount()>=2);
const gameSettings=()=>({small:prefs.game.small,big:prefs.game.big});
const myProfile=()=>{const {name,avatar,color,wins,outfit=0}=prefs.profile;return {name,avatar,color,wins,outfit}};
const table=social({send(index){
  if(room)return room.link.chat(index);
  table.receive({seat:me(),index});return true;
}});
function canAutoDeal(){
  return !!view?.result&&view.result.champion==null&&!leaving&&!sending&&!$('modal').open
    &&(room?host()&&canPlay():!document.hidden&&hero().stack>0);
}
const hands=autoHands({
  next(){
    if(canAutoDeal()&&!motion?.end)act({type:'next'});
    else{
      hands.reset();
      if(view)controls();
    }
  },
  tick(seconds){
    autoSeconds=seconds;
    const label=$('next')||$('next-countdown');
    if(label)label.textContent='Next hand · '+seconds;
  },
});
let motion,previous,shown,layout,queued,promotion='',leaving=false;
function updateSeats(){
  if(!shown||!layout)return;
  seats(shown,me(),layout,room?.connected,prefs.profile.wins);
  table.update(shown,me(),matchId,!room);
}
const display=renderer($('stage'),L=>{layout=L;updateSeats()},advance);
function draw(){
  display({state:view,lobby:!view,me:me(),prefs:{...prefs.style,skin:prefs.profile.skin},previous,plan:motion});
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
  $('wallet').textContent=money(prefs.wallet);
  const p=prefs.profile,info=el('span');
  info.append(el('strong','',p.name),el('small','',rank(p.wins)+' · '+p.wins+(p.wins===1?' win':' wins')));
  $('profile').replaceChildren(avatar(p),info,icon('pencil'));
}
function goHome(){
  const old=room;
  state=view=room=motion=previous=shown=queued=null;matchId=null;sending=leaving=false;
  hands.reset();autoSeconds=null;table.reset();turnClock(0);
  $('hud').classList.remove('dealing','pitching');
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
  askLeave();
};
function leave(){
  if(!room){
    if(read(SOLO)?.id===matchId)BDB.store.set(SOLO,'null');
    goHome();return;
  }
  if(room.status==='ended'||!room.link)return goHome();
  leaving=true;
  if(!room.link.leave()){
    leaving=false;
    if(!view)return goHome();
    toast('Reconnect to the host to confirm your departure.');
  }
  if(view)controls();
}
function askLeave(){
  if(leaving)return;
  if(!view||room?.status==='ended')return leave();
  if(room&&!host()&&room.status!=='connected'){
    modal('disconnect','Leave while disconnected?',
      text('The host can’t confirm a forfeit while offline. Your seat will be marked away. Any bets stay in the pot.'),
      btn('Keep waiting',close,'green','stay'),btn('Back to lobby',goHome,'red','confirm-leave'));
    return;
  }
  modal('leave','Leave the table?',text(departure(hero(),host(),!room)),
    btn('Stay at table',close,'green','stay'),
    btn('Leave table',()=>{close();leave()},'red','confirm-leave'));
}
$('profile').onclick=()=>editProfile(prefs.profile,p=>{
  prefs.profile=p;savePrefs();profileBadge();draw();sound.tick();
});
$('wardrobe').onclick=()=>shop(prefs,()=>{savePrefs();profileBadge();sound.chips()});
$('ranks').onclick=()=>showRanks(prefs.profile);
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
      profiles.push({...bot,color:(bot.avatar+3)%8,wins:0,outfit:(bot.avatar%7+1)+[0,0,8,0,16,0][profiles.length]+[0,32,0,0,96,0][profiles.length]});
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
  if(sending||leaving||motion?.end)return;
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
  return !room&&!motion?.end&&state&&state.street!=='result'&&state.actor!==0&&!document.hidden&&!$('modal').open;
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
document.addEventListener('visibilitychange',()=>{
  schedule();
  if(view&&!room)controls();
});
$('modal').addEventListener('close',()=>{
  if(!$('modal').open&&room&&!view&&$('modal').dataset.page==='room')goHome();
  else schedule();
});
new MutationObserver(()=>{if(view?.result)controls()}).observe($('modal'),{attributes:true,attributeFilter:['open']});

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
  autoSeconds=null;
  const revealing=previous?.result&&previous.hand===v.hand;
  hands.update({id:matchId+'/'+v.hand,canDeal:!room||host(),
    enabled:canAutoDeal()&&(!motion?.end||revealing),waitUntil:room?.nextAt??0});
  if(leaving){title('Leaving table…');return}
  if(motion?.end){
    const bet=motion.wagers.moves[0];
    if(bet&&!motion.fresh&&!motion.landed){
      title((bet.seat===me()?'You':v.players[bet.seat].name)+' · '+money(bet.amount),'Into the pot');
      return;
    }
    if(motion.discards.length&&!motion.folded){
      const i=motion.discards[0];title(i===me()?'You folded':v.players[i].name+' folded');
      return;
    }
    title(motion.prize!=null&&!$('announcement').hidden?'Paying the pot':motion.fresh?'Dealing cards…':
      v.result?'Showdown':'Dealing the '+streetName(v.street).toLowerCase()+'…',motion.fresh?'Two cards per player':'');
    return;
  }
  if(room?.status==='ended'||(!canPlay()&&v.result?.champion!=null)){
    title(room.status==='ended'?'The host closed the table':'Table complete',v.result?.champion===me()?'You won the table!':'');
    moves.append(btn('Results',$('history-btn').onclick,'solo','results'),btn('Back to lobby',leave,'primary','finish'));
    return;
  }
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
      if(champion==null){
        const note=text(autoSeconds==null?'Auto deal':'Next hand · '+autoSeconds,'waiting');
        note.id='next-countdown';moves.append(note);
      }
      return;
    }
    moves.append(btn('Results',$('history-btn').onclick,'solo','results'));
    if(champion!=null||(!room&&!p.stack)){
      moves.append(btn('Leave table',askLeave,'primary','finish'));
    }else if(!room||host()){
      const next=move('next','Next hand','primary');
      if(autoSeconds!=null)next.textContent='Next hand · '+autoSeconds;
      const remaining=(room?.nextAt??0)-Date.now();
      if(remaining>0){
        next.disabled=true;
        if(autoSeconds==null)next.textContent='Next hand · '+Math.ceil(remaining/1000);
        nextTimer=setTimeout(()=>{if(view===v)controls()},Math.min(1000,remaining+20));
      }
      moves.append(next);
    }else moves.append(el('span','waiting','Next hand starts automatically'));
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

function clock(){
  if(!view||view.result||!canPlay()||motion?.end)return turnClock(0);
  if(room)return turnClock(room.turnAt);
  if(view.actor!==me())return turnClock(0);
  const turn=view;
  turnClock(Date.now()+30000,()=>{
    if(view!==turn||room)return;
    const check=view.legal.check;
    if($('modal').open)close();
    act({type:check?'check':'fold'});
    toast(check?'Time up · Checked':'Time up · Folded');
  });
}
function ready(){
  $('hud').classList.remove('dealing','pitching');
  $('history-btn').disabled=false;
  $('stakes').lastChild.textContent='Hand '+view.hand+' · '+streetName(view.street);
  controls();clock();schedule();
}
function advance(plan,elapsed,done){
  if(motion!==plan)return;
  if(plan.discards.length&&!plan.folded&&elapsed>=455){
    plan.folded=true;
    if(!done)controls();
  }
  while(plan.sounds.length&&plan.sounds[0]<=elapsed){
    if(elapsed-plan.sounds.shift()<180)sound.deal(1);
  }
  for(const move of plan.wagers.moves){
    if(!move.arrived&&elapsed>=move.end-50){
      move.arrived=true;
      if(elapsed-move.end<200)sound.chips();
      const pot=$('pot');
      const remaining=plan.wagers.moves.reduce((sum,m)=>sum+(m.arrived?0:m.amount),0);
      shown.pot=Math.max(0,(view.result?.pot??view.pot)-remaining);
      pot.lastChild.textContent=money(shown.pot);
      pot.animate([{scale:1},{scale:1.18,filter:'brightness(1.55)'},{scale:1}],{duration:310});
      if(!remaining){
        plan.landed=true;
        if(!plan.fresh&&plan.end>plan.wagers.end)controls();
      }
    }
  }
  if(plan.prize!=null&&elapsed>=plan.prize&&$('announcement').hidden){
    shown=view;updateSeats();
    payout(view,me(),promotion,true);controls();
  }
  if(done){
    motion=null;
    if(queued){
      const next=queued;queued=null;
      paint(next,true);return;
    }
    $('hud').classList.remove('pitching');
    if(shown!==view){shown=view;updateSeats()}
    if(plan.end)ready();
  }
}
function paint(next,animate){
  // Other players may use reduced motion and act before our last card lands.
  // Coalesce their snapshots without cutting the current deal or payout short.
  if(room&&motion?.end&&animate&&next.hand===view.hand){
    queued=next;return;
  }
  queued=null;
  const old=view;view=next;
  $('lobby').hidden=true;
  $('app').classList.add('playing');
  $('home').lastChild.textContent='Leave';
  for(const id of ['hud','stakes','controls','history-btn'])$(id).hidden=false;
  // A heartbeat, a reconnect or a peer joining the room can repeat a view.
  // Preserve the original projection and timeline for those updates.
  if(old&&!animate){
    if(!motion?.end){shown=view;updateSeats()}
    controls();if(room)clock();return;
  }
  previous=old;
  const plan=animate&&!BDB.reduced?dealPlan(old,view,me()):null;
  motion=plan;
  if(plan&&!plan.end)motion=null;
  const busy=!!motion?.end;
  if(!old||view.hand!==old.hand)promotion='';
  const firstResult=view.result&&(!old?.result||old.hand!==view.hand);
  if(firstResult){
    const oldRank=rank(prefs.profile.wins);
    const balance=prefs.wallet;
    if(credit(prefs,matchId,view.hand,me(),view.result.awards)){
      savePrefs();promotion=prefs.wallet>balance?' · +'+money(prefs.wallet-balance)+' to wardrobe':'';
      if(rank(prefs.profile.wins)!==oldRank)promotion+=' · Promoted to '+rank(prefs.profile.wins);
    }
  }
  // Do not advertise the winning hand, strength or final stacks before the
  // board lands. The engine and win receipt are already durable at this point.
  shown=busy?{...view,actor:null,board:plan.fresh?[]:old.board,result:null,pot:view.result?.pot??view.pot,
    players:view.players.map((p,i)=>firstResult&&old?.hand===view.hand?old.players[i]:p)}:view;
  if(busy)shown.pot=Math.max(0,shown.pot-plan.wagers.moves.reduce((sum,m)=>sum+m.amount,0));
  const cardsBusy=busy&&(plan.fresh||!!view.result||plan.board.length>0);
  $('hud').classList.toggle('dealing',cardsBusy);
  $('hud').classList.toggle('pitching',!!plan?.fresh);
  $('history-btn').disabled=cardsBusy;
  $('stakes').replaceChildren(el('b','',money(view.small)+' / '+money(view.big)),el('span','','Hand '+view.hand+' · '+(cardsBusy?(view.result?'Showdown':'Dealing'):streetName(view.street))));
  $('announcement').hidden=!view.result||!!firstResult;
  if(plan?.discards.length)sound.deal(1);
  if(animate&&!busy){
    if(old?.pot!==view.pot)sound.chips();
    else sound.tick();
  }
  if(busy){turnClock(0);clearTimeout(botTimer);controls()}
  draw();
  if(!busy){
    if(view.result){
      payout(view,me(),promotion,false);
      if(firstResult&&view.result.awards.some(a=>a.seat===me()))sound.win();
    }
    ready();
  }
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
  try{current.restored=!!JSON.parse(sessionStorage.getItem('velvet-ace-poker:v1:'+role+':'+code))?.started}catch{}
  room=current;
  history.replaceState(null,'','#'+role+'='+code);
  lobby();
  current.link=connect({role,code,settings,profile:myProfile(),local,onChat(message){
    if(room===current)table.receive(message);
  },onUpdate(update){
    if(room!==current)return;
    if(update.status==='left'||(update.status==='ended'&&(host()||!update.view))){
      goHome();return;
    }
    if(['error','disconnected','ended'].includes(update.status)||update.message)leaving=false;
    const before=room.status;
    const paused=view&&!canPlay();
    current.nextAt=update.nextAt??0;
    current.turnAt=update.turnAt;
    current.seat=update.seat;
    current.status=update.status;
    current.connected=update.connected;
    current.profiles=update.profiles;
    current.settings=update.settings;
    sending=false;
    if(update.message)toast(update.message);
    if(update.view){
      const changed=JSON.stringify(update.view)!==JSON.stringify(view);
      if((!view||(paused&&canPlay()&&$('modal').dataset.page==='room'))&&$('modal').open)close();
      if(changed&&$('modal').open){
        if(['raise','confirm'].includes($('modal').dataset.page))close();
        else if($('modal').dataset.page==='leave')$('content').firstChild.textContent=departure(update.view.players[me()],host(),false);
      }
      if(update.status==='ended'&&$('modal').open)close();
      paint(update.view,changed&&!!(view||!current.restored));
      current.restored=false;
      if(update.status==='ended'||(!canPlay()&&view.result?.champion!=null)){
        if($('modal').open)close();
        return;
      }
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
