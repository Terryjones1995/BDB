/* Table-side profiles and lightweight, preset-only chat for Velvet Ace. */

import { money } from './cards.js';
import { $, avatar, btn, close, el, modal, rank, text, tiers } from './ui.js';

const QUIPS = Object.freeze([
  'Nice hand. I definitely meant to do that.',
  'That pot had my name on it. Sadly, misspelled.',
  'Checking my wallet… it says “lol”.',
  'I folded a winner. It’s an art form.',
  'Dealer, please shuffle my dignity back in.',
  'Bold move. I respect the chaos.',
  'That was not a bluff. It was a lifestyle.',
  'One more hand and I become dangerous.',
  'Your chips look better over here.',
  'I had outs. They went on vacation.',
  'GG. Rematch after my dramatic recovery.',
  'Please hold while I consult the tiny poker oracle.',
]);

const STORE_PREFIX = 'velvet-social-v1:';
const MAX_HISTORY = 8;
const BUBBLE_MS = 3800;
const BOT_REPLY_MS = 1300;

const hasDOM = () => typeof document !== 'undefined';
const node = (tag, className = '', content = '') => el(tag, className, content);
const validSeat = seat => Number.isInteger(seat) && seat >= 0;
const validIndex = index => Number.isInteger(index) && index >= 0 && index < QUIPS.length;

function safeStorage() {
  try {
    const storage = globalThis.sessionStorage;
    if (storage?.getItem && storage?.setItem) return storage;
  } catch {}
  return null;
}

function blankStats() {
  return { handsWon: 0, potsWon: 0, biggestWin: 0 };
}

function validStats(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const seats = value.seats;
  const seen = value.seen;
  return seats && typeof seats === 'object' && !Array.isArray(seats)
    && Array.isArray(seen) && seen.every(key => typeof key === 'string' && key.length < 64);
}

function readStats(matchId) {
  const storage = safeStorage();
  if (!storage || !matchId) return { seats: {}, seen: [] };
  try {
    const saved = JSON.parse(storage.getItem(STORE_PREFIX + matchId) || 'null');
    if (!validStats(saved)) return { seats: {}, seen: [] };
    const seats = {};
    for (const [seat, stats] of Object.entries(saved.seats)) {
      if (!/^\d{1,2}$/.test(seat) || !stats || typeof stats !== 'object') continue;
      seats[seat] = {
        handsWon: Number.isInteger(stats.handsWon) && stats.handsWon >= 0 ? stats.handsWon : 0,
        potsWon: Number.isInteger(stats.potsWon) && stats.potsWon >= 0 ? stats.potsWon : 0,
        biggestWin: Number.isInteger(stats.biggestWin) && stats.biggestWin >= 0 ? stats.biggestWin : 0,
      };
    }
    return { seats, seen: [...new Set(saved.seen)].slice(-512) };
  } catch {
    return { seats: {}, seen: [] };
  }
}

function writeStats(matchId, stats) {
  const storage = safeStorage();
  if (!storage || !matchId) return;
  try { storage.setItem(STORE_PREFIX + matchId, JSON.stringify(stats)); } catch {}
}

function seatElement(seat, me) {
  if (seat === me) return document.getElementById('hero');
  return [...document.querySelectorAll('#seats .seat')]
    .find(item => item.dataset.seat === String(seat));
}

