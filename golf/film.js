/* The camera. The course is drawn in real light levels, then this turns it into a picture: glow round bright things,
   soft focus for close-ups, one film curve and grade for everything, a little sharpening and grain.
   On lighter settings the same curve runs inside each material instead and the rest is skipped. */
import * as THREE from 'three';

// light in, picture out (still linear). A film shoulder that lets highlights go pale instead of neon, then the look: contrast, colour, warm light against cool shade.
export const FILM = `
vec3 filmCurve(vec3 x){ vec3 a = x * x, b = a * a; return 15.5 * b * a - 40.14 * b * x + 31.96 * b - 6.868 * a * x + .4298 * a + .1191 * x - .00232; }
vec3 film(vec3 c){
  c = mat3(.842479062, .042328242, .042375655, .078433600, .878468636, .078433600, .079223745, .079166127, .879142974) * max(c, 0.);
  c = clamp((log2(max(c, 1e-7)) + 10.6) / 14.1, 0., 1.); c = filmCurve(c);
  float l = dot(c, vec3(.2126, .7152, .0722)); c = pow(max(c, 0.), vec3(1.12, 1.13, 1.15)); c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1.36);
  c += mix(vec3(-.006, .002, .012), vec3(.012, .005, -.014), smoothstep(.12, .75, l));
  c = mat3(1.196879005, -.052896852, -.052971636, -.098020881, 1.151903130, -.098043450, -.099029744, -.098961177, 1.151073673) * c;
  return pow(clamp(c, 0., 1.), vec3(2.2));
}`;
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', FILM + '\nvec3 CustomToneMapping( vec3 color ){ return film(color * toneMappingExposure); }');

const VS = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const mat = (uniforms, fragmentShader, o = {}) => new THREE.ShaderMaterial({uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...o});

