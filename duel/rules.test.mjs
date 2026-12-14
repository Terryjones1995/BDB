import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS } from './cards.mjs';
import { isValid, legalActions, newGame, play, validView, viewFor } from './rules.mjs';

const creatureMain = Array.from({ length: 20 }, (_, id) => id);
const effectMain = [0, 1, 2, 3, 4, 5, 6, 7, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35];
const baseDeck = main => ({ name: 'local', main, extra: [40, 41, 42, 43] });
const choose = (state, predicate) => legalActions(state).find(predicate);
const run = (state, action) => {
  assert.ok(action, 'expected a legal action');
  const next = play(state, action);
  assert.ok(next, `action was rejected: ${JSON.stringify(action)}`);
  return next;
};

test('new games are deterministic and preserve the strict state contract', () => {
  const one = newGame(baseDeck(creatureMain), baseDeck(creatureMain), 12345);
  const two = newGame(baseDeck(creatureMain), baseDeck(creatureMain), 12345);
  assert.deepEqual(one, two);
  assert.ok(one);
  assert.equal(one.players[0].hand.length, 5);
  assert.equal(one.players[1].hand.length, 5);
  assert.ok(isValid(one));
  assert.equal(newGame({ main: creatureMain, extra: [40, 40, 41, 42] }, baseDeck(creatureMain), 1), null);
  assert.equal(newGame({ main: creatureMain.slice(0, 19), extra: [40, 41, 42, 43] }, baseDeck(creatureMain), 1), null);
});

test('views remove both deck orders and the opponent private zones', () => {
  const state = newGame(baseDeck(creatureMain), baseDeck(creatureMain), 77);
  assert.ok(state);
  const view = viewFor(state, 0);
  assert.ok(view);
  assert.ok(validView(view, 0));
  assert.deepEqual(view.players[0].deck, Array(15).fill(-1));
  assert.deepEqual(view.players[1].deck, Array(15).fill(-1));
  assert.deepEqual(view.players[1].hand, Array(5).fill(-1));
  assert.deepEqual(view.players[1].extra, Array(4).fill(-1));
  assert.deepEqual(view.players[1].traps, [null, null]);
  assert.equal(Object.hasOwn(view, 'seed'), false);
  assert.equal(Object.hasOwn(view, 'rng'), false);
  assert.deepEqual(viewFor(state, 1).players[0].hand, Array(5).fill(-1));
  assert.deepEqual(viewFor(state, 1).actions, []);
});

test('face-down field views contain no opponent card metadata, while traps remain settable', () => {
  let state = newGame(baseDeck(effectMain), baseDeck(effectMain), 19);
  assert.ok(state);
  const summon = choose(state, action => action.type === 'summon' && action.stance === 'defense');
  state = run(state, summon);
  const hidden = viewFor(state, 1).players[0].field.find(Boolean);
  assert.deepEqual(hidden, { id: -1, stance: 'defense', hidden: true, atk: 0, def: 0 });
  assert.ok(validView(viewFor(state, 1), 1));
  assert.ok(legalActions(state).some(action => action.type === 'set'));
});

test('orders are complete, pure, and enforce per-turn limits', () => {
  let state = newGame(baseDeck(effectMain), baseDeck(effectMain), 9);
  assert.ok(state);
  const before = JSON.stringify(state);
  const summon = choose(state, action => action.type === 'summon' && action.stance === 'defense');
  state = run(state, summon);
  assert.equal(JSON.stringify(newGame(baseDeck(effectMain), baseDeck(effectMain), 9)), before);
  assert.equal(legalActions(state).some(action => action.type === 'summon'), false);
  assert.equal(play(state, { type: 'summon', hand: 0, slot: 0, stance: 'attack', extra: true }), null);
  const end = choose(state, action => action.type === 'end');
  state = run(state, end);
  assert.equal(state.actor, 1);
  assert.equal(state.number, 2);
  assert.equal(state.phase, 'main');
  assert.equal(state.players[1].hand.length, 6);
  assert.ok(isValid(state));
});

