import {STARTING_STACK,MAX_BUY_IN,isValid} from './rules.mjs';

// Local, play-money progression. A receipt identifies the hand rather than
// the amount paid out, so reloading or winning several pots still counts once.
export const defaultProfile={name:'Player',avatar:0,color:0,skin:1,wins:0,outfit:0};
export const defaultStyle={felt:0,deck:0,four:false};
export const defaultGame={small:50,big:100,size:6,level:'normal'};
const amount=n=>Number.isSafeInteger(n)&&n>=0;
const tableId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
const OWNED_LIMITS={jackets:7,hats:3,eyewear:3};
const range=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
const cleanOwned=(source,key,max)=>{
  const values=Array.isArray(source?.[key])?source[key]:[];
  return [...new Set([0,...values.filter(value=>range(value,0,max))])].sort((a,b)=>a-b);
};
function sanitizeOutfit(outfit,owned){
  let value=outfit;
  const parts=[['jackets',0,7],['hats',3,3],['eyewear',5,3]];
  for(const [key,shift,max] of parts){
    const part=(value>>shift)&max;
    if(!owned[key].includes(part))value&=~(max<<shift);
  }
  return value;
}
function validSolo(save){
  return tableId(save?.id)&&['easy','normal','hard'].includes(save.level)&&isValid(save.state);
}
export function loadPrefs(data,legacySave){
  const p=data?.profile,style=data?.style,g=data?.game;
  const profile=p&&typeof p.name==='string'&&p.name.trim().length&&p.name.length<=16&&
    range(p.avatar,0,16)&&range(p.color,0,7)&&range(p.skin,0,3)&&range(p.wins,0,10000000)&&
    (p.outfit===undefined||range(p.outfit,0,255))?
    {name:p.name,avatar:p.avatar,color:p.color,skin:p.skin,wins:p.wins,outfit:p.outfit??0}:{...defaultProfile};
  const validStyle=range(style?.felt,0,2)&&range(style.deck,0,2)&&typeof style.four==='boolean';
  const validGame=range(g?.small,1,9999)&&range(g.big,g.small+1,10000)&&range(g.size,2,6)&&['easy','normal','hard'].includes(g.level);
  const receipts=Array.isArray(data?.receipts)?data.receipts.filter(r=>typeof r==='string'&&r.length<65).slice(-256):[];
  const rawOwned=data?.owned??data?.wardrobe?.owned;
  const owned={
    jackets:cleanOwned(rawOwned,'jackets',7),
    hats:cleanOwned(rawOwned,'hats',3),
    eyewear:cleanOwned(rawOwned,'eyewear',3),
  };
  // Preserve the actual stack (including a finished table) before removing
  // the old save. The historical wardrobe bonus is never added to winnings.
  const legacy=!Object.hasOwn(data??{},'chips');
  const save=legacy?legacySave:data?.solo;
  const valid=validSolo(save);
  const stack=valid?save.state.players[0].stack:null;
  const chips=legacy?stack??Math.max(STARTING_STACK,amount(data?.wallet)?data.wallet:0)
    :amount(data.chips)?data.chips:STARTING_STACK;
  const active=legacy?(valid&&save.state.result?.champion==null?save.id:null):tableId(data.active)?data.active:null;
  const reserve=amount(data?.reserve)&&data.reserve<=chips?data.reserve:0;
  const solo=valid&&save.id===active&&stack===chips-reserve&&save.state.result?.champion==null
    &&(!save.state.result||stack>0)?save:null;
  const recovery=legacy?profile.wins>0&&(!valid||save.state.result?.champion!==0):data.recovery===true;
  const pledge=data?.pledge;
  const hold=active&&!solo&&tableId(pledge?.ticket)&&range(pledge.blind,0,Math.min(10000,chips))
    &&amount(pledge.hand)&&amount(pledge.until)?pledge:null;
  profile.outfit=sanitizeOutfit(profile.outfit,owned);
  return {profile,style:validStyle?{...style}:{...defaultStyle},game:validGame?{...g}:{...defaultGame},
    receipts,owned,chips,active,solo,reserve,recovery,pledge:hold};
}

