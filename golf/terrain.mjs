/* Turns a hole from course.mjs into land: a 1 m height grid and a 1 m surface grid, plus the trees.
   Pure JavaScript (no three.js) so node can run it, and so BDB can plan shots with the same ground everyone plays on.
   World units are metres, z toward the green, y up. Looking down the hole (+z) in three.js, +x is on your LEFT,
   so the course's 'right' (+x in course.mjs) becomes -x here. */

export const YD = .9144;
export const OB = 0, DEEP = 1, ROUGH = 2, FAIRWAY = 3, FRINGE = 4, GREEN = 5, SAND = 6, WATER = 7, TEE = 8, PATH = 9;
export const LIE = ['Out of bounds', 'Deep rough', 'Rough', 'Fairway', 'Fringe', 'Green', 'Bunker', 'Water', 'Tee box', 'Cart path'];
// landmarks: the ground each one needs around its middle (half width, behind, in front), how far trees keep off it, and how much open view it gets in front
export const MARKS = {
  clubhouse: {w: 27, b: 8, f: 21, clear: 5, open: 18}, castle: {w: 22, b: 24, f: 15, clear: 4, open: 10}, clocktower: {w: 11.5, b: 4, f: 4, clear: 3, open: 4}, standl: {w: 13.5, b: 4, f: 5, clear: 4, open: 8}, standr: {w: 13.5, b: 4, f: 5, clear: 4, open: 8}, board: {w: 5, b: 1, f: 1, clear: 4, open: 12},
  pavilion: {w: 7.5, b: 5, f: 5, clear: 4, open: 10}, buggy: {w: 1.2, b: 2, f: 2, clear: 3, wild: true}, pillbox: {w: 6, b: 6, f: 8, clear: 4, open: 8}, mill: {w: 6, b: 6, f: 6, clear: 6, open: 12}, truck: {w: 1.5, b: 8.5, f: 9.2, clear: 4}, lookout: {w: 3.6, b: 3.6, f: 3.6, clear: 2, open: 3}, hoop: {w: 5.6, b: 5, f: 5, clear: 4, open: 12}, cabanas: {w: 10.5, b: 2.5, f: 7, clear: 4, open: 10}, sandcastle: {w: 12, b: 7, f: 8, clear: 4, open: 10},
  // these stand in or over water, or float, so the land stays as it is. y comes from the water or the bank
  lighthouse: {w: 11, b: 11, f: 11, wild: true, sea: 0}, boathouse: {w: 4.5, b: 9, f: 11, clear: 4, wild: true, sea: .42}, sailboat: {w: 0, b: 0, f: 0, clear: -1, wild: true, sea: 0}, bridge: {w: 1.7, b: 8, f: 8, clear: 2, wild: true, bank: true},
  balloon1: {w: 0, b: 0, f: 0, clear: -1, wild: true}, balloon2: {w: 0, b: 0, f: 0, clear: -1, wild: true}, balloon3: {w: 0, b: 0, f: 0, clear: -1, wild: true}};
const PAD = 70;          // playable land beyond the hole's outline (m)

