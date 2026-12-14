import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseAction, isValid, newGame, play, reachable, resolveOrder, validOrder,
} from './rules.mjs';
import { COUNTRIES, REGIONS } from './atlas.mjs';
import coasts from './coasts.mjs';

const copy = (value) => JSON.parse(JSON.stringify(value));

function completeDraft(state, random = () => 0) {
  while (state.phase === 'draft') {
    const raw = chooseAction(state);
    state = play(state, resolveOrder(state, raw, random));
  }
  return state;
}

function readyGame(seed = 42) {
  let state = completeDraft(newGame(seed, 'normal'));
  while (state.phase === 'setup') state = play(state, { type: 'spread' });
  return state;
}

test('new games start a deterministic 48-card draft and assign every slot once', () => {
  const first = newGame(42, 'normal');
  const second = newGame(42, 'normal');
  assert.ok(first && isValid(first));
  assert.deepEqual(first, second);
  assert.equal(first.phase, 'draft');
  assert.equal(first.turn, 0);
  assert.equal(first.round, 1);
  assert.equal(first.reserve, 0);
  assert.deepEqual(first.draft, Array(48).fill(-1));
  assert.ok(first.countries.every(({ owner, troops }) => owner === -1 && troops === 0));
  let state = first;
  for (let slot = 47; slot >= 0; slot -= 1) {
    const raw = { type: 'draw', slot };
    const resolved = resolveOrder(state, raw, () => 0);
    assert.equal(validOrder(state, raw), true);
    assert.equal(resolved.country, 47 - slot);
    state = play(state, resolved);
  }
  assert.equal(state.phase, 'setup');
  assert.equal(state.turn, 0);
  assert.equal(state.reserve, 24);
  assert.deepEqual(state.countries.reduce((counts, country) => {
    counts[country.owner] += 1;
    return counts;
  }, [0, 0, 0]), [16, 16, 16]);
  assert.ok(state.countries.every(({ troops }) => troops === 1));
  assert.equal(isValid(state), true);
  assert.equal(newGame(42, 'bogus'), null);
  assert.equal(isValid({ ...first, countries: [] }), false);
});

test('draft only accepts free slots and authoritative country reveals', () => {
  let state = newGame(7);
  assert.equal(validOrder(state, { type: 'draw', slot: 0 }), true);
  assert.equal(validOrder(state, { type: 'draw', slot: 0, country: 1 }), false);
  const resolved = resolveOrder(state, { type: 'draw', slot: 0 }, () => 0);
  assert.deepEqual(resolved, { type: 'draw', slot: 0, country: 0 });
  state = play(state, resolved);
  assert.equal(validOrder(state, { type: 'draw', slot: 0 }), false);
  assert.equal(play(state, { type: 'draw', slot: 1, country: 0 }), null);
  assert.equal(isValid({ ...state, draft: state.draft.map((card, slot) => slot === 1 ? 0 : card) }), false);
});

test('setup deployment and spread conserve the 24 troop reserve for every commander', () => {
  let state = completeDraft(newGame(8));
  const start = state.countries.map((country) => ({ ...country }));
  assert.equal(validOrder(state, { type: 'spread' }), true);
  state = play(state, { type: 'spread' });
  assert.equal(state.turn, 1);
  assert.equal(state.reserve, 24);
  const firstArmies = state.countries.filter((country) => country.owner === 0).map((country) => country.troops);
  assert.equal(firstArmies.reduce((sum, troops) => sum + troops, 0), 40);
  assert.ok(Math.max(...firstArmies) - Math.min(...firstArmies) <= 1);
  const target = state.countries.findIndex((country) => country.owner === state.turn);
  state = play(state, { type: 'deploy', to: target, amount: 3 });
  assert.equal(state.reserve, 21);
  assert.equal(validOrder(state, { type: 'spread' }), true);
  state = play(state, { type: 'spread' });
  state = play(state, { type: 'spread' });
  assert.equal(state.phase, 'deploy');
  assert.equal(state.turn, 0);
  assert.equal(state.reserve, 4 + REGIONS.reduce((sum, region) => {
    return sum + (region.members.every((id) => state.countries[id].owner === 0) ? region.bonus : 0);
  }, 0));
  assert.equal(state.countries.reduce((sum, country) => sum + country.troops, 0), 120);
  assert.equal(start.reduce((sum, country) => sum + country.troops, 0), 48);
});

