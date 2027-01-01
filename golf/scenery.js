/* The look of the course. The sky, mountains, trees and turf are painted offline (see README) and lit for one sun,
   so the page only has to put them together: masks for crisp mown edges, billboards lit from the right side,
   water that reflects the painted sky, grass blades around the camera and a small live shadow for the golfers.
   buildWorld(scene, H, opts) returns {group, flag, pole, arrows, flagFade, cheer, update, dispose}. */
import * as THREE from 'three';
import {overlay} from './film.js';
import {OB, DEEP, ROUGH, FAIRWAY, FRINGE, GREEN, SAND, WATER, TEE, PATH, heightAt, slopeAt, surfaceAt, fbm} from './terrain.mjs';
import {CUP} from './ball.mjs';
import {loadMarks, makeMark, paintShade, spotsOf} from './landmarks.js';
import {WX, LIGHT, SKY} from './weather.js';
import {loadCrowd, gallery, ropes, paintFolk, folkShade, makeCrowd, umbrellas} from './crowd.js';

export function rng(seed){ let s = (seed % 2147483646 + 2147483646) % 2147483646 + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

/* ---------------- light ---------------- */
// low-ish sun over the player's left shoulder: long shadows across the fairway, faces and trees lit from the front
const EL = 40 * Math.PI / 180, AZ = -25 * Math.PI / 180;
export const SUN = new THREE.Vector3(Math.cos(EL) * Math.cos(AZ), Math.sin(EL), Math.cos(EL) * Math.sin(AZ));
const SUN_COL = [1, .945, .84], SUN_I = 4.6, HAZE = 2300, REACH = 7.4;     // REACH: how far the live shadow stretches, in metres
const f3 = a => a.map(v => Number(v).toFixed(4)).join(',');

const COMMON = `
#define SUNV vec3(${f3([SUN.x, SUN.y, SUN.z])})
#define SUNH vec2(${f3([Math.cos(AZ), Math.sin(AZ)])})
#define SUNK vec3(${f3(SUN_COL.map(c => c * SUN_I / Math.PI))})
#define SUNAZ ${AZ.toFixed(5)}
#define HAZED ${HAZE.toFixed(1)}
` + LIGHT, PICTURE = COMMON + SKY;      // PICTURE has the sky in it too, for fragment shaders

/* ---------------- pictures ---------------- */
const base = new URL('./assets/', import.meta.url).href, loader = new THREE.TextureLoader(), cache = new Map(), VER = '?v=14';      // raise VER when the pictures change
let maxAniso = 4, atlasInfo = null;
// a phone's screen can't show the full size of the big pictures, so it keeps them at half size and saves the memory
const SMALL = Math.min(screen.width, screen.height) < 620;
async function shrink(t){ const i = t.image; if (!SMALL || i.width < 2000 || !self.createImageBitmap) return; try { const w = i.width >> 1, h = i.height >> 1, b = await createImageBitmap(i, {resizeWidth: w, resizeHeight: h, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY'}); if (b.width === w && b.height === h){ t.image = b; t.flipY = false; } } catch(e){} }
function tex(name, o = {}){
  if (!cache.has(name)) cache.set(name, new Promise((ok, no) => loader.load(base + name + VER, t => {
    if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
    if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = o.aniso ? maxAniso : 1; if (o.mips === false){ t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    shrink(t).then(() => ok(t));
  }, undefined, () => { cache.delete(name); no(new Error('Could not load ' + name)); })));
  return cache.get(name);
}
const got = {}, sky_ = th => tex(`sky-${th}.webp`, {mips: false}), trees_ = th => tex(`trees-${th}.webp`), turf = n => tex(`turf-${n}.webp`, {repeat: 1, aniso: 1});
// the clouds that move: two strips of white ones, and a sheet of low grey
export const clouds = {};
const cloudy = async () => { if (clouds.ceil) return; [clouds.near, clouds.far, clouds.ceil] = await Promise.all([tex('clouds-near.webp', {aniso: 1}), tex('clouds-far.webp', {aniso: 1}), tex('ceiling.webp', {repeat: 1, srgb: false, aniso: 1})]); for (const k of ['near', 'far']) clouds[k].wrapS = THREE.RepeatWrapping; };
// everything a hole needs, so building it never waits
export async function loadScenery(theme, renderer, marks, cliff){
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (!atlasInfo){ const r = await fetch(base + 'trees.json' + VER); atlasInfo = await r.json(); }
  const [fair, rough, green, sand, path, sandN, litter, cards, sky, trees] = await Promise.all([turf('fair'), turf('rough'), turf('green'), turf('sand'), turf('path'), tex('turf-sand-n.webp', {repeat: 1, srgb: false, aniso: 1}), turf('litter'), tex('turf-cards.webp', {aniso: 1}), sky_(theme), trees_(theme), loadMarks(marks), loadCrowd(), cloudy(), cliff && !got.rock ? Promise.all([tex('rock.webp', {repeat: 1, aniso: 1}), tex('rock-n.webp', {repeat: 1, srgb: false, aniso: 1})]).then(([a, b]) => { got.rock = a; got.rockN = b; }) : 0]);
  Object.assign(got, {fair, rough, green, sand, sandN, path, litter, cards}); got['sky-' + theme] = sky; got['trees-' + theme] = trees;
}
export function preload(theme, marks){ sky_(theme).catch(() => {}); trees_(theme).catch(() => {}); loadMarks(marks); }

function dataTex(data, w, h, o = {}){
  const t = new THREE.DataTexture(data, w, h, o.format || THREE.RGBAFormat, o.type || THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter; t.minFilter = o.mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = !!o.mips; t.unpackAlignment = 1;
  t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; if (o.aniso) t.anisotropy = maxAniso; t.needsUpdate = true; return t;
}
// four layers of soft tiling noise, and a tile of ripples (slope in rg, height in b)
let noiseT = null, waveT = null;
function noises(){
  if (noiseT) return;
  const S = 256, r = rng(77), out = new Uint8Array(S * S * 4);
  for (let c = 0; c < 4; c++){
    const f = new Float32Array(S * S); let amp = 1, tot = 0;
    for (let o = 0; o < 5; o++){
      const n = (c === 3 ? 16 : 4) << o; if (n > S) break;
      const g = Float32Array.from({length: n * n}, r);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++){
        const u = x / S * n, v = y / S * n, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i1 = (i + 1) % n, j1 = (j + 1) % n;
        f[y * S + x] += amp * ((g[j * n + i] * (1 - s) + g[j * n + i1] * s) * (1 - t) + (g[j1 * n + i] * (1 - s) + g[j1 * n + i1] * s) * t);
      }
      tot += amp; amp *= .55;
    }
    for (let i = 0; i < S * S; i++) out[i * 4 + c] = Math.max(0, Math.min(255, ((f[i] / tot - .5) * 1.7 + .5) * 255));
  }
  noiseT = dataTex(out, S, S, {mips: true, repeat: true, aniso: true});
  const w = new Uint8Array(S * S * 4), waves = [];
  for (let i = 0; i < 26; i++){ const k = 2 + Math.floor(i * .62 + r() * 3), a = (r() - .5) * 2.6; waves.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), r() * 6.28, 1 / (1.6 + k)]); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++){
    let dx = 0, dy = 0, h = 0;
    for (const [a, b, p, m] of waves){ const q = (a * x + b * y) / S * 6.28318 + p, c = Math.cos(q); dx += a * m * c; dy += b * m * c; h += m * Math.sin(q); }
    const i = (y * S + x) * 4; w[i] = 127.5 + dx * 26; w[i + 1] = 127.5 + dy * 26; w[i + 2] = 127.5 + h * 60; w[i + 3] = 255;
  }
  waveT = dataTex(w, S, S, {mips: true, repeat: true, aniso: true});
}

/* ---------------- sky ---------------- */
let lamp = null;      // the sun, for anything that wants its live shadow
export function makeSky(scene, renderer){
  noises();
  const hemi = new THREE.HemisphereLight(0x000000, 0x000000, 1); hemi.color.setRGB(.42, .575, .84); hemi.groundColor.setRGB(.13, .17, .07); hemi.intensity = 2.75; scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, SUN_I); sun.color.setRGB(...SUN_COL);
  sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -.0006; sun.shadow.normalBias = .012; sun.shadow.radius = 2.2;
  const c = sun.shadow.camera; c.left = c.bottom = -REACH; c.right = c.top = REACH; c.near = 1; c.far = 60;
  scene.add(sun, sun.target); lamp = sun;
  const u = {...WX, tSky: {value: null}}, pmrem = new THREE.PMREMGenerator(renderer), envs = {};
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({uniforms: u, depthWrite: false, side: THREE.BackSide,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: PICTURE + `varying vec3 vD; void main(){ vec3 d = normalize(vD); d.y = max(d.y, -.02); vec3 c = skyAt(d); float s = max(dot(d, SUNV), 0.), open = skyOpen; c += vec3(1., .9, .7) * (pow(s, 900.) * 4. * open + pow(s, 24.) * .10 * (.3 + .7 * open)) * uWx.x;
      if (uWr.z > .01){ // a rainbow, with its back to the sun, and a faint second one outside it
        float th = degrees(acos(clamp(dot(d, normalize(vec3(-SUNH.x, -.30, -SUNH.y))), -1., 1.))), x = (th - 38.2) / 3.9, y = (55. - th) / 5.5; vec3 b = clamp(vec3(1. - abs(x - .86) * 2.5, 1. - abs(x - .50) * 2.5, 1. - abs(x - .16) * 2.6), 0., 1.) + .35 * clamp(vec3(1. - abs(y - .86) * 2.5, 1. - abs(y - .50) * 2.5, 1. - abs(y - .16) * 2.6), 0., 1.); c += b * vec3(.62, .50, .74) * uWr.z * smoothstep(0., .07, d.y) * smoothstep(.55, .20, d.y) * (.35 + .65 * open); }
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; }`}));
  dome.frustumCulled = false; dome.renderOrder = 40; scene.add(dome); for (const o of [dome, hemi, sun]) o.layers.enable(MIRROR);
  // reflections for metal, leather and glasses: the sky over turf
  function environment(theme){
    const key = theme + [WX.uWx.value.x, WX.uWx.value.y, WX.uWx.value.z, WX.uWy.value.y].map(v => v.toFixed(1)).join(); if (envs.key === key) return envs.now; if (envs.now) envs.now.dispose();
    const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), new THREE.ShaderMaterial({uniforms: {...WX, tSky: {value: got['sky-' + theme]}}, side: THREE.BackSide, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: PICTURE + 'varying vec3 vD; void main(){ vec3 d = normalize(vD); vec3 c = skyAt(vec3(d.x, max(d.y, .01), d.z)); c = mix(vec3(.075, .13, .035) * DULL, c, smoothstep(-.04, .04, d.y)); gl_FragColor = vec4(c, 1.); }'})));
    envs.key = key; envs.now = pmrem.fromScene(s, .01).texture; s.children[0].geometry.dispose(); s.children[0].material.dispose(); return envs.now;
  }
  const blue = new THREE.Color(.42, .575, .84), dull = new THREE.Color(.62, .665, .73), turf0 = new THREE.Color(.13, .17, .07);
  return {hemi, sun, dome,
    // daylight for the golfers and everything made of ordinary materials. w: the weather right now, shade: what a passing cloud leaves of the sun
    light(w, shade, flash = 0){ sun.intensity = SUN_I * w.sun * shade; hemi.color.copy(blue).lerp(dull, w.grey); hemi.groundColor.copy(turf0).multiplyScalar(.3 + .7 * w.sun); hemi.intensity = 2.75 * w.sky * (1 + .12 * w.grey) + flash * 5; },
    set(theme){ u.tSky.value = got['sky-' + theme]; scene.environment = environment(theme); },
    // the live shadow only has to cover the golfer, the ball and whoever stands beside them
    at: new THREE.Vector3(), reach: REACH, sunAngle: Math.atan2(-SUN.x, -SUN.z),
    focus(x, y, z){ this.at.set(x, y, z); const s = 2 * REACH / sun.shadow.mapSize.x; x = Math.round(x / s) * s; z = Math.round(z / s) * s; sun.target.position.set(x, y, z); sun.position.set(x + SUN.x * 30, y + SUN.y * 30, z + SUN.z * 30); }};
}

