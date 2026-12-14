import {$,el,icon} from './ui.js';
import {money} from './cards.js';
import {resultText} from './hud.js';
import * as sound from './sounds.js';

let timer;
export function turnClock(deadline,expire){
  clearTimeout(timer);
  const clock=$('clock'),dialog=$('dialog-clock');
  clock.hidden=dialog.hidden=!deadline;
  if(!deadline)return;
  let last=31;
  function count(){
    const left=Math.max(0,deadline-Date.now());
    const seconds=Math.min(30,Math.ceil(left/1000));
    if(last!==seconds){
      clock.textContent=dialog.textContent=seconds+'s';
      clock.classList.toggle('urgent',seconds<=5);
      if(seconds>0&&seconds<=5&&expire)sound.tick();
      last=seconds;
    }
    clock.style.setProperty('--time',Math.min(100,left/300)+'%');
    if(left>0)timer=setTimeout(count,Math.min(120,left));
    else expire?.();
  }
  count();
}

export function payout(v,me,promotion,animate){
  const message=$('announcement'),mine=v.result.awards.some(a=>a.seat===me);
  const label=v.result.uncontested?'Everyone else folded':v.result.awards[0].rank;
  message.className=mine?'win':'';
  const winner=el('strong','',resultText(v,me));
  winner.prepend(icon('cup'));
  message.replaceChildren(winner,el('span','',label+promotion));
  message.hidden=false;
  if(!animate)return;
  if(mine)sound.win();
  sound.chips();
  message.animate([{opacity:0,scale:.58},{opacity:1,scale:1.12,offset:.52},{scale:1}],{duration:530});
  for(const node of document.querySelectorAll('#hud .won')){
    node.animate([{scale:1},{scale:1.12},{scale:1}],{duration:560,iterations:2});
    for(let i=0;i<16;i++){
      const fleck=el('i','spark');
      node.append(fleck);
      const a=2*Math.PI*i/16,r=(i%2?1.6:1.06)*node.offsetHeight;
      const path=fleck.animate([
        {transform:'scale(.3)',opacity:0},
        {opacity:1,offset:.22},
        {transform:'translate('+r*Math.cos(a)+'px,'+r*Math.sin(a)+'px) rotate(210deg)',opacity:0}
      ],{duration:840,delay:165+i%3*100,fill:'both'});
      path.onfinish=()=>fleck.remove();
    }
  }
}

export function departure(p,hosting,solo){
  const bet=p.total?money(p.total)+' already in the pot stays there. ':'';
  const stack=p.stack?'You keep '+money(p.stack)+' in your chip balance. ':'';
  const end=hosting?'As host, you’ll end the table for everyone.':solo?'This clears your offline save.':'You can’t rejoin this table.';
  return bet+stack+end;
}
