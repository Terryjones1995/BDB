import { equity, evaluate } from './evaluate.mjs';

const LEVELS = new Set(['easy', 'normal', 'hard']);
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));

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

function blindFor(view) {
  return Number.isFinite(view?.big)
    ? Math.max(1, view.big)
    : Number.isFinite(view?.settings?.big) ? Math.max(1, view.settings.big) : 100;
}

function raiseAction(legal, random, view, pressure = 0.35) {
  if (!legal?.raise || !Number.isInteger(legal.min) || !Number.isInteger(legal.max)
    || legal.min > legal.max) return null;
  const pot = Number.isFinite(view?.pot) ? Math.max(0, view.pot) : 0;
  const call = Number.isFinite(legal.call) ? Math.max(0, legal.call) : 0;
  const bigBlind = blindFor(view);
  const span = legal.max - legal.min;
  // Size from the pot and the mandatory minimum raise.
  const potMultiple = pressure >= 0.65 ? 0.72 : pressure >= 0.45 ? 0.56 : 0.42;
  const reasonableExtra = Math.max(bigBlind, Math.round((pot + call) * potMultiple));
  const extra = Math.min(span, Math.max(0,
    Math.floor(reasonableExtra * (0.75 + roll(random) * 0.35))));
  return { type: 'raise', to: Math.max(legal.min, Math.min(legal.max, legal.min + extra)) };
}

function ranksOf(hole) {
  return hole.map(card => 2 + (card % 13)).sort((a, b) => b - a);
}

function preflopQuality(hole) {
  const [high, low] = ranksOf(hole);
  const pair = high === low;
  const suited = Math.floor(hole[0] / 13) === Math.floor(hole[1] / 13);
  const gap = high - low;
  if (pair) return clamp(0.56 + (high - 2) * 0.026);
  let quality = 0.22 + (high - 2) * 0.023 + (low - 2) * 0.012;
  if (high >= 14) quality += 0.08;
  else if (high >= 12) quality += 0.04;
  if (low >= 11) quality += 0.05;
  if (suited) quality += 0.055;
  if (gap <= 1) quality += 0.035;
  else if (gap >= 4) quality -= 0.035;
  return clamp(quality);
}

function categoryQuality(category) {
  return [0.16, 0.43, 0.64, 0.76, 0.84, 0.89, 0.95, 0.985, 1][category] ?? 0.16;
}

// No hole cards can improve these boards. Calling keeps our share of
// the dead money even when the wager would otherwise exceed our threshold.
function lockedSplit(board, category) {
  const ranks=ranksOf(board);
  if(category===7)return ranks[0]===14&&(ranks[3]!==14||ranks[4]===13);
  if(ranks[4]!==10||ranks[0]!==14)return false;
  if(category===8)return true;
  if(category!==4)return false;
  const counts=[0,0,0,0];
  return board.every(card=>++counts[Math.floor(card/13)]<3);
}

function postflopStrength(hole, board, opponents, mode, random) {
  const hand = evaluate([...hole, ...board]);
  const shared = board.length === 5 && hand.score === evaluate(board).score;
  if(shared&&lockedSplit(board,hand.category))return {shared,locked:true};
  const estimate = shared ? 1 / (opponents + 1) : categoryQuality(hand.category);
  const samples = mode === 'hard' ? 72 : mode === 'normal' ? 36 : 16;
  const simulated = equity(hole, board, opponents, samples, random);
  // A shared hand is worth its split of the pot at best. A strong board
  // alone is never a reason to re-raise.
  return { shared, score: simulated * 0.8 + estimate * 0.2 };
}

function priceFaced(view, legal, actor) {
  const players = Array.isArray(view?.players) ? view.players : [];
  const call = Number.isFinite(legal?.call) ? Math.max(0, legal.call) : 0;
  const fallbackPot = Number.isFinite(view?.pot) ? Math.max(0, view.pot) : 0;
  const actorTotal = Number.isFinite(players[actor]?.total)
    ? Math.max(0, players[actor].total) : 0;
  const actorAfterCall = actorTotal + call;
  // Include dead money, but cap every other seat at what this actor can
  // contest. This avoids pricing a short stack against an unreachable side
  // pot while retaining chips from players who already folded.
  const listedPot = players.length
    ? actorTotal + players.reduce((total, player, index) => {
      if (index === actor) return total;
      const contribution = Number.isFinite(player?.total) ? Math.max(0, player.total) : 0;
      return total + Math.min(contribution, actorAfterCall);
    }, 0) : 0;
  const contestablePot = listedPot || fallbackPot;
  const stack = Number.isFinite(players[actor]?.stack) ? Math.max(0, players[actor].stack) : call;
  const blind = blindFor(view);
  const potOdds = call ? call / Math.max(1, contestablePot + call) : 0;
  return {call, potOdds, blinds: call / blind, atRisk: call / Math.max(1, stack)};
}

function chooseAction(view, level = 'normal', random = Math.random) {
  const legal=view?.legal;
  if (!legal) return null;
  const mode=LEVELS.has(level) ? level : 'normal';
  const {actor,players,board=[]}=view;
  const hole=players?.[actor]?.hole;
  if (!Array.isArray(hole)||hole.length!==2||hole.some(id=>!Number.isInteger(id)||id<0||id>51)) return legalAction(view);
  const opponents=players.filter((p,i)=>i!==actor&&!p.folded).length;
  const {call,potOdds,blinds,atRisk}=priceFaced(view,legal,actor);
  const preflop=!board.length;
  const {score,shared,locked}=preflop ? {score:preflopQuality(hole),shared:false}
    : postflopStrength(hole,board,Math.max(1,opponents),mode,random);
  if(locked)return legalAction(view);
  const risk=clamp(atRisk);
  const error=mode==='easy' ? .175 : mode==='hard' ? .055 : .105;

  if (call && legal.fold) {
    // Before the flop the players behind us have not necessarily called.
    // Price the starting hand against the raise, with a smaller adjustment
    // for the number of live seats. After the flop use the actual pot odds.
    const cheap=blinds<=.5&&potOdds<.22;
    const threshold=preflop
      ? .315 + .33*potOdds + .016*(opponents-1) + .052*Math.log2(Math.max(1,blinds)) + .085*risk
      : potOdds + Math.max(0,potOdds-.19)*.52 + risk*.09;
    const required=Math.min(preflop ? .755 : .85,threshold)+(roll(random)-.5)*error-(cheap ? .115 : 0);
    if (score<required) return {type:'fold'};
  }

  const premium=score>=(preflop ? .78 : .79);
  const strong=score>=(preflop ? .646 : .6);
  const aggression=mode==='hard' ? .9 : mode==='normal' ? .67 : .45;
  const raiseChance=aggression*(premium ? 1 : .56)*(call&&blinds>2 ? .65 : 1);
  if (!shared && strong && legal.raise && roll(random)<raiseChance) {
    return raiseAction(legal,random,view,premium ? .72 : .5) || legalAction(view);
  }
  return legalAction(view);
}

export { chooseAction };
export default chooseAction;
