/* The weather. One set of numbers says how strong the sun is, how grey the sky, how thick the air, how wet the ground and how fast the
   clouds go by. Every shader on the course reads them through WX, so the sky, the light, the grass and the water always agree.
   forecast(seed, n) deals the weather for a round, the same on every machine. */
import * as THREE from 'three';
import {dice} from './course.mjs';

/* sun: direct sunlight. sky: light from the sky. grey: how much low cloud covers the blue. fog: how thick the air is. puff: the white clouds. dark: how heavy the low cloud looks.
   wet: the ground. rain: how hard. cover: how much of the course is under a passing cloud's shadow. wind: times the hole's wind. bow: a rainbow. */
export const SKIES = {
  sunny: {name: 'Sunny', sun: 1, sky: 1, grey: 0, fog: 1, puff: 1, dark: 0, wet: 0, rain: 0, cover: .20, wind: .85, bow: 0},
  cloudy: {name: 'Partly cloudy', sun: 1, sky: .98, grey: .40, fog: 1.1, puff: 1, dark: .10, wet: 0, rain: 0, cover: .50, wind: 1, bow: 0},
  grey: {name: 'Overcast', sun: .10, sky: .96, grey: 1, fog: 1.5, puff: .2, dark: .28, wet: 0, rain: 0, cover: .5, wind: 1.05, bow: 0},
  fog: {name: 'Foggy', sun: .26, sky: 1.04, grey: 1, fog: 9, puff: 0, dark: 0, wet: .25, rain: 0, cover: 0, wind: .3, bow: 0},
  rain: {name: 'Rain', sun: .03, sky: .74, grey: 1, fog: 2.7, puff: 0, dark: .58, wet: .85, rain: .55, cover: 0, wind: 1.1, bow: 0},
  storm: {name: 'Thunderstorm', sun: 0, sky: .50, grey: 1, fog: 3.4, puff: 0, dark: 1, wet: 1, rain: 1, cover: 0, wind: 1.75, bow: 0},
  clearing: {name: 'Clearing up', sun: .96, sky: .95, grey: .36, fog: 1.25, puff: 1, dark: .42, wet: .75, rain: 0, cover: .42, wind: .9, bow: 1},
};
const NEXT = {
  sunny: {sunny: .44, cloudy: .42, grey: .14}, cloudy: {sunny: .32, cloudy: .20, grey: .30, rain: .18}, grey: {cloudy: .28, grey: .14, rain: .40, fog: .06, storm: .12},
  fog: {sunny: .36, cloudy: .40, grey: .24}, rain: {rain: .22, storm: .34, clearing: .36, grey: .08}, storm: {rain: .42, clearing: .58}, clearing: {sunny: .56, cloudy: .44},
};
const draw = (r, odds) => { let q = r() * Object.values(odds).reduce((a, b) => a + b); for (const k in odds) if ((q -= odds[k]) <= 0) return k; return Object.keys(odds)[0]; };
export function forecast(seed, n, kind = 'any'){
  if (kind === 'fair') return Array(n).fill('sunny');
  const r = dice((seed ^ 0x3a7e1) >>> 0), out = []; let k = draw(r, {sunny: .46, cloudy: .28, fog: .12, grey: .14});
  for (let i = 0; i < n; i++){ out.push(k); k = draw(r, NEXT[k]); }
  return out;
}
// the wind for a hole: what the hole was dealt, times what the weather does to it. Never more than about 30 mph.
export const blow = (w, k) => ({dir: w.dir, speed: Math.min(13.4, w.speed * SKIES[k].wind + (k === 'storm' ? 2.2 : 0))});

