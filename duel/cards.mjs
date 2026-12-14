const creature = (id, name, element, atk, def, effect, text) => ({
  id, name, type: 'creature', element, atk, def, effect, text,
});

const spell = (id, name, effect, text) => ({
  id, name, type: 'spell', element: null, atk: 0, def: 0, effect, text,
});

const trap = (id, name, effect, text) => ({
  id, name, type: 'trap', element: null, atk: 0, def: 0, effect, text,
});

const fusion = (id, name, recipe, atk, def, effect, text) => ({
  id, name, type: 'fusion', element: null, atk, def, effect, recipe, text,
});

// The order of this list is part of the save and network format.  Keep ids
// stable: the art and the starter lists refer to these numbers directly.
export const CARDS = [
  creature(0, 'Kiln Runner', 'Fire', 3, 2, 'plain', 'A quick flame-footed striker.'),
  creature(1, 'Hearth Fox', 'Fire', 2, 3, 'insight', 'Draw 1 when summoned face-up.'),
  creature(2, 'Cinder Monk', 'Fire', 3, 4, 'mend', 'Recover 2 life when summoned face-up.'),
  creature(3, 'Sunwing', 'Fire', 4, 2, 'spark', 'Deal 1 damage when summoned face-up.'),
  creature(4, 'Coalback', 'Fire', 2, 6, 'pierce', 'Excess battle damage pierces a defense stance.'),
  creature(5, 'Flare Captain', 'Fire', 6, 4, 'plain', 'A seasoned flame commander.'),
  creature(6, 'Pearl Keeper', 'Water', 2, 5, 'mend', 'Recover 2 life when summoned face-up.'),
  creature(7, 'Foam Lynx', 'Water', 4, 2, 'ambush', 'Deal 2 damage when this hidden card is revealed.'),
  creature(8, 'Reef Giant', 'Water', 5, 6, 'plain', 'A patient guardian of the deep.'),
  creature(9, 'Lantern Eel', 'Water', 3, 3, 'insight', 'Draw 1 when summoned face-up.'),
  creature(10, 'Tide Caller', 'Water', 2, 4, 'drain', 'Heal 2 when this creature deals battle damage.'),
  creature(11, 'Wave Knight', 'Water', 5, 5, 'pierce', 'Excess battle damage pierces a defense stance.'),
  creature(12, 'Cloud Courier', 'Wind', 2, 3, 'insight', 'Draw 1 when summoned face-up.'),
  creature(13, 'Kite Falcon', 'Wind', 4, 2, 'ambush', 'Deal 2 damage when this hidden card is revealed.'),
  creature(14, 'Storm Herald', 'Wind', 5, 3, 'spark', 'Deal 1 damage when summoned face-up.'),
  creature(15, 'Gale Dancer', 'Wind', 3, 4, 'plain', 'A nimble dancer of the upper air.'),
  creature(16, 'Zephyr Drake', 'Wind', 4, 5, 'pierce', 'Excess battle damage pierces a defense stance.'),
  creature(17, 'Tempest Ace', 'Wind', 6, 4, 'plain', 'A veteran of the high storm.'),
  creature(18, 'Grove Warden', 'Earth', 2, 6, 'mend', 'Recover 2 life when summoned face-up.'),
  creature(19, 'Briar Boar', 'Earth', 4, 3, 'ambush', 'Deal 2 damage when this hidden card is revealed.'),
  creature(20, 'Copper Beetle', 'Earth', 3, 5, 'echo', 'Draw 1 when destroyed by battle.'),
  creature(21, 'Root Sage', 'Earth', 2, 7, 'insight', 'Draw 1 when summoned face-up.'),
  creature(22, 'Jade Sentinel', 'Earth', 5, 6, 'drain', 'Heal 2 when this creature deals battle damage.'),
  creature(23, 'Summit King', 'Earth', 6, 5, 'plain', 'A monarch carved from living stone.'),

  spell(24, 'Twin Scrolls', 'study', 'Draw 2 cards.'),
  spell(25, 'Solar Surge', 'surge', 'A friendly face-up creature gains 3 ATK this turn.'),
  spell(26, 'Rally Bell', 'rally', 'A friendly face-up creature gains 1 ATK and 2 DEF permanently.'),
  spell(27, 'Sky Passage', 'gust', 'Return an opposing face-up creature to its owner’s hand.'),
  spell(28, 'Spring Bloom', 'renew', 'Recover 5 life.'),
  spell(29, 'Falling Star', 'ember', 'Deal 3 damage to the opposing life total.'),
  spell(30, 'Dusk Veil', 'eclipse', 'Change an opposing attack creature to defense stance.'),
  spell(31, 'Echo Stone', 'recall', 'Return the most recent regular creature from your grave to your hand.'),

  trap(32, 'Ghost Mist', 'mist', 'Cancel an attack.'),
  trap(33, 'Glass Gate', 'mirror', 'Cancel an attack and return its attacker to hand.'),
  trap(34, 'Vine Snare', 'snare', 'The attacking creature loses 3 ATK for this combat, to a minimum of 0.'),
  trap(35, 'Prism Wall', 'barrier', 'Prevent battle damage to the defending player this attack.'),
  trap(36, 'Thunder Rune', 'shock', 'Deal 3 damage to the attacking player before combat.'),
  trap(37, 'Moon Fountain', 'fountain', 'Recover 5 life before combat.'),
  trap(38, 'Winter Seal', 'winter', 'Cancel the attack and turn its attacker to defense.'),
  trap(39, 'Star Script', 'inscribe', 'Draw 2 cards before combat.'),

  fusion(40, 'Corona Lion', ['Fire', 'Fire'], 8, 7, 'spark', 'Deal 1 damage when summoned face-up.'),
  fusion(41, 'Abyss Crown', ['Water', 'Water'], 8, 9, 'drain', 'Heal 2 when this creature deals battle damage.'),
  fusion(42, 'Cyclone Roc', ['Wind', 'Wind'], 8, 7, 'pierce', 'Excess battle damage pierces a defense stance.'),
  fusion(43, 'Bastion Titan', ['Earth', 'Earth'], 7, 10, 'echo', 'Draw 1 when destroyed by battle.'),
  fusion(44, 'Steam Herald', ['Fire', 'Water'], 8, 8, 'insight', 'Draw 1 when summoned face-up.'),
  fusion(45, 'Magma Judge', ['Fire', 'Earth'], 9, 8, 'plain', 'A balanced judge of flame and stone.'),
  fusion(46, 'Frost Comet', ['Water', 'Wind'], 9, 7, 'spark', 'Deal 1 damage when summoned face-up.'),
  fusion(47, 'Canopy Queen', ['Wind', 'Earth'], 8, 9, 'mend', 'Recover 2 life when summoned face-up.'),
];

