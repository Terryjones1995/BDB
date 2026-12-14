// Crown Tide's small, deterministic rules engine.  The board uses axial hex
// coordinates; the public island id is the island's position in ISLANDS.

export const GOAL = 7;
export const LIMIT = 16;
export const CAP = 12;

const DIRECTIONS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const PLAYERS = [0, 1, 2];
const DIFFICULTIES = new Set(['easy', 'normal', 'hard']);

const NAMES = [
  'Aster', 'Brine', 'Cinder', 'Dusk', 'Ember', 'Fathom', 'Gale',
  'Harbor', 'Islet', 'Kelp', 'Lumen', 'Morrow', 'Nacre', 'Oriel',
  'Pearl', 'Quill', 'Reef', 'Solace', 'Tide',
];

const coordinates = [];
for (let r = -2; r <= 2; r += 1) {
  for (let q = Math.max(-2, -r - 2); q <= Math.min(2, -r + 2); q += 1) {
    coordinates.push([q, r]);
  }
}

const idAt = new Map(coordinates.map(([q, r], id) => [`${q},${r}`, id]));

export const ISLANDS = coordinates.map(([q, r], id) => ({
  name: NAMES[id],
  q,
  r,
  beacon: [4, 10, 13].includes(id),
  neighbors: DIRECTIONS
    .map(([dq, dr]) => idAt.get(`${q + dq},${r + dr}`))
    .filter((neighbor) => neighbor !== undefined),
}));

const BEACONS = ISLANDS.map((island, id) => island.beacon ? id : -1).filter((id) => id >= 0);
const STARTS = {
  0: [7, 3, 12],
  1: [2, 1, 6],
  2: [18, 15, 17],
};

