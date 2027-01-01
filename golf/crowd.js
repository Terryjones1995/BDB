// The gallery. Everyone in it is one of four bodies (tools/crowd.py) in a mix of clothes, hats and hair, drawn together in a
// handful of calls. They sit or stand about, follow the ball with their heads, and clap, cheer or groan at what it does.
import * as THREE from 'three';
import {WX} from './weather.js';
import {heightAt, surfaceAt, treesNear, ROUGH, DEEP, FAIRWAY} from './terrain.mjs';

const VER = '?v=1';      // raise when crowd.gz changes
let data = null, loading = null; const half = THREE.DataUtils.toHalfFloat;
// a hole still opens without them if the file can't be fetched
export function loadCrowd(){ return loading || (loading = (async () => {
  const r = await fetch(new URL('./assets/crowd.gz', import.meta.url).href + VER); if (!r.ok) throw new Error('Could not load the crowd'); let b = await r.arrayBuffer(); const u = new Uint8Array(b, 0, 2);
  if (u[0] === 0x1f && u[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();      // some servers unpack .gz files on the way out
  const nh = new DataView(b).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, nh))), D = new Uint8Array(b, 8 + nh), nP = head.poses.length, bodies = {};
  for (const [k, B] of Object.entries(head.bodies)){
    let o = B.off; const n = B.n, take = c => { const a = D.subarray(o, o + c); o += c; return a; }, undo = z => z & 1 ? -(z + 1) / 2 : z / 2;      // numbers are stored as steps from the one before
    const wide = c => { const l = take(c), h = take(c), a = new Uint16Array(c); let v = 0; for (let i = 0; i < c; i++) a[i] = v += undo(l[i] | h[i] << 8); return a; }, thin = c => { const l = take(c), a = new Uint8Array(c); let v = 0; for (let i = 0; i < c; i++) a[i] = v += undo(l[i]); return a; }, weave = a => { const q = new Uint8Array(n * 4); a.forEach((s, j) => { for (let i = 0; i < n; i++) q[i * 4 + j] = s[i]; }); return new THREE.BufferAttribute(q, 4, true); };
    const aC = weave([take(n), take(n), take(n), take(n)]), aP = weave([take(n), take(n), take(n)]), P = []; for (let p = 0; p < nP; p++) P.push([wide(n), wide(n), wide(n), thin(n)]);
    const index = B.idx.map(c => new THREE.BufferAttribute(wide(c), 1)), rows = Math.ceil(n / 1024), px = new Uint16Array(1024 * rows * 2 * nP * 4), X = new Float32Array(n * 3), N = new Float32Array(n * 3);
    P.forEach(([x, y, z, ao], p) => {
      for (let i = 0; i < n; i++){ X[i * 3] = x[i] * B.sc + B.lo[0]; X[i * 3 + 1] = y[i] * B.sc + B.lo[1]; X[i * 3 + 2] = z[i] * B.sc + B.lo[2]; } N.fill(0);
      for (const ix of index){ const T = ix.array; for (let t = 0; t < T.length; t += 3){ const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, c]){ N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; } } }
      const r0 = p * 2 * rows; for (let i = 0; i < n; i++){ const at = ((r0 + (i >> 10)) * 1024 + (i & 1023)) * 4, bt = at + rows * 4096, l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let a = 0; a < 3; a++){ px[at + a] = half(X[i * 3 + a]); px[bt + a] = half(N[i * 3 + a] / l); } px[at + 3] = half(ao[i] / 31); } });
    const tex = new THREE.DataTexture(px, 1024, rows * 2 * nP, THREE.RGBAFormat, THREE.HalfFloatType); tex.needsUpdate = true; bodies[k] = {aC, aP, index, rows, tex, neck: B.neck.map(q => new THREE.Vector3(...q)), tall: B.tall};
  }
  data = {bodies, pose: Object.fromEntries(head.poses.map((n, i) => [n, i])), sits: head.poses.map(n => n.startsWith('sit') ? 1 : 0), nP};
})().catch(e => { loading = null; console.warn(e); })); }

