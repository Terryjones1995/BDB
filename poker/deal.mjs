import {wagerPlan} from './wagers.mjs';
// Milliseconds from the start of a single table update. Both renderers use
// the same clock, including when images load or the table changes size.
export const FLIGHT=410, TURN=340, PICKUP=610, PAYOUT=1160;
const clamp=t=>Math.max(0,Math.min(1,t));
export const progress=(ms,start,duration)=>start==null?1:clamp((ms-start)/duration);
export const ease=t=>1-(1-t)**3;

export function dealPlan(old,v,me){
  const fresh=!old||v.hand!==old.hand;
  const holes=v.players.map(()=>[{},{}]),board=[],sounds=[];
  let end=0,prize=null;
  if(fresh){
    const order=v.players.map((_,i)=>(i+v.button+1)%v.players.length).filter(i=>!v.players[i].folded);
    let release=60;
    for(let pass=0;pass<2;pass++){
      for(const seat of order){
        holes[seat][pass].pitch=release;
        sounds.push(release);end=release+FLIGHT;
        release+=150;
      }
      release+=90;
    }
    if(order.includes(me)){
      holes[me].forEach((card,i)=>card.turn=end+45+i*70);
      end+=115+PICKUP;
    }
  }
  const discards=fresh?[]:v.players.flatMap((p,i)=>p.folded&&!old.players[i].folded?[i]:[]);
  if(discards.length)end=455;
  const wagers=wagerPlan(old,v);
  const first=fresh?0:old.board.length;
  // Let a closing call reach the center before turning the next street.
  // The first two blinds can travel at the same time as the deal.
  if(!fresh&&wagers.end)end=Math.max(end,wagers.end);
  for(let i=first;i<v.board.length;i++){
    // Leave a beat between streets even when an all-in runs out the board.
    const pitch=i<3&&i>first?board[i-1].pitch+175:end+(end===wagers.end?35:185);
    board[i]={pitch,turn:pitch+FLIGHT-80};
    sounds.push(pitch);
    end=board[i].turn+TURN;
  }
  const reveal=end+65;
  v.players.forEach((p,i)=>{
    if(i===me||!p.revealed||(!fresh&&old.players[i]?.revealed))return;
    holes[i].forEach((card,j)=>card.turn=reveal+j*95);
    end=reveal+95+TURN;
  });
  if(v.result&&(fresh||!old.result)){
    prize=end+110;
    end=prize+PAYOUT;
  }
  return {fresh,holes,board,prize,sounds,wagers,discards,end:Math.max(end,wagers.end)};
}

export function cardPose(cue,ms,hand=false){
  const flight=progress(ms,cue?.pitch,FLIGHT);
  const flip=progress(ms,cue?.turn,hand?PICKUP:TURN);
  const arc=Math.sin(flight*Math.PI);
  const up=Math.sin(flip*Math.PI);
  return {visible:flight>0,travel:1-(1-flight)**2,arc,up,
    turn:flip*flip*(3-2*flip),lift:ease(flip)};
}

// Chips fan apart on departure, then collect in a stack in front of the winner.
export function prizePose(ms,start,i){
  const t=progress(ms,start+i*36,730);
  const arc=Math.sin(Math.PI*t);
  return {visible:t>0&&t<1,travel:t*t*(3-2*t),arc,spread:Math.sin(i*2.4)*arc};
}