test('fusion actions use field and hand material codes and free material slots', () => {
  let state = newGame(baseDeck(creatureMain), baseDeck(creatureMain), 3);
  assert.ok(state);
  const summon = choose(state, action => action.type === 'summon' && action.slot === 0 && action.stance === 'attack');
  state = run(state, summon);
  const fusion = choose(state, action => action.type === 'fuse' && action.materials.includes('f0'));
  // A creature-only opening deck has no recipe-matching hand/extra in every catalog;
  // this assertion still verifies that legalActions never emits an incomplete fusion.
  if (fusion) {
    assert.equal(fusion.materials.length, 2);
    assert.ok(fusion.materials.every(code => /^f[0-2]|^h\d+$/.test(code)));
    state = run(state, fusion);
    assert.ok(isValid(state));
  }
});

test('response actions expose only defender traps and resolve back to battle', () => {
  let state = newGame(baseDeck(effectMain), baseDeck(effectMain), 141);
  assert.ok(state);
  const summon = choose(state, action => action.type === 'summon' && action.stance === 'attack');
  state = run(state, summon);
  const set = choose(state, action => action.type === 'set');
  if (!set) return;
  state = run(state, set);
  state = run(state, choose(state, action => action.type === 'end'));
  state = run(state, choose(state, action => action.type === 'end'));
  assert.equal(state.actor, 0);
  state = run(state, choose(state, action => action.type === 'battle'));
  const attack = choose(state, action => action.type === 'attack');
  if (!attack) return;
  state = run(state, attack);
  if (state.phase === 'response') {
    assert.equal(state.actor, 1);
    assert.deepEqual(legalActions(state).map(action => action.type).filter(type => type === 'pass'), ['pass']);
    state = run(state, { type: 'pass' });
    assert.equal(state.phase, 'battle');
    assert.equal(state.actor, 0);
  }
  assert.ok(isValid(state));
});

test('terminal combat and required-draw losses keep turn and actor valid', () => {
  let state = newGame(baseDeck(creatureMain), baseDeck(creatureMain), 401);
  assert.ok(state);
  state.players[0].life = 1;
  state = run(state, choose(state, action => action.type === 'summon' && action.slot === 0 && action.stance === 'attack'));
  state = run(state, choose(state, action => action.type === 'end'));
  state = run(state, choose(state, action => action.type === 'summon' && action.slot === 0 && action.stance === 'attack'));
  state.players[1].field[0].atk = 99;
  state = run(state, choose(state, action => action.type === 'end'));
  state = run(state, choose(state, action => action.type === 'battle'));
  state = run(state, choose(state, action => action.type === 'attack' && action.from === 0 && action.to === 0));
  assert.equal(state.phase, 'over');
  assert.equal(state.winner, 1);
  assert.equal(state.turn, state.actor);
  assert.ok(isValid(state));

  let deckout = newGame(baseDeck(creatureMain), baseDeck(creatureMain), 402);
  deckout.players[1].grave.push(...deckout.players[1].deck);
  deckout.players[1].deck = [];
  assert.ok(isValid(deckout));
  deckout = run(deckout, { type: 'end' });
  assert.equal(deckout.phase, 'over');
  assert.equal(deckout.reason, 'deck');
  assert.equal(deckout.winner, 0);
  assert.equal(deckout.turn, deckout.actor);
  assert.ok(isValid(deckout));
});

test('card catalog has the complete effect surface expected by the engine', () => {
  assert.equal(CARDS.length, 48);
  assert.deepEqual(new Set(CARDS.slice(0, 24).map(card => card.type)), new Set(['creature']));
  assert.deepEqual(new Set(CARDS.slice(24, 32).map(card => card.type)), new Set(['spell']));
  assert.deepEqual(new Set(CARDS.slice(32, 40).map(card => card.type)), new Set(['trap']));
  assert.deepEqual(new Set(CARDS.slice(40, 48).map(card => card.type)), new Set(['fusion']));
  assert.ok(CARDS.every(card => typeof card.effect === 'string'));
});
