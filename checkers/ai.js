/* BDB's checkers brain, run in a Web Worker so the board keeps moving while he thinks.
   Alpha-beta search with iterative deepening, a transposition table and forced-jump extension.
   Weaker levels score every move and then pick loosely (and sometimes blunder on purpose). */
importScripts('rules.js?v=1205');
const {N, NB, moves, make, unmake, Z1, Z2, ZS1, ZS2, PK} = self.CK;

const WIN = 30000, MAXPLY = 64;
const TT_BITS = 20, TT_MASK = (1 << TT_BITS) - 1;
const ttKey = new Int32Array(1 << TT_BITS), ttScore = new Int16Array(1 << TT_BITS), ttDepth = new Int8Array(1 << TT_BITS),
  ttFlag = new Uint8Array(1 << TT_BITS), ttBest = new Int8Array(1 << TT_BITS);   // flag 0 empty, 1 exact, 2 lower, 3 upper

// table helpers for the evaluation
const ROW = s => s >> 2, COL = s => 2 * (s & 3) + ((s >> 2) & 1);
const ADV = [0, 2, 4, 7, 10, 14, 20, 0];
const CEN = new Int8Array(N), DIST = [];
for (let s = 0; s < N; s++){
  const r = ROW(s), c = COL(s);
  CEN[s] = (r >= 2 && r <= 5 && c >= 2 && c <= 5) ? 4 : (c === 0 || c === 7) ? -3 : 0;
  DIST.push(Array.from({length:N}, (_, t) => Math.max(Math.abs(r - ROW(t)), Math.abs(c - COL(t)))));
}

function evaluate(b, side){
  let s = 0, wm = 0, wk = 0, bm = 0, bk = 0;
  for (let i = 0; i < N; i++){
    const v = b[i]; if (!v) continue;
    const r = i >> 2;
    if (v === 1){ wm++; s += 100 + ADV[r] + CEN[i] + (r === 0 ? 6 : 0); }
    else if (v === 2){ wk++; s += 165 + CEN[i] * 2; }
    else if (v === -1){ bm++; s -= 100 + ADV[7 - r] + CEN[i] + (r === 7 ? 6 : 0); }
    else { bk++; s -= 165 + CEN[i] * 2; }
  }
  const tot = wm + wk + bm + bk, mat = (wm - bm) * 100 + (wk - bk) * 165;
  // ahead: trade down. Late on, send the kings after whatever is left
  if (mat) s += Math.sign(mat) * (24 - tot) * 5;
  if (tot <= 9 && Math.abs(mat) >= 60){
    const lead = mat > 0 ? 1 : -1;
    for (let i = 0; i < N; i++){
      if (b[i] !== 2 * lead) continue;
      let best = 9;
      for (let j = 0; j < N; j++) if (b[j] && (b[j] > 0) !== (lead > 0) && DIST[i][j] < best) best = DIST[i][j];
      s -= lead * best * 4;
    }
  }
  return side > 0 ? s : -s;
}

let nodes = 0, deadline = 0, stopped = false, hist = new Set();
const pathKeys = new Int32Array(MAXPLY + 8);
const history = new Int32Array(N * N);

function keyAfter(h, mv, side, which){
  const Z = which ? Z2 : Z1;
  h ^= Z[mv.from][PK(mv.piece)];
  for (let i = 0; i < mv.caps.length; i++) h ^= Z[mv.caps[i]][PK(mv.capv[i])];
  h ^= Z[mv.to][PK(mv.crown ? mv.piece * 2 : mv.piece)];
  return h ^ (which ? ZS2 : ZS1);
}

