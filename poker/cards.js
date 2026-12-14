import {CHIP_VALUES} from './wagers.mjs';
// One set of canvas faces for the Three.js meshes and the low-power renderer.
export const RANKS=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
export const SUITS=['♣','♦','♥','♠'];
export const cardName=id=>RANKS[id%13]+SUITS[Math.floor(id/13)];
export const describeCard=id=>(RANKS[id%13]+' of '+['clubs','diamonds','hearts','spades'][Math.floor(id/13)]);
export const decks=['Bordeaux','Sapphire','Onyx'];
export const felts=['Emerald','Sapphire','Merlot'];
export const money=n=>'$'+Number(n).toLocaleString('en-US');
const cache=new Map(),royals=new Image();
royals.src='art/royals.webp';
// naturalWidth may be set before the WebP can actually be drawn. A
// pre-decode cache entry must never hide the finished court illustration.
let courtLoaded=false;
export const courtReady=royals.decode().then(()=>{courtLoaded=true}).catch(()=>{});
export function surface(w,h){
  const cv=document.createElement('canvas');
  cv.width=w;cv.height=h;return cv.getContext('2d');
}
function centered(c,label,x,y,size,color,family='Georgia,serif'){
  c.textBaseline='middle';c.textAlign='center';c.fillStyle=color;
  c.font='bold '+size+'px '+family;c.fillText(label,x,y);
}
function outline(c,inset,r,fill,stroke,width=2){
  c.beginPath();c.roundRect(inset,inset,c.canvas.width-inset*2,c.canvas.height-inset*2,r);
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
}
function back(c,style){
  const [light,dark]=[['#ae2237','#4c0a20'],['#205cb5','#091f4d'],['#323342','#0c0d13']][style];
  const g=c.createRadialGradient(140,155,15,150,204,270);g.addColorStop(0,light);g.addColorStop(1,dark);
  outline(c,10,12,g,'#b28b50');
  c.save();c.clip();c.beginPath();
  for(let i=-420;i<780;i+=21){c.moveTo(i,0);c.lineTo(i+420,420);c.moveTo(i,0);c.lineTo(i-420,420)}
  c.lineWidth=2;c.strokeStyle='#ffdf8944';c.stroke();c.restore();
  outline(c,22,9,null,'#f8d37d',3);outline(c,28,7,null,'#b88a53',1.5);
  c.translate(150,210);
  c.fillStyle=dark;c.strokeStyle='#efc778';c.lineWidth=4;
  c.beginPath();c.moveTo(0,-142);c.lineTo(111,0);c.lineTo(0,142);c.lineTo(-111,0);c.closePath();c.fill();c.stroke();
  for(const r of [88,77]){c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke()}
  centered(c,'♠',0,-5,151,'#f6cd7e');
  centered(c,'V',0,2,46,dark);
  for(const x of [-88,88])for(const y of [-144,144])centered(c,'✦',x,y,42,'#f7d48a');
}

const positions=[
  [-1,-1],[1,-1],[-1,-.35],[1,-.35],[-1,.35],[1,.35],[-1,1],[1,1],
  [0,-.63],[0,.63],[0,0],[0,-1],[0,1],[-1,0],[1,0],[0,-.49],[0,.49]
];
const pips=[
  [11,12],[11,10,12],[0,1,6,7],[0,1,10,6,7],[0,1,13,14,6,7],
  [0,1,15,13,14,6,7],[0,1,15,13,14,16,6,7],[0,1,2,3,10,4,5,6,7],[0,1,8,2,3,4,5,9,6,7]
];
export function cardFace(id,style=0,four=false){
  const key=id<0?'back'+style:id+'-'+four+'-'+courtLoaded;
  if(cache.has(key))return cache.get(key);
  const c=surface(300,420);
  const ivory=c.createLinearGradient(0,0,300,420);
  ivory.addColorStop(0,'#fff');ivory.addColorStop(.57,'#fffdfa');ivory.addColorStop(1,'#eadfcf');
  outline(c,1,18,ivory,'#cdc7bb',2);
  if(id<0)back(c,style);
  else {
    const s=Math.floor(id/13),r=id%13;
    const suit=SUITS[s],color=(four?['#087354','#1164bb','#c22232','#101321']:['#101321','#cc1d34','#cc1d34','#101321'])[s];
    for(let i=0;i<2;i++){
      c.save();
      if(i){c.translate(300,420);c.rotate(Math.PI)}
      centered(c,RANKS[r],42,57,r===8?65:83,color,'Georgia,serif');
      centered(c,suit,42,125,65,color);c.restore();
    }
    if(r===12){
      centered(c,suit,150,217,186,color);
      if(s===3)centered(c,'V',150,221,49,'#f7d590');
    }else if(r>=9){
      c.strokeStyle=color;c.lineWidth=3;c.strokeRect(73,48,154,324);
      for(let k=0;k<2;k++){
        c.save();
        if(k){c.translate(300,420);c.rotate(Math.PI)}
        if(courtLoaded){
          const w=royals.naturalWidth/4,h=royals.naturalHeight/3;
          c.drawImage(royals,s*w+4,(r-9)*h+4,w-8,h-8,75,50,150,160);
        } else centered(c,suit,150,127,119,color);
        c.restore();
      }
    }else for(const index of pips[r]){
      const [dx,dy]=positions[index];
      c.save();c.translate(150+dx*49,210+dy*128);
      if(dy>0)c.rotate(Math.PI);
      centered(c,suit,0,1,61,color);c.restore();
    }
  }
  cache.set(key,c.canvas);
  return c.canvas;
}

const chips=['#e9dfce','#c62c3f','#187f65','#25263b','#75539d','#bb722c','#226fb0'];
export const denominations=CHIP_VALUES.slice(0,6);
export function chipArt(i,edge=false){
  const key='chip'+i+edge;
  if(cache.has(key))return cache.get(key);
  const c=surface(edge?512:256,edge?48:256),base=chips[i],rim=i===0?'#333e59':'#f7ead2';
  c.fillStyle=base;c.fillRect(0,0,c.canvas.width,c.canvas.height);
  if(edge){
    for(let j=0;j<8;j++){
      c.fillStyle=rim;c.fillRect(j*64,0,20,48);c.fillRect(j*64+24,0,4,48);
    }
    c.fillStyle='#0007';c.fillRect(0,0,512,6);c.fillStyle='#fff6';c.fillRect(0,7,512,4);
    c.fillStyle='#0003';c.fillRect(0,43,512,5);
  }else{
    c.translate(128,128);
    for(let j=0;j<8;j++){
      c.fillStyle=rim;c.fillRect(-16,-130,28,43);c.fillRect(16,-130,5,40);c.rotate(Math.PI/4);
    }
    for(const [r,c1,w] of [[122,'#ffffff65',3],[93,'#170f1870',4],[88,'#fff3cc',2],[78,'#fff3cc',3]]){
      c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.strokeStyle=c1;c.lineWidth=w;c.stroke();
    }
    c.beginPath();c.arc(0,0,69,0,Math.PI*2);c.fillStyle='#f6ecd7';c.fill();
    centered(c,i===5?'1K':CHIP_VALUES[i],0,4,62,'#1b202b');
  }
  cache.set(key,c.canvas);return c.canvas;
}

export function buttonArt(){
  const c=surface(256,256);
  c.fillStyle='#fff8e5';c.fillRect(0,0,256,256);
  c.strokeStyle='#282022';c.lineWidth=8;c.beginPath();c.arc(128,128,113,0,7);c.stroke();
  centered(c,'D',128,142,157,'#151621');return c.canvas;
}