/* ---------------- what the shaders read ---------------- */
const V4 = (a, b, c, d) => ({value: new THREE.Vector4(a, b, c, d)});
export const WX = {
  uWx: V4(1, 1, 0, 1),        // sun, sky light, grey, fog
  uWy: V4(1, 0, 0, 0),        // white clouds, heaviness, wet, lightning
  uWz: V4(0, 0, 0, 0),        // how far the near clouds, the far clouds and the low cloud have drifted
  uWs: V4(0, 0, 0, .62),      // cloud shadows on the ground: drift, how much is covered, how dark
  uWr: V4(0, 1, 0, 0),        // rain, the shade over the golfer, rainbow, time
  uBolt: {value: new THREE.Vector3(0, 1, 0)}, tCN: {value: null}, tCF: {value: null}, tCeil: {value: null},
};
// for any shader: light, and the shadow of the clouds at a spot on the ground
export const LIGHT = `
uniform vec4 uWx, uWy, uWz, uWs, uWr; uniform vec3 uBolt; uniform sampler2D tCeil;
#define SUNC (SUNK * uWx.x)
#define AMB (mix(vec3(.40,.545,.78), vec3(.60,.645,.71), uWx.z) * uWx.y + vec3(1.1,1.25,1.6) * uWy.w)
#define BOUNCE (vec3(.20,.26,.10) * (uWx.x * .68 + uWx.y * .32))
#define DULL (mix(vec3(1.), vec3(.60,.66,.74), uWx.z * (1. - uWx.x * .9)) * mix(1., uWx.y, uWx.z) + vec3(.5,.56,.7) * uWy.w)
float cloudSun(vec2 p){ if (uWs.z <= .0) return 1.; float n = textureLod(tCeil, p / 830. + uWs.xy, 5.).r * .76 + textureLod(tCeil, p.yx / 310. + uWs.yx * 1.6 + .2, 4.).r * .24, e = .92 - uWs.z * .84; return 1. - uWs.w * smoothstep(e - .07, e + .11, n); }
`;
// for picture shaders only: the sky in any direction, and the air in between
export const SKY = `
uniform sampler2D tSky, tCN, tCF; float skyOpen;
vec3 airColor(){ return mix(vec3(.46,.607,.828), vec3(.60,.655,.735) * mix(1., .80, uWy.y) * uWx.y, uWx.z) + vec3(.5,.58,.75) * uWy.w; }
vec3 skyAt(vec3 d){
  float sy = clamp(d.y, -1., 1.), el = degrees(asin(sy)), t = pow(max(el + 1.6, 0.) / 91.6, 1. / 1.5), a0 = atan(d.z, d.x) - (SUNAZ), a = abs(mod(a0 + 3.14159265, 6.2831853) - 3.14159265) / 3.14159265;
  vec4 B = texture2D(tSky, vec2(a, t)); vec3 c = B.rgb; float z = smoothstep(56., 82., el); if (z > 0.) c = mix(c, (textureLod(tSky, vec2(.2, t), 5.).rgb + textureLod(tSky, vec2(.5, t), 5.).rgb + textureLod(tSky, vec2(.8, t), 5.).rgb) / 3., z); c *= 1.515;   // near the zenith the picture pinches, so ease into its average
  skyOpen = B.a; float land = 1. - B.a, sunward = smoothstep(-.1, .9, dot(normalize(d.xz + 1e-5), SUNH));
  if (uWy.x > .004 && t < .7){ // white clouds on two layers, going round at their own speeds. The strip repeats every half turn.
    float u = a0 / 3.14159265, u2 = fract(u * .5) * 2.; vec2 gx = vec2(dFdx(u), dFdx(t)), gy = vec2(dFdy(u), dFdy(t)); float hx = dFdx(u2), hy = dFdy(u2); if (abs(hx) < abs(gx.x)) gx.x = hx; if (abs(hy) < abs(gy.x)) gy.x = hy; vec3 tint = vec3(2.197) * mix(1., .86, sunward) * mix(1., .80, uWx.z * .6 + uWy.y * .4);
    if (t < .3){ vec2 k = vec2(1., 1. / .3); vec4 F = textureGrad(tCF, vec2(u + uWz.y, t / .3), gx * k, gy * k); F.a *= uWy.x * B.a; c = mix(c, F.rgb * tint, F.a); skyOpen *= 1. - F.a; }
    vec2 k = vec2(1., 1. / .7); vec4 N = textureGrad(tCN, vec2(u + uWz.x, t / .7), gx * k, gy * k); N.a *= uWy.x * B.a; c = mix(c, N.rgb * tint * (1. + sunward * N.a * (1. - N.a) * 1.6), N.a); skyOpen *= 1. - N.a; }
  if (uWx.z > .002){ // low cloud rolling over
    vec2 p = d.xz / (max(sy, 0.) + .085); vec3 k1 = texture2D(tCeil, p * .085 + uWz.zw).rgb, k2 = texture2D(tCeil, p.yx * .23 + uWz.wz * 1.8 + .37).rgb; float th = k1.r * .68 + k2.r * .32, e = 1.02 - uWx.z * 1.34, cov = smoothstep(e, e + .30, th) * B.a, lit = clamp(mix(k1.g, k2.g, .34) + (1. - smoothstep(e + .1, e + .5, th)) * .35 * (1. - uWx.z), 0., 1.);
    float wide = texture2D(tCeil, p * .031 + uWz.zw * .45 + .6).g; lit = clamp(lit + (wide - .45) * (.25 + .5 * uWy.y), 0., 1.); vec3 heavy = mix(vec3(.70,.75,.83), vec3(.125,.150,.195), uWy.y), thin = mix(vec3(1.24,1.25,1.26), vec3(.68,.74,.82), uWy.y); vec3 k = mix(heavy, thin, smoothstep(mix(.05, .16, uWy.y), .86, lit)) * mix(1., uWx.y, .35); k += uWy.w * (vec3(.5,.55,.7) + 5. * vec3(.8,.9,1.2) * pow(max(dot(d, uBolt), 0.), 26.)) * (.35 + lit);
    c = mix(c, k, cov); skyOpen *= 1. - cov; c *= mix(vec3(1.), vec3(.52,.58,.64) * uWx.y, land * uWx.z * (1. - uWx.x)); }
  float low = 1. - exp(-(uWx.w - 1.) * mix(.55, 2.6, land) / (max(el, 0.) * .55 + 1.)); c = mix(c, airColor(), low); skyOpen *= 1. - low;
  return c; }
vec3 haze(vec3 c, float d, vec3 dir){ float f = (1. - exp(-pow(d * uWx.w / HAZED, 1.15))) * (1. - .82 * smoothstep(.12, .75, -dir.y) / max(1., uWx.w * .5)); vec3 h = airColor(); h = mix(h, vec3(.874,.81,.68), .45 * uWx.x * (1. - uWx.z) * pow(max(dot(dir, SUNV), 0.), 5.)); return mix(c, h, f); }
`;