// small seeded value noise
function hash2(x, z, s){ let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(s | 0, 1442695041); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function vnoise(x, z, s){
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, s), b = hash2(ix + 1, iz, s), c = hash2(ix, iz + 1, s), d = hash2(ix + 1, iz + 1, s);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
export function fbm(x, z, s){ return vnoise(x, z, s) * .55 + vnoise(x * 2.1, z * 2.1, s + 7) * .3 + vnoise(x * 4.3, z * 4.3, s + 13) * .15 - .5; }
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function buildHole(spec, index = 0, round = 0){
  const seed = index * 101 + 17;
  const pts = spec.path.map(([x, y]) => [-x * YD, y * YD]);
  const segs = [];
  let len = 0;
  for (let i = 1; i < pts.length; i++){
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az);
    segs.push({ax, az, dx: (bx - ax) / L, dz: (bz - az) / L, L, s0: len}); len += L;
  }
  const along = s => {
    s = Math.max(0, Math.min(len, s));
    let g = segs[segs.length - 1];
    for (const q of segs) if (s <= q.s0 + q.L){ g = q; break; }
    const t = s - g.s0;
    return {x: g.ax + g.dx * t, z: g.az + g.dz * t, dx: g.dx, dz: g.dz};
  };
  const place = (s, off) => { s = (s < 0 ? len / YD + s : s) * YD; const p = along(s); return {x: p.x - p.dz * off * YD, z: p.z + p.dx * off * YD, dx: p.dx, dz: p.dz, s}; };
  // nearest point on the centre line: distance, how far along, signed sideways offset (+ right)
  function nearest(x, z){
    let best = Infinity, bs = 0, side = 0;
    for (const g of segs){
      let t = (x - g.ax) * g.dx + (z - g.az) * g.dz;
      t = Math.max(0, Math.min(g.L, t));
      const px = g.ax + g.dx * t, pz = g.az + g.dz * t, d = Math.hypot(x - px, z - pz);
      if (d < best){ best = d; bs = g.s0 + t; side = (z - pz) * g.dx - (x - px) * g.dz; }   // + right of the line
    }
    return {d: best, s: bs, lat: side >= 0 ? best : -best};
  }

  const pin0 = pts[pts.length - 1], tee0 = pts[0];
  const gR = (spec.green && spec.green.r || 15) * YD;
  const fwHalf = (spec.fw || 34) * YD / 2;
  const fwStart = (spec.fwStart ?? 55) * YD;
  const gap = (spec.gap ?? 18) * YD;
  const hills = spec.hills ?? 2;
  const ocean = spec.ocean ? {sign: spec.ocean.side === 'right' ? 1 : -1, off: spec.ocean.off * YD} : null;
  const cartSide = (index % 2) ? 1 : -1;
  const shapes = (spec.bunkers || []).map(([s, off, r, st = 1]) => ({...place(s, off), rx: r * YD * st, rz: r * YD, kind: SAND}));
  const ponds = [], creeks = [], sides = [];
  for (const w of spec.water || []){
    if (w.pond){ const [s, off, r, st = 1] = w.pond; ponds.push({...place(s, off), rx: r * YD * st, rz: r * YD}); }
    if (w.creek){ const [s, wd] = w.creek; creeks.push({s: s * YD, w: wd * YD}); }
    if (w.side){ const [a, b, off, wd] = w.side; sides.push({a: a * YD, b: b * YD, off: off * YD, w: wd * YD}); }
  }
  const ellipse = (f, x, z, k) => {
    const rx = x - f.x, rz = z - f.z, u = rx * f.dx + rz * f.dz, v = rx * f.dz - rz * f.dx;
    const ang = Math.atan2(v, u);
    const wob = 1 + .14 * Math.sin(ang * 3 + k) + .08 * Math.sin(ang * 5 + k * 2);
    return Math.hypot(u / f.rx, v / f.rz) / wob;
  };
  // a bunker is a few overlapping scoops, so its edge has capes and bays like a real one
  for (const [i, b] of shapes.entries()){ const q = k => hash2(i * 7 + k, Math.round(b.s), seed + 61), n = b.rx * b.rz > 46 ? 3 : b.rx * b.rz > 30 ? 2 : 1, t = q(0) * 6.28; b.lobes = [{u: 0, v: 0, ru: b.rx * .80, rv: b.rz * .86}]; for (let k = 0; k < n; k++){ const a = t + k * (6.28 / n) + (q(k + 1) - .5) * 1.1, d = .52 + .22 * q(k + 5), r = .46 + .20 * q(k + 9); b.lobes.push({u: Math.cos(a) * b.rx * d, v: Math.sin(a) * b.rz * d, ru: b.rx * r, rv: b.rz * r}); } }
  const scoop = (b, x, z) => { const rx = x - b.x, rz = z - b.z, u = rx * b.dx + rz * b.dz, v = rx * b.dz - rz * b.dx; if (Math.abs(u) > b.rx * 1.6 || Math.abs(v) > b.rz * 1.6) return 9; let e = 0; for (const l of b.lobes) e += Math.exp(-7 * Math.hypot((u - l.u) / l.ru, (v - l.v) / l.rv)); return -Math.log(e) / 7 + (vnoise(x / 2.6, z / 2.6, seed + 63) - .5) * .16; };
  const greenEdge = (x, z) => {
    const a = Math.atan2(z - pin0[1], x - pin0[0]);
    const r = gR * (1 + .1 * Math.sin(a * 3 + index) + .06 * Math.sin(a * 5 + index * 2));
    return Math.hypot(x - pin0[0], z - pin0[1]) - r;   // < 0 inside
  };
  const teeDir = segs[0];
  const teeLocal = (x, z) => { const rx = x - tee0[0], rz = z - tee0[1]; return {u: rx * teeDir.dx + rz * teeDir.dz, v: rx * teeDir.dz - rz * teeDir.dx}; };

  // bounds of the playable grid
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of pts){ x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  x0 = Math.floor(x0 - PAD); x1 = Math.ceil(x1 + PAD); z0 = Math.floor(z0 - PAD); z1 = Math.ceil(z1 + PAD);
  const W = x1 - x0, H = z1 - z0;
  const hgt = new Float32Array((W + 1) * (H + 1));    // heights at grid corners
  const typ = new Uint8Array(W * H);                   // surface per 1 m square
  const lat = new Float32Array(W * H), sAl = new Float32Array(W * H);

  // the shape of the land before any features: rolling noise, the climb from tee to green, banks toward the trees
  const elevG = spec.green && spec.green.elev || 0, dip = spec.dip || 0, cliff = ocean && spec.cliff || 0;
  const edgeOf = nr => nr.lat * ocean.sign - ocean.off + Math.sin(nr.s / 23 + index) * 5;      // metres out past the edge of the land
  function baseHeight(x, z, nr){
    nr = nr || nearest(x, z);
    const tt = nr.s / len, prof = elevG * smooth(.25, .95, tt) - dip * Math.sin(Math.PI * smooth(.06, .90, tt)) ** 2;
    const fair = smooth(fwHalf, fwHalf + 40, nr.d);
    let h = prof + fbm(x / 90, z / 90, seed) * hills * 2.2 * (.45 + .55 * fair) + fbm(x / 25, z / 25, seed + 3) * .5 * fair;
    h += fbm(x / 34, z / 46, seed + 41) * .9 * (1 - smooth(len - gR - 45, len - gR - 12, nr.s));      // gentle rolls down the fairway, easing out before the green
    // grassy mounds frame the hole
    const side = smooth(fwHalf + 2, fwHalf + 13, nr.d) * (1 - smooth(fwHalf + gap + 24, fwHalf + gap + 46, nr.d));
    if (side > 0) h += side * Math.max(0, fbm(x / 21, z / 21, seed + 43) + .12) * 4.6;
    h += Math.min(7, Math.max(0, nr.d - fwHalf - gap - 6) * .08);
    if (ocean && !cliff && nr.lat * ocean.sign > ocean.off - 10) h = Math.min(h, (ocean.off + 6 - nr.lat * ocean.sign) * .25);   // falls away to the sea
    if (cliff){      // or stops dead at a rock face
      const o = edgeOf(nr) + (fbm(x / 7, z / 7, seed + 71) * 5 + fbm(x / 2.7, z / 2.7, seed + 73) * 1.6); h += .7 * smooth(-16, -5, o) * (1 - smooth(-3, 0, o));
      if (o > 0){ const ledge = (vnoise(x / 4.2, z / 4.2, seed + 75) - .5) * 2.2, k = smooth(0, 1, o / (3.4 + cliff * .16)); h = h + (-cliff - 2.4 + ledge + Math.max(0, vnoise(x / 3.1, z / 3.1, seed + 77) - .70) * 13 * (1 - smooth(7, 17, o)) - h) * k; } }
    return h;
  }
  const greenH = baseHeight(pin0[0], pin0[1]);
  const tilt = spec.green && spec.green.tilt || [0, 0];
  const gdx = segs[segs.length - 1].dx, gdz = segs[segs.length - 1].dz;
  const greenPlane = (x, z) => {
    const rx = x - pin0[0], rz = z - pin0[1];
    const fwd = rx * gdx + rz * gdz, right = rx * gdz - rz * gdx;
    return greenH + .35 + (right * tilt[0] + fwd * tilt[1]) / 100 + fbm(x / 9, z / 9, seed + 5) * .18;
  };
  // landmarks stand on levelled ground. f: metres beyond the pin (or beyond s yards along the hole), l: metres to the right, turn: extra turn. They face back down the hole.
  const marks = (spec.marks || []).map(m => { const b = m.s != null ? along((m.s < 0 ? len / YD + m.s : m.s) * YD) : {x: pin0[0], z: pin0[1], dx: gdx, dz: gdz}, f = m.f || 0, l = m.l || 0, x = b.x + b.dx * f - b.dz * l, z = b.z + b.dz * f + b.dx * l; return {clear: 4, open: 0, ...MARKS[m.k], ...m, x, z, ry: Math.atan2(-b.dx, -b.dz) + (m.turn || 0), y: baseHeight(x, z) + (m.up || 0)}; });
  const plot = (m, x, z, open = 0) => { const dx = x - m.x, dz = z - m.z, c = Math.cos(m.ry), s = Math.sin(m.ry), u = Math.abs(dx * c - dz * s) - m.w, v = dx * s + dz * c; return Math.hypot(Math.max(0, u), Math.max(0, -m.b - v, v - m.f - open)); };      // metres outside its plot
  const taken = (x, z, pad = 0) => marks.some(m => plot(m, x, z, m.open) < m.clear + pad);
  const teeH = baseHeight(tee0[0], tee0[1]) + 1.9;       // tees are built up, so you look down the hole
  // shorter tees further up, off to one side, for the look of it
  const pads = (spec.par === 3 ? [[21, -cartSide * 11]] : [[27, cartSide * 10.5], [46, -cartSide * 12]]).map(([u, v]) => { const x = tee0[0] + teeDir.dx * u + teeDir.dz * v, z = tee0[1] + teeDir.dz * u - teeDir.dx * v; return {u, v, x, z, y: baseHeight(x, z) + .75}; }).filter(q => q.u < len - gR - 50 && !shapes.some(b => scoop(b, q.x, q.z) < 2.2) && !ponds.some(p => ellipse(p, q.x, q.z, index + 3) < 1.5) && !(ocean && edgeOf(nearest(q.x, q.z)) > -14) && !creeks.some(c => Math.abs(c.s - q.u) < 14) && !sides.some(d => q.u > d.a - 12 && Math.abs(-q.v - d.off) < d.w / 2 + 9));
  const padAt = (q, tl) => Math.max(Math.abs(tl.u - q.u) - 4.6, Math.abs(tl.v - q.v) - 3.9);

  // what the ground is at any point (the grid below samples it)
  function classify(x, z, nr){
    nr = nr || nearest(x, z);
    let t = DEEP;
    const ge = greenEdge(x, z);
    const hw = fwHalf * (1 + .14 * (vnoise(nr.s / 30, nr.lat > 0 ? 1 : 5, seed) - .5) * 2) * (1 - .35 * smooth(len - gR - 60, len - gR, nr.s));
    if (nr.d < hw + gap + 2 * (vnoise(x / 14, z / 14, seed + 9) - .5) * 6 || ge < 14) t = ROUGH;
    if (nr.d < hw && nr.s > fwStart && nr.s < len - gR * .4) t = FAIRWAY;
    if (nr.s > len - gR - 14 && ge < 6 && nr.d < hw + 4 && fwStart < len) t = FAIRWAY;
    for (const b of shapes) if (scoop(b, x, z) < 1) t = SAND;
    let wet = false;
    for (const p of ponds) if (ellipse(p, x, z, index + 3) < 1) wet = true;
    for (const c of creeks){ const wob = Math.sin(nr.lat / 16 + index) * 3.6 + Math.sin(nr.lat / 5.3 + index * 2) * .6; if (Math.abs(nr.s - c.s + wob) < c.w / 2 && nr.d < 140) wet = true; }
    for (const sd of sides) if (nr.s > sd.a && nr.s < sd.b && Math.abs(nr.lat - sd.off + Math.sin(nr.s / 20) * 3) < sd.w / 2) wet = true;
    if (ocean){
      const o = edgeOf(nr);
      if (cliff){ if (o > 5) wet = true; else if (o > -2.5) t = DEEP; } else if (o > 0) wet = true; else if (o > -9 && t !== FAIRWAY) t = SAND;
    }
    if (wet) t = WATER;
    const tl = teeLocal(x, z);
    if (tl.u > -6 && tl.u < 12 && Math.abs(tl.v) < 6.5) t = TEE; else for (const q of pads) if (padAt(q, tl) < 0) t = FAIRWAY;
    if (ge < 2.4) t = FRINGE;
    if (ge < 0) t = GREEN;
    return t;
  }

  // pass 1: surfaces
  for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++){
    const x = x0 + cx + .5, z = z0 + cz + .5, i = cz * W + cx;
    const nr = nearest(x, z);
    lat[i] = nr.lat; sAl[i] = nr.s;
    typ[i] = (cx < 3 || cz < 3 || cx >= W - 3 || cz >= H - 3) ? OB : classify(x, z, nr);
  }

  // pass 2: heights at grid corners
  const typAt = (cx, cz) => typ[Math.max(0, Math.min(H - 1, cz)) * W + Math.max(0, Math.min(W - 1, cx))];
  // how close to water each corner is (for the banks)
  const wetNear = new Float32Array((W + 1) * (H + 1)), sandNear = new Float32Array((W + 1) * (H + 1));
  const R = 4;
  for (let cz = 0; cz <= H; cz++) for (let cx = 0; cx <= W; cx++){
    let w = 0, sd = 0, n = 0;
    for (let dz = -R; dz < R; dz++) for (let dx = -R; dx < R; dx++){ const k = Math.max(0, 1 - Math.hypot(dx + .5, dz + .5) / (R + .3)); if (!k) continue; const t = typAt(cx + dx, cz + dz); if (t === WATER) w += k; if (t === SAND) sd += k; n += k; }      // a round, soft brush, so banks and lips are smooth
    wetNear[cz * (W + 1) + cx] = w / n; sandNear[cz * (W + 1) + cx] = sd / n;
  }
  let waterY = Infinity;
  for (const p of ponds) waterY = Math.min(waterY, baseHeight(p.x, p.z) - .5);
  for (const c of creeks){ const q = along(c.s); waterY = Math.min(waterY, baseHeight(q.x, q.z) - .6); }
  for (const sd of sides){ const q = along((sd.a + sd.b) / 2); waterY = Math.min(waterY, baseHeight(q.x + q.dz * sd.off, q.z - q.dx * sd.off) - .5); }
  if (ocean) waterY = Math.min(waterY, -1.2 - cliff);
  if (waterY === Infinity) waterY = -50;
  for (const m of marks) m.y = Math.max(m.y, waterY + .3);
  for (let cz = 0; cz <= H; cz++) for (let cx = 0; cx <= W; cx++){
    const x = x0 + cx, z = z0 + cz, j = cz * (W + 1) + cx;
    const nr = nearest(x, z);
    let h = baseHeight(x, z, nr);
    const ge = greenEdge(x, z);
    if (ge < 9){ const k = 1 - smooth(-1, 9, ge); h = h + (greenPlane(x, z) - h) * k; }
    for (const m of marks) if (!m.wild){ const d = plot(m, x, z); if (d < 16) h += (m.y - h) * (1 - smooth(0, 16, d)) * smooth(3, 12, ge); }
    const tl = teeLocal(x, z);
    const tk = (1 - smooth(6.2, 12.5, Math.abs(tl.v))) * (1 - smooth(11, 21, tl.u)) * smooth(-15, -6, tl.u);
    if (tk > 0) h += (teeH - h) * tk;
    for (const q of pads){ const k = 1 - smooth(.4, 4.2, padAt(q, tl)); if (k > 0) h += (q.y - h) * k; }
    // bunkers dip in, water sinks below its surface with sloped banks
    const sn = sandNear[j];
    if (sn > 0 && ge > 1) h += .26 * Math.sin(Math.PI * smooth(0, .42, sn)) * (1 - smooth(.3, .45, sn)) - 1.15 * smooth(.22, .95, sn) * smooth(1, 4, ge);      // a raised lip, then down into the sand
    const wn = wetNear[j];
    if (wn > 0){ const bed = waterY - 1.3; if (!cliff || !ocean || nr.lat * ocean.sign < ocean.off - 8) h = h + (bed - h) * Math.min(1, wn * 1.6) * smooth(.2, 3, ge); }
    else if (h < waterY + .2 && waterY > -40) h = waterY + .2;
    if (ocean && nr.lat * ocean.sign > ocean.off + (cliff ? 24 : 9)) h = Math.min(h, waterY - 1.3);      // open sea right up to the edge of the map
    hgt[j] = h;
  }

  // the cart path: from beside the tee to beside the green, round water, sand and buildings, over creeks by a bridge
  const wetAt = (x, z) => { const fx = Math.max(0, Math.min(W - 1e-4, x - x0)), fz = Math.max(0, Math.min(H - 1e-4, z - z0)), i = Math.floor(fx), j = Math.floor(fz); return hgt[j * (W + 1) + i] < waterY + .12 || hgt[(j + 1) * (W + 1) + i + 1] < waterY + .12 || typ[j * W + i] === WATER; };
  const sheer = (x, z) => { let lo = 1e9, hi = -1e9; for (const [u, v] of [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]]){ const h = hgt[Math.max(0, Math.min(H, Math.round(z + v - z0))) * (W + 1) + Math.max(0, Math.min(W, Math.round(x + u - x0)))]; lo = Math.min(lo, h); hi = Math.max(hi, h); } return hi - lo > 2.2; };      // too close to a cliff for a cart
  const line = s => { let x = 0, z = 0, dx = 0, dz = 0; for (let k = -18; k <= 18; k += 6){ const q = s + k, p = along(q), e = q < 0 ? q : q > len ? q - len : 0; x += p.x + p.dx * e; z += p.z + p.dz * e; dx += p.dx; dz += p.dz; } const l = Math.hypot(dx, dz); return {x: x / 7, z: z / 7, dx: dx / l, dz: dz / l}; };      // the centre line with its corners rounded off
  const route = side => {
    const DS = 3, DL = 1.5, far = Math.min(62, fwHalf + gap + 36), N = Math.floor(far * 2 / DL), s0 = -12, s1 = len + 2, steps = Math.floor((s1 - s0) / DS), want = side * (fwHalf + gap * .6 + 6), cost = [], from = [];
    const spot = (k, j) => { const q = line(s0 + k * DS), l = -far + j * DL; return {x: q.x - q.dz * l, z: q.z + q.dx * l, l, s: s0 + k * DS, dx: q.dx, dz: q.dz}; };
    const price = q => {
      if (q.x < x0 + 7 || q.z < z0 + 7 || q.x > x1 - 7 || q.z > z1 - 7) return Infinity;
      let c = Math.abs(q.l - (q.s < 20 ? side * Math.max(17, Math.abs(want) * .7) : q.s > len - gR - 10 ? side * (gR + 14) : want)) * .16; const near = (r, n, f) => { for (let a = 0; a < n; a++){ const x = q.x + Math.cos(a * 6.28 / n) * r, z = q.z + Math.sin(a * 6.28 / n) * r; if (f(x, z)) return true; } return false; };
      if (wetAt(q.x, q.z) || near(3.2, 8, wetAt)){ if (!creeks.some(v => Math.abs(q.s - v.s) < v.w / 2 + 11) || ponds.some(p => ellipse(p, q.x, q.z, index + 3) < 1.25)) return Infinity; c += 14; }
      const tp = (x, z) => typAt(Math.floor(x - x0), Math.floor(z - z0)), hit = k => tp(q.x, q.z) === k || near(3, 8, (x, z) => tp(x, z) === k); if (hit(GREEN) || hit(FRINGE) || hit(TEE)) return Infinity; if (hit(SAND)) c += 45; if (tp(q.x, q.z) === FAIRWAY || near(2, 6, (x, z) => tp(x, z) === FAIRWAY)) c += 26;
      if (greenEdge(q.x, q.z) < 7) return Infinity; for (const m of marks) if (!m.wild && plot(m, q.x, q.z) < 2.5) return Infinity; if (q.s < 26 && Math.abs(q.l) < 15.5) return Infinity; if (ocean && edgeOf(nearest(q.x, q.z)) > (cliff ? -7 : -11)) return Infinity; if (cliff && sheer(q.x, q.z)) return Infinity; return c; };
    for (let k = 0; k <= steps; k++){ const row = new Float64Array(N + 1).fill(Infinity), b = new Int16Array(N + 1).fill(-1); let any = false; for (let j = 0; j <= N; j++){ const c = price(spot(k, j)); if (c === Infinity) continue; if (!k){ row[j] = c; any = true; continue; } for (let d = -2; d <= 2; d++){ const i = j + d; if (i < 0 || i > N || cost[k - 1][i] === Infinity) continue; const t = cost[k - 1][i] + c + d * d * 1.3; if (t < row[j]){ row[j] = t; b[j] = i; any = true; } } } if (!any) break; cost.push(row); from.push(b); }
    if (cost.length < 9) return {way: [], toll: 1e9};
    let k = cost.length - 1, j = cost[k].indexOf(Math.min(...cost[k])), out = []; const toll = cost[k][j] / cost.length + (steps + 1 - cost.length) * 2; for (; k >= 0; k--){ out.push(spot(k, j)); j = from[k][j]; } out.reverse();
    for (let t = 0; t < 4; t++) out = out.map((q, i) => i && i < out.length - 1 ? {...q, x: (out[i - 1].x + q.x * 2 + out[i + 1].x) / 4, z: (out[i - 1].z + q.z * 2 + out[i + 1].z) / 4} : q);
    return {toll, way: out.map((q, i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return {x: q.x, z: q.z, s: q.s, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l}; })};
  };
  const road = (() => { const a = route(cartSide); if (a.toll < 3) return a.way; const b = route(-cartSide); return b.toll < a.toll - .5 ? b.way : a.way; })();
  const near2 = (x, z, r) => { let best = r, at = null; for (let i = 1; i < road.length; i++){ const a = road[i - 1], b = road[i]; if (Math.abs(x - a.x) > r + 6 || Math.abs(z - a.z) > r + 6) continue; const ex = b.x - a.x, ez = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(x - a.x - ex * t, z - a.z - ez * t); if (d < best){ best = d; at = [i, t]; } } return [best, at]; };
  if (road.length){      // pave it, and level the ground across it
    const hAt = (x, z) => { const fx = Math.max(0, Math.min(W - 1e-4, x - x0)), fz = Math.max(0, Math.min(H - 1e-4, z - z0)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, w = W + 1; return (hgt[j * w + i] * (1 - u) + hgt[j * w + i + 1] * u) * (1 - v) + (hgt[(j + 1) * w + i] * (1 - u) + hgt[(j + 1) * w + i + 1] * u) * v; };
    for (const q of road) q.y = Math.max(hAt(q.x, q.z), waterY + .45); for (let t = 0; t < 3; t++) for (let i = 1; i < road.length - 1; i++) road[i].y = (road[i - 1].y + road[i].y * 2 + road[i + 1].y) / 4;
    const done = new Set(); for (const q of road) for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++){ const cx = Math.floor(q.x - x0) + dx, cz = Math.floor(q.z - z0) + dz, k = cz * W + cx; if (cx < 3 || cz < 3 || cx >= W - 3 || cz >= H - 3 || done.has(k)) continue; done.add(k);
      const t = typ[k]; if (near2(x0 + cx + .5, z0 + cz + .5, 1.35)[1] && (t === ROUGH || t === DEEP || t === FAIRWAY || t === SAND)) typ[k] = PATH;
      const [d, at] = near2(x0 + cx, z0 + cz, 4.2); if (at && wetNear[cz * (W + 1) + cx] < .02){ const y = road[at[0] - 1].y + (road[at[0]].y - road[at[0] - 1].y) * at[1], g = cz * (W + 1) + cx; hgt[g] += (y - hgt[g]) * (1 - smooth(1.4, 4.2, d)); } }
    // the bridge goes where the path meets the creek
    for (const m of marks) if (m.k === 'bridge' && creeks.length){ const c = creeks[0]; let q = null; for (const r of road) if (typAt(Math.floor(r.x - x0), Math.floor(r.z - z0)) === WATER && (!q || Math.abs(r.s - c.s) < Math.abs(q.s - c.s))) q = r; if (q){ const wet = road.filter(r => Math.abs(r.s - q.s) < 16 && typAt(Math.floor(r.x - x0), Math.floor(r.z - z0)) === WATER), a = wet[0], b = wet[wet.length - 1]; m.x = (a.x + b.x) / 2; m.z = (a.z + b.z) / 2; m.ry = Math.atan2(-q.dx, -q.dz); } }
  }

  // trees on the deep rough
  const trees = [];
  const theme = spec.theme || 'park';
  const density = theme === 'pine' ? .72 : theme === 'park' ? .54 : .36;
  for (let gz = 0; gz < H; gz += 6) for (let gx = 0; gx < W; gx += 6){
    const r1 = hash2(gx, gz, seed + 21), r2 = hash2(gx, gz, seed + 22), r3 = hash2(gx, gz, seed + 23);
    if (r1 > density) continue;
    const cx = Math.floor(gx + r2 * 6), cz = Math.floor(gz + r3 * 6);
    if (cx >= W || cz >= H) continue;
    let ok = true;
    for (let dz = -3; dz <= 3 && ok; dz += 3) for (let dx = -3; dx <= 3; dx += 3){ const t = typAt(cx + dx, cz + dz); if (t !== DEEP && t !== OB){ ok = false; break; } }
    if (!ok) continue;
    const x = x0 + cx + .5, z = z0 + cz + .5; if (taken(x, z) || cliff && edgeOf(nearest(x, z)) > -4) continue;
    const k = hash2(cx, cz, seed + 31);
    let kind = theme === 'pine' ? (k < .85 ? 'pine' : 'oak') : theme === 'park' ? (k < .65 ? 'oak' : 'pine') : (k < .6 ? 'palm' : k < .85 ? 'bush' : 'oak');
    const sz = .8 + hash2(cx, cz, seed + 32) * .5;
    const def = {pine: [15.5, 2.9], oak: [12, 4.2], palm: [12.5, 2.6], bush: [2.4, 1.8]}[kind];
    trees.push({x, z, y: 0, kind, h: def[0] * sz, r: def[1] * sz, trunk: kind === 'bush' ? 0 : .3 * sz, rot: k * Math.PI * 2});
  }

  const hole = {spec, index, name: spec.name, par: spec.par, tip: spec.tip, theme, len, pts, segs, x0, z0, W, H, hgt, typ, lat, sAl, waterY,
    tee: {x: tee0[0] + teeDir.dx * 3, z: tee0[1] + teeDir.dz * 3}, pin: {x: pin0[0], z: pin0[1]}, greenR: gR, fwHalf, gap, trees, ocean, along, nearest,
    baseHeight, cartSide, marks, taken, road, pads, cliff};
  for (const t of trees) t.y = heightAt(hole, t.x, t.z);
  hole.tee.y = heightAt(hole, hole.tee.x, hole.tee.z); hole.green = {x: pin0[0], z: pin0[1], y: heightAt(hole, pin0[0], pin0[1])};
  // where the cup is cut today: somewhere new each round, nearer the edge on harder courses, never on a slope or right by the fringe
  if (spec.tuck){ const q = k => hash2(k, index % 977, (round % 9973) + 7), s2 = [0, 0]; for (let t = 0; t < 26; t++){ const a = q(t * 2) * 6.2832, d = gR * spec.tuck * (.66 + .34 * q(t * 2 + 1)) * (t > 16 ? .6 : 1), x = pin0[0] + Math.cos(a) * d, z = pin0[1] + Math.sin(a) * d; let ok = greenEdge(x, z) < -2.3 && slopeAt(hole, x, z, s2) && Math.hypot(s2[0], s2[1]) < .052; for (let k = 0; k < 10 && ok; k++) ok = surfaceAt(hole, x + Math.cos(k * .628) * 1.7, z + Math.sin(k * .628) * 1.7) === GREEN; if (ok){ hole.pin.x = x; hole.pin.z = z; break; } } }
  hole.pin.y = heightAt(hole, hole.pin.x, hole.pin.z);
  for (const m of marks) if (m.wild) m.y = m.sea != null ? waterY + m.sea : m.bank ? Math.max(...[-1, 1].map(q => heightAt(hole, m.x + Math.sin(m.ry) * 7.2 * q, m.z + Math.cos(m.ry) * 7.2 * q))) - .05 : heightAt(hole, m.x, m.z) + (m.up || 0);
  // spatial index for trees (8 m cells)
  hole.treeGrid = new Map();
  trees.forEach((t, i) => { const k = Math.floor((t.x - x0) / 8) + ',' + Math.floor((t.z - z0) / 8); if (!hole.treeGrid.has(k)) hole.treeGrid.set(k, []); hole.treeGrid.get(k).push(i); });
  return hole;
}

