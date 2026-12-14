import {COUNTRIES,REGIONS} from './atlas.mjs';
import coasts from './coasts.mjs';

const $=id=>document.getElementById(id);
const slots=COUNTRIES.length;

// Fit the largest landmass and nearby islands, excluding distant overseas
// territories that would otherwise reduce the country to a speck on the card.
function silhouette(country) {
  const {code,lon,lat}=country;
  const rings=coasts[code].filter(ring=>ring.some((x,i)=>i%2===0&&Math.abs(x/100-lon)<28&&Math.abs(ring[i+1]/100-lat)<20));
  const points=(rings.length?rings:coasts[code]).map(ring=>{
    const poly=[];
    for(let i=0;i<ring.length;i+=2)poly.push([ring[i]*Math.cos(lat*Math.PI/180),-ring[i+1]]);
    return poly;
  });
  const xs=points.flat().map(p=>p[0]),ys=points.flat().map(p=>p[1]);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path=document.createElementNS(svg.namespaceURI,'path');
  svg.setAttribute('viewBox',[Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)].join(' '));
  path.setAttribute('d',points.map(poly=>'M'+poly.join('L')+'Z').join(''));
  svg.append(path);
  return svg;
}

export function createDraft(pick) {
  const grid=$('deck');
  let columns=12;
  const buttons=Array.from({length:slots},(_,i)=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='country-card';
    const paper=document.createElement('span');
    paper.className='paper';
    const back=document.createElement('span'),face=document.createElement('span');
    back.className='card-back';face.className='card-face';
    back.textContent=String(i+1).padStart(2,'0');
    paper.append(back,face);button.append(paper);
    button.onclick=()=>pick(i);
    button.onkeydown=e=>{
      const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns}[e.key];
      if(delta){
        e.preventDefault();
        buttons[i+delta]?.focus({preventScroll:true});
      }
    };
    grid.append(button);
    return button;
  });
  function fit(){
    const {clientWidth:w,clientHeight:h}=$('card-space');
    if(!w||!h)return;
    const gap=Math.max(4,Math.min(17,Math.min(w,h)*.024));
    const options=[6,8,12,16].map(cols=>{
      const rows=slots/cols;
      const width=(w-gap*(cols-1))/cols;
      const height=(h-gap*(rows-1))/rows;
      const size=Math.min(width,height*.78);
      return {cols,rows,size,width:Math.min(width,size*1.1),height:Math.min(height,size*1.38)};
    });
    const best=options.sort((a,b)=>b.size-a.size)[0];
    columns=best.cols;
    grid.classList.toggle('compact',best.width<49);
    Object.assign(grid.style,{
      gridTemplateColumns:'repeat('+columns+','+best.width+'px)',
      gridTemplateRows:'repeat('+best.rows+','+best.height+'px)',
      gap:gap+'px'
    });
    grid.style.setProperty('--cw',best.width+'px');
  }
  new ResizeObserver(fit).observe($('card-space'));
  const outlines=new Map();
  function show(state,labels,enabled,lastSlot) {
    const left=state.draft.filter(c=>c===-1).length;
    $('remaining').textContent=left+' left';
    grid.classList.toggle('can-pick',enabled);
    buttons.forEach((button,slot)=>{
      const id=state.draft[slot];
      const drawn=id!==-1;
      const face=button.firstChild.lastChild;
      button.setAttribute('aria-disabled',!drawn&&!enabled);
      button.tabIndex=drawn?-1:0;
      if(!drawn){
        button.classList.remove('revealed','recent');
        button.setAttribute('aria-label','Draw card '+(slot+1));
        delete button.dataset.country;
        face.replaceChildren();
        return;
      }
      const owner=state.countries[id].owner;
      const c=COUNTRIES[id];
      button.setAttribute('aria-label',c.name+', '+REGIONS[c.region].name+', picked by '+labels[owner]);
      if(button.dataset.country!==c.code||button.dataset.seat!==String(owner)){
        button.dataset.country=c.code;
        button.dataset.seat=owner;
        if(!outlines.has(id))outlines.set(id,silhouette(c));
        const label=document.createElement('strong'),seat=document.createElement('small');
        label.textContent=c.name;label.dataset.code=c.code;seat.textContent=labels[owner];
        face.replaceChildren(seat,outlines.get(id).cloneNode(true),label);
      }
      button.classList.add('revealed');
      button.classList.toggle('recent',lastSlot===slot);
    });
    if(grid.contains(document.activeElement)&&document.activeElement.tabIndex===-1){
      const i=buttons.indexOf(document.activeElement);
      const next=buttons.slice(i+1).concat(buttons.slice(0,i)).find(b=>b.tabIndex===0);
      next?.focus({preventScroll:true});
    }
  }
  return {show,fit};
}
