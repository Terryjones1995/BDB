/*
 * Hold'em hand ranking.
 *
 * Cards are the compact ids used by the game: rank = 2 + id % 13 and
 * suit = floor(id / 13).  Scores are deliberately just integers, so the
 * rules engine can compare hands without knowing anything about this module's
 * internal representation.
 */

const CATEGORY_NAMES = [
  'High card',
  'One pair',
  'Two pair',
  'Three of a kind',
  'Straight',
  'Flush',
  'Full house',
  'Four of a kind',
  'Straight flush',
];

const RANK_NAMES = [
  '', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight',
  'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace',
];

const RANK_PLURALS = [
  '', '', 'Twos', 'Threes', 'Fours', 'Fives', 'Sixes', 'Sevens', 'Eights',
  'Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces',
];

const SCORE_BASE = 15;
const SCORE_WIDTH = 5;

function assertCard(card) {
  if (!Number.isInteger(card) || card < 0 || card > 51) {
    throw new RangeError(`Card must be an integer from 0 to 51: ${card}`);
  }
}

function assertCards(cards) {
  if (!Array.isArray(cards) || cards.length < 2 || cards.length > 7) {
    throw new RangeError('evaluate() expects between 2 and 7 cards');
  }
  const seen = new Set();
  for (const card of cards) {
    assertCard(card);
    if (seen.has(card)) throw new RangeError('A hand cannot contain duplicate cards');
    seen.add(card);
  }
}

function rankOf(card) {
  return 2 + (card % 13);
}

function suitOf(card) {
  return Math.floor(card / 13);
}

function scoreFor(category, vector) {
  let score = category;
  for (let i = 0; i < SCORE_WIDTH; i += 1) {
    score = score * SCORE_BASE + (vector[i] || 0);
  }
  return score;
}

function compareVectors(a, b) {
  if (a.category !== b.category) return a.category - b.category;
  const length = Math.max(a.vector.length, b.vector.length);
  for (let i = 0; i < length; i += 1) {
    const difference = (a.vector[i] || 0) - (b.vector[i] || 0);
    if (difference) return difference;
  }
  return 0;
}

function straightHigh(ranks) {
  const unique = [...new Set(ranks)].sort((a, b) => b - a);
  if (unique.length !== 5) return 0;
  if (unique[0] - unique[4] === 4) return unique[0];
  if (unique.join(',') === '14,5,4,3,2') return 5;
  return 0;
}

