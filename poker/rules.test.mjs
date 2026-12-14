import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValid, legal, MAX_BUY_IN, newGame, play, STARTING_STACK, validView, viewFor,
} from './rules.mjs';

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
    assert.ok(info, `no legal action for ${current.actor}`);
    current = play(current, info.check ? { type: 'check' } : { type: 'call' }, deterministic);
    assert.ok(current && isValid(current));
  }
  assert.equal(current.street, 'result');
  return current;
}

test('newGame deals a valid private preflop table with correct heads-up order', () => {
  const state = newGame(profiles(2), settings, deterministic);
  assert.ok(state && isValid(state));
  assert.equal(state.street, 'preflop');
  assert.equal(state.button, 0);
  assert.equal(state.sb, 0);
  assert.equal(state.bb, 1);
  assert.equal(state.actor, 0);
  assert.deepEqual(state.players.map((player) => player.bet), [5, 10]);
  assert.equal(state.pot, 15);
  const firstView = viewFor(state, 0);
  const secondView = viewFor(state, 1);
  assert.ok(validView(firstView, 0));
  assert.ok(validView(secondView, 1));
  assert.deepEqual(firstView.players[1].hole, [-1, -1]);
  assert.deepEqual(secondView.players[0].hole, [-1, -1]);
  assert.notDeepEqual(firstView.players[0].hole, [-1, -1]);
  assert.equal(Object.hasOwn(firstView, 'deck'), false);
  assert.equal(Object.hasOwn(firstView, '_burned'), false);
  const leaked = structuredClone(firstView);
  leaked.players[1].hole = [0, 1];
  assert.equal(validView(leaked, 0), false);
});

test('custom buy-ins preserve exact bankrolls, outfits, and the default limit', () => {
  assert.equal(STARTING_STACK, 10_000);
  assert.equal(MAX_BUY_IN, Math.floor(Number.MAX_SAFE_INTEGER / 6));
  const decorated = profiles(2).map((profile, seat) => ({ ...profile, outfit: seat + 3 }));
  const stacks = [60_000, 10_000];
  const state = newGame(decorated, settings, deterministic, stacks);
  assert.ok(state && isValid(state));
  assert.deepEqual(state.players.map((player) => player.stack), [59_995, 9_990]);
  assert.deepEqual(state.players.map((player) => player.total), [5, 10]);
  assert.deepEqual(state.players.map((player) => player.outfit), [3, 4]);
  assert.deepEqual(stacks, [60_000, 10_000]);
  assert.ok(validView(viewFor(state, 0), 0));
});

test('custom stacks accept short blinds and an immediate all-in runout', () => {
  const state = newGame(profiles(2), settings, deterministic, [7, 13]);
  assert.ok(state && isValid(state));
  assert.deepEqual(state.players.map((player) => player.stack), [2, 3]);
  assert.deepEqual(state.players.map((player) => player.bet), [5, 10]);
  let result = play(state, { type: 'allin' }, deterministic);
  while (result.street !== 'result') {
    const action = legal(result).check ? { type: 'check' } : { type: 'call' };
    result = play(result, action, deterministic);
  }
  assert.ok(result && isValid(result));
  assert.equal(result.street, 'result');
  assert.equal(result.result.pot, 14);
  assert.equal(result.players.reduce((sum, player) => sum + player.stack, 0), 20);
});

test('next hand carries custom bankrolls without mutating the input or losing chips', () => {
  const state = newGame(profiles(2), settings, deterministic, [59_750, 10_000]);
  const result = play(state, { type: 'fold' }, deterministic);
  const next = play(result, { type: 'muck', seat: 1 }, deterministic);
  const carried = play(next, { type: 'next' }, deterministic);
  assert.ok(carried && isValid(carried));
  assert.equal(carried.hand, 2);
  assert.equal(carried.players.reduce((sum, player) => sum + player.stack + player.total, 0), 69_750);
  assert.deepEqual(carried.players.map((player) => player.stack + player.total), [59_745, 10_005]);
});

