// Things that happen when a club or a ball meets the course: the TV ball tracer, turf and sand flying,
// splashes, leaves, confetti, and the marks shots leave behind.
import * as THREE from 'three';
import {overlay} from './film.js';

/* ---------------- ball tracer ---------------- */
// a line drawn behind the ball like on television: a bright core with a soft glow, the same width on screen however far it gets
const MAXP = 420;
export function makeTracer(color){
  const g = new THREE.BufferGeometry(), pos = new Float32Array(MAXP * 6), nxt = new Float32Array(MAXP * 6), ks = new Float32Array(MAXP * 4), idx = [];
  for (let i = 0; i < MAXP; i++){ ks[i * 4] = ks[i * 4 + 2] = i; ks[i * 4 + 1] = 1; ks[i * 4 + 3] = -1; if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
  const aP = new THREE.BufferAttribute(pos, 3), aN = new THREE.BufferAttribute(nxt, 3); aP.usage = aN.usage = THREE.DynamicDrawUsage;
  g.setAttribute('position', aP); g.setAttribute('nxt', aN); g.setAttribute('ks', new THREE.BufferAttribute(ks, 2)); g.setIndex(idx); g.setDrawRange(0, 0);
  const u = {color: {value: new THREE.Color(color)}, res: {value: new THREE.Vector2(1920, 1080)}, n: {value: 1}, alpha: {value: 0}};
  const m = new THREE.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `attribute vec3 nxt; attribute vec2 ks; uniform vec2 res; uniform float n; varying float vS, vT, vW;
      void main(){ vec4 a = projectionMatrix * viewMatrix * vec4(position, 1.), b = projectionMatrix * viewMatrix * vec4(nxt, 1.); float aw = max(a.w, .05), bw = max(b.w, .05); vT = ks.x / max(n - 1., 1.); vS = ks.y;
        float px = res.y / 1080. * mix(5.5, 10., smoothstep(.0, 1., vT)); vW = px; vec2 d = (b.xy / bw - a.xy / aw) * res; d = length(d) > 1e-4 ? normalize(d) : vec2(0., 1.); a.xy += vec2(-d.y, d.x) * vS * px / res * 2. * aw; gl_Position = a; }`,
    fragmentShader: `uniform vec3 color; uniform float alpha; varying float vS, vT, vW;
      void main(){ float s = abs(vS) * vW, core = 1. - smoothstep(vW * .16, vW * .16 + 1.2, s), glow = exp(-pow(abs(vS) * 1.9, 2.)) * .50; vec3 c = mix(color, vec3(1.), core * .72); float a = max(core * .96, glow) * alpha * smoothstep(0., .10, vT) * mix(.55, 1., vT); if (a < .004) discard; gl_FragColor = vec4(c, a); }`});
  const mesh = overlay(new THREE.Mesh(g, m)); mesh.frustumCulled = false; mesh.renderOrder = 30; mesh.visible = false; let c = 0;
  return {mesh, u, get count(){ return c; }, last: new THREE.Vector3(),
    reset(){ c = 0; g.setDrawRange(0, 0); },
    add(x, y, z){
      if (c >= MAXP){ for (const a of [pos, nxt]) a.copyWithin(6, 12); c = MAXP - 1; }     // very long rolls: drop the oldest but one
      const o = c * 6; for (const k of [0, 3]){ pos[o + k] = x; pos[o + k + 1] = y; pos[o + k + 2] = z; }
      if (c){ const w = o - 6; for (let k = 0; k < 6; k++){ nxt[w + k] = pos[o + k]; nxt[o + k] = pos[o + k] * 2 - pos[w + k]; } } else for (let k = 0; k < 6; k++) nxt[k] = pos[k] + (k % 3 === 1 ? .1 : 0);
      c++; u.n.value = c; this.last.set(x, y, z); g.setDrawRange(0, Math.max(0, (c - 1) * 6)); aP.needsUpdate = aN.needsUpdate = true;
    },
    path(){ const out = new Float32Array(c * 3); for (let i = 0; i < c; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = pos[i * 6 + k]; return out; },
    show(a, h){ u.alpha.value = a; mesh.visible = a > .01 && c > 1; if (h) u.res.value.set(h.x, h.y); }, dispose(){ g.dispose(); m.dispose(); }};
}

