import {$,el,card} from './ui.js';
import {CARDS} from './cards.mjs';

// Only animate what this seat can see. Network clients use changes between
// redacted snapshots, so an enemy setting a card never reveals its face.
const layer=$('fx');
const center=node=>{
  const r=node?.getBoundingClientRect();
  return r&&r.width?{x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height}:null;
};
const shade=id=>({Fire:'#ff8d24',Water:'#4ac9fc',Earth:'#ffd666',Wind:'#4cf3b3',trap:'#ff7996',spell:'#75f5e0',fusion:'#efbdff'})[CARDS[id]?.element||CARDS[id]?.type]||'#ffdc78';
export function snapshot(){
  return Object.fromEntries([...$('arena').querySelectorAll('[id]')].map(node=>[node.id,center(node)]));
}
export function stopEffects(){layer.replaceChildren()}
function float(node,at,frames,ms,delay=0){
  Object.assign(node.style,{left:at.x+'px',top:at.y+'px'});
  layer.append(node);
  const anim=node.animate(frames,{duration:ms,delay,fill:'both',easing:'cubic-bezier(.18,.76,.3,1)'});
  anim.onfinish=anim.oncancel=()=>node.remove();
}
function burst(at,color,delay=0,scale=1){
  if(!at)return;
  const orb=el('div','flare');
  orb.style.setProperty('--glow',color);
  float(orb,at,[{opacity:0,transform:'translate(-50%,-50%) scale(.2)'},{opacity:.92,offset:.17},{opacity:0,transform:'translate(-50%,-50%) scale('+scale*2.1+')'}],510,delay);
  for(let i=0;i<14;i++){
    const s=el('i','spark'), base='rotate('+(i*360/14)+'deg) ';
    s.style.setProperty('--glow',color);
    float(s,at,[{opacity:1,transform:base+'translateY(-8px) scale(.8)'},{opacity:0,transform:base+'translateY(-'+(48+13*(i%4))*scale+'px) scale(.15)'}],520+i%3*60,delay+45);
  }
}
function fly(id,src,dest,delay=0,flip=false,ms=490){
  if(!src||!dest)return;
  const ghost=el('div','flight'), size=dest.w;
  ghost.style.width=size+'px';ghost.style.height=size*1.4+'px';
  ghost.append(card(id));
  if(flip){
    const back=card(-1);back.style.transform='rotateY(180deg)';ghost.append(back);
  }
  const dx=src.x-dest.x,dy=src.y-dest.y;
  float(ghost,dest,[
    {transform:'translate(-50%,-50%) translate('+dx+'px,'+dy+'px) rotate(-13deg) rotateY('+(flip?'180':'0')+'deg) scale(.62)'},
    {transform:'translate(-50%,-50%) translate('+dx*.32+'px,'+(dy*.38-34)+'px) rotate(6deg) rotateY('+(flip?'64':'0')+'deg) scale(1.17)',offset:.63},
    {transform:'translate(-50%,-50%)'}
  ],ms,delay);
}
function reveal(node,ms){
  node?.animate([{opacity:0},{opacity:0,offset:.92},{opacity:1}],{duration:ms});
}
function banner(text,at,delay=0){
  float(el('strong','call',text),at,[
    {opacity:0,transform:'translate(-50%,-40%) scale(.62) rotate(-6deg)'},
    {opacity:1,transform:'translate(-50%,-50%) scale(1.03) rotate(-3deg)',offset:.3},
    {opacity:1,offset:.73},{opacity:0,transform:'translate(-50%,-68%) scale(1.12) rotate(-3deg)'}
  ],810,delay);
}
function appear(id,at){
  if(!at)return;
  const node=el('div','flight');
  node.style.width=Math.min(140,innerWidth*.28)+'px';node.append(card(id));
  float(node,at,[{opacity:0,transform:'translate(-50%,-50%) rotateY(-110deg) scale(.3)'},{opacity:1,transform:'translate(-50%,-50%) rotate(-4deg)',offset:.3},{opacity:1,offset:.72},{opacity:0,transform:'translate(-50%,-60%) scale(.73)'}],820);
  burst(at,shade(id),180,1.45);
}
function combine(mid,at,materials,origins,id,node){
  const radius=Math.min(185,innerWidth*.29,innerHeight*.23);
  const glyph=el('div','fusion-circle');
  glyph.style.width=radius*2+'px';
  float(glyph,mid,[
    {opacity:0,transform:'translate(-50%,-50%) rotate(-80deg) scale(.15)'},
    {opacity:1,transform:'translate(-50%,-50%) rotate(20deg)',offset:.48},
    {opacity:0,transform:'translate(-50%,-50%) rotate(130deg) scale(1.5)'}
  ],1080);
  materials.forEach((value,i)=>{
    const c=el('div','flight'),s=i?1:-1;
    const start=origins[i]||mid;
    c.style.width=radius*.57+'px';
    c.append(card(value));
    float(c,mid,[
      {opacity:0,transform:'translate(-50%,-50%) translate('+(start.x-mid.x)+'px,'+(start.y-mid.y)+'px) scale(.5)'},
      {opacity:1,transform:'translate(-50%,-50%) translateX('+s*radius*.53+'px) rotate('+s*15+'deg)',offset:.5},
      {opacity:1,transform:'translate(-50%,-50%) translateX('+s*radius*.38+'px) rotate('+s*4+'deg)',offset:.81},
      {opacity:.1,transform:'translate(-50%,-50%) rotateY(85deg) scale(.4)'}
    ],505);
  });
  burst(mid,shade(id),455,2.9);
  const focus=el('div','flight');
  focus.style.width=radius*.89+'px';
  focus.append(card(id));
  float(focus,mid,[
    {opacity:0,transform:'translate(-50%,-50%) rotateY(-100deg) scale(.32)'},
    {opacity:1,transform:'translate(-50%,-50%) rotateY(0deg) scale(1.13)',offset:.27},
    {opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:.6},
    {opacity:1,transform:'translate(-50%,-50%) translate('+(at.x-mid.x)+'px,'+(at.y-mid.y)+'px) scale('+at.w/(radius*.89)+')'}
  ],730,450);
  banner('Fusion!',{x:mid.x,y:mid.y+radius*.54},480);
  reveal(node,1190);burst(at,shade(id),1100);
}