test('invalid custom stacks are rejected without mutating them', () => {
  const invalid = [
    null,
    [10_000],
    [0, 10_000],
    [-1, 10_000],
    [1.5, 10_000],
    [Number.MAX_SAFE_INTEGER + 1, 10_000],
    [MAX_BUY_IN + 1, 10_000],
  ];
  for (const stacks of invalid) assert.equal(newGame(profiles(2), settings, deterministic, stacks), null);
  const sparse = [];
  sparse.length = 2;
  sparse[1] = 10_000;
  assert.equal(newGame(profiles(2), settings, deterministic, sparse), null);
  const valid = [10_000, 10_000];
  assert.equal(newGame(profiles(2), settings, deterministic, valid)?.players.length, 2);
  assert.deepEqual(valid, [10_000, 10_000]);
});

test('all legal streets run out atomically at showdown and preserve chips', () => {
  const state = finishByCalling(newGame(profiles(2), settings, deterministic));
  assert.equal(state.board.length, 5);
  assert.equal(state.result.uncontested, false);
  assert.equal(state.result.pot, 20);
  assert.equal(state.pot, 0);
  assert.equal(state.players.reduce((sum, player) => sum + player.stack, 0), 20_000);
  assert.equal(state.players.filter((player) => player.revealed).length, 2);
  assert.equal(state.players.reduce((sum, player) => sum + player.wins, 0), 1 + state.result.awards.length);
});

test('fold creates an uncontested private result and supports show or muck exactly once', () => {
  const state = newGame(profiles(2), settings, deterministic);
  const result = play(state, { type: 'fold' }, deterministic);
  assert.ok(result && isValid(result));
  assert.equal(result.street, 'result');
  assert.equal(result.board.length, 0);
  assert.equal(result.result.uncontested, true);
  assert.equal(result.result.mucked, false);
  const winner = result.result.awards[0].seat;
  const outsider = viewFor(result, winner === 0 ? 1 : 0);
  assert.deepEqual(outsider.players[winner].hole, [-1, -1]);
  assert.deepEqual(viewFor(result, winner === 0 ? 1 : 0).players[winner === 0 ? 1 : 0].hole, [-1, -1]);
  const shown = play(result, { type: 'show', seat: winner }, deterministic);
  assert.equal(shown.result.mucked, true);
  assert.equal(shown.players[winner].revealed, true);
  assert.notDeepEqual(viewFor(shown, winner === 0 ? 1 : 0).players[winner].hole, [-1, -1]);
  assert.equal(play(shown, { type: 'muck', seat: winner }, deterministic), null);

  const second = play(result, { type: 'muck', seat: winner }, deterministic);
  assert.equal(second.result.mucked, true);
  assert.equal(second.players[winner].revealed, false);
  assert.equal(play(second, { type: 'show', seat: winner }, deterministic), null);
  const next = play(second, { type: 'next' }, deterministic);
  assert.ok(next && next.hand === 2 && isValid(next));
});

test('malformed actions and forged snapshots are rejected without mutating state', () => {
  const state = newGame(profiles(3), settings, deterministic);
  const before = JSON.stringify(state);
  assert.equal(play(state, { type: 'call', extra: true }, deterministic), null);
  assert.equal(play(state, { type: 'raise', to: state.currentBet + 1 }, deterministic), null);
  assert.equal(JSON.stringify(state), before);
  assert.equal(isValid({ ...state, deck: [...state.deck, state.board[0]] }), false);
  assert.equal(validView({ ...viewFor(state, 0), deck: [] }, 0), false);
});

test('a short all-in raise does not reopen a player who already acted', () => {
  let state = newGame(profiles(4), settings, deterministic);
  // Seat 1 has only 16 behind its small blind, making its raise from 5 to 21 short.
  state.players[1].stack = 16;
  assert.ok(isValid(state));
  state = play(state, { type: 'raise', to: 20 }, deterministic);
  state = play(state, { type: 'call' }, deterministic);
  state = play(state, { type: 'allin' }, deterministic);
  assert.equal(state.actor, 2);
  assert.equal(legal(state, 2).raise, true);
  state = play(state, { type: 'call' }, deterministic);
  assert.equal(state.actor, 3);
  assert.equal(legal(state, 3).raise, false);
  assert.equal(legal(state, 3).allin, false);
  state = play(state, { type: 'call' }, deterministic);
  assert.equal(state.actor, 0);
  assert.equal(legal(state, 0).raise, false);
  assert.ok(isValid(state));
});

test('once the only solvent player has matched an all-in, betting ends and runs out', () => {
  let state = newGame(profiles(2), settings, deterministic);
  state.players[0].stack = 100;
  state = play(state, { type: 'allin' }, deterministic);
  assert.equal(state.actor, 1);
  state = play(state, { type: 'call' }, deterministic);
  assert.equal(state.street, 'result');
  assert.equal(state.board.length, 5);
  assert.ok(isValid(state));
});

