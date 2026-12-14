import {newGame,play,viewFor,STARTING_STACK} from './rules.mjs';
import {chooseAction} from './bots.mjs';
import {createCode,connect} from './online.mjs';
import {money} from './cards.js';
import {renderer} from './render.js';
import {credit,loadPrefs,buyIn,saveStack,startTable,cashOut,restoreWin,refill,pendingTable,reserveBlind,cancelBlind,posting,available} from './stats.mjs';
import {$,el,btn,text,row,entry,input,icon,modal,close,toast,choice,avatar,rank,showRanks,editProfile,styleTable,tableSetup,rules} from './ui.js';
import {seats,showHand,raisePanel,history as handHistory,streetName} from './hud.js';
import {dealPlan} from './deal.mjs';
import {autoHands,NEXT_HAND_DELAY} from './auto.mjs';
import {turnClock,payout,departure} from './effects.js';
import {social} from './social.js';
import {shop} from './shop.js';
import {lounge} from './lounge.js';
import * as sound from './sounds.js';

BDB.init({game:'velvet-ace'});
const PREF='velvet-prefs-v1',SOLO='velvet-table-v1';
const local=new URLSearchParams(location.search).get('net')==='local';
// Same-browser transport is a local test mode. Give each simulated seat
// its own tab-scoped profile so test games never spend the real balance.
const store=local?{
  get(key){try{return sessionStorage.getItem('local-test:'+key)}catch{return null}},
  set(key,value){try{sessionStorage.setItem('local-test:'+key,value)}catch{}}
}:BDB.store;
const read=key=>{try{return JSON.parse(store.get(key))}catch{return null}};
let savedPrefs=store.get(PREF);
let migrating=!Object.hasOwn(read(PREF)??{},'chips');
let prefs=loadPrefs(read(PREF),read(SOLO));
let state=null,view=null,room=null,matchId,level='normal',botTimer,nextTimer,sending=false;
let autoSeconds=null;
const me=()=>room?.seat??0;
const hero=()=>view?.players[me()];
const host=()=>room?.role==='host';
const onlineCount=()=>room?.connected?.filter(Boolean).length??0;
const canPlay=()=>!room||(room.status==='connected'&&onlineCount()>=2);
const gameSettings=()=>({small:prefs.game.small,big:prefs.game.big});
const myProfile=()=>{const {name,avatar,color,wins,outfit=0}=prefs.profile;return {name,avatar,color,wins,outfit,buyIn:buyIn(prefs)}};
const table=social({send(index){
  if(room)return room.link.chat(index);
  table.receive({seat:me(),index});return true;
}});
function canAutoDeal(){
  return !!view?.result&&view.result.champion==null&&!leaving&&!sending
    &&(room?host()&&canPlay():hero().stack>0);
}
function dealPaused(){
  const dialog=$('modal');
  // Results and profile viewers on the host must not freeze everyone's game.
  return room?dialog.open&&dialog.dataset.page==='leave':document.hidden||dialog.open;
}
const nextLabel=seconds=>seconds?'Next hand · '+seconds:'Dealing…';
const hands=autoHands({
  next(){
    if(!canAutoDeal()||dealPaused())return false;
    return act({type:'next'},true);
  },
  tick(seconds){
    autoSeconds=seconds;
    const label=$('next')||$('next-countdown');
    if(label)label.textContent=nextLabel(seconds);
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
// The unbet stack and offline hand share one storage write. An older tab
// cannot replace a later game, or undo a purchase by replaying a saved hand.
function refreshProfile(){
  const current=store.get(PREF);
  if(current===savedPrefs)return false;
  savedPrefs=current;
  prefs=loadPrefs(read(PREF));
  if(view||room||$('modal').open){
    goHome();
    toast('Your chips or profile changed in another tab.');
  }else profileBadge();
  return true;
}
function savePrefs(){
  if(refreshProfile())return false;
  const data=JSON.stringify(prefs);
  store.set(PREF,data);
  if(store.get(PREF)!==data){
    toast('Browser storage is unavailable. Keep this tab open.');
    return false;
  }
  savedPrefs=data;
  return true;
}
function saveTable(){
  if(!state||room)return;
  if(saveStack(prefs,matchId,state.players[0].stack,{id:matchId,state,level}))savePrefs();
}
function loadTable(){return prefs.solo}
function afterCashOut(action){
  if(!pendingTable(prefs)||view||room)return action();
  if(posting(prefs))return toast('The next hand is being confirmed. Try again in a few seconds.');
  choice('Leave your previous table?', 'Cash out '+money(available(prefs))+' and leave your previous seat? Bets and pending blinds stay at that table.', 'Cash out and continue',()=>{
    if(refreshProfile())return;
    if(!cashOut(prefs,prefs.active))return;
    savePrefs();profileBadge();action();
  });
}
function refillStack(){
  if(!refill(prefs))return;
  savePrefs();profileBadge();sound.chips();
}
function chipInfo(){
  const nodes=[text(money(prefs.chips),'bank'),
    text('Your unbet chips carry between computer games, private tables and the wardrobe on this browser. Bets stay in the pot when you leave.')];
  if(prefs.recovery&&prefs.chips<60000){
    nodes.push(text('Won a table in the old version? Select the number of players at that table to restore your final stack once. This replaces your balance and any saved hand.','info'));
    const buttons=el('div','restore-options');
    for(let seats=6;seats>=2;seats--){
      const value=seats*STARTING_STACK;
      if(value<=prefs.chips)continue;
      buttons.append(btn(seats+' players · '+money(value),()=>{
        choice('Restore '+money(value)+'?', 'Use this as your balance from the old table? You keep your clothes and rank. This recovery can only be used once.', 'Restore balance',()=>{
          if(!restoreWin(prefs,seats))return;
          savePrefs();profileBadge();sound.chips();
        });
      },seats===6?'primary':'','restore-'+seats));
    }
    nodes.push(buttons);
  }
  if(prefs.chips===0&&!prefs.solo)nodes.push(btn('Get '+money(STARTING_STACK)+' in play chips',()=>{close();refillStack()},'primary','refill'));
  nodes.push(btn('Done',close,'text-button'));
  modal('chips','Your chips',...nodes);
}
$('balance').onclick=()=>afterCashOut(chipInfo);
const funded=action=>afterCashOut(()=>{
  if(refreshProfile())return;
  if(prefs.chips>0)return action();
  if(prefs.solo)return toast('Resume the saved hand to finish your all-in.');
  chipInfo();
});
function profileBadge(){
  $('wallet').textContent=money(available(prefs));
  $('balance-note').textContent=prefs.recovery&&prefs.chips<60000?'Restore a past win':!prefs.chips&&!prefs.solo?'Get more chips':'Your chips';
  $('resume').hidden=!prefs.solo;
  if(!room&&!view)people.update();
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
function finishBalance(stack){
  if(prefs.active!==matchId)return;
  if(stack!=null){prefs.pledge=null;saveStack(prefs,matchId,stack)}
  cashOut(prefs,matchId);savePrefs();
}
function leave(){
  if(!room){
    finishBalance();
    goHome();return;
  }
  if(room.status==='ended'||!room.link){finishBalance();return goHome()}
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
    if(posting(prefs))return toast('Waiting for the pending blind. Try again in a few seconds.');
    modal('disconnect','Leave while disconnected?',
      text('You’ll keep '+money(available(prefs))+'. Committed chips and pending blinds stay in the pot.'),
      btn('Keep waiting',close,'green','stay'),btn('Back to lobby',()=>{finishBalance();goHome()},'red','confirm-leave'));
    return;
  }
  modal('leave','Leave the table?',text(departure(hero(),host(),!room)),
    btn('Stay at table',close,'green','stay'),
    btn('Leave table',()=>{close();leave()},'red','confirm-leave'));
}
$('profile').onclick=()=>editProfile(prefs.profile,p=>{
  prefs.profile=p;savePrefs();profileBadge();draw();sound.tick();
});
$('wardrobe').onclick=()=>afterCashOut(()=>shop(prefs,()=>{savePrefs();profileBadge();sound.chips()}));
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
    const {buyIn:chips,...profile}=myProfile();
    const profiles=[profile];
    const choices=regulars.map((name,avatar)=>({name,avatar})).filter(b=>b.avatar!==prefs.profile.avatar);
    while(profiles.length<settings.size){
      const [bot]=choices.splice(Math.floor(Math.random()*choices.length),1);
      profiles.push({...bot,color:(bot.avatar+3)%8,wins:0,outfit:(bot.avatar%7+1)+[0,0,8,0,16,0][profiles.length]+[0,32,0,0,96,0][profiles.length]});
    }
    matchId=createCode();level=settings.level;
    state=newGame(profiles,gameSettings(),undefined,profiles.map((_,i)=>i?STARTING_STACK:chips));
    if(!state||!startTable(prefs,matchId)){state=null;toast('Unable to seat this stack.');return}
    people.pause();
    saveTable();paint(viewFor(state,0),true);
  },buyIn(prefs));
  if(loadTable())$('content').insertBefore(text('A new game replaces the saved table. Your current unbet chips carry over.','hint'),$('deal'));
}
$('offline').onclick=()=>funded(offline);
$('resume').onclick=()=>{
  const saved=loadTable();
  if(!saved)return goHome();
  state=saved.state;level=saved.level;matchId=saved.id;people.pause();
  paint(viewFor(state,0),false);
};

