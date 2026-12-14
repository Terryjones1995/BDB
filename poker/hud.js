import {money,cardName,describeCard} from './cards.js';
import {evaluate,equity} from './evaluate.mjs';
import {$,el,btn,avatar,rank,modal,close,text,entry,cardRow,options} from './ui.js';

const locate=(node,[u,v])=>{node.style.left=u*100+'%';node.style.top=v*100+'%'};
const fullName=(p,i,me)=>i===me?'You':p.name;
const posTitle=(v,i)=>[v.button===i?'D':'',v.sb===i?'SB':'',v.bb===i?'BB':''].filter(Boolean).join(' · ');
const shown=p=>p.hole.length===2&&p.hole.every(n=>n>=0);
export function seatBadge(p){
  const info=el('div','label');
  info.append(el('strong','name',p.name),el('span','stack',money(p.stack)),el('small','rank',rank(p.wins)));
  return info;
}
let previousOdds='',odds=0,work,scoreKey='',hand;
function calculate(p,board,opponents){
  const key=p.hole.join()+':'+board.join()+'|'+opponents;
  if(key===previousOdds)return;
  previousOdds=key;
  clearTimeout(work);odds=0;
  if(!opponents)return;
  let done=0;
  // Spread the simulation over frames so betting never blocks for a full run.
  function batch(){
    if(key!==previousOdds)return;
    odds+=equity(p.hole,board,opponents,50);
    done++;
    if(done<12){work=setTimeout(batch,13);return}
    const meter=$('strength').querySelector('.meter');
    if(!meter)return;
    const pct=Math.round(100*odds/done);
    meter.style.setProperty('--equity',pct+'%');meter.firstChild.textContent=pct+'%';
    meter.title='Estimated showdown share';
    $('strength').dataset.ratio=key;$('strength').dataset.percent=pct+'%';
  }
  work=setTimeout(batch,50);
}
function strength(v,me){
  const node=$('strength'),p=v.players[me];
  node.replaceChildren();node.hidden=!shown(p)||p.folded;$('peek').hidden=node.hidden;
  if(node.hidden){previousOdds='';return}
  const key=p.hole.join()+':'+v.board.join();
  if(scoreKey!==key){hand=evaluate([...p.hole,...v.board]);scoreKey=key}
  const info=el('div');
  info.append(el('small','','Your hand'),el('b','',hand.name),el('em','',hand.detail));
  node.append(info);
  const rivals=v.result?0:v.players.filter((q,i)=>i!==me&&!q.folded).length;
  $('peek').setAttribute('aria-label',p.hole.map(describeCard).join(' and ')+'. '+hand.name+'. View hand.');
  if(rivals){
    const meter=el('div','meter');meter.style.setProperty('--equity','0%');
    meter.append(el('span','','…'));
    const old=node.dataset.ratio;
    if(old===key+'|'+rivals&&node.dataset.percent){
      meter.firstChild.textContent=node.dataset.percent;meter.style.setProperty('--equity',node.dataset.percent);
    }
    const group=el('div','equity');group.append(meter,el('small','','Equity'));node.append(group);
  }
  calculate(p,v.board,rivals);
}
export function showHand(v,me,four){
  const p=v.players[me];
  if(!shown(p))return;
  const score=evaluate(p.hole.concat(v.board));
  const cards=cardRow([...p.hole,...v.board],score.best,four);
  const title=score.name+(score.detail?' · '+score.detail:'');
  const nodes=[cards,text('Your private cards come first. Gold marks the strongest combination available.','hint')];
  if(!v.result)nodes.push(text('The percentage is your estimated pot share against random unseen cards if everyone stays to showdown. Splits count proportionally. It uses 600 simulated deals.','info'));
  nodes.push(btn('Back to table',close,'primary'));
  modal('hand',title,...nodes);
}
export function seats(v,me,L,connections,localWins){
  const group=$('seats');group.replaceChildren();
  const winners=new Set(v.result?.awards.map(a=>a.seat));
  for(const [i,p] of v.players.entries()){
    const hero=i===me;
    const pos=L.seats[i];
    const b=hero?$('hero'):el('div','seat');
    b.dataset.seat=String(i);
    if(!hero){
      b.toggleAttribute('data-center',pos.pos[0]===.5);
      b.setAttribute('role','button');b.tabIndex=0;
      b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();b.click()}}
    }
    b.replaceChildren(avatar(p),seatBadge(hero?{...p,wins:localWins}:p));
    b.classList.toggle('active',v.actor===i);
    b.classList.toggle('folded',p.folded);
    b.classList.toggle('won',winners.has(i));
    const title=posTitle(v,i);
    if(title)b.append(el('span','flag',title));
    if(!hero){
      const last=p.last==='Left'?'Left':connections&&!connections[i]?'Away':winners.has(i)?'Winner':p.folded&&p.stack===0?'Out':
        p.folded?'Folded':v.actor===i?'To act':p.stack===0?'All in':p.last.replace(/(\d+)$/,n=>money(Number(n)));
      if(last)b.append(el('span','move',last));
      locate(b,pos.pos);group.append(b);
    }
    if(p.bet){
      const marker=el('span','wager',money(p.bet));
      const [x,y]=pos.bet;
      const direction=x<.5?1:-1;
      if(L.portrait&&Math.abs(y-.343)<.01)locate(marker,[x+direction*.037,y-.018]);
      else if(L.portrait&&Math.abs(y-.32)<.01)locate(marker,[x+.02,y-.023]);
      else locate(marker,[x+direction*(L.portrait ? .065 : .032),y+.005]);
      group.append(marker);
    }
  }
  $('board-names').textContent='Community cards: '+(v.board.map(describeCard).join(', ')||'none');
  const pot=$('pot');
  locate(pot,L.pot);
  pot.replaceChildren(el('small','','Pot'),el('strong','',money(v.result?.pot??v.pot)));
  strength(v,me);
}
export function participants(v,me,four){
  const nodes=[];
  if(v.result)for(const award of v.result.awards){
    const p=v.players[award.seat];
    nodes.push(entry(fullName(p,award.seat,me)+' · '+award.rank,'+'+money(award.amount)));
  }
  for(const [i,p] of v.players.entries()){
    const line=entry(fullName(p,i,me),p.folded?'Folded':!shown(p)?'Private':p.hole.map(cardName).join('  '));
    line.prepend(avatar(p));nodes.push(line);
    if(shown(p)&&!p.folded&&v.result&&v.board.length===5){
      const score=evaluate([...p.hole,...v.board]);
      nodes.push(cardRow([...p.hole,...v.board],score.best,four));
    }
  }
  return nodes;
}
export function history(v,me,four){
  const history=el('ol','list');
  for(const message of v.log)history.append(el('li','',message));
  modal('history','Hand '+v.hand,...participants(v,me,four),text('Action · Newest first','caps'),history,btn('Done',close,'primary'));
}
export function raisePanel(v,me,submit){
  const {min,max,call}=v.legal;
  const verb=v.currentBet?'Raise to':'Bet';
  const field=el('input');field.type='number';field.inputMode='numeric';field.id='amount';
  const range=el('input');range.type='range';range.id='slider';
  for(const control of [field,range]){
    control.setAttribute('aria-label',verb+' in dollars');control.min=min;control.max=max;control.step=1;control.value=min;
  }
  const limits=el('div','limits');
  limits.append(el('span','','Min '+money(min)),el('span','','Max '+money(max)));
  const note=text('','hint');
  const confirm=btn('',()=>{
    const to=field.valueAsNumber;
    if(!Number.isInteger(to)||to<min||to>max)return;
    close();submit({type:'raise',to});
  },'primary','confirm-raise');
  function sync(n,keep=false){
    const ok=Number.isInteger(n)&&n>=min&&n<=max;
    if(!keep)field.value=n;
    if(ok)range.value=n;
    confirm.disabled=!ok;
    confirm.textContent=!ok?'Select an amount':(n===max?'Go all in · ':verb+' ')+money(n);
    note.textContent=ok?'Adds '+money(n-v.players[me].bet)+' to the pot. '+money(max-n)+' left in your stack.':'Enter a whole dollar amount within the limits.';
  }
  field.oninput=()=>sync(field.valueAsNumber,true);
  range.oninput=()=>sync(range.valueAsNumber);
  const values=[min,Math.round(v.currentBet+(v.pot+call)/2),v.currentBet+v.pot+call,max];
  const quick=options(['Min','½ pot','Pot','All in'],0,i=>sync(Math.min(max,Math.max(min,values[i]))));
  const unmark=()=>[...quick.children].forEach(b=>b.setAttribute('aria-pressed','false'));
  field.addEventListener('input',unmark);range.addEventListener('input',unmark);
  sync(min);
  modal('raise',verb,field,range,limits,quick,note,confirm);
}
export const streetName=s=>({preflop:'Pre-flop',flop:'Flop',turn:'Turn',river:'River',result:'Hand complete'})[s];
export function resultText(v,me){
  return v.result.awards.map(a=>fullName(v.players[a.seat],a.seat,me)+' +'+money(a.amount)).join(' · ');
}
