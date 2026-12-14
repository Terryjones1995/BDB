import { COUNTRIES,REGIONS } from './atlas.mjs';
import { newGame, isValid, validOrder, resolveOrder, play, reachable, chooseAction } from './rules.mjs';
import { createDraft } from './draft.js';
import { showPieces, describeArmy } from './armory.js';
import { createBoard } from './board.js';
import { createDice } from './dice.js';
import { connect, createCode } from './online.mjs';

BDB.init({game:'conquest'});
const $=id=>document.getElementById(id);
const SAVE='bdb-world-command-v1';
const local=new URLSearchParams(location.search).get('net')==='local';
const modal=$('modal'),quantity=$('amount');
const dice=createDice($('rolls'));
const map=createBoard(select,clearSelection);
const draft=createDraft(slot=>{
  if(state.phase!=='draft')return;
  const id=state.draft[slot];
  if(id!==-1){
    say(names()[army(id).owner]+' · '+country(id)+' · '+REGIONS[COUNTRIES[id].region].name);
  }else if(mine()&&!autoDraw)submit({type:'draw',slot});
});
const country=id=>COUNTRIES[id].name;
const flags=['★','','◆'];
for(let i=0;i<3;i++){
  const player=$('player').content.firstElementChild.cloneNode(true);
  player.dataset.seat=i;
  player.querySelector('.avatar').textContent=flags[i];
  $('players').append(player);
}
let state,room=null,from=null,to=null,amount=1,fast=BDB.store.get('command-fast')==='1';
let autoDraw=false,lastSlot=null;
const placing=()=>state.phase==='setup'||state.phase==='deploy';
let pending=false,rolling=false,automatic=false,sequence=0,records=[],panel,timer,noticeTimer,diceTimer;
const me=()=>room?.role==='join'?2:0;
const names=()=>!room?['You','BDB','Pip']:me()===0?['You','BDB','Guest']:['Host','BDB','You'];
const connected=()=>!room||room.status==='connected';
const mine=()=>connected()&&state.winner===null&&state.turn===me();
const bot=()=>connected()&&state.winner===null&&(room?room.role==='host'&&state.turn===1:state.turn!==0);
const army=id=>state.countries[id];
const owns=id=>army(id).owner===me();
const tally=i=>state.countries.filter(c=>c.owner===i);
const units=n=>n+(n===1?' troop':' troops');
function say(text) {
  clearTimeout(noticeTimer);
  $('notice').textContent=text;
  $('notice').hidden=!text;
  if(text) noticeTimer=setTimeout(()=>$('notice').hidden=true,2300);
}
function open(id,title) {
  panel=id;
  $('heading').textContent=title;
  for(const s of modal.querySelectorAll('section'))s.hidden=s.id!==id;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function close(){modal.close()}
$('close').onclick=$('ok').onclick=close;
modal.addEventListener('close',()=>{if(!modal.open)panel=null;schedule()});
modal.onclick=e=>{if(e.target===modal)close()};
function topic(id) {
  document.querySelectorAll('.rule-topics button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.topic===id));
  document.querySelectorAll('.rule-page').forEach(page=>page.hidden=page.id!==id);
  if(id==='pieces')showPieces();
}
document.querySelectorAll('.rule-topics button').forEach(b=>b.onclick=()=>topic(b.dataset.topic));
$('help').onclick=()=>{open('instructions','Game rules');topic('pieces')};
$('continue').onclick=close;
$('deal-again').onclick=()=>{close();solo(state.difficulty)};
function settings() {
  $('mute').textContent=BDB.sfx.muted?'Sound off · Enable':'Sound on · Mute';
  $('speed').textContent=fast?'Fast computer turns · Slow down':'Normal computer turns · Speed up';
  for(const el of document.querySelectorAll('input[name=level]'))el.checked=el.value===state.difficulty;
  $('warning').textContent=room?'Leave the room to start a solo game.':'A new campaign replaces your solo save.';
  $('newGame').disabled=!!room;
  open('options','Game settings');
}
$('settings').onclick=settings;
$('mute').onclick=()=>{BDB.sfx.toggle();BDB.sfx.pop();settings()};
function speed(){
  fast=!fast;BDB.store.set('command-fast',fast?'1':'0');paint();schedule();
}
$('speed').onclick=()=>{speed();settings()};
$('history').onclick=()=>{
  const medals=state.medals[me()];
  $('totals').textContent='Round '+state.round+' · '+state.difficulty+' · '+medals+'/3 medals'+(state.conquered&&mine()?' (+1 this turn)':'')+(state.pending[me()]?' · +4 next turn':'');
  $('events').replaceChildren(...records.map(({seat,text})=>{
    const row=document.createElement('li');
    row.dataset.seat=seat;row.textContent=text;return row;
  }));
  if(!records.length)$('events').textContent='No orders this visit yet.';
  open('log','Campaign log');
};
$('regions').onclick=()=>{
  $('regionBody').replaceChildren();
  for(const region of REGIONS){
    const h=document.createElement('h3');
    h.textContent=region.name+' · +'+region.bonus+' troops · '+region.members.filter(owns).length+'/'+region.members.length;
    $('regionBody').append(h);
    for(const id of region.members){
      const button=document.createElement('button');
      button.dataset.seat=army(id).owner;
      button.textContent=country(id)+'  '+army(id).troops;
      button.onclick=()=>{
        close();map.reveal(id);
        say(country(id)+' · '+names()[army(id).owner]+' · '+units(army(id).troops));
      };
      $('regionBody').append(button);
    }
  }
  open('regionList','Region bonuses');
};
function stash(){
  if(room)return;
  const data=JSON.stringify(state);
  BDB.store.set(SAVE,data);
  if(BDB.store.get(SAVE)!==data)say('Saving is unavailable. Keep this tab open.');
}
function reset() {
  clearTimeout(timer);clearTimeout(diceTimer);sequence++;
  rolling=pending=automatic=autoDraw=false;lastSlot=null;
  dice.clear();$('battle').hidden=true;
  from=to=null;records=[];say('');
}
function solo(difficulty) {
  reset();
  let previous;
  if(!difficulty){
    try{previous=JSON.parse(BDB.store.get(SAVE))}catch{}
  }
  state=isValid(previous)?previous:newGame(Date.now(),difficulty||'normal');
  if(!isValid(previous))stash();
  prepare();
  paint();map.home(false);
  if(state.winner!==null)results();
  else if(previous===state&&!state.draft&&!BDB.store.get('command-draft-intro')){
    BDB.store.set('command-draft-intro','1');
    open('welcome','Country cards are here');
  }
  schedule();
}
$('newGame').onclick=()=>{
  if(room)return;
  close();solo(document.querySelector('input[name=level]:checked').value);BDB.sfx.pop();
};

function targets() {
  if(from===null||!mine())return new Set();
  if(state.phase==='attack')return new Set(COUNTRIES[from].neighbors.filter(id=>!owns(id)));
  if(state.phase==='fortify')return new Set(reachable(state,from));
  return new Set();
}
function bounds(){
  if(placing())return [1,state.reserve];
  if(state.phase==='occupy')return [state.occupation.min,state.occupation.max];
  if(from===null)return [1,1];
  const mobile=army(from).troops-1;
  return [1,state.phase==='attack'?Math.min(mobile,3):mobile];
}
function setAmount(value){
  amount=value;
  quantity.value=String(value);
}
function prepare(){
  from=to=null;automatic=false;
  if(state.phase==='occupy'&&mine())({from,to}=state.occupation);
  setAmount(bounds()[1]);
}
function hideDice(){clearTimeout(diceTimer);$('battle').hidden=true}
$('dismiss').onclick=hideDice;
function clearSelection(){
  if(rolling||pending||!mine()||state.phase==='occupy')return;
  prepare();hideDice();say('');paint();
}
function select(id){
  if(!mine()||rolling||pending||['draft','occupy'].includes(state.phase))return;
  hideDice();say('');
  if(id===from){clearSelection();return}
  if(targets().has(id))to=to===id?null:id;
  else if(!owns(id)){
    say(country(id)+' · '+names()[army(id).owner]+' · '+units(army(id).troops)+
      (from!==null?' · No route from '+country(from):''));return;
  }else{
    if(!placing()&&army(id).troops<2)return say('One troop must stay in '+country(id)+'.');
    from=id;to=null;
    if(!placing()&&!targets().size){
      say(country(id)+(state.phase==='attack'?' has no enemy neighbors.':' has no connected allies.'));
      from=null;
    }
  }
  automatic=false;setAmount(state.phase==='setup'?1:bounds()[1]);
  BDB.sfx.tick();paint();
}
$('cancel').onclick=clearSelection;
document.addEventListener('keydown',e=>{
  if(modal.open||e.key!=='Escape')return;
  if(automatic){automatic=false;paint();schedule();return}
  if(to!==null&&state.phase!=='occupy'&&!rolling&&!pending){to=null;hideDice();paint()}
  else clearSelection();
});
function step(delta){
  const [min,max]=bounds();
  const value=amount===null?min:amount+delta;
  setAmount(Math.max(min,Math.min(max,value)));
  BDB.sfx.tick();paintControls();
}
$('less').onclick=()=>step(-1);
$('more').onclick=()=>step(1);
$('maximum').onclick=()=>{setAmount(bounds()[1]);BDB.sfx.tick();paintControls()};
quantity.onfocus=()=>quantity.select();
quantity.oninput=()=>{
  // Keep partial edits on screen. Never submit the previous value while
  // the current entry is empty, fractional or outside the legal range.
  amount=/^[0-9]+$/.test(quantity.value)?quantity.valueAsNumber:null;
  paintControls();
};
quantity.onkeydown=e=>{
  if(e.key!=='Enter'||e.isComposing)return;
  e.preventDefault();
  if(!e.repeat&&!quantity.disabled&&!$('primary').disabled)$('primary').click();
};
function order(){
  if(placing())return {type:'deploy',to:from,amount};
  if(state.phase==='attack')return {type:'attack',from,to,dice:amount};
  if(state.phase==='occupy')return {type:'occupy',amount};
  return {type:'move',from,to,amount};
}

function paintControls(){
  const {phase,turn,reserve,round,winner}=state;
  const locked=rolling||pending;
  const active=mine();
  const aiming=(phase==='attack'||rolling)&&to!==null;
  const ready=placing()?from!==null:to!==null;
  const drawing=phase==='draft', setup=phase==='setup';
  $('orders').classList.toggle('dealing',drawing);
  $('orders').classList.toggle('placing',setup);
  $('start-progress').hidden=!drawing&&!setup;
  $('phases').hidden=drawing||setup;
  $('start-progress').textContent=drawing?tally(me()).length+' / 16 countries':setup?'Starting armies':'';
  $('spread').hidden=!setup||!active;
  $('spread').disabled=locked;
  describeArmy(active&&to!==null&&!aiming?army(from):null);
  $('turn').textContent=winner!==null?'Game over':turn===me()?'Your turn':names()[turn]+'’s turn';
  $('turn').dataset.seat=turn;$('round').textContent='Round '+round;
  const phases=['deploy','attack','fortify'];
  document.querySelectorAll('#phases span').forEach((el,i)=>{
    el.classList.toggle('active',phases[i]===(phase==='occupy'?'attack':phase));
  });
  $('orders').classList.toggle('detailed',active&&ready);
  $('step').hidden=!active||!ready;
  $('cancel').hidden=!active||from===null||phase==='occupy'||aiming;
  $('next').hidden=!active||!['attack','fortify'].includes(phase);
  $('next').textContent=phase==='attack'?'Fortify ›':'End turn';
  $('primary').classList.toggle('on',drawing&&autoDraw);
  $('auto').hidden=!active||!aiming;
  $('auto').textContent=automatic?'Stop':'Auto-roll';
  $('auto').disabled=locked&&!automatic;
  for(const id of ['next','cancel','less','more'])$(id).disabled=locked||automatic;
  const [min,max]=bounds();
  const moving=active&&ready&&!aiming&&!locked;
  const invalid=moving&&(!Number.isSafeInteger(amount)||amount<min||amount>max);
  quantity.hidden=aiming;
  quantity.disabled=!moving;
  quantity.min=min;quantity.max=max;
  quantity.style.setProperty('--digits',String(max).length);
  quantity.setAttribute('aria-label',placing()?'Troops to place':'Troops to move');
  quantity.setAttribute('aria-invalid',String(invalid));
  $('dice-count').hidden=!aiming;
  $('dice-count').textContent=amount;
  $('maximum').hidden=phase!=='occupy'||!active||rolling||min===max;
  $('maximum').disabled=locked||amount===max;
  $('less').disabled||=amount!==null&&amount<=min;
  $('more').disabled||=amount!==null&&amount>=max;
  function tell(title,detail,button,enabled=true) {
    $('title').textContent=title;
    $('detail').textContent=invalid?'Enter '+(min===max?units(min):'a whole number from '+min+' to '+max)+'.':detail;
    $('primary').textContent=button||'';
    $('primary').hidden=!button;
    $('primary').disabled=!enabled||invalid;
  }
  if(winner!==null)return tell('World conquered',names()[winner]+' won the campaign.','Results');
  if(!connected())return tell('Online game paused','Both players must be connected.','Room');
  if(pending)return tell('Sending order…','Waiting for the host.','Sending',false);
  if(drawing){
    const last=active&&records.find(row=>row.seat===me());
    const detail=last?.text||records[0]?.text||'You’ll get one troop in each country.';
    const headline=active&&!autoDraw?'Pick a face-down card':active?'Choosing for you…':names()[turn]+' is picking…';
    return tell(headline,detail,autoDraw?'Stop auto-pick':'Auto-pick');
  }
  if(setup&&active){
    const color=me()===0?'blue':'gold';
    return from===null?
      tell('Place '+units(reserve),'Select a '+color+' country or spread your troops evenly.'):
      tell(country(from)+' · '+units(army(from).troops),units(reserve)+' left to place.','Place');
  }
  if(!active){
    const line=records[0]?.text||'Waiting for orders…';
    return tell(tally(me()).length?names()[turn]+' · '+phase:'Your army is out',line,bot()?(fast?'Normal speed':'Fast forward'):'Campaign log');
  }
  if(rolling)return tell('Rolling dice…',country(state.lastBattle.from)+' vs '+country(state.lastBattle.to),'Rolling',false);
  if(phase==='deploy'){
    const tone=me()===0?'blue':'gold';
    return from===null?
      tell('Deploy '+units(reserve),'Select a '+tone+' country to reinforce.','Deploy',false):
      tell(country(from)+' · '+units(army(from).troops),units(reserve)+' available · Choose how many to place.','Deploy');
  }
  if(phase==='occupy'){
    const range=min===max?units(min):min+'–'+max+' troops';
    return tell(country(to)+' captured','Move '+range+' from '+country(from)+' · '+(army(from).troops-amount)+' left behind','Occupy');
  }
  if(phase==='attack'){
    if(from===null)return tell('Choose a country to attack from','Use a border with two or more troops, or go to Fortify.');
    if(to===null)return tell(country(from)+' · '+units(army(from).troops),'Select a highlighted enemy country.');
    const defense=Math.min(army(to).troops,2);
    return tell(country(from)+' → '+country(to),army(from).troops+' vs '+army(to).troops+' troops · '+defense+' defense '+(defense===1?'die':'dice'),
      'Roll '+amount+(amount===1?' die':' dice'),!automatic);
  }
  if(from===null)return tell('Fortify your front','Move troops once between connected countries, or end your turn.');
  if(to===null)return tell(country(from)+' · '+units(army(from).troops),'Choose a highlighted ally to reinforce.');
  tell(country(from)+' → '+country(to),'Move '+units(amount)+' and end your turn.','Move');
}
function paint(){
  const labels=names();
  const drawing=state.phase==='draft';
  $('stage').classList.toggle('drawing',drawing);
  $('stage').setAttribute('aria-label',drawing?'Country draw':'World map');
  $('draft').hidden=!drawing;
  [...$('players').children].forEach((el,i)=>{
    const countries=tally(i),size=countries.reduce((sum,c)=>sum+c.troops,0);
    el.classList.toggle('active',state.turn===i&&state.winner===null);
    el.classList.toggle('out',!drawing&&!countries.length);
    el.querySelector('strong').textContent=labels[i];
    const [a,b]=el.querySelectorAll('.stats span');
    a.textContent=countries.length;b.textContent=size;
    el.title=labels[i]+' · '+countries.length+' countries · '+units(size)+' · '+state.medals[i]+'/3 medals';
    el.setAttribute('aria-label',el.title);
  });
  $('online').querySelector('span').textContent=room?(connected()?'Online':'Room'):'Play online';
  $('online').setAttribute('aria-label',room?'Online room':'Play online');
  paintControls();
  if(drawing)draft.show(state,labels,mine()&&!pending&&!autoDraw,lastSlot);
  else map.update({state,from,to,me:me(),names:labels,targets:targets()});
}

function note(prev,a){
  const p=names()[prev.turn];
  switch(a.type){
    case 'draw':return p+' drew '+country(a.country)+' · '+REGIONS[COUNTRIES[a.country].region].name;
    case 'spread':return p+' placed the remaining troops';
    case 'deploy':return p+' placed '+a.amount+' in '+country(a.to);
    case 'attack':{
      const b=state.lastBattle;
      return p+(b.captured?' captured ':' attacked ')+country(a.to)+' · '+b.attack.join(' ')+' vs '+b.defense.join(' ');
    }
    case 'occupy':return p+' moved '+a.amount+' into '+country(prev.occupation.to);
    case 'move':return p+' reinforced '+country(a.to)+' from '+country(a.from);
    case 'end':return p+' ended the turn';
    default:return p+' finished attacking';
  }
}
async function battle(prev,token) {
  const {attack,defense,attackerLoss,defenderLoss,from:src,to:dest,captured}=state.lastBattle;
  const attacker=prev.turn,defender=prev.countries[dest].owner;
  const quick=attacker!==me()&&fast;
  clearTimeout(diceTimer);
  $('battle').hidden=false;
  $('battle').classList.remove('low');
  const tray=$('battle').getBoundingClientRect();
  const coversFront=[src,dest].some(id=>{
    const counter=$('country-'+COUNTRIES[id].code).getBoundingClientRect();
    return counter.right>tray.left&&counter.left<tray.right&&counter.bottom>tray.top&&counter.top<tray.bottom;
  });
  $('battle').classList.toggle('low',coversFront);
  $('source').textContent=country(src);$('source').dataset.seat=attacker;
  $('target').textContent=country(dest);$('target').dataset.seat=defender;
  $('loss').textContent='Rolling…';
  $('rolls').setAttribute('aria-label',attack.join(', ')+' against '+defense.join(', '));
  if(!quick)BDB.sfx.tick();
  await dice.show({attack,defense,attacker,defender},!quick&&!BDB.reduced);
  if(token!==sequence)return;
  const losses=attackerLoss&&defenderLoss?'Both sides lose one troop':
    country(attackerLoss?src:dest)+' loses '+units(attackerLoss||defenderLoss);
  $('loss').textContent=losses+(captured?' · Captured!':'');
  diceTimer=setTimeout(hideDice,quick?650:3200);
  if(!quick){
    if(captured&&attacker===me())BDB.sfx.good();
    else if(captured&&defender===me())BDB.sfx.bad();
    else BDB.sfx.pop();
  }
}

async function accept(next,a){
  clearTimeout(timer);
  const prev=state,token=++sequence;
  pending=false;rolling=a.type==='attack';
  state=next;
  stash();
  if(a.type==='draw'){
    lastSlot=a.slot;
    if(prev.turn!==me())BDB.sfx.tick();
    if(next.phase!=='draft'){
      autoDraw=false;
      pending=true;
      draft.show(next,names(),false,lastSlot);
      $('title').textContent='All 48 countries claimed';
      $('detail').textContent=note(prev,a);
      $('primary').disabled=true;
      await new Promise(done=>setTimeout(done,BDB.reduced?100:800));
      if(token!==sequence)return;
      pending=false;
    }
  }
  if(rolling){
    paintControls();
    await battle(prev,token);
    if(token!==sequence)return;
    rolling=false;
  }else if(prev.turn===me())BDB.sfx.pop();
  records.unshift({seat:prev.turn,text:note(prev,a)});
  records.length=Math.min(40,records.length);
  if(a.type==='attack'&&mine()&&state.phase==='attack'&&army(a.from).troops>1){
    from=a.from;to=a.to;setAmount(Math.min(a.dice,bounds()[1]));
  }else {
    prepare();
    if(mine()&&a.type==='occupy'&&army(prev.occupation.to).troops>1){
      from=prev.occupation.to;if(!targets().size)from=null;
    }
  }
  if(mine()&&prev.turn!==me()&&state.phase!=='draft'){
    say('Your turn · '+units(state.reserve)+' ready');
    BDB.sfx.good();
  }
  paint();
  if(a.type==='attack'&&state.phase==='occupy'&&mine()&&!modal.open&&matchMedia('(pointer:fine)').matches){
    quantity.focus({preventScroll:true});
    quantity.select();
  }
  if(state.winner!==null){
    if(!room)BDB.addScore(tally(me()).length);
    if(state.winner===me())BDB.sfx.big();else BDB.sfx.bad();
    results();
  }
  schedule();
}
function submit(intent){
  if(!connected()||pending||rolling||!validOrder(state,intent))return;
  if(intent.type!=='attack')hideDice();
  say('');
  if(!room){
    const action=resolveOrder(state,intent);
    accept(play(state,action),action);
    return;
  }
  pending=room.role==='join';
  if(!room.connection.submit(intent)){
    pending=automatic=autoDraw=false;
    say('Order not sent. Check your connection.');
  }
  paintControls();
}
function schedule(){
  clearTimeout(timer);
  if(pending||rolling||state.winner!==null||!connected())return;
  if(!room&&(document.hidden||modal.open))return;
  if(state.phase==='draft'){
    if(bot()||(autoDraw&&mine()&&!modal.open)){
      const delay=autoDraw||fast?125:bot()?620:260;
      timer=setTimeout(()=>{
        if((bot()&&(room||(!document.hidden&&!modal.open)))||(autoDraw&&mine()&&!modal.open)){
          submit(chooseAction(state));
        }
      },delay);
    }
  }else if(bot()){
    const wait=fast?95:state.phase==='occupy'?600:380;
    timer=setTimeout(()=>{
      if(bot()&&(room||(!document.hidden&&!modal.open)))submit(chooseAction(state));
    },wait);
  }else if(automatic&&mine()&&to!==null&&state.phase==='attack'){
    timer=setTimeout(()=>{if(automatic&&mine()&&!modal.open)submit(order())},520);
  }
}
document.addEventListener('visibilitychange',schedule);
$('primary').onclick=()=>{
  if(state.winner!==null)return results();
  if(!connected())return lobby();
  if(state.phase==='draft'){
    autoDraw=!autoDraw;paint();schedule();return;
  }
  if(!mine())return bot()?speed():$('history').click();
  if(!automatic)submit(order());
};
$('spread').onclick=()=>{if(mine()&&state.phase==='setup')submit({type:'spread'})};
$('auto').onclick=()=>{
  if(!mine()||state.phase!=='attack'||to===null)return;
  automatic=!automatic;
  if(automatic)submit(order());else {paintControls();schedule()}
};
$('next').onclick=()=>{
  if(!mine()||automatic)return;
  submit({type:state.phase==='attack'?'fortify':'end'});
};
function results(){
  const winner=state.winner;
  $('winner').textContent=names()[winner]+' took all '+COUNTRIES.length+' countries in round '+state.round+'.';
  $('final').replaceChildren(...names().map((label,i)=>{
    const row=document.createElement('p');row.dataset.seat=i;
    row.textContent=label+' · '+tally(i).length+' countries · '+units(tally(i).reduce((s,c)=>s+c.troops,0));
    return row;
  }));
  $('again').textContent=room?'Return to solo':'Play again';
  open('results',winner===me()?'World conquered!':'Defeat');
}
$('again').onclick=()=>{if(room)return leave();close();solo(state.difficulty)};

function lobby(){
  const status=room?.status;
  const host=room?.role==='host';
  const messages={
    waiting:host?'Send this link to one friend. You command blue. Your friend commands gold.':'Connecting to your host. Your color is gold.',
    connected:'Both players are connected. You command '+(host?'blue':'gold')+'. BDB plays red.',
    disconnected:'The connection dropped. Orders are paused until both players are back.',
    full:'The gold army already has a commander. Ask for a new invitation.',
    error:'Could not open this game. Check tab storage and your connection.'
  };
  $('status').textContent=messages[status]||'Invite one friend to fight for the world. You command blue, your friend commands gold, and BDB plays red.';
  $('networkInfo').textContent=!room?'Solo progress stays saved. The game uses a direct browser connection.':
    status==='connected'?'Keep both tabs open. Refresh this tab to rejoin.':'Use the original tab to reconnect. Some networks block peer connections.';
  $('linkBox').hidden=!host||status!=='waiting';
  if(host)$('link').value=location.href.split('#')[0]+'#join='+room.code;
  $('copy').textContent='Copy link';
  $('host').hidden=!!room;$('leave').hidden=!room;
  $('retry').hidden=!['waiting','disconnected','error'].includes(status);
  open('lobby',!room?'Play online':host?'Your room':'Join a friend');
}
function enter(role,code,initial){
  room?.connection?.close();
  reset();
  const active={role,code,status:'waiting'};
  room=active;state=initial||newGame();
  history.replaceState(null,'','#'+role+'='+code);
  lobby();paint();
  active.connection=connect({role,code,initial,local,onUpdate(update){
    if(room!==active)return;
    const was=active.status;
    active.status=update.status;
    if(update.state&&update.action&&connected()){
      accept(update.state,update.action);
      return;
    }
    sequence++;
    rolling=pending=autoDraw=false;lastSlot=null;
    if(update.state)state=update.state;
    prepare();paint();
    if(connected()){
      if(panel==='lobby')close();
      if(was!=='connected'){say('Connected · You command '+(me()===0?'blue':'gold'));map.home(false)}
      if(state.winner!==null)results();
    }else if(state.winner===null&&(panel==='lobby'||was!==active.status))lobby();
    schedule();
  }});
}
function leave(){
  const old=room;room=null;old?.connection?.close();
  history.replaceState(null,'',location.pathname+location.search);
  close();solo();
}
$('online').onclick=lobby;
$('host').onclick=()=>enter('host',createCode(),newGame(Date.now(),state.difficulty));
$('leave').onclick=leave;
$('retry').onclick=()=>location.reload();
$('link').onclick=()=>$('link').select();
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('link').value);$('copy').textContent='Link copied'}
  catch{$('link').select();$('copy').textContent='Select and copy above'}
};
function route(){
  const m=/^#(host|join)=([0-9a-f]{32})$/.exec(location.hash);
  if(m)enter(m[1],m[2]);
  else if(room)leave();
  else solo();
}
window.addEventListener('hashchange',route);
window.addEventListener('pagehide',()=>room?.connection?.close());
window.addEventListener('pageshow',e=>{if(e.persisted&&room)route()});
route();
window.__game={get state(){return structuredClone(state)},get status(){return room?.status||'solo'},get seat(){return me()},get busy(){return pending||rolling}};
