import { COUNTRIES, REGIONS } from './atlas.mjs';

const SEATS = [0, 1, 2];
const DIFFICULTIES = new Set(['easy', 'normal', 'hard']);
const PHASES = new Set(['deploy', 'attack', 'occupy', 'fortify', 'over']);
const MAX_TROOPS = 1_000_000;

const countryCount = COUNTRIES.length;
const countryIds = COUNTRIES.map((country, id) => country.id === id ? id : -1);

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function integer(value, min, max = Number.MAX_SAFE_INTEGER) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function exactKeys(value, keys) {
  if (!record(value)) return false;
  return Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value,key));
}

function seeded(seed) {
  let value = (seed >>> 0) || 0x9e3779b9;
  return () => {
    value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
    value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
    value ^= value >>> 16;
    return (value >>> 0) / 4294967296;
  };
}

function hashState(state) {
  let hash = (state.seed >>> 0) ^ Math.imul(state.round, 0x9e3779b1) ^ (state.turn * 0x85ebca6b);
  hash ^= state.phase.length * 0xc2b2ae35;
  for (const country of state.countries) {
    hash = Math.imul(hash ^ country.owner, 0x45d9f3b);
    hash = Math.imul(hash ^ country.troops, 0x45d9f3b);
  }
  hash ^= state.reserve + state.medals.reduce((sum, medal) => sum * 3 + medal, 0);
  return hash >>> 0;
}

function ownerCount(state, owner) {
  return state.countries.reduce((total, country) => total + (country.owner === owner ? 1 : 0), 0);
}

function income(state, owner) {
  const countries = ownerCount(state, owner);
  let total = Math.max(3, Math.floor(countries / 4));
  for (const region of REGIONS) {
    if (region.members.every((id) => state.countries[id]?.owner === owner)) total += region.bonus;
  }
  return total;
}

function cloneState(state) {
  return {
    ...state,
    countries: state.countries.map((country) => ({ ...country })),
    medals: [...state.medals],
    pending: [...state.pending],
    occupation: state.occupation ? { ...state.occupation } : null,
    lastBattle: state.lastBattle ? {
      ...state.lastBattle,
      attack: [...state.lastBattle.attack],
      defense: [...state.lastBattle.defense],
    } : null,
  };
}