/* ---------------- what grows where, as soft masks ---------------- */
// each surface blurred over about a metre and cut at one half in the shader, so edges are smooth curves at any distance
function makeMasks(H){
  const W = H.W, D = H.H, n = W * D, t = H.typ, tmp = new Float32Array(n);
  const blur = a => { for (let k = 0; k < 2; k++){
    for (let z = 0; z < D; z++){ const o = z * W; for (let x = 0; x < W; x++) tmp[o + x] = (a[o + Math.max(0, x - 1)] + a[o + x] * 2 + a[o + Math.min(W - 1, x + 1)]) * .25; }
    for (let z = 0; z < D; z++){ const o = z * W, u = Math.max(0, z - 1) * W, d = Math.min(D - 1, z + 1) * W; for (let x = 0; x < W; x++) a[o + x] = (tmp[u + x] + tmp[o + x] * 2 + tmp[d + x]) * .25; }
  } return a; };
  const of = f => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = f(t[i]) ? 1 : 0; return blur(a); };
  const cover = v => v === SAND || v === PATH || v === WATER;
  const fv = of(v => v === FAIRWAY || v === GREEN || v === FRINGE), open = of(v => !cover(v));
  for (let i = 0; i < n; i++) fv[i] = open[i] > .02 ? Math.min(1, fv[i] / open[i]) : 0;     // the fairway carries on under bunkers and paths
  const L = [fv, of(v => v === GREEN), of(v => v === GREEN || v === FRINGE), of(v => v === SAND), of(v => v === TEE), of(v => v === PATH), of(v => v === WATER), blur(of(v => v !== DEEP && v !== OB))];
  const up = (a, W2, D2, out, c) => {      // twice as fine, smooth in between
    for (let z = 0; z < D2; z++){ const v = Math.max(0, Math.min(D - 1.001, (z + .5) / 2 - .5)), j = Math.floor(v), q = v - j; for (let x = 0; x < W2; x++){ const u = Math.max(0, Math.min(W - 1.001, (x + .5) / 2 - .5)), i = Math.floor(u), p = u - i, o = j * W + i; out[(z * W2 + x) * 4 + c] = 255 * ((a[o] * (1 - p) + a[o + 1] * p) * (1 - q) + (a[o + W] * (1 - p) + a[o + W + 1] * p) * q); } }
  };
  const W2 = W * 2, D2 = D * 2, A = new Uint8Array(W2 * D2 * 4), B = new Uint8Array(W2 * D2 * 4);
  L.forEach((a, k) => up(a, W2, D2, k < 4 ? A : B, k & 3));
  return [dataTex(A, W2, D2), dataTex(B, W2, D2)];
}
function heightTex(H){
  const w = H.W + 1, h = H.H + 1, d = new Uint16Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(H.hgt[i]);
  return dataTex(d, w, h, {format: THREE.RedFormat, type: THREE.HalfFloatType});
}
// tree shadows and the gloom under the canopy, drawn once from above: r = sunlight, g = open sky
function shadeTex(H, plants, folk){
  const k = Math.min(4, 4000 / H.H, 4000 / H.W), W = Math.round(H.W * k), D = Math.round(H.H * k), mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = D; const x = c.getContext('2d', {willReadFrequently: true}); x.fillStyle = '#fff'; x.fillRect(0, 0, W, D); return x; };
  const s = mk(), a = mk(), info = atlasInfo[H.theme], img = got['trees-' + H.theme].image, sil = {};
  const blob = document.createElement('canvas'); blob.width = blob.height = 64; { const x = blob.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(.45, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const silhouette = n => sil[n] || (sil[n] = (() => { const sp = info.sprites[n], [u, v, w, h] = sp.L, [AW, AH] = info.size, c = document.createElement('canvas'); c.width = 96; c.height = Math.max(8, Math.round(96 * sp.h / sp.w)); const x = c.getContext('2d'); x.drawImage(img, u * AW, (1 - v - h) * AH, w * AW, h * AH, 0, 0, c.width, c.height); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); return c; })());
  const len = 1 / Math.tan(EL), ang = Math.atan2(-SUN.z, -SUN.x);     // the way shadows fall
  for (const p of plants){
    const sp = info.sprites[p.n], w = sp.w * p.s, h = sp.h * p.s, px = (p.x - H.x0) * k, pz = (p.z - H.z0) * k; if (px < -60 || pz < -60 || px > W + 60 || pz > D + 60) continue;
    s.save(); s.translate(px, pz); s.rotate(ang + Math.PI / 2); s.globalAlpha = .9; s.drawImage(silhouette(p.n), -w * k / 2, -h * len * k, w * k, h * len * k); s.restore();
    const big = h > 1.4, r = w * (big ? .62 : .5) * k; a.globalAlpha = big ? Math.min(.9, h / 9) : .8; a.drawImage(blob, px - r, pz - r, r * 2, r * 2);
  }
  for (const m of H.marks) if (!/^(balloon|sailboat|lighthouse)/.test(m.k)) paintShade(m.k, m, s, a, ([x, z]) => [(x - H.x0) * k, (z - H.z0) * k], [-SUN.x / SUN.y, -SUN.z / SUN.y]);
  paintFolk(folk, a, ([x, z]) => [(x - H.x0) * k, (z - H.z0) * k], k);
  const sd = s.getImageData(0, 0, W, D).data, ad = a.getImageData(0, 0, W, D).data, o = new Uint8Array(W * D * 2), q = new Uint8Array(W * D);
  // soften the edges once, for the whole picture (blurring tree by tree takes minutes)
  for (let y = 0, i = 0; y < D; y++) for (let x = 0; x < W; x++, i++) q[i] = (sd[(x ? i - 1 : i) * 4] + 2 * sd[i * 4] + sd[(x < W - 1 ? i + 1 : i) * 4] + 2) >> 2;
  for (let y = 0, i = 0; y < D; y++){ const u = y ? -W : 0, d = y < D - 1 ? W : 0; for (let x = 0; x < W; x++, i++){ o[i * 2] = (q[i + u] + 2 * q[i] + q[i + d] + 2) >> 2; o[i * 2 + 1] = ad[i * 4]; } }
  return dataTex(o, W, D, {format: THREE.RGFormat, mips: true, aniso: true});
}

