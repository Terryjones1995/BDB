/* No-limit Texas Hold'em rules. */

import { evaluate as evaluateHand } from './evaluate.mjs';

export const STARTING_STACK = 10_000;
export const MAX_BUY_IN = Math.floor(Number.MAX_SAFE_INTEGER / 6);
const MAX_PLAYERS = 6;
const CARD_COUNT = 52;
const STREETS = new Set(['preflop', 'flop', 'turn', 'river', 'result']);
const PROFILE_KEYS = ['name', 'avatar', 'color', 'wins'];
const PROFILE_KEYS_WITH_OUTFIT = [...PROFILE_KEYS, 'outfit'];
const PLAYER_KEYS = [...PROFILE_KEYS, 'stack', 'bet', 'total', 'folded', 'hole', 'last', 'revealed'];
const PLAYER_KEYS_WITH_OUTFIT = [...PROFILE_KEYS, 'outfit', 'stack', 'bet', 'total', 'folded', 'hole', 'last', 'revealed'];
const isRecord = (value) => value !== null && typeof value === 'object'
  && !Array.isArray(value);
const isInt = (value, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  Number.isInteger(value) && value >= min && value <= max;
const ownKeys = (value, keys) => isRecord(value)
  && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
const card = (value) => isInt(value, 0, CARD_COUNT - 1);
const randomFloat = () => {
  if (globalThis.crypto?.getRandomValues) {
    const bytes = new Uint32Array(1);
    globalThis.crypto.getRandomValues(bytes);
    return bytes[0] / 0x1_0000_0000;
  }
  return Math.random();
};

function clone(value) {
  return typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value));
}

function validProfile(profile) {
  return isRecord(profile) && typeof profile.name === 'string' && profile.name.length >= 1
    && profile.name.length <= 16 && isInt(profile.avatar, 0, 16)
    && isInt(profile.color, 0, 7) && isInt(profile.wins, 0, 10_000_000)
    && (!Object.hasOwn(profile, 'outfit') || isInt(profile.outfit, 0, 255));
}

function validProfileInput(profile) {
  return (ownKeys(profile, PROFILE_KEYS) || ownKeys(profile, PROFILE_KEYS_WITH_OUTFIT))
    && validProfile(profile);
}

function validSettings(settings) {
  return isRecord(settings) && ownKeys(settings, ['small', 'big'])
    && isInt(settings.small, 1, 10_000) && isInt(settings.big, 2, 10_000)
    && settings.small < settings.big;
}

function shuffle(random) {
  const deck = Array.from({ length: CARD_COUNT }, (_, id) => id);
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const r = Number(random());
    const at = Math.min(i, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * (i + 1))));
    [deck[i], deck[at]] = [deck[at], deck[i]];
  }
  return deck;
}

function clockwise(state, seat) {
  const result = [];
  for (let offset = 1; offset <= state.players.length; offset += 1) {
    result.push((seat + offset) % state.players.length);
  }
  return result;
}

function takeCard(state) {
  return state.deck.pop();
}

function postBlind(state, seat, amount) {
  if (seat === null) return;
  const player = state.players[seat];
  const paid = Math.min(player.stack, amount);
  player.stack -= paid;
  player.bet += paid;
  player.total += paid;
  player.last = paid ? `posts ${paid}` : '';
}

function dealHole(state, active) {
  for (let round = 0; round < 2; round += 1) {
    for (const seat of active) state.players[seat].hole.push(takeCard(state));
  }
}

function activeSeats(state) {
  return state.players.map((player, seat) => ({ player, seat }))
    .filter(({ player }) => !player.folded && (player.total > 0 || player.stack > 0))
    .map(({ seat }) => seat);
}

function currentLive(state) {
  return state.players.map((player, seat) => ({ player, seat }))
    .filter(({ player }) => !player.folded).map(({ seat }) => seat);
}

function createPlayer(profile, stack = STARTING_STACK) {
  const player = {
    name: profile.name, avatar: profile.avatar, color: profile.color, wins: profile.wins,
    stack, bet: 0, total: 0, folded: stack === 0, hole: [], last: '', revealed: false,
  };
  if (Object.hasOwn(profile, 'outfit')) player.outfit = profile.outfit;
  return player;
}

