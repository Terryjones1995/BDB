// The golfers: real bodies, clothes and motion captured swings, plus the clubs they hold.
// Models and clips are baked offline (see tools/) and share one skeleton per body.
import * as THREE from 'three';

const base = new URL('./assets/', import.meta.url).href, models = {};
async function unzip(name){ const r = await fetch(base + name); if (!r.ok) throw new Error('Could not load ' + name); 
  const b = await r.arrayBuffer(), u = new Uint8Array(b, 0, 2); if (u[0] !== 0x1f || u[1] !== 0x8b) return b;      // some servers unpack .gz files on the way out
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
function chunk(buf){ const n = new DataView(buf).getUint32(4, true); return {head: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), at: 8 + n}; }
const texture = name => new Promise((ok, no) => new THREE.TextureLoader().load(base + name, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; ok(t); }, undefined, no));
let loading = null, hairTex = null;
export function loadGolfers(){ return loading || (loading = (async () => {
  const one = async k => {
    const [mb, sb, map] = await Promise.all([unzip(`golfer-${k}.gz`), unzip(`swing-${k}.gz`), texture(`golfer-${k}.webp`)]), {head, at} = chunk(mb);
    let o = at; const part = head.lens.map(n => { const a = o; o += n + (4 - n % 4) % 4; return [a, n]; }), T = (C, i) => new C(mb, part[i][0], part[i][1] / C.BYTES_PER_ELEMENT), ib = new THREE.InterleavedBuffer(T(Uint16Array, 0), 4);
    const attrs = {normal: new THREE.BufferAttribute(T(Int8Array, 1), 4, true), skinIndex: new THREE.BufferAttribute(T(Uint8Array, 2), 4), skinWeight: new THREE.BufferAttribute(T(Uint8Array, 3), 4, true), uv: new THREE.BufferAttribute(T(Uint16Array, 4), 2, true), aCol: new THREE.BufferAttribute(T(Uint8Array, 5), 4, true), aMat: new THREE.BufferAttribute(T(Uint8Array, 6), 4, true)};
    const geo = i => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0, true)); g.setAttribute('aAO', new THREE.InterleavedBufferAttribute(ib, 1, 3, true)); for (const [n, a] of Object.entries(attrs)) g.setAttribute(n, a); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(.5, .5, .5), 1.2); g.setIndex(new THREE.BufferAttribute(T(Uint32Array, i), 1)); return g; };
    const s = chunk(sb), clips = {}, B = s.head.body.length;
    for (const [n, c] of Object.entries(s.head.clips)){ let p = s.at + c.off; const t = new Float32Array(sb, p, c.n); p += c.n * 4; const r = new Float32Array(sb, p, c.n * 3); p += c.n * 12; const q = new Int16Array(sb, p, c.n * B * 4); p += c.n * B * 8; clips[n] = {...c, t, r, q, f: new Int16Array(sb, p, s.head.fing.length * 4)}; }
    // the shirt was simulated at points through the swing: how far it sits from plain skinning, for every vertex at each of them
    const {nD, nC, keys} = head.cloth, K = keys.length, rows = Math.ceil(nD / 1024), px = new Float32Array(2048 * rows * K * 4), I = T(Uint16Array, 10), Wt = T(Uint8Array, 11), D = T(Int8Array, 12), N = T(Int8Array, 13), far = Float32Array.from({length: 256}, (_, i) => { const v = (i << 24 >> 24) / 127; return Math.sign(v) * v * v * .12; });
    for (let q = 0; q < K; q++) for (let i = 0; i < nD; i++){ const at = ((q * rows + (i >> 10)) * 2048 + (i & 1023) * 2) * 4; for (let j = 0; j < 4; j++){ const w = Wt[i * 4 + j] / 255; if (!w) continue; for (let a = 0; a < 3; a++){ const c = (q * 3 + a) * nC + I[i * 4 + j]; px[at + a] += w * far[D[c] & 255]; px[at + 4 + a] += w * N[c] / 63.5; } } }
    const cloth = new THREE.DataTexture(px, 2048, rows * K, THREE.RGBAFormat, THREE.FloatType); cloth.needsUpdate = true;
    models[k] = {cloth, rows, nD, keys, head, body: geo(7), low: geo(8), hair: geo(9), map, clips, bodyBones: s.head.body, fing: s.head.fing};
  };
  hairTex = await texture('hair.webp'); await Promise.all([one('a'), one('b')]);
})().catch(e => { loading = null; throw e; })); }

