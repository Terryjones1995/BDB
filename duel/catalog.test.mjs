import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, STARTERS, validDeck } from './cards.mjs';
import { chooseAction } from './ai.mjs';

const names = [
  'Kiln Runner', 'Hearth Fox', 'Cinder Monk', 'Sunwing', 'Coalback', 'Flare Captain',
  'Pearl Keeper', 'Foam Lynx', 'Reef Giant', 'Lantern Eel', 'Tide Caller', 'Wave Knight',
  'Cloud Courier', 'Kite Falcon', 'Storm Herald', 'Gale Dancer', 'Zephyr Drake', 'Tempest Ace',
  'Grove Warden', 'Briar Boar', 'Copper Beetle', 'Root Sage', 'Jade Sentinel', 'Summit King',
  'Twin Scrolls', 'Solar Surge', 'Rally Bell', 'Sky Passage', 'Spring Bloom', 'Falling Star',
  'Dusk Veil', 'Echo Stone', 'Ghost Mist', 'Glass Gate', 'Vine Snare', 'Prism Wall',
  'Thunder Rune', 'Moon Fountain', 'Winter Seal', 'Star Script', 'Corona Lion', 'Abyss Crown',
  'Cyclone Roc', 'Bastion Titan', 'Steam Herald', 'Magma Judge', 'Frost Comet', 'Canopy Queen',
];

test('catalog is a stable, complete 48-card wire format', () => {
  assert.equal(CARDS.length, 48);
  assert.deepEqual(CARDS.map((card) => card.id), [...Array(48).keys()]);
  assert.deepEqual(CARDS.map((card) => card.name), names);
  assert.ok(CARDS.every((card) => typeof card.text === 'string' && card.text.length > 0));
  assert.ok(CARDS.slice(0, 24).every((card) => card.type === 'creature' && card.element));
  assert.ok(CARDS.slice(24, 32).every((card) => card.type === 'spell' && card.element === null));
  assert.ok(CARDS.slice(32, 40).every((card) => card.type === 'trap' && card.element === null));
  assert.ok(CARDS.slice(40).every((card) => card.type === 'fusion' && card.recipe.length === 2));
  assert.ok(CARDS.slice(0, 24).every((card) => card.atk >= 2 && card.atk <= 6 && card.def >= 2 && card.def <= 7));
  assert.ok(CARDS.slice(40).every((card) => card.atk >= 7 && card.atk <= 10 && card.def >= 7 && card.def <= 10));
});

test('starter decks obey copy, creature, and fusion recipe restrictions', () => {
  assert.equal(STARTERS.length, 3);
  const allExtras = new Set();
  for (const deck of STARTERS) {
    assert.equal(validDeck(deck), true);
    assert.equal(deck.main.filter((id) => CARDS[id].type === 'creature').length, 12);
    assert.equal(deck.main.filter((id) => CARDS[id].type === 'spell').length, 4);
    assert.equal(deck.main.filter((id) => CARDS[id].type === 'trap').length, 4);
    const elements = new Set(deck.main.map((id) => CARDS[id]).filter((card) => card.type === 'creature').map((card) => card.element));
    for (const fusionId of deck.extra) {
      const fusion = CARDS[fusionId];
      assert.ok(fusion.recipe.every((element) => elements.has(element)));
      allExtras.add(fusionId);
    }
  }
  assert.deepEqual([...allExtras].sort((a, b) => a - b), [...Array(8).keys()].map((id) => id + 40));
});

test('validDeck rejects malformed, overfull, and under-creature decks', () => {
  const valid = STARTERS[0];
  assert.equal(validDeck(valid), true);
  assert.equal(validDeck({ ...valid, main: valid.main.slice(1) }), false);
  assert.equal(validDeck({ ...valid, main: [...valid.main.slice(0, 19), 0] }), false);
  assert.equal(validDeck({ ...valid, main: [...valid.main.slice(0, 19), 40] }), false);
  assert.equal(validDeck({ ...valid, extra: [40, 40, 41, 42] }), false);
  assert.equal(validDeck({ ...valid, main: Array(20).fill(24) }), false);
  assert.equal(validDeck(null), false);
});