function initHand(profiles, settings, hand, button, random, stacks = profiles.map(() => STARTING_STACK)) {
  const players = profiles.map((profile, seat) => createPlayer(profile, stacks[seat]));
  const state = {
    version: 1, players, small: settings.small, big: settings.big, hand, button,
    sb: null, bb: null, actor: null, street: 'preflop', board: [], pot: 0,
    currentBet: 0, log: [], result: null, deck: shuffle(random), _burned: [],
    _lastRaise: settings.big, _actedAt: players.map(() => -1),
  };
  const active = players.map((player, seat) => player.stack > 0 ? seat : null)
    .filter((seat) => seat !== null);
  if (active.length < 2) return state;
  const headsUp = active.length === 2;
  state.sb = headsUp ? button : nextSeatAmong(state, button, active);
  state.bb = nextSeatAmong(state, state.sb, active);
  dealHole(state, clockwise(state,button).filter(i=>active.includes(i)));
  postBlind(state, state.sb, state.small);
  postBlind(state, state.bb, state.big);
  const liveStacks = active.filter(i => players[i].stack > 0);
  const high = Math.max(...players.map(p => p.bet));
  // A short big blind doesn't discount the bring-in for other deep stacks.
  state.currentBet = liveStacks.length > 1 ? settings.big : high;
  state.actor = nextSeatAmong(state,state.bb,liveStacks);
  state.pot = players.reduce((sum,p)=>sum+p.total,0);
  if (!liveStacks.length || (liveStacks.length===1 && players[liveStacks[0]].bet>=high)) {
    runout(state);
  }
  return state;
}

function nextSeatAmong(state, from, seats) {
  const set = new Set(seats);
  for (let offset = 1; offset <= state.players.length; offset += 1) {
    const seat = (from + offset) % state.players.length;
    if (set.has(seat)) return seat;
  }
  return null;
}

function nextActor(state, from) {
  return nextSeatAmong(state, from, activeSeats(state).filter((seat) => state.players[seat].stack > 0));
}

function legalFor(state, seat) {
  if (!isValid(state) || state.street === 'result' || state.actor !== seat
    || !isInt(seat, 0, state.players.length - 1)) return null;
  const player = state.players[seat];
  if (player.folded || player.stack <= 0) return null;
  const call = Math.min(Math.max(0, state.currentBet - player.bet), player.stack);
  const max = player.bet + player.stack;
  // Each player faces a different price after successive short all-ins.
  // Reopening is measured from that seat's last action, not a global counter.
  const prior = state._actedAt[seat];
  const reopened = prior < 0 || state.currentBet - prior >= state._lastRaise;
  const opponent = state.players.some((p,i) => i !== seat && !p.folded && p.stack > 0);
  const canRaise = max > state.currentBet && reopened && opponent;
  return {
    fold: true,
    check: call === 0,
    call,
    raise: canRaise && max >= state.currentBet + state._lastRaise,
    min: state.currentBet + state._lastRaise,
    max,
    // A player who already acted may call an outstanding price, but cannot
    // turn that call into a short raise with an all-in action.
    allin: max <= state.currentBet || canRaise,
  };
}

function legalActionShape(action) {
  if (!isRecord(action) || typeof action.type !== 'string') return false;
  if (action.type === 'raise') return ownKeys(action, ['type', 'to']) && isInt(action.to, 0);
  return ['fold', 'check', 'call', 'allin'].includes(action.type) && ownKeys(action, ['type']);
}

function appendLog(state, text) {
  state.log.unshift(text);
  if (state.log.length > 80) state.log.length = 80;
}

function returnUncalled(state) {
  // Folded chips still match a wager. Only the excess above every
  // other player's contribution goes back to the bettor.
  const [player, second] = [...state.players].sort((a,b)=>b.bet-a.bet);
  const excess=player.bet-second.bet;
  if(excess<=0||player.folded)return;
  player.stack += excess;
  player.bet -= excess;
  player.total -= excess;
  state.pot -= excess;
  player.last = `returns ${excess}`;
}

