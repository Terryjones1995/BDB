import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAP, GOAL, ISLANDS, LIMIT, chooseAction, isValid, newGame, play, preview,
} from './rules.mjs';

const clone = (state) => JSON.parse(JSON.stringify(state));

test('the radius-two island chart is ordered, connected, and symmetric', () => {
  assert.equal(ISLANDS.length, 19);
  assert.deepEqual(ISLANDS.slice(0, 3).map(({ q, r }) => [q, r]), [[0, -2], [1, -2], [2, -2]]);
  assert.deepEqual(ISLANDS.slice(-3).map(({ q, r }) => [q, r]), [[-2, 2], [-1, 2], [0, 2]]);
  assert.deepEqual(ISLANDS.filter((island) => island.beacon).map((island) => ISLANDS.indexOf(island)), [4, 10, 13]);
  for (const [id, island] of ISLANDS.entries()) {
    assert.ok(island.name.length <= 9 && !island.name.includes(' '));
    for (const neighbor of island.neighbors) {
      assert.ok(ISLANDS[neighbor].neighbors.includes(id));
    }
  }
  assert.deepEqual(ISLANDS.map((island) => island.neighbors.length), [3, 4, 3, 4, 6, 6, 4, 3, 6, 6, 6, 3, 4, 6, 6, 4, 3, 4, 3]);
});

test('new games have the symmetric setup and reject malformed saves', () => {
  const state = newGame(42, 'normal');
  assert.ok(isValid(state));
  assert.equal(state.islands.filter((island) => island.owner === 0).length, 3);
  assert.deepEqual(state.islands.map((island) => island.owner).filter((owner) => owner >= 0), [1, 1, 0, 1, 0, 0, 2, 2, 2]);
  assert.deepEqual(newGame(42, 'normal'), newGame(42, 'normal'));
  assert.equal(newGame(42, 'strange'), null);
  assert.equal(isValid({ ...state, islands: [] }), false);
  assert.equal(isValid({ ...state, orders: 4 }), false);
  assert.equal(isValid({ ...state, orders: 0 }), false);
  assert.equal(isValid({ ...state, islands: state.islands.map((island, id) => id === 0 ? { ...island, ships: 0 } : island) }), false);
  assert.equal(isValid({ ...state, winner: 0, orders: 0, reason: 'seven crowns' }), false);
  assert.equal(preview(state, null), null);
  assert.equal(preview(state, { type: 'wait' }), null);
  assert.equal(isValid({ ...state, islands: state.islands.map((island, id) => id === 0 ? { ...island, ships: CAP + 1 } : island) }), false);
  assert.equal(isValid({ ...state, turn: 1, islands: state.islands.map((island) => ({ ...island, owner: island.owner === 1 ? -1 : island.owner })) }), false);
});

test('recruiting is once per turn, capped, and spends one order', () => {
  let state = newGame(7);
  const result = preview(state, { type: 'recruit', to: 7 });
  assert.deepEqual(result, { kind: 'recruit', from: null, to: 7, amount: 3, support: 0, remaining: 6 });
  state = play(state, { type: 'recruit', to: 7 });
  assert.equal(state.islands[7].ships, 6);
  assert.equal(state.orders, 2);
  assert.equal(state.recruited, true);
  assert.equal(preview(state, { type: 'recruit', to: 3 }), null);
  assert.equal(preview(state, { type: 'recruit', to: 7 }), null);
});

test('friendly sailing transfers ships and hostile sailing raids or captures', () => {
  let state = newGame(9);
  state.islands[7].ships = 8;
  state.islands[8] = { owner: 0, ships: 2 };
  assert.deepEqual(preview(state, { type: 'sail', from: 7, to: 8, amount: 3 }), {
    kind: 'move', from: 7, to: 8, amount: 3, support: 0, remaining: 5,
  });
  state = play(state, { type: 'sail', from: 7, to: 8, amount: 3 });
  assert.deepEqual(state.islands[7], { owner: 0, ships: 5 });
  assert.deepEqual(state.islands[8], { owner: 0, ships: 5 });

  state = newGame(10);
  state.islands[8] = { owner: 1, ships: 4 };
  state.islands[7].ships = 5;
  state.islands[3] = { owner: -1, ships: 1 };
  state.islands[12] = { owner: -1, ships: 1 };
  assert.deepEqual(preview(state, { type: 'sail', from: 7, to: 8, amount: 1 }), {
    kind: 'raid', from: 7, to: 8, amount: 1, support: 0, remaining: 3,
  });
  assert.equal(preview(state, { type: 'sail', from: 7, to: 8, amount: 5 }), null); // leaves no source ship

  state.islands[9] = { owner: 0, ships: 3 }; // extra support neighbor of 8
  state.islands[8].ships = 1;
  const capture = preview(state, { type: 'sail', from: 7, to: 8, amount: 1 });
  assert.equal(capture.kind, 'capture');
  assert.equal(capture.support, 1);
  assert.equal(capture.remaining, 1);
  state = play(state, { type: 'sail', from: 7, to: 8, amount: 1 });
  assert.deepEqual(state.islands[8], { owner: 0, ships: 1 });

  state = newGame(10);
  state.islands[7].ships = 5;
  state.islands[8] = { owner: 1, ships: 2 };
  for (const id of [3, 9, 12, 13]) state.islands[id] = { owner: -1, ships: 1 };
  const costlyCapture = preview(state, { type: 'sail', from: 7, to: 8, amount: 3 });
  assert.deepEqual(costlyCapture, {
    kind: 'capture', from: 7, to: 8, amount: 3, support: 0, remaining: 1,
  });
  state = play(state, { type: 'sail', from: 7, to: 8, amount: 3 });
  assert.deepEqual(state.islands[8], { owner: 0, ships: 1 });
});

