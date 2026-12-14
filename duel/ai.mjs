import { CARDS } from './cards.mjs';

const byId = (id) => Number.isInteger(id) && CARDS[id]?.id === id ? CARDS[id] : null;
const number = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const slotIndex = (value) => {
  if (Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^f[0-2]$/.test(value)) return Number(value.slice(1));
  if (typeof value === 'string' && /^[0-2]$/.test(value)) return Number(value);
  return null;
};

function handCard(player, action) {
  if (!player || !Number.isInteger(action?.hand)) return null;
  return byId(player.hand?.[action.hand]);
}

function fieldCard(player, slot) {
  const index = slotIndex(slot);
  if (!player || index === null) return null;
  const piece = player.field?.[index];
  return piece && !piece.hidden ? byId(piece.id) : null;
}

function visiblePiece(player, slot) {
  const index = slotIndex(slot);
  if (!player || index === null) return null;
  const piece = player.field?.[index];
  return piece && !piece.hidden && Number.isInteger(piece.id) ? piece : null;
}

function ownPiece(player, slot) {
  const index = slotIndex(slot);
  return player && index !== null ? player.field?.[index] || null : null;
}

function materialCard(player, code) {
  if (typeof code !== 'string' || !player) return null;
  const prefix = code.slice(0, 1);
  const index = Number(code.slice(1));
  if (prefix === 'f') return byId(ownPiece(player, index)?.id);
  if (prefix === 'h' && Number.isInteger(index)) return byId(player.hand?.[index]);
  return null;
}

function available(state) {
  return Array.isArray(state?.actions)
    ? state.actions
    : Array.isArray(state?.view?.actions) ? state.view.actions : [];
}

function attackScore(action, me, foe, level) {
  const attackerSlot = ownPiece(me, action.from);
  const attacker = byId(attackerSlot?.id);
  const attack = number(attackerSlot?.atk, number(attacker?.atk));
  const target = Number.isInteger(action.to) ? foe?.field?.[action.to] : null;
  if (action.to === null) return 132 + attack;
  if (!target) return -140;

  // Hidden opposing cards deliberately remain unknown.  A cautious player
  // can probe one, but should not score it as if its private stats were known.
  if (target.hidden || target.id === -1) return 58 + attack / 2 + (level === 'easy' ? 16 : 0);

  const targetAtk = number(target.atk);
  const targetDef = number(target.def);
  if (target.stance === 'attack') {
    if (attack > targetAtk) return 132 + (attack - targetAtk) * 5 + targetDef / 2;
    if (attack === targetAtk) return 74 + attack / 2;
    // An ATK-versus-ATK loss destroys our attacker and leaves the blocker.
    // Easy may still make this casual mistake; normal and hard should not.
    return (level === 'easy' ? 54 : -150) - (targetAtk - attack) * 8;
  }

  if (attack >= targetDef) {
    let score = 112 + (attack - targetDef) * 4;
    if (attacker?.effect === 'pierce') score += 14;
    return score;
  }
  // A failed attack into defense leaves the unit alive but costs life.  It is
  // only attractive when the defender is nearly dead and the payment is tiny.
  return 34 - (targetDef - attack) * 6;
}