export function heightAt(H, x, z){
  let fx = x - H.x0, fz = z - H.z0;
  fx = Math.max(0, Math.min(H.W - 1e-4, fx)); fz = Math.max(0, Math.min(H.H - 1e-4, fz));
  const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, w = H.W + 1, g = H.hgt;
  const a = g[iz * w + ix], b = g[iz * w + ix + 1], c = g[(iz + 1) * w + ix], d = g[(iz + 1) * w + ix + 1];
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
export function slopeAt(H, x, z, out){
  const e = .35;
  out[0] = (heightAt(H, x + e, z) - heightAt(H, x - e, z)) / (2 * e);
  out[1] = (heightAt(H, x, z + e) - heightAt(H, x, z - e)) / (2 * e);
  return out;
}
export function surfaceAt(H, x, z){
  const cx = Math.floor(x - H.x0), cz = Math.floor(z - H.z0);
  if (cx < 0 || cz < 0 || cx >= H.W || cz >= H.H) return OB;
  const t = H.typ[cz * H.W + cx]; if (t === OB || H.waterY < -40) return t;
  // what looks wet plays wet: banks slope away under the surface, so go by where the water actually reaches
  const y = heightAt(H, x, z); if (y < H.waterY - .01) return WATER;
  return t === WATER ? H.ocean ? SAND : ROUGH : t;
}
export function treesNear(H, x, z, fn){
  const gx = Math.floor((x - H.x0) / 8), gz = Math.floor((z - H.z0) / 8);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++){
    const l = H.treeGrid.get((gx + dx) + ',' + (gz + dz));
    if (l) for (const i of l) fn(H.trees[i], i);
  }
}