/* ---------------- who is where ---------------- */
const TOPS = ['#e4e1d8', '#e4e1d8', '#e4e1d8', '#e8812f', '#e8812f', '#22395f', '#22395f', '#7ba6c4', '#86b0cc', '#c9604f', '#1f5743', '#d3ab50', '#c48796', '#8fbba8', '#9c3236', '#2a2c30', '#858c93', '#5d5480', '#3b7d97'], BOTTOMS = ['#bdac8c', '#bdac8c', '#d9d6cc', '#26334a', '#26334a', '#4d5257', '#232529', '#6a674d', '#8fa0b0', '#86755a'],
  SKINS = ['#c0937a', '#b88a6e', '#aa7a5c', '#8f6248', '#6b4631', '#482d20'], HAIRS = ['#1b1411', '#2e1e15', '#4f3421', '#7b5433', '#b08a52', '#d9bf88', '#6e2f19'], GREYS = ['#8d8d8b', '#c9c7c1', '#6a6864'], HATS = ['#e6e4dc', '#e6e4dc', '#22395f', '#e8812f', '#1f5743', '#9c3236', '#cbbb96', '#2a2c30'], SHOES = ['#dededa', '#dededa', '#3a3d42', '#6f543b', '#b9bec4'];
// stands, rope lines and everyone at the landmarks. spots: what loadMarks knows about each landmark
export function gallery(H, spots, r){
  const out = [], any = a => a[Math.floor(r() * a.length)], add = (x, y, z, ry, sit, row = 0) => { const k = r() < .55 ? (r() < .55 ? 'm1' : 'm2') : r() < .55 ? 'f1' : 'f2', f = k[0] === 'f', hat = r(), cap = hat < (f ? .22 : .46), sun = !cap && hat < (f ? .50 : .56), grey = k[1] === '2' && r() < .6, short = r() < .55, long = f && r() < .62, top = any(TOPS), bald = k === 'm2' && r() < .16;
    const tone = Math.floor(r() * SKINS.length);
    out.push({x, y, z, ry, sit, row, k, deck: y - heightAt(H, x, z) > .12, rank: r(), size: .955 + r() * .09, hide: (short ? 2 : 4) | (cap ? 0 : 8) | (sun ? 0 : 16) | (cap || sun || bald ? 32 : 0) | (bald ? 64 : 0) | (long ? 0 : 128) | (r() < .36 ? 0 : 256), sleeve: r() < .12 ? 1 : 0, beard: !f && r() < .32 ? 1 : 0, stripe: r() < .17 ? 1 : 0, ph: r(), cols: [top, any(BOTTOMS), SKINS[tone], grey ? any(GREYS) : tone > 2 ? any(HAIRS.slice(0, 2)) : any(HAIRS), any(HATS), any(SHOES), top === '#e4e1d8' ? any(TOPS.slice(3)) : '#e4e1d8']}); };
  for (const m of H.marks){ const c = Math.cos(m.ry), s = Math.sin(m.ry), at = (u, v) => [m.x + c * u + s * v, m.z - s * u + c * v];
    if (/^stand/.test(m.k)) for (let i = 0; i < 9; i++) for (let u = -12.5; u <= 12.5; u += .61){ if (r() > .76 || Math.abs(Math.abs(u) - 4.3) < .55) continue; const [x, z] = at(u + (r() - .5) * .10, 3.38 - .82 * i); add(x, m.y + .55 + .40 * i, z, m.ry + (r() - .5) * .3, 1, i); }
    for (const [u, y, v, a, sit] of spots(m.k) || []){ if (r() > (sit ? .62 : .94)) continue; const [x, z] = at(u, v); add(x, m.y + y, z, m.ry + a + (r() - .5) * .2, sit, 0); } }
  // people behind the ropes
  const clear = (x, z) => { const t = surfaceAt(H, x, z); if (t !== ROUGH && t !== DEEP && t !== FAIRWAY) return false; let ok = true; treesNear(H, x, z, q => { if (Math.hypot(q.x - x, q.z - z) < (q.kind === 'bush' ? q.r + .3 : q.trunk + .9)) ok = false; }); return ok; };
  for (const g of H.spec.gallery || []) for (const [x, z, ry, row] of ropeSpots(H, g, r)) if (r() < (g.fill || .8) && clear(x, z)) add(x, heightAt(H, x, z), z, ry + (r() - .5) * .35, 0, row);
  return out;
}
// a rope is a curve round the green, {arc: [from, to] in degrees from straight behind it, r: metres out from its edge}, or a line along the hole, {line: [from, to] metres, l: metres right}
const ropePath = (H, g) => { const P = []; if (g.arc){ const d = H.segs[H.segs.length - 1], a0 = Math.atan2(d.dx, d.dz), R = H.greenR + g.r, n = Math.max(2, Math.round((g.arc[1] - g.arc[0]) * Math.PI / 180 * R / 3.2)); for (let i = 0; i <= n; i++){ const a = a0 - (g.arc[0] + (g.arc[1] - g.arc[0]) * i / n) * Math.PI / 180; P.push([H.green.x + Math.sin(a) * R, H.green.z + Math.cos(a) * R, a + Math.PI]); } }
  else { const d = H.segs[0], n = Math.round((g.line[1] - g.line[0]) / 3.2), sg = Math.sign(g.l); for (let i = 0; i <= n; i++){ const s = g.line[0] + (g.line[1] - g.line[0]) * i / n; P.push([H.tee.x + d.dx * s - d.dz * g.l, H.tee.z + d.dz * s + d.dx * g.l, Math.atan2(d.dz * sg + d.dx * .45, -d.dx * sg + d.dz * .45)]); } } return P; };
