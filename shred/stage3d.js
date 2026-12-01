/* BDB Shred in 3D: a rosewood neck with frets, strings and inlays scrolling toward you, gems that sit on the strings,
   flames and sparks on every hit, and the stage behind it (BDB on the big screen, amps, a light truss and moving beams).
   Built for built-in graphics: no shadows, no post-processing, glow is done with additive sprites, and the picture
   drops its resolution on its own if frames get slow. */
import * as THREE from '../chess/vendor/three.module.min.js';

const COLORS = [0x4ade80, 0xff5a4a, 0xffd84a, 0x4aa8ff, 0xff9a3a];
const LANE_W = 1.45, L = 30;             // lane width, and how far up the neck a note starts (in world units)

function canvasTex(w, h, draw){
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowTex(){
  return canvasTex(128, 128, (x, w) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
}
function woodTex(){
  const t = canvasTex(256, 1024, (x, w, h) => {
    x.fillStyle = '#2b1610'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++){                     // long grain lines
      const xx = Math.random() * w, a = .04 + Math.random() * .1;
      x.strokeStyle = Math.random() < .5 ? `rgba(0,0,0,${a})` : `rgba(140,70,40,${a})`; x.lineWidth = .5 + Math.random() * 2.5;
      x.beginPath(); x.moveTo(xx, 0); for (let y = 0; y <= h; y += 64) x.lineTo(xx + Math.sin(y * .01 + i) * 4, y); x.stroke();
    }
    const v = x.createLinearGradient(0, 0, w, 0); v.addColorStop(0, 'rgba(0,0,0,.55)'); v.addColorStop(.12, 'rgba(0,0,0,0)'); v.addColorStop(.88, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
    x.fillStyle = v; x.fillRect(0, 0, w, h);
  });
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function beamTex(){
  return canvasTex(64, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const s = x.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(0,0,0,1)'); s.addColorStop(.5, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,1)'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = s; x.fillRect(0, 0, w, h); });
}
function screenTex(face){
  const t = canvasTex(1024, 576, (x, w, h) => {
    x.fillStyle = '#05060c'; x.fillRect(0, 0, w, h);
    if (face && face.naturalWidth){ const s = Math.max(w / face.naturalWidth, h / face.naturalHeight) * 1.05, fw = face.naturalWidth * s, fh = face.naturalHeight * s; x.drawImage(face, (w - fw) / 2, (h - fh) * .3, fw, fh); }
    const g = x.createLinearGradient(0, h * .62, 0, h); g.addColorStop(0, 'rgba(5,6,12,0)'); g.addColorStop(1, 'rgba(5,6,12,.92)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.font = '400 64px "Bowlby One", Impact, sans-serif'; x.textAlign = 'center'; x.lineWidth = 10; x.strokeStyle = '#120a2a'; x.strokeText('BDB & THE LANYARDS', w / 2, h - 44);
    const tg = x.createLinearGradient(0, h - 100, 0, h - 40); tg.addColorStop(0, '#fff3c4'); tg.addColorStop(1, '#ff9a2e'); x.fillStyle = tg; x.fillText('BDB & THE LANYARDS', w / 2, h - 44);
    x.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < h; y += 4) x.fillRect(0, y, w, 1.6);       // LED rows
  });
  return t;
}
function grilleTex(){
  return canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#141018'; x.fillRect(0, 0, w, h); x.fillStyle = '#25202c'; for (let y = 4; y < h; y += 8) for (let xx = 4; xx < w; xx += 8) { x.beginPath(); x.arc(xx + (y % 16 ? 4 : 0), y, 2.2, 0, Math.PI * 2); x.fill(); } x.strokeStyle = '#3a3340'; x.lineWidth = 10; x.strokeRect(0, 0, w, h); });
}
function labelTex(ch, col){
  return canvasTex(128, 128, (x, w) => { x.font = '400 92px "Bowlby One", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 12; x.strokeStyle = 'rgba(8,6,20,.9)'; x.strokeText(ch, w / 2, w / 2 + 6); x.fillStyle = col; x.fillText(ch, w / 2, w / 2 + 6); });
}
function starShape(r1, r2){
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++){ const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? r2 : r1; const p = [Math.cos(a) * r, Math.sin(a) * r]; i ? s.lineTo(...p) : s.moveTo(...p); } s.closePath(); return s;
}

export function createStage(canvas, faceImg){
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  let pr = Math.min(window.devicePixelRatio || 1, 1.5); renderer.setPixelRatio(pr);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07041a); scene.fog = new THREE.Fog(0x07041a, 26, 74);
  const camera = new THREE.PerspectiveCamera(54, 1, .1, 220);
  const GLOW = glowTex();

  /* ---------- lights ---------- */
  scene.add(new THREE.HemisphereLight(0x9aa8ff, 0x140a24, .9));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(3, 12, 8); scene.add(key);
  const stageL = new THREE.PointLight(0xff3d7f, 30, 40, 1.6); stageL.position.set(-10, 6, -34); scene.add(stageL);
  const stageR = new THREE.PointLight(0x3da8ff, 30, 40, 1.6); stageR.position.set(10, 6, -34); scene.add(stageR);

  /* ---------- the stage behind the neck ---------- */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({color:0x0c0818, roughness:.4, metalness:.3}));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -.9, -40); scene.add(floor);
  const riser = new THREE.Mesh(new THREE.BoxGeometry(46, 1.6, 14), new THREE.MeshStandardMaterial({color:0x17112a, roughness:.6}));
  riser.position.set(0, -.1, -44); scene.add(riser);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(46, .12, .12), new THREE.MeshBasicMaterial({color:0xff9a2e})); edge.position.set(0, .72, -37); scene.add(edge);
  // the big screen
  let screenMat = new THREE.MeshBasicMaterial({map:screenTex(faceImg), fog:false, toneMapped:false});
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(22, 12.4), screenMat); screen.position.set(0, 10.5, -52); scene.add(screen);
  const frameMat = new THREE.MeshBasicMaterial({color:0xff9a2e, fog:false, toneMapped:false});
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(23, 13.4), frameMat); frame.position.set(0, 10.5, -52.05); scene.add(frame);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(26, 15.5), new THREE.MeshBasicMaterial({color:0x05030c, fog:false})); back.position.set(0, 10.5, -52.1); scene.add(back);
  const redrawScreen = () => { const t = screenTex(faceImg); screenMat.map.dispose(); screenMat.map = t; screenMat.needsUpdate = true; };
  if (faceImg && !faceImg.complete) faceImg.addEventListener('load', redrawScreen);
  if (document.fonts) document.fonts.ready.then(redrawScreen).catch(() => {});
  // amp stacks
  const grille = grilleTex(), ampMat = new THREE.MeshStandardMaterial({map:grille, roughness:.8}), capMat = new THREE.MeshStandardMaterial({color:0x2a2430, roughness:.5});
  for (const sx of [-1, 1]) for (let k = 0; k < 2; k++){
    const g = new THREE.Group(), a1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.2, 2.6), [capMat, capMat, capMat, capMat, ampMat, capMat]), a2 = a1.clone(); a2.position.y = 4.25;
    const head = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.6, 2.4), capMat); head.position.y = 7.2;
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(3.2, .25, .05), new THREE.MeshBasicMaterial({color:0xff4a3a})); lamp.position.set(0, 7.2, 1.21);
    g.add(a1, a2, head, lamp); g.position.set(sx * (13 + k * 4.6), 2.8, -40 - k * 1.5); scene.add(g);
  }
  // drum kit on the riser
  const drumMat = new THREE.MeshStandardMaterial({color:0xb8202a, roughness:.35, metalness:.4}), headMat = new THREE.MeshStandardMaterial({color:0xe8e2d6, roughness:.6}), chrome = new THREE.MeshStandardMaterial({color:0xcfd6e0, metalness:.9, roughness:.25});
  const kit = new THREE.Group();
  const bass = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 1.4, 28), [drumMat, headMat, headMat]); bass.rotation.x = Math.PI / 2; bass.position.set(0, 1.5, 0); kit.add(bass);
  for (const [x, y, r] of [[-1.6, 2.6, .7], [1.6, 2.6, .7], [-2.6, 1.6, .8], [2.7, 1.5, .9]]){ const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .7, 22), [drumMat, headMat, headMat]); d.position.set(x, y, .3); d.rotation.x = .5; kit.add(d); }
  const cymbals = [];
  for (const [x, y] of [[-3.4, 4.2], [3.6, 4.4]]){ const c = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, .05, 26), new THREE.MeshStandardMaterial({color:0xd9b24a, metalness:.9, roughness:.25})); c.position.set(x, y, 0); c.rotation.x = .35; kit.add(c); cymbals.push(c);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, y, 6), chrome); st.position.set(x, y / 2, 0); kit.add(st); }
  kit.position.set(0, .7, -46); scene.add(kit);
  // truss and moving beams
  const truss = new THREE.Mesh(new THREE.BoxGeometry(60, .7, .7), new THREE.MeshStandardMaterial({color:0x3a3a48, metalness:.8, roughness:.4})); truss.position.set(0, 17.5, -40); scene.add(truss);
  const BT = beamTex(), beams = [], beamCols = [0xff3d7f, 0x3da8ff, 0xffd23f, 0x7cff6b, 0xc77dff, 0xff9a2e];
  for (let i = 0; i < 6; i++){
    const piv = new THREE.Group(); piv.position.set(-22 + i * 8.8, 17.1, -40);
    const can = new THREE.Mesh(new THREE.CylinderGeometry(.5, .7, 1.2, 12), new THREE.MeshStandardMaterial({color:0x111116, metalness:.6})); piv.add(can);
    const m = new THREE.MeshBasicMaterial({map:BT, color:beamCols[i], transparent:true, opacity:.25, blending:THREE.AdditiveBlending, depthWrite:false, fog:false, side:THREE.DoubleSide, toneMapped:false});
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(.4, 4.5, 26, 24, 1, true), m); cone.position.y = -13; piv.add(cone);
    const lens = new THREE.Sprite(new THREE.SpriteMaterial({map:GLOW, color:beamCols[i], blending:THREE.AdditiveBlending, depthWrite:false, fog:false, toneMapped:false})); lens.scale.set(3, 3, 1); lens.position.y = -.7; piv.add(lens);
    scene.add(piv); beams.push({piv, m, lens, base:beamCols[i], ph:i * 1.3});
  }
  // haze
  const hazes = [];
  for (let i = 0; i < 7; i++){ const s = new THREE.Sprite(new THREE.SpriteMaterial({map:GLOW, color:0x6a4aa8, transparent:true, opacity:.07, blending:THREE.AdditiveBlending, depthWrite:false, fog:false})); s.scale.set(26, 12, 1); s.position.set(-24 + i * 8, 4 + (i % 3) * 3, -36 - (i % 2) * 6); scene.add(s); hazes.push(s); }

  /* ---------- the neck ---------- */
  const neck = new THREE.Group(); scene.add(neck);
  const wood = woodTex(); wood.repeat.set(1, 6);
  const neckMat = new THREE.MeshStandardMaterial({map:wood, roughness:.75, metalness:0});
  const railMat = new THREE.MeshStandardMaterial({color:0x2a2030, emissive:0xc9a24a, emissiveIntensity:.8, metalness:.7, roughness:.35});
  const fretMat = new THREE.MeshStandardMaterial({color:0xd8dde6, metalness:1, roughness:.25, emissive:0x222630});
  const barMat = new THREE.MeshStandardMaterial({color:0xffffff, metalness:.8, roughness:.2, emissive:0x8890a8, emissiveIntensity:.6});
  const stringMat = new THREE.MeshStandardMaterial({color:0xe6e9ef, metalness:1, roughness:.3, emissive:0x30343c});
  const pearl = new THREE.MeshStandardMaterial({color:0xf3efe6, roughness:.25, metalness:.2, emissive:0x2a2a30});
  let lanes = 5, W = 0, board, railL, railR, strike, strings = [], buttons = [], frets = [], inlays = [];
  function buildNeck(n){
    lanes = n; W = n * LANE_W + .6;
    neck.clear(); strings = []; buttons = []; frets = []; inlays = [];
    board = new THREE.Mesh(new THREE.PlaneGeometry(W, 62), neckMat); board.rotation.x = -Math.PI / 2; board.position.set(0, 0, -28); neck.add(board);
    const under = new THREE.Mesh(new THREE.BoxGeometry(W + .3, .5, 62), new THREE.MeshStandardMaterial({color:0x120a08})); under.position.set(0, -.27, -28); neck.add(under);
    railL = new THREE.Mesh(new THREE.BoxGeometry(.16, .18, 62), railMat); railL.position.set(-W / 2 - .08, .04, -28); neck.add(railL);
    railR = railL.clone(); railR.position.x = W / 2 + .08; neck.add(railR);
    for (let l = 0; l < n; l++){
      const s = new THREE.Mesh(new THREE.CylinderGeometry(.022 + (n - l) * .004, .022 + (n - l) * .004, 62, 6), stringMat); s.rotation.x = Math.PI / 2; s.position.set(laneX(l), .08, -28); neck.add(s); strings.push({m:s, amp:0});
    }
    for (let i = 0; i < 16; i++){ const f = new THREE.Mesh(new THREE.BoxGeometry(W, .07, .09), fretMat); f.position.y = .04; f.visible = false; neck.add(f); frets.push(f); }
    for (let i = 0; i < 4; i++){ const d = new THREE.Mesh(new THREE.CircleGeometry(.2, 20), pearl); d.rotation.x = -Math.PI / 2; d.position.y = .012; d.visible = false; neck.add(d); inlays.push(d); }
    strike = new THREE.Mesh(new THREE.BoxGeometry(W + .2, .05, .1), new THREE.MeshBasicMaterial({color:0xfff6dd, toneMapped:false})); strike.position.set(0, .1, 0); neck.add(strike);
    // the buttons you play at the bottom of the neck
    for (let l = 0; l < n; l++){
      const g = new THREE.Group(); g.position.set(laneX(l), .06, 0);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.5, .56, .14, 36), new THREE.MeshStandardMaterial({color:0x0c0a14, metalness:.4, roughness:.4}));
      const ringM = new THREE.MeshStandardMaterial({color:COLORS[l], emissive:COLORS[l], emissiveIntensity:.35, metalness:.3, roughness:.3});
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.42, .075, 10, 40), ringM); ring.rotation.x = Math.PI / 2; ring.position.y = .09;
      const coreM = new THREE.MeshBasicMaterial({color:COLORS[l], transparent:true, opacity:0, toneMapped:false});
      const core = new THREE.Mesh(new THREE.CylinderGeometry(.33, .33, .05, 30), coreM); core.position.y = .1;
      const lab = new THREE.Sprite(new THREE.SpriteMaterial({map:labelTex('ASDFG'[l], '#' + COLORS[l].toString(16).padStart(6, '0')), depthTest:false, toneMapped:false}));
      lab.scale.set(.42, .42, 1); lab.position.set(0, .05, .95); lab.renderOrder = 5;
      const flame = new THREE.Sprite(new THREE.SpriteMaterial({map:GLOW, color:COLORS[l], blending:THREE.AdditiveBlending, depthWrite:false, transparent:true, opacity:0, toneMapped:false}));
      flame.position.y = .7; flame.renderOrder = 6;
      const flash = new THREE.Sprite(new THREE.SpriteMaterial({map:GLOW, color:0xffffff, blending:THREE.AdditiveBlending, depthWrite:false, transparent:true, opacity:0, toneMapped:false}));
      flash.position.y = .5; flash.renderOrder = 6;
      g.add(base, ring, core, lab, flame, flash); neck.add(g);
      buttons.push({g, ringM, coreM, flame, flash, life:0, perfect:false, missT:0});
    }
    if (document.fonts) document.fonts.ready.then(() => buttons.forEach((b, l) => { const lab = b.g.children[3]; lab.material.map.dispose(); lab.material.map = labelTex('ASDFG'[l], '#' + COLORS[l].toString(16).padStart(6, '0')); lab.material.needsUpdate = true; })).catch(() => {});
    gems.forEach(g => neck.add(g.g)); tails.forEach(t => neck.add(t)); neck.add(sparks);
  }
  const laneX = l => (l - (lanes - 1) / 2) * LANE_W;

  /* ---------- gems and tails, pooled ---------- */
  const gemBaseG = new THREE.CylinderGeometry(.46, .5, .16, 32), gemCapG = new THREE.CylinderGeometry(.34, .42, .12, 32), gemTopG = new THREE.CylinderGeometry(.12, .18, .03, 24);
  const starG = new THREE.ExtrudeGeometry(starShape(.3, .13), {depth:.05, bevelEnabled:false}); starG.rotateX(-Math.PI / 2);
  const silver = new THREE.MeshStandardMaterial({color:0xe9eef6, metalness:.75, roughness:.25});
  const capMats = COLORS.map(c => new THREE.MeshStandardMaterial({color:c, emissive:c, emissiveIntensity:.7, roughness:.3, metalness:.1}));
  const topMat = new THREE.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:.28});
  const spMat = new THREE.MeshStandardMaterial({color:0x8fe6ff, emissive:0x4fc8ff, emissiveIntensity:.9, roughness:.25});
  const starMat = new THREE.MeshStandardMaterial({color:0xffffff, emissive:0x7fdcff, emissiveIntensity:.8, roughness:.2});
  const greyMat = new THREE.MeshStandardMaterial({color:0x4a4a58, roughness:.6});
  const gems = [];
  for (let i = 0; i < 64; i++){
    const g = new THREE.Group(), base = new THREE.Mesh(gemBaseG, silver), cap = new THREE.Mesh(gemCapG, capMats[0]), top = new THREE.Mesh(gemTopG, topMat), star = new THREE.Mesh(starG, starMat);
    cap.position.y = .13; top.position.y = .2; star.position.y = .23; g.add(base, cap, top, star); g.visible = false; gems.push({g, cap, star});
  }
  const tailG = new THREE.BoxGeometry(1, 1, 1);
  const tailMats = COLORS.map(c => new THREE.MeshBasicMaterial({color:c, transparent:true, opacity:.8, toneMapped:false}));
  const tailHeld = COLORS.map(c => new THREE.MeshBasicMaterial({color:new THREE.Color(c).lerp(new THREE.Color(0xffffff), .35), toneMapped:false}));
  const tailSp = new THREE.MeshBasicMaterial({color:0x8fe6ff, transparent:true, opacity:.85, toneMapped:false}), tailGrey = new THREE.MeshBasicMaterial({color:0x4a4a58, transparent:true, opacity:.6});
  const tails = []; for (let i = 0; i < 32; i++){ const t = new THREE.Mesh(tailG, tailMats[0]); t.visible = false; tails.push(t); }

  /* ---------- sparks ---------- */
  const MAXP = 600, pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3), pLife = new Float32Array(MAXP);
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const sparks = new THREE.Points(pGeo, new THREE.PointsMaterial({size:.16, map:GLOW, vertexColors:true, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, toneMapped:false}));
  sparks.frustumCulled = false; sparks.renderOrder = 7;
  let pNext = 0; const tmpC = new THREE.Color();
  function emit(x, n, col, speed = 1){
    tmpC.set(col);
    for (let k = 0; k < n; k++){
      const i = pNext++ % MAXP, a = Math.random() * Math.PI * 2, r = Math.random() * .35;
      pPos[i * 3] = x + Math.cos(a) * r; pPos[i * 3 + 1] = .25; pPos[i * 3 + 2] = Math.sin(a) * r * .5;
      pVel[i * 3] = Math.cos(a) * (1 + Math.random() * 2) * speed; pVel[i * 3 + 1] = (3 + Math.random() * 5) * speed; pVel[i * 3 + 2] = (Math.random() - .3) * 2 * speed;
      const w = Math.random() < .35 ? 1 : 0; pCol[i * 3] = tmpC.r + (1 - tmpC.r) * w; pCol[i * 3 + 1] = tmpC.g + (1 - tmpC.g) * w; pCol[i * 3 + 2] = tmpC.b + (1 - tmpC.b) * w;
      pLife[i] = .5 + Math.random() * .45;
    }
  }

  buildNeck(5);

  /* ---------- sizing and speed guard ---------- */
  function resize(){
    const r = canvas.parentElement.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setSize(w, h, false); camera.aspect = w / h;
    const back = camera.aspect < 1.25 ? (1.25 - camera.aspect) * 7 : 0;
    camera.position.set(0, 6.7 + back * .4, 8.3 + back); camera.lookAt(0, 1.1, -11.5); camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas.parentElement); resize();
  let slow = 0, lastT = performance.now();

  /* ---------- per frame ---------- */
  const railCols = {1:0xc9a24a, 2:0xff8a2b, 3:0x4ade80, 4:0xc77dff};
  return {
    setLanes(n){ if (n !== lanes) buildNeck(n); },
    hit(lane, perfect){ const b = buttons[lane]; if (!b) return; b.life = 1; b.perfect = perfect; strings[lane] && (strings[lane].amp = 1); emit(laneX(lane), perfect ? 22 : 14, COLORS[lane]); },
    miss(lane){ const b = buttons[lane]; if (b) b.missT = 1; },
    render(f){
      const pn = performance.now(), dt = Math.min(.05, (pn - lastT) / 1000); lastT = pn;
      // drop the resolution if frames are slow for a while
      if (dt > .024) slow += dt; else slow = Math.max(0, slow - dt * .5);
      if (slow > 1.5 && pr > .75){ pr = Math.max(.75, pr - .25); renderer.setPixelRatio(pr); resize(); slow = 0; }
      const t = f.t, look = f.look, beat = f.spb ? Math.max(0, t) / f.spb : pn / 500, pulse = Math.pow(1 - ((beat % 1) + 1) % 1, 3);
      const sp = f.spOn, zOf = tt => -(tt - t) / look * L;
      // neck scroll, frets and inlays
      wood.offset.y = (t * L / look) / (62 / 6);
      if (f.spb){
        const B0 = f.beat0 || 0, b0 = Math.ceil((t - look * .25 - B0) / f.spb), b1 = Math.floor((t + look * 1.1 - B0) / f.spb); let fi = 0, ii = 0;
        for (let b = b0; b <= b1 && fi < frets.length; b++){
          const z = zOf(B0 + b * f.spb); if (z > 3 || z < -L * 1.08) continue;
          const fr = frets[fi++]; fr.visible = true; fr.position.z = z; fr.material = b % 4 === 0 ? barMat : fretMat; fr.scale.set(1, b % 4 === 0 ? 1.4 : 1, 1);
          if (b % 4 === 2 && ii < inlays.length){ const d = inlays[ii++]; d.visible = true; d.position.set(0, .012, zOf(B0 + (b + .5) * f.spb)); }
        }
        for (; fi < frets.length; fi++) frets[fi].visible = false;
        for (; ii < inlays.length; ii++) inlays[ii].visible = false;
      } else { frets.forEach(x => x.visible = false); inlays.forEach(x => x.visible = false); }
      // rails show the multiplier (gold, orange, green, purple) or star power (blue)
      const rc = sp ? 0x7fdcff : railCols[Math.min(4, f.mult || 1)] || 0xc9a24a;
      railMat.emissive.setHex(rc); railMat.emissiveIntensity = (sp ? 1.6 : .8) + pulse * .6;
      // notes
      let gi = 0, ti = 0;
      const notes = f.notes || [];
      for (let i = 0; i < notes.length; i++){
        const n = notes[i];
        if (n.t - t > look * 1.05) break;
        if (n.t + n.len < t - .5) continue;
        const zh = zOf(n.t), ze = zOf(n.t + n.len), held = f.held && f.held.has(n);
        for (const l of n.lanes){
          if (l >= lanes) continue;
          if (n.len > 0 && ti < tails.length && !(n.hit && !held)){
            const a = n.hit ? 0 : zh, b = Math.max(ze, -L * 1.05);
            if (a > b){
              const tl = tails[ti++]; tl.visible = true;
              tl.material = n.miss ? tailGrey : sp ? tailSp : held ? tailHeld[l] : tailMats[l];
              const wob = held ? Math.sin(pn / 28 + l) * .05 : 0;
              tl.scale.set(held ? .3 : .22, .05, a - b); tl.position.set(laneX(l) + wob, .1, (a + b) / 2);
            }
          }
          if (n.hit || zh > 1.5 || gi >= gems.length) continue;
          const g = gems[gi++]; g.g.visible = true; g.g.position.set(laneX(l), .1, zh);
          g.cap.material = n.miss ? greyMat : sp ? spMat : n.star ? starMat : capMats[l];
          g.star.visible = !!n.star && !n.miss;
          const s = n.miss ? 1 : 1.12; g.g.scale.set(s, s, s);
        }
      }
      for (; gi < gems.length; gi++) gems[gi].g.visible = false;
      for (; ti < tails.length; ti++) tails[ti].visible = false;
      // buttons, flames and strings
      for (let l = 0; l < buttons.length; l++){
        const b = buttons[l], down = f.lanesDown && f.lanesDown[l];
        b.g.position.y = down ? -.02 : .06;
        b.ringM.emissiveIntensity = down ? 1.6 : .35 + (b.missT > 0 ? 0 : 0);
        if (b.missT > 0){ b.missT = Math.max(0, b.missT - dt * 4); b.ringM.emissive.setHex(0xff2020); } else b.ringM.emissive.setHex(COLORS[l]);
        b.coreM.opacity = down ? .75 : 0;
        const holding = f.holdLanes && f.holdLanes[l];
        if (holding){ b.life = Math.max(b.life, .55 + Math.random() * .25); if (Math.random() < .6) emit(laneX(l), 1, COLORS[l], .6); strings[l] && (strings[l].amp = Math.max(strings[l].amp, .5)); }
        b.life = Math.max(0, b.life - dt * 4);
        const k = b.life;
        b.flame.material.opacity = k; b.flame.scale.set(1.3 + (1 - k) * .8, 1.9 + (1 - k) * 1.6, 1); b.flame.position.y = .7 + (1 - k) * .4;
        b.flame.material.color.setHex(sp ? 0x7fdcff : COLORS[l]);
        b.flash.material.opacity = k * (b.perfect ? .9 : .5); b.flash.scale.set(.9 + k * .8, .9 + k * .8, 1);
        const s = strings[l]; if (s){ s.amp = Math.max(0, s.amp - dt * 3); s.m.position.x = laneX(l) + Math.sin(pn / 9 + l) * .03 * s.amp; }
      }
      // sparks
      for (let i = 0; i < MAXP; i++){
        if (pLife[i] <= 0){ pPos[i * 3 + 1] = -50; continue; }
        pLife[i] -= dt; pVel[i * 3 + 1] -= 14 * dt;
        pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
      }
      pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
      // the stage: beams sweep, lights pulse with the beat, red when the crowd turns, blue in star power
      const mood = sp ? 0x7fdcff : f.rock !== undefined && f.rock < .3 ? 0xff2a2a : null;
      beams.forEach((bm, i) => {
        bm.piv.rotation.z = Math.sin(beat * .25 + bm.ph) * .55; bm.piv.rotation.x = .35 + Math.sin(beat * .17 + bm.ph * 2) * .25;
        const c = mood !== null ? mood : bm.base; bm.m.color.setHex(c); bm.lens.material.color.setHex(c);
        bm.m.opacity = .2 + pulse * .28 + (sp ? .15 : 0);
      });
      frameMat.color.setHex(mood !== null ? mood : 0xff9a2e); frameMat.color.multiplyScalar(.6 + pulse * .6);
      stageL.intensity = 18 + pulse * 40; stageR.intensity = 18 + pulse * 40;
      if (mood !== null){ stageL.color.setHex(mood); stageR.color.setHex(mood); } else { stageL.color.setHex(0xff3d7f); stageR.color.setHex(0x3da8ff); }
      cymbals.forEach((c, i) => { c.rotation.z = Math.sin(pn / 90 + i) * .06 * pulse; });
      hazes.forEach((h, i) => { h.position.x += Math.sin(pn / 4000 + i) * .004; h.material.opacity = .05 + pulse * .03; });
      screen.scale.setScalar(1 + pulse * .008);
      renderer.render(scene, camera);
    },
    get pixelRatio(){ return pr; }
  };
}