function act(action,automatic=false){
  const advanceHidden=automatic&&room&&document.hidden&&action.type==='next';
  if(sending||leaving||(motion?.end&&!advanceHidden)||refreshProfile())return false;
  if(room){
    sending=room.role==='join';
    const accepted=room.link.submit(action);
    if(!accepted){
      sending=false;if(!automatic)toast('Action unavailable. Check the current turn and connection.');
    }
    if(sending&&view)controls();
    return accepted;
  }
  const next=play(state,action);
  if(!next){if(!automatic)toast('That action is unavailable.');return false}
  state=next;saveTable();
  paint(viewFor(state,0),true);
  return true;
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
  if(room&&document.hidden&&queued)paint(queued,true);
  else if(view&&(!room||view.result))controls();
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
  hands.update({id:matchId+'/'+v.hand,canDeal:!room||host(),enabled:canAutoDeal(),
    paused:dealPaused(),waitUntil:Math.max(motion?.autoAt??0,room?.nextAt??0)});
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
        const note=text(autoSeconds==null?'Auto deal':nextLabel(autoSeconds),'waiting');
        note.id='next-countdown';moves.append(note);
      }
      return;
    }
    moves.append(btn('Results',$('history-btn').onclick,'solo','results'));
    if(champion!=null||(!room&&!p.stack)){
      moves.append(btn('Leave table',askLeave,'primary','finish'));
    }else if(!room||host()){
      const next=move('next','Next hand','primary');
      if(autoSeconds!=null)next.textContent=nextLabel(autoSeconds);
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
  if(room&&!document.hidden&&motion?.end&&animate&&next.hand===view.hand){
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
    if(busy)plan.autoAt=Date.now()+plan.end+NEXT_HAND_DELAY;
    const oldRank=rank(prefs.profile.wins);
    if(credit(prefs,matchId,view.hand,me(),view.result.awards)){
      savePrefs();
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
    if(settings)nodes.push(text(money(settings.small)+' / '+money(settings.big)+' blinds · '+money(buyIn(prefs))+' in your stack','info'));
    if(profiles.length){
      const rows=el('div','list');rows.id='guests';
      profiles.forEach((p,i)=>{
        if(!p)return;
        const item=entry(p.name+(i===room.seat?' (you)':''),!connected[i]?'Away':(i===0?'Host · ':'')+money(view?.players[i]?.stack??p.buyIn??STARTING_STACK));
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
      nodes.push(start,people.hostPanel());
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
  const current={role,code,entry:buyIn(prefs),profiles:[],connected:[],seat:role==='host'?0:null,status:'waiting',settings};
  try{current.restored=!!JSON.parse(sessionStorage.getItem('velvet-ace-poker:v1:'+role+':'+code))?.started}catch{}
  if(current.restored&&prefs.active!==matchId&&!migrating){
    goHome();toast('That table has already been cashed out.');return;
  }
  room=current;
  if(role==='join')people.pause();
  history.replaceState(null,'','#'+role+'='+code);
  lobby();
  current.link=connect({role,code,settings,profile:myProfile(),local,
    canPost:()=>room===current&&!leaving&&savedPrefs===store.get(PREF)
      &&(current.started?prefs.active===matchId:buyIn(prefs)===current.entry&&(!pendingTable(prefs)||prefs.active===matchId)),
    reservePost(hand,ticket,blind){
      if(hand===0&&prefs.active!==matchId&&!startTable(prefs,matchId))return false;
      return reserveBlind(prefs,matchId,hand,ticket,blind)&&savePrefs();
    },
    cancelPost(ticket){
      if(room===current&&cancelBlind(prefs,ticket)){
        if(!current.started)cashOut(prefs,matchId);
        savePrefs();
      }
    },
    onDealWait(seats){
      if(room!==current||!view?.result)return;
      const names=seats.map(i=>view.players[i]?.name).filter(Boolean).join(', ');
      $('readout').replaceChildren(el('b','','Confirming blinds…'),el('span','','Waiting for '+names+'. Retrying automatically.'));
    },
    onChat(message){if(room===current)table.receive(message)},
    onUpdate(update){
    if(room!==current||refreshProfile())return;
    if(update.status==='left'||(update.status==='ended'&&(host()||!update.view))){
      finishBalance(update.cashOut);
      goHome();if(update.message)toast(update.message);return;
    }
    if(['error','disconnected','ended'].includes(update.status)||update.message)leaving=false;
    if(update.status!=='connected'||update.connected.filter(Boolean).length<2)hands.reset();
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
    if(host()&&!update.view)people.update();
    if(update.message)toast(update.message);
    if(update.view){
      if(!current.started){
        if(!current.restored&&(update.profiles[update.seat]?.buyIn??STARTING_STACK)!==buyIn(prefs)){
          goHome();toast('Your balance changed. Join a new table with your current chips.');return;
        }
        if(prefs.active!==matchId&&!startTable(prefs,matchId)){
          goHome();toast('This seat is no longer active.');return;
        }
        current.started=true;people.pause();
      }
      const stack=update.view.players[update.seat]?.stack;
      if(prefs.pledge&&(update.view.hand>prefs.pledge.hand||update.status==='ended'||update.view.result?.champion!=null)){
        prefs.pledge=null;
      }
      if(!saveStack(prefs,matchId,stack)){
        goHome();toast('Unable to verify your stack.');return;
      }
      if(update.status==='ended')cashOut(prefs,matchId);
      savePrefs();
      const changed=JSON.stringify(update.view)!==JSON.stringify(view);
      if((!view||(paused&&canPlay()&&$('modal').dataset.page==='room'))&&$('modal').open)close();
      if(changed&&$('modal').open){
        const page=$('modal').dataset.page;
        if(['raise','confirm'].includes(page)||(update.view.hand!==view?.hand&&page!=='leave'))close();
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
    funded(()=>{prefs.profile.name=name;savePrefs();profileBadge();close();enter('join',m[1].toLowerCase())});
  },'primary','take-seat');
  link.lastChild.onkeydown=e=>{if(e.key==='Enter')join.click()};
  const name=input('Display name',prefs.profile.name,'join-name');name.lastChild.maxLength=16;
  modal('join','Join a table',name,link,text('Use a trusted host. Their browser deals the cards. Keep your original tab open to rejoin.','hint'),error,join);
}
function hostSetup(){
  funded(()=>tableSetup(prefs.game,false,settings=>{
    prefs.game=settings;
    savePrefs();
    enter('host',createCode(),gameSettings());
  },buyIn(prefs)));
}
const people=lounge({
  local,store,profile:myProfile,
  hosting:()=>host()&&!view&&room.settings?{code:room.code,...room.settings,count:Math.max(1,onlineCount())}:null,
  host:hostSetup,join:()=>joinDialog(),
  accept:code=>funded(()=>{if($('modal').open)close();enter('join',code)}),
  hasSave:()=>!!loadTable()
});
$('online').onclick=()=>people.open();
$('people').onclick=()=>people.open();
window.addEventListener('storage',event=>{if(event.key===PREF||event.key===null)refreshProfile()});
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
window.addEventListener('pagehide',()=>{people.pause();room?.link?.close()});
window.addEventListener('pageshow',e=>{
  if(!e.persisted)return;
  if(refreshProfile())return;
  if(room)route();else if(!view)people.update();
});
if(migrating&&savePrefs()&&read(SOLO))store.set(SOLO,'null');
route();
migrating=false;
window.__game={
  get view(){return structuredClone(view)},
  get seat(){return me()},
  get status(){return room?.status||'offline'},
  get busy(){return sending},
  get seated(){return onlineCount()}
};