const lin = h => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
// moves the shirt from plain skinning to the simulated cloth
const CLOTH = `
uniform highp sampler2D uCl; uniform vec4 uCk; uniform ivec2 uCn;
vec3 clothAt(int o){ ivec2 at = ivec2((gl_VertexID & 1023) * 2 + o, gl_VertexID >> 10); return texelFetch(uCl, at + ivec2(0, int(uCk.x) * uCn.y), 0).xyz * uCk.y + texelFetch(uCl, at + ivec2(0, int(uCk.z) * uCn.y), 0).xyz * uCk.w; }`;
const clothUniforms = (s, M, ck) => { s.uniforms.uCl = {value: M.cloth}; s.uniforms.uCk = {value: ck}; s.uniforms.uCn = {value: new THREE.Vector2(M.nD, M.rows)}; };
const clothMove = s => s.replace('#include <skinning_vertex>', '#include <skinning_vertex>\nif (gl_VertexID < uCn.x) transformed += clothAt(0);');
function depthMaterial(M, ck){ const m = new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking}); m.onBeforeCompile = s => { clothUniforms(s, M, ck); s.vertexShader = clothMove(s.vertexShader.replace('#include <common>', '#include <common>' + CLOTH)); }; m.customProgramCacheKey = () => 'golfer-depth'; return m; }
function bodyMaterial(M, tints, hair, ck, pat){
  const m = new THREE.MeshStandardMaterial({map: hair ? hairTex : M.map, roughness: 1, metalness: 1, side: THREE.DoubleSide, envMapIntensity: .55, alphaToCoverage: !!hair});
  m.onBeforeCompile = s => { s.uniforms.uTint = {value: tints}; if (!hair){ clothUniforms(s, M, ck); s.uniforms.uPat = {value: pat}; }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAO; attribute vec4 aCol, aMat; uniform vec3 uTint[7]; varying vec3 vC; varying vec4 vM; varying float vS; flat out int vK;' + (hair ? '' : CLOTH)).replace('#include <uv_vertex>', '#include <uv_vertex>\nvC = pow(aCol.rgb, vec3(2.2)); vS = vC.g; vK = int(aMat.x * 255. / 40. + .5); vC *= uTint[vK]; vM = vec4(aAO, aMat.y, aMat.z, vK == 1 || vK == 2 ? 0. : step(.2, aMat.w));');
    if (!hair) s.vertexShader = clothMove(s.vertexShader.replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nobjectNormal = normalize(objectNormal); if (gl_VertexID < uCn.x) objectNormal += clothAt(1);'));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vC; varying vec4 vM; varying float vS; flat in int vK; uniform vec3 uTint[7]; uniform vec2 uPat;
float bar(float y, float a, float b, float w){ return smoothstep(a - w, a + w, y) * (1. - smoothstep(b - w, b + w, y)); }
float hs(vec2 p){ p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + 1.), f.x), f.y); }`)
      .replace('#include <map_fragment>', hair ? 'vec4 hx = texture2D(map, vMapUv); vec2 hq = vMapUv * 256.; float hm = max(0., .5 * log2(max(dot(dFdx(hq), dFdx(hq)), dot(dFdy(hq), dFdy(hq))))); float ha = hx.a * (1. + hm * .35); ha = clamp((ha - .42) / max(fwidth(ha), .05) + .5, 0., 1.); if (ha < .05) discard; diffuseColor = vec4(vC * (.45 + .75 * hx.r), ha);' : `