test('AI always returns an available complete action without hidden information', () => {
  const actions = [
    { type: 'end' },
    { type: 'summon', hand: 0, slot: 0, stance: 'attack' },
    { type: 'fuse', id: 44, materials: ['f0', 'h0'], slot: 1 },
  ];
  const view = {
    actor: 0,
    phase: 'main',
    actions,
    players: [
      { life: 24, hand: [0], traps: [null, null], field: [null, null, null] },
      { life: 24, hand: [-1], traps: [null, null], field: [{ id: -1, hidden: true, atk: 0, def: 0 }, null, null] },
    ],
  };
  for (const level of ['easy', 'normal', 'hard', 'unknown']) {
    const selected = chooseAction(view, level);
    assert.ok(actions.includes(selected));
  }
  assert.equal(chooseAction(view, 'hard'), chooseAction(view, 'hard'));
  assert.equal(chooseAction({ ...view, actions: [] }), null);
});

test('AI difficulty and tactics distinguish casual play from useful visible trades', () => {
  const slot = (id, atk, def, stance = 'attack') => ({
    id, atk, def, stance, hidden: false, attacked: false,
  });
  const combatActions = [
    { type: 'end' },
    { type: 'attack', from: 0, to: 2 },
    { type: 'attack', from: 0, to: 0 },
    { type: 'attack', from: 1, to: 1 },
  ];
  const combat = {
    actor: 0,
    phase: 'battle',
    actions: combatActions,
    players: [
      { life: 24, hand: [], deck: [2, 3], grave: [], traps: [null, null], field: [slot(0, 2, 3), slot(5, 6, 4), null] },
      { life: 24, hand: [-1], deck: [-1], grave: [], traps: [null, null], field: [slot(17, 6, 4), slot(0, 3, 2), { id: -1, hidden: true, atk: 0, def: 0 }] },
    ],
  };
  // Easy takes the first attack; normal and hard recognize that 2 ATK into
  // 6 ATK simply throws away the attacker and take the visible trade instead.
  assert.equal(chooseAction(combat, 'easy'), combatActions[1]);
  assert.equal(chooseAction(combat, 'normal'), combatActions[3]);
  assert.equal(chooseAction(combat, 'hard'), combatActions[3]);

  const stanceActions = [{ type: 'end' }, { type: 'stance', slot: 0 }];
  const stance = {
    actor: 0,
    phase: 'main',
    actions: stanceActions,
    players: [
      { life: 24, hand: [], deck: [2], grave: [], traps: [null, null], field: [slot(5, 6, 4), null, null] },
      { life: 24, hand: [-1], deck: [-1], grave: [], traps: [null, null], field: [null, null, null] },
    ],
  };
  assert.equal(chooseAction(stance, 'normal'), stanceActions[0]);
  assert.equal(chooseAction(stance, 'hard'), stanceActions[0]);

  const drawActions = [
    { type: 'end' },
    { type: 'cast', hand: 0, target: null },
    { type: 'cast', hand: 1, target: null },
  ];
  const drawView = {
    actor: 0,
    phase: 'main',
    actions: drawActions,
    players: [
      { life: 24, hand: [24, 29], deck: [2], grave: [], traps: [null, null], field: [null, null, null] },
      { life: 24, hand: [-1], deck: [-1], grave: [], traps: [null, null], field: [null, null, null] },
    ],
  };
  // Twin Scrolls would draw past the last card and lose; Falling Star is the
  // useful legal spell when the deck is nearly exhausted.
  assert.equal(chooseAction(drawView, 'normal'), drawActions[2]);
  assert.equal(chooseAction(drawView, 'hard'), drawActions[2]);

  const lineActions = [
    { type: 'end' },
    { type: 'cast', hand: 0, target: null },
    { type: 'fuse', id: 44, materials: ['f0', 'h1'], slot: 1 },
  ];
  const lineView = {
    actor: 0,
    phase: 'main',
    actions: lineActions,
    players: [
      { life: 24, hand: [29, 0], deck: [2, 3], grave: [], traps: [null, null], field: [slot(6, 2, 5), null, null] },
      { life: 8, hand: [-1], deck: [-1], grave: [], traps: [null, null], field: [null, null, null] },
    ],
  };
  // Normal cashes in a near-lethal burn window; hard values the much larger
  // Steam Herald Fusion line. This proves the difficulty setting changes a
  // real strategic decision rather than only changing a label.
  assert.equal(chooseAction(lineView, 'normal'), lineActions[1]);
  assert.equal(chooseAction(lineView, 'hard'), lineActions[2]);
});
