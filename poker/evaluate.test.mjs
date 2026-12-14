import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, equity } from './evaluate.mjs';

const card = (rank, suit = 0) => suit * 13 + rank - 2;

test('ranks every Hold’em category and the wheel straight correctly', () => {
  const cases = [
    [[card(14), card(14, 1)], 1, 'One pair'],
    [[card(14), card(13, 1), card(2, 2), card(3, 3), card(4), card(9, 1), card(8, 2)], 0, 'High card'],
    [[card(14), card(14, 1), card(13), card(13, 1), card(9)], 2, 'Two pair'],
    [[card(9), card(9, 1), card(9, 2), card(14), card(4)], 3, 'Three of a kind'],
    [[card(14), card(2, 1), card(3, 2), card(4, 3), card(5)], 4, 'Straight'],
    [[card(14), card(11), card(8), card(6), card(3)], 5, 'Flush'],
    [[card(10), card(10, 1), card(10, 2), card(4), card(4, 1)], 6, 'Full house'],
    [[card(7), card(7, 1), card(7, 2), card(7, 3), card(2)], 7, 'Four of a kind'],
    [[card(5, 3), card(6, 3), card(7, 3), card(8, 3), card(9, 3)], 8, 'Straight flush'],
    [[card(10, 3), card(11, 3), card(12, 3), card(13, 3), card(14, 3)], 8, 'Royal flush'],
  ];
  for (const [cards, category, name] of cases) {
    const result = evaluate(cards);
    assert.equal(result.category, category, `${name} category`);
    assert.equal(result.name, name, `${name} label`);
    assert.ok(result.best.length <= 5);
  }
  assert.equal(evaluate([card(14), card(2, 1), card(3, 2), card(4, 3), card(5)]).detail, 'Five high');
});

test('selects the best five and gives identical scores to tied hands', () => {
  const board = [card(14), card(13, 1), card(12, 2), card(11, 3), card(2)];
  const first = evaluate([...board, card(10), card(9, 1)]);
  assert.equal(first.name, 'Straight');
  assert.equal(first.detail, 'Ace high');
  assert.equal(first.best.length, 5);

  const flushA = evaluate([card(14, 1), card(13, 1), card(10, 1), card(7, 1), card(3, 1)]);
  const flushB = evaluate([card(14, 2), card(13, 2), card(10, 2), card(7, 2), card(3, 2)]);
  assert.equal(flushA.score, flushB.score);
  assert.notDeepEqual(flushA.best, flushB.best);
});

test('rejects malformed and duplicate cards', () => {
  assert.throws(() => evaluate([card(2)]), RangeError);
  assert.throws(() => evaluate([card(2), card(2)]), RangeError);
  assert.throws(() => evaluate([0, 52]), RangeError);
});

test('equity is bounded and handles an unbeatable made board', () => {
  const royalHole = [card(10, 3), card(14, 3)];
  const royalBoard = [card(11, 3), card(12, 3), card(13, 3), card(2), card(3)];
  assert.equal(equity(royalHole, royalBoard, 1, 20, () => 0.37), 1);

  const tiedBoard = [card(14), card(13, 1), card(12, 2), card(11, 3), card(10)];
  const result = equity([card(2, 1), card(3, 1)], tiedBoard, 1, 20, () => 0.37);
  assert.ok(result >= 0 && result <= 1);
});