/* ---------------- flying bits ---------------- */
// one pool of little quads that the graphics card throws around by itself
const POOL = 900, KIND = {clump: 0, soft: 1, drop: 2, leaf: 3, paper: 4};
export function makeEffects(scene){
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const mk = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(POOL * n), n); a.usage = THREE.DynamicDrawUsage; return a; }, aP = mk(4), aV = mk(4), aC = mk(4), aK = mk(4); g.setAttribute('iP', aP); g.setAttribute('iV', aV); g.setAttribute('iC', aC); g.setAttribute('iK', aK); g.instanceCount = POOL;
  for (let i = 0; i < POOL; i++) aP.array[i * 4 + 3] = -99;
  const u = {uT: {value: 0}};
  const m = new THREE.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,     // iP: start, born · iV: speed, life · iC: colour, size · iK: kind, spin, fall, ground
    vertexShader: `attribute vec4 iP, iV, iC, iK; uniform float uT; varying vec2 vQ; varying vec4 vC; varying float vK, vR;
      void main(){ float t = uT - iP.w, L = iV.w; if (t < 0. || t > L){ gl_Position = vec4(2., 2., 2., 1.); return; } float q = t / L, k = iK.x, drag = k == 1. ? 3.2 : k > 2.5 ? 2.2 : .35, e = (1. - exp(-drag * t)) / drag; vec3 p = iP.xyz + iV.xyz * e; p.y -= iK.z * (k > .5 && k < 1.5 || k > 2.5 ? t : .5 * t * t);
        if (k > 2.5){ p.x += sin(t * 3.1 + iK.y) * .14 * t; p.z += cos(t * 2.6 + iK.y * 2.) * .14 * t; } bool down = p.y < iK.w; p.y = max(p.y, iK.w);
        float s = iC.w * (k == 1. ? .55 + 1.9 * sqrt(q) : 1.), a = iK.y + t * (k > 2.5 ? 5. : 9.) * (fract(iK.y * 7.) - .5) * (down ? 0. : 1.); vec2 o = position.xy * s; if (k > 2.5) o.x *= abs(cos(t * 7. + iK.y)) * .9 + .1; if (k == 2.){ vec3 v = (viewMatrix * vec4(iV.xyz * exp(-drag * t) - vec3(0., iK.z * t, 0.), 0.)).xyz; a = atan(v.y, v.x) - 1.5708; o.y *= 1. + min(2.4, length(v) * .22); }
        o = mat2(cos(a), sin(a), -sin(a), cos(a)) * o; vec4 mv = viewMatrix * vec4(p, 1.); mv.xy += o; vQ = position.xy; vR = iK.y; vK = k; vC = vec4(iC.rgb, (k == 1. ? .60 * (1. - q) * smoothstep(0., .06, q) : 1. - smoothstep(.75, 1., q))); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vQ; varying vec4 vC; varying float vK, vR; void main(){ float r = length(vQ), a; vec3 c = vC.rgb; if (vK < .5){ float an = atan(vQ.y, vQ.x); a = 1. - smoothstep(.78, .92, r / (.62 + .20 * sin(an * 3. + vR * 9.) + .14 * sin(an * 7. + vR * 23.))); c *= .7 + .5 * vQ.y; } else if (vK < 1.5) a = exp(-r * r * 3.2) - .04; else if (vK < 2.5){ a = 1. - smoothstep(.55, 1., r); c *= .8 + .6 * exp(-dot(vQ - vec2(-.25, .3), vQ - vec2(-.25, .3)) * 9.); } else if (vK < 3.5){ a = 1. - smoothstep(.86, 1., abs(vQ.x) * 1.9 / max(.05, 1. - vQ.y * vQ.y)); c *= .8 + .35 * vQ.x; } else { a = step(abs(vQ.x), .55) * step(abs(vQ.y), .95); c *= .85 + .3 * vQ.y; }
      a *= vC.a; if (a < .02) discard; gl_FragColor = vec4(c, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 26; scene.add(mesh);
  let at = 0, clock = 0, live = 0; const R = Math.random, rnd = (a, b) => a + (b - a) * R();
  function put(kind, x, y, z, vx, vy, vz, life, size, col, fall, floor, delay = 0){ const i = at * 4; aP.array.set([x, y, z, clock + delay], i); aV.array.set([vx, vy, vz, life], i); aC.array.set([col[0], col[1], col[2], size], i); aK.array.set([KIND[kind], R() * 6.283, fall, floor], i); at = (at + 1) % POOL; live = Math.max(live, clock + delay + life); }
  const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), GRASS = [.050, .150, .022], DRY = [.20, .20, .07], SOIL = [.075, .042, .020], SAND = [.74, .63, .42], WATER = [.62, .78, .88];
  // rings spreading on the water
  const rings = Array.from({length: 5}, () => { const q = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 56), new THREE.MeshBasicMaterial({color: 0xe8f4fb, transparent: true, opacity: 0, depthWrite: false})); q.rotation.x = -Math.PI / 2; q.renderOrder = 22; q.visible = false; q.userData.t = 9; scene.add(q); return q; });
  // divots and pitch marks: small dark patches that stay for a while
  const markTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 420; i++){ const v = R(), px = 32 + (R() + R() - 1) * 25 * (1 - v * .35), py = 12 + v * 104, r = 1.5 + R() * 5 * (1 - Math.abs(v - .45)); x.fillStyle = `rgba(${70 + R() * 40 | 0},${44 + R() * 26 | 0},${22 + R() * 16 | 0},${.25 + R() * .45})`; x.beginPath(); x.ellipse(px, py, r, r * 1.5, 0, 0, 7); x.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const marks = Array.from({length: 10}, () => { const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({map: markTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4})); q.renderOrder = 17; q.visible = false; q.receiveShadow = true; scene.add(q); return q; }); let mk_ = 0;
  function mark(x, y, z, ang, w, l, nx = 0, nz = 0){ const q = marks[mk_++ % marks.length]; q.position.set(x, y + .012, z); q.scale.set(w, l, 1); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(nx, 1, nz).normalize()); q.rotateZ(ang + Math.PI); q.visible = true; }
  return {
    // kind: turf, tee, sand, splash, puff, sandpuff, leaves, confetti, chip. dir: which way the shot goes. power 0 to 1
    burst(kind, x, y, z, dir = 0, power = 1){
      const dx = Math.sin(dir), dz = Math.cos(dir), n = (a, b) => rnd(a, b) * (.45 + .55 * power);
      if (kind === 'turf'){ for (let i = 0; i < 46; i++){ const big = i < 9, v = n(2.4, 6.2), s = rnd(-1, 1) * 1.1; put('clump', x + rnd(-.05, .09) * dx, y + .02, z + rnd(-.05, .09) * dz, dx * v - dz * s, n(1.4, 4.6), dz * v + dx * s, rnd(.7, 1.25), big ? rnd(.022, .042) : rnd(.007, .017), big && R() < .6 ? mixc(SOIL, GRASS, R() * .4) : mixc(GRASS, DRY, R() * R()), 9.8, y + .008); } for (let i = 0; i < 8; i++) put('soft', x, y + .04, z, dx * n(.8, 2.4) + rnd(-.4, .4), n(.3, 1.1), dz * n(.8, 2.4) + rnd(-.4, .4), rnd(.4, .8), rnd(.05, .11), mixc(SOIL, SAND, .25), .1, y); }
      else if (kind === 'tee'){ for (let i = 0; i < 12; i++) put('clump', x, y + .02, z, dx * n(1, 3) + rnd(-.8, .8), n(.8, 2.6), dz * n(1, 3) + rnd(-.8, .8), rnd(.5, .9), rnd(.005, .012), mixc(GRASS, DRY, R() * .4), 9.8, y + .006); put('paper', x, y + .04, z, -dx * rnd(.2, 1.2) + rnd(-.8, .8), rnd(2, 3.2), -dz * rnd(.2, 1.2) + rnd(-.8, .8), 1.1, .022, [1, .42, .08], 4.5, y + .01); }
      else if (kind === 'sand' || kind === 'sandpuff'){ const big = kind === 'sand', c = big ? 64 : 20; for (let i = 0; i < c; i++){ const v = big ? n(1.5, 5.4) : rnd(.2, 1.4), s = rnd(-1, 1) * (big ? 1.2 : 1.1); put('clump', x, y + .02, z, dx * v - dz * s, big ? n(1.8, 5.2) : rnd(.6, 2), dz * v + dx * s, rnd(.6, 1.2), rnd(.005, .013), mixc(SAND, [.55, .44, .29], R()), 9.8, y + .005); } for (let i = 0; i < (big ? 26 : 8); i++) put('soft', x, y + .05, z, dx * (big ? n(.6, 3.6) : 0) + rnd(-.6, .6), big ? n(.6, 3) : rnd(.2, .8), dz * (big ? n(.6, 3.6) : 0) + rnd(-.6, .6), rnd(.6, 1.2), rnd(.10, .24) * (big ? 1 : .7), SAND, .25, y); }
      else if (kind === 'puff'){ for (let i = 0; i < 12; i++) put('clump', x, y + .02, z, dx * rnd(.4, 2) + rnd(-.7, .7), rnd(.5, 1.9), dz * rnd(.4, 2) + rnd(-.7, .7), rnd(.4, .7), rnd(.008, .020), mixc(GRASS, DRY, R() * .5), 9.8, y + .006); for (let i = 0; i < 4; i++) put('soft', x, y + .06, z, rnd(-.5, .5), rnd(.2, .6), rnd(-.5, .5), rnd(.4, .7), rnd(.08, .16), [.55, .55, .42], .1, y); }
      else if (kind === 'splash'){ for (let i = 0; i < 130; i++){ const a = R() * 6.283, up = rnd(2.4, 9.4), o = rnd(.4, 2.9) * (1.25 - up * .1); put('drop', x + Math.cos(a) * .15, y + .02, z + Math.sin(a) * .15, Math.cos(a) * o + dx * 1.3, up, Math.sin(a) * o + dz * 1.3, rnd(.9, 1.9), rnd(.03, .085), WATER, 9.8, y - .1, R() * .10); } for (let i = 0; i < 26; i++) put('soft', x, y + .1, z, rnd(-1.1, 1.1), rnd(1.2, 7.4), rnd(-1.1, 1.1), rnd(.7, 1.3), rnd(.28, .75), [.80, .88, .94], 2.2, y - .3); rings.slice(0, 3).forEach((q, i) => { q.position.set(x, y + .015, z); q.userData.t = -i * .28; q.userData.s = 2.8 + i * .9; }); }
      else if (kind === 'leaves'){ for (let i = 0; i < 34; i++) put('leaf', x + rnd(-.5, .5), y + rnd(-.4, .5), z + rnd(-.5, .5), rnd(-1.4, 1.4), rnd(-.2, 1.6), rnd(-1.4, 1.4), rnd(1.6, 3), rnd(.035, .065), mixc([.045, .12, .025], [.16, .20, .05], R()), rnd(.9, 1.5), y - 14); }
      else if (kind === 'confetti'){ const C = [[1, .42, .05], [1, .72, .1], [.9, .9, .88], [.08, .22, .62], [1, .25, .12]]; for (let i = 0; i < 150; i++){ const a = R() * 6.283, o = rnd(.3, 2.8); put('paper', x, y + .1, z, Math.cos(a) * o, rnd(3.5, 8.8), Math.sin(a) * o, rnd(2.2, 3.8), rnd(.022, .040), C[i % 5], rnd(.9, 1.6), y + .01, R() * .12); } }
      for (const a of [aP, aV, aC, aK]) a.needsUpdate = true;
    }, mark,
    clear(){ for (const q of marks) q.visible = false; for (const q of rings){ q.visible = false; q.userData.t = 9; } aP.array.fill(-99); aP.needsUpdate = true; },
    update(dt){ clock += dt; u.uT.value = clock; mesh.visible = clock < live; for (const q of rings){ if (q.userData.t > 2.6) { q.visible = false; continue; } q.userData.t += dt; const k = q.userData.t / 2.4; q.visible = k > 0 && k < 1; if (q.visible){ q.scale.setScalar(.12 + q.userData.s * Math.sqrt(k)); q.material.opacity = .55 * (1 - k); } } }};
}
