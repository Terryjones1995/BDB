import {money,cardFace,describeCard,decks,felts} from './cards.js';

export const $=id=>document.getElementById(id);
export function el(tag,cls,text){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!=null)node.textContent=text;
  return node;
}
export function btn(label,click,cls='',id){
  const b=el('button',cls,label);
  if(id)b.id=id;
  b.type='button';b.onclick=click;
  return b;
}
export function icon(id){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const use=document.createElementNS(svg.namespaceURI,'use');
  use.setAttribute('href','#'+id);svg.append(use);return svg;
}
export function text(value,cls){return el('p',cls,value)}
export function row(...children){
  const shell=el('div','flex');shell.append(...children);return shell;
}
export function group(title,...children){
  const block=el('div','group');block.append(el('span','caps',title),...children);return block;
}
export function input(label,value,id,type='text'){
  const container=el('label','',label),field=el('input');
  field.id=id;field.type=type;field.value=value;field.autocomplete='off';
  container.append(field);return container;
}
export function options(labels,selected,change,cls='seg'){
  const box=el('div',cls);
  function mark(n){
    [...box.children].forEach((b,i)=>b.setAttribute('aria-pressed',i===n));
  }
  labels.forEach((label,i)=>{
    const b=btn(label,()=>{mark(i);change(i)});
    box.append(b);
  });
  mark(selected);
  return box;
}
export function entry(title,detail){
  const e=el('div','entry');e.append(el('span','',title),el('span','tail',detail));return e;
}
export function modal(id,title,...nodes){
  $('modal').dataset.page=id;
  $('heading').textContent=title;
  $('eyebrow').textContent='Velvet Ace';
  $('content').replaceChildren(...nodes);
  if(!$('modal').open)$('modal').showModal();
  $('modal').scrollTop=0;
}
export function close(){$('modal').close()}
$('close').onclick=close;
$('modal').oncancel=e=>{e.preventDefault();close()};
$('modal').onclick=e=>{if(e.target===$('modal'))close()};
let toastTimer;
export function toast(message){
  clearTimeout(toastTimer);
  $('toast').hidden=false;$('toast').textContent=message;
  toastTimer=setTimeout(()=>$('toast').hidden=true,2400);
}
export function choice(title,question,action,fn){
  modal('confirm',title,text(question),btn(action,()=>{close();fn()},'primary','confirm'),btn('Cancel',close));
}