test('end advances, scores the next captain beacon, and resets turn orders', () => {
  let state = newGame(11);
  state.islands[4] = { owner: 1, ships: 2 };
  state = play(state, { type: 'end' });
  assert.equal(state.turn, 1);
  assert.equal(state.round, 1);
  assert.equal(state.orders, 3);
  assert.equal(state.crowns[1], 1);
  assert.equal(state.recruited, false);
});

test('seven crowns and last captain standing finish immediately', () => {
  let state = newGame(12);
  state.crowns[1] = GOAL - 1;
  state.islands[4] = { owner: 1, ships: 2 };
  state = play(state, { type: 'end' });
  assert.equal(state.winner, 1);
  assert.equal(state.reason, 'seven crowns');

  state = newGame(13);
  state.islands = state.islands.map((island) => (island.owner === 1 || island.owner === 2 ? { owner: -1, ships: 1 } : island));
  state.turn = 0;
  state = play(state, { type: 'end' });
  assert.equal(state.winner, 0);
  assert.equal(state.reason, 'last captain standing');
});

test('round limit pays final beacons and uses the documented tiebreak', () => {
  let state = newGame(14);
  state.round = LIMIT;
  state.turn = 2;
  state.crowns[0] = 1;
  state.islands[4] = { owner: 0, ships: 4 };
  state.islands[10] = { owner: 1, ships: 4 };
  state.islands[13] = { owner: 2, ships: 4 };
  state = play(state, { type: 'end' });
  assert.equal(state.winner, 0);
  assert.equal(state.reason, 'round limit tiebreak');
  assert.deepEqual(state.crowns, [2, 1, 1]);

  state = newGame(15);
  state.round = LIMIT;
  state.turn = 2;
  state.islands[4] = { owner: 0, ships: 4 };
  state.islands[10] = { owner: 1, ships: 4 };
  state.islands[13] = { owner: 2, ships: 4 };
  state = play(state, { type: 'end' });
  assert.equal(state.winner, -1);
  assert.equal(state.reason, 'round limit draw');
});

test('CPU choices are deterministic, legal, and complete seeded matches', () => {
  const normalOpening = chooseAction(newGame(1, 'normal'));
  const hardOpening = chooseAction(newGame(1, 'hard'));
  assert.notDeepEqual(normalOpening, hardOpening);
  for (const difficulty of ['easy', 'normal', 'hard']) {
    let state = newGame(100 + difficulty.length, difficulty);
    const first = chooseAction(state);
    assert.deepEqual(first, chooseAction(clone(state)));
    let steps = 0;
    while (state.winner === null && steps < 500) {
      const action = chooseAction(state);
      assert.ok(action);
      assert.ok(preview(state, action), `${difficulty} returned illegal action ${JSON.stringify(action)}`);
      state = play(state, action);
      assert.ok(state && isValid(state));
      steps += 1;
    }
    assert.notEqual(state.winner, null, `${difficulty} match did not finish`);
    assert.ok(steps < 500);
  }
});

test('one hundred seeded matches per difficulty stay bounded and show distinct play', () => {
  const summaries = {};
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const lengths = [];
    let recruits = 0;
    for (let seed = 0; seed < 100; seed += 1) {
      let state = newGame(7000 + seed * 7919, difficulty);
      let actions = 0;
      while (state.winner === null && actions < 500) {
        const action = chooseAction(state);
        if (action.type === 'recruit') recruits += 1;
        state = play(state, action);
        actions += 1;
      }
      assert.notEqual(state.winner, null, `${difficulty} seed ${seed} did not finish`);
      lengths.push(actions);
    }
    summaries[difficulty] = { actions: lengths, recruits };
  }
  assert.ok(summaries.easy.recruits > 0 && summaries.normal.recruits > 0 && summaries.hard.recruits > 0);
  assert.notDeepEqual(summaries.easy.actions, summaries.normal.actions);
  assert.notDeepEqual(summaries.normal.actions, summaries.hard.actions);
  assert.ok(Math.max(...summaries.easy.actions, ...summaries.normal.actions, ...summaries.hard.actions) < 500);
});
