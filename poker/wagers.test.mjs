import test from 'node:test';
import assert from 'node:assert/strict';
import { layout } from './layout.js';
import { isValid, newGame, play, forfeit, viewFor } from './rules.mjs';
import { wagerPlan, wagerPose } from './wagers.mjs';

const profiles = (count) => Array.from({ length: count }, (_, seat) => ({
  name: `Player ${seat}`, avatar: seat % 17, color: seat % 8, wins: seat,
}));
const settings = { small: 5, big: 10 };
const deterministic = () => 0.37;
const chipValues = [5, 25, 50, 100, 500, 1000, 1];

function snapshot(state, me = 0) {
  assert.ok(state && isValid(state));
  const view = viewFor(state, me);
  assert.ok(view);
  return view;
}

function assertTimeline(plan) {
  assert.ok(plan && Array.isArray(plan.moves));
  assert.ok(Number.isFinite(plan.end) && plan.end >= 0);
  for (const move of plan.moves) {
    assert.ok(Number.isInteger(move.seat) && move.seat >= 0);
    assert.ok(Number.isInteger(move.amount) && move.amount > 0);
    assert.ok(Number.isFinite(move.start) && move.start >= 0);
    assert.ok(Number.isFinite(move.end) && move.end > move.start);
    assert.ok(plan.end >= move.end);
    assert.ok(Array.isArray(move.tokens) && move.tokens.length > 0);
    assert.equal(move.tokens.reduce((sum, item) => {
      assert.ok(Number.isInteger(item.index) && item.index >= 0 && item.index < chipValues.length);
      assert.ok(Number.isInteger(item.count) && item.count > 0 && item.count <= 6);
      return sum + chipValues[item.index] * item.count;
    }, 0), move.amount);
  }
}

function paidBySeat(plan) {
  return [...plan.moves]
    .sort((a, b) => a.seat - b.seat)
    .map(({ seat, amount }) => [seat, amount]);
}

test('a fresh two-seat hand animates both blind posts exactly once', () => {
  const state = newGame(profiles(2), settings, deterministic);
  const plan = wagerPlan(null, snapshot(state));

  assertTimeline(plan);
  assert.deepEqual(paidBySeat(plan), [[0, 5], [1, 10]]);
  assert.equal(plan.moves.length, 2);
});

test('raises and calls animate only the newly paid delta, including a street-closing call', () => {
  let state = newGame(profiles(2), settings, deterministic);
  let old = snapshot(state);

  state = play(state, { type: 'raise', to: 30 }, deterministic);
  let next = snapshot(state);
  let plan = wagerPlan(old, next);
  assertTimeline(plan);
  assert.deepEqual(paidBySeat(plan), [[0, 25]]);

  old = next;
  state = play(state, { type: 'call' }, deterministic);
  assert.equal(state.street, 'flop');
  next = snapshot(state);
  plan = wagerPlan(old, next);
  assertTimeline(plan);
  assert.deepEqual(paidBySeat(plan), [[1, 20]]);
  assert.equal(next.players[1].bet, 0);
});

test('the final call that auto-runs out to results still has a wager move', () => {
  let state = newGame(profiles(2), settings, deterministic);
  state = play(state, { type: 'allin' }, deterministic);
  const old = snapshot(state);
  state = play(state, { type: 'call' }, deterministic);
  assert.equal(state.street, 'result');

  const plan = wagerPlan(old, snapshot(state));
  assertTimeline(plan);
  assert.deepEqual(paidBySeat(plan), [[1, 9_990]]);
  assert.equal(state.result.pot, 20_000);
});

test('checks, folds, unchanged views, reveals, and unused-stack forfeits do not replay wagers', () => {
  let state = newGame(profiles(3), settings, deterministic);
  state = play(state, { type: 'call' }, deterministic);
  state = play(state, { type: 'call' }, deterministic);
  let old = snapshot(state);

  state = play(state, { type: 'check' }, deterministic);
  let next = snapshot(state);
  assert.deepEqual(wagerPlan(old, next).moves, []);

  old = next;
  state = play(state, { type: 'fold' }, deterministic);
  next = snapshot(state);
  assert.deepEqual(wagerPlan(old, next).moves, []);

  assert.deepEqual(wagerPlan(next, structuredClone(next)).moves, []);
  let resultState = newGame(profiles(2), settings, deterministic);
  resultState = play(resultState, { type: 'fold' }, deterministic);
  const result = snapshot(resultState);
  const winner = resultState.result.awards[0].seat;
  const shown = snapshot(play(resultState, { type: 'show', seat: winner }, deterministic));
  assert.deepEqual(wagerPlan(result, shown).moves, []);

  const unbetState = newGame(profiles(3), settings, deterministic);
  const unbetOld = snapshot(unbetState);
  const unbetNext = snapshot(forfeit(unbetState, 0));
  assert.equal(unbetNext.players[0].stack, 0);
  assert.equal(unbetNext.pot, unbetOld.pot);
  assert.deepEqual(wagerPlan(unbetOld, unbetNext).moves, []);
});

test('a fresh hand animates only its new blind posts after carry-over', () => {
  let state = newGame(profiles(2), settings, deterministic);
  state = play(state, { type: 'fold' }, deterministic);
  const old = snapshot(state);
  state = play(state, { type: 'next' }, deterministic);
  const next = snapshot(state);
  const plan = wagerPlan(old, next);

  assertTimeline(plan);
  assert.deepEqual(paidBySeat(plan), next.players
    .map((player, seat) => player.bet ? [seat, player.bet] : null)
    .filter(Boolean));
  assert.equal(plan.moves.length, 2);
});