/* ---------------- what falls out of it ---------------- */
// streaks in a box that travels with the camera
function makeRain(n, box, len, wide, alpha){
  const g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 3).map(() => Math.random()); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iS', new THREE.InstancedBufferAttribute(s, 3)); g.instanceCount = n;
  const u = {...WX, uGo: {value: new THREE.Vector3()}, uVel: {value: new THREE.Vector3(0, -9, 0)}, uAmt: {value: 0}};
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec3 iS; uniform vec3 uGo, uVel; uniform float uAmt; varying vec2 vU; varying float vA;
    void main(){ vA = 0.; vU = vec2(position.x * 2., position.y); gl_Position = vec4(3., 3., 3., 1.); if (fract(iS.x * 91.7 + iS.z * 17.3) > uAmt) return; vec3 B = vec3(${box.map(v => v.toFixed(1)).join()}), p = mod(iS * B + uGo * (.9 + .2 * fract(iS.y * 37.)) - cameraPosition, B) - B * .5; float d = length(p); vec3 dir = normalize(uVel), side = normalize(cross(dir, p / max(d, .01)));
      vA = ${alpha.toFixed(3)} * smoothstep(.7, 2.2, d) * (1. - smoothstep(.32, .5, max(abs(p.x) / B.x, max(abs(p.z) / B.z, abs(p.y) / B.y)))) * (.5 + .5 * fract(iS.y * 53.)); vec3 w = cameraPosition + p + dir * (position.y - .5) * ${len.toFixed(2)} * (.6 + .8 * fract(iS.z * 29.)) + side * position.x * (${wide.toFixed(4)} + d * .0009); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `uniform vec4 uWx, uWy; varying vec2 vU; varying float vA; void main(){ float a = vA * (1. - abs(vU.x)) * smoothstep(0., .25, vU.y) * smoothstep(1., .6, vU.y); gl_FragColor = vec4(vec3(.80, .87, .96) * (uWx.y * .92 + uWy.w * 2.5), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));
  m.frustumCulled = false; m.renderOrder = 46; m.visible = false; return {m, u, n};
}
// where drops hit the ground near the camera
function makeSplash(n){
  const g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 3).map(() => Math.random()); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iS', new THREE.InstancedBufferAttribute(s, 3)); g.instanceCount = n;
  const u = {...WX, tH: {value: null}, uBox: {value: new THREE.Vector4()}, uY: {value: -50}, uAt: {value: new THREE.Vector2()}, uAmt: {value: 0}, uT: {value: 0}};
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec3 iS; uniform sampler2D tH; uniform vec4 uBox; uniform vec2 uAt; uniform float uY, uAmt, uT; varying vec2 vU; varying float vA; float h(vec2 p){ p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    void main(){ vU = vec2(position.x * 2., position.y); vA = 0.; gl_Position = vec4(3., 3., 3., 1.); if (iS.z > uAmt) return; float q = uT * (2.6 + iS.x) + iS.y * 9., n = floor(q), f = fract(q); float r = sqrt(h(vec2(n * 7.1 + iS.x * 311., iS.y * 97.))) * 15., a = h(vec2(iS.y * 173. + n, iS.x * 57. + n * 3.)) * 6.2832; vec2 p = uAt + vec2(cos(a), sin(a)) * r, uv = (p - uBox.xy) * uBox.zw; if (min(min(uv.x, uv.y), min(1. - uv.x, 1. - uv.y)) < .002) return;
      float y = max(texture2D(tH, (p - uBox.xy + .5) / (1. / uBox.zw + 1.)).r, uY); vec3 c = vec3(p.x, y, p.y), to = cameraPosition - c; float d = length(to); vec3 right = normalize(vec3(to.z, 0., -to.x)); float s = (.016 + .030 * f) * (.7 + .6 * iS.x) * (1. + d * .05); vA = (1. - f) * (1. - f) * smoothstep(15., 9., d); gl_Position = projectionMatrix * viewMatrix * vec4(c + right * position.x * s * 1.5 + vec3(0., position.y * s + .004, 0.), 1.); }`,
    fragmentShader: `uniform vec4 uWx, uWy; varying vec2 vU; varying float vA; void main(){ float x = abs(vU.x), y = vU.y, c = smoothstep(.16, .0, abs(y - x * x * 1.05 - .04)) * smoothstep(1., .55, x), b = smoothstep(.34, .0, length(vec2(vU.x * .7, y - .06))); gl_FragColor = vec4(vec3(.86, .92, 1.) * (uWx.y + uWy.w * 2.), clamp(c * .75 + b * .5, 0., 1.) * vA * .5);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));
  m.frustumCulled = false; m.renderOrder = 45; m.visible = false; return {m, u};
}
// leaves, needles and sand the wind picks up
function makeLeaves(n){
  const g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 4).map(() => Math.random()); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
  const u = {...WX, uGo: {value: new THREE.Vector3()}, uAmt: {value: 0}, uT: {value: 0}, uA: {value: new THREE.Color('#6f8a2e')}, uB: {value: new THREE.Color('#b98a36')}, uSlim: {value: 1}};
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({uniforms: u, side: THREE.DoubleSide, vertexShader: `attribute vec4 iS; uniform vec3 uGo; uniform float uAmt, uT; varying vec2 vU; varying float vK, vL; void main(){ vU = position.xy * 2.; vK = iS.w; vL = 1.; gl_Position = vec4(3., 3., 3., 1.); if (iS.w > uAmt) return; vec3 B = vec3(26., 7., 26.), p = iS.xyz * B + uGo * (.75 + .5 * iS.w); p.y += sin(uT * (1.1 + iS.x) + iS.z * 20.) * .7; p.x += sin(uT * 1.7 + iS.y * 30.) * .5; p = mod(p - cameraPosition, B) - B * .5; float d = length(p); if (d < 1.3) return;
      float a = uT * (3. + 5. * iS.x) + iS.y * 40., b = uT * (2. + 4. * iS.z) + iS.x * 40.; vec3 X = vec3(cos(a), sin(a) * .5, sin(a)), Y = normalize(vec3(-sin(a) * sin(b), cos(b), cos(a) * sin(b))); vL = .55 + .45 * abs(Y.y); gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + p + (X * position.x + Y * position.y) * (.045 + .035 * iS.z), 1.); }`,
    fragmentShader: `uniform vec4 uWx, uWy; uniform vec3 uA, uB; uniform float uSlim; varying vec2 vU; varying float vK, vL; void main(){ float w = (1. - vU.x * vU.x) * .62 * uSlim; if (abs(vU.y) > w) discard; vec3 c = mix(uA, uB, fract(vK * 7.3)) * (1. - .35 * smoothstep(.06, .0, abs(vU.y))); gl_FragColor = vec4(c * vL * (uWx.x * 1.5 + uWx.y * .55 + uWy.w), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));
  m.frustumCulled = false; m.renderOrder = 16; m.visible = false; return {m, u};
}
// a jagged line from the cloud to the ground, with a few branches that give up on the way
function boltShape(rnd){
  const pos = [], idx = [], seg = (a, b, w0, w1) => { const o = pos.length / 3; pos.push(a[0] - w0, a[1], 0, a[0] + w0, a[1], 0, b[0] - w1, b[1], 0, b[0] + w1, b[1], 0); idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); };
  const run = (x, y, end, w, drift, deep) => { let px = x, py = y; while (py > end){ const s = 14 + rnd() * 26, nx = px + (rnd() - .5) * s * 1.5 + drift * s, ny = py - s; const t = (py - end) / Math.max(1, y - end), w0 = w * (deep ? t : 1), w1 = w * (deep ? Math.max(0, (ny - end) / Math.max(1, y - end)) : 1); seg([px, py], [nx, ny], Math.max(.2, w0), Math.max(.15, w1)); if (deep < 2 && rnd() < (deep ? .10 : .17)) run(nx, ny, ny - 60 - rnd() * 190, w * .42, (rnd() < .5 ? -1 : 1) * (.5 + rnd() * .7), deep + 1); px = nx; py = ny; } };
  run(0, 620, -8, 2.3, (rnd() - .5) * .3, 0); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