test('deployed saves without draft cards remain valid and playable', () => {
  const current = readyGame(12);
  const oldSave = { ...current };
  delete oldSave.draft;
  assert.equal(isValid(oldSave), true);
  const to = oldSave.countries.findIndex((country) => country.owner === oldSave.turn);
  const next = play(oldSave, { type: 'deploy', to, amount: oldSave.reserve });
  assert.ok(next && isValid(next));
});

test('deploy moves to attack and rejects forged or malformed intent', () => {
  let state = readyGame(7);
  const original = copy(state);
  assert.equal(validOrder(state, { type: 'deploy', to: 0, amount: 1 }), state.countries[0].owner === state.turn);
  assert.equal(validOrder(state, { type: 'deploy', to: 0, amount: 1, extra: true }), false);
  assert.equal(validOrder(state, { type: 'attack', from: 0, to: 1, dice: 1, roll: undefined }), false);
  while (state.phase === 'deploy') state = play(state, chooseAction(state));
  assert.equal(state.phase, 'attack');
  assert.deepEqual(original.countries.map((country) => country.owner), state.countries.map((country) => country.owner));
  assert.equal(play(state, { type: 'attack', from: 0, to: 1, dice: 1 }), null);
});

test('authoritative dice are sorted, deterministic, and compare ties for defense', () => {
  let state = readyGame(11);
  while (state.phase === 'deploy') state = play(state, chooseAction(state));
  const from = state.countries.findIndex((country) => country.owner === state.turn && country.troops >= 3);
  // Find an actual adjacent target instead of relying on atlas ordering.
  const adjacent = state.countries[from] && state.countries[from].owner === state.turn
    ? COUNTRIES[from].neighbors.find((id) => state.countries[id].owner !== state.turn) : undefined;
  assert.notEqual(adjacent, undefined);
  const intent = { type: 'attack', from, to: adjacent, dice: 2 };
  const resolved = resolveOrder(state, intent, () => .5);
  assert.deepEqual(resolved.roll.attack, [4, 4]);
  assert.deepEqual(resolved.roll.defense, [4, 4].slice(0, Math.min(2, state.countries[adjacent].troops)));
  const before = copy(state);
  const next = play(state, resolved);
  assert.deepEqual(state, before);
  assert.ok(next && next.lastBattle);
  assert.equal(next.lastBattle.attackerLoss, 2);
  assert.equal(next.lastBattle.defenderLoss, 0);
  assert.equal(next.countries[from].troops, state.countries[from].troops - 2);
});

test('every playable country has an outline, region and bidirectional route into one network', () => {
  const all = REGIONS.flatMap(r => r.members).sort((a,b) => a-b);
  const reached = new Set([0]);
  for (const id of reached) {
    const c = COUNTRIES[id];
    assert.ok(coasts[c.code]?.length);
    assert.equal(new Set(c.neighbors).size,c.neighbors.length);
    for (const j of c.neighbors) {
      assert.notEqual(id,j);
      assert.ok(COUNTRIES[j].neighbors.includes(id));
      reached.add(j);
    }
  }
  assert.deepEqual(all,COUNTRIES.map(c=>c.id));
  assert.equal(reached.size,48);
});

test('binding occupation, connected transfers and campaign medals conserve troops', () => {
  let state = readyGame(17);
  state.phase='attack'; state.reserve=0;
  state.countries.forEach(c=>{c.owner=1});
  state.countries[0]={owner:0,troops:8};
  state.countries[1]={owner:1,troops:2};
  state.countries[2]={owner:0,troops:2};
  state.countries[12]={owner:0,troops:2};
  state.medals[0]=2;
  const dice=[.99,.99,.55,0,.2];
  const battle=resolveOrder(state,{type:'attack',from:0,to:1,dice:3},()=>dice.shift());
  state=play(state,battle);
  assert.equal(state.phase,'occupy');
  assert.deepEqual(state.occupation,{from:0,to:1,min:3,max:7});
  assert.equal(validOrder(state,{type:'occupy',amount:3}),true);
  assert.equal(validOrder(state,{type:'occupy',amount:7}),true);
  assert.equal(validOrder(state,{type:'occupy',amount:8}),false);
  assert.equal(validOrder(state,{type:'occupy',amount:3.5}),false);
  assert.equal(validOrder(state,{type:'occupy',amount:Number.MAX_SAFE_INTEGER}),false);
  assert.equal(play(state,{type:'occupy',amount:2}),null);
  assert.equal(play(state,{type:'end'}),null);
  assert.ok(isValid(copy(state)));
  state=play(state,{type:'occupy',amount:5});
  assert.equal(state.countries[0].troops+state.countries[1].troops,8);
  assert.equal(state.countries[0].troops,3);
  assert.equal(state.countries[1].troops,5);
  assert.equal(state.countries[1].owner,0);
  state=play(state,{type:'fortify'});
  assert.deepEqual(reachable(state,0),[1,2]);
  assert.equal(play(state,{type:'move',from:0,to:12,amount:2}),null);
  state=play(state,{type:'move',from:0,to:2,amount:2});
  assert.equal(state.countries[0].troops,1);
  assert.equal(state.countries[2].troops,4);
  assert.equal(state.turn,1);
  assert.equal(state.medals[0],0);
  assert.equal(state.pending[0],4);
  state=play(state,{type:'deploy',to:4,amount:state.reserve});
  state=play(play(state,{type:'fortify'}),{type:'end'});
  assert.equal(state.turn,0); // gold was eliminated
  assert.equal(state.reserve,7);
  assert.equal(state.pending[0],0);
});