function classifyFive(cards) {
  const ranks = cards.map(rankOf).sort((a, b) => b - a);
  const counts = new Map();
  for (const rank of ranks) counts.set(rank, (counts.get(rank) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = cards.every(card => suitOf(card) === suitOf(cards[0]));
  const high = straightHigh(ranks);

  if (flush && high) {
    return { category: 8, vector: [high], name: high === 14 ? 'Royal flush' : 'Straight flush' };
  }
  if (groups[0][1] === 4) {
    return {
      category: 7,
      vector: [groups[0][0], groups[1][0]],
      name: 'Four of a kind',
    };
  }
  if (groups[0][1] === 3 && groups[1][1] === 2) {
    return { category: 6, vector: [groups[0][0], groups[1][0]], name: 'Full house' };
  }
  if (flush) return { category: 5, vector: ranks, name: 'Flush' };
  if (high) return { category: 4, vector: [high], name: 'Straight' };
  if (groups[0][1] === 3) {
    const kickers = groups.slice(1).map(group => group[0]).sort((a, b) => b - a);
    return { category: 3, vector: [groups[0][0], ...kickers], name: 'Three of a kind' };
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    const pairs = groups.filter(group => group[1] === 2).map(group => group[0]).sort((a, b) => b - a);
    const kicker = groups.find(group => group[1] === 1)[0];
    return { category: 2, vector: [pairs[0], pairs[1], kicker], name: 'Two pair' };
  }
  if (groups[0][1] === 2) {
    const kickers = groups.filter(group => group[1] === 1).map(group => group[0]).sort((a, b) => b - a);
    return { category: 1, vector: [groups[0][0], ...kickers], name: 'One pair' };
  }
  return { category: 0, vector: ranks, name: 'High card' };
}

function classifyPartial(cards) {
  const ranks = cards.map(rankOf).sort((a, b) => b - a);
  const counts = new Map();
  for (const rank of ranks) counts.set(rank, (counts.get(rank) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  if (groups[0][1] === 4) return { category: 7, vector: [groups[0][0]], name: 'Four of a kind' };
  if (groups[0][1] === 3) {
    return { category: 3, vector: [groups[0][0], ...groups.slice(1).map(group => group[0])], name: 'Three of a kind' };
  }
  if (groups[0][1] === 2 && groups[1]?.[1] === 2) {
    const pairs = groups.filter(group => group[1] === 2).map(group => group[0]).sort((a, b) => b - a);
    const kicker = groups.find(group => group[1] === 1)?.[0];
    return { category: 2, vector: kicker ? [...pairs, kicker] : pairs, name: 'Two pair' };
  }
  if (groups[0][1] === 2) {
    return {
      category: 1,
      vector: [groups[0][0], ...groups.slice(1).map(group => group[0]).sort((a, b) => b - a)],
      name: 'One pair',
    };
  }
  return { category: 0, vector: ranks, name: 'High card' };
}

function combinationsOfFive(cards) {
  const combinations = [];
  for (let a = 0; a < cards.length - 4; a += 1) {
    for (let b = a + 1; b < cards.length - 3; b += 1) {
      for (let c = b + 1; c < cards.length - 2; c += 1) {
        for (let d = c + 1; d < cards.length - 1; d += 1) {
          for (let e = d + 1; e < cards.length; e += 1) {
            combinations.push([cards[a], cards[b], cards[c], cards[d], cards[e]]);
          }
        }
      }
    }
  }
  return combinations;
}

function detailFor(result) {
  const [first, second] = result.vector;
  switch (result.category) {
    case 0: return `${RANK_NAMES[first]} high`;
    case 1: return RANK_PLURALS[first];
    case 2: return `${RANK_PLURALS[first]} and ${RANK_PLURALS[second]}`;
    case 3: return RANK_PLURALS[first];
    case 4: return `${RANK_NAMES[first]} high`;
    case 5: return `${RANK_NAMES[first]} high`;
    case 6: return `${RANK_PLURALS[first]} full of ${RANK_PLURALS[second]}`;
    case 7: return RANK_PLURALS[first];
    case 8: return `${RANK_NAMES[first]} high`;
    default: return '';
  }
}

function evaluate(cards) {
  assertCards(cards);
  let bestResult;
  let bestCards;

  if (cards.length < 5) {
    bestResult = classifyPartial(cards);
    bestCards = [...cards];
  } else {
    for (const candidate of combinationsOfFive(cards)) {
      const result = classifyFive(candidate);
      if (!bestResult || compareVectors(result, bestResult) > 0) {
        bestResult = result;
        bestCards = candidate;
      }
    }
  }

  return {
    name: bestResult.name || CATEGORY_NAMES[bestResult.category],
    category: bestResult.category,
    score: scoreFor(bestResult.category, bestResult.vector),
    best: bestCards,
    detail: detailFor(bestResult),
  };
}

function randomIndex(random, length) {
  const value = Number(random());
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError('random must return a finite number in [0, 1)');
  }
  return Math.floor(value * length);
}

function assertEquityInputs(hole, board, opponentCount, samples) {
  if (!Array.isArray(hole) || hole.length !== 2) throw new RangeError('equity() expects exactly two hole cards');
  if (!Array.isArray(board) || board.length > 5) throw new RangeError('equity() expects zero to five board cards');
  const all = [...hole, ...board];
  if (new Set(all).size !== all.length) throw new RangeError('equity() cards must be unique');
  for (const card of all) assertCard(card);
  if (!Number.isInteger(opponentCount) || opponentCount < 1 || opponentCount > 5) {
    throw new RangeError('equity() opponentCount must be an integer from 1 to 5');
  }
  if (!Number.isInteger(samples) || samples < 1) throw new RangeError('equity() samples must be a positive integer');
}

function equity(hole, board, opponentCount, samples = 400, random = Math.random) {
  assertEquityInputs(hole, board, opponentCount, samples);
  if (hole.length + board.length + opponentCount * 2 > 52) {
    throw new RangeError('Too many cards for the requested opponents');
  }
  const known = new Set([...hole, ...board]);
  const available = [];
  for (let card = 0; card < 52; card += 1) if (!known.has(card)) available.push(card);
  const neededBoard = 5 - board.length;
  const needed = neededBoard + opponentCount * 2;
  let equityTotal = 0;

  for (let sample = 0; sample < samples; sample += 1) {
    const pool = available.slice();
    for (let i = 0; i < needed; i += 1) {
      const pick = i + randomIndex(random, pool.length - i);
      [pool[i], pool[pick]] = [pool[pick], pool[i]];
    }
    const sampledBoard = board.concat(pool.slice(0, neededBoard));
    const heroScore = evaluate(hole.concat(sampledBoard)).score;
    let winners = 0;
    let heroWins = 0;
    for (let opponent = 0; opponent < opponentCount; opponent += 1) {
      const offset = neededBoard + opponent * 2;
      const score = evaluate([pool[offset], pool[offset + 1], ...sampledBoard]).score;
      if (score > heroScore) break;
      if (score === heroScore) winners += 1;
      else heroWins += 1;
    }
    if (heroWins === opponentCount) equityTotal += 1;
    else if (heroWins + winners === opponentCount && winners > 0) equityTotal += 1 / (winners + 1);
  }
  return equityTotal / samples;
}

export { evaluate, equity };
export default evaluate;