const palette=['#eec16c','#46daba','#fb8f84','#71c3ff','#e1abff','#f8c6aa','#92ce73','#d7e2f9'];
export const tiers=[[0,'Rookie'],[1,'Bronze'],[5,'Silver'],[15,'Gold'],[30,'Platinum'],[60,'Diamond'],[100,'Royal']];
export const rank=wins=>tiers.filter(([n])=>n<=wins).at(-1)[1];
export function avatar(player){
  const av=el('span','avatar');
  av.style.setProperty('--accent',palette[player.color]);
  av.setAttribute('aria-hidden','true');
  import('./characters.js').then(({character})=>{
    if(!av.isConnected)return;
    const seat=av.closest('.seat');
    if(seat&&av.closest('.live-table'))return;
    const x=seat?parseFloat(seat.style.left):50;
    character(av,player,x<40 ? .37 : x>60 ? -.37 : 0);
  });
  return av;
}
export function showRanks(person){
  const list=el('div');
  for(const [n,title] of tiers){
    const item=entry(title,n===1?'1 win':n+' wins');list.append(item);
    if(title===rank(person.wins))item.classList.add('picked');
  }
  modal('ranks','Your rank',text(person.name+' · '+rank(person.wins)+' · '+person.wins+' hands won','bank'),list,
    text('Win a share of any pot to earn one win for the hand. Side pots and ties count at most once. Wins are saved on this device.','hint'),
    btn('Back to the table',close,'primary'));
}
export function editProfile(current,commit){
  const p={...current};
  const nickname=input('Display name',p.name,'nickname');
  const field=nickname.lastChild;field.maxLength=16;
  const grid=options(Array.from({length:17},()=>''),p.avatar,i=>{p.avatar=i},'avatars');
  function refresh(){
    [...grid.children].forEach((b,i)=>{
      b.setAttribute('aria-label','Character '+(i+1));
      b.replaceChildren(avatar({...p,avatar:i,name:field.value.trim()||'Me'}));
    });
  }
  const shades=options(palette.map(()=>''),p.color,i=>{p.color=i;refresh()},'swatches');
  [...shades.children].forEach((b,i)=>{
    b.style.setProperty('--swatch',palette[i]);b.setAttribute('aria-label','Frame '+(i+1));
  });
  const colors=['#eab38b','#c38154','#874930','#583226'];
  const skin=options(colors.map(()=>''),p.skin,i=>{p.skin=i},'swatches');
  [...skin.children].forEach((b,i)=>{
    b.className='skin';b.style.setProperty('--swatch',colors[i]);b.setAttribute('aria-label','Hand tone '+(i+1));
  });
  refresh();
  modal('profile','Player profile',nickname,group('Choose your character',grid),group('Frame color',shades),group('Hand tone',skin),
    btn('Save profile',()=>{
      p.name=field.value.replace(/[\x00-\x1f\x7f]/g,'').trim();
      if(!p.name){field.focus();return}
      close();commit(p);
    },'primary','save-profile'));
}
export function styleTable(prefs,commit){
  const p={...prefs};
  const felt=options(felts,p.felt,i=>p.felt=i);
  const cards=options(decks,p.deck,i=>p.deck=i,'radio-cards');
  [...cards.children].forEach((b,i)=>{
    const face=el('canvas');face.width=150;face.height=210;
    face.getContext('2d').drawImage(cardFace(-1,i),0,0,150,210);
    b.prepend(face);
  });
  const suit=options(['Red & black','Four colors'],p.four?1:0,i=>p.four=i===1);
  const screen=[];
  if(document.fullscreenEnabled){
    const toggle=btn('',async()=>{
      try{
        if(document.fullscreenElement)await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
        close();
      }catch{toast('Full screen is unavailable in this browser.')}
    },'green','fullscreen');
    toggle.textContent=document.fullscreenElement?'Exit full screen':'Play full screen';
    screen.push(toggle);
  }
  modal('style','Table & deck',...screen,group('Felt',felt),group('Card backs',cards),group('Suit colors',suit),
    text('These choices change your view only.','hint'),btn('Apply',()=>{close();commit(p)},'primary','apply-style'));
}
export function tableSetup(initial,offline,commit,chipsAvailable){
  const settings={...initial};
  const size=options(['2','3','4','5','6'],settings.size-2,i=>settings.size=i+2);
  const levels=['easy','normal','hard'];
  const skill=options(['Casual','Regular','Expert'],levels.indexOf(initial.level),i=>settings.level=levels[i]);
  const sb=input('Small blind ($)',settings.small,'small','number');
  const bb=input('Big blind ($)',settings.big,'big','number');
  const presets=[[10,20],[25,50],[50,100],[100,200]];
  const savedPreset=presets.findIndex(([s,b])=>settings.small===s&&settings.big===b);
  const chips=options(presets.map(p=>p.join(' / ')),savedPreset,i=>{
    [sb.lastChild.value,bb.lastChild.value]=presets[i];
  });
  for(const field of [sb.lastChild,bb.lastChild]){
    field.min=1;field.max=10000;field.step=1;field.inputMode='numeric';
    field.oninput=()=>[...chips.children].forEach(b=>b.setAttribute('aria-pressed','false'));
  }
  const error=el('p','error');error.hidden=true;error.setAttribute('role','alert');
  const seats=offline?[group('Players including you',size),group('Computer skill',skill)]:[];
  modal('setup',offline?'Offline table':'Host a private table',
    text('Your stack · '+money(chipsAvailable)+' in play chips · 30s turns','info'),...seats,
    group('Blinds · choose a preset or enter your own',chips),row(sb,bb),error,
    btn(offline?'Deal me in':'Create room',()=>{
      const s=sb.lastChild.valueAsNumber,b=bb.lastChild.valueAsNumber;
      if(!Number.isInteger(s)||!Number.isInteger(b)||s<1||b>10000||s>=b){
        error.hidden=false;error.textContent='Use whole dollars from $1 to $10,000. The big blind must be larger.';return;
      }
      close();commit({...settings,small:s,big:b});
    },'primary','deal'));
}

export function cardRow(ids,best,four){
  const holder=el('div','card-preview');
  for(const id of ids){
    if(id<0)continue;
    const cv=el('canvas',best.includes(id)?'best':'');
    cv.setAttribute('aria-label',describeCard(id));cv.width=150;cv.height=210;
    cv.getContext('2d').drawImage(cardFace(id,0,four),0,0,150,210);
    holder.append(cv);
  }
  return holder;
}
export function rules(){
  const list=el('ol');
  for(const rule of [
    'New players start with '+money(10000)+' in play chips. You take your current balance to every table. Clothing purchases use these same chips. The two players to the left of the dealer post the blinds. Heads up, the dealer posts the small blind.',
    'Each turn lasts 30 seconds. If time runs out, you check when it’s free or fold to a bet. Leaving returns your remaining stack to the lobby. Bets stay in the pot. Reconnect before the next deal to keep your seat. If the host leaves, the table closes.',
    'Tap a portrait to see player stats. Open table chat to send a quick line to everyone.',
    'You get two private cards. Combine them with the board to make your best five. You can use both, one or neither private card.',
    'Bet before the flop, then after the three-card flop, the turn and the river. Check for free, call a bet, raise the total or fold. All-in players can win only the pots they contributed to.',
    'The last player left after folds can show or muck. Contested pots go to the best hand, with ties split. The last player with chips wins the table. A new hand starts automatically after seven seconds. If you don’t choose to show your cards, they stay private.'
  ])list.append(el('li','',rule));
  modal('rules','Texas Hold’em',list,text('Strongest to weakest','caps'),
    text('Royal flush · Straight flush · Four of a kind · Full house · Flush · Straight · Three of a kind · Two pair · One pair · High card'),
    text('The meter estimates your share at showdown against random hidden cards, including ties. Actual results will vary.','hint'),
    btn('Got it',close,'primary'));
}