export const pendingTable=prefs=>!!prefs.active&&!prefs.solo;
export const buyIn=prefs=>Math.min(MAX_BUY_IN,prefs.chips);
export function startTable(prefs,id){
  if(!tableId(id)||!prefs.chips||pendingTable(prefs))return false;
  prefs.active=id;
  prefs.solo=null;
  prefs.reserve=prefs.chips-buyIn(prefs);
  prefs.recovery=false;
  return true;
}

// Assign the current stack instead of accumulating pot receipts. It already
// includes calls, returned bets and every side pot this seat actually won.
export function saveStack(prefs,id,stack,solo=null){
  if(!tableId(id)||prefs.active!==id||!amount(stack)||!amount(stack+prefs.reserve))return false;
  prefs.chips=stack+prefs.reserve;
  prefs.solo=solo&&solo.state.result?.champion==null&&(!solo.state.result||stack>0)?solo:null;
  if(solo&&!prefs.solo)cashOut(prefs,id);
  return true;
}

// A short reservation outlives the host's three-second deal attempt. If
// the tab disappears before seeing the result, an unconfirmed blind cannot
// be spent elsewhere. A cancel or the authoritative board settles the hold.
export function reserveBlind(prefs,id,hand,ticket,blind){
  if(!pendingTable(prefs)||prefs.active!==id||!tableId(ticket)||!range(blind,0,Math.min(10000,prefs.chips)))return false;
  prefs.pledge={hand,ticket,blind,until:Date.now()+6000};
  return true;
}
export function cancelBlind(prefs,ticket){
  if(!prefs.pledge||prefs.pledge.ticket!==ticket)return false;
  prefs.pledge=null;
  return true;
}
export const posting=prefs=>!!prefs.pledge&&prefs.pledge.until>Date.now();
export const available=prefs=>prefs.chips-(prefs.pledge?.blind??0);
export function cashOut(prefs,id){
  if(prefs.active!==id||posting(prefs))return false;
  prefs.chips=available(prefs);prefs.pledge=null;
  prefs.active=null;prefs.solo=null;prefs.reserve=0;
  return true;
}

export function restoreWin(prefs,seats){
  if(!prefs.recovery||!range(seats,2,6)||seats*STARTING_STACK<=prefs.chips)return false;
  cashOut(prefs,prefs.active);
  prefs.chips=seats*STARTING_STACK;
  prefs.recovery=false;
  return true;
}

export function refill(prefs){
  if(prefs.chips!==0||prefs.active)return false;
  cashOut(prefs,prefs.active);
  prefs.chips=STARTING_STACK;
  prefs.recovery=false;
  return true;
}

export function credit(prefs,table,hand,seat,awards){
  if(!awards.some(award=>award.seat===seat&&award.amount>0))return false;
  const key=table+'/'+hand;
  if(prefs.receipts.includes(key))return false;
  prefs.receipts=[...prefs.receipts.slice(-255),key];
  prefs.profile.wins=Math.min(10000000,prefs.profile.wins+1);
  return true;
}
export function purchase(prefs,category,id,price){
  const max=OWNED_LIMITS[category];
  if(pendingTable(prefs)||max===undefined||!range(id,0,max)||!amount(price)||!amount(prefs.chips)
    ||prefs.chips<price||!prefs.owned||!Array.isArray(prefs.owned[category]))return false;
  if(prefs.owned[category].includes(id))return false;
  // A saved offline table shares its unbet chips with the lobby.
  if(prefs.solo){
    if(prefs.chips<=price)return false;
    prefs.solo.state.players[0].stack-=price;
  }
  prefs.recovery=false;
  prefs.chips-=price;
  prefs.owned[category]=[...new Set([...prefs.owned[category],id])].sort((a,b)=>a-b);
  return true;
}