function cloneState(state) {
  return {
    ...state,
    islands: state.islands.map((island) => ({ ...island })),
    crowns: [...state.crowns],
  };
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isIntegerIn(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

const TERMINAL_REASONS = new Set([
  'last captain standing', 'seven crowns', 'round limit tiebreak',
  'round limit draw', 'all captains eliminated',
]);

function ownerCount(state, owner) {
  return state.islands.reduce((total, island) => total + (island.owner === owner ? 1 : 0), 0);
}

function shipsFor(state, owner) {
  return state.islands.reduce((total, island) => total + (island.owner === owner ? island.ships : 0), 0);
}

function alivePlayers(state) {
  return PLAYERS.filter((player) => ownerCount(state, player) > 0);
}

function countBeacons(state, owner) {
  return BEACONS.reduce((total, id) => total + (state.islands[id].owner === owner ? 1 : 0), 0);
}

function supportFor(state, from, to, owner) {
  return Math.min(2, ISLANDS[to].neighbors
    .filter((neighbor) => neighbor !== from && state.islands[neighbor].owner === owner)
    .length);
}

function currentTurnIsPlayable(state) {
  return state.winner === null && ownerCount(state, state.turn) > 0;
}

function actionResult(kind, from, to, amount, support, remaining) {
  return { kind, from, to, amount, support, remaining };
}

function nextLivingPlayer(state) {
  for (let offset = 1; offset <= PLAYERS.length; offset += 1) {
    const candidate = (state.turn + offset) % PLAYERS.length;
    if (ownerCount(state, candidate) > 0) return candidate;
  }
  return null;
}

function winnerByTiebreak(state) {
  const alive = alivePlayers(state);
  if (alive.length === 0) return -1;
  const ranking = (player) => [state.crowns[player], ownerCount(state, player), shipsFor(state, player)];
  const sorted = [...alive].sort((a, b) => {
    const left = ranking(b);
    const right = ranking(a);
    return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
  });
  const best = ranking(sorted[0]);
  const tied = sorted.filter((player) => ranking(player).every((value, index) => value === best[index]));
  return tied.length > 1 ? -1 : sorted[0];
}

function finish(state, winner, reason) {
  state.winner = winner;
  state.reason = reason;
  state.orders = 0;
  return state;
}

function finishIfLastCaptain(state) {
  const alive = alivePlayers(state);
  if (alive.length === 1) return finish(state, alive[0], 'last captain standing');
  if (alive.length === 0) return finish(state, -1, 'all captains eliminated');
  return state;
}

function scoreBeaconsFor(state, owner) {
  const score = countBeacons(state, owner);
  if (score > 0) state.crowns[owner] += score;
  return score;
}

function finishRoundLimit(state) {
  // The last turn's beacon holdings score as well, so round-limit games do
  // not advantage the captain whose turn happened to be last.
  PLAYERS.forEach((owner) => scoreBeaconsFor(state, owner));
  const winner = winnerByTiebreak(state);
  return finish(state, winner, winner === -1 ? 'round limit draw' : 'round limit tiebreak');
}

function advanceTurn(state) {
  const standing = finishIfLastCaptain(state);
  if (standing.winner !== null) return standing;
  const next = nextLivingPlayer(state);
  if (next === null) return finish(state, -1, 'all captains eliminated');

  const wrapped = next < state.turn;
  const nextRound = state.round + (wrapped ? 1 : 0);
  if (nextRound > LIMIT) return finishRoundLimit(state);

  state.turn = next;
  state.round = nextRound;
  state.orders = 3;
  state.recruited = false;
  scoreBeaconsFor(state, next);
  if (state.crowns[next] >= GOAL) return finish(state, next, 'seven crowns');
  return finishIfLastCaptain(state);
}

function normaliseSeed(seed) {
  if (!Number.isSafeInteger(seed)) return null;
  return seed;
}

export function newGame(seed = Date.now(), difficulty = 'normal') {
  const safeSeed = normaliseSeed(seed);
  if (safeSeed === null || !DIFFICULTIES.has(difficulty)) return null;

  const islands = ISLANDS.map(() => ({ owner: -1, ships: 2 }));
  PLAYERS.forEach((owner) => STARTS[owner].forEach((id) => {
    islands[id] = { owner, ships: 3 };
  }));
  return {
    islands,
    turn: 0,
    round: 1,
    orders: 3,
    recruited: false,
    crowns: [0, 0, 0],
    winner: null,
    reason: null,
    seed: safeSeed,
    difficulty,
  };
}

export function isValid(state) {
  try {
    if (!isObject(state) || !Array.isArray(state.islands) || state.islands.length !== ISLANDS.length) return false;
    if (!isIntegerIn(state.turn, 0, 2) || !isIntegerIn(state.round, 1, LIMIT)
      || !isIntegerIn(state.orders, 0, 3) || typeof state.recruited !== 'boolean') return false;
    if (!Array.isArray(state.crowns) || state.crowns.length !== 3
      || state.crowns.some((crown) => !isIntegerIn(crown, 0, LIMIT))) return false;
    if (!isObject(state) || !Number.isSafeInteger(state.seed) || !DIFFICULTIES.has(state.difficulty)) return false;
    if (!(state.winner === null || isIntegerIn(state.winner, -1, 2))) return false;
    if (!(state.reason === null || (typeof state.reason === 'string' && TERMINAL_REASONS.has(state.reason)))) return false;
    if (state.islands.some((island) => !isObject(island)
      || !isIntegerIn(island.owner, -1, 2)
      || !isIntegerIn(island.ships, 1, CAP))) return false;
    if (state.winner === null) {
      if (state.reason !== null || state.orders === 0 || ownerCount(state, state.turn) === 0) return false;
    } else {
      if (state.reason === null || state.orders !== 0) return false;
      if (state.winner >= 0 && ownerCount(state, state.winner) === 0) return false;
      if (state.winner === -1 && state.reason !== 'round limit draw' && state.reason !== 'all captains eliminated') return false;
      if (state.reason === 'seven crowns' && (state.winner < 0 || state.crowns[state.winner] < GOAL)) return false;
      if (state.reason === 'last captain standing' && (state.winner < 0 || alivePlayers(state).length !== 1)) return false;
      if ((state.reason === 'round limit tiebreak' || state.reason === 'round limit draw') && state.round !== LIMIT) return false;
      if (state.reason === 'all captains eliminated' && alivePlayers(state).length !== 0) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function preview(state, action) {
  if (!isValid(state) || !currentTurnIsPlayable(state) || !isObject(action) || typeof action.type !== 'string') return null;
  const owner = state.turn;

  if (action.type === 'end') return actionResult('end', null, null, 0, 0, null);

  if (action.type === 'recruit') {
    const { to } = action;
    if (!isIntegerIn(to, 0, ISLANDS.length - 1)) return null;
    const island = state.islands[to];
    if (state.recruited || island.owner !== owner || island.ships >= CAP) return null;
    const amount = Math.min(3, CAP - island.ships);
    return actionResult('recruit', null, to, amount, 0, island.ships + amount);
  }

  if (action.type !== 'sail') return null;
  const { from, to, amount } = action;
  if (!isIntegerIn(from, 0, ISLANDS.length - 1)
    || !isIntegerIn(to, 0, ISLANDS.length - 1)
    || from === to || !Number.isInteger(amount) || amount < 1) return null;
  const source = state.islands[from];
  const destination = state.islands[to];
  if (source.owner !== owner || source.ships - amount < 1 || !ISLANDS[from].neighbors.includes(to)) return null;

  if (destination.owner === owner) {
    if (destination.ships + amount > CAP) return null;
    return actionResult('move', from, to, amount, 0, destination.ships + amount);
  }

  const support = supportFor(state, from, to, owner);
  const force = amount + support;
  if (force > destination.ships) {
    const losses = Math.max(0, destination.ships - support);
    return actionResult('capture', from, to, amount, support, Math.max(1, amount - losses));
  }
  const remaining = Math.max(1, destination.ships - force);
  if (remaining === destination.ships) return null;
  return actionResult('raid', from, to, amount, support, remaining);
}

function advanceIfNeeded(state) {
  if (state.orders === 0) return advanceTurn(state);
  return state;
}

export function play(state, action) {
  const result = preview(state, action);
  if (result === null) return null;
  const next = cloneState(state);

  if (result.kind === 'end') {
    next.orders = 0;
    return advanceTurn(next);
  }

  if (result.kind === 'recruit') {
    next.islands[result.to].ships = result.remaining;
    next.recruited = true;
  } else {
    next.islands[result.from].ships -= result.amount;
    if (result.kind === 'capture') {
      next.islands[result.to] = { owner: next.turn, ships: result.remaining };
    } else if (result.kind === 'move') {
      next.islands[result.to].ships = result.remaining;
    } else {
      next.islands[result.to].ships = result.remaining;
    }
  }
  next.orders -= 1;
  if (finishIfLastCaptain(next).winner !== null) return next;
  return advanceIfNeeded(next);
}

function mix(value) {
  let x = value >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x45d9f3b);
  x ^= x >>> 16;
  x = Math.imul(x, 0x45d9f3b);
  x ^= x >>> 16;
  return x >>> 0;
}

function stateRandom(state, salt = 0) {
  let value = mix((state.seed >>> 0) ^ Math.imul(state.round, 0x9e3779b9) ^ Math.imul(state.turn + 1, 0x85ebca6b) ^ salt);
  state.islands.forEach((island, id) => {
    value = mix(value ^ Math.imul((island.owner + 2) * 17 + island.ships, id + 1));
  });
  return value >>> 0;
}

function legalActions(state) {
  const actions = [];
  for (let to = 0; to < ISLANDS.length; to += 1) {
    if (preview(state, { type: 'recruit', to })) actions.push({ type: 'recruit', to });
  }
  const owner = state.turn;
  state.islands.forEach((island, from) => {
    if (island.owner !== owner || island.ships < 2) return;
    ISLANDS[from].neighbors.forEach((to) => {
      for (let amount = 1; amount < island.ships; amount += 1) {
        const action = { type: 'sail', from, to, amount };
        if (preview(state, action)) actions.push(action);
      }
    });
  });
  actions.push({ type: 'end' });
  return actions;
}

function actionScore(state, action, result, difficulty) {
  if (result.kind === 'end') return difficulty === 'easy' ? -1 : -12;
  const actor = state.turn;
  const target = result.to === null ? null : state.islands[result.to];
  const beaconBonus = result.to !== null && ISLANDS[result.to].beacon ? 24 : 0;
  const pressure = result.to === null ? 0 : ISLANDS[result.to].neighbors
    .filter((neighbor) => state.islands[neighbor].owner >= 0 && state.islands[neighbor].owner !== actor)
    .length;
  if (result.kind === 'recruit') {
    return 6 + beaconBonus + pressure * 4 + (target.ships <= 3 ? 2 : 0)
      + (difficulty === 'hard' ? pressure * 3 : 0);
  }
  if (result.kind === 'capture') {
    return 36 + beaconBonus + (target.owner === -1 ? 2 : 7) + result.remaining + result.support * 2
      + (difficulty === 'hard' ? CAP - result.amount : 0);
  }
  if (result.kind === 'raid') {
    return 8 + beaconBonus + (target.ships - result.remaining) * 4 + result.support
      + (difficulty === 'hard' && ISLANDS[result.to].beacon ? 8 : 0);
  }
  const sourceAfter = state.islands[action.from].ships - action.amount;
  const threatened = pressure > 0;
  const beaconHoldBonus = ISLANDS[result.to].beacon ? (difficulty === 'hard' ? 20 : 8) : 0;
  const defensive = (ISLANDS[result.to].beacon ? 22 : 0) + beaconHoldBonus
    + (threatened ? 7 + pressure * 4 : 0)
    + (target.ships <= 4 ? 5 : 0);
  const exposed = sourceAfter === 1 ? 8 : 0;
  const quietMovePenalty = !ISLANDS[result.to].beacon && !threatened ? 10 : 0;
  return 1 + defensive + Math.min(3, sourceAfter) - exposed - quietMovePenalty
    + (difficulty === 'hard' && threatened ? 6 : 0);
}

export function chooseAction(state) {
  if (!isValid(state) || !currentTurnIsPlayable(state)) return null;
  const actions = legalActions(state);
  if (actions.length === 0) return { type: 'end' };
  const difficulty = state.difficulty;
  const random = stateRandom(state);

  if (difficulty === 'easy') {
    const usable = actions.filter((action) => action.type !== 'end');
    if (usable.length > 0) return usable[random % usable.length];
    return { type: 'end' };
  }

  let best = actions[actions.length - 1];
  let bestScore = Number.NEGATIVE_INFINITY;
  actions.forEach((action, index) => {
    const result = preview(state, action);
    const tieBreak = ((random + index * 2654435761) >>> 0) / 0xffffffff / 100;
    const score = actionScore(state, action, result, difficulty) + tieBreak;
    if (score > bestScore) {
      best = action;
      bestScore = score;
    }
  });
  return best;
}