function shuffle(ids, random) {
  const result = [...ids];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function openedRegions(owners) {
  return REGIONS.reduce((count, region) => count + (region.members.length > 0
    && region.members.every((id) => owners[id] === owners[region.members[0]]) ? 1 : 0), 0);
}

function deal(seed) {
  const random = seeded(seed);
  let best = null;
  // A handful of deterministic deals keeps a whole region from being handed
  // to one seat while retaining an exactly even 16-country split.
  for (let attempt = 0; attempt < 48; attempt += 1) {
    const order = shuffle(countryIds, random);
    const owners = order.map((id, position) => {
      const seat = Math.floor(position / 16);
      return { id, owner: seat };
    });
    const ownerById = Array(countryCount);
    for (const entry of owners) ownerById[entry.id] = entry.owner;
    const score = openedRegions(ownerById);
    if (best === null || score < best.score) best = { ownerById, score };
    if (score === 0) break;
  }
  const troopsRandom = seeded((seed ^ 0xa5a5a5a5) >>> 0);
  const bonusById = Array(countryCount).fill(0);
  for (const owner of SEATS) {
    const owned = countryIds.filter((id) => best.ownerById[id] === owner);
    shuffle(owned, troopsRandom).slice(0, 8).forEach((id) => { bonusById[id] = 1; });
  }
  return best.ownerById.map((owner, id) => ({ owner, troops: 2 + bonusById[id] }));
}

function validCountryAtlas() {
  return countryCount === 48 && COUNTRIES.every((country, id) => record(country)
    && country.id === id && typeof country.code === 'string' && typeof country.name === 'string'
    && integer(country.region, 0, REGIONS.length - 1) && Array.isArray(country.neighbors)
    && country.neighbors.every((neighbor) => integer(neighbor, 0, countryCount - 1)))
    && REGIONS.length === 6 && REGIONS.every((region) => record(region)
      && typeof region.name === 'string' && integer(region.bonus, 0, MAX_TROOPS)
      && Array.isArray(region.members) && region.members.length > 0
      && region.members.every((id) => integer(id, 0, countryCount - 1)));
}

function alive(state, seat) {
  return ownerCount(state, seat) > 0;
}

function allOwned(state, seat) {
  return ownerCount(state, seat) === countryCount;
}

function nextSeat(state) {
  for (let offset = 1; offset <= SEATS.length; offset += 1) {
    const seat = (state.turn + offset) % SEATS.length;
    if (alive(state, seat)) return seat;
  }
  return null;
}

function advanceTurn(state) {
  const current = state.turn;
  if (state.conquered) {
    state.medals[current] += 1;
    if (state.medals[current] >= 3) {
      state.medals[current] -= 3;
      state.pending[current] += 4;
    }
  }
  const next = nextSeat(state);
  if (next === null) {
    state.phase = 'over';
    state.winner = current;
    state.reserve = 0;
    return state;
  }
  if (next < current) state.round += 1;
  state.turn = next;
  state.phase = 'deploy';
  state.conquered = false;
  state.occupation = null;
  state.reserve = income(state, next) + state.pending[next];
  state.pending[next] = 0;
  return state;
}

function finishIfWon(state) {
  if (!allOwned(state, state.turn)) return false;
  state.phase = 'over';
  state.winner = state.turn;
  state.reserve = 0;
  state.occupation = null;
  return true;
}

function reachableFrom(state, from) {
  if (!integer(from, 0, countryCount - 1) || state.countries[from].owner !== state.turn) return [];
  const visited = new Set([from]);
  const queue = [from];
  while (queue.length) {
    const id = queue.shift();
    for (const neighbor of COUNTRIES[id].neighbors) {
      if (!visited.has(neighbor) && state.countries[neighbor].owner === state.turn) {
        visited.add(neighbor);
        queue.push(neighbor);
      }
    }
  }
  visited.delete(from);
  return [...visited].sort((a, b) => a - b);
}

function legalShape(action, type, keys) {
  return exactKeys(action, keys) && action.type === type;
}

function validAttackCore(state, action) {
  if (!record(action) || action.type !== 'attack') return false;
  const { from, to, dice } = action;
  if (!integer(from, 0, countryCount - 1) || !integer(to, 0, countryCount - 1)
    || from === to || !integer(dice, 1, 3)) return false;
  const source = state.countries[from];
  const target = state.countries[to];
  return state.phase === 'attack' && source.owner === state.turn && target.owner !== state.turn
    && COUNTRIES[from].neighbors.includes(to) && dice <= source.troops - 1;
}

function validAttackIntent(state, action) {
  return legalShape(action, 'attack', ['type', 'from', 'to', 'dice']) && validAttackCore(state, action);
}

function validBattleRoll(state, action) {
  if (!validAttackCore(state, action) || !legalShape(action, 'attack', ['type', 'from', 'to', 'dice', 'roll'])) return false;
  const defenseDice = Math.min(2, state.countries[action.to].troops);
  const validDice = (dice, count) => Array.isArray(dice) && dice.length === count
    && dice.every((value) => integer(value, 1, 6))
    && dice.every((value, index) => index === 0 || dice[index - 1] >= value);
  return record(action.roll) && exactKeys(action.roll, ['attack', 'defense'])
    && validDice(action.roll.attack, action.dice) && validDice(action.roll.defense, defenseDice);
}

function validOccupation(state, action) {
  if (!legalShape(action, 'occupy', ['type', 'amount']) || state.phase !== 'occupy') return false;
  return integer(action.amount, state.occupation.min, state.occupation.max);
}

function validIntentForPhase(state, action) {
  if (!record(action) || typeof action.type !== 'string' || state.winner !== null) return false;
  if (state.phase === 'deploy') {
    return legalShape(action, 'deploy', ['type', 'to', 'amount'])
      && integer(action.to, 0, countryCount - 1) && integer(action.amount, 1, state.reserve)
      && state.countries[action.to].owner === state.turn;
  }
  if (state.phase === 'attack') {
    if (legalShape(action, 'fortify', ['type'])) return true;
    return validAttackIntent(state, action);
  }
  if (state.phase === 'occupy') return validOccupation(state, action);
  if (state.phase === 'fortify') {
    if (legalShape(action, 'end', ['type'])) return true;
    if (!legalShape(action, 'move', ['type', 'from', 'to', 'amount'])) return false;
    const { from, to, amount } = action;
    return integer(from, 0, countryCount - 1) && integer(to, 0, countryCount - 1)
      && from !== to && integer(amount, 1) && state.countries[from].owner === state.turn
      && state.countries[from].troops - amount >= 1 && state.countries[to].owner === state.turn
      && reachableFrom(state, from).includes(to);
  }
  return false;
}

export function newGame(seed = Date.now(), difficulty = 'normal') {
  if (!validCountryAtlas() || !Number.isSafeInteger(seed) || !DIFFICULTIES.has(difficulty)) return null;
  const countries = deal(seed);
  const state = {
    seed,
    difficulty,
    turn: 0,
    round: 1,
    phase: 'deploy',
    countries,
    reserve: 0,
    medals: [0, 0, 0],
    conquered: false,
    occupation: null,
    winner: null,
    lastBattle: null,
    pending: [0, 0, 0],
  };
  state.reserve = income(state, 0);
  return state;
}

function validBattle(battle) {
  if (!record(battle) || !exactKeys(battle, ['from', 'to', 'attack', 'defense', 'attackerLoss', 'defenderLoss', 'captured'])) return false;
  const validRoll = (roll) => Array.isArray(roll) && roll.length > 0
    && roll.every((value) => integer(value, 1, 6)) && roll.every((value, index) => index === 0 || roll[index - 1] >= value);
  return integer(battle.from, 0, countryCount - 1) && integer(battle.to, 0, countryCount - 1)
    && Array.isArray(battle.attack) && battle.attack.length >= 1 && battle.attack.length <= 3
    && Array.isArray(battle.defense) && battle.defense.length >= 1 && battle.defense.length <= 2
    && validRoll(battle.attack) && validRoll(battle.defense)
    && integer(battle.attackerLoss, 0, battle.attack.length)
    && integer(battle.defenderLoss, 0, battle.defense.length)
    && battle.attackerLoss + battle.defenderLoss === Math.min(battle.attack.length, battle.defense.length)
    && typeof battle.captured === 'boolean';
}

export function isValid(state) {
  try {
    if (!validCountryAtlas() || !record(state) || !Number.isSafeInteger(state.seed)
      || !DIFFICULTIES.has(state.difficulty) || !integer(state.turn, 0, 2)
      || !integer(state.round, 1) || !PHASES.has(state.phase)
      || !Array.isArray(state.countries) || state.countries.length !== countryCount
      || state.countries.some((country, id) => !record(country) || !exactKeys(country, ['owner', 'troops'])
        || !integer(country.owner, 0, 2)
        || !integer(country.troops, state.phase === 'occupy' && state.occupation?.to === id ? 0 : 1, MAX_TROOPS))
      || !integer(state.reserve, 0, MAX_TROOPS) || !Array.isArray(state.medals) || state.medals.length !== 3
      || state.medals.some((medal) => !integer(medal, 0, 2)) || !Array.isArray(state.pending) || state.pending.length !== 3
      || state.pending.some((bonus) => !integer(bonus, 0, MAX_TROOPS)) || typeof state.conquered !== 'boolean'
      || !(state.winner === null || integer(state.winner, 0, 2)) || (state.lastBattle !== null && !validBattle(state.lastBattle))) return false;
    if (state.phase === 'over') {
      if (state.winner === null || !allOwned(state, state.winner) || state.reserve !== 0 || state.occupation !== null) return false;
    } else if (state.winner !== null || !alive(state, state.turn)) return false;
    if (state.phase === 'occupy') {
      if (!record(state.occupation) || !exactKeys(state.occupation, ['from', 'to', 'min', 'max'])
        || !integer(state.occupation.from, 0, countryCount - 1)
        || !integer(state.occupation.to, 0, countryCount - 1)
        || !integer(state.occupation.min, 1, MAX_TROOPS) || !integer(state.occupation.max, state.occupation.min, MAX_TROOPS)
        || state.occupation.from === state.occupation.to
        || state.occupation.max !== state.countries[state.occupation.from].troops - 1
        || state.countries[state.occupation.from].owner !== state.turn
        || state.countries[state.occupation.to].owner !== state.turn
        || state.countries[state.occupation.to].troops !== 0
        || !COUNTRIES[state.occupation.from].neighbors.includes(state.occupation.to)) return false;
    } else if (state.occupation !== null) return false;
    if ((state.phase === 'deploy') !== (state.reserve > 0)) return false;
    return true;
  } catch {
    return false;
  }
}

export function reachable(state, from) {
  return isValid(state) ? reachableFrom(state, from) : [];
}

export function validOrder(state, action) {
  if (!isValid(state) || !validIntentForPhase(state, action)) return false;
  // An intent never carries an authoritative result. This also rejects a
  // roll property set to undefined or null by an untrusted client.
  return !(action.type === 'attack' && 'roll' in action);
}

function roll(random) {
  const value = Number(random());
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(6, Math.floor(value * 6) + 1));
}