test('six-seat views plan blind and call payments by seat without ghost wagers', () => {
  let state = newGame(profiles(6), settings, deterministic);
  let old = snapshot(state);
  let plan = wagerPlan(null, old);
  assertTimeline(plan);
  assert.deepEqual(paidBySeat(plan), [[1, 5], [2, 10]]);

  const actor = state.actor;
  assert.equal(actor, 3);
  state = play(state, { type: 'call' }, deterministic);
  const next = snapshot(state);
  plan = wagerPlan(old, next);
  assertTimeline(plan);
  assert.deepEqual(paidBySeat(plan), [[actor, 10]]);
});

test('wager poses are normalized, lifted in motion, and hidden outside their flight', () => {
  const state = newGame(profiles(6), settings, deterministic);
  const plan = wagerPlan(null, snapshot(state));
  const move = plan.moves.find(({ seat }) => seat === 2);
  assert.ok(move);
  const L = layout(1024, 768, 6, 0, false);
  const count = 5;
  const midpoint = move.start + (move.end - move.start) * 0.5;
  const later = move.start + (move.end - move.start) * 0.6;

  for (let index = 0; index < count; index += 1) {
    const before = wagerPose(L, 0, move, index, count, move.start - 1);
    const middle = wagerPose(L, 0, move, index, count, midpoint);
    const after = wagerPose(L, 0, move, index, count, later);
    const ended = wagerPose(L, 0, move, index, count, move.end);

    assert.equal(before.visible, false);
    assert.equal(ended.visible, false);
    assert.equal(after.visible, true);
    assert.equal(middle.visible, true);
    assert.ok(Number.isFinite(middle.x) && middle.x >= 0 && middle.x <= 1);
    assert.ok(Number.isFinite(middle.y) && middle.y >= 0 && middle.y <= 1);
    assert.ok(Number.isFinite(middle.lift) && middle.lift > 0);
    assert.ok(Number.isFinite(middle.spin));
    assert.notDeepEqual([middle.x, middle.y], [after.x, after.y]);
  }
});

test('wager tokens stagger their flights and bound large or malformed snapshots', () => {
  const state = newGame(profiles(2), settings, deterministic);
  const view = snapshot(state);
  const allIn = play(state, { type: 'allin' }, deterministic);
  const final = play(allIn, { type: 'call' }, deterministic);
  const move = wagerPlan(snapshot(allIn), snapshot(final)).moves[0];
  assert.ok(move.tokens.length > 1);
  const L = layout(1024, 768, 2, 0, false);
  const first = wagerPose(L, 0, move, 0, move.tokens.length, move.start + 10);
  const second = wagerPose(L, 0, move, 1, move.tokens.length, move.start + 10);
  assert.equal(first.visible, true);
  assert.equal(second.visible, false);

  const hostile = structuredClone(view);
  hostile.players[0].total += 1_000_000;
  hostile.players[0].bet += 1_000_000;
  const large = wagerPlan(view, hostile);
  assert.equal(large.moves.length, 1);
  assert.equal(large.moves[0].amount, 1_000_000);
  assert.ok(large.moves[0].tokens.length <= 12);
  assert.ok(large.moves[0].tokens.every(({ count }) => count <= 6));

  const enormous = structuredClone(view);
  enormous.players[0].total = Number.MAX_SAFE_INTEGER;
  enormous.players[0].bet = Number.MAX_SAFE_INTEGER;
  const bounded = wagerPlan(view, enormous);
  assert.equal(bounded.moves.length, 1);
  assert.ok(bounded.moves[0].amount > 60_000);
  assert.equal(bounded.moves[0].tokens.length, 12);

  const malformed = structuredClone(view);
  malformed.players[0].total = Infinity;
  malformed.players[0].bet = Infinity;
  assert.deepEqual(wagerPlan(view, malformed).moves, []);
});

test('short all-in animates the full call even when the uncalled excess comes back',()=>{
  const state=newGame(profiles(2),settings,deterministic);
  state.players[0].stack=11995;
  state.players[1].stack=7990;
  const jam=play(state,{type:'allin'},deterministic);
  const result=play(jam,{type:'call'},deterministic);
  const plan=wagerPlan(snapshot(jam),snapshot(result));
  assert.equal(result.result.pot,16000);
  assert.deepEqual(paidBySeat(plan),[[1,7990]]);
  assertTimeline(plan);
});

test('each chip for a custom blind moves to the middle with a bounded landing',()=>{
  const state=newGame(profiles(6),{small:37,big:89},deterministic);
  const plan=wagerPlan(null,snapshot(state,2));
  assertTimeline(plan);
  for(const [width,height] of [[390,730],[1280,720]]){
    const L=layout(width,height,6,2,false);
    for(const move of plan.moves)move.tokens.forEach((_,i)=>{
      const pose=t=>wagerPose(L,2,move,i,move.tokens.length,t);
      const landed=pose(move.end-1);
      assert.ok(landed.visible);
      assert.ok(Math.abs(landed.y-L.pot[1])<.03);
      assert.ok(landed.x<L.pot[0]&&landed.x>.2);
      assert.ok(landed.lift<.01);
      assert.equal(pose(move.end).visible,false);
    });
  }
});