/* ---------------- putting it together ---------------- */
const KEYS = ['sun', 'sky', 'grey', 'fog', 'puff', 'dark', 'wet', 'rain', 'cover', 'bow'], ease = t => t * t * (3 - 2 * t), LEAF = {park: ['#6f8a2e', '#b98a36', 1], pine: ['#7a6a32', '#9a6a34', .22], coast: ['#8fa04a', '#d2bd86', .5]};
export function makeWeather(scene, sound){
  const near = makeRain(6000, [20, 14, 20], .40, .0022, .42), far = makeRain(8000, [76, 40, 76], 1.15, .006, .24), splash = makeSplash(900), leaves = makeLeaves(90); scene.add(near.m, far.m, splash.m, leaves.m);
  const boltMat = new THREE.MeshBasicMaterial({color: new THREE.Color(20, 23, 32), side: THREE.DoubleSide, fog: false}), bolt = new THREE.Mesh(new THREE.BufferGeometry(), boltMat); bolt.visible = false; bolt.frustumCulled = false; bolt.renderOrder = 30; scene.add(bolt);
  const now = {...SKIES.sunny}, W = {now, kind: 'sunny', next: 'sunny', from: SKIES.sunny, to: SKIES.sunny, t: 0, flash: 0, wait: 6, quality: 1, bolt}; let ceil = null, hit = null, go = new THREE.Vector3(), lg = new THREE.Vector3(), T = 0;
  // the same sum as cloudSun() in the shaders, for the golfers
  const bi = (c, u, v) => { const n = c.w; u = (u - Math.floor(u)) * n - .5; v = (v - Math.floor(v)) * n - .5; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, g = (x, y) => c.d[(((y % n) + n) % n * n + ((x % n) + n) % n) * 4] / 255; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  W.shadeAt = (x, z) => { const q = WX.uWs.value; if (!ceil || q.z <= 0) return 1; const n = bi(ceil[0], x / 830 + q.x, z / 830 + q.y) * .76 + bi(ceil[1], z / 310 + q.y * 1.6 + .2, x / 310 + q.x * 1.6 + .2) * .24, e = .92 - q.z * .84, t = Math.max(0, Math.min(1, (n - e + .07) / .18)); return 1 - q.w * ease(t); };
  // pictures: {near, far, ceil} from scenery.js
  W.pictures = p => { WX.tCN.value = p.near; WX.tCF.value = p.far; WX.tCeil.value = p.ceil; if (!ceil){ // the same picture shrunk the way the graphics card does it, upside down like a texture
    let src = p.ceil.image, w = 1024; const keep = []; while (w > 32){ w /= 2; const c = document.createElement('canvas'); c.width = c.height = w; const x = c.getContext('2d', {willReadFrequently: true}); if (src === p.ceil.image){ x.translate(0, w); x.scale(1, -1); } x.drawImage(src, 0, 0, w, w); if (w <= 64) keep.unshift({w, d: x.getImageData(0, 0, w, w).data}); src = c; } ceil = keep; } };
  // a new hole: start in its weather and lean toward the next one's
  W.set = (kind, next, seed = 1, theme = 'park') => { W.kind = SKIES[kind] ? kind : 'sunny'; W.next = SKIES[next] ? next : W.kind; W.from = SKIES[W.kind]; const b = SKIES[W.next]; W.to = {}; for (const k of KEYS) W.to[k] = W.from[k] + (b[k] - W.from[k]) * (k === 'bow' ? 1 : .55); W.t = 0; W.wait = 2.5 + Math.random() * 4; W.flash = 0; bolt.visible = false; Object.assign(now, W.from); const r = dice(seed); WX.uWz.value.set(r() * .9 + .05, r(), r(), r()); WX.uWs.value.x = r(); WX.uWs.value.y = r(); const L = LEAF[theme] || LEAF.park; leaves.u.uA.value.set(L[0]); leaves.u.uB.value.set(L[1]); leaves.u.uSlim.value = L[2]; apply(); };
  W.ground = (tH, box, y) => { splash.u.tH.value = tH; splash.u.uBox.value.copy(box); splash.u.uY.value = y; };
  W.detail = k => { W.quality = k; };      // 1 on high, less on slower machines
  W.hide = on => { W.off = on; };
  const apply = () => { WX.uWx.value.set(now.sun, now.sky, now.grey, now.fog); WX.uWy.value.set(now.puff, now.dark, now.wet, W.flash); WX.uWs.value.z = now.cover; WX.uWr.value.x = now.rain; WX.uWr.value.z = now.bow; };
  W.update = (t, dt, wind, cam, at) => {
    T += dt; W.t += dt; const k = ease(Math.min(1, W.t / 110)); for (const q of KEYS) now[q] = W.from[q] + (W.to[q] - W.from[q]) * k;
    const sp = Math.hypot(wind.x, wind.z), side = wind.x >= 0 ? 1 : -1, z = WX.uWz.value, s = WX.uWs.value; z.x += side * dt * (.0011 + .00052 * sp); z.y += side * dt * (.0004 + .00018 * sp); const wx = sp > .1 ? wind.x : .6, wz = sp > .1 ? wind.z : .5, up = Math.max(4.5, sp * 2.6) / Math.hypot(wx, wz); z.z -= wx * up * dt * .00085; z.w -= wz * up * dt * .00085; s.x -= wx * up * dt / 830; s.y -= wz * up * dt / 830;
    // lightning
    if (now.rain > .8 || W.kind === 'storm'){ if ((W.wait -= dt) < 0){ W.wait = 4.5 + Math.random() * 11; hit = {t: 0, again: Math.random() < .6 ? .11 + Math.random() * .12 : 9, a: (Math.random() - .5) * 1.5, d: 900 + Math.random() * 1500, boomed: false}; cam.getWorldDirection(lg); const a = Math.atan2(lg.x, lg.z) + hit.a, x = cam.position.x + Math.sin(a) * hit.d, zz = cam.position.z + Math.cos(a) * hit.d; bolt.geometry.dispose(); bolt.geometry = boltShape(Math.random); bolt.position.set(x, 0, zz); bolt.rotation.y = a + Math.PI; bolt.scale.setScalar(hit.d / 1300 * .5 + .5); WX.uBolt.value.set(x - cam.position.x, 380, zz - cam.position.z).normalize(); } }
    if (hit){ hit.t += dt; const pulse = q => q < 0 ? 0 : Math.exp(-q * 11); W.flash = Math.min(1, pulse(hit.t) + .8 * pulse(hit.t - hit.again)) * (1 - .45 * hit.d / 2400); bolt.visible = (hit.t < .16 || hit.t > hit.again && hit.t < hit.again + .14) && !W.off; if (!hit.boomed && hit.t > Math.min(3.2, hit.d / 620)){ hit.boomed = true; if (sound && !W.off) sound.thunder(1 - hit.d / 3400); } if (hit.t > 4){ hit = null; W.flash = 0; bolt.visible = false; } }
    apply(); WX.uWr.value.w = t; WX.uWr.value.y = at ? W.shadeAt(at.x, at.z) : 1;
    // rain, splashes and leaves go with the wind
    const q = W.off ? 0 : W.quality, rain = now.rain; go.x += wind.x * dt * 1.15; go.y -= dt * 9.4; go.z += wind.z * dt * 1.15; for (const r of [near, far]){ r.m.visible = q > 0 && rain > .01; r.u.uGo.value.copy(go); r.u.uVel.value.set(wind.x * 1.15, -9.4, wind.z * 1.15); r.u.uAmt.value = Math.min(1, rain * (.35 + .65 * q)); }
    splash.m.visible = q > .3 && rain > .05 && !!splash.u.tH.value; splash.u.uT.value = t; splash.u.uAmt.value = rain; if (splash.m.visible){ cam.getWorldDirection(lg); const l = Math.hypot(lg.x, lg.z) || 1; splash.u.uAt.value.set(cam.position.x + lg.x / l * 8, cam.position.z + lg.z / l * 8); }
    leaves.m.visible = q > .3 && sp > 3.5; leaves.u.uGo.value.set(go.x * .9, 0, go.z * .9); leaves.u.uT.value = t; leaves.u.uAmt.value = Math.min(1, (sp - 3) / 8);
    if (sound) sound.air(W.off ? 0 : rain, W.off ? 0 : sp, dt);
  };
  W.set('sunny', 'sunny'); return W;
}