export function resolveOrder(state, action, random = Math.random) {
  if (typeof random !== 'function' || !validOrder(state, action)) return null;
  if (action.type !== 'attack') return { ...action };
  const defenseCount = Math.min(2, state.countries[action.to].troops);
  const attack = Array.from({ length: action.dice }, () => roll(random)).sort((a, b) => b - a);
  const defense = Array.from({ length: defenseCount }, () => roll(random)).sort((a, b) => b - a);
  return { ...action, roll: { attack, defense } };
}

function battleOutcome(action) {
  let attackerLoss = 0;
  let defenderLoss = 0;
  const pairs = Math.min(action.roll.attack.length, action.roll.defense.length);
  for (let index = 0; index < pairs; index += 1) {
    if (action.roll.attack[index] > action.roll.defense[index]) defenderLoss += 1;
    else attackerLoss += 1;
  }
  return { attackerLoss, defenderLoss };
}

function battleDistribution(attackDice, defenseDice) {
  const distribution = { attackerLoss: 0, defenderLoss: 0, captureOne: 0, captureTwo: 0, total: 0 };
  const attack = [];
  const defense = [];
  const walk = (left) => {
    if (left === 0) {
      const result = battleOutcome({ roll: {
        attack: [...attack].sort((a, b) => b - a),
        defense: [...defense].sort((a, b) => b - a),
      } });
      distribution.attackerLoss += result.attackerLoss;
      distribution.defenderLoss += result.defenderLoss;
      if (result.defenderLoss >= 1) distribution.captureOne += 1;
      if (result.defenderLoss >= 2) distribution.captureTwo += 1;
      distribution.total += 1;
      return;
    }
    const target = attack.length < attackDice ? attack : defense;
    for (let value = 1; value <= 6; value += 1) {
      target.push(value);
      walk(left - 1);
      target.pop();
    }
  };
  walk(attackDice + defenseDice);
  return distribution;
}

