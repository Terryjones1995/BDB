import { test } from 'node:test';
import assert from 'node:assert/strict';
import {credit,loadPrefs,purchase,defaultProfile,buyIn,startTable,saveStack,cashOut,restoreWin,refill} from './stats.mjs';
import {newGame,play,isValid} from './rules.mjs';

test('win receipts count a split hand once, including after refresh and show or muck',()=>{
  let p=loadPrefs(null);
  const awards=[{seat:2,amount:100},{seat:1,amount:100},{seat:1,amount:25}];
  assert.equal(credit(p,'first',4,1,awards),true);
  assert.equal(p.profile.wins,1);
  p=loadPrefs(JSON.parse(JSON.stringify(p)));
  assert.equal(credit(p,'first',4,1,awards),false);
  assert.equal(credit(p,'first',5,1,[{seat:0,amount:200}]),false);
  assert.equal(credit(p,'first',6,1,awards),true);
  assert.equal(credit(p,'second',4,1,awards),true);
  assert.equal(p.profile.wins,3);
});
test('invalid stored preferences cannot set faces, blinds or ranks outside the supported ranges',()=>{
  const p=loadPrefs({game:{small:25,big:5,size:9,level:'hard'},profile:{...defaultProfile,avatar:250,wins:-1},style:{deck:999},receipts:['ok',true]});
  assert.deepEqual(p.profile,defaultProfile);
  assert.deepEqual(p.receipts,['ok']);
  assert.equal(p.style.deck,0);
  assert.equal(p.game.big,100);
});

const id='a'.repeat(32),other='b'.repeat(32);
const profiles=Array.from({length:6},(_,i)=>({name:'Seat '+i,avatar:i,color:i,wins:0}));
const reload=p=>loadPrefs(JSON.parse(JSON.stringify(p)));
const game=()=>newGame(profiles,{small:50,big:100},()=>.41);
function winningSave(){
  for(let seed=1;seed<100;seed++){
    let r=seed;
    const rng=()=>((r=r*16807%2147483647)/2147483647);
    let state=newGame(profiles,{small:50,big:100},rng);
    while(!state.result)state=play(state,{type:'allin'},rng);
    if(state.result.champion===0)return {state,id,level:'normal'};
  }
  throw Error('Unable to construct a winning table');
}
test('a previous six-seat win migrates with all $60,000 and never adds wardrobe bonuses',()=>{
  const save=winningSave();
  const old={profile:{...defaultProfile,wins:2,outfit:1},wallet:900,owned:{jackets:[0,1]}};
  let p=loadPrefs(old,save);
  assert.equal(p.chips,60000);
  assert.equal(p.recovery,false);
  assert.equal(p.solo,null);
  assert.equal(p.profile.outfit,1);
  assert.equal(restoreWin(p,6),false);
  assert.ok(purchase(p,'jackets',4,250));
  assert.equal(p.chips,59750);
  p=loadPrefs(reload(p),save);
  assert.equal(buyIn(p),59750);
  assert.deepEqual(p.owned.jackets,[0,1,4]);
});
test('a legacy profile missing its table can restore a table win once',()=>{
  const p=loadPrefs({profile:{...defaultProfile,wins:10},wallet:3000});
  assert.equal(p.chips,10000);
  assert.equal(restoreWin(p,7),false);
  assert.equal(restoreWin(p,6),true);
  assert.equal(p.chips,60000);
  assert.equal(restoreWin(reload(p),6),false);
  assert.equal(restoreWin(loadPrefs(null),6),false);
});
test('stack assignment is idempotent through refresh, closing and a subsequent table',()=>{
  let p=loadPrefs(null);
  assert.equal(p.chips,10000);
  assert.ok(startTable(p,id));
  assert.ok(saveStack(p,id,9950));
  const save=winningSave();
  assert.ok(saveStack(p,id,save.state.players[0].stack,save));
  assert.equal(credit(p,id,1,0,save.state.result.awards),true);
  assert.equal(credit(p,id,1,0,save.state.result.awards),false);
  p=reload(p);
  assert.equal(p.chips,60000);
  assert.equal(p.active,null);
  assert.equal(p.chips,60000);
  assert.equal(saveStack(p,id,0),false);
  assert.ok(startTable(p,other));
  assert.ok(saveStack(p,other,59900));
  assert.equal(saveStack(p,id,60000),false);
  assert.equal(reload(p).chips,59900);
  assert.ok(cashOut(p,other));
  assert.equal(buyIn(p),59900);
});
test('resuming an offline table cannot undo a clothing purchase',()=>{
  const original=game();
  const p=loadPrefs({profile:defaultProfile},{id,level:'normal',state:original});
  assert.ok(p.solo);
  assert.ok(purchase(p,'hats',1,100));
  assert.equal(purchase(p,'hats',1,100),false);
  assert.equal(p.chips,9900);
  const reloaded=reload(p);
  assert.ok(isValid(reloaded.solo.state));
  assert.equal(reloaded.solo.state.players[0].stack,reloaded.chips);
  assert.equal(purchase(reloaded,'jackets',3,10001),false);
  assert.equal(reloaded.chips,9900);
});
test('zero chips survive reload and only a deliberate refill after busting restarts play',()=>{
  let p=loadPrefs({chips:0});
  p=reload(p);
  assert.equal(p.chips,0);
  assert.equal(startTable(p,id),false);
  assert.equal(refill(p),true);
  assert.equal(refill(p),false);
  assert.equal(p.chips,10000);
  assert.equal(purchase(p,'hats',1,-50),false);
  assert.equal(purchase(p,'hats',1,NaN),false);
  assert.equal(loadPrefs({chips:1050000}).chips,1050000);
});

test('an unresolved online balance cannot buy a second seat or clothing until cash-out',()=>{
  const p=loadPrefs(null);
  assert.ok(startTable(p,id));
  assert.ok(saveStack(p,id,9950));
  const next=reload(p);
  assert.equal(startTable(next,other),false);
  assert.equal(purchase(next,'hats',1,100),false);
  assert.ok(cashOut(next,id));
  assert.ok(startTable(next,other));
  assert.equal(buyIn(next),9950);
  assert.equal(saveStack(next,id,10000),false);
});

test('a next-hand blind stays reserved until cancellation or settlement, including reload',async t=>{
  const {reserveBlind,cancelBlind,available}=await import('./stats.mjs');
  t.mock.timers.enable({apis:['Date'],now:1800000000000});
  const p=loadPrefs(null),ticket='c'.repeat(32);
  assert.ok(startTable(p,id));
  assert.ok(reserveBlind(p,id,1,ticket,50));
  const saved=reload(p);
  assert.equal(available(saved),9950);
  assert.equal(cashOut(saved,id),false);
  assert.equal(purchase(saved,'hats',1,100),false);
  assert.equal(cancelBlind(saved,other),false);
  assert.equal(cancelBlind(saved,ticket),true);
  assert.ok(cashOut(saved,id));
  assert.equal(saved.chips,10000);
  t.mock.timers.tick(6100);
  assert.ok(cashOut(p,id));
  assert.equal(p.chips,9950);
  assert.equal(available(reload(p)),9950);
});
