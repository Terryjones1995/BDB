import { test } from 'node:test';
import assert from 'node:assert/strict';
import { credit, loadPrefs, purchase, defaultProfile } from './stats.mjs';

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

test('wallet seeds prior wins and a new win credits exactly once',()=>{
  let p=loadPrefs({profile:{...defaultProfile,wins:2}});
  assert.equal(p.wallet,1000);
  assert.equal(credit(p,'table',1,0,[{seat:0,amount:50}]),true);
  assert.equal(p.wallet,1250);
  p=loadPrefs(JSON.parse(JSON.stringify(p)));
  assert.equal(credit(p,'table',1,0,[{seat:0,amount:50}]),false);
  assert.equal(p.wallet,1250);
});

test('wardrobe ownership, wallet and outfit are bounded while saved looks survive',()=>{
  const saved=loadPrefs({
    profile:{...defaultProfile,outfit:1}, wallet:300,
    owned:{jackets:[0,1,9,-1],hats:[0,2,2,8],eyewear:[0,3]},
  });
  assert.equal(saved.profile.outfit,1);
  assert.equal(saved.wallet,300);
  assert.deepEqual(saved.owned,{jackets:[0,1],hats:[0,2],eyewear:[0,3]});

  const invalid=loadPrefs({profile:{...defaultProfile,outfit:256},wallet:99999999,
    owned:{jackets:[99],hats:['2'],eyewear:null}});
  assert.equal(invalid.profile.outfit,0);
  assert.equal(invalid.wallet,100000);
  assert.deepEqual(invalid.owned,{jackets:[0],hats:[0],eyewear:[0]});
});

test('wardrobe purchases charge once and reject duplicates or an empty wallet',()=>{
  const p=loadPrefs(null);
  assert.equal(purchase(p,'jackets',1,100),true);
  assert.equal(p.wallet,400);
  assert.deepEqual(p.owned.jackets,[0,1]);
  assert.equal(purchase(p,'jackets',1,100),false);
  assert.equal(p.wallet,400);
  p.wallet=50;
  assert.equal(purchase(p,'hats',3,250),false);
  assert.equal(p.wallet,50);
});