const BATTLE_TABLE = new Map();
for (let attackDice = 1; attackDice <= 3; attackDice += 1) {
  for (let defenseDice = 1; defenseDice <= 2; defenseDice += 1) {
    BATTLE_TABLE.set(`${attackDice}:${defenseDice}`, battleDistribution(attackDice, defenseDice));
  }
}

export function play(state, action) {
  if (!isValid(state) || !record(action) || state.winner !== null) return null;
  if (action.type === 'attack') {
    if (!validBattleRoll(state, action)) return null;
  } else if (!validIntentForPhase(state, action)) return null;
  const next = cloneState(state);

  if (action.type === 'deploy') {
    next.countries[action.to].troops += action.amount;
    next.reserve -= action.amount;
    if (next.reserve === 0) next.phase = 'attack';
    return next;
  }
  if (action.type === 'fortify') {
    next.phase = 'fortify';
    return next;
  }
  if (action.type === 'occupy') {
    const { from, to } = next.occupation;
    next.countries[from].troops -= action.amount;
    next.countries[to].troops = action.amount;
    next.occupation = null;
    next.phase = 'attack';
    finishIfWon(next);
    return next;
  }
  if (action.type === 'move') {
    next.countries[action.from].troops -= action.amount;
    next.countries[action.to].troops += action.amount;
    return advanceTurn(next);
  }
  if (action.type === 'end') return advanceTurn(next);

  const result = battleOutcome(action);
  const source = next.countries[action.from];
  const target = next.countries[action.to];
  source.troops -= result.attackerLoss;
  target.troops -= result.defenderLoss;
  const captured = target.troops <= 0;
  next.lastBattle = {
    from: action.from,
    to: action.to,
    attack: [...action.roll.attack],
    defense: [...action.roll.defense],
    attackerLoss: result.attackerLoss,
    defenderLoss: result.defenderLoss,
    captured,
  };
  if (!captured) return next;
  target.owner = next.turn;
  target.troops = 0;
  next.conquered = true;
  const max = source.troops - 1;
  next.occupation = { from: action.from, to: action.to, min: action.dice, max };
  next.phase = 'occupy';
  return next;
}

function borderTargets(state, from) {
  return COUNTRIES[from].neighbors.filter((to) => state.countries[to].owner !== state.turn);
}

function frontValue(state, id) {
  const enemies = borderTargets(state, id);
  const enemyTroops = enemies.reduce((sum, to) => sum + state.countries[to].troops, 0);
  return enemies.length * 8 + enemyTroops * .35 - state.countries[id].troops * .15;
}

function regionValue(state, id, owner = state.turn) {
  const region = REGIONS.find((candidate) => candidate.members.includes(id));
  if (!region) return 0;
  const own = region.members.filter((member) => state.countries[member].owner === owner).length;
  return own === region.members.length - 1 ? region.bonus * 1.5 : own * .1;
}

