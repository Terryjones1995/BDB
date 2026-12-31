/* The look of a hole: low-poly land with a painted surface, water, trees, the pin, tee markers, a gallery and the sky.
   buildWorld(scene, H) returns {group, update(t, dt, focus), dispose()} and a few handles the game moves around. */
import * as THREE from 'three';
import {OB, DEEP, ROUGH, FAIRWAY, FRINGE, GREEN, SAND, WATER, TEE, PATH, heightAt, slopeAt, surfaceAt, fbm} from './terrain.mjs';

const PX = 3;   // texture pixels per metre
const hash = (x, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function rng(seed){ let s = seed >>> 0 || 1; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const PAL = {
  park: {fair: [108, 196, 74], fair2: [96, 182, 64], green: [126, 212, 92], green2: [116, 202, 84], rough: [76, 150, 58], deep: [58, 122, 46], sand: [238, 218, 160], bed: [46, 108, 118], path: [204, 196, 182], outer: [62, 128, 50]},
  pine: {fair: [104, 190, 76], fair2: [92, 176, 66], green: [124, 210, 96], green2: [114, 200, 88], rough: [70, 140, 60], deep: [50, 106, 48], sand: [236, 214, 156], bed: [40, 100, 112], path: [196, 190, 178], outer: [52, 110, 50]},
  coast: {fair: [118, 198, 82], fair2: [106, 186, 72], green: [132, 214, 98], green2: [122, 204, 90], rough: [104, 158, 72], deep: [128, 156, 84], sand: [242, 224, 172], bed: [52, 140, 150], path: [214, 206, 188], outer: [116, 150, 80]},
};

// one geometry from several, each part painted a single colour (trees, carts, people)
function merge(parts){
  let n = 0;
  const g2 = parts.map(([g, col, m]) => { const q = g.index ? g.toNonIndexed() : g.clone(); if (m) q.applyMatrix4(m); n += q.attributes.position.count; return [q, col]; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), colr = new Float32Array(n * 3);
  let o = 0;
  const c = new THREE.Color();
  for (const [q, col] of g2){
    pos.set(q.attributes.position.array, o * 3); nor.set(q.attributes.normal.array, o * 3);
    c.set(col);
    for (let i = 0; i < q.attributes.position.count; i++){ colr[(o + i) * 3] = c.r; colr[(o + i) * 3 + 1] = c.g; colr[(o + i) * 3 + 2] = c.b; }
    o += q.attributes.position.count; q.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  return g;
}
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1, sy = s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, sy, s));

// tree shapes, 1 m tall units scaled per tree
let TREE_GEO = null;
function treeGeos(){
  if (TREE_GEO) return TREE_GEO;
  const trunk = '#7a5236', palmTrunk = '#9c7a52';
  const pine = merge([
    [new THREE.CylinderGeometry(.03, .045, .3, 6), trunk, M4(0, .15, 0)],
    [new THREE.ConeGeometry(.3, .42, 7), '#2f7a3c', M4(0, .38, 0)],
    [new THREE.ConeGeometry(.24, .36, 7), '#348443', M4(0, .6, 0)],
    [new THREE.ConeGeometry(.16, .3, 7), '#3a8e4a', M4(0, .82, 0)],
  ]);
  const oak = merge([
    [new THREE.CylinderGeometry(.035, .05, .42, 6), trunk, M4(0, .21, 0)],
    [new THREE.IcosahedronGeometry(.3, 0), '#4c9a3c', M4(0, .62, 0, .3, .2, 0, 1, .85)],
    [new THREE.IcosahedronGeometry(.22, 0), '#5aa846', M4(.17, .74, .06, .1, .8, 0)],
    [new THREE.IcosahedronGeometry(.2, 0), '#448e36', M4(-.16, .7, -.08, .5, 0, .2)],
  ]);
  const palmParts = [];
  for (let i = 0; i < 6; i++) palmParts.push([new THREE.CylinderGeometry(.022 - i * .0015, .026 - i * .0015, .16, 6), palmTrunk, M4(Math.sin(i * .35) * .06, .08 + i * .15, 0, 0, 0, -i * .05)]);
  for (let k = 0; k < 7; k++){
    const a = k / 7 * Math.PI * 2;
    const leaf = new THREE.ConeGeometry(.05, .5, 4); leaf.translate(0, .25, 0);
    palmParts.push([leaf, k % 2 ? '#3a9a48' : '#2f8a40', new THREE.Matrix4().makeTranslation(.06 * Math.sin(5 * .35), .9, 0).multiply(new THREE.Matrix4().makeRotationY(a)).multiply(new THREE.Matrix4().makeRotationX(1.9)).multiply(new THREE.Matrix4().makeScale(1, 1, .35))]);
  }
  palmParts.push([new THREE.IcosahedronGeometry(.04, 0), '#6b4a2a', M4(.07, .87, .03)]);
  const palm = merge(palmParts);
  const bush = merge([[new THREE.IcosahedronGeometry(.5, 0), '#4a9440', M4(0, .35, 0, 0, 0, 0, 1, .7)], [new THREE.IcosahedronGeometry(.32, 0), '#58a64c', M4(.3, .3, .1, .4, .4, 0)]]);
  TREE_GEO = {pine, oak, palm, bush};
  return TREE_GEO;
}

function flagTexture(n, face){
  const c = document.createElement('canvas'); c.width = 256; c.height = 168;
  const draw = () => {
    const x = c.getContext('2d');
    x.fillStyle = '#ff8a2b'; x.fillRect(0, 0, 256, 168);
    x.fillStyle = '#ffb75e'; x.fillRect(0, 146, 256, 22);
    if (face && face.complete && face.naturalWidth){
      x.save(); x.beginPath(); x.arc(64, 78, 50, 0, Math.PI * 2); x.clip();
      const iw = face.naturalWidth, ih = face.naturalHeight, s = Math.min(iw, ih);
      x.drawImage(face, (iw - s) / 2, (ih - s) * .22, s, s, 14, 28, 100, 100); x.restore();
      x.lineWidth = 5; x.strokeStyle = '#fff'; x.beginPath(); x.arc(64, 78, 50, 0, Math.PI * 2); x.stroke();
    }
    x.fillStyle = '#fff'; x.font = '400 96px "Bowlby One", "Arial Black", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 8; x.strokeStyle = '#7a3500'; x.strokeText(String(n), 182, 82); x.fillText(String(n), 182, 82);
  };
  draw();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (face && !face.complete) face.addEventListener('load', () => { draw(); t.needsUpdate = true; }, {once: true});
  return t;
}

/* ---------------- the painted ground ---------------- */
const mixc = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function paint(H){
  const pal = PAL[H.theme] || PAL.park;
  const w = H.W * PX, h = H.H * PX;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  const {W, typ, sAl, lat} = H;
  const same = (cx, cz) => {
    const t = typ[cz * W + cx];
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++){
      const x = cx + dx, z = cz + dz;
      if (x < 0 || z < 0 || x >= W || z >= H.H) continue;
      if (typ[z * W + x] !== t) return false;
    }
    return true;
  };
  const lip = pal.sand.map(v => v - 34), collar = mixc(pal.fair2, pal.green2, .4);
  const shallow = H.theme === 'coast' ? [96, 196, 190] : [92, 170, 150], deep = [22, 72, 112];
  for (let cz = 0; cz < H.H; cz++) for (let cx = 0; cx < W; cx++){
    const uniform = same(cx, cz), ci = cz * W + cx;
    for (let sz = 0; sz < PX; sz++) for (let sx = 0; sx < PX; sx++){
      const x = H.x0 + cx + (sx + .5) / PX, z = H.z0 + cz + (sz + .5) / PX;
      const t = uniform || typ[ci] === OB ? typ[ci] : H.classify(x, z);
      const s = sAl[ci], l = lat[ci];
      const n = hash(Math.floor(x * 2), Math.floor(z * 2)) * 12 - 6, n2 = hash(Math.floor(x * 6), Math.floor(z * 6)) * 8 - 4;
      let c;
      switch (t){
        case FAIRWAY: case TEE: {
          // wide mowing stripes across the hole, with a soft edge between them
          const ph = ((s / 9) % 2 + 2) % 2, f = ph % 1, e = Math.min(f, 1 - f);
          const cur = ph < 1 ? pal.fair : pal.fair2, other = ph < 1 ? pal.fair2 : pal.fair;
          c = e < .07 ? mixc(cur, other, .5 * (1 - e / .07)) : cur; break;
        }
        case GREEN: c = ((Math.floor(s / 2.4) + Math.floor(l / 2.4)) % 2) ? pal.green : pal.green2; break;
        case FRINGE: c = collar; break;
        case ROUGH: c = pal.rough; break;
        case SAND: {
          c = pal.sand;
          if (!uniform){ for (const [ox, oz] of [[.6, 0], [-.6, 0], [0, .6], [0, -.6]]) if (H.classify(x + ox, z + oz) !== SAND){ c = lip; break; } }
          break;
        }
        case WATER: { const dep = Math.max(0, Math.min(1, (H.waterY - heightAt(H, x, z)) / 1.1)); c = mixc(shallow, deep, dep); break; }
        case PATH: c = pal.path; break;
        default: c = pal.deep;
      }
      const k = ((h - 1 - (cz * PX + sz)) * w + (cx * PX + sx)) * 4;   // canvas rows run the other way to the uv
      const nn = t === SAND ? n2 * 1.4 : t === GREEN ? n2 * .4 : t === WATER ? 0 : t === ROUGH || t === DEEP || t === OB ? n * 1.4 + n2 : n * .6 + n2 * .6;
      d[k] = c[0] + nn; d[k + 1] = c[1] + nn; d[k + 2] = c[2] + nn * .6; d[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // soft shade under every tree
  for (const t of H.trees){
    const px = (t.x - H.x0) * PX, py = h - (t.z - H.z0) * PX, r = t.r * 1.25 * PX;
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(10,30,5,.38)'); g.addColorStop(1, 'rgba(10,30,5,0)');
    ctx.fillStyle = g; ctx.fillRect(px - r, py - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

// fine grass detail laid over the painted ground near the camera (r: blades, g: big soft patches)
let DETAIL = null;
function detailTex(){
  if (DETAIL) return DETAIL;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), img = x.createImageData(N, N);
  const vn = (px, py, f, sd) => { // tileable value noise
    const X = px * f / N, Y = py * f / N, ix = Math.floor(X), iy = Math.floor(Y), fx = X - ix, fy = Y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const hh = (a, b) => hash(((a % f) + f) % f + sd * 101, ((b % f) + f) % f + sd * 37);
    return (hh(ix, iy) * (1 - u) + hh(ix + 1, iy) * u) * (1 - v) + (hh(ix, iy + 1) * (1 - u) + hh(ix + 1, iy + 1) * u) * v;
  };
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++){
    const i = (py * N + px) * 4;
    const blades = vn(px, py, 64, 1) * .45 + vn(px, py, 128, 2) * .35 + hash(px, py) * .2;
    const patch = vn(px, py, 4, 3) * .6 + vn(px, py, 8, 4) * .4;
    img.data[i] = blades * 255; img.data[i + 1] = patch * 255; img.data[i + 2] = 128; img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  DETAIL = new THREE.CanvasTexture(c); DETAIL.wrapS = DETAIL.wrapT = THREE.RepeatWrapping; DETAIL.anisotropy = 8;
  return DETAIL;
}
function groundShader(mat){
  mat.onBeforeCompile = sh => {
    sh.uniforms.uDetail = {value: detailTex()};
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;\nvarying vec3 vWPos;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float dBlade = texture2D(uDetail, vWPos.xz * .42).r * .6 + texture2D(uDetail, vWPos.xz * 1.3).r * .4;
        float dPatch = texture2D(uDetail, vWPos.xz * .012).g;
        float near = clamp(1.0 - distance(vWPos, cameraPosition) / 70.0, 0.0, 1.0);
        diffuseColor.rgb *= mix(1.0, .74 + dBlade * .5, near) * (.9 + dPatch * .2);`);
  };
  return mat;
}
// trees and grass lean in the wind (instanced meshes only)
export const SWAY = {value: 0};
function swayShader(mat, amount){
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = SWAY;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
          float sw = sin(uTime * 1.4 + ip.x * .37 + ip.z * .23) + .5 * sin(uTime * 2.3 + ip.z * .51);
          float k = max(0.0, position.y - .2) * ${amount.toFixed(3)};
          transformed.x += sw * k; transformed.z += sw * k * .6;
        #endif`);
  };
  return mat;
}

/* ---------------- sky and lights (once) ---------------- */
function cloudTex(seed){
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d'), r = rng(seed);
  for (let i = 0; i < 22; i++){
    const cx = 40 + r() * 176, cy = 64 + (r() - .4) * 30 - Math.sin((cx - 40) / 176 * Math.PI) * 18, rad = 18 + r() * 26 * Math.sin((cx - 30) / 196 * Math.PI);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.6, 'rgba(250,252,255,.7)'); g.addColorStop(1, 'rgba(240,246,255,0)');
    x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  const g2 = x.createLinearGradient(0, 40, 0, 110); g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(120,140,170,.18)');
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = g2; x.fillRect(0, 0, 256, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function makeSky(scene, renderer){
  const c = document.createElement('canvas'); c.width = 8; c.height = 512;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#1f6fd0'); g.addColorStop(.3, '#4f9ee6'); g.addColorStop(.46, '#a9d8f7'); g.addColorStop(.5, '#e4f4ff'); g.addColorStop(.52, '#cfe4d8'); g.addColorStop(1, '#8aa88a');
  x.fillStyle = g; x.fillRect(0, 0, 8, 512);
  const sky = new THREE.CanvasTexture(c); sky.colorSpace = THREE.SRGBColorSpace; sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = sky;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(sky).texture;
  scene.fog = new THREE.Fog(0xd4ecfa, 240, 1250);
  const hemi = new THREE.HemisphereLight(0xd8eeff, 0x56793f, 1.0);
  const sun = new THREE.DirectionalLight(0xffecc8, 2.6);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .05; sun.shadow.radius = 3;
  const sc = sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 10; sc.far = 400;
  scene.add(hemi, sun, sun.target);
  // the sun, with a soft glow round it
  const disc = new THREE.Group();
  disc.add(new THREE.Mesh(new THREE.CircleGeometry(38, 32), new THREE.MeshBasicMaterial({color: 0xfff8e4, fog: false})));
  {
    const gc = document.createElement('canvas'); gc.width = gc.height = 128;
    const gx = gc.getContext('2d'), gg = gx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gg.addColorStop(0, 'rgba(255,246,214,.9)'); gg.addColorStop(.25, 'rgba(255,236,190,.35)'); gg.addColorStop(1, 'rgba(255,230,180,0)');
    gx.fillStyle = gg; gx.fillRect(0, 0, 128, 128);
    const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace;
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), new THREE.MeshBasicMaterial({map: gt, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending}));
    glow.position.z = -1; disc.add(glow);
  }
  scene.add(disc);
  // clouds on a ring that travels with the camera
  const clouds = new THREE.Group(), r = rng(4242);
  const texs = [cloudTex(1), cloudTex(2), cloudTex(3), cloudTex(4)];
  for (let i = 0; i < 18; i++){
    const a = i / 18 * Math.PI * 2 + r() * .3, d = 900 + r() * 500, w = 260 + r() * 320;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: texs[i % 4], fog: false, transparent: true, depthWrite: false, opacity: .92}));
    sp.position.set(Math.sin(a) * d, 120 + r() * 160, Math.cos(a) * d); sp.scale.set(w, w / 2, 1);
    clouds.add(sp);
  }
  scene.add(clouds);
  return {hemi, sun, disc, clouds};
}

/* ---------------- a hole ---------------- */
export function buildWorld(scene, H, opts = {}){
  const G = new THREE.Group(); scene.add(G);
  const pal = PAL[H.theme] || PAL.park;
  const anim = [];
  const own = [];   // textures to free

  // inner land: 2 m grid over the playable area
  const step = 2, nx = Math.ceil(H.W / step), nz = Math.ceil(H.H / step);
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3), uv = new Float32Array((nx + 1) * (nz + 1) * 2);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++){
    const x = H.x0 + Math.min(H.W, i * step), z = H.z0 + Math.min(H.H, j * step), k = j * (nx + 1) + i;
    pos[k * 3] = x; pos[k * 3 + 1] = heightAt(H, x, z); pos[k * 3 + 2] = z;
    uv[k * 2] = (x - H.x0) / H.W; uv[k * 2 + 1] = (z - H.z0) / H.H;
  }
  const idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++){ const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); lg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); lg.setIndex(idx); lg.computeVertexNormals();
  const tex = paint(H); own.push(tex);
  const land = new THREE.Mesh(lg, groundShader(new THREE.MeshStandardMaterial({map: tex, roughness: .95, metalness: 0})));
  land.receiveShadow = true; G.add(land);

  // outer land out to the horizon: coarse, faceted, a little lower so it never pokes through
  {
    const M = 420, s2 = 10, ox = H.x0 - M, oz = H.z0 - M, ow = H.W + 2 * M, oh = H.H + 2 * M, mx = Math.ceil(ow / s2), mz = Math.ceil(oh / s2);
    const p = [], col = [], ix = [], c = new THREE.Color(), rnd = rng(H.index + 5);
    for (let j = 0; j <= mz; j++) for (let i = 0; i <= mx; i++){
      const x = ox + i * s2, z = oz + j * s2;
      const inside = x > H.x0 + 2 && x < H.x0 + H.W - 2 && z > H.z0 + 2 && z < H.z0 + H.H - 2;
      const edge = Math.max(0, Math.max(H.x0 - x, x - (H.x0 + H.W), H.z0 - z, z - (H.z0 + H.H)));
      let y = inside ? heightAt(H, x, z) - 1.2 : H.baseHeight(x, z) + fbm(x / 160, z / 160, H.index + 40) * 10 * Math.min(1, edge / 120) + edge * .03;
      if (!inside && edge < 6) y = Math.min(y, heightAt(H, Math.max(H.x0, Math.min(H.x0 + H.W, x)), Math.max(H.z0, Math.min(H.z0 + H.H, z))) - .15);
      p.push(x, y, z);
      const sea = H.ocean && y < H.waterY + .6;
      c.setRGB(...(sea ? pal.sand : pal.outer).map(v => (v + (rnd() * 16 - 8)) / 255)).convertSRGBToLinear();
      col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < mz; j++) for (let i = 0; i < mx; i++){ const a = j * (mx + 1) + i, b = a + 1, cc = a + mx + 1, d = cc + 1; ix.push(a, cc, b, b, cc, d); }
    const og = new THREE.BufferGeometry();
    og.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); og.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); og.setIndex(ix);
    const ogn = og.toNonIndexed(); og.dispose(); ogn.computeVertexNormals();
    const outer = new THREE.Mesh(ogn, new THREE.MeshStandardMaterial({vertexColors: true, roughness: 1, flatShading: true}));
    outer.receiveShadow = true; G.add(outer);
    H._outer = (x, z) => {      // height of the outer land, for placing scenery
      const i = Math.floor((x - ox) / s2), j = Math.floor((z - oz) / s2);
      if (i < 0 || j < 0 || i >= mx || j >= mz) return 0;
      return p[(j * (mx + 1) + i) * 3 + 1];
    };
  }

  // water: lakes and creeks at one level, the sea out to the horizon on coastal holes
  if (H.waterY > -40){
    const nc = document.createElement('canvas'); nc.width = nc.height = 128;
    const nctx = nc.getContext('2d'), nd = nctx.createImageData(128, 128);
    for (let i = 0; i < 128 * 128; i++){ const x = i % 128, y = (i / 128) | 0; const a = Math.sin(x / 128 * Math.PI * 6 + Math.sin(y / 20)) * .5 + Math.sin(y / 128 * Math.PI * 4 + x / 30) * .5; nd.data[i * 4] = 128 + a * 40; nd.data[i * 4 + 1] = 128 + Math.cos(a * 3) * 40; nd.data[i * 4 + 2] = 255; nd.data[i * 4 + 3] = 255; }
    nctx.putImageData(nd, 0, 0);
    const nt = new THREE.CanvasTexture(nc); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(40, 40); own.push(nt);
    const size = H.ocean ? 3000 : Math.max(H.W, H.H) + 60;
    const wm = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({color: 0x2c9fd2, roughness: .12, metalness: .15, transparent: true, opacity: .86, normalMap: nt, normalScale: new THREE.Vector2(.35, .35)}));
    wm.rotation.x = -Math.PI / 2; wm.position.set(H.x0 + H.W / 2, H.waterY, H.z0 + H.H / 2); wm.receiveShadow = true;
    G.add(wm);
    anim.push((t) => { nt.offset.set(t * .01, t * .006); });
  }

  // trees: instanced per kind, plus a forest beyond the boundary
  const geos = treeGeos();
  const all = H.trees.map(t => ({...t}));
  {
    const rnd = rng(H.index * 3 + 1), extra = H.theme === 'coast' ? 220 : 650;
    for (let i = 0; i < extra * 4 && all.length < H.trees.length + extra; i++){
      const x = H.x0 - 140 + rnd() * (H.W + 280), z = H.z0 - 140 + rnd() * (H.H + 280);
      if (x > H.x0 - 4 && x < H.x0 + H.W + 4 && z > H.z0 - 4 && z < H.z0 + H.H + 4) continue;
      const y = H._outer(x, z);
      if (H.ocean && y < H.waterY + 1.2) continue;
      const k = rnd(), kind = H.theme === 'pine' ? (k < .85 ? 'pine' : 'oak') : H.theme === 'park' ? (k < .6 ? 'oak' : 'pine') : (k < .6 ? 'palm' : k < .8 ? 'bush' : 'oak');
      const sz = .8 + rnd() * .6, def = {pine: [11, 2.6], oak: [8.5, 3.6], palm: [9.5, 2.4], bush: [2.2, 1.8]}[kind];
      all.push({x, z, y, kind, h: def[0] * sz, r: def[1] * sz, rot: rnd() * 6.28});
    }
  }
  const byKind = {};
  for (const t of all) (byKind[t.kind] = byKind[t.kind] || []).push(t);
  const treeMat = swayShader(new THREE.MeshStandardMaterial({vertexColors: true, roughness: .9, flatShading: true}), .022);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), tc = new THREE.Color();
  for (const kind in byKind){
    const list = byKind[kind];
    const im = new THREE.InstancedMesh(geos[kind], treeMat, list.length);
    list.forEach((t, i) => {
      const w = kind === 'pine' ? t.r / .3 : kind === 'oak' ? t.r / .3 : kind === 'palm' ? t.h : t.r / .5;
      e.set(0, t.rot, 0); q.setFromEuler(e); v.set(t.x, t.y - .1, t.z); s.set(w, t.h, w);
      m4.compose(v, q, s); im.setMatrixAt(i, m4);
      const k = hash(Math.floor(t.x), Math.floor(t.z)); im.setColorAt(i, tc.setRGB(.85 + k * .3, .85 + k * .3, .85 + k * .2));
    });
    im.castShadow = true; im.receiveShadow = true; G.add(im);
  }

  // far hills all around
  {
    const rnd = rng(H.index + 77), mat = new THREE.MeshStandardMaterial({color: H.theme === 'coast' ? 0x7c9a76 : 0x5f8a62, roughness: 1, flatShading: true});
    const cx = H.x0 + H.W / 2, cz = H.z0 + H.H / 2;
    for (let i = 0; i < 26; i++){
      const a = i / 26 * Math.PI * 2 + rnd() * .2;
      if (H.ocean){ const dx = Math.sin(a), side = (H.segs[0].dz * dx - H.segs[0].dx * Math.cos(a)) * H.ocean.sign; if (side > .3) continue; }
      const r = 950 + rnd() * 250, h = 90 + rnd() * 160;
      const m = new THREE.Mesh(new THREE.ConeGeometry(150 + rnd() * 120, h, 6 + Math.floor(rnd() * 3)), mat);
      m.position.set(cx + Math.sin(a) * r, h / 2 - 20, cz + Math.cos(a) * r); m.rotation.y = rnd() * 3; G.add(m);
    }
  }

  // cup, pin and flag
  const py = H.pin.y;
  const cup = new THREE.Mesh(new THREE.CircleGeometry(.108, 32), new THREE.MeshBasicMaterial({color: 0x08090c}));
  cup.rotation.x = -Math.PI / 2; cup.position.set(H.pin.x, py + .015, H.pin.z); G.add(cup);
  const rim = new THREE.Mesh(new THREE.RingGeometry(.12, .14, 24), new THREE.MeshBasicMaterial({color: 0xffffff}));
  rim.rotation.x = -Math.PI / 2; rim.position.set(H.pin.x, py + .016, H.pin.z); G.add(rim);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 2.4, 8), new THREE.MeshStandardMaterial({color: 0xffffff, roughness: .4, transparent: true}));
  pole.position.set(H.pin.x, py + 1.2, H.pin.z); pole.castShadow = true; G.add(pole);
  const ft = flagTexture(opts.number || H.index + 1, opts.face); own.push(ft);
  const fg = new THREE.PlaneGeometry(.9, .6, 12, 1); fg.translate(.45, 0, 0);
  const flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({map: ft, side: THREE.DoubleSide, roughness: .8, transparent: true}));
  flag.position.set(H.pin.x + .02, py + 2.05, H.pin.z); flag.castShadow = true; G.add(flag);
  const fbase = Float32Array.from(fg.attributes.position.array);
  anim.push((t, dt, wind) => {
    const a = fg.attributes.position;
    for (let i = 0; i < a.count; i++){ const x = fbase[i * 3]; a.array[i * 3 + 2] = Math.sin(t * 5 + x * 8) * .07 * x; }
    a.needsUpdate = true;
    flag.rotation.y = Math.atan2(-wind.z, wind.x) + Math.sin(t * .8) * .1;
  });
  // a soft beacon so the flag can be found from the tee
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 40, 12, 1, true), new THREE.MeshBasicMaterial({color: 0xfff1a8, transparent: true, opacity: .08, depthWrite: false, side: THREE.DoubleSide, fog: false}));
  beacon.position.set(H.pin.x, py + 20, H.pin.z); G.add(beacon);

  // tee markers
  const tm = new THREE.MeshStandardMaterial({color: 0xff8a2b, roughness: .5});
  const dx = H.segs[0].dx, dz = H.segs[0].dz;
  for (const side of [-1, 1]){
    const m = new THREE.Mesh(new THREE.SphereGeometry(.14, 12, 8), tm);
    const x = H.tee.x + dz * side * 3 + dx * 1.2, z = H.tee.z - dx * side * 3 + dz * 1.2;
    m.position.set(x, heightAt(H, x, z) + .1, z); m.castShadow = true; G.add(m);
  }
  // hole sign beside the tee
  {
    const c = document.createElement('canvas'); c.width = 256; c.height = 160;
    const x = c.getContext('2d');
    x.fillStyle = '#6b4424'; x.fillRect(0, 0, 256, 160); x.fillStyle = '#f6e7c8'; x.fillRect(8, 8, 240, 144);
    x.fillStyle = '#3b2412'; x.textAlign = 'center'; x.font = '800 26px Figtree, system-ui, sans-serif'; x.fillText('HOLE', 128, 40);
    x.font = '400 64px "Bowlby One", "Arial Black", sans-serif'; x.fillText(String(opts.number || H.index + 1), 128, 102);
    x.font = '800 22px Figtree, system-ui, sans-serif'; x.fillText(`PAR ${H.par} · ${opts.yards || ''} YDS`, 128, 140);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; own.push(t);
    const g = new THREE.Group();
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.2, .75, .06), [0, 0, 0, 0, new THREE.MeshStandardMaterial({map: t}), new THREE.MeshStandardMaterial({color: 0x6b4424})].map(m => m || new THREE.MeshStandardMaterial({color: 0x6b4424})));
    board.position.y = 1.1; board.castShadow = true;
    const post = new THREE.Mesh(new THREE.BoxGeometry(.1, 1, .1), new THREE.MeshStandardMaterial({color: 0x5a3a1f})); post.position.y = .5;
    g.add(board, post);
    const sx = H.tee.x - dz * 6.5 - dx * 2, sz = H.tee.z + dx * 6.5 - dz * 2;
    g.position.set(sx, heightAt(H, sx, sz), sz); g.rotation.y = Math.atan2(-dx, -dz) + .5; G.add(g);
  }
  // a golf cart parked on the path near the tee
  {
    const cart = merge([
      [new THREE.BoxGeometry(1.2, .45, 2.2), '#f4f1e8', M4(0, .55, 0)],
      [new THREE.BoxGeometry(1.1, .08, 1.5), '#2d6a3e', M4(0, 1.85, -.2)],
      [new THREE.BoxGeometry(.06, 1.1, .06), '#333', M4(-.5, 1.3, .45)], [new THREE.BoxGeometry(.06, 1.1, .06), '#333', M4(.5, 1.3, .45)],
      [new THREE.BoxGeometry(.06, 1.1, .06), '#333', M4(-.5, 1.3, -.9)], [new THREE.BoxGeometry(.06, 1.1, .06), '#333', M4(.5, 1.3, -.9)],
      [new THREE.BoxGeometry(1.0, .5, .25), '#2d6a3e', M4(0, 1.0, -.35)],
      ...[[-.6, .7], [.6, .7], [-.6, -.7], [.6, -.7]].map(([x, z]) => [new THREE.CylinderGeometry(.22, .22, .14, 12), '#222', M4(x, .22, z, 0, 0, Math.PI / 2)]),
    ]);
    const m = new THREE.Mesh(cart, new THREE.MeshStandardMaterial({vertexColors: true, roughness: .6}));
    const lat = H.cartSide * (H.fwHalf + H.gap * .6 + 6), p = H.along(22);
    const x = p.x + p.dz * lat, z = p.z - p.dx * lat;
    m.position.set(x, heightAt(H, x, z), z); m.rotation.y = Math.atan2(p.dx, p.dz); m.castShadow = true; G.add(m);
  }

  // gallery behind the green on the big holes
  let crowd = null;
  if (H.spec.gallery){
    const n = 64, body = new THREE.CapsuleGeometry(.22, .7, 4, 8), head = new THREE.SphereGeometry(.17, 10, 8);
    const bm = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({roughness: .8}), n);
    const hm = new THREE.InstancedMesh(head, new THREE.MeshStandardMaterial({roughness: .8}), n);
    const rnd = rng(H.index + 9), people = [];
    const back = Math.atan2(H.segs[H.segs.length - 1].dx, H.segs[H.segs.length - 1].dz);
    const shirts = [0xff8a2b, 0x4cc9f0, 0xffffff, 0xf72585, 0xffd23f, 0x2b2d42, 0x9b5de5, 0x4ade80], skins = [0xf2c9a0, 0xd9a273, 0xa86f45, 0x6b4428, 0xf6d7b8];
    for (let i = 0; i < n; i++){
      const a = back + (rnd() - .5) * 2.6, r = H.greenR + 10 + rnd() * 6;
      const x = H.pin.x + Math.sin(a) * r, z = H.pin.z + Math.cos(a) * r;
      if (surfaceAt(H, x, z) === WATER) continue;
      people.push({x, z, y: heightAt(H, x, z), ph: rnd() * 6, k: people.length});
      bm.setColorAt(people.length - 1, tc.set(shirts[i % shirts.length]));
      hm.setColorAt(people.length - 1, tc.set(skins[Math.floor(rnd() * skins.length)]));
    }
    bm.count = hm.count = people.length;
    bm.castShadow = true; G.add(bm, hm);
    crowd = {people, cheer: 0};
    const place = t => {
      for (const p of people){
        const jump = crowd.cheer > 0 ? Math.abs(Math.sin(t * 9 + p.ph)) * .35 * Math.min(1, crowd.cheer) : 0;
        m4.makeTranslation(p.x, p.y + .58 + jump, p.z); bm.setMatrixAt(p.k, m4);
        m4.makeTranslation(p.x, p.y + 1.25 + jump, p.z); hm.setMatrixAt(p.k, m4);
      }
      bm.instanceMatrix.needsUpdate = hm.instanceMatrix.needsUpdate = true;
    };
    place(0);
    anim.push((t, dt) => { if (crowd.cheer > 0 || crowd.was){ crowd.cheer = Math.max(0, crowd.cheer - dt * .4); crowd.was = crowd.cheer > 0; place(t); } });
  }

  // slope arrows on the green (shown while putting)
  const arrows = new THREE.Group(); arrows.visible = false; G.add(arrows);
  {
    const ag = new THREE.ConeGeometry(.09, .32, 3); ag.rotateX(Math.PI / 2);
    const list = [], sl = [0, 0];
    for (let z = H.pin.z - H.greenR - 2; z <= H.pin.z + H.greenR + 2; z += 1.6) for (let x = H.pin.x - H.greenR - 2; x <= H.pin.x + H.greenR + 2; x += 1.6){
      const t = surfaceAt(H, x, z); if (t !== GREEN && t !== FRINGE) continue;
      slopeAt(H, x, z, sl); const m = Math.hypot(sl[0], sl[1]); if (m < .003) continue;
      list.push({x, z, a: Math.atan2(-sl[0], -sl[1]), m});
    }
    const am = new THREE.InstancedMesh(ag, new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: .55, depthWrite: false}), Math.max(1, list.length));
    am.count = list.length;
    const off = list.map((p, i) => i);
    anim.push((t) => {
      if (!arrows.visible) return;
      list.forEach((p, i) => {
        const k = ((t * .7 + (off[i] % 5) * .2) % 1) * .8 - .4, c = Math.cos(p.a), s0 = Math.sin(p.a);
        const x = p.x + s0 * k, z = p.z + c * k;
        e.set(0, p.a, 0); q.setFromEuler(e); v.set(x, heightAt(H, x, z) + .05, z); s.setScalar(Math.min(1.6, .5 + p.m * 25));
        m4.compose(v, q, s); am.setMatrixAt(i, m4);
      });
      am.instanceMatrix.needsUpdate = true;
    });
    arrows.add(am);
  }

  // grass tufts in the rough around wherever the ball is (moved each shot)
  const tuftGeo = (() => {
    // thin blades, each drawn both ways round with an upward normal so they light like the grass under them
    const pos = [], col = [], c0 = new THREE.Color(H.theme === 'coast' ? '#6f9a4a' : '#4a8a36'), c1 = new THREE.Color(H.theme === 'coast' ? '#b9cf79' : '#93c75c');
    for (let k = 0; k < 5; k++){
      const a = k / 5 * Math.PI + .4, cx = Math.cos(a) * .03, cz = Math.sin(a) * .03, lx = Math.sin(a * 3) * .07, lz = Math.cos(a * 2) * .07, ht = .18 + (k % 3) * .05;
      const A = [-cx, 0, -cz], B = [cx, 0, cz], T = [lx, ht, lz];
      pos.push(...A, ...B, ...T, ...B, ...A, ...T);
      for (let j = 0; j < 2; j++) col.push(c0.r, c0.g, c0.b, c0.r, c0.g, c0.b, c1.r, c1.g, c1.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, i) => i % 3 === 1 ? 1 : 0), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  })();
  const MAXT = 2400;
  const tuftMesh = new THREE.InstancedMesh(tuftGeo, swayShader(new THREE.MeshStandardMaterial({vertexColors: true, roughness: 1}), .12), MAXT);
  tuftMesh.count = 0; tuftMesh.frustumCulled = false; tuftMesh.receiveShadow = true; G.add(tuftMesh);
  function tufts(cx, cz, count = MAXT){
    const r = rng(Math.floor(cx * 13 + cz * 7) >>> 0);
    let n = 0;
    for (let tries = 0; tries < count * 3 && n < Math.min(count, MAXT); tries++){
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 55, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      const t = surfaceAt(H, x, z);
      if (!(t === DEEP || (t === ROUGH && r() < .55))) continue;
      const sc = (t === DEEP ? 1.35 : 1) * (.75 + r() * .6);
      e.set(0, r() * 6.28, 0); q.setFromEuler(e); v.set(x, heightAt(H, x, z) - .02, z); s.set(sc, sc * (t === DEEP ? 1.3 : 1), sc);
      m4.compose(v, q, s); tuftMesh.setMatrixAt(n++, m4);
    }
    tuftMesh.count = n; tuftMesh.instanceMatrix.needsUpdate = true;
  }

  return {
    group: G, flag, pole, beacon, arrows, tufts,
    cheer(){ if (crowd){ crowd.cheer = 2.4; crowd.was = true; } },
    update(t, dt, wind){ SWAY.value = t; for (const f of anim) f(t, dt, wind); },
    dispose(){
      scene.remove(G);
      G.traverse(o => { if (o.geometry && !Object.values(TREE_GEO).includes(o.geometry)) o.geometry.dispose(); if (o.material){ for (const m of [].concat(o.material)) m.dispose(); } });
      for (const t of own) t.dispose();
    },
  };
}
