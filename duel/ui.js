import {CARDS} from './cards.mjs';

export const $=id=>document.getElementById(id);
export function el(tag,cls,text){
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(text!=null)e.textContent=text;
  return e;
}
export function btn(text,action,cls=''){
  const b=el('button',cls,text);
  b.type='button';b.onclick=action;
  return b;
}
export function icon(id){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const use=document.createElementNS(svg.namespaceURI,'use');
  use.setAttribute('href','#'+id);
  svg.append(use);
  return svg;
}
export function painting(id){
  const frame=el('span','painting');
  const tile=id%12;
  frame.dataset.sheet=Math.floor(id/12);
  frame.style.backgroundPosition=(tile%4)*100/3+'% '+Math.floor(tile/4)*50+'%';
  return frame;
}
export const typeLine=c=>c.recipe?c.recipe.join(' + '):c.element?c.element+' creature':c.type;
export const describe=c=>c.name+', '+typeLine(c)+(c.atk?', '+c.atk+' attack, '+c.def+' defense':'')+'. '+c.text;
export function card(id,slot){
  const face=el('span','card');
  if(id<0){
    face.classList.add('back');
    face.setAttribute('aria-label','Face down');
    return face;
  }
  const c=CARDS[id];
  face.dataset.tint=c.element||c.type;
  face.dataset.kind=c.type;
  const top=el('span','card-name',c.name);
  if(c.name.length>12)top.classList.add('long');
  const art=painting(id);
  const band=el('span','kind',typeLine(c));
  const text=el('span','ability',c.text);
  const stats=el('span','stats');
  if(c.atk){
    const atk=slot?.atk??c.atk,def=slot?.def??c.def;
    stats.append(el('b',atk>c.atk?'boost':'','ATK '+atk),el('b',def>c.def?'boost':'','DEF '+def));
  }else stats.append(el('b','',c.type==='spell'?'Cast':'Reaction'));
  face.append(top,art,band,text,stats);
  face.setAttribute('aria-label',describe(c));
  return face;
}

let dismiss=null;
export function modal(title,...nodes){
  const d=$('modal');
  dismiss=null;
  $('heading').textContent=title;
  $('contents').replaceChildren(...nodes);
  if(!d.open)d.showModal();
  d.scrollTop=0;
}
export function onDismiss(fn){dismiss=fn}
export function close(){
  const fn=dismiss;dismiss=null;
  $('modal').close();
  fn?.();
}
$('close').onclick=close;
$('modal').oncancel=e=>{e.preventDefault();close()};
$('modal').onclick=e=>{if(e.target===$('modal'))close()};
let toastTimer;
export function toast(text){
  clearTimeout(toastTimer);
  $('toast').textContent=text;
  $('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,2400);
}
export function inspect(id,actions=[],slot){
  const c=CARDS[id];
  const wrap=el('div','card-detail');
  wrap.append(card(id,slot));
  const line=el('p','caption',typeLine(c)+(c.type==='fusion'?' · Fusion':''));
  modal(c.name,wrap,line,el('p','description',c.text),...actions);
}
export function confirmChoice(title,description,label,action,cancel=()=>{}){
  modal(title,el('p','',description),btn(label,()=>{dismiss=null;close();action()},'primary'),btn('Cancel',close));
  onDismiss(cancel);
}
export const other=seat=>seat===0?1:0;