function roundComplete(state) {
  const live = currentLive(state);
  if (live.length <= 1) return true;
  const withChips = live.filter(i=>state.players[i].stack>0);
  if (withChips.length===0) return true;
  if (withChips.length===1) {
    return live.every(i=>state.players[i].bet<=state.players[withChips[0]].bet);
  }
  return withChips.every(i=>state.players[i].bet===state.currentBet && state._actedAt[i]!==-1);
}

function burn(state) {
  const next = takeCard(state);
  if (next !== undefined) state._burned.push(next);
}

function runout(state) {
  while (state.board.length < 5) {
    burn(state);
    const count = state.board.length === 0 ? 3 : 1;
    for (let i = 0; i < count; i += 1) state.board.push(takeCard(state));
  }
  state.street = 'result';
  state.actor = null;
  settle(state);
}

function nextStreet(state) {
  state.players.forEach((player) => {
    player.bet = 0;
    if (player.last !== 'Left') player.last = '';
  });
  state.currentBet = 0;
  state._lastRaise = state.big;
  state._actedAt.fill(-1);
  if (state.street === 'preflop') {
    state.street = 'flop'; burn(state);
    for (let i = 0; i < 3; i += 1) state.board.push(takeCard(state));
  } else if (state.street === 'flop') {
    state.street = 'turn'; burn(state); state.board.push(takeCard(state));
  } else if (state.street === 'turn') {
    state.street = 'river'; burn(state); state.board.push(takeCard(state));
  } else {
    runout(state); return;
  }
  state.actor = nextSeatAmong(state, state.button, activeSeats(state).filter((seat) => state.players[seat].stack > 0));
  if (state.actor === null) runout(state);
}

function settle(state) {
  returnUncalled(state);
  const contributions = state.players.map((player) => player.total);
  const levels = [...new Set(contributions.filter((amount) => amount > 0))].sort((a, b) => a - b);
  const awards = [];
  const live = currentLive(state);
  if (live.length === 1) {
    const winner = live[0];
    const amount = contributions.reduce((sum, value) => sum + value, 0);
    state.players[winner].stack += amount;
    awards.push({ seat: winner, amount, rank: 'Uncontested' });
    state.result = { uncontested: true, awards, pot: amount, champion: null, mucked: false };
    state.players[winner].revealed = false;
  } else {
    const deepest = Math.max(...live.map((seat) => contributions[seat]));
    const fallback = live.filter((seat) => contributions[seat] === deepest);
    for (let i = 0; i < levels.length; i += 1) {
      const previous = levels[i - 1] ?? 0;
      const contributors = state.players.map((player, seat) => player.total >= levels[i] ? seat : null)
        .filter((seat) => seat !== null);
      const amount = (levels[i] - previous) * contributors.length;
      // A departed/folded contributor can leave a layer with no contributor
      // eligible to win it. That money is still in the pot, so award it to
      // the deepest remaining live contributors.
      const eligible = contributors.filter((seat) => !state.players[seat].folded);
      const contenders = eligible.length ? eligible : fallback;
      if (!amount || !contenders.length) continue;
      const scored = contenders.map((seat) => ({ seat, hand: evaluateHand([...state.players[seat].hole, ...state.board]) }));
      const bestScore = Math.max(...scored.map(({ hand }) => hand.score));
      const winners = scored.filter(({ hand }) => hand.score === bestScore).map(({ seat }) => seat);
      const share = Math.floor(amount / winners.length);
      let odd = amount % winners.length;
      // Odd chips go clockwise from the seat left of the button.
      const order = clockwise(state, state.button);
      const allocation = new Map(winners.map((seat) => [seat, share]));
      for (const seat of order) {
        if (!winners.includes(seat) || odd <= 0) continue;
        allocation.set(seat, allocation.get(seat) + 1); odd -= 1;
      }
      for (const { seat, hand } of scored.filter(({ seat }) => winners.includes(seat))) {
        const amountWon = allocation.get(seat);
        state.players[seat].stack += amountWon;
        const prior = awards.find((award) => award.seat === seat);
        if (prior) prior.amount += amountWon;
        else awards.push({ seat, amount: amountWon, rank: hand.name });
      }
    }
    state.result = {
      uncontested: false,
      awards,
      pot: contributions.reduce((sum, value) => sum + value, 0),
      champion: null,
      mucked: true,
    };
    state.players.forEach((player) => { player.revealed = !player.folded; });
  }
  state.players.forEach((player) => { player.bet = 0; player.total = 0; });
  state.pot = 0;
  state.currentBet = 0;
  for (const award of state.result.awards) state.players[award.seat].wins += 1;
  const solvent = state.players.filter((player) => player.stack > 0);
  state.result.champion = solvent.length === 1 ? state.players.indexOf(solvent[0]) : null;
}