vec3 skinMap = texture2D(map, vMapUv).rgb; float isSkin = vK == 4 ? 1. : 0.; diffuseColor.rgb = vC * mix(vec3(1.), skinMap, step(.5, vM.w));
if (vK == 1 || vK == 2){ vec2 q = vec2(vMapUv.x - .5, vMapUv.y * 2.); float y = q.y - uPat.y, w = fwidth(y) * .7 + .0003, sl = step(.205, abs(q.x)), m = 0.;
  if (vK == 1){
    if (uPat.x == 1.) m = (bar(y, -.150, -.092, w) + bar(y, -.172, -.163, w) + bar(y, -.079, -.070, w)) * (1. - sl);
    else if (uPat.x == 2.) m = max(smoothstep(-.045 - w, -.045 + w, y), sl);
    else if (uPat.x == 3.){ float p = .024, f = abs(fract(y / p) - .5) * p, e = fwidth(y); m = mix(1. - smoothstep(.0017 - e * .5, .0017 + e * .5 + .0002, f), .14, smoothstep(.004, .012, e)) * .85; }
    diffuseColor.rgb = mix(diffuseColor.rgb, uTint[6] * vS, clamp(m, 0., 1.)); }
  float far = 1. - smoothstep(.002, .010, fwidth(y)); diffuseColor.rgb *= 1. + ((vn(q * 420.) - .5) * .10 * far + (vn(q * 90.) - .5) * .05); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vM.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vM.z;')
      .replace('#include <aomap_fragment>', 'float occ = mix(.18, 1., vM.x); reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= occ * occ; reflectedLight.directDiffuse *= mix(.6, 1., vM.x);' + (hair ? '' : ' reflectedLight.directDiffuse += isSkin * diffuseColor.rgb * vec3(.20, .055, .025) * mix(.3, 1., vM.x);')); };
  m.customProgramCacheKey = () => hair ? 'golfer-hair' : 'golfer-body'; return m;
}

const M_ = (c, r, o = {}) => new THREE.MeshStandardMaterial({color: c, roughness: r, ...o}), metal = M_(0xc6ccd4, .26, {metalness: 1, envMapIntensity: 1.15}), dark = M_(0x17181b, .22, {metalness: .3}), rubber = M_(0x141416, .82), orange = M_(0xf07a1e, .3), satin = M_(0x9aa1a9, .42, {metalness: 1}), white = M_(0xf4f4f0, .4), mk = (g, m) => new THREE.Mesh(g, m);
// club heads are modelled standing at the ball: x = target, y = up, z = toe
function ironHead(loft, big){ const g = new THREE.Group(), s = new THREE.Shape(), k = big ? 1.08 : 1; s.moveTo(-.036, .003); s.quadraticCurveTo(0, -.004, .030 * k, .001); s.quadraticCurveTo(.043 * k, .006, .043 * k, .026); s.quadraticCurveTo(.042 * k, .050 * k, .030 * k, .053 * k); s.quadraticCurveTo(.014, .048, -.030, .027); s.quadraticCurveTo(-.040, .018, -.036, .003);
  const b = new THREE.ExtrudeGeometry(s, {depth: .006, bevelEnabled: true, bevelThickness: .0028, bevelSize: .0024, bevelSegments: 3, curveSegments: 14}); b.translate(0, 0, -.003); const p = b.attributes.position; for (let i = 0; i < p.count; i++){ const y = p.getY(i), z = p.getZ(i); if (z < 0) p.setZ(i, z - Math.max(0, .024 - y) * .40); } b.computeVertexNormals(); b.rotateY(Math.PI / 2);
  const t = new THREE.Group(), gr = mk(new THREE.PlaneGeometry(.052, .030), satin); gr.rotation.y = Math.PI / 2; gr.position.set(.0064, .024, .008); t.add(mk(b, metal), gr); t.rotation.z = loft; g.add(t); g.position.y = -.017; return g; }
function driverHead(){ const g = new THREE.Group(), b = new THREE.SphereGeometry(1, 40, 28), p = b.attributes.position; for (let i = 0; i < p.count; i++){ let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const back = Math.max(0, -x); y *= (y > 0 ? .033 : .025) * (1 - back * .30); z *= .060 * (1 - back * back * .22); x = x > .30 ? .30 * .058 + (x - .30) * .010 : x * .058 * (1 + back * .55); p.setXYZ(i, x, y, z); } b.computeVertexNormals();
  const f = mk(new THREE.CircleGeometry(1, 28), satin), st = mk(new THREE.TorusGeometry(.040, .0022, 6, 40, Math.PI), orange); f.scale.set(.040, .022, 1); f.rotation.y = Math.PI / 2; f.position.set(.0245, .001, 0); st.rotation.set(Math.PI / 2, 0, Math.PI / 2); st.scale.set(1.25, 1.05, 1); st.position.set(-.012, .018, 0); g.add(mk(b, dark), f, st); g.position.set(-.004, .012, .022); return g; }
