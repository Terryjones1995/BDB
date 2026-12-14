/* World Command dice: a small, deterministic 3D tabletop renderer. */

const THREE_URL = '../chess/vendor/three.module.min.js';
const COLORS = ['#267fff', '#ed4d46', '#ffbd2e'];
const PIP_LIGHT = '#f8fbff';
const PIP_DARK = '#10223d';
const ROLLS = [
  [[0, 0]],
  [[-1, -1], [1, 1]],
  [[-1, -1], [0, 0], [1, 1]],
  [[-1, -1], [-1, 1], [1, -1], [1, 1]],
  [[-1, -1], [-1, 1], [0, 0], [1, -1], [1, 1]],
  [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]]
];

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const easeOut = t => 1 - Math.pow(1 - t, 3);
const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const forced2D = () => {
  try { return typeof location !== 'undefined' && new URLSearchParams(location.search).get('2d') === '1'; }
  catch (e) { return false; }
};
const seatColor = seat => COLORS[clamp(Number.isInteger(seat) ? seat : 0, 0, 2)];

function normalizeRolls(rolls, max) {
  return Array.isArray(rolls) ? rolls.slice(0, max).map(value => clamp(Math.round(Number(value) || 1), 1, 6)) : [];
}

function normalizeShow(input) {
  const value = input || {};
  return {
    attack: normalizeRolls(value.attack, 3),
    defense: normalizeRolls(value.defense, 2),
    attacker: clamp(Number.isInteger(value.attacker) ? value.attacker : 0, 0, 2),
    defender: clamp(Number.isInteger(value.defender) ? value.defender : 0, 0, 2)
  };
}

function canUseWebGL() {
  if (forced2D() || typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    return !!(probe.getContext('webgl2', { alpha: true }) || probe.getContext('webgl', { alpha: true }));
  } catch (e) { return false; }
}

