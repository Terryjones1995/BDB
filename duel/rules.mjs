import { CARDS, validDeck } from './cards.mjs';

const MAIN_COUNT = 20;
const EXTRA_COUNT = 4;
const STARTING_HAND = 5;
const FIELD_SIZE = 3;
const TRAP_SIZE = 2;
const LIFE = 24;
const MAIN_IDS = 40;
const FUSION_START = 40;
const FUSION_END = 47;
const ACTION_TYPES = new Set(['summon', 'stance', 'set', 'cast', 'fuse', 'battle', 'attack', 'react', 'pass', 'end']);

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const int = value => Number.isInteger(value);
const inRange = (value, min, max) => int(value) && value >= min && value <= max;
const card = id => (int(id) && id >= 0 && id < CARDS.length ? CARDS[id] : null);
const cardType = id => card(id)?.type;
const isMainId = id => int(id) && id >= 0 && id < MAIN_IDS;
const isFusionId = id => int(id) && id >= FUSION_START && id <= FUSION_END;
const plainObject = value => isObject(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

function copy(value) {
  return JSON.parse(JSON.stringify(value));
}

function hashSeed(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0x9e3779b9;
  const result = (Math.trunc(n) >>> 0);
  return result || 0x9e3779b9;
}

function random(state) {
  let x = state.rng >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rng = x >>> 0;
  return state.rng / 0x100000000;
}

function shuffle(values, state) {
  for (let i = values.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random(state) * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
}

function newPlayer(deck, state) {
  const main = deck.main.slice();
  shuffle(main, state);
  const hand = main.splice(0, STARTING_HAND);
  return {
    life: LIFE,
    deck: main,
    hand,
    extra: deck.extra.slice(),
    field: [null, null, null],
    traps: [null, null],
    grave: [],
    summoned: false,
    cast: false,
    fused: false,
  };
}

function log(state, message) {
  state.log.unshift(message);
  if (state.log.length > 40) state.log.length = 40;
}

function setWinner(state, winner, reason) {
  state.phase = 'over';
  state.winner = winner;
  state.reason = reason;
  state.pending = null;
  if (winner !== -1) {
    state.actor = winner;
    state.turn = winner;
  }
}

function damage(state, side, amount, reason = 'life') {
  if (state.phase === 'over' || amount <= 0) return;
  const player = state.players[side];
  player.life = Math.max(0, player.life - amount);
  if (player.life <= 0) setWinner(state, 1 - side, reason);
}

function heal(state, side, amount) {
  if (state.phase !== 'over') state.players[side].life += Math.max(0, amount);
}

function draw(state, side, count) {
  const player = state.players[side];
  for (let i = 0; i < count; i += 1) {
    if (player.deck.length === 0) {
      setWinner(state, 1 - side, 'deck');
      return false;
    }
    player.hand.push(player.deck.shift());
  }
  return true;
}

function faceUp(slot) {
  return slot !== null && slot.hidden === false;
}

function creatureSlot(player, index, faceupOnly = false) {
  if (!inRange(index, 0, FIELD_SIZE - 1)) return null;
  const slot = player.field[index];
  if (slot === null || !['creature', 'fusion'].includes(cardType(slot.id))) return null;
  if (faceupOnly && !faceUp(slot)) return null;
  return slot;
}

function makeSlot(id, stance, state) {
  const details = card(id);
  return {
    id,
    stance,
    hidden: stance === 'defense',
    atk: details.atk,
    def: details.def,
    attacked: false,
    summonedTurn: state.number,
    stanceChangedTurn: null,
    tempAtk: 0,
  };
}

function removeHand(player, index) {
  return player.hand.splice(index, 1)[0];
}

function returnCard(state, side, id) {
  if (isFusionId(id)) state.players[side].extra.push(id);
  else state.players[side].hand.push(id);
}

function destroy(state, side, index, byBattle = true) {
  if (state.phase === 'over') return null;
  const player = state.players[side];
  const slot = creatureSlot(player, index);
  if (!slot) return null;
  const id = slot.id;
  player.field[index] = null;
  player.grave.push(id);
  if (byBattle && card(id)?.effect === 'echo') draw(state, side, 1);
  return id;
}

function reveal(state, side, index) {
  const slot = creatureSlot(state.players[side], index);
  if (!slot || !slot.hidden) return;
  slot.hidden = false;
  if (card(slot.id)?.effect === 'ambush') damage(state, 1 - side, 2, 'ambush');
}

function triggerSummon(state, side, slot) {
  if (state.phase === 'over' || !slot || slot.hidden) return;
  const effect = card(slot.id)?.effect;
  if (effect === 'insight') draw(state, side, 1);
  else if (effect === 'mend') heal(state, side, 2);
  else if (effect === 'spark') damage(state, 1 - side, 1, 'spark');
}

function fieldCodes(state, side, includeHidden = false) {
  return state.players[side].field.flatMap((slot, index) => {
    if (!slot || (!includeHidden && !faceUp(slot)) || cardType(slot.id) !== 'creature') return [];
    return [`f${index}`];
  });
}

function handCreatureCodes(state, side) {
  return state.players[side].hand.flatMap((id, index) => cardType(id) === 'creature' ? [`h${index}`] : []);
}

function materialInfo(state, side, code) {
  if (typeof code !== 'string') return null;
  const prefix = code.slice(0, 1);
  const index = Number(code.slice(1));
  if (prefix === 'f' && inRange(index, 0, FIELD_SIZE - 1)) {
    const slot = creatureSlot(state.players[side], index, true);
    return slot ? { code, kind: 'field', index, id: slot.id, element: card(slot.id).element } : null;
  }
  if (prefix === 'h' && inRange(index, 0, state.players[side].hand.length - 1)) {
    const id = state.players[side].hand[index];
    return cardType(id) === 'creature' ? { code, kind: 'hand', index, id, element: card(id).element } : null;
  }
  return null;
}

function recipeMatches(fusionId, a, b) {
  const recipe = card(fusionId)?.recipe;
  if (!Array.isArray(recipe) || recipe.length !== 2) return false;
  return (recipe[0] === a.element && recipe[1] === b.element) || (recipe[0] === b.element && recipe[1] === a.element);
}

function targetOptions(state, spellId, side) {
  const effect = card(spellId)?.effect;
  if (effect === 'recall' && !state.players[side].grave.some(id => cardType(id) === 'creature')) return [];
  if (effect === 'surge' || effect === 'rally') return state.players[side].field.flatMap((slot, index) => slot && faceUp(slot) ? [index] : []);
  if (effect === 'gust') return state.players[1 - side].field.flatMap((slot, index) => slot && faceUp(slot) ? [index] : []);
  if (effect === 'eclipse') return state.players[1 - side].field.flatMap((slot, index) => slot && faceUp(slot) && slot.stance === 'attack' ? [index] : []);
  return [null];
}

function targetIndex(target) {
  if (target === null) return null;
  if (int(target)) return target;
  return NaN;
}

function legalMain(state) {
  const side = state.actor;
  const player = state.players[side];
  const actions = [];
  if (!player.summoned) {
    player.hand.forEach((id, hand) => {
      if (cardType(id) !== 'creature') return;
      player.field.forEach((slot, index) => {
        if (slot === null) {
          actions.push({ type: 'summon', hand, slot: index, stance: 'attack' });
          actions.push({ type: 'summon', hand, slot: index, stance: 'defense' });
        }
      });
    });
  }
  player.hand.forEach((id, hand) => {
    if (cardType(id) !== 'trap') return;
    player.traps.forEach((trap, slot) => {
      if (trap === null) actions.push({ type: 'set', hand, slot });
    });
  });
  if (!player.cast) {
    player.hand.forEach((id, hand) => {
      if (cardType(id) !== 'spell') return;
      for (const target of targetOptions(state, id, side)) actions.push({ type: 'cast', hand, target });
    });
  }
  if (!player.fused) {
    const materials = [...fieldCodes(state, side), ...handCreatureCodes(state, side)];
    player.extra.forEach(id => {
      if (!isFusionId(id)) return;
      for (let i = 0; i < materials.length; i += 1) {
        for (let j = i + 1; j < materials.length; j += 1) {
          const a = materialInfo(state, side, materials[i]);
          const b = materialInfo(state, side, materials[j]);
          if (!a || !b || (a.kind !== 'field' && b.kind !== 'field') || !recipeMatches(id, a, b)) continue;
          player.field.forEach((slot, destination) => {
            if (slot === null || (a.kind === 'field' && a.index === destination) || (b.kind === 'field' && b.index === destination)) {
              actions.push({ type: 'fuse', id, materials: [a.code, b.code], slot: destination });
            }
          });
        }
      }
    });
  }
  if (state.number > 1) actions.push({ type: 'battle' });
  player.field.forEach((slot, index) => {
    if (slot && slot.summonedTurn < state.number && slot.stanceChangedTurn !== state.number) actions.push({ type: 'stance', slot: index });
  });
  actions.push({ type: 'end' });
  return actions;
}

function legalBattle(state) {
  const side = state.actor;
  const player = state.players[side];
  const enemy = state.players[1 - side];
  const actions = [];
  player.field.forEach((slot, from) => {
    if (!slot || slot.hidden || slot.stance !== 'attack' || slot.attacked) return;
    const targets = enemy.field.some(Boolean) ? enemy.field.flatMap((target, to) => target ? [to] : []) : [null];
    targets.forEach(to => actions.push({ type: 'attack', from, to }));
  });
  actions.push({ type: 'end' });
  return actions;
}

export function legalActions(state) {
  return isValid(state) ? actionsFor(state) : [];
}

// All legal choices can be derived from the current player's visible information.
function actionsFor(state) {
  if (state.phase === 'over') return [];
  if (state.phase === 'main') return legalMain(state);
  if (state.phase === 'battle') return legalBattle(state);
  if (state.phase === 'response') {
    const actions = state.players[state.actor].traps.flatMap((trap, slot) => trap === null ? [] : [{ type: 'react', slot }]);
    actions.push({ type: 'pass' });
    return actions;
  }
  return [];
}

function equalAction(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function applySpell(state, side, id, target) {
  const effect = card(id)?.effect;
  const targetSide = effect === 'gust' || effect === 'eclipse' ? 1 - side : side;
  const targetIndexValue = targetIndex(target);
  if (effect === 'study') draw(state, side, 2);
  else if (effect === 'surge') {
    const slot = creatureSlot(state.players[side], targetIndexValue, true);
    if (slot) { slot.atk += 3; slot.tempAtk += 3; }
  } else if (effect === 'rally') {
    const slot = creatureSlot(state.players[side], targetIndexValue, true);
    if (slot) { slot.atk += 1; slot.def += 2; }
  } else if (effect === 'gust') {
    const slot = creatureSlot(state.players[targetSide], targetIndexValue, true);
    if (slot) { const bounced = slot.id; state.players[targetSide].field[targetIndexValue] = null; returnCard(state, targetSide, bounced); }
  } else if (effect === 'renew') heal(state, side, 5);
  else if (effect === 'ember') damage(state, 1 - side, 3, 'ember');
  else if (effect === 'eclipse') {
    const slot = creatureSlot(state.players[targetSide], targetIndexValue, true);
    if (slot && slot.stance === 'attack') slot.stance = 'defense';
  } else if (effect === 'recall') {
    const player = state.players[side];
    for (let i = player.grave.length - 1; i >= 0; i -= 1) {
      if (cardType(player.grave[i]) === 'creature') { player.hand.push(player.grave.splice(i, 1)[0]); break; }
    }
  }
}

function resolveAttack(state, attackerSide, from, to, response = {}) {
  state.pending = null;
  state.actor = attackerSide;
  state.phase = 'battle';
  const attacker = creatureSlot(state.players[attackerSide], from);
  if (!attacker || attacker.hidden || attacker.stance !== 'attack') return;
  if (response.returnAttacker) {
    const id = attacker.id;
    state.players[attackerSide].field[from] = null;
    returnCard(state, attackerSide, id);
    return;
  }
  if (response.cancel) {
    if (response.turnDefense && state.players[attackerSide].field[from]) {
      state.players[attackerSide].field[from].stance = 'defense';
      state.players[attackerSide].field[from].hidden = false;
    }
    return;
  }
  const defender = to === null ? null : creatureSlot(state.players[1 - attackerSide], to);
  if (defender?.hidden) reveal(state, 1 - attackerSide, to);
  if (state.phase === 'over') return;
  const power = Math.max(0, attacker.atk - (response.penalty ?? 0));
  // Damage belongs to the creature that won the comparison, including
  // when the creature was defending. Prism Wall protects its owner only.
  function hit(winner, source, amount) {
    if (amount <= 0 || (response.barrier && winner === attackerSide)) return;
    damage(state, 1 - winner, amount, 'battle');
    if (card(source.id).effect === 'drain') heal(state, winner, 2);
  }
  if (!defender) {
    hit(attackerSide, attacker, power);
    return;
  }
  if (defender.stance === 'attack') {
    if (power > defender.atk) {
      destroy(state, 1 - attackerSide, to);
      hit(attackerSide, attacker, power - defender.atk);
    } else if (power < defender.atk) {
      destroy(state, attackerSide, from);
      hit(1 - attackerSide, defender, defender.atk - power);
    } else {
      destroy(state, attackerSide, from);
      destroy(state, 1 - attackerSide, to);
    }
  } else if (power > defender.def) {
    destroy(state, 1 - attackerSide, to);
    if (card(attacker.id).effect === 'pierce') hit(attackerSide, attacker, power - defender.def);
  } else if (power < defender.def) {
    hit(1 - attackerSide, defender, defender.def - power);
  }
}

function applyTrapResponse(state, trapId, attackerSide) {
  const effect = card(trapId)?.effect;
  const response = {};
  if (effect === 'mist') response.cancel = true;
  else if (effect === 'mirror') { response.cancel = true; response.returnAttacker = true; }
  else if (effect === 'snare') response.penalty = 3;
  else if (effect === 'barrier') response.barrier = true;
  else if (effect === 'shock') damage(state, attackerSide, 3, 'shock');
  else if (effect === 'fountain') heal(state, 1 - attackerSide, 5);
  else if (effect === 'winter') { response.cancel = true; response.turnDefense = true; }
  else if (effect === 'inscribe') draw(state, 1 - attackerSide, 2);
  return response;
}

function endTurn(state) {
  const old = state.actor;
  for (const slot of state.players[old].field) {
    if (slot && slot.tempAtk) { slot.atk -= slot.tempAtk; slot.tempAtk = 0; }
  }
  const next = 1 - old;
  if (!draw(state, next, 1)) return;
  state.actor = next;
  state.turn = next;
  state.number += 1;
  state.phase = 'main';
  state.players[next].summoned = false;
  state.players[next].cast = false;
  state.players[next].fused = false;
  for (const slot of state.players[next].field) if (slot) slot.attacked = false;
  state.pending = null;
}

function perform(state, action) {
  const side = state.actor;
  const player = state.players[side];
  if (action.type === 'summon') {
    const id = removeHand(player, action.hand);
    player.field[action.slot] = makeSlot(id, action.stance, state);
    player.summoned = true;
    triggerSummon(state, side, player.field[action.slot]);
  } else if (action.type === 'set') {
    player.traps[action.slot] = removeHand(player, action.hand);
  } else if (action.type === 'cast') {
    const id = removeHand(player, action.hand);
    player.grave.push(id);
    player.cast = true;
    applySpell(state, side, id, action.target);
  } else if (action.type === 'fuse') {
    const mats = action.materials.map(code => materialInfo(state, side, code));
    const fieldIndices = mats.filter(material => material.kind === 'field').map(material => material.index).sort((a, b) => b - a);
    for (const index of fieldIndices) player.grave.push(player.field[index].id);
    for (const index of fieldIndices) player.field[index] = null;
    const handIndices = mats.filter(material => material.kind === 'hand').map(material => material.index).sort((a, b) => b - a);
    for (const index of handIndices) player.grave.push(removeHand(player, index));
    player.extra.splice(player.extra.indexOf(action.id), 1);
    player.field[action.slot] = makeSlot(action.id, 'attack', state);
    player.fused = true;
    triggerSummon(state, side, player.field[action.slot]);
  } else if (action.type === 'stance') {
    const slot = player.field[action.slot];
    if (slot.hidden) { slot.hidden = false; slot.stance = 'attack'; if (card(slot.id)?.effect === 'ambush') damage(state, 1 - side, 2, 'ambush'); }
    else slot.stance = slot.stance === 'attack' ? 'defense' : 'attack';
    slot.stanceChangedTurn = state.number;
  } else if (action.type === 'battle') {
    state.phase = 'battle';
  } else if (action.type === 'attack') {
    player.field[action.from].attacked = true;
    const defenderSide = 1 - side;
    if (state.players[defenderSide].traps.some(trap => trap !== null)) {
      state.phase = 'response';
      state.actor = defenderSide;
      state.pending = { from: action.from, to: action.to };
    } else resolveAttack(state, side, action.from, action.to);
  } else if (action.type === 'react') {
    const attackerSide = 1 - side;
    const pending = state.pending;
    const trapId = player.traps[action.slot];
    player.traps[action.slot] = null;
    player.grave.push(trapId);
    const response = applyTrapResponse(state, trapId, attackerSide);
    if (state.phase !== 'over') resolveAttack(state, attackerSide, pending.from, pending.to, response);
  } else if (action.type === 'pass') {
    const pending = state.pending;
    resolveAttack(state, 1 - side, pending.from, pending.to);
  } else if (action.type === 'end') {
    endTurn(state);
  }
}

function orderLog(state, action) {
  const side = state.actor;
  const who = side === 0 ? 'Sun' : 'Moon';
  const player = state.players[side];
  if (action.type === 'summon') {
    const id = player.hand[action.hand];
    return action.stance === 'defense' ? `${who} summoned a face-down creature.` : `${who} summoned ${card(id).name}.`;
  }
  if (action.type === 'set') return `${who} set a trap.`;
  if (action.type === 'cast') return `${who} cast ${card(player.hand[action.hand]).name}.`;
  if (action.type === 'fuse') return `${who} fused into ${card(action.id).name}.`;
  if (action.type === 'stance') {
    const slot = player.field[action.slot];
    return slot?.hidden ? `${who} revealed a face-down creature.` : `${who} changed a creature's stance.`;
  }
  if (action.type === 'battle') return `${who} entered battle.`;
  if (action.type === 'attack') {
    const attacker = card(player.field[action.from].id).name;
    const target = state.players[1-side].field[action.to];
    if (!target) return `${who} attacked directly with ${attacker}.`;
    return `${attacker} attacked ${target.hidden ? 'a face-down defender' : card(target.id).name}.`;
  }
  if (action.type === 'react') return `${who} activated ${player.traps[action.slot] === null ? 'a trap' : card(player.traps[action.slot]).name}.`;
  if (action.type === 'pass') return `${who} passed.`;
  if (action.type === 'end') return `${who} ended the turn.`;
  return `${who} acted.`;
}

function samePrimitiveShape(value, expectedKeys) {
  return plainObject(value) && Object.keys(value).length === expectedKeys.length && expectedKeys.every(key => own(value, key));
}

function validTiming(s) {
  if (s.phase !== 'response') return s.pending === null && s.turn === s.actor;
  if (s.actor === s.turn || !s.players[s.actor].traps.some(id => id !== null)) return false;
  if (!samePrimitiveShape(s.pending, ['from', 'to'])) return false;
  const { from, to } = s.pending;
  const attacker = s.players[s.turn].field[from];
  if (!inRange(from,0,2) || !attacker?.attacked || attacker.hidden || attacker.stance !== 'attack') return false;
  const blockers = s.players[s.actor].field;
  return to === null ? blockers.every(slot => slot === null) : inRange(to,0,2) && !!blockers[to];
}

function validSlot(slot, number = Infinity) {
  if (slot === null) return true;
  if (!samePrimitiveShape(slot, ['id', 'stance', 'hidden', 'atk', 'def', 'attacked', 'summonedTurn', 'stanceChangedTurn', 'tempAtk'])) return false;
  return (cardType(slot.id) === 'creature' || cardType(slot.id) === 'fusion') &&
    (slot.stance === 'attack' || slot.stance === 'defense') && typeof slot.hidden === 'boolean' &&
    (!slot.hidden || (slot.stance === 'defense' && cardType(slot.id) === 'creature')) &&
    int(slot.atk) && slot.atk >= 0 && int(slot.def) && slot.def >= 0 && typeof slot.attacked === 'boolean' &&
    int(slot.summonedTurn) && slot.summonedTurn >= 1 && slot.summonedTurn <= number && (slot.stanceChangedTurn === null || (int(slot.stanceChangedTurn) && slot.stanceChangedTurn <= number)) &&
    int(slot.tempAtk) && slot.tempAtk >= 0;
}

function validPlayer(player, number = Infinity) {
  if (!samePrimitiveShape(player, ['life', 'deck', 'hand', 'extra', 'field', 'traps', 'grave', 'summoned', 'cast', 'fused'])) return false;
  if (!int(player.life) || player.life < 0 || !Array.isArray(player.deck) || !Array.isArray(player.hand) || !Array.isArray(player.extra) || !Array.isArray(player.field) || !Array.isArray(player.traps) || !Array.isArray(player.grave)) return false;
  if (player.field.length !== FIELD_SIZE || player.traps.length !== TRAP_SIZE || typeof player.summoned !== 'boolean' || typeof player.cast !== 'boolean' || typeof player.fused !== 'boolean') return false;
  if (player.deck.some(id => !isMainId(id)) || player.hand.some(id => !isMainId(id)) || player.extra.some(id => !isFusionId(id)) || player.traps.some(id => id !== null && cardType(id) !== 'trap') || player.grave.some(id => !inRange(id, 0, FUSION_END)) || player.field.some(slot => !validSlot(slot, number))) return false;
  if (new Set(player.extra).size !== player.extra.length || player.extra.length > EXTRA_COUNT) return false;
  if (player.traps.some(id => id !== null && !int(id))) return false;
  const counts = new Map();
  for (const id of [...player.deck, ...player.hand, ...player.field.filter(Boolean).map(slot => slot.id), ...player.traps.filter(id => id !== null), ...player.grave, ...player.extra]) counts.set(id, (counts.get(id) ?? 0) + 1);
  if ([...counts.entries()].some(([id, count]) => (isMainId(id) && count > 2) || (isFusionId(id) && count > 1))) return false;
  const mainCount = [...counts.entries()].filter(([id]) => isMainId(id)).reduce((sum, [, count]) => sum + count, 0);
  const fusionCount = [...counts.entries()].filter(([id]) => isFusionId(id)).reduce((sum, [, count]) => sum + count, 0);
  return mainCount === MAIN_COUNT && fusionCount === EXTRA_COUNT;
}

export function newGame(aDeck, bDeck, seed = Date.now()) {
  if (!validDeck(aDeck) || !validDeck(bDeck)) return null;
  const state = {
    seed: hashSeed(seed),
    rng: hashSeed(seed),
    turn: 0,
    actor: 0,
    number: 1,
    phase: 'main',
    players: [null, null],
    winner: null,
    reason: null,
    pending: null,
    log: [],
  };
  state.players[0] = newPlayer(aDeck, state);
  state.players[1] = newPlayer(bDeck, state);
  return state;
}

export function play(current, action) {
  if (!isValid(current) || !plainObject(action) || !ACTION_TYPES.has(action.type)) return null;
  const legal = legalActions(current);
  if (!legal.some(candidate => equalAction(candidate, action))) return null;
  const state = copy(current);
  const message = orderLog(current, action);
  perform(state, action);
  log(state, message);
  return isValid(state) ? state : null;
}

function publicPlayer(state, side, viewer) {
  const player = state.players[side];
  const ownPlayer = side === viewer;
  return {
    life: player.life,
    deck: player.deck.map(() => -1),
    hand: player.hand.map(id => ownPlayer ? id : -1),
    extra: player.extra.map(id => ownPlayer ? id : -1),
    field: player.field.map(slot => {
      if (!slot) return null;
      if (!ownPlayer && slot.hidden) return { id: -1, stance: 'defense', hidden: true, atk: 0, def: 0 };
      if (ownPlayer && slot.hidden) return { ...slot };
      return { ...slot };
    }),
    traps: player.traps.map(id => id === null ? null : ownPlayer ? id : -1),
    grave: player.grave.slice(),
    summoned: ownPlayer ? player.summoned : undefined,
    cast: ownPlayer ? player.cast : undefined,
    fused: ownPlayer ? player.fused : undefined,
  };
}

function stripUndefined(value) {
  return JSON.parse(JSON.stringify(value));
}

export function viewFor(state, seat) {
  if (!isValid(state) || !inRange(seat, 0, 1)) return null;
  const view = {
    turn: state.turn,
    actor: state.actor,
    number: state.number,
    phase: state.phase,
    players: [publicPlayer(state, 0, seat), publicPlayer(state, 1, seat)],
    winner: state.winner,
    reason: state.reason,
    pending: state.pending ? { ...state.pending } : null,
    log: state.log.slice(),
    actions: state.actor === seat ? legalActions(state) : [],
  };
  return stripUndefined(view);
}

function validViewPlayer(player, side, seat) {
  if (!isObject(player) || !Array.isArray(player.deck) || !Array.isArray(player.hand) || !Array.isArray(player.extra) || !Array.isArray(player.field) || !Array.isArray(player.traps) || !Array.isArray(player.grave)) return false;
  const ownPlayer = side === seat;
  const expectedKeys = side === seat ? ['life', 'deck', 'hand', 'extra', 'field', 'traps', 'grave', 'summoned', 'cast', 'fused'] : ['life', 'deck', 'hand', 'extra', 'field', 'traps', 'grave'];
  if (Object.keys(player).length !== expectedKeys.length || expectedKeys.some(key => !own(player, key))) return false;
  if (ownPlayer && [player.summoned, player.cast, player.fused].some(value => typeof value !== 'boolean')) return false;
  if (!int(player.life) || player.life < 0 || player.deck.length > MAIN_COUNT || player.hand.length > MAIN_COUNT || player.extra.length > EXTRA_COUNT || player.grave.length > MAIN_COUNT + EXTRA_COUNT || player.field.length !== FIELD_SIZE || player.traps.length !== TRAP_SIZE) return false;
  if (player.deck.some(id => id !== -1) || player.hand.some(id => ownPlayer ? !isMainId(id) : id !== -1) || player.extra.some(id => ownPlayer ? !isFusionId(id) : id !== -1) || player.traps.some(id => ownPlayer ? id !== null && cardType(id) !== 'trap' : id !== null && id !== -1)) return false;
  if (player.field.some(slot => {
    if (slot === null) return false;
    if (!isObject(slot)) return true;
    if (slot.id === -1) return ownPlayer || !samePrimitiveShape(slot,['id','hidden','stance','atk','def']) || slot.hidden !== true || slot.stance !== 'defense' || slot.atk !== 0 || slot.def !== 0;
    return !validSlot(slot) || (!ownPlayer && slot.hidden);
  })) return false;
  return player.grave.every(id => inRange(id, 0, FUSION_END));
}

export function validView(view, seat) {
  if (!plainObject(view) || !inRange(seat, 0, 1)) return false;
  if (own(view, 'seed') || own(view, 'rng') || !samePrimitiveShape(view, ['turn', 'actor', 'number', 'phase', 'players', 'winner', 'reason', 'pending', 'log', 'actions'])) return false;
  if (!inRange(view.turn, 0, 1) || !inRange(view.actor, 0, 1) || !int(view.number) || view.number < 1 || !['main', 'battle', 'response', 'over'].includes(view.phase) || !Array.isArray(view.players) || view.players.length !== 2 || !Array.isArray(view.log) || view.log.some(message => typeof message !== 'string' || message.length > 160) || !Array.isArray(view.actions)) return false;
  if (![null, -1, 0, 1].includes(view.winner) || (view.phase === 'over' && view.winner === null) || (view.phase !== 'over' && view.winner !== null) || (view.reason !== null && typeof view.reason !== 'string') || (view.phase !== 'over' && view.reason !== null) || (view.phase === 'response' && view.actor === view.turn)) return false;
  if (!view.players.every((player, side) => validViewPlayer(player, side, seat))) return false;
  if (!validTiming(view)) return false;
  return equalAction(view.actions,view.actor===seat ? actionsFor(view) : []);
}

export function isValid(state) {
  if (!plainObject(state) || !samePrimitiveShape(state, ['seed', 'rng', 'turn', 'actor', 'number', 'phase', 'players', 'winner', 'reason', 'pending', 'log'])) return false;
  if (!int(state.seed) || !int(state.rng) || !inRange(state.turn, 0, 1) || !inRange(state.actor, 0, 1) || !int(state.number) || state.number < 1 || !['main', 'battle', 'response', 'over'].includes(state.phase) || !Array.isArray(state.players) || state.players.length !== 2 || !state.players.every(player => validPlayer(player, state.number)) || !Array.isArray(state.log) || state.log.some(message => typeof message !== 'string' || message.length > 160)) return false;
  if (![null, -1, 0, 1].includes(state.winner) || (state.phase === 'over' && state.winner === null) || (state.phase !== 'over' && state.winner !== null) || (state.reason !== null && typeof state.reason !== 'string')) return false;
  if (!validTiming(state)) return false;
  try { JSON.stringify(state); } catch { return false; }
  return true;
}
