/* Charleston Checkers rules: American checkers (English draughts) on the 32 dark squares.
   Loaded as a plain script by the page (window.CK) and by BDB's worker (importScripts), so both use the same rules.

   Squares 0..31: row r = s >> 2 (row 0 is Orange's back row), column c = 2*(s & 3) + (r & 1), so a1 (r0, c0) is dark.
   Pieces: 1 Orange man, 2 Orange king, -1 Ivory man, -2 Ivory king. Side 1 is Orange (moves first), -1 is Ivory.
   Jumps are forced, a jump must be finished, and a man that reaches the far row is crowned and his move ends there. */
(function(G){
  const N = 32, DEAD = 9;
  const RC = s => { const r = s >> 2; return [r, 2 * (s & 3) + (r & 1)]; };
  const IDX = (r, c) => (r < 0 || r > 7 || c < 0 || c > 7 || ((r + c) & 1)) ? -1 : r * 4 + (c >> 1);
  const DIRS = [[1,-1],[1,1],[-1,-1],[-1,1]];
  const NB = [], JP = [];
  for (let s = 0; s < N; s++){
    const [r, c] = RC(s);
    NB.push(DIRS.map(([dr, dc]) => IDX(r + dr, c + dc)));
    JP.push(DIRS.map(([dr, dc]) => IDX(r + 2*dr, c + 2*dc)));
  }
  const DIRS_OF = {1:[0,1], '-1':[2,3], 2:[0,1,2,3], '-2':[0,1,2,3]};
  const crowns = (p, s) => (p === 1 && (s >> 2) === 7) || (p === -1 && (s >> 2) === 0);

  function start(){
    const b = new Int8Array(N);
    for (let s = 0; s < 12; s++) b[s] = 1;
    for (let s = 20; s < 32; s++) b[s] = -1;
    return b;
  }

  // every legal move for side: jumps if there are any (forced), otherwise plain steps
  function moves(b, side){
    const out = [];
    for (let s = 0; s < N; s++){
      const p = b[s]; if (!p || (p > 0) !== (side > 0)) continue;
      b[s] = 0;
      jumps(b, s, s, p, [], [], [], out);
      b[s] = p;
    }
    if (out.length) return out;
    for (let s = 0; s < N; s++){
      const p = b[s]; if (!p || (p > 0) !== (side > 0)) continue;
      for (const d of DIRS_OF[p]){
        const t = NB[s][d];
        if (t >= 0 && b[t] === 0) out.push({from:s, to:t, path:[t], caps:[], capv:[], piece:p, crown:crowns(p, t)});
      }
    }
    return out;
  }
  function jumps(b, from, at, p, path, caps, capv, out){
    let any = false;
    for (const d of DIRS_OF[p]){
      const m = NB[at][d], l = JP[at][d];
      if (l < 0) continue;
      const v = b[m];
      if (v === 0 || v === DEAD || (v > 0) === (p > 0) || b[l] !== 0) continue;
      any = true;
      b[m] = DEAD; path.push(l); caps.push(m); capv.push(v);
      const crown = crowns(p, l);
      if (crown || !jumps(b, from, l, p, path, caps, capv, out))
        out.push({from, to:l, path:path.slice(), caps:caps.slice(), capv:capv.slice(), piece:p, crown});
      path.pop(); caps.pop(); capv.pop(); b[m] = v;
    }
    return any;
  }
  function make(b, mv){
    b[mv.from] = 0;
    for (const c of mv.caps) b[c] = 0;
    b[mv.to] = mv.crown ? mv.piece * 2 : mv.piece;
  }
  function unmake(b, mv){
    b[mv.to] = 0;
    for (let i = 0; i < mv.caps.length; i++) b[mv.caps[i]] = mv.capv[i];
    b[mv.from] = mv.piece;
  }

  // Zobrist keys from a fixed seed, so the page and the worker hash a position the same way
  let seed = 0x2b0d2b;
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) | 0; };
  const PK = v => v === 1 ? 0 : v === 2 ? 1 : v === -1 ? 2 : 3;
  const Z1 = [], Z2 = [];
  for (let s = 0; s < N; s++){ Z1.push([rnd(), rnd(), rnd(), rnd()]); Z2.push([rnd(), rnd(), rnd(), rnd()]); }
  const ZS1 = rnd(), ZS2 = rnd();
  function hash(b, side){
    let h1 = 0, h2 = 0;
    for (let s = 0; s < N; s++){ const v = b[s]; if (v){ h1 ^= Z1[s][PK(v)]; h2 ^= Z2[s][PK(v)]; } }
    if (side < 0){ h1 ^= ZS1; h2 ^= ZS2; }
    return [h1, h2];
  }

  // board numbering 1..32, Orange's back row is 1..4
  const num = s => s + 1;
  const note = mv => mv.caps.length ? [mv.from, ...mv.path].map(num).join('x') : num(mv.from) + '-' + num(mv.to);

  G.CK = {N, DEAD, RC, IDX, NB, JP, DIRS_OF, crowns, start, moves, make, unmake, hash, Z1, Z2, ZS1, ZS2, PK, num, note};
})(typeof self !== 'undefined' ? self : this);