export const OVERLAY = 1;      // things drawn on top of the picture, like the aim line: they keep their own colours
const over = {tSceneD: {value: null}, uSceneD: {value: new THREE.Vector3(1, 1, 0)}};
// put an object on top of the finished picture, still hidden by anything in front of it
export function overlay(o){
  o.traverse(q => {
    q.layers.set(OVERLAY); const m = q.material; if (!m || m.userData.over) return; m.userData.over = true;
    if (m.depthTest === false) return;
    m.onBeforeCompile = s => { Object.assign(s.uniforms, over); s.fragmentShader = s.fragmentShader.replace('void main()', 'uniform sampler2D tSceneD; uniform vec3 uSceneD;\nvoid main()').replace(/void main\(\)\s*{/, 'void main(){ if (uSceneD.z > .5 && texture2D(tSceneD, gl_FragCoord.xy * uSceneD.xy).r < gl_FragCoord.z - 2e-6) discard;'); };
    m.needsUpdate = true;
  });
  return o;
}

export function makeFilm(renderer){
  const gl = renderer.getContext(), able = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const cam = new THREE.Camera(), stage = new THREE.Scene(), quad = new THREE.Mesh(tri); quad.frustumCulled = false; stage.add(quad);
  const opt = {type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false};
  const q = {on: false, aa: 4, bloom: 5, dof: true, sharp: .35}, size = new THREE.Vector2(), LV = 6;
  let hdr = null, down = [], up = [], soft = [], key = '';

  const px = () => ({value: new THREE.Vector2()}), T = () => ({value: null});
  // glow: shrink the picture step by step, then add the blurred steps back together
  const mDown = mat({t: T(), px: px(), first: {value: 0}}, `varying vec2 vU; uniform sampler2D t; uniform vec2 px; uniform float first;
    vec3 s(vec2 o){ return min(texture2D(t, vU + o * px).rgb, vec3(24.)); } float w(vec3 c){ return first > .5 ? 1. / (1. + dot(c, vec3(.2126, .7152, .0722))) : 1.; }
    void main(){ vec3 a = s(vec2(-1.)), b = s(vec2(1., -1.)), c = s(vec2(-1., 1.)), d = s(vec2(1.)), e = s(vec2(-2., 0.)), f = s(vec2(2., 0.)), g = s(vec2(0., -2.)), h = s(vec2(0., 2.)), m = s(vec2(0.)), i = s(vec2(-2.)), j = s(vec2(2., -2.)), k = s(vec2(-2., 2.)), l = s(vec2(2.));
      vec3 A = (a + b + c + d) * .25, B = (i + g + e + m) * .25, C = (g + j + m + f) * .25, D = (e + m + k + h) * .25, E = (m + f + h + l) * .25; float wa = w(A) * .5, wb = w(B) * .125, wc = w(C) * .125, wd = w(D) * .125, we = w(E) * .125;
      gl_FragColor = vec4((A * wa + B * wb + C * wc + D * wd + E * we) / (wa + wb + wc + wd + we), 1.); }`);
  const mUp = mat({t: T(), s: T(), px: px(), k: {value: .6}}, `varying vec2 vU; uniform sampler2D t, s; uniform vec2 px; uniform float k;
    void main(){ vec3 c = texture2D(t, vU).rgb * 4.; for (int i = 0; i < 4; i++){ vec2 o = i == 0 ? vec2(1., 0.) : i == 1 ? vec2(-1., 0.) : i == 2 ? vec2(0., 1.) : vec2(0., -1.); c += texture2D(t, vU + o * px).rgb * 2.; vec2 d = i == 0 ? vec2(1.) : i == 1 ? vec2(-1., 1.) : i == 2 ? vec2(1., -1.) : vec2(-1.); c += texture2D(t, vU + d * px).rgb; }
      gl_FragColor = vec4(mix(texture2D(s, vU).rgb, c / 16., k), 1.); }`);
  // soft focus: how blurred each spot should be, then a disc of samples at half size
  const DEPTH = 'uniform sampler2D tD; uniform vec2 nf; uniform vec4 foc; float dist(vec2 u){ float z = texture2D(tD, u).r; return nf.x * nf.y / (nf.y - z * (nf.y - nf.x)); } float coc(float d){ float a = (d - foc.x) / d; return clamp(a * foc.y * (a < 0. ? foc.w : 1.), -1., 1.) * foc.z; }';
  const du = {tD: T(), nf: px(), foc: {value: new THREE.Vector4(5, 1, 0, 1)}};
  const mCoc = mat({t: T(), px: px(), ...du}, `varying vec2 vU; uniform sampler2D t; uniform vec2 px; ${DEPTH}
    void main(){ vec3 c = vec3(0.); float n = 0., far = 0., near = 0.; for (int i = 0; i < 4; i++){ vec2 u = vU + (i == 0 ? vec2(-.5) : i == 1 ? vec2(.5, -.5) : i == 2 ? vec2(-.5, .5) : vec2(.5)) * px; float k = coc(dist(u)); vec3 s = min(texture2D(t, u).rgb, vec3(12.)); float w = .05 + abs(k); c += s * w; n += w; far = max(far, k); near = min(near, k); } gl_FragColor = vec4(c / n, -near > far ? near : far); }`);
  const mDisc = mat({t: T(), px: px(), foc: du.foc}, `varying vec2 vU; uniform sampler2D t; uniform vec2 px; uniform vec4 foc;
    void main(){ vec4 m = texture2D(t, vU); vec3 c = m.rgb; float n = 1., R = 1., a = 0., nearA = 0.; for (int i = 1; i < 44; i++){ float r = sqrt(float(i) / 43.) * foc.z; a += 2.39996; vec2 o = vec2(cos(a), sin(a)) * r; vec4 s = texture2D(t, vU + o * px); float k = s.a > m.a ? clamp(abs(m.a), 0., abs(s.a)) : abs(s.a); if (s.a < 0.) k = abs(s.a); float w = smoothstep(r - .8, r + .8, k) * (1. + dot(s.rgb, vec3(.3)) * .6); c += s.rgb * w; n += w; if (s.a < 0.) nearA += smoothstep(r - .8, r + .8, -s.a); }
      gl_FragColor = vec4(c / n, max(smoothstep(.35, 1.4, abs(m.a)), clamp(nearA / 43. * 2.2, 0., 1.))); }`);
  // everything together
  const fu = {t: T(), tB: T(), tS: T(), px: px(), uExp: {value: 1}, uB: {value: .05}, uSoft: {value: 0}, uSharp: {value: .3}, uT: {value: 0}, uAsp: {value: 1.78}};
  const mOut = mat(fu, `varying vec2 vU; uniform sampler2D t, tB, tS; uniform vec2 px; uniform float uExp, uB, uSoft, uSharp, uT, uAsp; ${FILM}
    vec3 tap(vec2 o){ return texture2D(t, vU + o * px).rgb; } vec3 sq(vec3 c){ return c / (1. + c); } vec3 un(vec3 c){ return c / max(1. - c, .002); }
    void main(){ vec3 m = tap(vec2(0.)), c;
      if (uSharp > 0.){ vec3 s = sq(m), a = sq(tap(vec2(1., 0.))), b = sq(tap(vec2(-1., 0.))), d = sq(tap(vec2(0., 1.))), e = sq(tap(vec2(0., -1.))); vec3 lo = min(s, min(min(a, b), min(d, e))), hi = max(s, max(max(a, b), max(d, e))); float con = dot(hi - lo, vec3(.3, .6, .1)); float k = uSharp * (1. - smoothstep(.10, .45, con)); c = un(clamp(s + (s * 4. - a - b - d - e) * k * .25, lo, hi)); } else c = m;
      if (uSoft > 0.){ vec4 s = texture2D(tS, vU); c = mix(c, s.rgb, s.a); }
      c = mix(c, texture2D(tB, vU).rgb, uB); vec2 v = (vU - .5) * vec2(min(uAsp, 1.9), 1.); c *= uExp * (1. - .30 * smoothstep(.45, 1.15, length(v)));
      c = film(c); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
      float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uT, vec2(.06711056, .00583715)))) - .5; gl_FragColor = vec4(c + g * (1.1 / 255. + .010 * (1. - abs(dot(c, vec3(.333)) * 2. - 1.))), 1.); }`);
  const run = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(stage, cam); };

  function build(){
    renderer.getDrawingBufferSize(size); const w = Math.max(2, size.x), h = Math.max(2, size.y), k = [w, h, q.aa].join(); if (k === key) return; key = k;
    for (const r of [hdr, ...down, ...up, ...soft]) if (r){ if (r.depthTexture) r.depthTexture.dispose(); r.dispose(); }
    hdr = new THREE.WebGLRenderTarget(w, h, {...opt, depthBuffer: true, samples: q.aa}); hdr.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); down = []; up = [];
    let a = w, b = h; for (let i = 0; i < LV; i++){ a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); down.push(new THREE.WebGLRenderTarget(a, b, opt)); if (i < LV - 1) up.push(new THREE.WebGLRenderTarget(a, b, opt)); }
    soft = [0, 1].map(() => new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), opt));
  }
  return {
    able, q, focus: {at: 5, blur: 0, power: 1, near: 1}, get hdr(){ return hdr; },
    set(o){ Object.assign(q, o); q.on = q.on && able; if (!q.on && key){ for (const r of [hdr, ...down, ...up, ...soft]) if (r){ if (r.depthTexture) r.depthTexture.dispose(); r.dispose(); } hdr = null; down = []; up = []; soft = []; key = ''; } },
    render(scene, camera, time = 0){
      if (!q.on){ over.uSceneD.value.z = 0; camera.layers.enable(OVERLAY); renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
      build(); const auto = renderer.autoClear; camera.layers.disable(OVERLAY); renderer.setRenderTarget(hdr); renderer.render(scene, camera); renderer.autoClear = false;
      let src = hdr.texture, w = hdr.width, h = hdr.height;
      for (let i = 0; i < LV; i++){ mDown.uniforms.t.value = src; mDown.uniforms.px.value.set(1 / w, 1 / h); mDown.uniforms.first.value = i ? 0 : 1; run(mDown, down[i]); src = down[i].texture; w = down[i].width; h = down[i].height; }
      for (let i = LV - 2; i >= 0; i--){ const s = i === LV - 2 ? down[LV - 1] : up[i + 1]; mUp.uniforms.t.value = s.texture; mUp.uniforms.s.value = down[i].texture; mUp.uniforms.px.value.set(1 / s.width, 1 / s.height); mUp.uniforms.k.value = .58; run(mUp, up[i]); }
      const F = this.focus, blur = q.dof ? F.blur * hdr.height / 1080 : 0;
      if (blur > .3){ du.tD.value = hdr.depthTexture; du.nf.value.set(camera.near, camera.far); du.foc.value.set(F.at, F.power, blur / 2, F.near); const s = soft[0]; mCoc.uniforms.t.value = hdr.texture; mCoc.uniforms.px.value.set(1 / hdr.width, 1 / hdr.height); run(mCoc, soft[0]); mDisc.uniforms.t.value = s.texture; mDisc.uniforms.px.value.set(1 / s.width, 1 / s.height); run(mDisc, soft[1]); fu.tS.value = soft[1].texture; }
      fu.uSoft.value = blur > .3 ? 1 : 0; fu.t.value = hdr.texture; fu.tB.value = up[0].texture; fu.px.value.set(1 / hdr.width, 1 / hdr.height); fu.uExp.value = renderer.toneMappingExposure; fu.uSharp.value = q.sharp; fu.uT.value = Math.floor(time * 24) % 64; fu.uAsp.value = hdr.width / hdr.height; run(mOut, null);
      // the aim line and friends go on last, checked against the depth of the picture underneath
      over.tSceneD.value = hdr.depthTexture; over.uSceneD.value.set(1 / hdr.width, 1 / hdr.height, 1); const sh = renderer.shadowMap.autoUpdate, tm = renderer.toneMapping; renderer.shadowMap.autoUpdate = false; camera.layers.set(OVERLAY); renderer.clearDepth(); renderer.render(scene, camera); camera.layers.set(0); renderer.shadowMap.autoUpdate = sh; renderer.toneMapping = tm; renderer.autoClear = auto;
    },
  };
}
