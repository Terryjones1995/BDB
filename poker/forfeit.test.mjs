import test from 'node:test';
import assert from 'node:assert/strict';
import { forfeit, isValid, legal, newGame, play, validView, viewFor } from './rules.mjs';

const profiles = (count) => Array.from({ length: count }, (_, seat) => ({
  name: `Player ${seat}`, avatar: seat % 17, color: seat % 8, wins: seat,
}));
const settings = { small: 5, big: 10 };
const deterministic = () => 0.37;

function finishByCalling(state) {
  let current = state;
  let guard = 200;
  while (current.street !== 'result' && guard-- > 0) {
    const info = legal(current);
    assert.ok(info);
    current = play(current, info.check ? { type: 'check' } : { type: 'call' }, deterministic);
    assert.ok(current && isValid(current));
  }
  assert.equal(current.street, 'result');
  return current;
}

test('heads-up actor forfeits, loses unbet chips, and cannot win', () => {
  const state = newGame(profiles(2), settings, deterministic);
  const before = JSON.stringify(state);
  const next = forfeit(state, state.actor);

  assert.equal(JSON.stringify(state), before);
  assert.ok(next && isValid(next));
  assert.equal(next.street, 'result');
  assert.equal(next.result.awards[0].seat, 1);
  assert.equal(next.players[0].last, 'Left');
  assert.equal(next.players[0].stack, 0);
  assert.equal(next.players[0].folded, true);
  assert.equal(next.result.pot, 10);
  assert.equal(next.result.awards[0].amount, 10);
  assert.equal(next.players.reduce((sum, player) => sum + player.stack, 0), 10_005);
  assert.ok(validView(viewFor(next, 1), 1));
});

test('out-of-turn departure preserves the actor and skips the departed seat', () => {
  const state = newGame(profiles(3), settings, deterministic);
  const next = forfeit(state, 1);

  assert.ok(next && isValid(next));
  assert.equal(next.actor, 0);
  assert.equal(next.players[1].last, 'Left');
  assert.equal(next.players[1].stack, 0);
  const afterAction = play(next, { type: 'call' }, deterministic);
  assert.ok(afterAction && isValid(afterAction));
  assert.equal(afterAction.actor, 2);
  assert.equal(afterAction.players[1].hole.length, 2);
  const nextStreet = play(afterAction, { type: 'check' }, deterministic);
  assert.ok(nextStreet && isValid(nextStreet));
  assert.equal(nextStreet.street, 'flop');
  assert.equal(nextStreet.players[1].last, 'Left');
});

test('an all-in departure is folded before runout and never receives an award', () => {
  let state = newGame(profiles(3), settings, deterministic);
  state = play(state, { type: 'allin' }, deterministic);
  state = forfeit(state, 0);
  assert.ok(state && isValid(state));
  assert.equal(state.players[0].folded, true);
  assert.equal(state.players[0].stack, 0);

  state = finishByCalling(state);
  assert.ok(state.result.awards.every((award) => award.seat !== 0));
  assert.equal(state.players.reduce((sum, player) => sum + player.stack, 0), 30_000);
});

test('forfeiting after settlement keeps awards and recalculates champion', () => {
  let state = newGame(profiles(3), settings, deterministic);
  state = finishByCalling(state);
  const awards = structuredClone(state.result.awards);
  const departed = awards[0].seat;
  const next = forfeit(state, departed);

  assert.ok(next && isValid(next));
  assert.deepEqual(next.result.awards, awards);
  assert.equal(next.players[departed].stack, 0);
  assert.equal(next.players[departed].folded, true);
  assert.equal(next.players[departed].last, 'Left');
  assert.equal(next.result.champion, null);
});

test('dead money from an all-folded side-pot layer is awarded and conserved', () => {
  let state = newGame(profiles(3), settings, deterministic);
  const cards = [...Array(52).keys()];
  const take = (id) => cards.splice(cards.indexOf(id), 1)[0];
  state.board = [0, 14, 28, 42, 11].map(take);
  state._burned = [25, 26, 27].map(take);
  state.players[0].hole = [4, 34].map(take);
  state.players[1].hole = [17, 45].map(take);
  state.players[2].hole = [7, 20].map(take);
  state.deck = cards;
  state.street = 'river';
  state.actor = 2;
  state.currentBet = 19;
  state.players.forEach((player, seat) => Object.assign(player, {
    bet: [11, 20, 19][seat], total: [11, 20, 19][seat],
    stack: [0, 9980, 9981][seat], folded: seat === 1,
  }));
  state.pot = 50;
  state._actedAt = [11, -1, -1];
  assert.ok(isValid(state));

  state = play(state, { type: 'check' }, deterministic);
  assert.ok(state && isValid(state));
  assert.equal(state.street, 'result');
  assert.equal(state.result.pot, 50);
  assert.equal(state.result.awards.reduce((sum, award) => sum + award.amount, 0), 50);
  assert.ok(state.result.awards.some((award) => award.seat !== 1));
  assert.equal(state.players.reduce((sum, player) => sum + player.stack, 0), 20_011);
});

test('departed seats receive no cards in the next hand', () => {
  let state = newGame(profiles(3), settings, deterministic);
  state = forfeit(state, 1);
  state = finishByCalling(state);
  state = play(state, { type: 'next' }, deterministic);

  assert.ok(state && isValid(state));
  assert.equal(state.players[1].stack, 0);
  assert.equal(state.players[1].folded, true);
  assert.deepEqual(state.players[1].hole, []);
  assert.equal(state.players[1].last, 'Left');
});

test('optional outfits validate, appear in views, and carry into the next hand', () => {
  const decorated = profiles(3);
  decorated[0].outfit = 255;
  let state = newGame(decorated, settings, deterministic);
  assert.ok(state && isValid(state));
  assert.equal(state.players[0].outfit, 255);
  assert.equal(viewFor(state, 0).players[0].outfit, 255);
  assert.equal(viewFor(state, 1).players[0].outfit, 255);

  state = finishByCalling(state);
  state = play(state, { type: 'next' }, deterministic);
  assert.ok(state && isValid(state));
  assert.equal(state.players[0].outfit, 255);
  assert.equal(viewFor(state, 0).players[0].outfit, 255);

  const old = newGame(profiles(2), settings, deterministic);
  assert.ok(old && isValid(old));
  assert.equal(Object.hasOwn(old.players[0], 'outfit'), false);
  assert.ok(validView(viewFor(old, 0), 0));
  for (const outfit of [-1, 256, 1.5, '1', null]) {
    const invalid = profiles(2);
    invalid[0].outfit = outfit;
    assert.equal(newGame(invalid, settings, deterministic), null);
  }
});
