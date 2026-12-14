import { createCode, createPeerRoom } from '../assets/peer-room.mjs';
import { isValid, play, resolveOrder, validOrder } from './rules.mjs';

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const die = (value) => Number.isInteger(value) && value >= 1 && value <= 6;

function validResolvedOrder(action) {
  if (!isRecord(action) || typeof action.type !== 'string') return false;
  if (action.type === 'draw') return Number.isInteger(action.country) && !Object.hasOwn(action, 'roll');
  if (action.type !== 'attack') return !Object.hasOwn(action, 'roll');
  if (!isRecord(action.roll) || !Array.isArray(action.roll.attack) || !Array.isArray(action.roll.defense)) return false;
  return action.roll.attack.length >= 1 && action.roll.attack.length <= 3
    && action.roll.defense.length >= 1 && action.roll.defense.length <= 2
    && action.roll.attack.every(die) && action.roll.defense.every(die);
}

export { createCode };

export function connect(options) {
  return createPeerRoom(options, {
    namespace: 'world-command-v1-',
    storagePrefix: 'conquest:v1',
    maxRevision: 1000000,
    maxSnapshotBytes: 65536,
    isValid,
    validateOrder: (state, action) => validOrder(state, action),
    canSubmit: (state, action, remote) => (state.turn === 2) === remote,
    apply: (state, action) => {
      const resolved = resolveOrder(state, action);
      if (!validResolvedOrder(resolved)) return null;
      const next = play(state, resolved);
      return next && isValid(next) ? { state: next, action: resolved } : null;
    },
    replay: (state, action) => {
      if (!validResolvedOrder(action)) return null;
      const next = play(state, action);
      return next && isValid(next) ? next : null;
    },
  });
}