function newHand(state, random) {
  const solvent = state.players.map((player, seat) => player.stack > 0 ? seat : null)
    .filter((seat) => seat !== null);
  if (solvent.length < 2) return null;
  const button = solvent.length===2 && solvent.includes(state.bb)
    ? state.bb : nextSeatAmong(state, state.button, solvent);
  const profiles = state.players.map((player) => ({
    name: player.name, avatar: player.avatar, color: player.color, wins: player.wins,
  }));
  state.players.forEach((player, seat) => {
    if (Object.hasOwn(player, 'outfit')) profiles[seat].outfit = player.outfit;
  });
  const next = initHand(profiles,
    { small: state.small, big: state.big }, state.hand + 1, button, random,
    state.players.map((player) => player.stack));
  state.players.forEach((player, seat) => {
    if (player.last === 'Left') next.players[seat].last = 'Left';
  });
  return next;
}

function actionText(player, action, amount = 0) {
  if (action === 'fold') return `${player.name} folds`;
  if (action === 'check') return `${player.name} checks`;
  if (action === 'call') return `${player.name} calls ${amount}`;
  if (action === 'raise') return `${player.name} raises to ${amount}`;
  return `${player.name} is all-in`;
}

function playBet(state, action, random) {
  const seat = state.actor;
  const legal = legalFor(state, seat);
  if (!legal || !legalActionShape(action)) return null;
  const player = state.players[seat];
  let target;
  if (action.type === 'fold') {
    player.folded = true; player.last = 'folds'; appendLog(state, actionText(player, 'fold'));
  } else if (action.type === 'check') {
    if (!legal.check) return null;
    player.last = 'checks'; appendLog(state, actionText(player, 'check'));
  } else if (action.type === 'call') {
    if (!legal.call) return null;
    target = player.bet + legal.call;
    const paid = target - player.bet;
    player.stack -= paid; player.bet = target; player.total += paid;
    player.last = legal.call ? `calls ${legal.call}` : 'checks';
    appendLog(state, actionText(player, legal.call ? 'call' : 'check', legal.call));
  } else {
    if (action.type==='raise' && (!legal.raise || action.to<legal.min || action.to>legal.max)) return null;
    if (action.type==='allin' && !legal.allin) return null;
    target = action.type==='allin' ? legal.max : action.to;
    const paid = target - player.bet;
    player.stack -= paid;
    player.bet = target;
    player.total += paid;
    const increase = target - state.currentBet;
    if (increase >= state._lastRaise) state._lastRaise = increase;
    const verb = state.currentBet ? 'raises to' : 'bets';
    state.currentBet = Math.max(state.currentBet,target);
    player.last = player.stack ? verb+' '+target : 'All in';
    appendLog(state, player.name+' '+player.last);
  }
  state._actedAt[seat] = player.bet;
  state.pot = state.players.reduce((sum, item) => sum + item.total, 0);
  if (currentLive(state).length <= 1 || roundComplete(state)) {
    returnUncalled(state);
    if (currentLive(state).length <= 1) {
      state.street = 'result'; state.actor = null; settle(state);
    } else if (state.players.filter((item) => !item.folded && item.stack > 0).length <= 1) {
      runout(state);
    } else if (state.street === 'river') {
      state.street = 'result'; state.actor = null; settle(state);
    } else {
      nextStreet(state);
    }
    return state;
  }
  state.actor = nextActor(state, seat);
  if (state.actor === null) runout(state);
  return state;
}

