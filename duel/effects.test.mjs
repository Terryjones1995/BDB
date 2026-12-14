import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS } from './cards.mjs';
import { isValid, legalActions, newGame, play } from './rules.mjs';

const ALL_MAIN = Array.from({ length: 40 }, (_, id) => id);
const FUSIONS = Array.from({ length: 8 }, (_, index) => index + 40);
const ELEMENT_CREATURE = { Fire: 0, Water: 6, Wind: 12, Earth: 18 };

function deckWith(required = [], requestedExtra = []) {
  const main = [];
  const counts = new Map();
  const add = id => {
    if (id < 0 || id >= 40 || (counts.get(id) ?? 0) >= 2 || main.length >= 20) return false;
    main.push(id);
    counts.set(id, (counts.get(id) ?? 0) + 1);
    return true;
  };
  required.forEach(add);
  for (const id of ALL_MAIN) add(id);
  for (const id of ALL_MAIN) add(id);
  assert.equal(main.length, 20);
  assert.ok(main.filter(id => CARDS[id].type === 'creature').length >= 8);
  const extra = [];
  for (const id of [...requestedExtra, ...FUSIONS]) {
    if (!extra.includes(id) && extra.length < 4) extra.push(id);
  }
  assert.equal(extra.length, 4);
  return { name: 'effect fixture', main, extra };
}

function slot(id, stance = 'attack', stateNumber = 2) {
  return {
    id,
    stance,
    hidden: stance === 'defense',
    atk: CARDS[id].atk,
    def: CARDS[id].def,
    attacked: false,
    summonedTurn: Math.max(1, stateNumber - 1),
    stanceChangedTurn: null,
    tempAtk: 0,
  };
}

function idsIn(player) {
  return [
    ...player.deck,
    ...player.hand,
    ...player.extra,
    ...player.field.filter(Boolean).map(piece => piece.id),
    ...player.traps.filter(id => id !== null),
    ...player.grave,
  ];
}

function removeId(pool, id) {
  const index = pool.indexOf(id);
  assert.notEqual(index, -1, `fixture card ${id} was not in the selected deck`);
  pool.splice(index, 1);
}

function arrange(state, side, { hand = [], field = [null, null, null], traps = [null, null], grave = [], extra = [] } = {}) {
  const player = state.players[side];
  const pool = idsIn(player);
  for (const id of [...hand, ...field.filter(Boolean).map(piece => piece.id), ...traps.filter(id => id !== null), ...grave, ...extra]) removeId(pool, id);
  player.hand = hand.slice();
  player.field = field.map(piece => piece === null ? null : slot(piece.id, piece.stance, state.number));
  player.traps = traps.slice();
  player.grave = grave.slice();
  player.extra = extra.concat(pool.filter(id => id >= 40));
  player.deck = pool.filter(id => id < 40);
  player.summoned = false;
  player.cast = false;
  player.fused = false;
}

function fixture({ aMain = [], bMain = [], aExtra = [], bExtra = [], a = {}, b = {}, phase = 'main', number = 2 } = {}) {
  const state = newGame(deckWith(aMain, aExtra), deckWith(bMain, bExtra), 9001);
  assert.ok(state);
  state.number = number;
  state.turn = 0;
  state.actor = 0;
  state.phase = phase;
  state.winner = null;
  state.reason = null;
  state.pending = null;
  state.log = [];
  arrange(state, 0, a);
  arrange(state, 1, b);
  assert.ok(isValid(state));
  return state;
}

function action(state, predicate) {
  const found = legalActions(state).find(predicate);
  assert.ok(found, `missing legal action in ${state.phase}: ${JSON.stringify(legalActions(state))}`);
  return found;
}

function apply(state, predicateOrAction) {
  const selected = typeof predicateOrAction === 'function' ? action(state, predicateOrAction) : predicateOrAction;
  const next = play(state, selected);
  assert.ok(next, `engine rejected ${JSON.stringify(selected)}`);
  assert.ok(isValid(next));
  return next;
}