function attackValue(state, from, to, dice, hard) {
  const target = state.countries[to];
  const source = state.countries[from];
  const region = REGIONS.find((candidate) => candidate.members.includes(to));
  const breaksRegion = region && region.members.every((id) => state.countries[id].owner === target.owner) ? 2 : 0;
  const completesRegion = region && region.members.every((id) => id === to || state.countries[id].owner === state.turn)
    ? region.bonus * 1.8 : 0;
  const force = source.troops / Math.max(1, target.troops);
  const pressure = (force >= 1.8 ? 1.2 : force >= 1.25 ? .35 : -1.1);
  return expectedAttackScore(state, from, to, dice, hard) + breaksRegion + completesRegion + pressure;
}

function expectedAttackScore(state, from, to, dice, hard) {
  const targetTroops = state.countries[to].troops;
  const defenseDice = Math.min(2, targetTroops);
  const table = BATTLE_TABLE.get(`${dice}:${defenseDice}`);
  const expectedAttackerLoss = table.attackerLoss / table.total;
  const expectedDefenderLoss = table.defenderLoss / table.total;
  const captureProbability = targetTroops <= 1 ? table.captureOne / table.total
    : targetTroops === 2 ? table.captureTwo / table.total : 0;
  return expectedDefenderLoss - expectedAttackerLoss * .7
    + captureProbability * (hard ? 8 : 3);
}

function chooseDeploy(state, random) {
  const owned = state.countries.map((country, id) => ({ ...country, id }))
    .filter((country) => country.owner === state.turn);
  const scored = owned.map((country) => {
    const score = state.difficulty === 'easy'
      ? frontValue(state, country.id) + random() * 6
      : frontValue(state, country.id) + regionValue(state, country.id) + random() * (state.difficulty === 'normal' ? 1 : .2);
    return { country, score };
  }).sort((a, b) => b.score - a.score || a.country.id - b.country.id);
  return { type: 'deploy', to: scored[0].country.id, amount: Math.min(state.reserve, state.difficulty === 'easy' ? 1 : state.reserve) };
}

export function chooseAction(state) {
  if (!isValid(state) || state.phase === 'over') return null;
  const random = seeded(hashState(state));
  if (state.phase === 'deploy') return chooseDeploy(state, random);
  if (state.phase === 'occupy') {
    const amount = state.difficulty === 'easy' ? state.occupation.max
      : state.difficulty === 'hard' ? state.occupation.max
        : Math.floor((state.occupation.min + state.occupation.max) / 2);
    return { type: 'occupy', amount };
  }
  if (state.phase === 'fortify') {
    if (state.difficulty === 'easy' || random() < .25) return { type: 'end' };
    const candidates = [];
    for (let from = 0; from < countryCount; from += 1) {
      if (state.countries[from].owner !== state.turn || state.countries[from].troops < 2) continue;
      for (const to of reachableFrom(state, from)) {
        if (state.countries[to].troops < state.countries[from].troops) {
          const score = frontValue(state, to) - frontValue(state, from) + random() * .05;
          candidates.push({ from, to, score });
        }
      }
    }
    if (candidates.length === 0) return { type: 'end' };
    candidates.sort((a, b) => b.score - a.score || a.to - b.to);
    const choice = candidates[0];
    const amount = state.difficulty === 'hard' ? state.countries[choice.from].troops - 1
      : Math.max(1, Math.floor(state.countries[choice.from].troops / 2));
    return { type: 'move', from: choice.from, to: choice.to, amount };
  }
  if (state.phase === 'attack') {
    const candidates = [];
    for (let from = 0; from < countryCount; from += 1) {
      if (state.countries[from].owner !== state.turn || state.countries[from].troops < 2) continue;
      const maxDice = Math.min(3, state.countries[from].troops - 1);
      for (const to of borderTargets(state, from)) {
        const dice = maxDice;
        const score = attackValue(state, from, to, dice, state.difficulty === 'hard');
        candidates.push({ from, to, dice, score });
      }
    }
    if (candidates.length) {
      candidates.sort((a, b) => b.score - a.score || a.to - b.to || a.from - b.from);
      const best = candidates[0];
      const threshold = state.difficulty === 'easy' ? -1.2 : state.difficulty === 'hard' ? 0 : -.1;
      if (best.score > threshold || state.countries.length - ownerCount(state, state.turn) <= 3 || state.round > 18) {
        return { type: 'attack', from: best.from, to: best.to, dice: best.dice };
      }
    }
    return { type: 'fortify' };
  }
  return null;
}