test('region income and last occupation end the campaign without a points shortcut', () => {
  let state=readyGame(98);
  state.countries.forEach(c=>{c.owner=1});
  state.countries[0]={owner:0,troops:1};
  state=play(state,{type:'deploy',to:0,amount:state.reserve});
  state=play(play(state,{type:'fortify'}),{type:'end'});
  assert.equal(state.reserve,11+REGIONS.slice(1).reduce((sum,r)=>sum+r.bonus,0));
  state=play(state,{type:'deploy',to:1,amount:state.reserve});
  state.countries[0].troops=1;
  state=play(state,{type:'attack',from:1,to:0,dice:3,roll:{attack:[6,4,4],defense:[1]}});
  assert.equal(state.winner,null);
  state=play(state,{type:'occupy',amount:3});
  assert.equal(state.winner,1);
  assert.ok(isValid(state));
  assert.equal(chooseAction(state),null);
  assert.equal(play(state,{type:'end'}),null);
});

test('seeded bots return legal intents and resolve bounded matches', () => {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    let state = newGame(1000 + difficulty.length, difficulty);
    let steps = 0;
    while (state.winner === null && steps < 1200) {
      const intent = chooseAction(state);
      assert.ok(intent, `${difficulty} stalled in ${state.phase}`);
      assert.equal(validOrder(state, intent), true);
      state = play(state, resolveOrder(state, intent, (() => {
        let value = (state.seed + steps * 17 + state.turn * 101) >>> 0;
        return () => ((value = Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296;
      })()));
      assert.ok(state && isValid(state));
      steps += 1;
    }
    assert.notEqual(state.winner, null, `${difficulty} did not finish`);
  }
});

test('troop pieces represent each army exactly without denomination breakdowns', async () => {
  const {composition,describeArmy}=await import('./armory.js');
  assert.deepEqual(composition(0),[]);
  for(const n of [1,4,5,6,9,10,11,17,24,26,90,111,1000000]){
    const parts=composition(n);
    assert.equal(parts.length,1);
    assert.equal(parts[0].value,1);
    assert.equal(parts[0].count,n);
    assert.equal(parts[0].name,n===1?'troop':'troops');
  }
  assert.deepEqual(composition(1),[{value:1,count:1,name:'troop'}]);
  assert.deepEqual(composition(17),[{value:1,count:17,name:'troops'}]);
  assert.deepEqual(composition(9),[{value:1,count:9,name:'troops'}]);

  const row={hidden:true,dataset:{},children:[],setAttribute(name,value){this[name]=value},replaceChildren(...children){this.children=children}};
  const oldDocument=globalThis.document;
  globalThis.document={
    getElementById(id){assert.equal(id,'figures');return row},
    createElement(tag){
      assert.ok(tag==='b'||tag==='i');
      return {tagName:tag,children:[],dataset:{},append(...children){this.children=children}};
    },
  };
  try{
    describeArmy({owner:2,troops:17});
    assert.equal(row.title,'17 troops');
    assert.equal(row['aria-label'],'17 troops');
    assert.equal(row.dataset.seat,2);
    assert.equal(row.children.length,1);
    assert.equal(row.children[0].children[0].dataset.value,1);
    assert.equal(row.children[0].children[1],'17 troops');
    describeArmy({owner:0,troops:1});
    assert.equal(row.title,'1 troop');
    assert.equal(row.children[0].children[1],'1 troop');
  }finally{
    globalThis.document=oldDocument;
  }
});