test('all 24 creatures summon with the agreed face-up or hidden timing', () => {
  for (const id of Array.from({ length: 24 }, (_, cardId) => cardId)) {
    const hidden = CARDS[id].effect === 'ambush';
    const beforeLife = 24;
    const state = fixture({ aMain: [id], bMain: [], a: { hand: [id] }, number: 1 });
    const next = apply(state, candidate => candidate.type === 'summon' && candidate.hand === 0 && candidate.slot === 0 && candidate.stance === (hidden ? 'defense' : 'attack'));
    const piece = next.players[0].field[0];
    assert.equal(piece.id, id);
    assert.equal(piece.hidden, hidden);
    const effect = CARDS[id].effect;
    assert.equal(next.players[0].life, beforeLife + (effect === 'mend' ? 2 : 0));
    assert.equal(next.players[1].life, beforeLife - (effect === 'spark' ? 1 : 0));
    assert.ok(isValid(next));
  }
});

test('ambush creatures trigger exactly once when hidden defense is revealed', () => {
  for (const id of [7, 13, 19]) {
    const state = fixture({ aMain: [id], bMain: [], a: { field: [{ id, stance: 'defense' }, null, null] } });
    const next = apply(state, { type: 'stance', slot: 0 });
    assert.equal(next.players[0].field[0].hidden, false);
    assert.equal(next.players[1].life, 22);
    assert.equal(next.players[0].field[0].stance, 'attack');
  }
});

test('echo draws on battle destruction, drain heals on damage, and pierce overflows DEF', () => {
  const echoState = fixture({
    aMain: [0], bMain: [20, 1], phase: 'battle',
    a: { field: [{ id: 0, stance: 'attack' }, null, null] },
    b: { field: [{ id: 20, stance: 'attack' }, null, null] },
  });
  const echoNext = apply(echoState, { type: 'attack', from: 0, to: 0 });
  assert.equal(echoNext.players[0].field[0], null);
  assert.equal(echoNext.players[1].field[0], null);
  assert.equal(echoNext.players[1].hand.length, 1);
  assert.ok(echoNext.players[1].grave.includes(20));

  const drainState = fixture({ aMain: [10], bMain: [], phase: 'battle', a: { field: [{ id: 10, stance: 'attack' }, null, null] } });
  const drainNext = apply(drainState, { type: 'attack', from: 0, to: null });
  assert.equal(drainNext.players[1].life, 22);
  assert.equal(drainNext.players[0].life, 26);

  const pierceState = fixture({ aMain: [11], bMain: [0], phase: 'battle', a: { field: [{ id: 11, stance: 'attack' }, null, null] }, b: { field: [{ id: 0, stance: 'defense' }, null, null] } });
  const pierceNext = apply(pierceState, { type: 'attack', from: 0, to: 0 });
  assert.equal(pierceNext.players[1].life, 21);
  assert.equal(pierceNext.players[1].field[0], null);
});

