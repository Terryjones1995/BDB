/* BDB Shred music: the synth band (drums, bass, rhythm guitar, the lead you play), the song writer for originals,
   the arranger that turns a classic tune into a rock song, and the chart maker for each difficulty. */

const DIFFS = {easy:{name:'Easy', lanes:3, look:2.1, gap:8, grid:4, chords:false, lose:.035}, medium:{name:'Medium', lanes:4, look:1.75, gap:3, grid:2, chords:false, lose:.05},
  hard:{name:'Hard', lanes:5, look:1.45, gap:2, grid:2, chords:false, lose:.06}, expert:{name:'Expert', lanes:5, look:1.2, gap:1, grid:1, chords:true, lose:.07}};
const PLAN = [['intro',4],['verse',8],['chorus',8],['verse',8],['chorus',8],['solo',8],['chorus',8],['outro',4]];
const SCALES = {minPent:[0, 3, 5, 7, 10], majPent:[0, 2, 4, 7, 9], blues:[0, 3, 5, 6, 7, 10], phryg:[0, 1, 3, 5, 7, 8, 10]};
function rngOf(seed){ let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

/* each style: tempo range, scale, chord progressions, how busy the lead is per section (quarter, eighth, sixteenth odds),
   and how the drums, bass and rhythm guitar play */
const STYLES = {
  rock:  {name:'Rock', bpm:[118, 150], scale:'minPent', progs:[[0,8,3,10],[0,10,8,10],[0,5,8,7],[0,3,8,10],[0,8,10,0],[0,0,8,10]], plan:PLAN,
          dens:{intro:[.8,.5,.12], verse:[.75,.45,.08], chorus:[.7,.22,0], solo:[.95,.85,.5], outro:[.8,.5,.1]}},
  punk:  {name:'Punk', bpm:[168, 192], scale:'majPent', progs:[[0,5,7,5],[0,7,9,5],[0,5,0,7],[9,5,0,7]], plan:PLAN,
          dens:{intro:[.85,.6,.05], verse:[.9,.7,.04], chorus:[.85,.4,0], solo:[.95,.85,.25], outro:[.85,.5,0]}},
  metal: {name:'Metal', bpm:[138, 170], scale:'phryg', progs:[[0,1,0,8],[0,5,3,1],[0,8,5,7],[0,0,1,0]], plan:PLAN,
          dens:{intro:[.9,.6,.3], verse:[.9,.7,.4], chorus:[.8,.4,.1], solo:[1,.95,.75], outro:[.9,.6,.2]}},
  ballad:{name:'Ballad', bpm:[74, 92], scale:'majPent', progs:[[0,7,9,5],[0,9,5,7],[9,5,0,7],[0,5,9,7]], plan:[['intro',4],['verse',8],['chorus',8],['solo',8],['chorus',8],['outro',4]],
          dens:{intro:[.6,.2,0], verse:[.6,.2,0], chorus:[.65,.15,0], solo:[.9,.6,.18], outro:[.6,.2,0]}},
  pop:   {name:'Pop rock', bpm:[110, 128], scale:'majPent', progs:[[0,7,9,5],[0,5,9,7],[9,5,0,7],[5,0,7,9]], plan:PLAN,
          dens:{intro:[.75,.4,.05], verse:[.75,.5,.06], chorus:[.7,.3,0], solo:[.95,.8,.35], outro:[.75,.4,0]}},
  boogie:{name:'Boogie', bpm:[128, 148], scale:'blues', progs:[[0,0,5,0,7,5,0,7],[0,5,0,0,5,5,0,7]], plan:PLAN,
          dens:{intro:[.8,.55,.1], verse:[.8,.55,.12], chorus:[.75,.35,.05], solo:[.95,.85,.45], outro:[.8,.5,.1]}}
};
// fill in tempo, key and chords for an original from its seed (the first five already have theirs)
function prepOriginal(o){
  if (o.prepped) return o;
  const st = STYLES[o.style || 'rock'], R2 = rngOf(o.seed * 7 + 1), pick = a => a[Math.floor(R2() * a.length)];
  if (!o.bpm) o.bpm = Math.round(st.bpm[0] + R2() * (st.bpm[1] - st.bpm[0]));
  if (!o.key) o.key = 38 + Math.floor(R2() * 8);
  if (!o.prog){ const v = pick(st.progs), c = pick(st.progs); o.prog = {intro:pick(st.progs), verse:v, chorus:c, solo:pick(st.progs), outro:[0,0,0,0]}; }
  o.prepped = true; return o;
}

/* ---------------- shared helpers for the band parts ---------------- */
function band(back, style, type, b, bars, s0, root, key, meter = 4){
  const add = (st, kind, extra) => back.push({step:s0 + st, kind, ...extra});
  const BS = meter * 4, last = b === bars - 1;
  const bassM = key + root - (key + root > 47 ? 12 : 0);
  if (type === 'intro' && b < 2){ add(0, 'crash'); add(0, 'kick'); if (meter === 4) add(8, 'kick'); for (let st = 0; st < BS; st += 4) add(st, 'hat'); add(0, 'chord', {m:bassM + 12, len:BS / 2 - 1}); add(BS / 2, 'chord', {m:bassM + 12, len:BS / 2 - 1}); return; }
  if (type === 'outro' && b >= bars - 2){ if (b === bars - 2){ add(0, 'crash'); add(0, 'kick'); for (let st = 4; st < BS; st += 4) add(st, 'tom', {p:st}); add(0, 'bass', {m:bassM, len:BS * 2 - 4}); add(0, 'chord', {m:bassM + 12, len:BS * 2 - 2}); } return; }
  // drums
  if (meter === 3){
    add(0, 'kick'); add(6, 'snare'); if (type !== 'verse') add(10, 'kick');
    for (let st = 0; st < 12; st += 2) add(st, 'hat', {open:type === 'chorus' && st % 4 === 2});
    if (b === 0) add(0, 'crash');
  } else if (style === 'metal'){
    const dbl = type === 'chorus' || type === 'solo';
    for (let st = 0; st < 16; st += dbl ? 1 : 2) if (dbl || st % 4 !== 2) add(st, 'kick', {soft:st % 2 === 1});
    add(4, 'snare'); add(12, 'snare'); for (let st = 0; st < 16; st += 4) add(st, 'hat');
    if (b === 0 || (type === 'chorus' && b % 4 === 0)) add(0, 'crash');
  } else if (style === 'ballad'){
    add(0, 'kick'); add(10, 'kick'); add(8, 'snare'); for (let st = 0; st < 16; st += 2) add(st, 'hat', {soft:true, open:type === 'chorus' && st === 14});
    if (b === 0) add(0, 'crash');
  } else if (style === 'punk'){
    for (let st = 0; st < 16; st += 4) add(st, 'kick'); [2, 6, 10, 14].forEach(st => add(st, 'snare', {soft:st !== 6 && st !== 14}));
    for (let st = 0; st < 16; st += 2) add(st, 'hat', {open:type === 'chorus'});
    if (b === 0 || b % 4 === 0) add(0, 'crash');
  } else if (style === 'pop' && type === 'chorus'){
    for (let st = 0; st < 16; st += 4) add(st, 'kick'); add(4, 'snare'); add(12, 'snare'); for (let st = 2; st < 16; st += 4) add(st, 'hat', {open:true});
    if (b % 4 === 0) add(0, 'crash');
  } else {
    const k = type === 'chorus' ? [0, 8, 10] : type === 'solo' ? [0, 3, 8, 11] : [0, 6, 8];
    k.forEach(st => add(st, 'kick'));
    if (last && type !== 'outro'){ add(4, 'snare'); [12, 13, 14, 15].forEach(st => add(st, 'snare', {soft:st !== 12})); }
    else { add(4, 'snare'); add(12, 'snare'); }
    const hs = type === 'solo' ? 1 : 2;
    for (let st = 0; st < 16; st += hs) add(st, 'hat', {open:type === 'chorus' && st % 4 === 2});
    if (b === 0 || (type === 'chorus' && b % 4 === 0)) add(0, 'crash');
  }
  // bass
  if (style === 'boogie' && meter === 4){ [0, 4, 7, 9, 10, 9, 7, 4].forEach((iv, i) => add(i * 2, 'bass', {m:bassM + iv, len:2})); }
  else if (style === 'ballad'){ add(0, 'bass', {m:bassM, len:7}); add(8, 'bass', {m:bassM, len:7}); }
  else for (let st = 0; st < BS; st += 2) add(st, 'bass', {m:bassM + (type === 'chorus' && st % 4 === 2 && style !== 'metal' ? 12 : 0), len:2});
  // rhythm guitar
  if (style === 'ballad' || type === 'chorus' && style !== 'metal' && style !== 'punk'){ add(0, 'chord', {m:bassM + 12, len:BS / 2 - 1}); add(BS / 2, 'chord', {m:bassM + 12, len:BS / 2 - 1}); }
  else if (style === 'metal'){ for (let st = 0; st < 16; st += 4){ add(st, 'chord', {m:bassM + 12, len:1.6, mute:true}); add(st + 2, 'chord', {m:bassM + 12, len:.8, mute:true}); add(st + 3, 'chord', {m:bassM + 12, len:.8, mute:true}); } }
  else if (style === 'punk'){ for (let st = 0; st < 16; st += 2) add(st, 'chord', {m:bassM + 12, len:1.8}); }
  else if (style === 'pop'){ for (let st = 2; st < 16; st += 4) add(st, 'chord', {m:bassM + 12, len:1.5}); }
  else if (style === 'boogie'){ for (let st = 0; st < 16; st += 2) add(st, 'chord', {m:bassM + 12, len:1.7, mute:true, iv:(st / 2) % 2 ? 9 : 7}); }
  else for (let st = 0; st < BS; st += 2) add(st, 'chord', {m:bassM + 12, len:1.6, mute:true});
}

/* ---------------- originals ---------------- */
function composeOriginal(song){
  prepOriginal(song);
  const style = song.style || 'rock', ST = STYLES[style], SC = SCALES[ST.scale], NS = SC.length, TOP = NS * 2;
  const semis = d => SC[((d % NS) + NS) % NS] + 12 * Math.floor(d / NS);
  const R = rngOf(song.seed), spb = 60 / song.bpm, s16 = spb / 4;
  const back = [], lead = [], DENS = ST.dens, plan = ST.plan;
  function rhythm(type){
    const [q, e, s] = DENS[type], out = [];
    for (let st = 0; st < 32; st++){ const p = st % 16 === 0 ? 1 : st % 4 === 0 ? q : st % 2 === 0 ? e : s; if (R() < p) out.push(st); }
    return out;
  }
  function contour(n){ const d = []; let dir = R() < .5 ? 1 : -1; for (let i = 0; i < n; i++){ if (R() < .3) dir = -dir; d.push(R() < .65 ? dir : 2 * dir); } return d; }
  const motifs = {};
  for (const [type] of plan) if (!motifs[type]){ const a = rhythm(type), b = rhythm(type); motifs[type] = {A:{r:a, c:contour(a.length)}, B:{r:b, c:contour(b.length)}}; }
  const chordTone = (root, near) => {
    let best = near, bd = 99;
    for (let d = 0; d <= TOP; d++){ const iv = ((semis(d) - root) % 12 + 12) % 12; if (iv === 0 || iv === 7 || iv === 3 || iv === 4){ const dd = Math.abs(d - near) + (iv === 0 ? 0 : .4); if (dd < bd){ bd = dd; best = d; } } }
    return best;
  };
  const mid = NS - 1;
  let bar = 0, deg = NS, starId = 0; const seen = {};
  const stars = new Set(['chorus1:0', 'verse2:1', 'solo1:2', 'chorus3:1', 'chorus2:1']);
  for (const [type, bars] of plan){
    seen[type] = (seen[type] || 0) + 1; const occ = seen[type], prog = song.prog[type];
    for (let b = 0; b < bars; b++) band(back, style, type, b, bars, (bar + b) * 16, prog[b % prog.length], song.key);
    const lb = type === 'intro' ? [2, 3] : type === 'outro' ? [0, 1] : null;
    for (let p = 0; p < bars / 2; p++){
      if (lb && !lb.includes(p * 2)) continue;
      const m = p === bars / 2 - 1 && bars > 4 ? motifs[type].B : motifs[type].A, lift = p === 1 && bars > 4 ? 2 : 0;
      const barA = bar + p * 2;
      deg = chordTone(prog[(p * 2) % prog.length], mid + lift);
      const isStar = stars.has(type + occ + ':' + p); if (isStar) starId++;
      m.r.forEach((st, i) => {
        if (i) deg = Math.max(0, Math.min(TOP, deg + m.c[i]));
        if (st % 16 === 0) deg = chordTone(prog[(p * 2 + st / 16) % prog.length], deg);
        lead.push({step:barA * 16 + st, deg, star:isStar ? starId : 0, sec:type});
      });
    }
    bar += bars;
  }
  lead.push({step:(bar - 2) * 16, deg:NS, star:0, sec:'outro', end:true});
  lead.sort((a, b) => a.step - b.step);
  const notes = lead.map((n, i) => {
    const nx = lead[i + 1], gap = nx ? nx.step - n.step : 24;
    const sus = n.end ? 24 : gap >= 6 && n.sec !== 'solo' ? Math.min(gap, 16) - 1 : 0;
    return {step:n.step, t:n.step * s16, midi:song.key + 24 + semis(n.deg), deg:n.deg, len:sus * s16, star:n.star, sec:n.sec};
  });
  return {song, spb, s16, back:back.sort((a, b) => a.step - b.step), notes, bars:bar, length:bar * 16 * s16, beat0:0};
}

/* ---------------- classics: parse the tune, find chords for it, build the band around it ---------------- */
const NOTE = {C:0, D:2, E:4, F:5, G:7, A:9, B:11};
function parseTune(str){
  const out = []; let step = 0;
  for (const tok of str.replace(/\|/g, ' ').trim().split(/\s+/)){
    const m = /^([A-G])([#b]?)(\d)(?:\/(\d+))?$/.exec(tok) || /^(r)()()(?:\/(\d+))?$/.exec(tok);
    if (!m) continue;
    const len = m[4] ? +m[4] : 2;
    if (m[1] !== 'r') out.push({step, len, midi:12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)});
    step += len;
  }
  return {notes:out, steps:step};
}
function harmonize(notes, bars, BS, tonic, minor){
  const cands = minor ? [[0, 1], [5, 1], [7, 0], [8, 0], [3, 0], [10, 0]] : [[0, 0], [5, 0], [7, 0], [9, 1], [2, 1], [4, 1]];
  const out = [];
  for (let b = 0; b < bars; b++){
    const w = new Array(12).fill(0);
    for (const n of notes){ const s = Math.max(n.step, b * BS), e = Math.min(n.step + n.len, (b + 1) * BS); if (e > s) w[((n.midi - tonic) % 12 + 12) % 12] += (e - s) * (n.step === b * BS ? 1.6 : 1); }
    let best = cands[0], bs = -1;
    cands.forEach(([r, mn], i) => {
      const tones = [r, (r + (mn ? 3 : 4)) % 12, (r + 7) % 12];
      let s = tones.reduce((a, t) => a + w[t], 0) - (i === 0 ? -1.2 : i === 2 ? -.5 : 0) * 1;
      if ((b === 0 || b === bars - 1) && i === 0) s += 6;
      if (s > bs){ bs = s; best = [r, mn]; }
    });
    out.push(best[0]);
  }
  return out;
}
function composeTune(song){
  const meter = song.meter === 3 ? 3 : 4, BS = meter * 4;
  const spb = 60 / song.bpm, s16 = spb / 4, R = rngOf(hash(song.id));
  const tune = parseTune(song.notes), tBars = Math.max(1, Math.ceil(tune.steps / BS));
  const last = tune.notes[tune.notes.length - 1];
  const tonicPC = song.tonic !== undefined ? NOTE[song.tonic] : last.midi % 12, minor = song.mode === 'minor';
  // the lead sits in guitar range: middle of the tune near G4
  const sorted = tune.notes.map(n => n.midi).sort((a, b) => a - b), med = sorted[sorted.length >> 1];
  const shift = Math.round((67 - med) / 12) * 12;
  const notes0 = tune.notes.map(n => ({...n, midi:n.midi + shift}));
  const key = 36 + ((tonicPC - 36) % 12 + 12) % 12 + (tonicPC < 4 ? 12 : 0);       // bass key between E2 and D#3
  let chords;
  if (song.chords){                                                                   // fixed chords, e.g. the Canon
    const per = song.chordSteps || BS; chords = [];
    for (let s = 0; s < tBars * BS; s += per) chords.push({step:s, root:song.chords[(s / per) % song.chords.length]});
  } else chords = harmonize(notes0, tBars, BS, tonicPC + 60, minor).map((r, b) => ({step:b * BS, root:r}));
  const rootAt = st => { let r = 0; for (const c of chords) if (c.step <= st) r = c.root; return r; };
  const passes = Math.max(1, Math.ceil(12 / tBars));
  const back = [], lead = []; let bar = 0, starId = 0;
  const style = song.style || 'rock';
  // intro
  for (let b = 0; b < 2; b++) band(back, style, 'intro', b, 4, (bar + b) * BS, chords[0].root, key, meter);
  bar += 2;
  const playTune = (pass, sec, starBars) => {
    const up = pass % 2 === 1 && sorted[sorted.length - 1] + shift + 12 <= 86 ? 12 : 0;
    let isStar = 0;
    for (let b = 0; b < tBars; b++){
      const base = b * BS, roots = chords.filter(c => c.step >= base && c.step < base + BS);
      if (roots.length <= 1) band(back, style, sec, b, tBars, (bar + b) * BS, rootAt(base), key, meter);
      else { // chord changes inside the bar: lay each half down separately
        const tmp = []; band(tmp, style, sec, b, tBars, 0, roots[0].root, key, meter);
        const tmp2 = []; band(tmp2, style, sec, b, tBars, 0, roots[1].root, key, meter);
        const half = roots[1].step - base;
        tmp.forEach(e => { if (e.step < half || e.kind !== 'bass' && e.kind !== 'chord') back.push({...e, step:e.step + (bar + b) * BS}); });
        tmp2.forEach(e => { if (e.step >= half && (e.kind === 'bass' || e.kind === 'chord')) back.push({...e, step:e.step + (bar + b) * BS}); });
      }
    }
    if (starBars) starId++, isStar = starId;
    for (const n of notes0) lead.push({step:bar * BS + n.step, midi:n.midi + up, len:n.len, sec, star:starBars && n.step < starBars * BS ? isStar : 0});
    bar += tBars;
  };
  for (let p = 0; p < passes; p++) playTune(p, p ? 'chorus' : 'verse', p === 1 ? 2 : 0);
  if (passes === 1) playTune(1, 'chorus', 2);
  // a guitar solo over the tune's chords
  const SC = minor ? SCALES.minPent : SCALES.majPent, semis = d => SC[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5);
  const soloBars = 8; let deg = 5; starId++; const soloStar = starId;
  for (let b = 0; b < soloBars; b++){
    const root = chords[Math.floor((b * BS) / BS) % chords.length].root;
    band(back, style, 'solo', b, soloBars, (bar + b) * BS, root, key, meter);
    for (let st = 0; st < BS; st++){
      const p = st === 0 ? 1 : st % 4 === 0 ? .92 : st % 2 === 0 ? .8 : .4;
      if (R() >= p) continue;
      deg = Math.max(0, Math.min(10, deg + (R() < .5 ? -1 : 1) * (R() < .7 ? 1 : 2)));
      if (st === 0){ let best = deg, bd = 99; for (let d = 0; d <= 10; d++){ const iv = ((semis(d) - root) % 12 + 12) % 12; if ((iv === 0 || iv === 7) && Math.abs(d - deg) < bd){ bd = Math.abs(d - deg); best = d; } } deg = best; }
      lead.push({step:(bar + b) * BS + st, midi:tonicPC + 60 + semis(deg) - (tonicPC > 7 ? 12 : 0), len:1, sec:'solo', star:b === 2 || b === 3 ? soloStar : 0});
    }
  }
  bar += soloBars;
  for (let p = 0; p < passes; p++) playTune(p + 1, 'chorus', p === passes - 1 ? 2 : 0);
  // outro: the last chord rings with the tonic up top
  for (let b = 0; b < 2; b++) band(back, style, 'outro', b, 2, (bar + b) * BS, 0, key, meter);
  lead.push({step:bar * BS, midi:tonicPC + 60 + (tonicPC > 7 ? -12 : 0) + (med + shift >= 72 ? 12 : 0), len:BS * 2 - 2, sec:'outro', star:0, end:true});
  bar += 2;
  lead.sort((a, b) => a.step - b.step);
  // drop notes that land on top of each other
  const clean = lead.filter((n, i) => !i || n.step !== lead[i - 1].step);
  const notes = clean.map((n, i) => {
    const nx = clean[i + 1], gap = nx ? nx.step - n.step : 24;
    const sus = n.end ? n.len : n.len >= 6 && n.sec !== 'solo' ? Math.min(n.len, gap, 16) - 1 : 0;
    return {step:n.step, t:n.step * s16, midi:n.midi, deg:n.midi, len:Math.max(0, sus) * s16, star:n.star, sec:n.sec};
  });
  return {song, spb, s16, back:back.sort((a, b) => a.step - b.step), notes, bars:bar, length:bar * BS * s16, beat0:0, meter};
}
function compose(song){ return song.notes && typeof song.notes === 'string' ? composeTune(song) : composeOriginal(song); }

function chart(comp, diff){
  const D = DIFFS[diff], out = []; let lastStep = -99;
  for (const n of comp.notes){
    if (n.step % D.grid) continue;
    if (n.step - lastStep < D.gap) continue;
    out.push({...n}); lastStep = n.step;
  }
  // each pitch gets a lane in order, split so every lane gets about the same share of notes
  const uniq = [...new Set(out.map(n => n.deg))].sort((a, b) => a - b), cnt = uniq.map(d => out.filter(n => n.deg === d).length), laneOf = {};
  let run = 0; uniq.forEach((d, i) => { const mid = run + cnt[i] / 2; laneOf[d] = Math.min(D.lanes - 1, Math.floor(mid / out.length * D.lanes)); run += cnt[i]; });
  for (let i = 1; i < uniq.length; i++) if (laneOf[uniq[i]] < laneOf[uniq[i - 1]]) laneOf[uniq[i]] = laneOf[uniq[i - 1]];
  // if a lane ended up with nothing (a tune that sits on a few notes), spread the pitches evenly instead
  const used = new Set(uniq.map(d => laneOf[d]));
  if (used.size < D.lanes && uniq.length >= D.lanes) uniq.forEach((d, i) => laneOf[d] = Math.round(i * (D.lanes - 1) / (uniq.length - 1)));
  out.forEach((n, i) => { n.lane = laneOf[n.deg]; n.i = i; n.lanes = [n.lane]; });
  if (D.chords) out.forEach(n => { if (((n.len > 0 && n.step % 16 === 0) || (n.sec === 'chorus' && n.step % 8 === 0)) && n.sec !== 'outro'){ const o = n.lane >= 2 ? n.lane - 2 : n.lane + 2; n.lanes = [n.lane, o].sort((a, b) => a - b); } });
  if (diff === 'easy') out.forEach(n => { if (n.len) n.len = Math.max(comp.spb * 1.5, n.len); });
  return out;
}

/* ---------------- the synth band ---------------- */
let ctx = null, master = null, drumBus, gtrBus, leadBus, songBus, songFilter, noiseBuf, curve;
function initAudio(){
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)({latencyHint:'interactive'});
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6; comp.attack.value = .003;
  master = ctx.createGain(); master.gain.value = BDB.sfx.muted ? 0 : .62; master.connect(comp).connect(ctx.destination);
  drumBus = ctx.createGain(); drumBus.gain.value = .9; drumBus.connect(master);
  gtrBus = ctx.createGain(); gtrBus.gain.value = .55; gtrBus.connect(master);
  leadBus = ctx.createGain(); leadBus.gain.value = .75; leadBus.connect(master);
  // your own music plays through this, straight to the speakers (no compressor), muffled for a moment on a miss
  songFilter = ctx.createBiquadFilter(); songFilter.type = 'lowpass'; songFilter.frequency.value = 20000;
  songBus = ctx.createGain(); songBus.gain.value = BDB.sfx.muted ? 0 : 1; songFilter.connect(songBus).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  curve = new Float32Array(1024); for (let i = 0; i < 1024; i++){ const x = i / 512 - 1; curve[i] = Math.tanh(x * 6) * .9; }
}
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
function noise(t, type, f, q, vol, dec, bus = drumBus){
  const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dec);
  s.connect(fl).connect(g).connect(bus); s.start(t, Math.random() * 1.5); s.stop(t + dec + .03);
}
function tone(t, type, f0, f1, vol, dec, bus = drumBus){
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dec * .4);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dec);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dec + .03);
}
function play(ev, t, s16){
  switch (ev.kind){
    case 'kick': tone(t, 'sine', 150, 42, ev.soft ? .7 : 1, ev.soft ? .2 : .34); break;
    case 'snare': noise(t, 'bandpass', 1900, .7, ev.soft ? .3 : .55, .17); tone(t, 'triangle', 190, 0, ev.soft ? .15 : .3, .09); break;
    case 'hat': noise(t, 'highpass', 8000, .5, ev.open ? .12 : ev.soft ? .05 : .09, ev.open ? .2 : .04); break;
    case 'crash': noise(t, 'highpass', 4500, .3, .2, 1.5); break;
    case 'tom': tone(t, 'sine', 220 - ev.p * 6, 90, .7, .3); break;
    case 'bass': {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), dur = ev.len * s16;
      o.type = 'sawtooth'; o.frequency.value = hz(ev.m); f.type = 'lowpass'; f.frequency.value = 480;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.42, t + .006); g.gain.setTargetAtTime(0, t + dur * .85, .03);
      o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + dur + .2); break;
    }
    case 'chord': {
      const dur = ev.len * s16, sh = ctx.createWaveShaper(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      sh.curve = curve; f.type = 'lowpass'; f.frequency.value = ev.mute ? 900 : 2600;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(ev.mute ? .2 : .16, t + .008); g.gain.setTargetAtTime(0, t + dur, ev.mute ? .02 : .12);
      sh.connect(f).connect(g).connect(gtrBus);
      for (const [iv, dt] of [[0, -6], [ev.iv || 7, 5], [12, 3]]){ const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(ev.m + iv); o.detune.value = dt; const pre = ctx.createGain(); pre.gain.value = .35; o.connect(pre).connect(sh); o.start(t); o.stop(t + dur + .6); }
      break;
    }
  }
}
// the lead guitar: only sounds when you hit the note, and rings while you hold it
function leadOn(midis){
  if (!ctx) return () => {};
  const t = ctx.currentTime, sh = ctx.createWaveShaper(), f = ctx.createBiquadFilter(), g = ctx.createGain(), oscs = [];
  sh.curve = curve; f.type = 'lowpass'; f.frequency.value = 3400; f.Q.value = 1.2;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.3, t + .005); g.gain.setTargetAtTime(.2, t + .05, .25);
  sh.connect(f).connect(g).connect(leadBus);
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(14, t + .6); lfo.connect(lg); lfo.start(t);
  for (const m of midis) for (const [type, dt] of [['sawtooth', -5], ['square', 6]]){
    const o = ctx.createOscillator(), pre = ctx.createGain(); o.type = type; o.frequency.value = hz(m); o.detune.value = dt; lg.connect(o.detune);
    pre.gain.value = .28 / midis.length; o.connect(pre).connect(sh); o.start(t); oscs.push(o);
  }
  let done = false;
  const stop = (tail = .07) => { if (done) return; done = true; const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(g.gain.value, n); g.gain.linearRampToValueAtTime(0, n + tail); oscs.forEach(o => o.stop(n + tail + .02)); lfo.stop(n + tail + .02); };
  return stop;
}
function clunk(){ if (!ctx) return; const t = ctx.currentTime; noise(t, 'bandpass', 320, 1.5, .5, .09, leadBus); tone(t, 'sawtooth', 82, 70, .18, .12, leadBus); }
function muffle(){ if (!songFilter) return; const t = ctx.currentTime; songFilter.frequency.cancelScheduledValues(t); songFilter.frequency.setValueAtTime(650, t); songFilter.frequency.exponentialRampToValueAtTime(20000, t + .45); }
function crowd(t, dur, vol){ const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 1200; f.Q.value = .4;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .5); g.gain.linearRampToValueAtTime(0, t + dur); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + .1); }
function sadTrombone(){ const t = ctx.currentTime; [[62,0],[61,.45],[60,.9],[59,1.35]].forEach(([m, d], i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz(m), t + d); if (i === 3) o.frequency.linearRampToValueAtTime(hz(57.5), t + d + 1); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.12, t + d + .05); g.gain.linearRampToValueAtTime(0, t + d + (i === 3 ? 1.1 : .42)); o.connect(g).connect(master); o.start(t + d); o.stop(t + d + 1.2); }); }