function updateChampion(state) {
  const solvent = state.players.filter((player) => player.stack > 0);
  state.result.champion = solvent.length === 1 ? state.players.indexOf(solvent[0]) : null;
}

function advanceAfterForfeit(state, seat) {
  const live = currentLive(state);
  if (live.length <= 1) {
    if (live.length === 0) return null;
    returnUncalled(state);
    state.street = 'result';
    state.actor = null;
    settle(state);
    return state;
  }

  const solvent = live.filter((index) => state.players[index].stack > 0);
  if (solvent.length <= 1) {
    if (roundComplete(state)) runout(state);
    else if (state.actor === seat) state.actor = nextActor(state, seat);
    return state;
  }

  if (roundComplete(state)) {
    returnUncalled(state);
    if (state.street === 'river') {
      state.street = 'result';
      state.actor = null;
      settle(state);
    } else {
      nextStreet(state);
    }
    return state;
  }

  if (state.actor === seat) {
    state.actor = nextActor(state, seat);
    if (state.actor === null) runout(state);
  }
  return state;
}

export function newGame(profiles, settings, random = randomFloat, stacks) {
  if (!Array.isArray(profiles) || profiles.length < 2 || profiles.length > MAX_PLAYERS
    || !profiles.every(validProfileInput) || !validSettings(settings) || typeof random !== 'function') return null;
  const bankrolls = stacks === undefined ? profiles.map(() => STARTING_STACK) : stacks;
  if (!Array.isArray(bankrolls) || bankrolls.length !== profiles.length) return null;
  for (let seat = 0; seat < bankrolls.length; seat += 1) {
    const stack = bankrolls[seat];
    if (!Object.hasOwn(bankrolls, seat) || !Number.isSafeInteger(stack)
      || stack <= 0 || stack > MAX_BUY_IN) return null;
  }
  return initHand(profiles, settings, 1, 0, random, bankrolls);
}

export function legal(state, seat = state?.actor) {
  if (!isInt(seat, 0, (state?.players?.length ?? 0) - 1)) return null;
  return legalFor(state, seat);
}

export function play(state, action, random = randomFloat) {
  if (!isValid(state) || typeof random !== 'function' || !isRecord(action)) return null;
  const next = clone(state);
  if (next.street === 'result') {
    if (ownKeys(action, ['type', 'seat']) && action.type === 'show'
      && next.result.uncontested && action.seat === next.result.awards[0]?.seat
      && !next.result.mucked) {
      next.players[action.seat].revealed = true; next.result.mucked = true; return next;
    }
    if (ownKeys(action, ['type', 'seat']) && action.type === 'muck'
      && next.result.uncontested && action.seat === next.result.awards[0]?.seat
      && !next.result.mucked) {
      next.players[action.seat].revealed = false; next.result.mucked = true; return next;
    }
    if (ownKeys(action, ['type']) && action.type === 'next' && next.result.champion === null) {
      return newHand(next, random);
    }
    return null;
  }
  return playBet(next, action, random);
}

export function forfeit(state, seat) {
  if (!isValid(state) || !isInt(seat, 0, state.players.length - 1)) return null;
  const next = clone(state);
  const player = next.players[seat];
  if (player.last === 'Left') return null;

  player.stack = 0;
  player.folded = true;
  player.revealed = false;
  player.last = 'Left';
  next.pot = next.players.reduce((sum, item) => sum + item.total, 0);

  if (next.street === 'result') {
    updateChampion(next);
    return next;
  }
  return advanceAfterForfeit(next, seat);
}

function publicPlayer(player, own, revealed) {
  return { ...player, hole: own || revealed ? [...player.hole] : [-1, -1] };
}