export function social({ send } = {}) {
  if (!hasDOM()) {
    return { update() {}, receive() {}, reset() {} };
  }

  const deliver = typeof send === 'function' ? send : () => false;
  let currentView = null;
  let currentMe = 0;
  let currentMatch = '';
  let isOffline = false;
  let tableStats = { seats: {}, seen: [] };
  let history = [];
  let bubbles = new Map();
  let bubbleTimers = new Map();
  let botTimer = null;
  let chatShell = null;
  let picker = null;
  let historyList = null;

  function buildChat() {
    if (chatShell) return;
    const target = document.querySelector('header nav') || document.getElementById('controls');
    if (!target) return;
    chatShell = node('div', 'social-chat');
    const trigger = node('button', 'social-chat-trigger', 'Chat');
    trigger.type = 'button';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', 'Open table chat');
    picker = node('div', 'social-chat-picker');
    picker.hidden = true;
    picker.setAttribute('role', 'dialog');
    picker.setAttribute('aria-label', 'Table chat');
    const title = node('div', 'social-chat-title');
    title.append(node('strong', '', 'Say something'), node('small', '', 'Preset quips only'));
    historyList = node('ol', 'social-chat-history');
    historyList.setAttribute('aria-label', 'Recent table chat');
    const quips = node('div', 'social-chat-quips');
    QUIPS.forEach((quip, index) => {
      const option = node('button', 'social-chat-quip', quip);
      option.type = 'button';
      option.dataset.index = String(index);
      option.addEventListener('click', () => {
        if (deliver(index)) closePicker();
      });
      quips.append(option);
    });
    picker.append(title, historyList, quips);
    chatShell.append(trigger, picker);
    target.append(chatShell);
    trigger.addEventListener('click', () => {
      if (picker.hidden) openPicker();
      else closePicker();
    });
    document.addEventListener('pointerdown', event => {
      if (chatShell && !chatShell.contains(event.target)) closePicker();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && picker && !picker.hidden) {
        closePicker();
        chatShell.querySelector('button')?.focus();
      }
    });
  }

  function openPicker() {
    if (!picker || !chatShell) return;
    picker.hidden = false;
    chatShell.querySelector('.social-chat-trigger').setAttribute('aria-expanded', 'true');
    picker.querySelector('button')?.focus();
  }

  function closePicker() {
    if (!picker || !chatShell) return;
    picker.hidden = true;
    chatShell.querySelector('.social-chat-trigger').setAttribute('aria-expanded', 'false');
  }

  function renderHistory() {
    if (!historyList) return;
    historyList.replaceChildren();
    for (const message of history.slice(-MAX_HISTORY)) {
      const item = node('li', 'social-chat-message');
      item.append(node('strong', '', message.name), node('span', '', QUIPS[message.index]));
      historyList.append(item);
    }
  }

  function profileTrigger(seat, player, target) {
    if (!target || !player) return;
    target.dataset.seat = String(seat);
    target.dataset.socialProfile = 'true';
    target.setAttribute('title', `View ${seat === currentMe ? 'your' : player.name + "'s"} stats`);
    target.setAttribute('aria-label', `View ${seat === currentMe ? 'your' : player.name + "'s"} stats`);
    target.onclick = event => {
      event.preventDefault();
      showProfile(Number(target.dataset.seat));
    };
  }

  function bindProfiles() {
    if (!currentView?.players) return;
    const targets = [...document.querySelectorAll('#hero[data-seat], #seats .seat[data-seat]')];
    for (const target of targets) {
      const seat = Number(target.dataset.seat);
      const player = currentView.players[seat];
      if (!player) continue;
      if (target.dataset.socialProfile !== 'true') profileTrigger(seat, player, target);
      target.setAttribute('title', `View ${seat === currentMe ? 'your' : player.name + "'s"} stats`);
      target.setAttribute('aria-label', `View ${seat === currentMe ? 'your' : player.name + "'s"} stats`);
    }
  }

  function statsFor(seat) {
    return tableStats.seats[String(seat)] || blankStats();
  }

  function recordResults(view) {
    if (!view?.result || !Array.isArray(view.result.awards) || !Number.isInteger(view.hand)) return;
    let changed = false;
    for (const [awardIndex, award] of view.result.awards.entries()) {
      if (!validSeat(award?.seat) || !Number.isInteger(award.amount) || award.amount < 1) continue;
      const key = `${view.hand}:${award.seat}`;
      const stats = tableStats.seats[String(award.seat)] ||= blankStats();
      if (!tableStats.seen.includes(key)) {
        stats.handsWon += 1;
        tableStats.seen.push(key);
        changed = true;
      }
      const potKey = `${key}:pot:${awardIndex}`;
      if (!tableStats.seen.includes(potKey)) {
        stats.potsWon += award.amount;
        stats.biggestWin = Math.max(stats.biggestWin, award.amount);
        tableStats.seen.push(potKey);
        changed = true;
      }
    }
    if (tableStats.seen.length > 512) tableStats.seen = tableStats.seen.slice(-512);
    if (changed) writeStats(currentMatch, tableStats);
  }

  function renderBubble(seat) {
    const message = bubbles.get(seat);
    if (!message || message.expires <= Date.now() || !currentView) return;
    const target = seatElement(seat, currentMe);
    if (!target) return;
    if (message.element?.isConnected) message.element.remove();
    const bubble = node('div', 'social-bubble', QUIPS[message.index]);
    bubble.setAttribute('role', 'status');
    target.append(bubble);
    const stage = document.getElementById('stage')?.getBoundingClientRect();
    const bounds = bubble.getBoundingClientRect();
    if (stage) {
      if (bounds.left < stage.left + 4) bubble.classList.add('social-bubble-edge-left');
      if (bounds.right > stage.right - 4) bubble.classList.add('social-bubble-edge-right');
      if (bounds.top < stage.top + 4) bubble.classList.add('social-bubble-below');
    }
    message.element = bubble;
    clearTimeout(bubbleTimers.get(seat));
    bubbleTimers.set(seat, setTimeout(() => {
      bubbles.delete(seat);
      bubble.remove();
    }, Math.max(0, message.expires - Date.now())));
  }

  function renderBubbles() {
    for (const [seat, message] of bubbles) {
      if (message.expires <= Date.now()) bubbles.delete(seat);
      else renderBubble(seat);
    }
  }

  function showProfile(seat) {
    const player = currentView?.players?.[seat];
    if (!player) return;
    const identity = node('div', 'social-stats-identity');
    identity.append(avatar(player));
    const name = node('div', 'social-stats-name');
    name.append(node('strong', '', seat === currentMe ? `${player.name} · You` : player.name),
      node('span', '', `${rank(player.wins)} · ${player.wins} ${player.wins === 1 ? 'win' : 'wins'}`));
    identity.append(name);
    const grid = node('dl', 'social-stats-grid');
    const fields = [
      ['Stack', money(player.stack)],
      ['Invested this hand', money(player.total)],
      ['Hands won · this table', String(statsFor(seat).handsWon)],
      ['Pots won · this table', money(statsFor(seat).potsWon)],
      ['Biggest win · this table', money(statsFor(seat).biggestWin)],
    ];
    for (const [label, value] of fields) {
      grid.append(node('dt', '', label), node('dd', '', value));
    }
    const details = node('div', 'social-rank-details');
    details.hidden = true;
    details.setAttribute('aria-label', 'Rank thresholds');
    tiers.forEach(([threshold, title]) => {
      const line = node('div', 'social-rank-line');
      line.append(node('strong', '', title), node('span', '', threshold === 1 ? '1 win' : `${threshold} wins`));
      details.append(line);
    });
    const toggle = btn('Rank details', () => {
      details.hidden = !details.hidden;
      toggle.setAttribute('aria-expanded', String(!details.hidden));
    }, 'social-rank-toggle');
    toggle.setAttribute('aria-expanded', 'false');
    modal('social-stats', 'Player stats', identity,
      text('Table stats · Since joining this table', 'social-stats-note'), grid, toggle, details,
      btn('Done', close, 'primary'));
  }

  function receive(message = {}) {
    const seat = message.seat;
    const index = message.index;
    if (!validSeat(seat) || !validIndex(index) || !currentView?.players?.[seat]) return false;
    const player = currentView.players[seat];
    history.push({ seat, index, name: player.name });
    if (history.length > MAX_HISTORY) history = history.slice(-MAX_HISTORY);
    renderHistory();
    const old = bubbles.get(seat);
    old?.element?.remove();
    clearTimeout(bubbleTimers.get(seat));
    bubbles.set(seat, { index, expires: Date.now() + BUBBLE_MS, element: null });
    renderBubble(seat);
    if (isOffline && seat === currentMe && !botTimer) {
      const bot = currentView.players.findIndex((item, itemSeat) => itemSeat !== currentMe && !item.folded);
      if (bot >= 0) {
        botTimer = setTimeout(() => {
          botTimer = null;
          if (currentView && isOffline) receive({ seat: bot, index: (index + 5) % QUIPS.length });
        }, BOT_REPLY_MS);
      }
    }
    return true;
  }

  function update(view, me = 0, matchId = '', offline = false) {
    if (!view?.players?.length) return;
    const nextMatch = matchId == null ? '' : String(matchId);
    if (nextMatch !== currentMatch) {
      currentMatch = nextMatch;
      tableStats = readStats(currentMatch);
    }
    currentView = view;
    currentMe = validSeat(me) && me < view.players.length ? me : 0;
    isOffline = Boolean(offline);
    buildChat();
    if (chatShell) chatShell.hidden = false;
    recordResults(view);
    bindProfiles();
    renderBubbles();
  }

  function reset() {
    currentView = null;
    currentMatch = '';
    currentMe = 0;
    isOffline = false;
    tableStats = { seats: {}, seen: [] };
    history = [];
    clearTimeout(botTimer);
    botTimer = null;
    for (const timer of bubbleTimers.values()) clearTimeout(timer);
    bubbleTimers.clear();
    for (const message of bubbles.values()) message.element?.remove();
    bubbles = new Map();
    renderHistory();
    closePicker();
    if (chatShell) chatShell.hidden = true;
    if ($('modal')?.dataset.page === 'social-stats' && $('modal').open) close();
  }

  buildChat();
  if (chatShell) chatShell.hidden = true;
  return { update, receive, reset };
}

export { QUIPS };