/* ---------------- ground ---------------- */
// how much light each kind of grass gives back, and how it varies across the course. The ground and the blades standing on it share this, so they always match
const ALB = {FAIR: [.088, .134, .039], TEE: [.095, .145, .042], FIRST: [.072, .112, .033], ROUGH: [.061, .096, .028], GREENS: [.106, .158, .056], FRINGE: [.080, .123, .038], DEEP: [.052, .072, .025], LITTER: [.150, .098, .056]};
const TURF = Object.entries(ALB).map(([k, v]) => `#define ${k} vec3(${f3(v)})`).join('\n') + `
uniform vec2 uDA, uDB; uniform float uPat, uDry;
// mown bands: which way the blades lie, +1 or -1. f says how fine they are on screen, so they fade before they can shimmer
float band(vec2 p, vec2 d, float w, float f){ return clamp(sin(dot(p, d) / w * 3.14159265) * 5., -1., 1.) * (1. - smoothstep(.35, 1., f / w)); }
float napOf(vec2 p, vec2 vh, float f){ if (uPat < .5) return band(p, uDA, 9., f) * dot(uDA, vh); if (uPat < 1.5) return .75 * (band(p, uDA, 6.4, f) * dot(uDA, vh) + band(p, uDB, 6.4, f) * dot(uDB, vh)); return band(p, uDA, 6.4, f) * dot(uDA, vh); }
vec3 fairTone(vec4 n1, vec4 n2, float nap){ vec3 c = FAIR * (1. + (n1.r - .5) * .16 + (n2.g - .5) * .20); c *= 1. + nap * vec3(.155, .135, .10); return mix(c, c * vec3(1.26, 1.04, .78), smoothstep(.55, .9, n2.b) * (.28 + .5 * uDry)); }
vec3 roughTone(vec4 n1, vec4 n2){ vec3 c = ROUGH * (1. + (n1.r - .5) * .30 + (n2.g - .5) * .32); return mix(c, c * vec3(1.38, 1.08, .78), smoothstep(.45, .85, n2.b) * (.45 + .45 * uDry)); }
vec3 deepTone(vec4 n1, vec4 n2){ vec3 c = DEEP * (1. + (n1.r - .5) * .40 + (n2.g - .5) * .46); return mix(c, c * vec3(1.9, 1.35, 1.0) + vec3(.014, .010, .004), clamp(smoothstep(.42, .80, n1.g + uDry * .24), 0., 1.) * (.45 + .55 * uDry)); }
`;
const turfUniforms = H => { const th = Math.atan2(H.pin.x - H.tee.x, H.pin.z - H.tee.z), pat = H.index % 3; return {uDA: {value: new THREE.Vector2(Math.sin(th + (pat ? .72 : 0)), Math.cos(th + (pat ? .72 : 0)))}, uDB: {value: new THREE.Vector2(Math.sin(th - (pat === 1 ? .72 : 1.571)), Math.cos(th - (pat === 1 ? .72 : 1.571)))}, uPat: {value: pat}, uDry: {value: H.theme === 'coast' ? 1 : H.theme === 'pine' ? .25 : 0}}; };
function groundMaterial(H, T){
  const m = new THREE.MeshLambertMaterial({color: 0xffffff}), u = {...T.turf,
    tM0: {value: T.m0}, tM1: {value: T.m1}, tShade: {value: T.shade}, tNoise: {value: noiseT}, tFair: {value: got.fair}, tRough: {value: got.rough}, tGreen: {value: got.green}, tSand: {value: got.sand}, tSandN: {value: got.sandN}, tPath: {value: got.path}, tLitter: {value: got.litter}, tRock: {value: got.rock || got.path}, tRockN: {value: got.rockN || got.sandN}, tSky: {value: got['sky-' + H.theme]},
    uBox: {value: new THREE.Vector4(H.x0, H.z0, 1 / H.W, 1 / H.H)}, uPin: {value: new THREE.Vector2(H.pin.x, H.pin.z)}, uWY: {value: H.waterY}, uOut: {value: H.theme === 'coast' ? new THREE.Vector2(.90, .84) : new THREE.Vector2(.62, .55)}};
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, WX);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PICTURE + TURF + (H.cliff ? '#define CLIFF\nuniform sampler2D tRock, tRockN;\n' : '') + `
varying vec3 vW; uniform sampler2D tM0, tM1, tShade, tNoise, tFair, tRough, tGreen, tSand, tSandN, tPath, tLitter; uniform vec4 uBox; uniform vec2 uPin; uniform float uWY; uniform vec2 uOut;
float gSun = 1., gAO = 1., gGrass = 1., gWet = 0., gPool = 0., gRock = 0.; vec3 gAlb; vec3 gN;
float cut(float m, float soft){ float w = max(fwidth(m) * .8, soft); return smoothstep(.5 - w, .5 + w, m); }
// turf grown blade by blade and lit by this sun, seen the way a golfer sees it, then laid on the ground. Two copies trade places so the repeat never shows
vec3 lay(sampler2D t, vec2 p, float T, float k){ vec2 a = vec2(-p.x, p.y) / T, dx = dFdx(a), dy = dFdy(a); vec3 c = k < .999 ? textureGrad(t, a, dx, dy).rgb : vec3(0.); if (k > .001) c = mix(c, textureGrad(t, a + vec2(.413, .271), dx, dy).rgb, k); return c * 4.; }`)
    .replace('#include <map_fragment>', `
vec2 p = vW.xz, uv = (p - uBox.xy) * uBox.zw; float inb = step(0., min(min(uv.x, uv.y), min(1. - uv.x, 1. - uv.y)));
vec4 A = texture2D(tM0, uv) * inb, B = texture2D(tM1, uv) * inb; vec2 ed2 = min(uv, 1. - uv) / uBox.zw; float inner = inb * smoothstep(0., 22., min(ed2.x, ed2.y)); vec2 sh = mix(uOut, texture2D(tShade, uv).rg, inner);
vec3 vd = vW - cameraPosition; float dist = length(vd); vd /= dist; vec2 vh = normalize(vd.xz + 1e-5); float fp = max(length(dFdx(p)), length(dFdy(p)));
if (distance(p, uPin) < ${CUP.toFixed(4)}) discard;
vec4 n1 = texture2D(tNoise, p / 39.), n2 = texture2D(tNoise, p.yx / 151. + .37); float swap = smoothstep(.44, .56, texture2D(tNoise, p / 7.3 + .2).g);
vec3 tr = lay(tRough, p, 2., swap), tf = lay(tFair, p, 1., swap); float lr = clamp(dot(tr, vec3(.33)) - 1., -.8, 1.2);
vec3 rough = tr * roughTone(n1, n2), deep = tr * deepTone(n1, n2);
// old needles and leaves under the trees, thinning out toward the light
float gloom = smoothstep(.80, .34, sh.g + (n1.a - .5) * .30 - lr * .05); if (gloom > .002) deep = mix(deep, lay(tLitter, p, 2., swap) * LITTER * (1. + (n1.r - .5) * .5), gloom * (uDry > .9 ? .45 : .92));
float mR = cut(B.a * smoothstep(0., .5, inner + n1.b * .3) + lr * .14 + (n1.a - .5) * .20, .05); vec3 c = mix(deep, rough, mR);
// fairway, with a band of first cut round it
float ra = lr * .035; float mF = cut(A.r + ra, .02), mC = cut(A.r + .20 + ra, .03); float nap = napOf(p, vh, fp);
c = mix(c, mix(tr, tf, .55) * FIRST * (1. + (n1.r - .5) * .2), mC * .9); c = mix(c, tf * fairTone(n1, n2, nap), mF);
float mT = cut(B.r + ra * .5, .02); if (mT > .001) c = mix(c, tf * TEE * (1. + band(p, uDA, 1.5, fp) * dot(uDA, vh) * .10 + (n1.r - .5) * .12), mT);
float mG0 = cut(A.b + ra * .6, .02), mG = cut(A.g + ra * .3, .015);
if (mG0 > .001){ float g1 = band(p, uDA, 1.35, fp), g2 = band(p, uDB, 1.35, fp); vec3 gr = lay(tGreen, p, .6, swap); gr = mix(vec3(1.), gr, .80) * GREENS * (1. + (g1 * dot(uDA, vh) + (uPat < 1.5 ? g2 * dot(uDB, vh) : 0.)) * .050 + (n1.r - .5) * .10 + (n2.g - .5) * .10); c = mix(c, mix(tf * FRINGE, gr, mG), mG0); }
gGrass = 1.; gN = vec3(0.);
float mP = cut(B.g * 1.12 + ra * .4, .02); if (mP > .001){ c = mix(c, texture2D(tPath, p / 1.5).rgb * vec3(.86, .82, .76) * (.9 + .25 * n1.a), mP); gGrass *= 1. - mP; }
float sa = A.a + ra * .5 + (n1.a - .5) * .05, mS = cut(sa, .012);
if (sa > .22 && sa < .86){   // the lip: turf rolls over the edge and shades the sand on the sunny side
  vec2 e = vec2(.5, 0.); vec2 g = vec2(texture2D(tM0, uv + e.xy * uBox.zw).a - texture2D(tM0, uv - e.xy * uBox.zw).a, texture2D(tM0, uv + e.yx * uBox.zw).a - texture2D(tM0, uv - e.yx * uBox.zw).a); vec2 gd = g / max(length(g), 1e-3); float toSun = -dot(gd, normalize(SUNV.xz)), lit = max(toSun, 0.);
  float in_ = smoothstep(.5, .505, sa) * (1. - smoothstep(.51 + .06 * lit, .60 + .12 * lit, sa)); gSun *= 1. - in_ * smoothstep(-.35, .6, toSun) * .86; gAO *= 1. - in_ * .22;
  float out_ = smoothstep(.36, .5, sa) * (1. - smoothstep(.5, .51, sa)); c *= 1. + out_ * (.18 - toSun * .22); gN += vec3(-gd.x, 0., -gd.y) * out_ * .55 + vec3(gd.x, 0., gd.y) * in_ * .5; }
if (mS > .001){ vec2 q = vec2(p.x * .8 - p.y * .6, p.x * .6 + p.y * .8) / 2.2; vec3 s = texture2D(tSand, q).rgb * vec3(1.06, 1.10, 1.17) * (.92 + .20 * n1.r); vec3 sn = texture2D(tSandN, q).xyz * 2. - 1.; gN += vec3(sn.x * .8 + sn.y * -.6, 0., sn.x * -.6 + sn.y * .8) * mS * .75; c = mix(c, s, mS); gGrass *= 1. - mS; }
#ifdef CLIFF
{ // bare rock wherever the land is too steep for grass, mapped from the sides so it never stretches
  vec3 wn = normalize((vec4(vNormal, 0.) * viewMatrix).xyz); float st = smoothstep(.84, .66, wn.y + (n1.a - .5) * .16 + lr * .03) * (1. - mS);
  gRock = st; if (st > .002){ vec3 bw = pow(abs(wn) + .02, vec3(4.)); bw /= bw.x + bw.y + bw.z; vec2 a = vec2(p.y, vW.y) / 6.3, b = vec2(p.x, vW.y) / 6.3 + .37, d = p / 6.3; vec3 k = texture2D(tRock, a).rgb * bw.x + texture2D(tRock, d).rgb * bw.y + texture2D(tRock, b).rgb * bw.z; vec3 na = texture2D(tRockN, a).xyz * 2. - 1., nb = texture2D(tRockN, b).xyz * 2. - 1.;
    float l = dot(k, vec3(.3, .6, .1)), lay2 = texture2D(tNoise, vec2(vW.y * .11 + n1.g * .5, p.x * .008 + p.y * .008)).r; k = mix(vec3(l) * vec3(1.05, 1., .94), k, .45) * (1.15 + 1.1 * lay2); k = mix(k, k * vec3(.72, .85, .50), smoothstep(.45, .8, wn.y) * .7); c = mix(c, k, st); gN += (vec3(0., na.y, na.x) * bw.x + vec3(nb.x, nb.y, 0.) * bw.z) * st * 1.1; gGrass *= 1. - st; gAO *= 1. - st * .25 * (1. - lay2); } }
#endif
gSun *= sh.r * cloudSun(p); gAO *= mix(.42, 1., sh.g);
// rain soaks in: everything darker, puddles on the path and in the low spots
float soak = uWy.z * (1. - .55 * (1. - sh.g)); c *= mix(vec3(1.), mix(vec3(.74,.78,.74), vec3(.52,.49,.46), max(mS, mP)), soak); gWet = soak; gPool = soak * mP * (1. - gRock) * smoothstep(.52, .60, texture2D(tNoise, p / 9.).g * .7 + n1.b * .3 + soak * .07);
// wet, muddy banks at the water's edge
float wet = smoothstep(.42, .02, vW.y - uWY) * step(-39., uWY) * smoothstep(.01, .16, B.b); c = mix(c, c * vec3(.42, .40, .38), wet); gGrass *= 1. - wet;
gAlb = c; diffuseColor.rgb = c;`)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(gN, 0.)).xyz);')
    .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gSun / max(uWr.y, .05);'))
    .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gAO;')
    .replace('#include <opaque_fragment>', `
{ // blades let light through and catch the sky at a low angle
  float into = pow(max(dot(vd, SUNV), 0.), 3.), graze = pow(1. - clamp(-vd.y, 0., 1.), 6.);
  outgoingLight += gGrass * (gAlb * vec3(1.25, 1.1, .5) * SUNC * into * gSun * .55 + gAlb * vec3(1.15, 1.05, .85) * graze * (.14 + .30 * gSun) * gAO);
  if (gWet > .01){ vec3 N = normalize((vec4(normal, 0.) * viewMatrix).xyz), up = normalize(mix(N, vec3(0., 1., 0.), .55 + .45 * gPool)), R = reflect(vd, up); R.y = abs(R.y) + .02; float fr = pow(1. - clamp(dot(-vd, up), 0., 1.), 4.); vec3 shine = AMB * .62; if (gPool > .01) shine = mix(shine, skyAt(normalize(R)), gPool); outgoingLight = mix(outgoingLight, shine * mix(.5, 1., gAO), gWet * mix(mix(.02, .34, fr) * (.45 + .55 * (1. - gGrass)), .16 + .80 * fr, gPool)); }
  outgoingLight = haze(outgoingLight, dist, vd); }
#include <opaque_fragment>`);
  };
  return m;
}
function groundMesh(H, mat){
  // a metre grid where people play
  const nx = H.W, nz = H.H, n = (nx + 1) * (nz + 1), pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), idx = new Uint32Array(nx * nz * 6), h = H.hgt, w = nx + 1;
  for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++){
    pos[k * 3] = H.x0 + i; pos[k * 3 + 1] = h[k]; pos[k * 3 + 2] = H.z0 + j;
    const dx = h[j * w + Math.min(nx, i + 1)] - h[j * w + Math.max(0, i - 1)], dz = h[Math.min(nz, j + 1) * w + i] - h[Math.max(0, j - 1) * w + i], l = 126 / Math.hypot(dx / 2, 1, dz / 2);
    nor[k * 4] = -dx / 2 * l; nor[k * 4 + 1] = l; nor[k * 4 + 2] = -dz / 2 * l;
  }
  // split each square along the flatter diagonal, so ridges and bunker lips run smooth instead of in teeth
  for (let j = 0, q = 0; j < nz; j++) for (let i = 0; i < nx; i++){ const a = j * w + i, c = a + w; if (Math.abs(h[a] - h[c + 1]) < Math.abs(h[a + 1] - h[c])){ idx[q++] = a; idx[q++] = c; idx[q++] = c + 1; idx[q++] = a; idx[q++] = c + 1; idx[q++] = a + 1; } else { idx[q++] = a; idx[q++] = c; idx[q++] = a + 1; idx[q++] = a + 1; idx[q++] = c; idx[q++] = c + 1; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; return m;
}
// rolling land from the edge of play out to the painted hills
function outerHeight(H, x, z){
  const ex = Math.max(H.x0 - x, x - (H.x0 + H.W), 0), ez = Math.max(H.z0 - z, z - (H.z0 + H.H), 0), e = Math.hypot(ex, ez);
  const cx = Math.max(H.x0, Math.min(H.x0 + H.W, x)), cz = Math.max(H.z0, Math.min(H.z0 + H.H, z)), b = heightAt(H, cx, cz), k = Math.min(1, e / 90);
  if (H.ocean){ const sea = H.baseHeight(x, z); if (sea < H.waterY + 1.2) return b + (Math.min(sea, H.waterY - 1.5) - b) * Math.min(1, e / 12); }
  return b * (1 - k * .5) + fbm(x / 150, z / 150, H.index + 40) * 22 * k + Math.min(9, e * .035);
}
function outerMesh(H, mat){
  const M = 460, R = [0, 1.2, 4, 9, 16, 26, 40, 58, 80, 108, 142, 184, 236, 300, 376, M], per = [], st = 8, x1 = H.x0 + H.W, z1 = H.z0 + H.H;
  for (let x = H.x0; x < x1; x += st) per.push([x, H.z0, 0, -1]); per.push([x1, H.z0, 1, -1]);
  for (let z = H.z0 + st; z < z1; z += st) per.push([x1, z, 1, 0]); per.push([x1, z1, 1, 1]);
  for (let x = x1 - st; x > H.x0; x -= st) per.push([x, z1, 0, 1]); per.push([H.x0, z1, -1, 1]);
  for (let z = z1 - st; z > H.z0; z -= st) per.push([H.x0, z, -1, 0]); per[0][2] = -1;
  const n = per.length, pos = [], idx = [];
  for (const r of R) for (const [x, z, a, b] of per){ const X = x + a * r, Z = z + b * r; pos.push(X, r === 0 ? heightAt(H, X, Z) - .02 : outerHeight(H, X, Z), Z); }
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++){ const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d = b + n; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
}

/* ---------------- trees, shrubs, reeds ---------------- */
function plantList(H){
  const info = atlasInfo[H.theme].sprites, r = rng(H.index * 31 + 7), out = [], pick = a => a[Math.floor(r() * a.length)], add = (n, x, z, h, y) => { const sp = info[n]; if (sp) out.push({n, x, z, y: y ?? heightAt(H, x, z), s: h / sp.h, b: .88 + r() * .24, ph: r() * 6.28}); };
  const kinds = Object.fromEntries(Object.entries({pine: H.theme === 'pine' ? ['spruce1', 'spruce2', 'spruce3', 'pine1', 'pine2', 'pine3', 'pine1', 'pine2', 'spruce1'] : ['spruce1', 'spruce2'], oak: H.theme === 'park' ? ['oak1', 'oak2', 'oak3', 'maple1', 'maple2', 'ash1', 'birch1', 'oak1', 'maple1'] : H.theme === 'pine' ? ['birch2'] : ['oak2', 'ash2'], palm: ['palm1', 'palm2', 'palm3'], bush: ['bush1', 'bush2', 'azalea1']}).map(([k, v]) => [k, v.filter(n => info[n])]));
  for (const t of H.trees) add(pick(kinds[t.kind]), t.x, t.z, t.h * 1.04, t.y);
  // woods beyond the edge of play
  const far = H.theme === 'coast' ? ['palm', 'palm', 'bush', 'oak'] : H.theme === 'pine' ? ['pine', 'pine', 'pine', 'oak'] : ['oak', 'oak', 'pine'], M = 150;
  for (let gz = -M; gz < H.H + M; gz += 7) for (let gx = -M; gx < H.W + M; gx += 7){
    if (gx > -3 && gx < H.W + 3 && gz > -3 && gz < H.H + 3) continue;
    const e = Math.hypot(Math.max(-gx, gx - H.W, 0), Math.max(-gz, gz - H.H, 0)); if (e > M || r() > (H.theme === 'coast' ? .30 : .74) * (1 - e / M * .55)) continue;
    const x = H.x0 + gx + r() * 7, z = H.z0 + gz + r() * 7, y = outerHeight(H, x, z); if (H.taken(x, z)) continue; if (H.waterY > -40 && y < H.waterY + .5) continue;
    const k = pick(far); add(pick(kinds[k]), x, z, {pine: 19, oak: 15, palm: 14, bush: 2.4}[k] * (.8 + r() * .5), y);
  }
  // shrubs where the rough meets the trees, reeds along ponds, tall fescue on the links and in the pines
  const at = (x, z) => surfaceAt(H, x, z), nearT = (x, z, R, T) => { for (let a = 0; a < 8; a++) if (at(x + Math.cos(a * .785) * R, z + Math.sin(a * .785) * R) === T) return true; return false; };
  let nf = 0; const sl = [0, 0];
  for (let gz = 4; gz < H.H - 4; gz += 2) for (let gx = 4; gx < H.W - 4; gx += 2){
    const x = H.x0 + gx + r() * 2, z = H.z0 + gz + r() * 2, t = at(x, z); if (t === OB || H.taken(x, z, -3)) continue; if (H.cliff){ slopeAt(H, x, z, sl); if (Math.hypot(sl[0], sl[1]) > .45) continue; }
    if (t === DEEP){
      const f = fbm(x / 17, z / 17, H.index + 61);
      if (f > .10 && r() < .5 && nearT(x, z, 3.2, ROUGH) && !nearT(x, z, 2.2, ROUGH)){ const g = fbm(x / 40, z / 40, H.index + 71); add(H.theme === 'coast' ? (g > .05 ? 'azalea1' : 'bush1') : g > .10 ? 'azalea1' : g > -.03 ? 'azalea2' : 'bush1', x, z, 1.1 + r() * .7); continue; }
      if (H.theme !== 'park' && nf < 2600 && fbm(x / 26, z / 26, H.index + 81) > (H.theme === 'coast' ? -.10 : .08) && r() < .42){ nf++; add(H.theme === 'coast' && r() < .5 ? 'fescue1' : 'fescue2', x, z, .55 + r() * .45); }
    }
    if (H.waterY > -40 && !H.ocean && (t === ROUGH || t === DEEP) && nearT(x, z, 1.6, WATER) && fbm(x / 12, z / 12, H.index + 91) > .02 && r() < .8) add('reeds1', x, z, 1.1 + r() * .7);
  }
  return out;
}
function plantMeshes(H, plants){
  const A = atlasInfo[H.theme], names = Object.keys(A.sprites), N = names.length, v4 = k => names.map(n => new THREE.Vector4(...(A.sprites[n][k] || [0, 0, 0, 0])));
  // front to back from the tee, so the near ones hide the far ones cheaply
  const d = H.segs[0]; plants.sort((a, b) => (a.x * d.dx + a.z * d.dz) - (b.x * d.dx + b.z * d.dz));
  // trees with others standing between them and the sun are darker low down
  const cell = new Map(), key = (x, z) => Math.floor(x / 8) + ',' + Math.floor(z / 8); for (const p of plants) if (A.sprites[p.n].h * p.s > 4){ const k = key(p.x, p.z); cell.set(k, (cell.get(k) || 0) + 1); }
  const pos = new Float32Array(plants.length * 4), inf = new Float32Array(plants.length * 4);
  plants.forEach((p, i) => { let o = 0; for (const q of [7, 14]) o += cell.get(key(p.x + SUN.x * q * 1.4, p.z + SUN.z * q * 1.4)) || 0; pos.set([p.x, p.y - .06, p.z, p.s], i * 4); inf.set([names.indexOf(p.n), p.b, p.ph, Math.min(1, o / 3)], i * 4); });
  const u = {...WX, tAtlas: {value: got['trees-' + H.theme]}, tSky: {value: got['sky-' + H.theme]}, uL: {value: v4('L')}, uB: {value: v4('B')}, uT: {value: v4('T')}, uS: {value: names.map(n => new THREE.Vector2(A.sprites[n].w, A.sprites[n].h))}, uAS: {value: new THREE.Vector2(...A.size)}, uTime: {value: 0}, uWind: {value: 0}};
  const frag = PICTURE + `uniform sampler2D tAtlas; uniform vec2 uAS; varying vec4 vUV; varying vec4 vI; varying vec3 vP;
    void main(){ vec4 a = texture2D(tAtlas, vUV.xy), b = texture2D(tAtlas, vUV.zw); vec2 q = vUV.xy * uAS; float mip = max(0., .5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q))))); float al = mix(a.a, b.a, vI.x); al *= 1. + mip * .24; al = clamp((al - .42 - vI.w) / max(fwidth(al), .02) + .5, 0., 1.); if (al < .04) discard;
      vec3 c = mix(a.rgb, b.rgb, vI.x) * vI.y; c *= mix(1., smoothstep(-.25, .75, vI.z), .75) * DULL; c = mix(c, vec3(dot(c, vec3(.3, .6, .1))), uWx.z * .16); vec3 d = vP - cameraPosition; float l = length(d); gl_FragColor = vec4(haze(c, l, d / l), al);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const sx = SUN.x.toFixed(4), sz = SUN.z.toFixed(4), vert = top => COMMON + `attribute vec4 iP, iI; uniform vec4 uL[${N}], uB[${N}], uT[${N}]; uniform vec2 uS[${N}]; uniform float uTime, uWind; varying vec4 vUV; varying vec4 vI; varying vec3 vP;
    void main(){ int k = int(iI.x + .5); vec2 s = uS[k] * iP.w; vec3 c = iP.xyz; vec3 to = cameraPosition - (c + vec3(0., s.y * .5, 0.)); float hd = max(length(to.xz), .01), el = atan(to.y, hd); vec2 v = -to.xz / hd;` + (top ? `
      if (uT[k].z == 0. || el < .55){ gl_Position = vec4(2., 2., 2., 1.); return; }
      vec2 sh = normalize(vec2(${sx}, ${sz})), rt = vec2(sh.y, -sh.x); vec2 o = (position.x * rt + (position.y - .5) * sh) * s.x; vec3 p = c + vec3(o.x, s.y * .66, o.y); vec4 t = uT[k]; vec2 q = vec2(position.x + .5, position.y); vUV = (t.xy + q * t.zw).xyxy; vI = vec4(0., iI.y, 1., 1.2 * (1. - smoothstep(.62, .95, el)));` : `
      float side = v.x * (${sz}) - v.y * (${sx}), ahead = dot(v, normalize(vec2(${sx}, ${sz})));   // which way the sun is from here
      vec3 right = vec3(-v.y, 0., v.x); float tilt = clamp(el - .07, -.05, .62), fx = side > 0. ? -1. : 1.;
      vec3 up = normalize(vec3(v.x * sin(tilt), cos(tilt), v.y * sin(tilt))); float y = position.y; vec3 p = c + right * position.x * s.x + up * y * s.y;
      p += right * (sin(uTime * 1.3 + iI.z) + .5 * sin(uTime * 3.1 + iI.z * 2.7)) * (.006 * (.4 + uWind) + .004 * max(0., uWind - 1.)) * y * y * s.y;
      vec2 q = vec2(position.x * fx + .5, y); vUV = vec4(uL[k].xy + q * uL[k].zw, uB[k].xy + q * uB[k].zw); vI = vec4(smoothstep(-.62, .72, ahead), iI.y, y + 1. - iI.w * 1.05, uT[k].z == 0. ? 0. : 1.2 * smoothstep(.78, 1.08, el));`) + `
      vI.y *= mix(1., mix(.42, 1., (cloudSun(iP.xz) - .26) / .74), uWx.x); vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
  const out = [];
  for (const top of [false, true]){
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iP', new THREE.InstancedBufferAttribute(pos, 4)); g.setAttribute('iI', new THREE.InstancedBufferAttribute(inf, 4)); g.instanceCount = plants.length;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({uniforms: u, vertexShader: vert(top), fragmentShader: frag, side: THREE.DoubleSide, alphaToCoverage: true})); m.frustumCulled = false; m.renderOrder = top ? 12 : 10; out.push(m);
  }
  return {meshes: out, u};
}

/* ---------------- what the ponds reflect ---------------- */
// draws the trees, the banks and the sky again from under the water, upside down, at a lower size. Only when a pond is in the picture.
export const MIRROR = 2;      // the layer for everything worth reflecting
function makeMirror(H, water){
  const Y = H.waterY, box = new THREE.Box3(); let any = false; for (let j = 0; j < H.H; j += 2) for (let i = 0; i < H.W; i += 2) if (H.typ[j * H.W + i] === WATER){ any = true; box.expandByPoint(new THREE.Vector3(H.x0 + i, Y, H.z0 + j)); } if (!any) return null; box.min.y -= .1; box.max.y += .1;
  const cam = new THREE.PerspectiveCamera(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(0, Y, 0), eye = new THREE.Vector3(), view = new THREE.Vector3(), look = new THREE.Vector3(), rot = new THREE.Matrix4(), fr = new THREE.Frustum(), pv = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), size = new THREE.Vector2(); let rt = null, scale = .5; cam.layers.set(MIRROR);
  const M = {detail(k){ scale = k; if (!k){ water.u.uMirOn.value = 0; if (rt){ rt.dispose(); rt = null; } } }, dispose(){ if (rt) rt.dispose(); },
    render(renderer, scene, camera){
      const u = water.u; u.uMirOn.value = 0; if (!scale) return; camera.updateMatrixWorld(); eye.setFromMatrixPosition(camera.matrixWorld); if (eye.y < Y + .25) return; fr.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); if (!fr.intersectsBox(box) || box.distanceToPoint(eye) > 320) return;
      renderer.getDrawingBufferSize(size); const w = Math.max(64, Math.round(size.x * scale)), h = Math.max(64, Math.round(size.y * scale)); if (!rt) rt = new THREE.WebGLRenderTarget(w, h, {type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false}); else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      view.subVectors(at, eye).reflect(up).negate().add(at); rot.extractRotation(camera.matrixWorld); look.set(0, 0, -1).applyMatrix4(rot).add(eye); const target = at.clone().sub(look).reflect(up).negate().add(at); cam.position.copy(view); cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(up); cam.lookAt(target); cam.near = camera.near; cam.far = camera.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
      u.uMir.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // cut off everything under the surface by tilting the near plane onto it
      plane.setFromNormalAndCoplanarPoint(up, at).applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = cam.projectionMatrix, e = P.elements; q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - .003; e[14] = clip.w; cam.projectionMatrixInverse.copy(P).invert();
      const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto; u.tMir.value = rt.texture; u.uMirOn.value = 1; }};
  return M;
}

/* ---------------- blades of grass round the camera ---------------- */
// little see-through cards, each a clump of real blades, standing on the ground wherever you look. o: how many, over what square, card size, and whether they grow on the mown grass or in the rough
function turfCards(H, T, o){
  const g = new THREE.InstancedBufferGeometry(), r = rng(5 + o.count), long = o.long ? 1 : 0;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iR', new THREE.InstancedBufferAttribute(Float32Array.from({length: o.count * 4}, r), 4)); g.instanceCount = o.count;
  const u = {...WX, ...T.turf, tCards: {value: got.cards}, uC: {value: new THREE.Vector2()}, uTime: {value: 0}, uWind: {value: new THREE.Vector2()}, tM0: {value: T.m0}, tM1: {value: T.m1}, tH: {value: T.h}, tShade: {value: T.shade}, tNoise: {value: noiseT}, tSky: {value: got['sky-' + H.theme]}, uBox: {value: new THREE.Vector4(H.x0, H.z0, 1 / H.W, 1 / H.H)}, uBall: T.ball, tSun: {value: null}, uSunM: {value: null}, uLive: {value: 0}};
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({uniforms: u, side: THREE.DoubleSide, alphaToCoverage: true, vertexShader: COMMON + TURF + `#include <packing>
attribute vec4 iR; uniform vec2 uC, uWind; uniform float uTime, uLive; uniform vec4 uBox; uniform vec3 uBall; uniform sampler2D tM0, tM1, tH, tShade, tNoise, tSun; uniform mat4 uSunM; varying vec3 vT; varying vec2 vUV;
float live(vec3 p){ if (uLive < .5) return 1.; vec4 c = uSunM * vec4(p, 1.); vec3 q = c.xyz / c.w; if (min(min(q.x, q.y), q.z) < .002 || max(max(q.x, q.y), q.z) > .998) return 1.; return step(q.z - .0016, unpackRGBAToDepth(texture2D(tSun, q.xy))); }
void main(){ const float S = ${o.size.toFixed(1)}; vec2 cell = iR.xy * S, w = cell + floor((uC - cell) / S + .5) * S; float d = distance(w, uC) / S, sc = 1. - smoothstep(.36, .5, d); vUV = vec2(0.); vT = vec3(0.); gl_Position = vec4(2., 2., 2., 1.); if (sc <= 0.) return;
  vec2 uv = (w - uBox.xy) * uBox.zw; if (min(min(uv.x, uv.y), min(1. - uv.x, 1. - uv.y)) < .002) return; vec4 A = texture2D(tM0, uv), B = texture2D(tM1, uv), n1 = texture2D(tNoise, w / 39.), n2 = texture2D(tNoise, w.yx / 151. + .37), n3 = texture2D(tNoise, w / 5.7); vec2 sh = texture2D(tShade, uv).rg; float bare = max(max(A.a, B.g * 1.05), B.b * 1.1);
  float y = texture2D(tH, (w - uBox.xy + .5) / (1. / uBox.zw + 1.)).r; vec3 p = vec3(w.x, y, w.y), to = cameraPosition - p; float dist = length(to); to /= dist; vec2 vh = -normalize(to.xz); vec3 tone;
` + (long ? `
  float mown = max(max(A.r, A.b), B.r), lg = (1. - smoothstep(.20, .36, mown)) * (1. - smoothstep(.22, .40, bare)), deep = 1. - smoothstep(.35, .65, B.a), gloom = smoothstep(.80, .34, sh.g); if (lg < .05) return;
  sc *= lg * (.55 + .55 * iR.w) * (.60 + .80 * n3.a) * mix(1., mix(1.45, .55, gloom), deep); if (deep > .5 && iR.w < gloom * .80) return; tone = mix(roughTone(n1, n2), deepTone(n1, n2) * 1.1, deep);` : `
  float gr = smoothstep(.34, .50, A.b), tee = smoothstep(.50, .60, B.r), fw = smoothstep(.50, .60, A.r) * (1. - gr), fst = smoothstep(.30, .42, A.r) * (1. - fw) * (1. - gr) * (1. - tee), k = max(tee, max(fw, fst * 1.55)) * (1. - smoothstep(.24, .42, bare)); if (k < .05) return;
  sc *= k * (.72 + .40 * iR.w) * (.80 + .45 * n3.a); tone = mix(fairTone(n1, n2, napOf(w, vh, .02)), TEE * (1. + band(w, uDA, 1.5, .02) * dot(uDA, vh) * .10 + (n1.r - .5) * .12), tee); tone = mix(tone, FIRST * 1.02, fst);`) + `
  sc *= smoothstep(${(o.near || .7).toFixed(2)}, ${((o.near || .7) * 2).toFixed(2)}, dist) * mix(1., smoothstep(${long ? '.05, .26' : '.03, .13'}, distance(w, uBall.xy)), uBall.z); if (sc < .06) return;
  float a = atan(to.x, to.z) + (fract(iR.z * 4.) - .5) * 1.1, W = ${o.w.toFixed(3)} * (.80 + .45 * fract(iR.w * 7.)), T_ = position.y; vec3 rt = vec3(cos(a), 0., -sin(a)), q = p + rt * position.x * W; q.y += T_ * ${o.h.toFixed(4)} * sc - ${(o.h * .07).toFixed(4)}; q.xz += (uWind * (.5 + .5 * sin(uTime * 2.1 + w.x * .35 + w.y * .28)) * .9 + vec2(sin(iR.x * 40.), cos(iR.y * 40.)) * .10) * T_ * T_ * ${o.h.toFixed(4)};
  vUV = vec2((floor(iR.z * 3.999) + .5 + position.x * .985) * .25, ${long ? '.5 + .5 * ' : '.5 * '}(.004 + .992 * T_)); float cs = cloudSun(w); vec3 L = SUNC * .6428 * sh.r * cs * live(p + vec3(0., .03, 0.)) + AMB * mix(.42, 1., sh.g); float into = pow(max(dot(-to, SUNV), 0.), 3.); vT = 4. * tone * (L + vec3(1.25, 1.1, .5) * SUNC * into * sh.r * cs * .5 * T_) * mix(vec3(1.), vec3(.74,.78,.74), uWy.z); { float fr = pow(1. - clamp(to.y, 0., 1.), 4.); vT = mix(vT, 4. * AMB * .62 * mix(.5, 1., sh.g), uWy.z * (1. - .55 * (1. - sh.g)) * mix(.02, .34, fr) * .45); } gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    fragmentShader: `uniform sampler2D tCards; varying vec3 vT; varying vec2 vUV; void main(){ vec4 c = texture2D(tCards, vUV); vec2 q = vUV * vec2(2048., 512.); float mip = max(0., .5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q))))), a = c.a * (1. + mip * .22); a = clamp((a - .38) / max(fwidth(a), .06) + .5, 0., 1.) * smoothstep(.0, .42, fract(vUV.y * 2.)); if (a < .06) discard; gl_FragColor = vec4(c.rgb * vT, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));
  m.onBeforeRender = () => { const q = lamp && lamp.shadow.map; u.uLive.value = q ? 1 : 0; u.tSun.value = q ? q.texture : null; u.uSunM.value = lamp.shadow.matrix; };      // the shadow is drawn just before the picture, so ask for it at the last moment
  m.frustumCulled = false; m.renderOrder = 5; return {m, u, size: o.size, n: o.count, lead: o.lead || .36};
}