export function viewFor(state, seat) {
  if (!isValid(state) || !isInt(seat, 0, state.players.length - 1)) return null;
  const players = state.players.map((player, index) => publicPlayer(player, index === seat && !player.folded,
    !player.folded && player.revealed));
  const view = {
    view: 1, players, small: state.small, big: state.big, hand: state.hand,
    button: state.button, sb: state.sb, bb: state.bb, actor: state.actor,
    street: state.street, board: [...state.board], pot: state.pot,
    currentBet: state.currentBet, log: [...state.log], result: clone(state.result),
    legal: legalFor(state, seat),
  };
  return view;
}

export function validView(view, seat) {
  const keys = ['view', 'players', 'small', 'big', 'hand', 'button', 'sb', 'bb', 'actor',
    'street', 'board', 'pot', 'currentBet', 'log', 'result', 'legal'];
  if (!ownKeys(view, keys) || view.view !== 1 || !Array.isArray(view.players)
    || view.players.length < 2 || view.players.length > MAX_PLAYERS
    || !isInt(seat, 0, view.players.length - 1) || !validSettings({ small: view.small, big: view.big })
    || !isInt(view.hand, 1) || !isInt(view.button, 0, view.players.length - 1)
    || (view.sb !== null && !isInt(view.sb, 0, view.players.length - 1))
    || (view.bb !== null && !isInt(view.bb, 0, view.players.length - 1))
    || (view.actor !== null && !isInt(view.actor, 0, view.players.length - 1))
    || !STREETS.has(view.street) || !Array.isArray(view.board) || view.board.length > 5
    || !view.board.every(card) || !isInt(view.pot, 0) || !isInt(view.currentBet, 0)
    || !Array.isArray(view.log) || view.log.length > 80 || !view.log.every((line) => typeof line === 'string')) return false;
  if ((view.street === 'result') !== (view.result!==null) ||
      (view.street === 'result') !== (view.actor===null))return false;
  if (view.result !== null && (!isRecord(view.result)
    || !ownKeys(view.result, ['uncontested', 'awards', 'pot', 'champion', 'mucked'])
    || typeof view.result.uncontested !== 'boolean' || !Array.isArray(view.result.awards)
    || !isInt(view.result.pot, 0) || (view.result.champion !== null
      && !isInt(view.result.champion, 0, view.players.length - 1))
    || typeof view.result.mucked !== 'boolean')) return false;
  if (view.result?.uncontested && view.result.awards.length !== 1) return false;
  if (view.result) {
    let awarded = 0;
    for (const award of view.result.awards) {
      if (!ownKeys(award, ['seat', 'amount', 'rank']) || !isInt(award.seat, 0, view.players.length - 1)
        || !isInt(award.amount, 1) || typeof award.rank !== 'string') return false;
      awarded += award.amount;
    }
    if (awarded !== view.result.pot) return false;
  }
  const seen = new Set(view.board);
  if (seen.size !== view.board.length) return false;
  for (const [index, player] of view.players.entries()) {
    if (!(ownKeys(player, PLAYER_KEYS) || ownKeys(player, PLAYER_KEYS_WITH_OUTFIT))
      || !validProfile(player) || !isInt(player.stack, 0) || !isInt(player.bet, 0)
      || !isInt(player.total, 0) || player.bet > player.total || typeof player.folded !== 'boolean'
      || typeof player.last !== 'string' || typeof player.revealed !== 'boolean' || !Array.isArray(player.hole)
      || (player.hole.length !== 2 && !(player.hole.length === 0 && player.stack === 0))) return false;
    const hidden = player.hole.length === 0 || (player.hole[0] === -1 && player.hole[1] === -1);
    if (!hidden && !player.hole.every(card)) return false;
    if (index === seat && !player.folded && hidden) return false;
    if (player.revealed && (player.folded || !view.result || hidden)) return false;
    if (player.folded && !hidden) return false;
    if (!hidden) for (const id of player.hole) { if (seen.has(id)) return false; seen.add(id); }
    if ((index !== seat || player.folded) && !player.revealed && !hidden) return false;
  }
  if (view.legal === null) return view.actor !== seat || view.street === 'result';
  return ownKeys(view.legal, ['fold', 'check', 'call', 'raise', 'min', 'max', 'allin'])
    && typeof view.legal.fold === 'boolean' && typeof view.legal.check === 'boolean'
    && isInt(view.legal.call, 0) && typeof view.legal.raise === 'boolean'
    && isInt(view.legal.min, 0) && isInt(view.legal.max, 0)
    && (!view.legal.raise || view.legal.min <= view.legal.max) && view.legal.call <= view.legal.max
    && typeof view.legal.allin === 'boolean' && view.actor === seat;
}

