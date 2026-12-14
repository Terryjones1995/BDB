import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,play,viewFor} from './rules.mjs';
import { chooseAction } from './bots.mjs';

const card = (rank, suit = 0) => suit * 13 + rank - 2;

function botView({
  hole,
  board = [],
  seats = 2,
  call = 50,
  stack = 900,
  actorTotal = 50,
  opponentTotal = 100,
  folded = [],
  raise = true,
} = {}) {
  const players = Array.from({ length: seats }, (_, seat) => ({
    hole: seat === 0 ? [...hole] : [-1, -1],
    stack: seat === 0 ? stack : 900,
    bet: seat === 0 ? actorTotal : Math.min(opponentTotal, actorTotal + call),
    total: seat === 0 ? actorTotal : opponentTotal,
    folded: folded.includes(seat),
  }));
  const currentBet = actorTotal + call;
  return {
    actor: 0,
    board: [...board],
    big: 100,
    pot: players.reduce((sum, player) => sum + player.total, 0),
    currentBet,
    players,
    legal: {
      fold: true,
      check: call === 0,
      call,
      raise,
      min: currentBet + 100,
      max: actorTotal + stack,
      allin: true,
    },
  };
}

const trash = [card(2), card(7, 1)];
const aces = [card(14), card(14, 1)];

test('weak hands distinguish a cheap blind call from a costly raise', () => {
  for (const level of ['easy', 'normal', 'hard']) {
    const cheap = chooseAction(botView({ hole: trash, call: 10, actorTotal: 90 }), level, () => 0);
    const costly = chooseAction(botView({ hole: trash, call: 300, actorTotal: 90 }), level, () => 0);
    assert.deepEqual(cheap, { type: 'call' }, `${level} should defend a cheap price`);
    assert.deepEqual(costly, { type: 'fold' }, `${level} should fold a costly price`);
  }
});

test('premium hands defend a heads-up shove at roughly even pot odds', () => {
  for (const level of ['easy', 'normal', 'hard']) {
    const view = botView({ hole: aces, call: 900, stack: 900, actorTotal: 0, opponentTotal: 900 });
    assert.deepEqual(chooseAction(view, level, () => 0.1), { type: 'call' }, level);
  }
});

test('board-only made strength does not turn a weak hand into a raise', () => {
  const board = [card(3), card(4), card(5), card(6), card(7)];
  const view = botView({ hole: trash, board, call: 300, actorTotal: 90 });
  for (const level of ['easy', 'normal', 'hard']) {
    const action = chooseAction(view, level, () => 0);
    assert.notEqual(action?.type, 'raise', `${level} must not raise a shared straight blindly`);
  }
});

test('strong hands sometimes raise and returned raise sizes stay legal', () => {
  const view = botView({ hole: aces, call: 10, actorTotal: 90 });
  for (const level of ['easy', 'normal', 'hard']) {
    const action = chooseAction(view, level, () => 0);
    assert.equal(action.type, 'raise', level);
    assert.ok(action.to >= view.legal.min && action.to <= view.legal.max, level);
  }
  const noRaise = chooseAction({ ...view, legal: { ...view.legal, raise: false } }, 'hard', () => 0);
  assert.notEqual(noRaise.type, 'raise');
});

test('six-seat views use only visible seat data and remain legal', () => {
  const view = botView({ hole: [card(13), card(12)], seats: 6, call: 50, actorTotal: 50 });
  const alteredHidden = {
    ...view,
    players: view.players.map((player, seat) => seat === 0 ? player : { ...player, hole: [card(14), card(14, 1)] }),
  };
  for (const level of ['easy', 'normal', 'hard']) {
    const first = chooseAction(view, level, () => 0.37);
    const second = chooseAction(alteredHidden, level, () => 0.37);
    assert.deepEqual(first, second, `${level} must not inspect hidden opponents`);
    assert.ok(['fold', 'call', 'raise', 'allin'].includes(first.type), level);
    if (first.type === 'raise') assert.ok(first.to >= view.legal.min && first.to <= view.legal.max);
  }
});

test('invalid or unavailable legal actions do not produce an illegal raise', () => {
  const view = botView({ hole: aces, call: 10, actorTotal: 90, raise: false });
  const action = chooseAction(view, 'normal', () => 0);
  assert.notEqual(action.type, 'raise');
  assert.ok(['fold', 'call', 'allin'].includes(action.type));
});

test('real six-player starting hands defend normal bets more often than large raises',()=>{
  const players=Array.from({length:6},(_,i)=>({name:'Seat '+i,color:0,wins:0,avatar:i}));
  let seed=761;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const folds=[0,0,0],raises=[0,0,0];
  for(let hand=0;hand<160;hand++){
    const start=newGame(players,{small:50,big:100},random);
    const turns=[play(start,{type:'call'}),play(start,{type:'raise',to:300}),play(start,{type:'raise',to:5000})];
    for(const [i,state] of turns.entries()){
      const action=chooseAction(viewFor(state,state.actor),'normal',random);
      assert.ok(play(state,action),'bot action is accepted by the engine');
      if(action.type==='fold')folds[i]++;
      if(action.type==='raise')raises[i]++;
    }
  }
  assert.ok(folds[0]<folds[1]&&folds[1]<folds[2]);
  assert.ok(folds[0]<120&&folds[2]>115&&folds[2]<160);
  assert.ok(raises[0]+raises[1]>0);
});

test('a short stack ignores an unreachable side pot and counts folded contributions',()=>{
  const hand=[card(9),card(11,1)];
  const view=botView({seats:3,hole:hand,call:100,stack:100,actorTotal:0,opponentTotal:100,raise:false});
  view.players[2].folded=true;
  const huge=structuredClone(view);huge.players[1].total=25000;huge.pot=25100;
  for(const level of ['easy','normal','hard']){
    const action=chooseAction(view,level,()=>.5);
    assert.equal(action.type,'call');
    assert.deepEqual(action,chooseAction(huge,level,()=>.5));
    const smaller=structuredClone(view);smaller.players[2].total=0;smaller.pot=100;
    assert.equal(chooseAction(smaller,level,()=>.5).type,'fold');
  }
});

test('a guaranteed split calls a shove, but a beatable board can still fold',()=>{
  const view=board=>botView({hole:[13,14],board,call:1000,stack:1000,actorTotal:100,opponentTotal:1100,raise:false});
  const locked=[
    [8,9,10,11,12],       // Royal flush.
    [8,9,23,24,38],       // Broadway, no possible flush.
    [6,19,32,45,12],      // Four eights with the ace kicker.
    [12,25,38,51,11],     // Four aces with the king kicker.
  ];
  for(const level of ['easy','normal','hard']){
    for(const board of locked)assert.deepEqual(chooseAction(view(board),level,()=>.5),{type:'call'});
    assert.deepEqual(chooseAction(view([7,8,9,10,11]),level,()=>.5),{type:'fold'});
  }
});
