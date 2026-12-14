import { test } from 'node:test';
import assert from 'node:assert/strict';
import { credit, loadPrefs, defaultProfile } from './stats.mjs';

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
