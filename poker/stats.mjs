// Local, play-money progression. A receipt identifies the hand rather than
// the amount paid out, so reloading or winning several pots still counts once.
export const defaultProfile={name:'Player',avatar:0,color:0,skin:1,wins:0,outfit:0};
export const defaultStyle={felt:0,deck:0,four:false};
export const defaultGame={small:50,big:100,size:6,level:'normal'};
export const STARTING_WALLET=500;
export const WIN_CREDIT=250;
const MAX_WALLET=100000;
const OWNED_LIMITS={jackets:7,hats:3,eyewear:3};
const range=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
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
export function loadPrefs(data){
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
  const savedWallet=data&&Object.hasOwn(data,'wallet')?data.wallet:undefined;
  const seededWallet=STARTING_WALLET+profile.wins*WIN_CREDIT;
  const wallet=Number.isInteger(savedWallet)?clamp(savedWallet,0,MAX_WALLET):clamp(seededWallet,0,MAX_WALLET);
  profile.outfit=sanitizeOutfit(profile.outfit,owned);
  return {profile,style:validStyle?{...style}:{...defaultStyle},game:validGame?{...g}:{...defaultGame},receipts,wallet,owned};
}
export function credit(prefs,table,hand,seat,awards){
  if(!awards.some(award=>award.seat===seat&&award.amount>0))return false;
  const key=table+'/'+hand;
  if(prefs.receipts.includes(key))return false;
  prefs.receipts=[...prefs.receipts.slice(-255),key];
  prefs.profile.wins=Math.min(10000000,prefs.profile.wins+1);
  prefs.wallet=clamp((Number.isInteger(prefs.wallet)?prefs.wallet:STARTING_WALLET)+WIN_CREDIT,0,MAX_WALLET);
  return true;
}
export function purchase(prefs,category,id,price){
  const max=OWNED_LIMITS[category];
  if(max===undefined||!range(id,0,max)||!range(price,0,MAX_WALLET)||!Number.isInteger(prefs.wallet)
    ||prefs.wallet<price||!prefs.owned||!Array.isArray(prefs.owned[category]))return false;
  if(prefs.owned[category].includes(id))return false;
  prefs.wallet-=price;
  prefs.owned[category]=[...new Set([...prefs.owned[category],id])].sort((a,b)=>a-b);
  return true;
}