// Attack coordinates are public, including the opponent’s action online.
// The ordered snapshots also tell us about defeated or newly revealed units.
function attackFromChange(prev,next){
  if(prev.phase!=='battle'||next.number!==prev.number)return null;
  const side=prev.turn;
  const from=prev.players[side].field.findIndex((s,i)=>s&&!s.attacked&&
      (!next.players[side].field[i]||next.players[side].field[i].attacked));
  if(from<0)return null;
  const foes=prev.players[1-side].field;
  const to=foes.findIndex((s,i)=>s&&(!next.players[1-side].field[i]||
    (s.hidden&&!next.players[1-side].field[i].hidden)));
  if(to>=0||!foes.some(Boolean))return {from,to:to<0?null:to};
  return null;
}

export function animateDuel(old,prev,next,me,order,opening){
  const mid=center($('turn-bar'));
  if(!mid)return;
  if(opening){
    BDB.sfx.good();
    if(!BDB.reduced){
      const start=center($('deck-'+me));
      next.players[me].hand.forEach((id,i)=>{
        const node=$('hand-'+me+'-'+i);
        fly(id,start,center(node),65*i,true);reveal(node,470+i*65);
      });
      banner('Duel!',mid,145);
    }
    return;
  }
  if(!prev)return;
  if(BDB.reduced){BDB.sfx.tick();return}
  const actor=prev.actor;
  let accent=false;
  for(const side of [0,1]){
    const before=prev.players[side],after=next.players[side];
    const handOrigin=side===me?old['hand-'+side+'-'+order?.hand]||center($('hand')):old['draw-'+side];
    const dropped=before.field.map((slot,i)=>slot&&!after.field[i]?i:-1).filter(i=>i>=0);
    for(const zone of ['field','traps']){
      const prefix=zone==='field'?'field-':'trap-';
      after[zone].forEach((value,i)=>{
        const prior=before[zone][i];
        if(value===null&&prior===null)return;
        const src=prefix+side+'-'+i,node=$(src),at=center(node);
        const id=zone==='field'?value?.id:value,oldId=zone==='field'?prior?.id:prior;
        if(value===null){
          if(zone==='field'&&prior.hidden){
            const shown=after.grave.slice(before.grave.length).find(n=>CARDS[n]?.type==='creature');
            if(shown!==undefined)appear(shown,at);
          }
          if(old[src])burst(old[src],shade(oldId));
          return;
        }
        if(id!==oldId){
          if(CARDS[id]?.type==='fusion'&&prior?.hidden!==true){
            const origins=before.field.flatMap((s,j)=>s&&(j===i||dropped.includes(j))?[old['field-'+side+'-'+j]]:[]);
            origins.push(handOrigin);
            combine(mid,at,after.grave.slice(-2),origins,id,node);
            accent=true;
          }else{
            fly(id,prior!==null?old[src]:handOrigin,at,0,prior!==null||side!==me);
            reveal(node,480);burst(at,shade(id),365);
          }
        }else if(zone==='field'&&prior.stance!==value.stance){
          node.animate([{transform:'rotateY(90deg) scale(.7)'},{transform:'rotateY(0) scale(1)'}],420);
        }
      });
    }
    if(after.hand.length>before.hand.length&&side===me){
      for(let i=before.hand.length;i<after.hand.length;i++){
        const node=$('hand-'+me+'-'+i);
        fly(after.hand[i],old['deck-'+side],center(node),0,true);reveal(node,470);
      }
    }
    if(after.life!==before.life){
      const at=center($('life-'+side)),delta=after.life-before.life;
      const text=el('b','delta',(delta>0?'+':'')+delta);
      text.style.color=delta>0?'#78ffcd':'#ff8167';
      float(text,at,[{opacity:0,transform:'translate(-50%,-50%) scale(.2)'},{opacity:1,offset:.28},{opacity:1,offset:.74},{opacity:0,transform:'translate(-50%,'+(side===me?'-155%':'50%')+') scale(1.16)'}],770,100);
      $('life-'+side).animate([{scale:1},{scale:1.27},{scale:1}],360);
    }
    for(const id of after.grave.slice(before.grave.length)){
      if(['spell','trap'].includes(CARDS[id]?.type))appear(id,mid);
    }
  }
  const attack=next.pending||prev.pending||(order?.type==='attack'?order:attackFromChange(prev,next));
  if(attack&&prev.phase!=='response'){
    const idx=attack.from;
    const id=prev.players[actor].field[idx]?.id;
    const src=old['field-'+actor+'-'+idx];
    const dest=attack.to===null?old['life-'+(1-actor)]:old['field-'+(1-actor)+'-'+attack.to];
    if(src&&dest&&id!=null){
      fly(id,src,{...dest,w:src.w},0,false,335);
      burst(dest,shade(id),270,1.5);
    }
  }
  if(accent)BDB.sfx.big();
  else if(next.number!==prev.number){
    if(next.turn===me){BDB.sfx.good();banner('Your turn',mid)}
    else BDB.sfx.tick();
  }else BDB.sfx.pop();
}