function ropeSpots(H, g, r){ const P = ropePath(H, g), out = []; for (let row = 0; row < (g.rows || 2); row++) for (let i = 0; i < P.length - 1; i++){ const [x0, z0, a0] = P[i], [x1, z1, a1] = P[i + 1], L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / .66); for (let j = 0; j < n; j++){ const f = (j + .5 * (row % 2) + .25 + (r() - .5) * .3) / n, a = a0 + Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)) * f, nx = g.arc ? -Math.sin(a) : Math.sign(g.l) * (z0 - z1) / L, nz = g.arc ? -Math.cos(a) : Math.sign(g.l) * (x1 - x0) / L, b = .55 + row * .74 + (r() - .5) * .2; out.push([x0 + (x1 - x0) * f + nx * b, z0 + (z1 - z0) * f + nz * b, a, row]); } } return out; }
// posts and a drooping rope, as one mesh each
export function ropes(H, post, rope){
  const V = [], I = [], at = []; for (const g of H.spec.gallery || []){ const P = ropePath(H, g).map(([x, z]) => [x, heightAt(H, x, z), z]); at.push(...P);
    for (let i = 0; i < P.length - 1; i++){ const [a, b] = [P[i], P[i + 1]], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz), nx = dz / L * .011, nz = -dx / L * .011, K = 8, o = V.length / 3; for (let j = 0; j <= K; j++){ const f = j / K, x = a[0] + dx * f, z = a[2] + dz * f, y = a[1] + (b[1] - a[1]) * f + .90 - .17 * 4 * f * (1 - f); V.push(x + nx, y, z + nz, x, y + .011, z, x - nx, y, z - nz, x, y - .011, z); } for (let j = 0; j < K; j++) for (let q = 0; q < 4; q++){ const s = o + j * 4, n = (q + 1) % 4; I.push(s + q, s + 4 + q, s + n, s + n, s + 4 + q, s + 4 + n); } } }
  if (!at.length) return null; const G = new THREE.Group(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I); g.computeVertexNormals(); G.add(new THREE.Mesh(g, rope));
  const c = new THREE.CylinderGeometry(.020, .024, 1, 8); c.translate(0, .5, 0); const m = new THREE.InstancedMesh(c, post, at.length), q = new THREE.Matrix4(); at.forEach(([x, y, z], i) => m.setMatrixAt(i, q.makeTranslation(x, y - .03, z))); m.frustumCulled = false; G.add(m); return G;
}
// everyone standing on the grass darkens it at their feet, and throws a soft shadow the shape of a person
export function paintFolk(folk, a, map, k){ a.fillStyle = 'rgba(0,0,0,.6)'; for (const p of folk){ if (p.sit || p.deck) continue; const [x, y] = map([p.x, p.z]); a.beginPath(); a.arc(x, y, .36 * k, 0, 7); a.fill(); } }
// golf umbrellas, for about half of them. They go up when it starts to rain, not all at once, and come down after
const BROLLY = [['#e8812f', '#f4f1e8'], ['#1f5743', '#f4f1e8'], ['#22395f', '#f4f1e8'], ['#22395f', '#22395f'], ['#9c3236', '#f4f1e8'], ['#2a2c30', '#2a2c30'], ['#d3ab50', '#1f5743'], ['#7ba6c4', '#f4f1e8']];
export function umbrellas(folk, common){
  const who = folk.filter(p => !p.sit || p.ph < .8).filter(p => (p.ph * 7.31) % 1 < .52).sort((a, b) => a.rank - b.rank); if (!who.length) return null;
  const P = [], N = [], B = [], I = [], R = [0, .30, .52, .66], hgt = r => .30 * (1 - (r / .66) ** 2) + .02; for (let g = 0; g < 8; g++){ const o = P.length / 3; for (const r of R) for (let k = 0; k <= 2; k++){ const a = (g + k / 2) * Math.PI / 4, q = r * (k === 1 ? .955 : 1); P.push(Math.cos(a) * q, hgt(r) - (k === 1 ? .02 * r : 0), Math.sin(a) * q); const s = .9 * r / .66; N.push(Math.cos(a) * s, 1, Math.sin(a) * s); B.push(g % 2); } for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++){ const a = o + i * 3 + k; I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } }
  { const o = P.length / 3; for (const [x, z] of [[.008, 0], [-.004, .007], [-.004, -.007]]) for (const y of [-.62, .36]){ P.push(x, y, z); N.push(x * 100, 0, z * 100); B.push(2); } for (let i = 0; i < 3; i++){ const a = o + i * 2, b = o + (i + 1) % 3 * 2; I.push(a, b, a + 1, b, b + 1, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 1)); g.setIndex(I);
  const A = [], C = [], D = [], c = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = {value: 0};
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({uniforms: {...WX, uUp: up}, side: THREE.DoubleSide, vertexShader: `attribute float aB, iD; attribute vec3 iA, iC; uniform float uUp; varying vec3 vC, vN, vW; void main(){ float k = smoothstep(iD * .7, iD * .7 + .3, uUp); vec3 q = position; if (aB < 1.5){ q.xz *= .06 + .94 * k; q.y -= (1. - k) * length(position.xz) * .8; } vC = aB < .5 ? iA : aB < 1.5 ? iC : vec3(.05); vN = normalize(mat3(instanceMatrix) * normal); vec4 w = instanceMatrix * vec4(q, 1.); vW = w.xyz; gl_Position = k <= 0. ? vec4(3., 3., 3., 1.) : projectionMatrix * viewMatrix * w; }`,
    fragmentShader: common + `varying vec3 vC, vN, vW; void main(){ vec3 N = normalize(vN), vd = vW - cameraPosition; float d = length(vd); if (!gl_FrontFacing) N = -N; float nl = dot(N, SUNV), cs = cloudSun(vW.xz); vec3 L = SUNC * (max(nl, 0.) + .22 * max(-nl, 0.)) * cs + mix(BOUNCE, AMB, N.y * .5 + .5) * .92; gl_FragColor = vec4(haze(vC * L, d, vd / d), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}), who.length);
  who.forEach((p, i) => { const k = BROLLY[Math.floor(p.ph * 97) % BROLLY.length]; c.set(k[0]); A.push(c.r, c.g, c.b); c.set(k[1]); C.push(c.r, c.g, c.b); D.push((p.ph * 3.77) % 1); e.set(((p.ph * 5.1) % 1 - .5) * .30, p.ph * 6.28, ((p.ph * 9.7) % 1 - .5) * .30); q.setFromEuler(e); v.set(p.x + Math.sin(p.ry) * .10, p.y + (p.sit ? 1.36 : 1.86) * p.size + .10 + ((p.ph * 13.1) % 1) * .10, p.z + Math.cos(p.ry) * .10); s.setScalar(.92 + ((p.ph * 17.3) % 1) * .2); m.setMatrixAt(i, m4.compose(v, q, s)); });
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 3)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(C), 3)); g.setAttribute('iD', new THREE.InstancedBufferAttribute(new Float32Array(D), 1)); m.frustumCulled = false; m.renderOrder = 13; m.visible = false; m.instanceMatrix.needsUpdate = true;
  return {m, upTo(k){ m.count = who.filter(p => p.rank <= k).length; }, rain(r, dt, now){ const want = r > .1 ? 1 : 0; up.value = now ? want : Math.max(0, Math.min(1, up.value + (want ? dt / 5 : -dt / 4))); m.visible = up.value > 0; }};
}
let shadeM = null;
function shadeMat(){ if (shadeM) return shadeM; const c = document.createElement('canvas'); c.width = 64; c.height = 160; const x = c.getContext('2d'); x.filter = 'blur(2.5px)'; x.strokeStyle = x.fillStyle = '#000'; x.lineCap = 'round';
  const line = (w, ...p) => { x.lineWidth = w; x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.stroke(); }; line(9, [25, 10], [28, 74]); line(9, [39, 10], [36, 74]); line(20, [32, 80], [32, 112]); line(7, [22, 114], [16, 78]); line(7, [42, 114], [48, 78]); x.beginPath(); x.arc(32, 138, 8.5, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.flipY = false; return shadeM = new THREE.MeshBasicMaterial({map: t, color: 0x03140a, transparent: true, opacity: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}); }
// dir: the way shadows fall, len: how long they are for each metre of height. the least keen come last, so fewer can be drawn
export function folkShade(folk, H, dir, len){ const V = [], U = [], I = [], P = folk.filter(p => !p.sit && !p.deck).sort((a, b) => a.rank - b.rank), s = Math.sin(dir), c = Math.cos(dir), n = 4;
  for (const p of P){ const L = 1.92 * p.size * len, o = V.length / 3; for (let i = 0; i <= n; i++) for (const q of [-1, 1]){ const f = i / n * L - .10, x = p.x + s * f + c * q * .44, z = p.z + c * f - s * q * .44; V.push(x, heightAt(H, x, z) + .025, z); U.push((q + 1) / 2, i / n); } for (let i = 0; i < n; i++){ const a = o + i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const m = new THREE.Mesh(g, shadeMat()); m.material.side = THREE.DoubleSide; m.frustumCulled = false; m.renderOrder = 18; m.visible = P.length > 0; m.userData.upTo = k => { g.setDrawRange(0, P.filter(p => p.rank <= k).length * n * 6); }; return m; }

/* ---------------- drawing them ---------------- */
const VS = nP => `precision highp sampler2D; uniform sampler2D tPose, tWho, tCol; uniform int uRows; uniform vec3 uNeck[${nP}]; uniform float uT;
attribute vec4 aC, aP, iA, iB; varying vec3 vC, vN, vW; varying vec4 vS; varying float vA;
vec4 at(float p, int k){ return texelFetch(tPose, ivec2(gl_VertexID & 1023, (int(p + .5) * 2 + k) * uRows + (gl_VertexID >> 10)), 0); }
vec3 dye(int who, int r){ return pow(texelFetch(tCol, ivec2(who, r), 0).rgb, vec3(2.2)); }
void main(){
  int who = int(iA.x + .5), part = int(aP.x * 255. + .5), slot = int(aC.a * 255. + .5); vec4 A = texelFetch(tWho, ivec2(who, 0), 0), B = texelFetch(tWho, ivec2(who, 1), 0), C = texelFetch(tWho, ivec2(who, 2), 0);
  vC = vN = vW = vec3(0.); vS = vec4(0.); vA = 1.; if (((int(B.y + .5) >> part) & 1) == 1){ gl_Position = vec4(3., 3., 3., 1.); return; }
  vec4 p = mix(at(iA.y, 0), at(iA.z, 0), iA.w); vec3 n = mix(at(iA.y, 1).xyz, at(iA.z, 1).xyz, iA.w), k = mix(uNeck[int(iA.y + .5)], uNeck[int(iA.z + .5)], iA.w), q = p.xyz; vA = p.w;
  if (aP.y > 0.){ float h = iB.x * aP.y, v = iB.w * aP.y, c = cos(v), s = sin(v); q -= k; q = vec3(q.x, c * q.y + s * q.z, c * q.z - s * q.y); n = vec3(n.x, c * n.y + s * n.z, c * n.z - s * n.y); c = cos(h); s = sin(h); q = vec3(c * q.x + s * q.z, q.y, c * q.z - s * q.x) + k; n = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x); }
  q *= B.x; q.x += sin(uT * .8 + C.y * 6.28) * .006 * q.y * q.y; q.z += sin(uT * 1.1 + C.y * 11.) * .003 * q.y * q.y + iB.z; q.y += iB.y; float c = cos(A.w), s = sin(A.w); vW = vec3(c * q.x + s * q.z, q.y, c * q.z - s * q.x) + A.xyz; vN = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
  vec3 b = vec3(1.); if (slot == 0) b = dye(who, 2); else if (slot == 1) b = dye(who, 0); else if (slot == 2) b = dye(who, 1); else if (slot == 3) b = dye(who, 3); else if (slot == 4) b = dye(who, 4); else if (slot == 5) b = dye(who, 5); else if (slot == 6) b = dye(who, B.z > .5 ? 0 : 2); else if (slot == 7) b = mix(dye(who, 2), dye(who, 3) * 1.3, B.w * .74);
  vC = b * aC.rgb * 1.25; vS = vec4(dye(who, 6) * aC.rgb * 1.25, C.x > .5 && slot == 1 ? aP.z * 2. : -9.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const FS = common => common + `varying vec3 vC, vN, vW; varying vec4 vS; varying float vA; void main(){ vec3 N = normalize(vN), vd = vW - cameraPosition, c = vC; float d = length(vd); vd /= d; if (!gl_FrontFacing) N = -N;
  if (vS.w > -1.){ float y = vS.w / .052, w = fwidth(y), f = abs(fract(y) - .5) * 2.; c = mix(c, vS.rgb, mix(smoothstep(.5 - w, .5 + w, f), .5, smoothstep(.35, .9, w))); }
  float nl = dot(N, SUNV), sun = smoothstep(.08, .55, vA) * cloudSun(vW.xz); vec3 L = SUNC * (max(nl, 0.) * .92 + .08 * smoothstep(-.3, .3, nl)) * sun + mix(BOUNCE, AMB, N.y * .5 + .5) * vA * (.26 + .46 * vA);
  gl_FragColor = vec4(haze(c * L, d, vd), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function makeCrowd(folk, common){
  if (!data || !folk.length) return null;
  const G = new THREE.Group(), P = data.pose, n = folk.length, who = new Float32Array(n * 12), col = new Uint8Array(n * 28), sets = {}, own = []; let clock = 0, dense = 1;
  folk.forEach((p, i) => { who.set([p.x, p.y, p.z, p.ry], i * 4); who.set([p.size, p.hide, p.sleeve, p.beard], (n + i) * 4); who.set([p.stripe, p.ph, 0, 0], (n * 2 + i) * 4); p.cols.forEach((c, r) => col.set([...hex(c), 255], (r * n + i) * 4)); Object.assign(p, {i, h: 0, v: 0, q: 2.5 + p.ph * 4, a: 0, swap: p.ph * 9, act: '', cur: p.sit ? P.sit : P.stand, seen: false}); });
  const data2 = (a, w, h, t) => { const x = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, t); x.needsUpdate = true; own.push(x); return x; }, tWho = data2(who, n, 3, THREE.FloatType), tCol = data2(col, n, 7, THREE.UnsignedByteType), uT = {value: 0};
  for (const k of new Set(folk.map(p => p.k))){ const B = data.bodies[k], cap = folk.filter(p => p.k === k).length, m = new THREE.ShaderMaterial({uniforms: {...WX, tPose: {value: B.tex}, tWho: {value: tWho}, tCol: {value: tCol}, uRows: {value: B.rows}, uNeck: {value: B.neck}, uT}, vertexShader: VS(data.nP), fragmentShader: FS(common), side: THREE.DoubleSide});
    sets[k] = B.index.map(ix => { const g = new THREE.InstancedBufferGeometry(), iA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), iB = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); iA.setUsage(THREE.DynamicDrawUsage); iB.setUsage(THREE.DynamicDrawUsage); g.setIndex(ix); g.setAttribute('position', B.aC); g.setAttribute('aC', B.aC); g.setAttribute('aP', B.aP); g.setAttribute('iA', iA); g.setAttribute('iB', iB); g.instanceCount = 0; const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = 11; G.add(q); return {g, iA, iB, q, n: 0}; }); }
  // what somebody is doing right now: [pose, pose, how far between them, height off the ground]
  function doing(p){
    const sit = p.sit, rest = sit ? [P.sit, P.sitfwd] : [P.stand, P.folded], idle = rest[p.a], t = clock - p.t0;
    if (p.act && t > 0){
      const open = p.act === 'cheer' ? P.cheer : p.act === 'groan' ? P.groan : sit ? P.sitclapo : P.clapo, shut = p.act === 'cheer' ? P.pump : p.act === 'groan' ? P.groan : sit ? P.sitclaps : P.claps, inn = p.act === 'clap' ? .28 : .34, e = t - inn - p.dur;
      if (t < inn) return [p.from, open, ease(0, inn, t), 0]; if (e < 0){ const c = (t - inn) * p.f; return [open, shut, .5 - .5 * Math.cos(c * 6.2832), p.act === 'cheer' ? Math.abs(Math.sin(c * 3.1416 * (p.f > 1.5 ? 1 : 2))) * p.hop : 0]; }
      if (p.then){ p.act = p.then; p.then = ''; p.from = open; p.t0 = clock; p.f = 3 + p.ph * 1.6; p.dur = Math.round((2 + p.ph * 2) * p.f) / p.f; return [open, open, 0, 0]; }
      if (e < .55) return [open, idle, ease(0, .55, e), 0]; p.act = ''; p.swap = clock + 4 + Math.random() * 12;
    }
    const w = clock - p.swap; if (w > 1.3){ p.a = 1 - p.a; p.swap = clock + 6 + Math.random() * 16; return [rest[p.a], rest[p.a], 0, 0]; } return [idle, rest[1 - p.a], w > 0 ? ease(0, 1.3, w) : 0, 0];
  }
  return {group: G, folk,
    // the middle of the crowd round a spot, if there is enough of one to be worth a look
    heart(o, R = 62){ let n = 0, x = 0, z = 0; for (const p of folk) if (p.rank <= dense && Math.hypot(p.x - o.x, p.z - o.z) < R){ n++; x += p.x; z += p.z; } return n > 30 ? {x: x / n, z: z / n} : null; },
    density(k){ dense = k; if (this.shade) this.shade.userData.upTo(k); },
    // kind: clap, cheer or groan. share: how many join in. from: where it happened, so the noise travels outward
    react(kind, share = 1, from){ for (const p of folk){ if (Math.random() > share) continue; const d = from ? Math.hypot(p.x - from.x, p.z - from.z) : 0; p.from = p.cur; p.act = kind; p.t0 = clock + Math.random() * (kind === 'clap' ? .7 : .38) + d * .003; p.f = kind === 'cheer' ? .9 + Math.random() * .9 : 3 + Math.random() * 1.8; p.hop = Math.random() < .55 ? .05 + Math.random() * .10 : 0; const s = kind === 'cheer' ? 2.4 + Math.random() * 2 : kind === 'groan' ? .9 + Math.random() * 1.1 : 1.8 + Math.random() * 2; p.dur = kind === 'groan' ? s : Math.round(s * p.f) / p.f; p.then = kind === 'cheer' && Math.random() < .7 ? 'clap' : ''; } },
    update(t, dt, cam, px, ball){
      clock += Math.min(dt, .1); uT.value = clock; const e = cam.matrixWorld.elements, c = cam.position, tn = Math.tan(cam.fov * Math.PI / 360), K = 1.75 * px / (2 * tn), wide = tn * cam.aspect * 1.4 + .1; for (const s of Object.values(sets)) for (const l of s) l.n = 0;
      for (const p of folk){
        if (p.rank > dense) continue; const dx = p.x - c.x, dy = p.y + .9 - c.y, dz = p.z - c.z, f = -(e[8] * dx + e[9] * dy + e[10] * dz), D = doing(p); p.cur = D[2] > .5 ? D[1] : D[0];
        if (f < -1.5 || Math.abs(e[0] * dx + e[1] * dy + e[2] * dz) > Math.max(0, f) * wide + 2.5){ p.seen = false; continue; }
        // watching the ball
        let h = 0, v = 0; if (ball){ const bx = ball.x - p.x, bz = ball.z - p.z, far = Math.hypot(bx, bz); h = Math.atan2(bx, bz) - p.ry; h = Math.atan2(Math.sin(h), Math.cos(h)); h = Math.abs(h) > 2.3 ? 0 : Math.max(-1.2, Math.min(1.2, h)); v = Math.max(-.35, Math.min(.7, Math.atan2(ball.y - p.y - (p.sit ? 1.2 : 1.6), Math.max(2, far)))); }
        const g = p.seen ? 1 - Math.exp(-dt * p.q) : 1; p.h += (h - p.h) * g; p.v += (v - p.v) * g; p.seen = true;
        const up = p.sit ? 1 - data.sits[D[0]] * (1 - D[2]) - data.sits[D[1]] * D[2] : 0, shake = p.act === 'groan' && clock > p.t0 + .4 ? Math.sin((clock - p.t0) * 6 + p.ph * 6) * .22 : 0, l = sets[p.k][K / Math.max(.5, f) > 165 ? 0 : K / f > 52 ? 1 : 2], o = l.n++ * 4;
        l.iA.array[o] = p.i; l.iA.array[o + 1] = D[0]; l.iA.array[o + 2] = D[1]; l.iA.array[o + 3] = D[2]; l.iB.array[o] = p.h + shake; l.iB.array[o + 1] = D[3]; l.iB.array[o + 2] = up * .40; l.iB.array[o + 3] = p.v - (p.act === 'groan' ? .25 * D[2] : 0);
      }
      for (const s of Object.values(sets)) for (const l of s){ l.q.visible = l.n > 0; l.g.instanceCount = l.n; if (l.n){ for (const a of [l.iA, l.iB]){ a.clearUpdateRanges(); a.addUpdateRange(0, l.n * 4); a.needsUpdate = true; } } }
    }, own};
}