test('each spell resolves its exact target and stat/life/grave behavior', () => {
  const cases = [
    { id: 24, aMain: [24, 0, 1], a: { hand: [24] }, check: next => assert.equal(next.players[0].hand.length, 2) },
    { id: 25, aMain: [25, 0], a: { hand: [25], field: [{ id: 0, stance: 'attack' }, null, null] }, check: next => assert.equal(next.players[0].field[0].atk, 6) },
    { id: 26, aMain: [26, 0], a: { hand: [26], field: [{ id: 0, stance: 'attack' }, null, null] }, check: next => { assert.equal(next.players[0].field[0].atk, 4); assert.equal(next.players[0].field[0].def, 4); } },
    { id: 27, aMain: [27], bMain: [0], a: { hand: [27] }, b: { field: [{ id: 0, stance: 'attack' }, null, null] }, check: next => { assert.equal(next.players[1].field[0], null); assert.ok(next.players[1].hand.includes(0)); } },
    { id: 28, aMain: [28], a: { hand: [28] }, check: next => assert.equal(next.players[0].life, 29) },
    { id: 29, aMain: [29], a: { hand: [29] }, check: next => assert.equal(next.players[1].life, 21) },
    { id: 30, aMain: [30], bMain: [0], a: { hand: [30] }, b: { field: [{ id: 0, stance: 'attack' }, null, null] }, check: next => assert.equal(next.players[1].field[0].stance, 'defense') },
    { id: 31, aMain: [31, 0], a: { hand: [31], grave: [0] }, check: next => { assert.ok(next.players[0].hand.includes(0)); assert.equal(next.players[0].grave.includes(0), false); } },
  ];
  for (const testCase of cases) {
    let state = fixture({ aMain: testCase.aMain, bMain: testCase.bMain, a: testCase.a, b: testCase.b });
    const target = ['surge', 'rally'].includes(CARDS[testCase.id].effect) || ['gust', 'eclipse'].includes(CARDS[testCase.id].effect) ? 0 : null;
    state = apply(state, candidate => candidate.type === 'cast' && candidate.hand === 0 && candidate.target === target);
    testCase.check(state);
    assert.equal(state.players[0].grave.at(-1), testCase.id);
  }
});

test('each trap resolves exactly once, including Prism Wall attacker-damage regression', () => {
  const cases = [
    { id: 32, aMain: [0], bMain: [32], a: { field: [{ id: 0, stance: 'attack' }, null, null] }, b: { traps: [32, null] }, check: next => { assert.equal(next.players[1].life, 24); assert.ok(next.players[0].field[0]); } },
    { id: 33, aMain: [0], bMain: [33], a: { field: [{ id: 0, stance: 'attack' }, null, null] }, b: { traps: [33, null] }, check: next => { assert.equal(next.players[0].field[0], null); assert.ok(next.players[0].hand.includes(0)); } },
    { id: 34, aMain: [5], bMain: [5, 34], a: { field: [{ id: 5, stance: 'attack' }, null, null] }, b: { field: [{ id: 5, stance: 'attack' }, null, null], traps: [34, null] }, check: next => { assert.equal(next.players[0].life, 21); assert.ok(next.players[1].field[0]); } },
    { id: 35, aMain: [0], bMain: [35], a: { field: [{ id: 0, stance: 'attack' }, null, null] }, b: { traps: [35, null] }, check: next => assert.equal(next.players[1].life, 24) },
    { id: 36, aMain: [0], bMain: [36], a: { field: [{ id: 0, stance: 'attack' }, null, null] }, b: { traps: [36, null] }, check: next => { assert.equal(next.players[0].life, 21); assert.equal(next.players[1].life, 21); } },
    { id: 37, aMain: [0], bMain: [37], a: { field: [{ id: 0, stance: 'attack' }, null, null] }, b: { traps: [37, null], }, check: next => assert.equal(next.players[1].life, 26) },
    { id: 38, aMain: [0], bMain: [38], a: { field: [{ id: 0, stance: 'attack' }, null, null] }, b: { traps: [38, null] }, check: next => { assert.equal(next.players[1].life, 24); assert.equal(next.players[0].field[0].stance, 'defense'); assert.equal(next.players[0].field[0].hidden, false); } },
    { id: 39, aMain: [0], bMain: [39, 1, 2], a: { field: [{ id: 0, stance: 'attack' }, null, null] }, b: { traps: [39, null] }, check: next => { assert.equal(next.players[1].hand.length, 2); assert.equal(next.players[1].life, 21); } },
  ];
  for (const testCase of cases) {
    const state = fixture({ aMain: testCase.aMain, bMain: testCase.bMain, phase: 'battle', a: testCase.a, b: testCase.b });
    const target = testCase.b.field?.some(Boolean) ? 0 : null;
    let next = apply(state, { type: 'attack', from: 0, to: target });
    assert.equal(next.phase, 'response');
    next = apply(next, { type: 'react', slot: 0 });
    testCase.check(next);
    assert.equal(next.players[1].traps[0], null);
    assert.equal(next.players[1].grave.at(-1), testCase.id);
  }

  const prismState = fixture({
    aMain: [0], bMain: [8, 35], phase: 'battle',
    a: { field: [{ id: 0, stance: 'attack' }, null, null] },
    b: { field: [{ id: 8, stance: 'defense' }, null, null], traps: [35, null] },
  });
  let prismNext = apply(prismState, { type: 'attack', from: 0, to: 0 });
  prismNext = apply(prismNext, { type: 'react', slot: 0 });
  assert.equal(prismNext.players[0].life, 21, 'Prism Wall only protects the defending player');
  assert.ok(prismNext.players[1].field[0]);
});

