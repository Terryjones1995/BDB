/* BDB Shred: play your own music. A song file from your computer is listened to right here in the browser
   (nothing is uploaded): it finds where the notes and drum hits start, how bright each one sounds (that picks the lane),
   which ones ring out (long notes) and the beat (for the frets). The file and what was found are kept in this browser
   (IndexedDB) so the song is there next time. */
window.ShredImport = (() => {
  const SR = 22050, N = 1024, HOP = 256, HOPS = HOP / SR;

  function fft(re, im){                    // in place, radix 2
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++){ let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j){ [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= n; len <<= 1){
      const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len){
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++){
          const a = i + k, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
          const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
        }
      }
    }
  }
  const tick = () => new Promise(r => setTimeout(r, 0));

  async function analyze(arrayBuffer, progress = () => {}){
    const decoder = new OfflineAudioContext(1, 1, SR);
    const buf = await decoder.decodeAudioData(arrayBuffer.slice(0));
    if (buf.duration > 12 * 60) throw new Error('That file is over 12 minutes long.');
    if (buf.duration < 10) throw new Error('That file is under 10 seconds long.');
    const len = buf.length, x = new Float32Array(len);
    for (let c = 0; c < buf.numberOfChannels; c++){ const d = buf.getChannelData(c); for (let i = 0; i < len; i++) x[i] += d[i] / buf.numberOfChannels; }
    const frames = Math.floor((len - N) / HOP), win = new Float32Array(N);
    for (let i = 0; i < N; i++) win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / (N - 1));
    const edges = [2, 7, 19, 47, 116, 279, 512], NB = edges.length - 1;
    const flux = new Float32Array(frames), cent = new Float32Array(frames), rms = new Float32Array(frames), low = new Float32Array(frames);
    let prev = new Float32Array(N / 2), cur = new Float32Array(N / 2);
    const re = new Float32Array(N), im = new Float32Array(N), logBin = new Float32Array(N / 2);
    for (let k = 1; k < N / 2; k++) logBin[k] = Math.log2(k);
    for (let f = 0; f < frames; f++){
      const o = f * HOP; let e = 0;
      for (let i = 0; i < N; i++){ const v = x[o + i]; re[i] = v * win[i]; im[i] = 0; e += v * v; }
      rms[f] = Math.sqrt(e / N);
      fft(re, im);
      let fl = 0, cw = 0, cs = 0, lowFl = 0;
      for (let b = 0; b < NB; b++){
        let bf = 0;
        for (let k = edges[b]; k < edges[b + 1]; k++){
          const m = Math.log1p(12 * Math.hypot(re[k], im[k])); cur[k] = m;
          const d = m - prev[k]; if (d > 0) bf += d;
          if (b >= 1 && b <= 4){ cw += m * logBin[k]; cs += m; }
        }
        bf /= Math.sqrt(edges[b + 1] - edges[b]);
        fl += bf; if (b <= 1) lowFl += bf;
      }
      flux[f] = fl; low[f] = fl > 0 ? lowFl / fl : 0; cent[f] = cs > 0 ? cw / cs : 0;
      const t = prev; prev = cur; cur = t;
      if (f % 600 === 0){ progress(f / frames * .9); await tick(); }
    }
    // onsets: peaks that stand out from the half second around them
    const W = 22, onsets = []; let sum = 0;
    const pre = new Float64Array(frames + 1); for (let f = 0; f < frames; f++) pre[f + 1] = pre[f] + flux[f];
    const gmean = pre[frames] / frames;
    let last = -99;
    for (let f = 2; f < frames - 2; f++){
      const a = Math.max(0, f - W), b = Math.min(frames, f + W + 1), mean = (pre[b] - pre[a]) / (b - a);
      const thr = mean * 1.3 + gmean * .12;
      if (flux[f] <= thr) continue;
      let peak = true; for (let k = f - 3; k <= f + 3; k++) if (k !== f && k >= 0 && k < frames && flux[k] > flux[f]) { peak = false; break; }
      if (!peak || f - last < 5) continue;
      onsets.push({f, s:flux[f] / (thr + 1e-6)}); last = f; sum += flux[f];
    }
    progress(.94); await tick();
    // strength as a percentile, so every song spreads the same way across difficulties
    const byS = onsets.map(o => o.s).sort((a, b) => a - b);
    onsets.forEach(o => { let lo = 0, hi = byS.length; while (lo < hi){ const m = (lo + hi) >> 1; if (byS[m] < o.s) lo = m + 1; else hi = m; } o.p = lo / Math.max(1, byS.length - 1); });
    // long notes: the sound keeps ringing until close to the next onset
    const out = onsets.map((o, i) => {
      const nx = onsets[i + 1], gap = ((nx ? nx.f : frames) - o.f) * HOPS;
      let len = 0;
      if (gap > .55){
        const pk = Math.max(...Array.from(rms.subarray(o.f, Math.min(frames, o.f + 6)))), endF = o.f + Math.floor(gap * .8 / HOPS);
        let s2 = 0, n2 = 0; for (let f = o.f + Math.floor(.12 / HOPS); f < endF && f < frames; f++){ s2 += rms[f]; n2++; }
        if (n2 && s2 / n2 > pk * .55) len = Math.min(3.5, gap - .18);
      }
      const c = cent.slice(o.f + 1, o.f + 4).reduce((a, b) => a + b, 0) / 3;
      return {t:+(o.f * HOPS + N / 2 / SR * .5).toFixed(3), p:+o.p.toFixed(3), c:+c.toFixed(3), lo:+low[o.f].toFixed(2), len:+len.toFixed(2)};
    });
    // the beat: the lag where the onset curve lines up with itself best, then the phase that hits the most onsets
    const maxF = Math.min(frames, Math.floor(90 / HOPS));
    let bestLag = 43, bestV = -1;
    for (let lag = Math.floor(60 / 185 / HOPS); lag <= Math.ceil(60 / 68 / HOPS); lag++){
      let v = 0; for (let f = 0; f + lag < maxF; f++) v += flux[f] * flux[f + lag];
      const bpm = 60 / (lag * HOPS); v *= Math.exp(-Math.pow(Math.log2(bpm / 120), 2) * .9);
      if (v > bestV){ bestV = v; bestLag = lag; }
    }
    let bestPh = 0, bp = -1;
    for (let ph = 0; ph < bestLag; ph++){ let v = 0; for (let f = ph; f < frames; f += bestLag) v += flux[f] + (flux[f + 1] || 0) * .5; if (v > bp){ bp = v; bestPh = ph; } }
    progress(1);
    return {v:1, dur:+buf.duration.toFixed(2), bpm:+(60 / (bestLag * HOPS)).toFixed(2), beat0:+(bestPh * HOPS).toFixed(3), onsets:out};
  }

  // notes for one difficulty: the strongest onsets win when two are too close together
  const LEVELS = {easy:{min:.6, gap:.6}, medium:{min:.38, gap:.3}, hard:{min:.15, gap:.16}, expert:{min:0, gap:.09}};
  function chartFor(an, diff, lanes, chords){
    const L = LEVELS[diff], cand = an.onsets.filter(o => o.p >= L.min && o.t > .3).sort((a, b) => b.p - a.p);
    const taken = [];
    const near = t => { let lo = 0, hi = taken.length; while (lo < hi){ const m = (lo + hi) >> 1; if (taken[m].t < t) lo = m + 1; else hi = m; } return (lo < taken.length && taken[lo].t - t < L.gap) || (lo > 0 && t - taken[lo - 1].t < L.gap); };
    for (const o of cand){ if (near(o.t)) continue; let lo = 0, hi = taken.length; while (lo < hi){ const m = (lo + hi) >> 1; if (taken[m].t < o.t) lo = m + 1; else hi = m; } taken.splice(lo, 0, o); }
    // brighter sounds sit further right, split so each lane gets about the same share
    const cs = taken.map(o => o.c).sort((a, b) => a - b), q = k => cs[Math.min(cs.length - 1, Math.floor(cs.length * k / lanes))];
    const cuts = []; for (let k = 1; k < lanes; k++) cuts.push(q(k));
    let star = 0, nextStar = 14;
    const notes = taken.map((o, i) => {
      let lane = 0; while (lane < lanes - 1 && o.c > cuts[lane]) lane++;
      const nx = taken[i + 1]; let len = o.len;
      if (len && nx && o.t + len > nx.t - .12) len = nx.t - .15 - o.t;
      if (len < .35) len = 0;
      return {t:o.t, step:0, len, deg:o.c, lane, lanes:[lane], star:0, sec:'verse', i, p:o.p, lo:o.lo};
    });
    // a few runs of star notes through the song
    for (let i = 0; i < notes.length; i++){ if (notes[i].t >= nextStar){ star++; for (let k = i; k < Math.min(notes.length, i + 7); k++) notes[k].star = star; nextStar = notes[i].t + 26; i += 6; } }
    if (chords) notes.forEach(n => { if (n.p > .9 && n.lo > .45 && lanes >= 4){ const o = n.lane >= 2 ? n.lane - 2 : n.lane + 2; n.lanes = [n.lane, o].sort((a, b) => a - b); } });
    return notes;
  }

  /* ---------- saved songs ---------- */
  let dbp = null, memory = new Map();
  function db(){
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      try { const r = indexedDB.open('bdb-shred', 1); r.onupgradeneeded = () => r.result.createObjectStore('songs', {keyPath:'id'}); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }
      catch(e){ rej(e); }
    }).catch(() => null);
    return dbp;
  }
  async function op(mode, fn){ const d = await db(); if (!d) return null; return new Promise((res, rej) => { const tx = d.transaction('songs', mode), st = tx.objectStore('songs'); const r = fn(st); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); }); }
  return {
    analyze, chartFor,
    async list(){ try { const all = await op('readonly', st => st.getAll()); if (all) return all.map(s => ({...s, blob:undefined})).sort((a, b) => a.added - b.added); } catch(e){} return [...memory.values()].map(s => ({...s, blob:undefined})); },
    async get(id){ try { const s = await op('readonly', st => st.get(id)); if (s) return s; } catch(e){} return memory.get(id) || null; },
    async put(s){ memory.set(s.id, s); try { await op('readwrite', st => st.put(s)); return true; } catch(e){ return false; } },
    async del(id){ memory.delete(id); try { await op('readwrite', st => st.delete(id)); } catch(e){} }
  };
})();