test('six-seat all-in runout settles one result with no chip creation', () => {
  let state = newGame(profiles(6), settings, deterministic);
  let guard = 20;
  while (state.street !== 'result' && guard-- > 0) {
    state = play(state, { type: 'allin' }, deterministic);
    assert.ok(state && isValid(state));
  }
  assert.equal(state.street, 'result');
  assert.equal(state.board.length, 5);
  assert.equal(state.result.pot, 60_000);
  assert.equal(state.players.reduce((sum, player) => sum + player.stack, 0), 60_000);
  assert.equal(state.players.reduce((sum, player) => sum + player.wins, 0), 16);
  assert.ok(validView(viewFor(state, 0), 0));
});

test('a fold refunds only the unmatched portion above folded chips',()=>{
  let s=newGame(profiles(2),settings,deterministic);
  s=play(s,{type:'raise',to:700});
  s=play(s,{type:'fold'});
  assert.equal(s.result.pot,20);
  assert.deepEqual(s.players.map(p=>p.stack),[10010,9990]);
  assert.equal(s.board.length,0);
  assert.ok(isValid(s));
});

test('a caller facing only an all-in cannot create an uncontested side bet',()=>{
  for(let n=2;n<=6;n++){
    let s=newGame(profiles(n),settings,deterministic);
    s=play(s,{type:'allin'});
    for(let i=0;i<n;i++)assert.ok(validView(viewFor(s,i),i));
    assert.equal(legal(s).raise,false);
    assert.equal(legal(s).min,19990);
    while(!s.result)s=play(s,{type:'call'});
    assert.ok(isValid(s));assert.equal(s.result.pot,n*10000);
  }
});

test('cumulative short all-ins reopen only for players facing a full raise',()=>{
  let s=newGame(profiles(6),settings,deterministic);
  // Action order 3, 4, 5, 0, 1, 2. Seat 3 faces 10 more; seat 5 faces only 5.
  s.players[4].stack=15;s.players[0].stack=20;
  for(const type of ['call','allin','call','allin','call','call'])s=play(s,{type});
  assert.equal(s.actor,3);assert.equal(legal(s).raise,true);
  s=play(s,{type:'call'});
  assert.equal(s.actor,5);assert.equal(legal(s).raise,false);
  assert.equal(play(s,{type:'allin'}),null);
  s=play(s,{type:'call'});
  assert.equal(s.street,'flop');
});

test('side pots split by eligibility and odd chips go clockwise left of the button',()=>{
  let s=newGame(profiles(3),settings,deterministic);
  // Two six-high straights tie for the main pot. Third player loses.
  const cards=[...Array(52).keys()];
  const take=id=>cards.splice(cards.indexOf(id),1)[0];
  s.board=[0,14,28,42,11].map(take); // 2 3 4 5 K
  s._burned=[25,26,27].map(take);
  s.players[0].hole=[4,34].map(take);
  s.players[1].hole=[17,45].map(take);
  s.players[2].hole=[7,20].map(take);
  s.deck=cards;s.street='river';s.actor=2;s.currentBet=20;
  [11,20,19].forEach((n,i)=>{
    Object.assign(s.players[i],{bet:n,total:n,stack:i?10000-n:0});
  });
  s.pot=50;s._actedAt=[11,20,-1];
  s=play(s,{type:'call'});
  assert.ok(isValid(s));
  assert.equal(s.result.pot,51);
  // 33 chips split 16/17 with the odd chip to seat 1, who also wins the 18-chip side pot.
  assert.deepEqual(s.result.awards.map(a=>[a.seat,a.amount]),[[0,16],[1,35]]);
  assert.deepEqual(s.players.map(p=>p.wins),[1,2,2]);
});

test('a big blind busting short still requires the regular bring-in when two stacks can bet',()=>{
  let s=finishByCalling(newGame(profiles(3),settings,deterministic));
  s.players[0].stack=4;
  s=play(s,{type:'next'},deterministic);
  assert.equal(s.bb,0);assert.equal(s.currentBet,10);assert.equal(legal(s).call,10);
  s=play(s,{type:'fold'});
  assert.equal(s.street,'result');
  assert.equal(s.result.pot,8);
  assert.equal(s.board.length,5);
});