function putterHead(){ const g = new THREE.Group(), s = new THREE.Shape(); s.moveTo(.012, -.052); s.lineTo(.012, .052); s.quadraticCurveTo(.004, .056, -.012, .050); s.quadraticCurveTo(-.060, .038, -.062, 0); s.quadraticCurveTo(-.060, -.038, -.012, -.050); s.quadraticCurveTo(.004, -.056, .012, -.052);
  const b = new THREE.ExtrudeGeometry(s, {depth: .018, bevelEnabled: true, bevelThickness: .003, bevelSize: .002, bevelSegments: 3, curveSegments: 16}); b.rotateX(-Math.PI / 2); const l = mk(new THREE.BoxGeometry(.058, .0012, .0035), white), f = mk(new THREE.BoxGeometry(.002, .018, .098), satin); l.position.set(-.024, .0216, 0); f.position.set(.0142, .010, 0); g.add(mk(b, dark), l, f); g.position.y = -.014; return g; }
function makeClub(kind, clip){ const g = new THREE.Group(), L = clip.L, wood = kind === 'wood', putt = kind === 'putt', cyl = (r0, r1, y0, y1, m, seg = 12) => { const q = mk(new THREE.CylinderGeometry(r1, r0, y1 - y0, seg), m); q.position.y = (y0 + y1) / 2; g.add(q); };
  cyl(.0098, .0132, -.165, .075, rubber, 14); cyl(.0134, .0120, .073, .080, rubber, 14); cyl(.0099, .0099, -.171, -.165, putt ? orange : white); cyl(wood ? .0044 : .0048, wood ? .0078 : .0074, -L + (wood ? .03 : .035), -.170, wood ? dark : metal); cyl(.0068, .0062, -L + .012, -L + .055, wood ? dark : metal); if (wood) cyl(.0072, .0072, -L + .055, -L + .068, orange);
  const h = new THREE.Group(), m = clip.M; h.add(wood ? driverHead() : putt ? putterHead() : ironHead(kind === 'wedge' ? .92 : .54, kind === 'wedge')); h.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1).invert()); h.position.y = -L; g.add(h); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.quaternion.set(...clip.club.slice(0, 4)); g.position.set(...clip.club.slice(4)); return g; }

