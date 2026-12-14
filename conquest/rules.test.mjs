import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseAction, isValid, newGame, play, reachable, resolveOrder, validOrder,
} from './rules.mjs';
import { COUNTRIES, REGIONS } from './atlas.mjs';
import coasts from './coasts.mjs';

const copy = (value) => JSON.parse(JSON.stringify(value));

test('new games deal every country fairly and deterministically', () => {
  const first = newGame(42, 'normal');
  const second = newGame(42, 'normal');
  assert.ok(first && isValid(first));
  assert.deepEqual(first, second);
  assert.deepEqual(first.countries.reduce((counts, country) => {
    counts[country.owner] += 1;
    return counts;
  }, [0, 0, 0]), [16, 16, 16]);
  assert.ok(first.countries.every(({ troops }) => troops >= 2 && troops <= 3));
  assert.deepEqual(first.countries.reduce((totals, country) => {
    totals[country.owner] += country.troops;
    return totals;
  }, [0, 0, 0]), [40, 40, 40]);
  assert.equal(newGame(42, 'bogus'), null);
  assert.equal(isValid({ ...first, countries: [] }), false);
});

test('deploy moves to attack and rejects forged or malformed intent', () => {
  let state = newGame(7);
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
  let state = newGame(11);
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
  let state = newGame(17);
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
  assert.equal(play(state,{type:'occupy',amount:2}),null);
  assert.equal(play(state,{type:'end'}),null);
  assert.ok(isValid(copy(state)));
  state=play(state,{type:'occupy',amount:5});
  assert.equal(state.countries[0].troops+state.countries[1].troops,8);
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
  let state=newGame(98);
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