export function isValid(state) {
  if (!isRecord(state) || state.version !== 1 || !Array.isArray(state.players)
    || state.players.length < 2 || state.players.length > MAX_PLAYERS
    || !isInt(state.small, 1, 10_000) || !isInt(state.big, 2, 10_000) || state.small >= state.big
    || !isInt(state.hand, 1) || !isInt(state.button, 0, state.players.length - 1)
    || !STREETS.has(state.street) || !Array.isArray(state.board) || state.board.length > 5
    || !state.board.every(card) || !Array.isArray(state.deck) || !state.deck.every(card)
    || !Array.isArray(state._burned) || !state._burned.every(card) || !Array.isArray(state._actedAt)
    || state._actedAt.length !== state.players.length || !state._actedAt.every(n=>isInt(n,-1))
    || !isInt(state._lastRaise, 1) || !Array.isArray(state.log) || !state.log.every((line) => typeof line === 'string')
    || !isInt(state.pot, 0) || !isInt(state.currentBet, 0)) return false;
  if (state.sb !== null && !isInt(state.sb, 0, state.players.length - 1)) return false;
  if (state.bb !== null && !isInt(state.bb, 0, state.players.length - 1)) return false;
  if (state.actor !== null && !isInt(state.actor, 0, state.players.length - 1)) return false;
  const seen = new Set();
  for (const id of [...state.board, ...state.deck, ...state._burned]) {
    if (seen.has(id)) return false; seen.add(id);
  }
  let pot = 0;
  for (const player of state.players) {
    if (!(ownKeys(player, PLAYER_KEYS) || ownKeys(player, PLAYER_KEYS_WITH_OUTFIT))
      || !validProfile(player) || !isInt(player.stack, 0) || !isInt(player.bet, 0)
      || !isInt(player.total, 0) || player.bet > player.total || typeof player.folded !== 'boolean'
      || !Array.isArray(player.hole)
      || (player.hole.length !== 2 && !(player.hole.length === 0 && player.stack === 0))
      || !player.hole.every(card) || typeof player.last !== 'string' || typeof player.revealed !== 'boolean'
      || (player.folded && player.revealed)) return false;
    for (const id of player.hole) { if (seen.has(id)) return false; seen.add(id); }
    pot += player.total;
  }
  if (seen.size!==52 || state.players.some(p=>p.revealed&&state.street!=='result'))return false;
  if (state.street !== 'result' && (pot !== state.pot || state.actor === null
    || state.players[state.actor].folded || !state.players[state.actor].stack)) return false;
  if (state.street === 'result') {
    if (state.actor !== null || !isRecord(state.result) || typeof state.result.uncontested !== 'boolean'
      || !Array.isArray(state.result.awards) || !isInt(state.result.pot, 0)
      || (state.result.champion !== null && !isInt(state.result.champion, 0, state.players.length - 1))
      || typeof state.result.mucked !== 'boolean' || state.currentBet !== 0 || state.pot !== 0
      || (state.result.uncontested ? state.board.length > 5 : state.board.length !== 5)) return false;
    if (state.result.uncontested && state.result.awards.length !== 1) return false;
    let awarded = 0;
    for (const award of state.result.awards) {
      if (!ownKeys(award, ['seat', 'amount', 'rank'])
        || !isInt(award.seat, 0, state.players.length - 1)
        || !isInt(award.amount, 1) || typeof award.rank !== 'string') return false;
      awarded += award.amount;
    }
    if (awarded !== state.result.pot) return false;
  } else if (state.result !== null) return false;
  return true;
}