function scoreAction(action, state, me, foe, level) {
  const card = handCard(me, action);
  const idCard = byId(action?.id);
  let score = 0;
  switch (action?.type) {
    case 'fuse': {
      const fusion = idCard?.type === 'fusion' ? idCard : null;
      const first = materialCard(me, action.materials?.[0]);
      const second = materialCard(me, action.materials?.[1]);
      const cost = number(first?.atk) + number(first?.def) / 2
        + number(second?.atk) + number(second?.def) / 2;
      score = 158 + number(fusion?.atk) * 3 + number(fusion?.def) * 2 - cost * .7;
      if (fusion?.effect === 'spark') score += 5;
      if (fusion?.effect === 'mend' && number(me?.life) < 12) score += 8;
      if (level === 'normal') score -= 28;
      if (level === 'hard') score += 120;
      if (level === 'easy') score -= 24;
      break;
    }
    case 'summon':
      score = 72 + number(card?.atk) + number(card?.def) / 2;
      if (card?.effect === 'insight') score += 9;
      if (card?.effect === 'mend' && number(me?.life) < 16) score += 9;
      if (card?.effect === 'spark') score += 8;
      if (card?.effect === 'ambush' && action.stance === 'defense') score += 10;
      if (action.stance === 'defense') score += number(card?.def) > number(card?.atk) ? 4 : -4;
      break;
    case 'set':
      score = 64;
      if (card?.effect === 'mirror' || card?.effect === 'winter') score += 8;
      if (card?.effect === 'shock') score += 6;
      break;
    case 'cast':
      score = 70;
      switch (card?.effect) {
        case 'study':
          score += 22 + Math.min(10, number(me?.deck?.length) / 2);
          break;
        case 'surge': score += 23 + (fieldCard(me, action.target)?.atk || 0) / 2; break;
        case 'rally': score += 19; break;
        case 'gust': score += 26 + number(visiblePiece(foe, action.target)?.atk) / 2; break;
        case 'renew': score += number(me?.life) < 20 ? 18 - number(me?.life) : -45; break;
        case 'ember':
          score += 39 + (number(foe?.life) <= 3 ? 70 : 0);
          // Normal play converts a near-lethal burn window immediately;
          // hard play keeps the stronger long-term Fusion line unless the
          // damage itself is lethal.
          if (level === 'normal' && number(foe?.life) <= 8) score += 95;
          break;
        case 'eclipse': score += 18 + number(visiblePiece(foe, action.target)?.atk) / 2; break;
        case 'recall':
          score += me?.grave?.some((id) => byId(id)?.type === 'creature') ? 20 : -35;
          break;
        default: break;
      }
      break;
    case 'battle': {
      const attacks = available(state).filter((candidate) => candidate.type === 'attack');
      const bestAttack = attacks.length ? Math.max(...attacks.map((candidate) => attackScore(candidate, me, foe, level))) : -140;
      score = bestAttack > 70 ? 118 + bestAttack / 5 : -12;
      break;
    }
    case 'attack': {
      score = attackScore(action, me, foe, level);
      break;
    }
    case 'react': {
      const trap = Number.isInteger(action.slot) ? byId(me?.traps?.[action.slot]) : null;
      score = 128;
      if (trap?.effect === 'mirror' || trap?.effect === 'winter' || trap?.effect === 'mist') score += 22;
      if (trap?.effect === 'shock') score += 18;
      if (trap?.effect === 'fountain' && number(me?.life) < 16) score += 22;
      if (trap?.effect === 'inscribe') score += 18;
      if (trap?.effect === 'barrier' || trap?.effect === 'snare') score += 9;
      break;
    }
    case 'stance': {
      const own = me?.field?.[action.slot];
      if (!own) {
        score = -140;
      } else if (own.hidden) {
        score = 58 + (byId(own.id)?.effect === 'ambush' ? 26 : 0);
      } else if (own.stance === 'attack') {
        // Never hide a good attacker merely because stance is available.
        score = number(own.def) > number(own.atk) ? -88 : -140;
        if (number(me?.life) < 9 && number(own.def) >= number(own.atk)) score += 72;
        if (level === 'hard' && number(me?.life) < 9) score += 130;
      } else {
        score = 46 + number(own.atk) - number(own.def) / 2;
      }
      break;
    }
    case 'pass':
      score = -120;
      break;
    case 'end':
      score = -90;
      break;
    default:
      score = 0;
  }

  if (level === 'hard') {
    if (action.type === 'fuse' || action.type === 'attack') score += 8;
    if (action.type === 'end') score -= 8;
    if (action.type === 'cast' && card?.effect === 'ember' && number(foe?.life) <= 6) score += 42;
    if (action.type === 'cast' && (card?.effect === 'gust' || card?.effect === 'eclipse')) score += 8;
  }
  return score;
}

export function chooseAction(state, level = 'normal') {
  const legal = available(state);
  if (!legal.length) return null;
  const difficulty = level === 'easy' || level === 'hard' ? level : 'normal';
  const view = state?.view || state;
  const actor = Number.isInteger(view?.actor) ? view.actor : 0;
  const players = Array.isArray(view?.players) ? view.players : [];
  const me = players[actor] || {};
  const foe = players[actor === 0 ? 1 : 0] || {};

  // A forced draw past the bottom of the deck loses immediately. Filter
  // these choices before scoring, including responses with Pass available.
  const actions = legal.filter(action => {
    const left = me.deck?.length ?? Infinity;
    if (action.type === 'react' && byId(me.traps?.[action.slot])?.effect === 'inscribe') return left >= 2;
    if (action.type === 'cast' && handCard(me, action)?.effect === 'study') return left >= 2;
    if (action.type === 'summon' && action.stance === 'attack' && handCard(me, action)?.effect === 'insight') return left >= 1;
    if (action.type === 'fuse' && byId(action.id)?.effect === 'insight') return left >= 1;
    return true;
  });
  if (!actions.length) return null;
  if (difficulty === 'easy') {
    const casual = actions.find((action) => {
      if (action.type === 'end' || action.type === 'pass') return false;
      if (action.type === 'attack') {
        const attacker = ownPiece(me, action.from);
        const target = Number.isInteger(action.to) ? foe?.field?.[action.to] : null;
        if (target && !target.hidden && target.id !== -1 && target.stance === 'attack'
          && number(attacker?.atk) < number(target.atk)) return false;
      }
      return true;
    });
    return casual || actions.find(a => a.type === 'end' || a.type === 'pass') || actions[0];
  }

  let best = actions[0];
  let bestScore = scoreAction(best, view, me, foe, difficulty);
  for (let index = 1; index < actions.length; index += 1) {
    const action = actions[index];
    const score = scoreAction(action, view, me, foe, difficulty);
    // Stable first-action tie breaking makes seeded simulations repeatable.
    if (score > bestScore) {
      best = action;
      bestScore = score;
    }
  }
  return best;
}