test('all eight fusion recipes summon, hit directly, and keep hidden information out of logs', () => {
  for (const id of FUSIONS) {
    const recipe = CARDS[id].recipe;
    const first = ELEMENT_CREATURE[recipe[0]];
    const second = ELEMENT_CREATURE[recipe[1]] + 1;
    let state = fixture({
      aMain: [first, second], bMain: [], aExtra: [id],
      a: { hand: [second], field: [{ id: first, stance: 'attack' }, null, null], extra: [id] },
    });
    state = apply(state, candidate => candidate.type === 'fuse' && candidate.id === id && candidate.slot === 1);
    assert.equal(state.players[0].field[1].id, id);
    assert.equal(state.players[0].field[0], null);
    assert.ok(state.players[0].grave.includes(first));
    assert.ok(state.players[0].grave.includes(second));
    const summonDamage = CARDS[id].effect === 'spark' ? 1 : 0;
    assert.equal(state.players[1].life, 24 - summonDamage);
    assert.equal(state.log[0], `Sun fused into ${CARDS[id].name}.`);
    assert.equal(state.log.some(line => line.includes('effect fixture')), false);
    for (const hiddenId of state.players[1].deck) assert.equal(state.log.some(line => line.includes(CARDS[hiddenId].name)), false);
    state = apply(state, { type: 'battle' });
    state = apply(state, { type: 'attack', from: 1, to: null });
    assert.equal(state.players[1].life, 24 - summonDamage - CARDS[id].atk);
    assert.ok(isValid(state));
  }
});

test('Drain heals the defending creature’s player for both stances when it inflicts damage', () => {
  for (const [id, stance, loss] of [[22, 'attack', 2], [10, 'defense', 1]]) {
    const state = fixture({
      aMain: [0], bMain: [id], phase: 'battle',
      a: { field: [{ id: 0, stance: 'attack' }, null, null] },
      b: { field: [{ id, stance }, null, null] },
    });
    state.players[1].life = 10;
    const next = apply(state, { type: 'attack', from: 0, to: 0 });
    assert.equal(next.players[1].life, 12);
    assert.equal(next.players[0].life, 24 - loss);
  }
});

test('every CPU passes on Star Script if its two draws would lose the duel', async () => {
  const { chooseAction } = await import('./ai.mjs');
  const { viewFor } = await import('./rules.mjs');
  for (const remaining of [0,1]) {
    let state = fixture({
      aMain: [0], bMain: [39], phase: 'battle',
      a: {field: [{id:0,stance:'attack'},null,null]}, b: {traps:[39,null]},
    });
    const defender=state.players[1];
    defender.grave.push(...defender.deck.splice(remaining));
    state=apply(state,{type:'attack',from:0,to:null});
    for(const level of ['easy','normal','hard']){
      const response=chooseAction(viewFor(state,1),level);
      assert.deepEqual(response,{type:'pass'});
      assert.equal(apply(state,response).phase,'battle');
    }
  }
});
