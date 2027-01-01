// Clubhouse, castle, lighthouse and the rest: modelled and lit offline (tools/marks.py), drawn here with one small material
// that paints boards, stone, shingles and bricks from the shape itself, so there are no textures to download.
import * as THREE from 'three';
import {WX} from './weather.js';

const base = new URL('./assets/', import.meta.url).href, files = new Map();
async function load(k){
  const r = await fetch(`${base}mark-${k}.gz?v=3`); if (!r.ok) throw new Error('Could not load ' + k); let b = await r.arrayBuffer(); const u = new Uint8Array(b, 0, 2);
  if (u[0] === 0x1f && u[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();      // some servers unpack .gz files on the way out
  const n = new DataView(b).getUint32(4, true), m = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n)))[k]; let o = 8 + n + m.off; const take = (C, c) => { const a = new C(b.slice(o, o + c * C.BYTES_PER_ELEMENT)); o += c * C.BYTES_PER_ELEMENT; return a; };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(take(Uint16Array, m.n * 4), 4, true)); g.setAttribute('aN', new THREE.BufferAttribute(take(Int8Array, m.n * 4), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(take(Uint8Array, m.n * 4), 4, true)); g.setAttribute('aB', new THREE.BufferAttribute(take(Uint8Array, m.n * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(take(Uint32Array, m.i), 1)); g.userData.keep = true;
  return {g, lo: new THREE.Vector3(...m.lo), sc: m.sc * 65535, shade: m.shade, flags: m.flags || [], spots: m.spots || [], floors: m.floors || []};
}
// a hole still opens if one of its landmarks can't be fetched
export function loadMarks(marks){ return Promise.all([...new Set((marks || []).flatMap(m => m.k === 'mill' ? ['mill', 'sails'] : [m.k]))].map(k => { if (!files.has(k)) files.set(k, load(k).then(m => { models[k] = m; }).catch(e => { files.delete(k); console.warn(e); })); return files.get(k); })); }
const models = {};
export const spotsOf = k => models[k] && models[k].spots;      // where people can stand or sit: [x, y, z, facing, seated]

const VS = `attribute vec4 aN, aC, aB; uniform vec3 uLo; uniform float uSc; varying vec3 vO, vL, vW, vN, vC; varying vec4 vB; varying float vM;
void main(){ vO = position * uSc + uLo; vL = normalize(aN.xyz); vN = normalize(mat3(modelMatrix) * vL); vM = floor(aN.w * 127. + .5); vC = pow(aC.rgb, vec3(2.2)); vB = aB; vec4 w = modelMatrix * vec4(vO, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FS = common => common + `varying vec3 vO, vL, vW, vN, vC; varying vec4 vB; varying float vM; uniform sampler2D tPic; uniform float uTime;
float h1(vec2 p){ p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
// courses of boards, bricks or tiles: x along the wall, y up it. returns edge darkness and a number for each piece
vec3 course(vec2 p, vec2 s, float stagger, float gap){ vec2 q = p / s; float row = floor(q.y); q.x += stagger * (mod(row, 2.) * .5 + h1(vec2(row, 7.)) * .25); vec2 c = floor(q), f = fract(q), w = fwidth(p / s); vec2 e = smoothstep(vec2(0.), vec2(gap) / s + w, f) * smoothstep(vec2(0.), vec2(gap) / s + w, 1. - f); float fade = 1. - smoothstep(.25, .8, max(w.x * .8, w.y)); return vec3(mix(1., e.x * e.y, fade), h1(c + .5), fade); }
void main(){
  int m = int(vM + .5); vec3 N = normalize(vN), n = normalize(vL), vd = vW - cameraPosition, c = vC; float d = length(vd); vd /= d; if (!gl_FrontFacing && m == 8){ N = -N; }
  bool flat_ = abs(n.y) > .97; vec3 T = flat_ ? vec3(1., 0., 0.) : normalize(vec3(n.z, 0., -n.x)); vec2 p = vec2(dot(vO, T), flat_ ? vO.z : vO.y / max(.25, sqrt(1. - n.y * n.y))); float grain = h1(floor(p * 9.)) * .5 + h1(floor(p * 31.)) * .5 - .5, near = 1. - smoothstep(.03, .12, fwidth(p.x) + fwidth(p.y)), spec = 0.;
  if (m == 1){ float q = p.y / .155, w = fwidth(q), f = fract(q), fade = 1. - smoothstep(.3, .8, w); c *= 1. - fade * (.34 * smoothstep(.84 - w, .97, f) - .05 * f); }
  else if (m == 2){ vec3 k = course(p, vec2(.56, .29), 1., .030); c *= mix(.72, 1., k.x) * (1. + (k.y - .5) * .46 * k.z) * (1. + grain * .16 * near); c = mix(c, c * vec3(1.10, .98, .84), step(.6, k.y) * k.z * .6); }
  else if (m == 3){ vec3 k = course(p, vec2(.26, .17), 1., .012); c *= mix(.62, 1., k.x) * (1. + (k.y - .5) * .50 * k.z); }
  else if (m == 5){ vec3 k = course(p.yx * vec2(1., 1.), vec2(2.6, .145), 1., .008); c *= mix(.66, 1., k.x) * (1. + (k.y - .5) * .24 * k.z); }
  else if (m == 6){ vec3 k = course(p, vec2(.235, .078), 1., .010); c = mix(c * 1.25 + .03, c * (1. + (k.y - .5) * .5 * k.z), mix(1., k.x, .8)); }
  else if (m == 9) c = texture2D(tPic, vB.zw).rgb;
  float nl = dot(N, SUNV), ao = vB.y; float cs = cloudSun(vW.xz); vec3 L = SUNC * max(nl, 0.) * vB.x * cs + mix(BOUNCE, AMB, N.y * .5 + .5) * ao * (.35 + .65 * ao);
  vec3 col = c * L;
  if (m == 8) col += c * SUNC * cs * max(-nl, 0.) * .42;      // sun coming through cloth
  if (m == 7){ vec3 R = reflect(vd, N); col = c * L * .6 + c * skyAt(vec3(R.x, abs(R.y), R.z)) * .45 * ao + SUNC * pow(max(dot(R, SUNV), 0.), 60.) * vB.x * cs * 1.2; }
  if (m == 4){ vec3 R = reflect(vd, N); float F = .10 + .90 * pow(1. - max(dot(-vd, N), 0.), 4.); vec3 sky = R.y > 0. ? skyAt(normalize(vec3(R.x, R.y + .03, R.z))) : vec3(.10, .15, .05); float lit = step(.62, h1(floor(vO.xy * .31 + vO.z * .17) + .5)); vec3 inside = mix(vec3(.018, .026, .032), vec3(.42, .27, .12), lit * .55) * (.6 + .5 * h1(floor(p * 1.7))); col = mix(inside, sky, clamp(F + .10, 0., 1.)) + SUNC * pow(max(dot(R, SUNV), 0.), 400.) * 8. * vB.x; }
  gl_FragColor = vec4(haze(col, d, vd), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
function picture(w, h, draw){ const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const paint = (...a) => { x.save(); x.clearRect(0, 0, w, h); draw(x, w, h, ...a); x.restore(); t.needsUpdate = true; }; return {t, paint}; }
const BIG = '"Bowlby One", "Arial Black", sans-serif', round = (x, face, cx, cy, r) => { if (!face || !face.complete || !face.naturalWidth) return; const s = Math.min(face.naturalWidth, face.naturalHeight), q = r * 2.24 / s; x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.clip(); x.drawImage(face, cx - face.naturalWidth * q / 2, cy - face.naturalHeight * q / 2 + r * .08, face.naturalWidth * q, face.naturalHeight * q); x.restore(); };
const LEAF = 'm-90 2030 45-863a95 95 0 0 0-111-98l-859 151 116-320a65 65 0 0 0-20-73l-941-762 212-99a65 65 0 0 0 34-79l-186-572 542 115a65 65 0 0 0 73-38l105-247 423 454a65 65 0 0 0 111-57l-204-1052 327 189a65 65 0 0 0 91-27l332-652 332 652a65 65 0 0 0 91 27l327-189-204 1052a65 65 0 0 0 111 57l423-454 105 247a65 65 0 0 0 73 38l542-115-186 572a65 65 0 0 0 34 79l212 99-941 762a65 65 0 0 0-20 73l116 320-859-151a95 95 0 0 0-111 98l45 863z';
const PICS = {
  clocktower: () => { const p = picture(256, 256, (x, w, h, d) => { x.fillStyle = '#6d3a2a'; x.fillRect(0, 0, w, h); x.fillStyle = '#f6f1e1'; x.beginPath(); x.arc(128, 128, 118, 0, 7); x.fill(); x.strokeStyle = '#1d2a33'; x.lineWidth = 9; x.stroke(); x.translate(128, 128);
      for (let i = 0; i < 12; i++){ x.save(); x.rotate(i * Math.PI / 6); x.fillStyle = '#1d2a33'; x.fillRect(-(i % 3 ? 3 : 6), -106, i % 3 ? 6 : 12, i % 3 ? 16 : 26); x.restore(); }
      const hand = (a, l, t) => { x.save(); x.rotate(a); x.fillStyle = '#1d2a33'; x.beginPath(); x.moveTo(-t, 16); x.lineTo(-t * .5, -l); x.lineTo(t * .5, -l); x.lineTo(t, 16); x.fill(); x.restore(); }; const m = d.getMinutes(), hh = d.getHours() % 12 + m / 60; hand(hh * Math.PI / 6, 62, 9); hand(m * Math.PI / 30, 94, 6.5); x.beginPath(); x.arc(0, 0, 9, 0, 7); x.fill(); });
    let last = -1; const tick = () => { const d = new Date(); if (d.getMinutes() !== last){ last = d.getMinutes(); p.paint(d); } }; tick(); return {t: p.t, update: tick}; },
  truck: () => { const p = picture(1024, 256, (x, w, h) => { x.fillStyle = '#f6f3ea'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8742a'; x.beginPath(); x.moveTo(0, 200); x.lineTo(w, 150); x.lineTo(w, 196); x.lineTo(0, 246); x.fill(); x.fillStyle = '#0b3d2c'; x.font = `400 104px ${BIG}`; x.textBaseline = 'middle'; x.fillText('BDB HAULING', 46, 84); x.font = '800 40px Figtree, sans-serif'; x.fillStyle = '#17251e'; x.fillText('Late since 9 a.m.', 50, 168); }); p.paint(); return p; },
  hoop: () => { const p = picture(512, 304, (x, w, h) => { x.fillStyle = '#f8f6ef'; x.fillRect(0, 0, w, h); x.strokeStyle = '#ee5a1c'; x.lineWidth = 12; x.strokeRect(14, 14, w - 28, h - 28); x.strokeRect(w / 2 - 78, 138, 156, 118); x.fillStyle = '#0b3d2c'; x.font = `400 78px ${BIG}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('TWO.OH', w / 2, 80); }); p.paint(); return p; },
  balloon1: face => { const p = picture(384, 384, (x, w, h) => { x.fillStyle = '#fbf6e6'; x.fillRect(0, 0, w, h); x.fillStyle = '#0b3d2c'; x.fillRect(0, 0, w, 14); x.fillRect(0, h - 14, w, 14); x.beginPath(); x.arc(w / 2, 158, 132, 0, 7); x.fill(); round(x, face, w / 2, 158, 122); x.font = `400 74px ${BIG}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('BDB', w / 2, 330); }); p.paint(); if (face && !face.complete) face.addEventListener('load', () => p.paint(), {once: true}); return p; },
  // the leaderboard: rows of {name, hole, par, color}
  board: () => { const p = picture(1024, 700, (x, w, h, rows = []) => { x.fillStyle = '#0b3d2c'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffd24a'; x.font = `400 84px ${BIG}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('LEADERS', w / 2, 74); x.fillStyle = '#fbf6e6'; x.fillRect(36, 136, w - 72, h - 172); const n = Math.max(4, rows.length), rh = (h - 172) / n;
      for (let i = 0; i < n; i++){ const y = 136 + rh * i; if (i){ x.fillStyle = '#d9cfb3'; x.fillRect(36, y - 2, w - 72, 4); } const r = rows[i]; if (!r) continue; x.fillStyle = r.color || '#e8742a'; x.beginPath(); x.arc(96, y + rh / 2, 24, 0, 7); x.fill(); x.fillStyle = '#17251e'; x.font = `800 ${Math.min(76, rh * .58)}px Figtree, sans-serif`; x.textAlign = 'left'; x.fillText(r.name, 148, y + rh / 2, 520); x.textAlign = 'right'; x.fillStyle = /^-/.test(r.par) ? '#c8202f' : '#0b3d2c'; x.font = `400 ${Math.min(84, rh * .66)}px ${BIG}`; x.fillText(r.par, w - 66, y + rh / 2); } }); p.paint(); return {t: p.t, rows: p.paint}; }};
const FLAGS = {canada: () => { const p = picture(384, 232, (x, w, h) => { x.fillStyle = '#d8202c'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(w / 4, 0, w / 2, h); x.fillStyle = '#d8202c'; x.translate(w / 2, h / 2); x.scale(.047, .047); x.fill(new Path2D(LEAF)); }); p.paint(); return p; },
  bdb: face => { const p = picture(384, 232, (x, w, h) => { x.fillStyle = '#f07a1e'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(0, 0, w, 10); x.fillRect(0, h - 10, w, 10); x.beginPath(); x.arc(110, h / 2, 82, 0, 7); x.fill(); round(x, face, 110, h / 2, 76); x.font = `400 84px ${BIG}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('BDB', 284, h / 2 + 6, 168); }); p.paint(); if (face && !face.complete) face.addEventListener('load', () => p.paint(), {once: true}); return p; }};
const FV = `uniform float uT, uW; varying vec2 vU; varying vec3 vN, vW; void main(){ vec3 q = position; float k = q.x, a = q.x * 5.2 - uT * (4. + uW), A = .11 * k * (.35 + uW * .65); q.z += sin(a) * A; q.y -= k * k * .10 * (1. - uW * .7); vU = uv; vN = normalize(mat3(modelMatrix) * vec3(-cos(a) * A * 5.2, 0., 1.)); vec4 w = modelMatrix * vec4(q, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FF = common => common + `uniform sampler2D tPic; varying vec2 vU; varying vec3 vN, vW; void main(){ vec3 N = normalize(vN), vd = vW - cameraPosition, c = texture2D(tPic, gl_FrontFacing ? vU : vec2(1. - vU.x, vU.y)).rgb; float d = length(vd), nl = abs(dot(N, SUNV)); vec3 col = c * (SUNC * cloudSun(vW.xz) * (.25 + .75 * nl) * .9 + AMB * .9); gl_FragColor = vec4(haze(col, d, vd / d), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// put a landmark on the course. m: its entry on the hole, ctx: {common, sky} from scenery.js and BDB's picture. returns {group, update(t, dt, wind), rows, own: things to throw away}
export function makeMark(m, ctx){
  const M = models[m.k]; if (!M) return null; const own = [], G = new THREE.Group(), pic = PICS[m.k] && PICS[m.k](ctx.face), turning = [], flags = []; if (pic) own.push(pic.t);
  const solid = (M, pic) => { const o = new THREE.Mesh(M.g, new THREE.ShaderMaterial({uniforms: {...WX, tSky: {value: ctx.sky}, tPic: {value: pic || blank}, uLo: {value: M.lo}, uSc: {value: M.sc}}, vertexShader: VS, fragmentShader: FS(ctx.common), side: THREE.DoubleSide})); o.frustumCulled = false; o.renderOrder = 12; return o; };
  G.add(solid(M, pic && pic.t)); G.position.set(m.x, m.y, m.z); G.rotation.y = m.ry; G.scale.setScalar(m.size || 1);
  if (m.k === 'mill' && models.sails){ const s = solid(models.sails); s.position.set(0, 14.2, 4.5); G.add(s); turning.push((t, dt, w) => { s.rotation.z -= dt * (.25 + .09 * Math.hypot(w.x, w.z)); }); }
  const y0 = m.y, ph = m.x * .37 + m.z * .11;
  if (m.k.startsWith('balloon')) turning.push(t => { G.position.set(m.x + Math.sin(t * .021 + ph) * 16, y0 + Math.sin(t * .09 + ph) * 3.5, m.z + Math.cos(t * .017 + ph) * 16); G.rotation.y = m.ry + Math.sin(t * .05 + ph) * .55; });
  if (m.k === 'sailboat') turning.push(t => { const k = Math.sin(t * .006 + ph) * 46, a = m.ry + .9; G.position.set(m.x + Math.sin(a) * k, y0 + Math.sin(t * .8 + ph) * .12, m.z + Math.cos(a) * k); G.rotation.set(Math.sin(t * .7 + ph) * .025, a + (Math.cos(t * .006 + ph) < 0 ? Math.PI : 0), .07 + Math.sin(t * .55 + ph) * .03); });
  M.flags.forEach(([x, y, z, w], i) => { const f = FLAGS[i % 2 || ['castle', 'pillbox', 'sandcastle'].includes(m.k) ? 'bdb' : 'canada'](ctx.face), g = new THREE.PlaneGeometry(1, .604, 16, 4); g.translate(.5, -.302, 0); own.push(f.t); const o = new THREE.Mesh(g, new THREE.ShaderMaterial({uniforms: {...WX, tSky: {value: ctx.sky}, tPic: {value: f.t}, uT: {value: 0}, uW: {value: 1}}, vertexShader: FV, fragmentShader: FF(ctx.common), side: THREE.DoubleSide})); o.position.set(x, y, z); o.scale.setScalar(w); o.frustumCulled = false; o.renderOrder = 12; G.add(o); flags.push({o, ph: i * 1.7}); });
  return {group: G, own, rows: pic && pic.rows, update(t, dt, wind){ if (pic && pic.update) pic.update(); for (const f of turning) f(t, dt, wind); const w = Math.min(1, Math.hypot(wind.x, wind.z) / 5); for (const f of flags){ f.o.material.uniforms.uT.value = t + f.ph; f.o.material.uniforms.uW.value = w; f.o.rotation.y = Math.atan2(-wind.z, wind.x) - m.ry + Math.sin(t * .7 + f.ph) * .12; } }};
}
// the shadow it throws on the grass: each part is a box outline and a height, slid along the ground away from the sun
export function paintShade(k, place, x, a, map, drop){
  const M = models[k]; if (!M) return;
  const c = Math.cos(place.ry), s = Math.sin(place.ry), hull = P => { P = P.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]); const cr = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), half = L => { const r = []; for (const p of L){ while (r.length > 1 && cr(r[r.length - 2], r[r.length - 1], p) <= 0) r.pop(); r.push(p); } r.pop(); return r; }; return half(P).concat(half(P.reverse())); };
  // no light and no grass under paving and decks
  a.fillStyle = '#000'; a.globalAlpha = 1; for (const q of M.floors){ a.beginPath(); q.map(([u, v]) => map([place.x + c * u + s * v, place.z - s * u + c * v])).forEach((p, i) => i ? a.lineTo(...p) : a.moveTo(...p)); a.closePath(); a.fill(); }
  for (const q of M.shade){ const h = q[4], base = q.slice(0, 4).map(([u, v]) => [place.x + c * u + s * v, place.z - s * u + c * v]), P = hull(base.concat(base.map(([X, Z]) => [X + drop[0] * h, Z + drop[1] * h]))).map(map); x.globalAlpha = .9; x.fillStyle = '#000'; x.beginPath(); P.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fill();
    a.save(); a.globalAlpha = .55; a.fillStyle = '#000'; a.shadowColor = '#000'; a.shadowBlur = 14; a.beginPath(); base.map(map).forEach((p, i) => i ? a.lineTo(...p) : a.moveTo(...p)); a.closePath(); a.fill(); a.restore(); }
}
