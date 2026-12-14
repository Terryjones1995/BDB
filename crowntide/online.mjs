import { createCode, createPeerRoom } from '../assets/peer-room.mjs';
import { ISLANDS, CAP, LIMIT, isValid, play } from './rules.mjs';

const index = (value) => Number.isInteger(value) && value >= 0 && value < ISLANDS.length;

function validateOrder(state, action) {
  if (!action || typeof action !== 'object' || Array.isArray(action)) return false;
  const fields = Object.keys(action).length;
  if (action.type === 'end') return fields === 1;
  if (action.type === 'recruit') return fields === 2 && index(action.to);
  return action.type === 'sail' && fields === 4 && index(action.from) && index(action.to)
    && Number.isInteger(action.amount) && action.amount >= 1 && action.amount < CAP;
}

export { createCode };

export function connect(options) {
  return createPeerRoom(options, {
    namespace: 'crown-tide-v1-',
    storagePrefix: 'crowntide:v1',
    maxRevision: LIMIT * 9,
    maxSnapshotBytes: 4096,
    isValid,
    validateOrder: (state, action) => validateOrder(state, action),
    canSubmit: (state, action, remote) => (state.turn === 2) === remote
      && (!remote || play(state, action) !== null),
    apply: (state, action) => {
      const next = play(state, action);
      return next ? { state: next, action } : null;
    },
    replay: (state, action) => validateOrder(state, action) ? play(state, action) : null,
  });
}
