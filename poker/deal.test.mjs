import test from 'node:test';
import assert from 'node:assert/strict';
import {cardPose,dealPlan,FLIGHT,PAYOUT,prizePose} from './deal.mjs';
const table={players:Array.from({length:6},()=>({folded:false})),button:3,hand:7,board:[]};
test('two face-down passes clockwise from the button, then pick up both cards',()=>{
  const p=dealPlan(null,table,2);
  const order=p.holes.flatMap((pair,i)=>pair.map(c=>[c.pitch,i])).sort((a,b)=>a[0]-b[0]);
  assert.deepEqual(order.map(o=>o[1]),[4,5,0,1,2,3,4,5,0,1,2,3]);
  assert.deepEqual(p.sounds,order.map(o=>o[0]));
  const first=p.holes[2][0];
  assert.ok(first.turn>order.at(-1)[0]+FLIGHT);
  assert.equal(cardPose(first,first.pitch-1,true).visible,false);
  assert.ok(cardPose(first,first.pitch+150,true).arc>0);
  assert.equal(cardPose(first,first.pitch+FLIGHT,true).turn,0);
  assert.equal(cardPose(p.holes[2][1],p.end,true).turn,1);
  assert.ok(p.end<=3000);
});
test('busted seats have no cards, stable snapshots do not replay',()=>{
  const next={...table,hand:8,players:table.players.map((p,i)=>({...p,folded:i===4}))};
  const p=dealPlan(table,next,4);
  assert.equal(p.sounds.length,10);
  assert.deepEqual(p.holes[4],[{},{}]);
  assert.equal(dealPlan(next,next,4).end,0);
});
test('an all-in stages three streets, flips rivals in place, then pays the winners once',()=>{
  const v={...table,players:table.players.map(p=>({...p,revealed:true})),board:[2,3,4,5,6],result:{}};
  const p=dealPlan(table,v,0);
  for(const i of [3,4])assert.ok(p.board[i].pitch>p.board[i-1].turn+300);
  assert.equal(p.holes[2][0].pitch,undefined);
  assert.ok(p.holes[2][0].turn>p.board[4].turn);
  assert.equal(prizePose(p.prize-1,p.prize,0).visible,false);
  assert.equal(prizePose(p.prize+400,p.prize,0).visible,true);
  assert.equal(p.end-p.prize,PAYOUT);
  assert.equal(dealPlan(v,v,0).end,0);
  const flop=dealPlan(table,{...table,board:[1,2,3]},0);
  assert.ok(flop.end<=1100);
});

test('last wager arrives before the flop and the payout animation',()=>{
  const old={...table,players:table.players.map(()=>({stack:1000,total:0,folded:false}))};
  const flop={...old,board:[1,2,3],players:old.players.map((p,i)=>i? p:{...p,stack:950,total:50})};
  const plan=dealPlan(old,flop,0);
  assert.equal(plan.wagers.moves[0].amount,50);
  assert.ok(plan.board[0].pitch>plan.wagers.end);
  const folded=dealPlan(old,{...old,players:old.players.map((p,i)=>i===2?{...p,folded:true}:p),
    result:{awards:[]}},0);
  assert.deepEqual(folded.discards,[2]);
  assert.ok(folded.prize>=455);
});
