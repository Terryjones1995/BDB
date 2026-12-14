import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { autoHands, NEXT_HAND_DELAY } from './auto.mjs';

const clock = () => mock.timers.enable({ apis: ['Date', 'setTimeout'] });
const advance = milliseconds => {
  while (milliseconds > 0) {
    const step = Math.min(1000, milliseconds);
    mock.timers.tick(step);
    milliseconds -= step;
  }
};

test.afterEach(() => mock.timers.reset());

test('counts down immediately and deals exactly once', () => {
  clock();
  const shown = [], dealt = [];
  const hands = autoHands({ next: () => dealt.push(Date.now()), tick: seconds => shown.push(seconds) });

  hands.update({ id: 'match/4', canDeal: true, enabled: true });
  assert.deepEqual(shown, [7]);
  advance(NEXT_HAND_DELAY - 1);
  assert.deepEqual(shown, [7, 6, 5, 4, 3, 2, 1]);
  assert.equal(dealt.length, 0);
  advance(1);
  assert.deepEqual(shown, [7, 6, 5, 4, 3, 2, 1, 0]);
  assert.equal(dealt.length, 1);
  advance(NEXT_HAND_DELAY * 2);
  hands.update({ id: 'match/4', canDeal: true, enabled: true });
  assert.equal(dealt.length, 1);
  assert.equal(shown.at(-1), 0);
});

test('duplicate snapshots and show/muck rerenders preserve the original deadline', () => {
  clock();
  const shown = [], dealt = [];
  const hands = autoHands({ next: () => dealt.push(Date.now()), tick: seconds => shown.push(seconds) });
  const update = () => hands.update({ id: 'match/5', canDeal: true, enabled: true });

  update();
  advance(2500);
  update();
  assert.deepEqual(shown, [7, 6, 5, 5]);
  advance(4499);
  assert.equal(dealt.length, 0);
  advance(1);
  assert.equal(dealt.length, 1);
});

test('waitUntil delays the deal when it is later than seven seconds', () => {
  clock();
  const shown = [], dealt = [];
  const hands = autoHands({ next: () => dealt.push(Date.now()), tick: seconds => shown.push(seconds) });
  hands.update({ id: 'match/6', canDeal: true, enabled: true, waitUntil: 10000 });
  assert.deepEqual(shown, [10]);
  advance(9999);
  assert.equal(dealt.length, 0);
  advance(1);
  assert.equal(dealt.length, 1);
  assert.equal(shown.at(-1), 0);
});

test('temporary disable pauses and rearms a full countdown on resume', () => {
  clock();
  const shown = [], dealt = [];
  const hands = autoHands({ next: () => dealt.push(Date.now()), tick: seconds => shown.push(seconds) });
  const update = (enabled, id = 'match/7') => hands.update({ id, canDeal: true, enabled });

  update(true);
  advance(3000);
  update(false);
  advance(NEXT_HAND_DELAY * 2);
  assert.equal(dealt.length, 0);
  update(true);
  assert.equal(shown.at(-1), 7);
  advance(NEXT_HAND_DELAY - 1);
  assert.equal(dealt.length, 0);
  advance(1);
  assert.equal(dealt.length, 1);
});

test('guests and ineligible hands never schedule a local deal', () => {
  clock();
  const shown = [], dealt = [];
  const hands = autoHands({ next: () => dealt.push(Date.now()), tick: seconds => shown.push(seconds) });
  hands.update({ id: 'match/8', canDeal: false, enabled: true });
  hands.update({ id: 'match/8', canDeal: true, enabled: false });
  advance(NEXT_HAND_DELAY * 2);
  assert.deepEqual(shown, []);
  assert.deepEqual(dealt, []);
});

test('reset cancels a pending timer and permits a fresh hand', () => {
  clock();
  const dealt = [];
  const hands = autoHands({ next: () => dealt.push(Date.now()) });
  hands.update({ id: 'match/9', canDeal: true, enabled: true });
  advance(1000);
  hands.reset();
  advance(NEXT_HAND_DELAY * 2);
  assert.equal(dealt.length, 0);
  hands.update({ id: 'match/10', canDeal: true, enabled: true });
  advance(NEXT_HAND_DELAY);
  assert.equal(dealt.length, 1);
});

test('closing the results dialog after the deadline deals immediately',()=>{
  clock();
  const dealt=[];
  const hands=autoHands({next:()=>dealt.push(Date.now())});
  const update=paused=>hands.update({id:'solo/1',canDeal:true,enabled:true,paused});
  update(false);
  advance(6550);
  update(true);
  advance(1500);
  assert.deepEqual(dealt,[]);
  update(false);
  mock.timers.tick(0);
  assert.deepEqual(dealt,[8050]);
});
test('a tab or dialog interrupting the countdown preserves time remaining',()=>{
  clock();
  const ticks=[],dealt=[];
  const hands=autoHands({tick:n=>ticks.push(n),next:()=>dealt.push(Date.now())});
  const update=paused=>hands.update({id:'solo/1',canDeal:true,enabled:true,paused});
  update(false);advance(3200);update(true);advance(1800);update(false);
  assert.equal(ticks.at(-1),2);
  advance(2000);
  assert.deepEqual(dealt,[7000]);
});
test('a temporary refusal at zero retries the same hand without another countdown',()=>{
  clock();
  let ready=false;
  const attempts=[];
  const hands=autoHands({next:()=>{attempts.push(Date.now());return ready}});
  hands.update({id:'room/1',canDeal:true,enabled:true});
  advance(7000);ready=true;
  advance(499);assert.equal(attempts.length,1);advance(1);
  assert.deepEqual(attempts,[7000,7500]);
  hands.update({id:'room/1',canDeal:true,enabled:true});advance(10000);
  assert.equal(attempts.length,2);
});
test('a changed hand cancels a pending retry and counts the new deadline once',()=>{
  clock();
  const dealt=[];
  const hands=autoHands({next:()=>{dealt.push(Date.now());return false}});
  hands.update({id:'table/6',canDeal:true,enabled:true});
  advance(7000);
  hands.update({id:'table/7',canDeal:true,enabled:true,waitUntil:15000});
  advance(7999);assert.deepEqual(dealt,[7000]);
  advance(1);assert.deepEqual(dealt,[7000,15000]);hands.reset();
});