const starter = (name, main, extra) => ({ name, main, extra });

// Each starter has twelve creatures, four spells, four traps, and a distinct
// four-card fusion package. Every main-deck card appears at most twice.
export const STARTERS = [
  starter('Ember Current', [
    0, 0, 1, 1, 6, 6, 7, 7, 12, 12, 13, 13,
    24, 25, 29, 30, 32, 33, 34, 35,
  ], [40, 41, 44, 46]),
  starter('Gale Garden', [
    4, 4, 5, 5, 14, 14, 15, 15, 18, 18, 19, 19,
    26, 27, 28, 31, 36, 37, 38, 39,
  ], [42, 43, 45, 47]),
  starter('Tide and Stone', [
    2, 2, 3, 3, 8, 8, 9, 9, 16, 16, 21, 21,
    24, 26, 28, 31, 33, 35, 37, 38,
  ], [40, 41, 43, 47]),
];

export function validDeck(deck) {
  if (!deck || typeof deck !== 'object' || Array.isArray(deck)) return false;
  if (!Array.isArray(deck.main) || deck.main.length !== 20) return false;
  if (!Array.isArray(deck.extra) || deck.extra.length !== 4) return false;
  const copies = new Map();
  for (const id of deck.main) {
    if (!Number.isInteger(id) || id < 0 || id > 39) return false;
    const count = (copies.get(id) || 0) + 1;
    if (count > 2) return false;
    copies.set(id, count);
  }
  if (deck.main.filter((id) => CARDS[id].type === 'creature').length < 8) return false;
  if (new Set(deck.extra).size !== 4) return false;
  if (!deck.extra.every((id) => Number.isInteger(id) && id >= 40 && id < 48)) return false;
  return true;
}