function search(b, side, depth, alpha, beta, ply, h1, h2){
  if ((++nodes & 2047) === 0 && deadline && performance.now() > deadline) stopped = true;
  if (stopped) return 0;
  if (ply > 0){
    if (hist.has(h1)) return 0;                       // back to a position from the game: a draw
    for (let i = ply - 2; i >= 0; i -= 2) if (pathKeys[i] === h1) return 0;
  }
  const ms = moves(b, side);
  if (!ms.length) return -(WIN - ply);
  const jumping = ms[0].caps.length > 0;
  if ((depth <= 0 && !jumping) || ply >= MAXPLY) return evaluate(b, side);
  if (ms.length === 1 && ply > 0) depth++;            // forced moves cost nothing

  const ti = h1 & TT_MASK, a0 = alpha;
  let ttMove = -1;
  if (ttFlag[ti] && ttKey[ti] === h2){
    ttMove = ttBest[ti];
    if (ttDepth[ti] >= depth){
      const sc = ttScore[ti], f = ttFlag[ti];
      if (f === 1) return sc;
      if (f === 2 && sc >= beta) return sc;
      if (f === 3 && sc <= alpha) return sc;
    }
  }
  const order = ms.map((m, i) => ({m, i, k: (i === ttMove ? 1e9 : 0) + m.caps.length * 1e6 + (m.crown ? 5e5 : 0) + history[m.from * N + m.to]}));
  order.sort((a, b) => b.k - a.k);

  let best = -WIN - 1, bestI = order[0].i;
  pathKeys[ply] = h1;
  for (const {m, i} of order){
    make(b, m);
    const sc = -search(b, -side, depth - 1, -beta, -alpha, ply + 1, keyAfter(h1, m, side, 0), keyAfter(h2, m, side, 1));
    unmake(b, m);
    if (stopped) return 0;
    if (sc > best){ best = sc; bestI = i; }
    if (sc > alpha) alpha = sc;
    if (alpha >= beta){ if (!m.caps.length) history[m.from * N + m.to] += depth * depth; break; }
  }
  ttKey[ti] = h2; ttScore[ti] = Math.max(-32000, Math.min(32000, best)); ttDepth[ti] = Math.max(-1, Math.min(120, depth));
  ttFlag[ti] = best <= a0 ? 3 : best >= beta ? 2 : 1; ttBest[ti] = bestI;
  return best;
}

// score every root move at a fixed depth (weak levels pick from these)
function scoreAll(b, side, depth, h1, h2){
  return moves(b, side).map((m, i) => {
    make(b, m);
    const sc = -search(b, -side, depth - 1, -WIN - 1, WIN + 1, 1, keyAfter(h1, m, side, 0), keyAfter(h2, m, side, 1));
    unmake(b, m);
    return {m, i, sc};
  });
}

self.onmessage = e => {
  const {id, board, side, keys, h1, h2, lvl} = e.data;
  const b = Int8Array.from(board);
  hist = new Set(keys || []);
  hist.delete(h1);
  nodes = 0; stopped = false; deadline = 0; history.fill(0);
  const ms = moves(b, side);
  if (!ms.length){ self.postMessage({id, idx:-1}); return; }
  if (ms.length === 1){ self.postMessage({id, idx:0, score:null, depth:0}); return; }

  if (lvl.depth){
    // fixed-depth levels: look at everything, then play loose on purpose
    const all = scoreAll(b, side, lvl.depth, h1, h2).sort((a, b) => b.sc - a.sc);
    let pickI = 0;
    if (Math.random() < lvl.blunder) pickI = Math.floor(Math.random() * all.length);
    else {
      const near = all.filter(x => x.sc >= all[0].sc - lvl.margin);
      pickI = Math.floor(Math.random() * near.length);
    }
    self.postMessage({id, idx:all[pickI].i, score:all[0].sc, depth:lvl.depth});
    return;
  }
  // timed levels: iterative deepening until the time runs out
  deadline = performance.now() + lvl.ms;
  let bestI = 0, bestSc = null, done = 0;
  for (let d = 1; d <= 40; d++){
    const sc = search(b, side, d, -WIN - 1, WIN + 1, 0, h1, h2);
    if (stopped) break;
    const ti = h1 & TT_MASK;
    if (ttKey[ti] === h2) bestI = ttBest[ti];
    bestSc = sc; done = d;
    if (Math.abs(sc) > WIN - 200) break;               // found a forced result, no need to look deeper
    if (performance.now() > deadline - lvl.ms * .45) break;   // the next depth would not finish
  }
  self.postMessage({id, idx:bestI, score:bestSc, depth:done, nodes});
};
