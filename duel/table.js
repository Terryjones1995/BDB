import {CARDS} from './cards.mjs';
import {$,el,btn,card,icon,painting,describe,inspect,modal,close,toast,typeLine,other} from './ui.js';

const label=['Sun','Moon'];
const position=(zone,index,side)=>({zone,index,side});
const slotId=(s,z,i)=>z+'-'+s+'-'+i;
function materialName(player,code){
  const i=Number(code.slice(1));
  const id=code[0]==='h'?player.hand[i]:player.field[i].id;
  return CARDS[id].name+' ('+(code[0]==='h'?'hand ':'field ')+(i+1)+')';
}
export function createTable(onOrder,onFinish){
  let v,seat,player,rival,focus,targets=[],targetSeat,canAct,network;
  const actionable=()=>canAct&&v.actor===seat&&v.phase!=='over';
  const actions=type=>actionable()?v.actions.filter(a=>a.type===type):[];
  const actorName=side=>side===seat?'You':network?'Rival':'BDB';
  function choose(next){
    if(targets.length){
      const chosen=targets.find(a=>next.zone==='field'&&next.side===targetSeat&&next.index===(a.to??a.target));
      if(chosen){onOrder(chosen);return}
      if(next.zone==='field'&&next.side===targetSeat){toast('Choose a highlighted target.');return}
    }
    targets=[];
    focus=next;
    BDB.sfx.tick();
    controls();
  }
  function fusionMenu(){
    const combos=actions('fuse');
    const nodes=player.extra.map(id=>{
      const c=CARDS[id], options=combos.filter(a=>a.id===id);
      const row=el('div','recipe'),desc=el('div');
      const art=btn('',()=>inspect(id,[btn('Back to recipes',fusionMenu)]),'bare');
      art.setAttribute('aria-label','Inspect '+c.name);art.append(painting(id));
      const canSupply=new Set();
      const supply=player.field.filter(s=>s&&!s.hidden&&CARDS[s.id].type==='creature').map(s=>s.id).concat(player.hand);
      const recipe=c.recipe.map(element=>{
        const i=supply.findIndex((id,k)=>!canSupply.has(k)&&CARDS[id]?.element===element);
        if(i!==-1)canSupply.add(i);
        return (i!==-1?'✓ ':'')+element;
      }).join(' + ');
      desc.append(el('strong','',c.name),el('span','meta',recipe),el('span','meta','ATK '+c.atk+' · DEF '+c.def));
      const action=btn(options.length?'Fuse':'View',()=>options.length?materials(c,options):inspect(id,[btn('Back to recipes',fusionMenu)]),options.length?'primary':'');
      row.append(art,desc,action);
      return row;
    });
    const info=player.fused&&v.turn===seat?'You’ve used this turn’s Fusion.':!player.extra.length?'All four Fusions have left your Fusion deck.':'Combine two creatures during Main. Use at least one face-up creature on your field. The other can come from your hand. Both go to the grave.';
    modal('Fusion recipes',el('p','',info),...nodes);
  }
  function materials(c,options){
    const distinct=options.filter((a,i)=>options.findIndex(b=>b.materials.join()===a.materials.join())===i);
    const rows=distinct.map(a=>{
      const button=btn('',()=>{close();onOrder(a)},'material');
      button.append(el('span','',a.materials.map(k=>materialName(player,k)).join(' + ')),el('small','','Send both to the grave and summon'));
      return button;
    });
    modal('Fuse '+c.name,el('p','',c.text),...rows,btn('Back to recipes',fusionMenu));
  }
  function grave(side){
    const list=v.players[side].grave;
    const pile=el('div','stack-list');
    for(const id of list.slice().reverse()){
      const b=btn('',()=>inspect(id,[btn('Back to grave',()=>grave(side))]),'bare');
      b.append(card(id));pile.append(b);
    }
    modal(label[side]+' grave',list.length?pile:el('p','','No cards in the grave yet.'));
  }
  function seatBar(side){
    const own=side===seat,p=v.players[side],host=own?$('my-seat'):$('rival');
    const identity=el('span','identity');
    const emblem=el('span','emblem '+(own?'ally':network?'foe':'bdb'));
    if(own||network)emblem.append(icon('star'));
    identity.append(emblem,el('b','',actorName(side)),el('small','',label[side]));
    const life=el('span','life');life.id='life-'+side;
    life.append(icon('heart'),el('strong','',p.life));
    const gauge=el('span','gauge'),fill=el('i');
    fill.style.width=Math.min(100,p.life/24*100)+'%';
    gauge.append(fill);life.append(gauge);
    const hand=el('span','hand-count');hand.id='draw-'+side;
    if(!own){
      const fan=el('span','backs');
      for(let i=0;i<Math.min(p.hand.length,7);i++)fan.append(el('i'));
      hand.append(fan,el('span','',p.hand.length+' in hand'));
    }
    const piles=el('div','piles');
    const deck=el('span','draw-pile','Deck '+p.deck.length);
    deck.id='deck-'+side;
    const discard=btn('Grave '+p.grave.length,()=>grave(side));
    discard.id='grave-'+side;
    piles.append(deck,discard);
    host.replaceChildren(identity,life,hand,piles);
    host.classList.toggle('turn',v.turn===side);
  }
  function zone(side){
    const own=side===seat;
    const p=v.players[side],host=own?$('my-zone'):$('rival-zone');
    const nodes=['trap','field','field','field','trap'].map((z,k)=>{
      const index=k===0?0:k===4?1:k-1;
      const slot=z==='field'?p.field[index]:null;
      const id=z==='field'?(slot?.id??null):p.traps[index];
      const button=btn('',()=>choose(position(z,index,side)),'bare cell '+z);
      button.id=slotId(side,z,index);
      if(id===null){
        button.append(el('span','empty-zone',z==='field'?'Creature':'Trap'));
        button.disabled=true;
        return button;
      }
      const concealed=slot?.hidden||z==='trap';
      const face=card(id,slot);
      button.append(face);
      button.setAttribute('aria-label',label[side]+' '+(id<0?'Hidden '+z:describe(CARDS[id]))+(slot?' · '+slot.stance:''));
      if(concealed&&own)button.classList.add('concealed');
      const tag=z==='trap'?'Set':slot.hidden?'Set DEF':slot.stance==='attack'?'ATK '+slot.atk:'DEF '+slot.def;
      button.append(el('span','mode',tag));
      if(slot?.attacked&&v.turn===side)button.classList.add('spent');
      if(slot?.stance==='defense')button.classList.add('guard');
      return button;
    });
    host.replaceChildren(...nodes);
  }
  function hand(){
    const cards=player.hand.map((id,i)=>{
      const b=btn('',()=>choose(position('hand',i,seat)),'bare held');
      b.id=slotId(seat,'hand',i);
      b.setAttribute('aria-label',describe(CARDS[id]));
      b.append(card(id));
      return b;
    });
    if(!cards.length)cards.push(el('span','empty','Hand empty'));
    $('hand').replaceChildren(...cards);
    $('hand').style.setProperty('--count',Math.max(cards.length,1));
  }
  function requestTarget(list,side){
    targets=list;targetSeat=side;
    controls();
    if(document.activeElement?.matches('button'))$('arena').querySelector('.target')?.focus({preventScroll:true});
  }
  function controls(){
    for(const b of $('arena').querySelectorAll('.selected,.target,.ready,.threat'))b.classList.remove('selected','target','ready','threat');
    const ready=(z,i)=>$(slotId(seat,z,i))?.classList.add('ready');
    if(actionable())for(const a of v.actions){
      if(a.hand!==undefined)ready('hand',a.hand);
      if(a.type==='attack')ready('field',a.from);
      if(a.type==='react')ready('trap',a.slot);
    }
    if(v.pending){
      $(slotId(v.turn,'field',v.pending.from))?.classList.add('threat');
      if(v.pending.to!==null)$(slotId(other(v.turn),'field',v.pending.to))?.classList.add('threat');
    }
    const inspector=$('inspector'),commands=$('commands'),flow=$('flow');
    commands.replaceChildren();flow.replaceChildren();inspector.replaceChildren();
    const msg=t=>$('prompt').textContent=t;
    if(focus){
      const {side,zone:z,index}=focus;
      const p=v.players[side];
      const slot=z==='field'?p.field[index]:null;
      const id=z==='field'?slot?.id:z==='hand'?p.hand[index]:p.traps[index];
      $(slotId(side,z,index))?.classList.add('selected');
      if(id>=0&&id!=null){
        const c=CARDS[id];
        const expand=btn('',()=>inspect(id,[],slot),'bare preview');
        expand.setAttribute('aria-label','Enlarge '+c.name);expand.append(card(id,slot));
        const info=el('div','info');
        info.append(el('strong','',c.name),el('span','',(c.atk?'ATK '+(slot?.atk??c.atk)+' · DEF '+(slot?.def??c.def)+' · ':'')+typeLine(c)),el('p','',c.text));
        inspector.append(expand,info);
      }else inspector.append(el('strong','','Face-down '+(z==='field'?'creature':'trap')));
    }else{
      const hint=el('div','hint');
      hint.append(el('img'),el('strong','',v.phase==='response'?'Attack declared':(v.turn===seat?'Your turn':actorName(v.turn)+'’s turn')));
      hint.firstChild.src='sigil.svg';hint.firstChild.alt='';
      inspector.append(hint);
    }
    if(!canAct){msg('Waiting for the room to reconnect.');return}
    if(v.phase==='over'){msg('Duel complete.');flow.append(btn('Results',onFinish,'primary'));return}
    if(v.actor!==seat){
      msg(v.phase==='response'?'Waiting for a response…':v.log[0]||'Your opponent is playing.');
      flow.append(btn('Fusion deck',fusionMenu));
      return;
    }
    const command=(name,a,cls='primary')=>{
      if(a)commands.append(btn(name,()=>onOrder(a),cls));
    };
    if(v.phase==='response'){
      const attacker=CARDS[rival.field[v.pending.from].id];
      msg(attacker.name+' is attacking. Activate a trap or pass.');
      for(const a of actions('react'))command('Use '+CARDS[player.traps[a.slot]].name,a);
      flow.append(btn('Pass',()=>onOrder(actions('pass')[0])));
      return;
    }
    if(targets.length){
      for(const a of targets)$(slotId(targetSeat,'field',a.to??a.target))?.classList.add('target');
      msg('Select a highlighted target on the field.');
      commands.append(btn('Cancel',()=>{targets=[];controls()}));
      return;
    }
    if(v.phase==='main'){
      const fusions=actions('fuse');
      const fusion=btn(fusions.length?'Fusion ready':'Fusion deck',fusionMenu,fusions.length?'cyan':'');
      fusion.id='fusion';
      const battle=actions('battle')[0];
      const next=battle?btn('Battle ›',()=>onOrder(battle),'primary'):btn('End turn',()=>onOrder(actions('end')[0]));
      next.id='next';flow.append(fusion,next);
      msg(v.number===1?'Choose a card. The first turn skips battle.':'Select a card or start battle.');
      if(focus?.side===seat){
        const {index,zone:z}=focus;
        if(z==='hand'){
          const c=CARDS[player.hand[index]];
          const available=v.actions.filter(a=>a.hand===index);
          if(c.type==='creature'){
            command('Summon',available.find(a=>a.stance==='attack'));
            command('Set defense',available.find(a=>a.stance==='defense'),'');
            msg(!available.length?(player.summoned?'Summon used this turn.':'All creature slots are full.'):'Summon face up or set in hidden defense.');
          }else if(c.type==='trap'){
            command('Set trap',available[0]);
            msg(available.length?'Keep this hidden until an opponent attacks.':'Both trap slots are full.');
          }else{
            if(available.length){
              if(available[0].target===null)command('Cast spell',available[0]);
              else commands.append(btn('Choose target',()=>requestTarget(available,['gust','eclipse'].includes(c.effect)?other(seat):seat),'primary'));
            }
            msg(available.length?'One spell per turn.':player.cast?'Spell used this turn.':'No valid target for this spell.');
          }
        }else if(z==='field'){
          const slot=player.field[index];
          const stance=actions('stance').find(a=>a.slot===index);
          command(slot.hidden?'Flip to attack':slot.stance==='attack'?'Switch to defense':'Switch to attack',stance);
          msg(stance?'You can change this stance once this turn.':'This creature cannot switch stance yet.');
        }else msg('Set traps can respond to incoming attacks.');
      }
    }else{
      const attacks=actions('attack');
      const next=btn('End turn',()=>onOrder(actions('end')[0]),'primary');
      next.id='next';flow.append(next);
      msg(attacks.length?'Select a ready attacker.':'No attacks left. End your turn.');
      if(focus?.zone==='field'&&focus.side===seat){
        const list=attacks.filter(a=>a.from===focus.index);
        if(list[0]?.to===null)command('Direct attack',list[0]);
        else if(list.length)commands.append(btn('Attack',()=>requestTarget(list,other(seat)),'primary'));
        else if(attacks.length)msg('Choose an unspent attacker in attack stance.');
      }
    }
  }
  function render(next,me,isOnline,connected){
    v=next;seat=me;network=isOnline;canAct=connected;
    player=v.players[seat];rival=v.players[other(seat)];
    targets=[];focus=null;
    if(v.actor===seat&&v.phase==='response'){
      focus=position('trap',player.traps.findIndex(id=>id!==null),seat);
    }else if(v.actor===seat&&v.phase==='battle'){
      const first=actions('attack')[0];
      if(first)focus=position('field',first.from,seat);
    }
    seatBar(other(seat));seatBar(seat);zone(other(seat));zone(seat);hand();
    $('turn-summary').textContent='Turn '+v.number+' · '+(v.turn===seat?'Your turn':actorName(v.turn));
    $('phase').textContent=v.phase==='response'?'Respond':v.phase;
    $('arena').classList.toggle('responding',v.phase==='response');
    controls();
  }
  return {render,cancel(){if(targets.length||focus){targets=[];focus=null;controls()}}};
}