function createDice(canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') throw new TypeError('createDice(canvas) needs a canvas');

  let width = 440;
  let height = 78;
  let dpr = 1;
  let current = null;
  let animationFrame = 0;
  let active = null;
  let queued = null;
  let revision = 0;
  let initialized = false;
  let webgl = false;
  let THREE = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let shadowPlane = null;
  let shared = null;
  let resizeObserver = null;
  let resizeListener = null;

  canvas.style.background = 'transparent';

  const isPhone = () => typeof matchMedia === 'function' && matchMedia('(max-width: 520px)').matches;

  function setCanvasSize() {
    dpr = Math.min((typeof devicePixelRatio === 'number' && devicePixelRatio) || 1, 2);
    const phone = isPhone();
    const wantedWidth = phone ? 276 : 440;
    const wantedHeight = phone ? 58 : 78;
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round((rect.width || wantedWidth) * dpr));
    height = Math.max(1, Math.round((rect.height || wantedHeight) * dpr));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    if (renderer) {
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      updateCamera();
      render();
    } else if (current) draw2D(current, 1);
  }

  dpr = Math.min((typeof devicePixelRatio === 'number' && devicePixelRatio) || 1, 2);
  setCanvasSize();
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(setCanvasSize);
    resizeObserver.observe(canvas);
  } else if (typeof addEventListener === 'function') {
    resizeListener = setCanvasSize;
    addEventListener('resize', resizeListener, { passive: true });
  }

  function updateCamera() {
    if (!camera) return;
    const aspect = width / Math.max(1, height);
    const halfHeight = 1.38;
    const halfWidth = halfHeight * aspect;
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    camera.position.set(0, 12, 3.6);
    camera.lookAt(0, .78, 0);
  }

  function render() {
    if (renderer && scene && camera) renderer.render(scene, camera);
  }

  function hash(group, index, value) {
    return ((group + 1) * 37 + (index + 1) * 67 + value * 97) % 997 / 997;
  }

  function clearThree() {
    if (!scene) return;
    for (let i = scene.children.length - 1; i >= 0; i--) {
      const object = scene.children[i];
      if (object === shadowPlane || object.isLight) continue;
      scene.remove(object);
      disposeObject(object);
    }
  }

  function disposeObject(object) {
    object.traverse?.(child => {
      if (child.geometry && (!shared || (child.geometry !== shared.cubeGeometry && child.geometry !== shared.pipGeometry))) child.geometry.dispose();
      if (child.material) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach(material => material.dispose());
      }
    });
  }

  function clearAll() {
    revision++;
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    if (active) { active.resolve(); active = null; }
    if (queued) { clearTimeout(queued.timer); queued.resolve(); queued = null; }
    current = null;
    if (webgl) {
      clearThree();
      render();
    } else if (!useThree || initialized) {
      // Do not claim a 2D context while a WebGL renderer is still loading:
      // a canvas can only be owned by one context type for its lifetime.
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function roundedRect(ctx, x, y, size, radius) {
    const r = Math.min(radius, size / 4);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + size, y, x + size, y + size, r);
    ctx.arcTo(x + size, y + size, x, y + size, r);
    ctx.arcTo(x, y + size, x, y, r);
    ctx.arcTo(x, y, x + size, y, r);
    ctx.closePath();
  }

  function draw2DDie(ctx, x, y, size, value, color, tilt, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x + size / 2, y + size / 2);
    ctx.rotate(tilt);
    ctx.translate(-size / 2, -size / 2);
    ctx.shadowColor = 'rgba(1, 8, 19, .43)';
    ctx.shadowBlur = size * .18;
    ctx.shadowOffsetY = size * .12;
    roundedRect(ctx, 0, 0, size, size, size * .2);
    const gradient = ctx.createLinearGradient(0, 0, size, size);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(.08, color);
    gradient.addColorStop(.52, color);
    gradient.addColorStop(1, '#071936');
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1, size * .035);
    ctx.strokeStyle = 'rgba(255,255,255,.28)';
    ctx.stroke();
    const pipColor = color === COLORS[2] ? PIP_DARK : PIP_LIGHT;
    const pipRadius = size * .092;
    const spacing = size * .245;
    for (const [px, py] of ROLLS[value - 1]) {
      const cx = size / 2 + px * spacing;
      const cy = size / 2 + py * spacing;
      const pip = ctx.createRadialGradient(cx - pipRadius * .35, cy - pipRadius * .4, pipRadius * .15, cx, cy, pipRadius);
      pip.addColorStop(0, pipColor);
      pip.addColorStop(1, color === COLORS[2] ? '#020b19' : '#c5d6ee');
      ctx.fillStyle = pip;
      ctx.beginPath(); ctx.arc(cx, cy, pipRadius, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function draw2D(state, progress = 1) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cssWidth = canvas.clientWidth || (isPhone() ? 276 : 440);
    const cssHeight = canvas.clientHeight || (isPhone() ? 58 : 78);
    const scale = canvas.width / Math.max(1, cssWidth);
    ctx.save(); ctx.scale(scale, scale);
    const dieSize = isPhone() ? 29 : 38;
    const gap = isPhone() ? 5 : 7;
    const groups = [state.attack, state.defense];
    groups.forEach((rolls, group) => {
      const center = cssWidth * (group ? .75 : .25);
      const total = rolls.length * dieSize + Math.max(0, rolls.length - 1) * gap;
      rolls.forEach((value, index) => {
        const x = center - total / 2 + index * (dieSize + gap);
        const lift = (1 - progress) * (17 + 3 * ((index + group) % 2));
        const phase = hash(group, index, value);
        const y = (cssHeight - dieSize) / 2 + lift * (1 + .16 * Math.sin(phase * 12));
        const tilt = (1 - progress) * ((phase > .5 ? 1 : -1) * (.32 + phase * .35));
        draw2DDie(ctx, x, y, dieSize, value, seatColor(group ? state.defender : state.attacker), tilt, .98);
      });
    });
    ctx.restore();
  }

  function start2D(state, animate, resolve) {
    current = state;
    if (!animate || prefersReducedMotion()) {
      draw2D(state, 1); resolve(); return;
    }
    const started = performance.now();
    const duration = 560;
    const token = { resolve };
    active = token;
    const tick = now => {
      if (active !== token) return;
      const progress = clamp((now - started) / duration, 0, 1);
      draw2D(state, easeOut(progress));
      if (progress >= 1) { active = null; animationFrame = 0; resolve(); return; }
      animationFrame = requestAnimationFrame(tick);
    };
    draw2D(state, 0);
    animationFrame = requestAnimationFrame(tick);
  }

  function roundedCubeGeometry(THREE) {
    // Project the outer vertices onto the fillet of a smaller cube. All six
    // faces then share the exact same plane for their markings.
    const geometry = new THREE.BoxGeometry(1.44, 1.44, 1.44, 12, 12, 12);
    const {position, normal} = geometry.attributes;
    const point = new THREE.Vector3(), inner = new THREE.Vector3();
    for (let i=0; i<position.count; i++) {
      point.fromBufferAttribute(position,i);
      inner.copy(point).clampScalar(-.54,.54);
      point.sub(inner).normalize();
      normal.setXYZ(i,point.x,point.y,point.z);
      point.multiplyScalar(.18).add(inner);
      position.setXYZ(i,point.x,point.y,point.z);
    }
    return geometry;
  }

  const FACE_DEFS = [
    { value: 1, normal: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1] },
    { value: 6, normal: [0, -1, 0], u: [1, 0, 0], v: [0, 0, -1] },
    { value: 2, normal: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
    { value: 5, normal: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
    { value: 3, normal: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
    { value: 4, normal: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] }
  ];

  function targetQuaternion(value) {
    const face = FACE_DEFS.find(item => item.value === value) || FACE_DEFS[0];
    const u = new THREE.Vector3(...face.u);
    const n = new THREE.Vector3(...face.normal);
    const z = u.clone().cross(n).normalize();
    const basis = new THREE.Matrix4().makeBasis(u, n, z).transpose();
    return new THREE.Quaternion().setFromRotationMatrix(basis);
  }

  function addPips(die, pipMaterial) {
    const half = .723;
    const spacing = .342;
    for (const face of FACE_DEFS) {
      const normal = new THREE.Vector3(...face.normal);
      const u = new THREE.Vector3(...face.u);
      const v = new THREE.Vector3(...face.v);
      for (const [px, py] of ROLLS[face.value - 1]) {
        const position = normal.clone().multiplyScalar(half)
          .addScaledVector(u, px * spacing).addScaledVector(v, py * spacing);
        const pip = new THREE.Mesh(shared.pipGeometry, pipMaterial);
        pip.position.copy(position);
        pip.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
        die.add(pip);
      }
    }
  }

  function makeDie(value, color, x, index, group) {
    const die = new THREE.Group();
    const material = new THREE.MeshPhysicalMaterial({ color, roughness: .27, metalness: .08, clearcoat: .34, clearcoatRoughness: .2 });
    const body = new THREE.Mesh(shared.cubeGeometry, material);
    body.castShadow = body.receiveShadow = true;
    die.add(body);
    const pipMaterial = new THREE.MeshBasicMaterial({color:color === COLORS[2] ? PIP_DARK : PIP_LIGHT, toneMapped:false});
    addPips(die, pipMaterial);
    die.position.set(x, .78, 0);
    const phase = hash(group, index, value);
    die.userData = { value, final: targetQuaternion(value).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),.16*(index%2?1:-1))), start: new THREE.Quaternion().setFromEuler(new THREE.Euler(phase * 5, (phase * 9) % 5, (phase * 13) % 5)), phase, startX: x + (phase - .5) * .9, finalX: x, startZ: (phase - .5) * .5 };
    die.position.x = die.userData.startX;
    die.position.y += 2.15 + phase * .55;
    die.position.z = die.userData.startZ;
    die.quaternion.copy(die.userData.start);
    return die;
  }

  function startThree(state, animate, resolve) {
    clearThree();
    current = state;
    setCanvasSize();
    const halfWidth = (camera.right - camera.left) / 2;
    const dieSize = 1.44;
    const gap = .33;
    const groups = [state.attack, state.defense];
    const dice = [];
    groups.forEach((rolls, group) => {
      const center = (group ? .5 : -.5) * halfWidth;
      const total = rolls.length * dieSize + Math.max(0, rolls.length - 1) * gap;
      rolls.forEach((value, index) => {
        const x = center - total / 2 + dieSize / 2 + index * (dieSize + gap);
        const die = makeDie(value, seatColor(group ? state.defender : state.attacker), x, index, group);
        scene.add(die); dice.push(die);
      });
    });
    render();
    if (!animate || prefersReducedMotion()) {
      dice.forEach(die => { die.position.set(die.userData.finalX, .78, 0); die.quaternion.copy(die.userData.final); });
      render(); resolve(); return;
    }
    const started = performance.now();
    const duration = 760;
    const token = { resolve };
    active = token;
    const tick = now => {
      if (active !== token) return;
      const t = clamp((now - started) / duration, 0, 1);
      dice.forEach((die, index) => {
        const data = die.userData;
        const dieT = clamp((now - started - index * 18) / (duration - index * 18), 0, 1);
        const dieEase = easeOut(dieT);
        const bounce = Math.abs(Math.sin((dieT * 2.25 + data.phase) * Math.PI)) * Math.pow(1 - dieT, 1.8) * .58;
        // Keep the landing point exact while the approach retains a small lateral settle.
        die.position.x = data.startX + (data.finalX - data.startX) * dieEase;
        die.position.y = .78 + (2.15 + data.phase * .55) * (1 - dieEase) + bounce;
        die.position.z = data.startZ * (1 - dieEase) + Math.sin((dieT + data.phase) * 8) * (1 - dieT) * .12;
        die.quaternion.slerpQuaternions(data.start, data.final, dieEase);
        const tumble = (1 - dieT) * (1.8 + data.phase * 1.4);
        die.rotateX(tumble * .12);
        die.rotateZ(-tumble * .08);
      });
      render();
      if (t >= 1) {
        dice.forEach(die => { die.position.x = die.userData.finalX; die.position.y = .78; die.position.z = 0; die.quaternion.copy(die.userData.final); });
        render(); active = null; animationFrame = 0; resolve(); return;
      }
      animationFrame = requestAnimationFrame(tick);
    };
    animationFrame = requestAnimationFrame(tick);
  }

  function initThree(module) {
    try {
      THREE = module;
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(1);
      renderer.setClearColor(0x000000, 0);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      scene = new THREE.Scene();
      camera = new THREE.OrthographicCamera(-6, 6, 2.15, -2.15, .1, 40);
      updateCamera();
      scene.add(new THREE.HemisphereLight(0xb9d2ff, 0x0a1225, 1.7));
      const key = new THREE.DirectionalLight(0xfff2db, 3.4);
      key.position.set(-2.3, 9, -1.8); key.castShadow = true;
      Object.assign(key.shadow.camera,{left:-9,right:9,top:5,bottom:-5});
      key.shadow.camera.updateProjectionMatrix();
      key.shadow.mapSize.set(512, 512); key.shadow.bias = -.001; key.shadow.normalBias = .025;
      scene.add(key);
      const fill = new THREE.DirectionalLight(0x8bb9ff, 1.15); fill.position.set(5, 3, -5); scene.add(fill);
      shared = {
        cubeGeometry: roundedCubeGeometry(THREE),
        pipGeometry: new THREE.CircleGeometry(.122, 20)
      };
      shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), new THREE.ShadowMaterial({ color: 0x000814, opacity: .28 }));
      shadowPlane.rotation.x = -Math.PI / 2; shadowPlane.position.y = .08; shadowPlane.receiveShadow = true; scene.add(shadowPlane);
      webgl = initialized = true;
      setCanvasSize();
      render();
    } catch (error) {
      webgl = false; initialized = true;
      renderer = scene = camera = shadowPlane = shared = null;
    }
  }

  const useThree = canUseWebGL();
  const importPromise = useThree ? import(THREE_URL).then(initThree).catch(() => { initialized = true; }) : Promise.resolve().then(() => { initialized = true; });

  function show(result, animate = true) {
    const state = normalizeShow(result);
    revision++;
    const id = revision;
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    if (active) { active.resolve(); active = null; }
    if (queued) { clearTimeout(queued.timer); queued.resolve(); queued = null; }
    return new Promise(resolve => {
      const begin = () => {
        if (id !== revision) { resolve(); return; }
        if (webgl) startThree(state, animate, resolve);
        else start2D(state, animate, resolve);
      };
      if (initialized) begin();
      else {
        const pending = { resolve, begin, timer: 0 };
        queued = pending;
        // A fallback-only init must not hold the authoritative result hostage.
        if (!useThree) {
          pending.timer = setTimeout(() => {
            if (queued !== pending) return;
            queued = null;
            begin();
          }, 280);
        }
      }
    });
  }

  // Keep importPromise observed so a rejected dynamic import cannot become an unhandled rejection.
  importPromise.then(() => {
    if (queued) { const pending = queued; queued = null; clearTimeout(pending.timer); pending.begin(); }
  });

  return { show, clear: clearAll };
}

export { createDice };
export default createDice;