/* ---------------- water ---------------- */
// how far every bit of water is from dry land (red, metres) and whether it belongs to the sea (green). Sets the colour, the breakers and where the deep starts.
function shoreTexture(H){
  const pad = H.ocean ? 220 : 6, st = H.ocean ? 3 : 1.5, nx = Math.ceil((H.W + pad * 2) / st), nz = Math.ceil((H.H + pad * 2) / st), D = new Float32Array(nx * nz), x0 = H.x0 - pad, z0 = H.z0 - pad, x1 = H.x0 + H.W, z1 = H.z0 + H.H;
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++){ const x = x0 + (i + .5) * st, z = z0 + (j + .5) * st, inside = x >= H.x0 && x <= x1 && z >= H.z0 && z <= z1; D[k] = (inside ? heightAt(H, x, z) : outerHeight(H, x, z)) < H.waterY ? 1e5 : 0; }
  const sea = new Uint8Array(nx * nz); if (H.ocean){ const q = []; const hit = k => { if (D[k] > 0 && !sea[k]){ sea[k] = 1; q.push(k); } }; for (let i = 0; i < nx; i++){ hit(i); hit((nz - 1) * nx + i); } for (let j = 0; j < nz; j++){ hit(j * nx); hit(j * nx + nx - 1); } while (q.length){ const k = q.pop(), i = k % nx; if (i > 0) hit(k - 1); if (i < nx - 1) hit(k + 1); if (k >= nx) hit(k - nx); if (k < (nz - 1) * nx) hit(k + nx); } }
  // carry the sea flag a little way up the beach so the waterline stays clean
  if (H.ocean) for (let n = 0; n < 4; n++){ const p = sea.slice(); for (let j = 1, k; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++){ k = j * nx + i; if (!p[k] && !D[k] && (p[k - 1] || p[k + 1] || p[k - nx] || p[k + nx])) sea[k] = 1; } }
  const s2 = st * 1.4142, low = (k, o, c) => { const v = D[k + o] + c; if (v < D[k]) D[k] = v; };
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++){ if (i) low(k, -1, st); if (j){ low(k, -nx, st); if (i) low(k, -nx - 1, s2); if (i < nx - 1) low(k, -nx + 1, s2); } }
  for (let j = nz - 1, k = nx * nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--, k--){ if (i < nx - 1) low(k, 1, st); if (j < nz - 1){ low(k, nx, st); if (i < nx - 1) low(k, nx + 1, s2); if (i) low(k, nx - 1, s2); } }
  const px = new Uint16Array(nx * nz * 2), half = THREE.DataUtils.toHalfFloat; for (let k = 0; k < nx * nz; k++){ px[k * 2] = half(Math.min(400, D[k])); px[k * 2 + 1] = half(sea[k]); }
  const t = new THREE.DataTexture(px, nx, nz, THREE.RGFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return {t, box: new THREE.Vector4(x0, z0, 1 / (nx * st), 1 / (nz * st))};
}
function waterMesh(H, T){
  const sea = !!H.ocean, g = sea ? new THREE.CircleGeometry(6500, 64) : new THREE.PlaneGeometry(H.W, H.H); g.rotateX(-Math.PI / 2); const sh = shoreTexture(H);
  const u = {...WX, tSky: {value: got['sky-' + H.theme]}, tWave: {value: waveT}, tNoise: {value: noiseT}, tH: {value: T.h}, tShade: {value: T.shade}, tShore: {value: sh.t}, uShore: {value: sh.box}, uBox: {value: new THREE.Vector4(H.x0, H.z0, 1 / H.W, 1 / H.H)}, uTime: {value: 0}, uY: {value: H.waterY}, tMir: {value: null}, uMir: {value: new THREE.Matrix4()}, uMirOn: {value: 0}};
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
    fragmentShader: PICTURE + `varying vec3 vP; float h1(vec2 p){ p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    // rings where the rain lands
    vec2 rings(vec2 p, float t){ vec2 s = vec2(0.); for (int k = 0; k < 2; k++){ vec2 q = p * (k == 0 ? 2.1 : 3.3) + float(k) * 7.7, c = floor(q); float f = t * (1.3 + .5 * h1(c)) + h1(c + 3.) * 5., n = floor(f); f = fract(f); vec2 o = fract(q) - .5 - (vec2(h1(c + n), h1(c + n + 9.)) - .5) * .5; float d = length(o), r = f * .46, w = (d - r) * 34.; s += o / max(d, .01) * sin(clamp(w, -3.14, 3.14)) * (1. - f) * (1. - f); } return s; }
    uniform sampler2D tMir; uniform mat4 uMir; uniform float uMirOn;
    uniform sampler2D tWave, tNoise, tH, tShade, tShore; uniform vec4 uBox, uShore; uniform float uTime, uY;
    void main(){ vec2 p = vP.xz, uv = (p - uBox.xy) * uBox.zw; float inb = step(0., min(min(uv.x, uv.y), min(1. - uv.x, 1. - uv.y))); vec3 vd = vP - cameraPosition; float d = length(vd); vd /= d;
      float hh = mix(-9., texture2D(tH, (p - uBox.xy + .5) / (1. / uBox.zw + 1.)).r - uY, inb), dep = max(0., -hh); if (hh > .06) discard;
      vec2 so = texture2D(tShore, (p - uShore.xy) * uShore.zw).rg; float D = so.r, S = step(.5, so.g), t = uTime, down = -vd.y;
      // ripples: small and still on a pond, a proper swell at sea
      vec2 w = (texture2D(tWave, p / 9.3 + t * vec2(.012, .017)).xy + texture2D(tWave, p.yx / 4.1 - t * vec2(.021, .013)).xy - 1.) + (texture2D(tWave, p / 37. + t * vec2(.004, -.003)).xy - .5) * mix(.7, 2.6, S); if (uWr.x > .01){ w += rings(p, t) * uWr.x * 1.5 * smoothstep(46., 6., d); w += (texture2D(tWave, p / 1.3 + t * vec2(.05, -.04)).xy - .5) * uWr.x * .9; } float open = S * smoothstep(12., 95., D); vec3 N = normalize(vec3(w.x, 1. / (mix(.050, .15, open) * (1. / (1. + d * .006))), w.y));
      float nv = max(dot(N, -vd), 0.), F = .02 + .98 * pow(1. - nv, 5.); vec3 R = reflect(vd, N); R.y = abs(R.y) + .02 * S; R = normalize(R); vec3 refl = skyAt(R);
      // a true mirror of the trees and banks when there is one, and a good guess at the woods when there isn't
      if (uMirOn > .5){ vec4 m = uMir * vec4(vP, 1.); vec2 mu = m.xy / m.w + N.xz * vec2(.30, .55) * (1. / (1. + d * .03)); refl = texture2D(tMir, clamp(mu, .002, .998)).rgb; }
      else if (S < .5){ float tn = texture2D(tNoise, vec2(atan(R.z, R.x) * 1.9, .4)).r, line = .15 + tn * .15; float k = 1. - smoothstep(line - .03, line + .015, R.y); vec3 wood = mix(vec3(.022, .042, .014), vec3(.070, .120, .034), smoothstep(.0, line, R.y) * (.4 + tn)) * DULL; refl = mix(refl, wood, k * .92); }
      vec4 n1 = texture2D(tNoise, p / 61. + t * .0012), n2 = texture2D(tNoise, p.yx / 23. - t * .002); vec2 sh = mix(vec2(1.), texture2D(tShade, uv).rg, inb); sh.r *= cloudSun(p);
      // colour by distance from the shore, broken up by sandbars and weed
      float q = D * (.62 + .76 * n1.r); vec3 sb = mix(vec3(.170, .440, .370), vec3(.040, .270, .285), smoothstep(0., 15., q)); sb = mix(sb, vec3(.010, .115, .165), smoothstep(9., 64., q)); sb = mix(sb, vec3(.004, .052, .092), smoothstep(48., 165., q)); sb *= 1. - .34 * smoothstep(.52, .74, n1.g) * smoothstep(6., 22., D) * smoothstep(120., 50., D);
      vec3 pb = mix(vec3(.074, .092, .046), vec3(.017, .058, .046), smoothstep(0., 5., q)); pb = mix(pb, vec3(.007, .034, .037), smoothstep(4., 17., q)); pb *= 1. + (n2.g - .5) * .30;
      vec3 body = mix(pb, sb, S) * (SUNC * .75 * mix(.5, 1., sh.r) + AMB * .7);
      float tilt = dot(w, normalize(SUNV.xz)); body *= 1. + tilt / (1. + abs(tilt)) * mix(.20, .38, S);      // faces of the waves turned to the sun
      float sp = pow(max(dot(R, SUNV), 0.), 420.) * 26. * sh.r * uWx.x; vec3 c = mix(body, refl, F) + vec3(1., .93, .8) * sp;
      if (S > .5){ // breakers roll in along the beach and wash up the sand, with the odd whitecap further out
        float ph = D * .46 + t * .50 + (n2.r - .5) * 5. + (n1.b - .5) * 6., cr = smoothstep(.80, .99, sin(ph)) * smoothstep(19., 7., D) * smoothstep(.34, .60, n2.a * .6 + texture2D(tNoise, p / 6.1 + t * .013).r * .5), wash = smoothstep(2.6, .3, D - 1.1 * sin(t * .45 + n2.r * 7.)) * smoothstep(.28, .62, texture2D(tNoise, p / 9. + t * .010).a + .20);
        float cap = smoothstep(.70, .86, n2.r * .55 + texture2D(tNoise, p / 5.3 - t * .02).a * .55) * smoothstep(60., 130., D) * .30 * (1. - smoothstep(.25, .8, down)); c = mix(c, vec3(.90, .95, .98) * (SUNC * .20 + AMB * .45), clamp(cr * .80 + wash * .9 + cap, 0., .95)); }
      else c = mix(c, vec3(.32, .36, .30), smoothstep(.14, .0, dep) * .35);
      gl_FragColor = vec4(haze(c, d, vd), mix(smoothstep(-.06, .22, dep) * .97, 1., S * step(.6, dep)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));
  m.position.set(sea ? H.pin.x : H.x0 + H.W / 2, H.waterY, sea ? H.pin.z : H.z0 + H.H / 2); m.renderOrder = 20; m.frustumCulled = false; return {m, u, tex: sh.t};
}

/* ---------------- things on the course ---------------- */
const std = (color, roughness = .6, o = {}) => new THREE.MeshStandardMaterial({color, roughness, envMapIntensity: .45, ...o});
function rounded(w, h, d, r = .03, seg = 3){      // a box with soft edges
  const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r; s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
  const g = new THREE.ExtrudeGeometry(s, {depth: Math.max(.001, d - r * 2), bevelEnabled: true, bevelThickness: r, bevelSize: r * .7, bevelOffset: -r * .7, bevelSegments: seg, curveSegments: 5}); g.translate(0, 0, -(d - r * 2) / 2); return g;
}
function canvasTex(w, h, draw){ const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t; }
let kit = null;
function shared(){
  if (kit) return kit;
  const r = rng(3), wood = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#8a5a34'; x.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++){ const y = r() * h; x.strokeStyle = `rgba(${r() < .5 ? '58,34,16' : '176,124,78'},${.08 + r() * .22})`; x.lineWidth = .6 + r() * 2.2; x.beginPath(); x.moveTo(0, y); for (let k = 0; k <= 8; k++) x.lineTo(k * w / 8, y + Math.sin(k * .9 + i) * 2.4); x.stroke(); } }); wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  const hoop = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#d8691c'; x.fillRect(0, 0, w, h); for (let i = 0; i < 5200; i++){ x.fillStyle = r() < .5 ? 'rgba(120,48,6,.30)' : 'rgba(255,170,96,.25)'; x.fillRect(r() * w, r() * h, 1.6, 1.6); } x.strokeStyle = '#1d120b'; x.lineWidth = 3; for (const u of [0, .25, .5, .75, 1]){ x.beginPath(); x.moveTo(u * w, 0); x.lineTo(u * w, h); x.stroke(); } x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke(); for (const s of [.125, .625]){ x.beginPath(); x.ellipse((s + .125) * w, h / 2, w * .085, h * .40, 0, 0, 7); x.stroke(); } });
  kit = {wood: std(0xffffff, .72, {map: wood}), dark: std(0x2a2c2e, .55), metal: std(0xc9ced4, .28, {metalness: 1, envMapIntensity: 1}), white: std(0xf4f3ee, .35), hoop: std(0xffffff, .62, {map: hoop}), rubber: std(0x191a1c, .85), cream: std(0xe9dfc8, .6), green: std(0x1f5a3a, .5), red: std(0xb3262e, .5), glass: std(0xffffff, .05, {transparent: true, opacity: .16, envMapIntensity: 1.2, depthWrite: false})};
  return kit;
}
const mesh = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); q.castShadow = true; q.receiveShadow = true; return q; };
const rod = (r0, r1, h, seg = 8) => new THREE.CylinderGeometry(r1, r0, h, seg), ball = (r, a = 12, b = 8) => new THREE.SphereGeometry(r, a, b);
function golfCart(){
  const K = shared(), g = new THREE.Group(), s = new THREE.Shape(); s.moveTo(-1.12, .42); s.lineTo(-1.14, .78); s.quadraticCurveTo(-1.1, .9, -.9, .9); s.lineTo(-.34, .88); s.lineTo(-.24, .74); s.lineTo(.02, .72); s.lineTo(.06, .34); s.lineTo(.62, .32); s.quadraticCurveTo(.70, .40, .72, .74); s.quadraticCurveTo(.76, .94, .90, .90); s.quadraticCurveTo(1.16, .80, 1.22, .52); s.lineTo(1.2, .36); s.quadraticCurveTo(1.1, .26, .9, .26); s.lineTo(-1., .28); s.closePath();
  const b = new THREE.ExtrudeGeometry(s, {depth: 1.02, bevelEnabled: true, bevelThickness: .06, bevelSize: .05, bevelSegments: 4, curveSegments: 10}); b.translate(0, 0, -.51); b.rotateY(-Math.PI / 2); g.add(mesh(b, K.white));
  g.add(mesh(rounded(1.22, .07, 1.72, .033), K.green, 0, 1.94, -.12)); for (const x of [-.53, .53]) g.add(mesh(rod(.018, .018, 1.2), K.dark, x, 1.38, .72, -.14), mesh(rod(.018, .018, 1.08), K.dark, x, 1.40, -.84));
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), K.glass); ws.position.set(0, 1.42, .75); ws.rotation.x = -.14; g.add(ws);
  g.add(mesh(rounded(1.02, .13, .50, .05), K.cream, 0, .83, -.14), mesh(rounded(1.02, .44, .11, .05), K.cream, 0, 1.10, -.42, -.14), mesh(new THREE.TorusGeometry(.15, .016, 8, 24), K.dark, .24, 1.10, .46, -.9), mesh(rod(.014, .014, .4, 6), K.dark, .24, .96, .60, -.75));
  for (const [x, z] of [[-.52, .82], [.52, .82], [-.52, -.78], [.52, -.78]]) g.add(mesh(new THREE.TorusGeometry(.155, .075, 10, 24), K.rubber, x, .225, z, 0, Math.PI / 2), mesh(rod(.115, .115, .11, 18), K.metal, x, .225, z, 0, 0, Math.PI / 2));
  for (const x of [-.26, .26]){ g.add(mesh(rod(.12, .13, .86, 14), x < 0 ? K.red : K.dark, x, 1.12, -.98, .12)); for (let i = 0; i < 6; i++){ const a = i * 1.05; g.add(mesh(rod(.006, .006, .34, 5), K.metal, x + Math.cos(a) * .06, 1.68, -1.04 + Math.sin(a) * .06, .12), mesh(ball(.036, 8, 6), i % 3 ? K.metal : K.dark, x + Math.cos(a) * .07, 1.86, -1.06 + Math.sin(a) * .07)); } }
  for (const x of [-.36, .36]) g.add(mesh(ball(.06, 10, 8), K.metal, x, .70, 1.17)); return g;
}
// a stand bag in the player's colour with his clubs in it. It goes down beside him wherever he plays from
export function makeBag(color, name = 'BDB'){
  const K = shared(), g = new THREE.Group(), b = new THREE.Group(), c = new THREE.Color(color), css = k => '#' + c.clone().multiplyScalar(k).getHexString(), r = rng(color.length * 31 + color.charCodeAt(2) * 7 + color.charCodeAt(4));
  const skin = canvasTex(1024, 512, (x, w, h) => { x.fillStyle = css(.80); x.fillRect(0, 0, w, h); for (const [u, k] of [[.06, .20], [.50, .22], [.86, .08]]){ x.fillStyle = '#20242a'; x.fillRect(u * w, 0, k * w, h); x.fillStyle = '#f2efe6'; x.fillRect(u * w - 7, 0, 7, h); x.fillRect((u + k) * w, 0, 7, h); } x.fillStyle = 'rgba(0,0,0,.22)'; for (const y of [.13, .60]) x.fillRect(0, y * h, w, 5); x.strokeStyle = 'rgba(255,255,255,.28)'; x.setLineDash([7, 6]); x.lineWidth = 2; for (const y of [.15, .58, .92]){ x.beginPath(); x.moveTo(0, y * h); x.lineTo(w, y * h); x.stroke(); }
    x.save(); x.translate(.36 * w, .5 * h); x.rotate(-Math.PI / 2); x.fillStyle = '#fff'; x.font = '400 118px "Bowlby One", "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 0, 4, h * .8); x.restore(); for (let i = 0; i < 9000; i++){ x.fillStyle = r() < .5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.04)'; x.fillRect(r() * w, r() * h, 2, 2); } });
  const cloth = std(0xffffff, .68, {map: skin}), plain = std(0x23272d, .7), paint = new THREE.MeshStandardMaterial({color: c.clone().multiplyScalar(.8), roughness: .7, envMapIntensity: .4}), oval = o => { o.scale.z = .86; return o; }, strut = (a, e, rad, m) => { const A = new THREE.Vector3(...a), E = new THREE.Vector3(...e), o = mesh(rod(rad, rad, A.distanceTo(E), 8), m); o.position.copy(A).lerp(E, .5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), E.sub(A).normalize()); return o; };
  b.add(oval(mesh(new THREE.CylinderGeometry(.143, .124, .80, 32, 1, true), cloth, 0, .43, 0, 0, 2.2)), oval(mesh(new THREE.CylinderGeometry(.129, .131, .055, 28), K.rubber, 0, .035, 0)), oval(mesh(new THREE.CylinderGeometry(.136, .136, .01, 28), K.rubber, 0, .80, 0)), mesh(new THREE.TorusGeometry(.143, .017, 10, 32).rotateX(Math.PI / 2).scale(1, 1, .86), plain, 0, .835, 0));
  b.add(mesh(rounded(.185, .36, .085, .036), paint, 0, .29, -.135), mesh(rounded(.150, .13, .065, .028), plain, 0, .575, -.140), mesh(rounded(.080, .47, .150, .034), paint, .150, .37, 0), mesh(rounded(.012, .30, .006, .002), K.metal, .055, .30, -.180)); for (const [x0, y0, x1, y1] of [[-.135, .76, -.215, .62], [-.215, .62, -.205, .36], [-.205, .36, -.130, .22]]) b.add(strut([x0, y0, -.03], [x1, y1, -.05], .013, plain));
  const sock = [paint, K.white, plain]; for (let i = 0; i < 10; i++){ const a = i * 2.4, q = .035 + .062 * Math.sqrt(i / 10), x = Math.cos(a) * q, z = Math.sin(a) * q * .8, wood = i < 3, up = wood ? .36 + i * -.04 : .17 + (i % 4) * .035, tx = x * 1.75, tz = z * 1.75; b.add(strut([x, .80, z], [tx, .82 + up, tz], .0055, wood ? K.dark : K.metal)); if (wood){ const h = mesh(ball(.050, 16, 12), sock[i], tx, .86 + up, tz + .012); h.scale.set(1, 1.22, 1.18); b.add(h, mesh(rod(.026, .032, .13, 14), sock[(i + 1) % 3], tx, .76 + up, tz)); } else { const h = mesh(rounded(.074, .050, .013, .005), K.metal, tx + Math.cos(a) * .028, .84 + up, tz + Math.sin(a) * .028, .1, -a, .35); b.add(h); } }
  b.rotation.x = .27; g.add(b); for (const s of [-1, 1]) g.add(strut([s * .065, .60, .285], [s * .235, .01, .60], .0085, K.dark), mesh(ball(.016, 10, 8), K.rubber, s * .235, .012, .60)); const towel = mesh(rounded(.115, .30, .010, .004), K.white, -.155, .50, .15, .16, .9, 0); g.add(towel);
  g.userData.drop = () => { skin.dispose(); cloth.dispose(); plain.dispose(); paint.dispose(); g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }; return g;
}
function bench(){ const K = shared(), g = new THREE.Group(); for (let i = 0; i < 4; i++) g.add(mesh(rounded(1.5, .035, .10, .012), K.wood, 0, .45, -.18 + i * .118)); for (let i = 0; i < 3; i++) g.add(mesh(rounded(1.5, .10, .03, .012), K.wood, 0, .60 + i * .125, -.27 - i * .022, -.17)); for (const x of [-.62, .62]) g.add(mesh(rounded(.05, .45, .42, .015), K.dark, x, .225, -.03), mesh(rounded(.05, .46, .045, .015), K.dark, x, .68, -.30, -.17)); return g; }
function holeSign(H, opts){
  const K = shared(), g = new THREE.Group(), t = canvasTex(512, 640, (x, w, h) => {
    x.fillStyle = '#12382b'; x.fillRect(0, 0, w, h); x.strokeStyle = '#d9b65c'; x.lineWidth = 6; x.strokeRect(16, 16, w - 32, h - 32); x.fillStyle = '#f5efdc'; x.textAlign = 'center'; x.font = '400 150px "Bowlby One", "Arial Black", sans-serif'; x.fillText(String(opts.number || H.index + 1), 130, 178); x.textAlign = 'left'; x.font = '700 40px Figtree, system-ui, sans-serif'; x.fillText(`Par ${H.par}`, 250, 102); x.fillText(`${opts.yards || ''} yds`, 250, 152); x.font = '600 34px Figtree, system-ui, sans-serif'; x.fillStyle = '#d9b65c'; x.fillText(H.name, 44, 244, w - 88);
    const th = Math.atan2(H.pin.x - H.tee.x, H.pin.z - H.tee.z), L = Math.hypot(H.pin.x - H.tee.x, H.pin.z - H.tee.z), k = 330 / (L + 50), C = ['#1c4a34', '#1c4a34', '#245c3e', '#5fae58', '#4f9a4b', '#8fdc72', '#efdcae', '#4d9fce', '#5fae58', '#b9b6a8'];
    for (let y = 0; y < 340; y += 2) for (let q = 0; q < 440; q += 2){ const u = (q - 220) / k, v = (320 - y) / k - 25; x.fillStyle = C[surfaceAt(H, H.tee.x + Math.sin(th) * v - Math.cos(th) * u, H.tee.z + Math.cos(th) * v + Math.sin(th) * u)]; x.fillRect(36 + q, 268 + y, 2, 2); }
  });
  const p = mesh(new THREE.PlaneGeometry(.74, .925), std(0xffffff, .45, {map: t}), 0, 1.12, .028); p.castShadow = false; g.add(mesh(rounded(.80, 1.0, .05, .02), K.wood, 0, 1.12, 0), p); for (const x of [-.46, .46]) g.add(mesh(rounded(.09, 1.72, .09, .02), K.wood, x, .86, 0), mesh(ball(.05), K.white, x, 1.75, 0)); g.userData.tex = t; return g;
}
function rake(){ const K = shared(), g = new THREE.Group(); g.add(mesh(rod(.012, .012, 1.7, 6), K.wood, 0, .03, 0, Math.PI / 2), mesh(rounded(.6, .03, .05, .01), K.dark, 0, .03, .86)); for (let i = 0; i < 9; i++) g.add(mesh(rod(.004, .006, .07, 4), K.dark, -.26 + i * .065, 0, .88)); return g; }
function flagTexture(n, face){
  return canvasTex(384, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#e0661a'); g.addColorStop(1, '#ff8a2b'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.95)'; x.fillRect(0, 0, w, 12); x.fillRect(0, h - 12, w, 12);
    if (face && face.complete && face.naturalWidth){ x.save(); x.beginPath(); x.arc(122, h / 2, 82, 0, 7); x.clip(); const s = Math.min(face.naturalWidth, face.naturalHeight), q = 164 / s * 1.12; x.drawImage(face, 122 - face.naturalWidth * q / 2, h / 2 - face.naturalHeight * q * .42, face.naturalWidth * q, face.naturalHeight * q); x.restore(); x.strokeStyle = '#fff'; x.lineWidth = 8; x.beginPath(); x.arc(122, h / 2, 82, 0, 7); x.stroke(); }
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '400 128px "Bowlby One", "Arial Black", sans-serif'; x.fillText(String(n), 292, h / 2 + 8); });
}

/* ---------------- a hole ---------------- */
export function buildWorld(scene, H, opts = {}){
  noises();
  const G = new THREE.Group(), own = [], anim = [], K = shared(); scene.add(G);
  const folk = gallery(H, spotsOf, rng(H.index * 17 + 5)), feet = folk.filter(p => !p.sit && !p.deck), plants = plantList(H).filter(q => !feet.some(p => Math.abs(p.x - q.x) < 1.1 && Math.abs(p.z - q.z) < 1.1)), [m0, m1] = makeMasks(H), T = {m0, m1, h: heightTex(H), shade: shadeTex(H, plants, folk), turf: turfUniforms(H), ball: {value: new THREE.Vector3(0, 0, 0)}}; own.push(m0, m1, T.h, T.shade);
  const mat = groundMaterial(H, T), land = groundMesh(H, mat), outer = outerMesh(H, mat); land.renderOrder = 15; outer.renderOrder = 16; G.add(land, outer);
  const P = plantMeshes(H, plants); G.add(...P.meshes); for (const o of [land, outer, ...P.meshes]) o.layers.enable(MIRROR);
  const turfs = [turfCards(H, T, {count: 64000, size: 9, w: .062, h: .0175, near: .5, lead: .41}), turfCards(H, T, {count: 34000, size: 17, w: .30, h: .100, long: 1, near: .6}), turfCards(H, T, {count: 24000, size: 52, w: .52, h: .125, long: 1, near: 5})]; G.add(...turfs.map(q => q.m));
  let water = null; if (H.waterY > -40){ water = waterMesh(H, T); G.add(water.m); own.push(water.tex); }
  const mirror = water && !H.ocean ? makeMirror(H, water) : null;
  const at = (o, x, z, ry = 0, dy = 0) => { o.position.set(x, heightAt(H, x, z) + dy, z); o.rotation.y = ry; G.add(o); return o; };
  const py = heightAt(H, H.pin.x, H.pin.z), d0 = H.segs[0], hd = Math.atan2(d0.dx, d0.dz), side = (f, l) => [H.tee.x + d0.dx * f + d0.dz * l, H.tee.z + d0.dz * f - d0.dx * l];   // f metres ahead of the tee, l to the left

  // the cup is a real hole with a white liner; the turf shader leaves the opening
  const lin = new THREE.CylinderGeometry(CUP, CUP, .13, 40, 1, true), lc = []; for (let i = 0; i < lin.attributes.position.count; i++) lc.push(...(lin.attributes.position.getY(i) > 0 ? [.95, .95, .93] : [.20, .20, .19])); lin.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
  const cup = new THREE.Group(), bot = new THREE.Mesh(new THREE.CircleGeometry(CUP, 32), new THREE.MeshBasicMaterial({color: 0x0a0b0a})), rim = new THREE.Mesh(new THREE.RingGeometry(CUP - .003, CUP + .007, 48), new THREE.MeshLambertMaterial({color: 0xf3f3ee})); bot.rotation.x = rim.rotation.x = -Math.PI / 2; bot.position.y = -.064; rim.position.y = .070;
  cup.add(new THREE.Mesh(lin, new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.BackSide})), bot, rim); cup.position.set(H.pin.x, py - .066, H.pin.z); G.add(cup);
  // flagstick and a cloth flag
  const pole = new THREE.Group(), pm = std(0xf7f6ef, .3, {transparent: true}), pr = std(0xc22630, .4, {transparent: true}); pole.add(mesh(rod(.014, .011, 2.35, 10), pm, 0, 1.10, 0)); for (const y of [.35, .85, 1.35]) pole.add(mesh(rod(.0145, .0145, .22, 10), pr, 0, y, 0)); pole.position.set(H.pin.x, py, H.pin.z); G.add(pole);
  const ft = flagTexture(opts.number || H.index + 1, opts.face); own.push(ft);
  const fg = new THREE.PlaneGeometry(.78, .52, 18, 6); fg.translate(.39, 0, 0); const fu = {uT: {value: 0}, uW: {value: 1}}, fm = std(0xffffff, .85, {map: ft, side: THREE.DoubleSide, transparent: true});
  fm.onBeforeCompile = s => { Object.assign(s.uniforms, fu); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uW;').replace('#include <beginnormal_vertex>', 'float fk = position.x / .78, fa = position.x * 9. - uT * (4. + uW), fA = .055 * fk * (.4 + uW * .6); vec3 objectNormal = normalize(vec3(-cos(fa) * fA * 9., 0., 1.));').replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.z += sin(fa) * fA; transformed.y -= fk * fk * .16 * (1. - .75 * uW); transformed.x *= 1. - .10 * (1. - uW) * fk;'); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, gl_FrontFacing ? vMapUv : vec2(1. - vMapUv.x, vMapUv.y));'); };
  const flag = new THREE.Mesh(fg, fm); flag.castShadow = true; flag.position.set(H.pin.x, py + 1.98, H.pin.z); G.add(flag);

  // around the tee: basketball markers, the hole sign, a bench, a cart on the path
  for (const s of [-1, 1]){ const [x, z] = side(1.1, s * 3); at(mesh(ball(.115, 24, 16), K.hoop), x, z, s * 1.1, .108).rotation.x = .5; }
  { const [x, z] = side(6.5, 8.4), s = at(holeSign(H, opts), x, z, hd + Math.PI - .42), [bx, bz] = side(-3.6, 8.6); own.push(s.userData.tex); at(bench(), bx, bz, hd - Math.PI / 2); }
  { const q = H.road.find(r => r.s >= 24); if (q) at(golfCart(), q.x, q.z, Math.atan2(q.dx, q.dz)); }
  // coloured markers on the shorter tees
  H.pads.forEach((q, i) => { for (const s of [-1, 1]){ const x = q.x + d0.dz * s * 2.6 + d0.dx * 2.4, z = q.z - d0.dx * s * 2.6 + d0.dz * 2.4; at(mesh(ball(.075, 16, 12), i ? K.red : K.white), x, z, 0, .07); } });
  // landmarks
  let board = null; for (const m of H.marks){ const o = makeMark(m, {common: PICTURE, sky: got['sky-' + H.theme], face: opts.face}); if (!o) continue; G.add(o.group); o.group.traverse(q => q.layers.enable(MIRROR)); own.push(...o.own); anim.push((t, dt, wind) => o.update(t, dt, wind)); if (o.rows) board = o.rows; }
  // the gallery, and the ropes that hold it back
  const crowd = makeCrowd(folk, PICTURE), rope = ropes(H, K.green, K.white); if (crowd){ G.add(crowd.group, crowd.shade = folkShade(crowd.folk, H, Math.atan2(-SUN.x, -SUN.z), 1 / Math.tan(EL))); own.push(...crowd.own); } if (rope) G.add(rope); const brolly = crowd && umbrellas(folk, PICTURE); if (brolly){ G.add(brolly.m); brolly.rain(WX.uWr.value.x, 0, true); }
  // distance stakes 200, 150 and 100 yards out, and a rake by the greenside bunkers
  for (const [y, c] of [[200, K.green], [150, K.white], [100, K.red]]){ const s = H.len - y * .9144; if (s < 55) continue; const p = H.along(s); for (const q of [-1, 1]){ const o = q * (H.fwHalf + 2.5), x = p.x + p.dz * o, z = p.z - p.dx * o, t = surfaceAt(H, x, z); if (t !== ROUGH && t !== DEEP) continue; const g = new THREE.Group(); g.add(mesh(rounded(.07, .95, .07, .012), K.white, 0, .46, 0), mesh(rounded(.075, .20, .075, .012), c, 0, .82, 0)); at(g, x, z, hd); } }
  { const r = rng(H.index + 3); let n = 0; for (let i = 0; i < 400 && n < 3; i++){ const a = r() * 6.28, q = H.greenR + 3 + r() * 14, x = H.green.x + Math.cos(a) * q, z = H.green.z + Math.sin(a) * q; if (surfaceAt(H, x, z) === ROUGH && surfaceAt(H, x + Math.cos(a + 2.6) * 1.8, z + Math.sin(a + 2.6) * 1.8) === SAND){ at(rake(), x, z, r() * 3); n++; i += 40; } } }

  // slope arrows on the green (shown while putting)
  const arrows = new THREE.Group(); arrows.visible = false; G.add(arrows);
  {
    const s = new THREE.Shape(); s.moveTo(0, .15); s.lineTo(.085, -.03); s.lineTo(.045, -.03); s.lineTo(0, .065); s.lineTo(-.045, -.03); s.lineTo(-.085, -.03); s.closePath(); const ag = new THREE.ShapeGeometry(s); ag.rotateX(Math.PI / 2);
    const list = [], sl = [0, 0], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    for (let z = H.green.z - H.greenR - 2; z <= H.green.z + H.greenR + 2; z += 1.25) for (let x = H.green.x - H.greenR - 2; x <= H.green.x + H.greenR + 2; x += 1.25){ const t = surfaceAt(H, x, z); if (t !== GREEN && t !== FRINGE) continue; slopeAt(H, x, z, sl); const m = Math.hypot(sl[0], sl[1]); if (m < .004) continue; list.push({x, z, a: Math.atan2(-sl[0], -sl[1]), m, o: Math.abs(x * 7.3 + z * 3.1) % 1}); }
    const am = new THREE.InstancedMesh(ag, new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide, toneMapped: false}), Math.max(1, list.length)); am.count = list.length; am.frustumCulled = false; am.renderOrder = 24; arrows.add(overlay(am));
    anim.push(t => { if (!arrows.visible) return; list.forEach((p, i) => { const f = (t * (.35 + p.m * 9) + p.o) % 1, k = f * .7 - .35, x = p.x + Math.sin(p.a) * k, z = p.z + Math.cos(p.a) * k; q.setFromAxisAngle(Y, p.a); v.set(x, heightAt(H, x, z) + .02, z); sc.setScalar(Math.min(1.5, .55 + p.m * 18) * Math.sin(f * Math.PI)); m4.compose(v, q, sc); am.setMatrixAt(i, m4); }); am.instanceMatrix.needsUpdate = true; });
  }

  let gust = 0;
  return {
    ground: {tH: T.h, box: new THREE.Vector4(H.x0, H.z0, 1 / H.W, 1 / H.H), y: H.waterY}, folk,
    crowd, mirror, blades(k){ if (mirror) mirror.detail(k >= .7 ? .5 : k >= .4 ? .34 : 0); if (crowd) crowd.density(Math.min(1, .3 + .7 * k)); if (brolly) brolly.upTo(Math.min(1, .3 + .7 * k)); for (const g of turfs){ g.m.geometry.instanceCount = Math.round(g.n * k); g.m.visible = k > 0; } },
    clear(x, z, on){ T.ball.value.set(x, z, on ? 1 : 0); },      // the grass parts round the ball in play      // how much of the grass to draw
    leaders(rows){ if (board) board(rows); },      // who is winning, for the board by the last green
    group: G, flag, pole, arrows, plants, water: water && water.m, grass: turfs.map(q => q.m), 
    flagFade(o){ pm.opacity = pr.opacity = fm.opacity = o; },      // so the flagstick never hides the putt
    update(t, dt, wind, cam, px = 1000, ball = null){
      if (crowd && cam) crowd.update(t, dt, cam, px, ball); if (brolly) brolly.rain(WX.uWr.value.x, dt);
      const w = Math.min(1, Math.hypot(wind.x, wind.z) / 5); gust += dt; fu.uT.value = t; fu.uW.value = w; flag.rotation.y = Math.atan2(-wind.z, wind.x) + Math.sin(gust * .7) * .10;
      P.u.uTime.value = t; P.u.uWind.value = Math.min(2.6, Math.hypot(wind.x, wind.z) / 5); if (water) water.u.uTime.value = t;
      if (cam){ const e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], l = Math.hypot(fx, fz) || 1; for (const g of turfs){ g.u.uC.value.set(cam.position.x + fx / l * g.size * g.lead, cam.position.z + fz / l * g.size * g.lead); g.u.uTime.value = t; g.u.uWind.value.set(wind.x, wind.z).multiplyScalar(.07); } }
      for (const f of anim) f(t, dt, wind);
    },
    dispose(){ if (mirror) mirror.dispose(); scene.remove(G); const keep = new Set(Object.values(K)); G.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.material) for (const m of [].concat(o.material)) if (!keep.has(m)) m.dispose(); }); for (const t of own) t.dispose(); },
  };
}