const SKINS = [[1, 1, 1], [.80, .74, .70], [1.05, 1.02, 1], [.50, .42, .37], [.30, .235, .20], [.92, .90, .86]], qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), v3 = new THREE.Vector3(), UPX = new THREE.Vector3(1, 0, 0), UPY = new THREE.Vector3(0, 1, 0), ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function makeGolfer(o = {}){   // {shirt, trim, pattern, pants, hat, face: 'bdb' | 'plain', seed}
  const k = o.face === 'bdb' ? 'b' : 'a', M = models[k], root = new THREE.Group(), BN = M.head.bones, bones = BN.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; }), bind = BN.map(b => new THREE.Vector3(b[2], b[3], b[4]));
  BN.forEach(([, p], i) => { if (p >= 0){ bones[p].add(bones[i]); bones[i].position.copy(bind[i]).sub(bind[p]); } else { root.add(bones[i]); bones[i].position.copy(bind[i]); } });
  const ix = Object.fromEntries(BN.map((b, i) => [b[0], i])), B = n => bones[ix[n]], sk = new THREE.Skeleton(bones, bind.map(b => new THREE.Matrix4().makeTranslation(-b.x, -b.y, -b.z))), s = M.head.sc * 65535, bm = new THREE.Matrix4().makeScale(s, s, s).setPosition(...M.head.lo);
  const tone = k === 'b' ? [1, 1, 1] : SKINS[(o.seed || 0) % 6], tints = [new THREE.Vector3(1, 1, 1), lin(o.shirt || '#ff8a2b').multiplyScalar(.86), lin(o.pants || '#d8cdb8').multiplyScalar(.9), lin(o.hat || o.shirt || '#ff8a2b').multiplyScalar(.86), new THREE.Vector3(...tone), new THREE.Vector3(1, 1, 1), lin(o.trim || '#ffffff').multiplyScalar(.84)], ck = new THREE.Vector4(0, 0, 0, 0), mats = [bodyMaterial(M, tints, false, ck, new THREE.Vector2(o.pattern || 0, M.head.cloth.chest)), bodyMaterial(M, tints, true), new THREE.MeshBasicMaterial({colorWrite: false, depthWrite: false}), depthMaterial(M, ck)];
  const add = (g, m) => { const q = new THREE.SkinnedMesh(g, m); q.bind(sk, bm); q.frustumCulled = false; root.add(q); return q; }, body = add(M.body, mats[0]), hair = add(M.hair, mats[1]), ghost = add(M.low, mats[2]); body.receiveShadow = hair.receiveShadow = true; hair.renderOrder = 2; ghost.castShadow = true; ghost.customDepthMaterial = mats[3];    // a lighter copy casts the shadow
  if (M.head.lens_v){ const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.head.lens_v.flat().map((x, i) => x - bind[ix.head].getComponent(i % 3)), 3)); g.setIndex(M.head.lens_f.flat()); g.computeVertexNormals(); const lm = M_(0xffffff, .04, {transparent: true, opacity: .13, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide}), q = mk(g, lm); mats.push(lm); q.renderOrder = 3; B('head').add(q); }
  const clubs = {}; const kw = new Float32Array(M.keys.length + 1), kq = new Float32Array(M.keys.length + 1); let kt = null, clip = null, clipName = '', st = {mode: 'address', t: 0, u: 0, power: 1, down: 0}, mood = null, moodT = 0, clock = (o.seed || 0) * 1.7, blend = 1, pump = 0, slump = 0;
  function club(kind){ const n = {driver: 'wood', wood: 'wood', iron: 'iron', wedge: 'wedge', putter: 'putt'}[kind] || 'iron'; if (n === clipName) return; clipName = n; clip = M.clips[n]; if (!clubs[n]) B('hand.L').add(clubs[n] = makeClub(n, clip)); for (const [q, g] of Object.entries(clubs)) g.visible = q === n; kt = n === 'putt' ? null : M.keys.map(([a, b, f]) => clip.ev[a] + (clip.ev[b] - clip.ev[a]) * f); M.fing.forEach((b, i) => bones[b].quaternion.set(...[0, 1, 2, 3].map(j => clip.f[i * 4 + j] / 32767))); }
  function pose(t, w = 1){ const c = clip, T = c.t, n = c.n, q = c.q; t = Math.max(0, Math.min(T[n - 1], t)); let i = 0, hi = n - 1; while (hi - i > 1){ const m = (i + hi) >> 1; if (T[m] <= t) i = m; else hi = m; } const f = (t - T[i]) / Math.max(1e-5, T[i + 1] - T[i]), Bn = M.bodyBones, a = i * Bn.length * 4, b = a + Bn.length * 4;
    for (let j = 0; j < Bn.length; j++){ const x = a + j * 4, y = b + j * 4; qa.set(q[x] / 32767, q[x + 1] / 32767, q[x + 2] / 32767, q[x + 3] / 32767); qb.set(q[y] / 32767, q[y + 1] / 32767, q[y + 2] / 32767, q[y + 3] / 32767); qa.slerp(qb, f); const bn = bones[Bn[j]]; if (w >= 1) bn.quaternion.copy(qa); else bn.quaternion.slerp(qa, w); }
    const r = c.r, L = j => r[i * 3 + j] + (r[i * 3 + 3 + j] - r[i * 3 + j]) * f; v3.set(L(0), L(1), L(2)); if (w >= 1) bones[0].position.copy(v3); else bones[0].position.lerp(v3, w);
    // which two shirt shapes to blend
    kq.fill(0); if (kt){ let j = 0; while (j < kt.length && t > kt[j]) j++; if (j >= kt.length) kq[kt.length] = 1; else { const a = j ? kt[j - 1] : 0, f2 = (t - a) / Math.max(1e-4, kt[j] - a); kq[j] = 1 - f2; kq[j + 1] = f2; } }
    let a1 = 0, b1 = 0; for (let j = 0; j < kw.length; j++){ kw[j] += (kq[j] - kw[j]) * Math.min(1, w); if (!j) continue; if (kw[j] > (a1 ? kw[a1] : 0)){ b1 = a1; a1 = j; } else if (kw[j] > (b1 ? kw[b1] : 0)) b1 = j; } ck.set(Math.max(0, a1 - 1), a1 ? kw[a1] : 0, Math.max(0, b1 - 1), b1 ? kw[b1] : 0); }
  const spin = (n, ax, a) => { qa.setFromAxisAngle(ax, a); B(n).quaternion.multiply(qa); }, E = () => clip.ev, top = () => E().P4, hit = () => E().P7, backT = u => .14 + (top() - .14) * Math.min(1.04, u);
  function aimBone(n, child, dir, w){ const b = B(n); b.parent.updateWorldMatrix(true, false); const pq = b.parent.getWorldQuaternion(new THREE.Quaternion()), rq = root.getWorldQuaternion(new THREE.Quaternion()), d = dir.clone().normalize().applyQuaternion(rq).applyQuaternion(pq.invert()); qb.setFromUnitVectors(bind[ix[child]].clone().sub(bind[ix[n]]).normalize(), d); b.quaternion.slerp(qb, w); }
  club('iron');
  return {root, club, get mood(){ return mood; }, get swinging(){ return st.mode === 'through'; },
    place(x, y, z, aim, ground){ const a = aim - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), b = clip.ball, X = x - (c * b[0] + s * b[2]), Z = z - (-s * b[0] + c * b[2]); root.position.set(X, ground ? ground(X, Z) * .65 + y * .35 : y, Z); root.rotation.y = a; },
    address(){ if (st.mode !== 'address'){ st = {mode: 'address', t: 0, u: 0, power: 1, down: 0}; blend = 0; } mood = null; },
    back(u){ if (st.mode !== 'back'){ st.mode = 'back'; blend = 0; mood = null; } st.u = u; }, down(d, power){ st.mode = 'down'; st.down = Math.max(0, Math.min(1, d)); st.power = power; }, strike(power){ st.mode = 'through'; st.power = power; st.t = 0; mood = null; }, react(m){ mood = m; moodT = 0; },
    update(dt){ clock += dt; blend = Math.min(1, blend + dt * 5); const putt = clipName === 'putt';
      if (st.mode === 'address'){ const w = Math.max(0, Math.sin(clock * .55) - .55) * 2.2; pose(.02 + .10 * w * (.5 - .5 * Math.cos(clock * 3.2)), blend < 1 ? 1 - Math.exp(-dt * 9) : 1); }
      else if (st.mode === 'back') pose(backT(st.u), blend < 1 ? 1 - Math.exp(-dt * 22) : 1);
      else if (st.mode === 'down'){ const p = Math.min(1, st.power), q = st.down ** 1.7, d0 = top() + (hit() - top()) * (1 - p) * .55; pose(backT(st.power)); if (q > 0) pose(d0 + (hit() - .012 - d0) * q, ease(0, .22, q)); }
      else { st.t += dt; const p = Math.min(1, .35 + st.power * .65), stop = putt ? E().P9 : E().P8 + ((E().rest || E().P10) - E().P8) * ease(.35, .9, p), t = hit() + st.t * (putt ? .9 : 1); pose(t < stop ? t : stop + (1 - Math.exp(-(t - stop) * 1.6)) * .10); }
      const br = Math.sin(clock * 1.7) * .008; spin('chest', UPX, -br); spin('neck', UPX, br); if (mood) moodT += dt; pump += ((mood === 'cheer' ? 1 : 0) - pump) * (1 - Math.exp(-dt * 7)); slump += ((mood === 'sulk' ? 1 : 0) - slump) * (1 - Math.exp(-dt * 3.2));
      if (pump > .01){ const w = pump, b = Math.max(0, Math.sin(moodT * 8.5)) * Math.exp(-moodT * .9); aimBone('arm.R', 'fore.R', v3.set(-.55, .10 + .35 * b, .80), w); aimBone('fore.R', 'hand.R', v3.set(.10, .97, .20 - .2 * b), w); spin('chest', UPX, -.10 * w); spin('head', UPX, -.12 * w); if (st.mode !== 'through' || putt){ const e = w * (putt ? 1 : .8); spin('spine1', UPX, -.20 * e); spin('spine2', UPX, -.20 * e); spin('chest', UPX, -.06 * e); spin('neck', UPX, -.22 * e); spin('head', UPX, -.08 * e); } }     // straightens up from the stance
      if (slump > .01){ const w = slump; spin('spine2', UPX, .16 * w); spin('chest', UPX, .12 * w); spin('neck', UPX, .28 * w); spin('head', UPX, .22 * w); spin('head', UPY, Math.sin(moodT * 4.2) * .16 * w * Math.exp(-moodT * .55)); } },
    lod(d, near = 15){ const g = d > near ? M.low : M.body; if (body.geometry !== g) body.geometry = g; hair.visible = d < 70; },
    dispose(){ for (const m of mats) m.dispose(); for (const g of Object.values(clubs)) g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); sk.dispose(); }};
}
