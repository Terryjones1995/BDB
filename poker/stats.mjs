// Local, play-money progression. A receipt identifies the hand rather than
// the amount paid out, so reloading or winning several pots still counts once.
export const defaultProfile={name:'Player',avatar:0,color:0,skin:1,wins:0};
export const defaultStyle={felt:0,deck:0,four:false};
export const defaultGame={small:50,big:100,size:6,level:'normal'};
const range=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
export function loadPrefs(data){
  const p=data?.profile,style=data?.style,g=data?.game;
  const profile=p&&typeof p.name==='string'&&p.name.trim().length&&p.name.length<=16&&
    range(p.avatar,0,16)&&range(p.color,0,7)&&range(p.skin,0,3)&&range(p.wins,0,10000000)?
    {name:p.name,avatar:p.avatar,color:p.color,skin:p.skin,wins:p.wins}:{...defaultProfile};
  const validStyle=range(style?.felt,0,2)&&range(style.deck,0,2)&&typeof style.four==='boolean';
  const validGame=range(g?.small,1,9999)&&range(g.big,g.small+1,10000)&&range(g.size,2,6)&&['easy','normal','hard'].includes(g.level);
  const receipts=Array.isArray(data?.receipts)?data.receipts.filter(r=>typeof r==='string'&&r.length<65).slice(-256):[];
  return {profile,style:validStyle?{...style}:{...defaultStyle},game:validGame?{...g}:{...defaultGame},receipts};
}
export function credit(prefs,table,hand,seat,awards){
  if(!awards.some(award=>award.seat===seat&&award.amount>0))return false;
  const key=table+'/'+hand;
  if(prefs.receipts.includes(key))return false;
  prefs.receipts=[...prefs.receipts.slice(-255),key];
  prefs.profile.wins=Math.min(10000000,prefs.profile.wins+1);
  return true;
}
