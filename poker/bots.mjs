import { equity, evaluate } from './evaluate.mjs';

const LEVELS = new Set(['easy', 'normal', 'hard']);

function roll(random) {
  const value = Number(random());
  return Number.isFinite(value) && value >= 0 && value < 1 ? value : 0.5;
}

function legalAction(view) {
  const legal = view?.legal;
  if (!legal || typeof legal !== 'object') return null;
  if (legal.check) return { type: 'check' };
  if (legal.call > 0) return { type: 'call' };
  if (legal.fold) return { type: 'fold' };
  return legal.allin ? { type: 'allin' } : null;
}

function raiseAction(legal, random, view, pressure = 0.35) {
  if (!legal?.raise || !Number.isInteger(legal.min) || !Number.isInteger(legal.max) || legal.min > legal.max) {
    return null;
  }
  const pot = Number.isFinite(view?.pot) ? Math.max(0, view.pot) : 0;
  const call = Number.isFinite(legal.call) ? Math.max(0, legal.call) : 0;
  const bigBlind = Number.isFinite(view?.big)
    ? Math.max(1, view.big)
    : Number.isFinite(view?.settings?.big) ? Math.max(1, view.settings.big) : 100;
  const potAfterCall = pot + call;
  const span = legal.max - legal.min;
  // Size from the pot and blind, never from a usually enormous all-in max.
  // This keeps a $50/$100 player around 2–4 BB preflop and roughly 1/2–1 pot
  // postflop, while still respecting a short stack's actual maximum.
  const potMultiple = pressure >= 0.65 ? 0.72 : pressure >= 0.45 ? 0.56 : 0.42;
  const reasonableExtra = Math.max(bigBlind, Math.round(potAfterCall * potMultiple));
  const extra = Math.min(span, Math.max(0, Math.floor(reasonableExtra * (0.75 + roll(random) * 0.35))));
  const target = legal.min + extra;
  return { type: 'raise', to: Math.max(legal.min, Math.min(legal.max, target)) };
}

function visibleStrength(view, opponentCount, level, random) {
  const actor = Number.isInteger(view?.actor) ? view.actor : -1;
  const player = actor >= 0 ? view?.players?.[actor] : null;
  const hole = player?.hole;
  const board = Array.isArray(view?.board) ? view.board.filter(card => Number.isInteger(card) && card >= 0) : [];
  if (!Array.isArray(hole) || hole.length !== 2 || hole.some(card => card < 0 || card > 51)) {
    return { category: 0, equity: 0.5 };
  }
  const hand = evaluate(hole.concat(board));
  let handEquity = 0.5;
  if (level !== 'easy') {
    const samples = level === 'hard' ? 100 : 45;
    try {
      handEquity = equity(hole, board, opponentCount, samples, random);
    } catch {
      handEquity = 0.5;
    }
  }
  // A pair of high hole cards deserves some respect before the flop even
  // when a small Monte Carlo sample is unlucky.
  if (board.length === 0) {
    const ranks = hole.map(card => 2 + (card % 13)).sort((a, b) => b - a);
    const suited = Math.floor(hole[0] / 13) === Math.floor(hole[1] / 13);
    const highCardBonus = (ranks[0] >= 12 ? 0.08 : 0) + (ranks[1] >= 10 ? 0.05 : 0) + (suited ? 0.04 : 0);
    handEquity = Math.max(handEquity, Math.min(0.95, handEquity + highCardBonus));
  }
  return { category: hand.category, equity: handEquity };
}

function chooseAction(view, level = 'normal', random = Math.random) {
  const legal = view?.legal;
  if (!legal || typeof legal !== 'object') return null;
  const mode = LEVELS.has(level) ? level : 'normal';
  const actor = Number.isInteger(view.actor) ? view.actor : -1;
  const players = Array.isArray(view.players) ? view.players : [];
  const opponents = players.filter((player, index) => index !== actor && !player?.folded && (player?.stack ?? 1) >= 0).length;
  const strength = visibleStrength(view, Math.max(1, Math.min(5, opponents)), mode, random);
  const pot = Number.isFinite(view.pot) ? Math.max(0, view.pot) : 0;
  const call = Number.isFinite(legal.call) ? Math.max(0, legal.call) : 0;
  const stack = Number.isFinite(players[actor]?.stack) ? Math.max(0, players[actor].stack) : call;
  const pressure = pot > 0 ? call / pot : call > 0 ? 1 : 0;
  const veryStrong = strength.category >= 6 || strength.equity >= 0.72;
  const strong = veryStrong || strength.category >= 4 || strength.equity >= 0.56;
  const playable = strength.category >= 1 || strength.equity >= (mode === 'hard' ? 0.32 : 0.38);

  if (mode === 'easy') {
    if (legal.check && roll(random) < (strong ? 0.45 : 0.72)) return { type: 'check' };
    if (strong && roll(random) < 0.25) {
      const raised = raiseAction(legal, random, view, 0.5);
      if (raised) return raised;
    }
    if (call > 0 && (!playable || (pressure > 0.65 && roll(random) < 0.25)) && legal.fold) return { type: 'fold' };
    if (call > 0) return { type: 'call' };
    return legal.check ? { type: 'check' } : legal.allin ? { type: 'allin' } : legal.fold ? { type: 'fold' } : legalAction(view);
  }

  const bigBlind = Number.isFinite(view?.big)
    ? Math.max(1, view.big)
    : Number.isFinite(view?.settings?.big) ? Math.max(1, view.settings.big) : 100;
  if (veryStrong && legal.allin && stack > 0 && (stack <= bigBlind * 3 || roll(random) < (mode === 'hard' ? 0.03 : 0.015))) {
    return { type: 'allin' };
  }
  if (strong && roll(random) < (mode === 'hard' ? 0.78 : 0.58)) {
    const raised = raiseAction(legal, random, view, mode === 'hard' ? 0.72 : 0.45);
    if (raised) return raised;
  }
  if (!playable && call > 0 && legal.fold) {
    // Do not fold every marginal hand: normal players defend a cheap blind,
    // while hard players are more disciplined against expensive pressure.
    const cheapCall = call <= bigBlind * 0.5;
    const foldChance = (mode === 'hard' ? (pressure > 0.3 ? 0.8 : 0.45) : (pressure > 0.5 ? 0.65 : 0.28))
      * (cheapCall ? 0.35 : 1);
    if (roll(random) < foldChance) return { type: 'fold' };
  }
  if (call > 0) return { type: 'call' };
  if (legal.check) return { type: 'check' };
  if (legal.allin && strong) return { type: 'allin' };
  return legal.fold ? { type: 'fold' } : legalAction(view);
}

export { chooseAction };
export default chooseAction;
