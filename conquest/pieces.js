/* World Command's small army: original, stylised tabletop counters. */

import * as T from '../chess/vendor/three.module.min.js';

const VALUES = [1, 5, 10];
const COLORS = ['#238aff', '#ef4747', '#ffad22'];
const GOLD = '#f1c35b';

const materialCache = {
  enamel: COLORS.map(color => new T.MeshPhysicalMaterial({
    color,
    roughness: .34,
    metalness: .08,
    clearcoat: .48,
    clearcoatRoughness: .2
  })),
  gold: new T.MeshPhysicalMaterial({
    color: GOLD,
    roughness: .24,
    metalness: .88,
    clearcoat: .22,
    clearcoatRoughness: .16
  })
};

const geometryCache = {};
let atlasPromise = null;

function lathe(points, segments = 32) {
  return new T.LatheGeometry(points.map(([radius, y]) => new T.Vector2(radius, y)), segments);
}

function starGeometry() {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + i * Math.PI / 5;
    const radius = i % 2 ? .072 : .16;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geometry = new T.ExtrudeGeometry(shape, { depth: .034, bevelEnabled: true, bevelSegments: 1, bevelSize: .006, bevelThickness: .006 });
  geometry.translate(0, 0, -.017);
  return geometry;
}

function makeGeometry() {
  if (geometryCache.base) return geometryCache;
  geometryCache.base = lathe([
    [0, 0], [.46, 0], [.56, .025], [.59, .075], [.57, .145], [.51, .19], [.42, .21], [0, .21]
  ]);
  geometryCache.rim = new T.TorusGeometry(.535, .026, 8, 32);
  geometryCache.lowerRim = new T.TorusGeometry(.535, .023, 8, 32);
  geometryCache.body = lathe([
    [0, 0], [.32, .035], [.39, .12], [.36, .21], [.27, .29], [.22, .64], [.25, .72], [.33, .81], [.31, .91], [.23, .98], [0, .99]
  ]);
  geometryCache.head = new T.SphereGeometry(1, 16, 12);
  geometryCache.dome = new T.SphereGeometry(1, 16, 10);
  geometryCache.helmetRim = new T.TorusGeometry(.27, .028, 8, 24);
  geometryCache.crest = new T.ConeGeometry(.065, .16, 8);
  geometryCache.button = new T.SphereGeometry(.048, 12, 8);

  geometryCache.neck = new T.TubeGeometry(new T.CatmullRomCurve3([
    new T.Vector3(0, .21, -.08), new T.Vector3(0, .5, -.15),
    new T.Vector3(0, .83, -.2), new T.Vector3(0, 1.12, -.08),
    new T.Vector3(0, 1.34, .15)
  ]), 24, .255, 12, false);
  geometryCache.horseHead = new T.SphereGeometry(1, 18, 14);
  geometryCache.horseMuzzle = new T.SphereGeometry(1, 16, 10);
  geometryCache.ear = new T.ConeGeometry(.105, .34, 5);
  geometryCache.mane = new T.ConeGeometry(.14, .42, 5);
  geometryCache.eye = new T.SphereGeometry(.038, 10, 8);
  geometryCache.bridle = new T.TorusGeometry(.165, .018, 8, 24);
  geometryCache.bridleBand = new T.TorusGeometry(.18, .012, 8, 24);

  geometryCache.cannonBody = new T.SphereGeometry(1, 18, 12);
  geometryCache.barrel = new T.CylinderGeometry(.175, .13, .76, 20, 1);
  geometryCache.cannonMuzzle = new T.TorusGeometry(.145, .022, 8, 24);
  geometryCache.wheel = new T.CylinderGeometry(.3, .3, .12, 24);
  geometryCache.wheelRim = new T.TorusGeometry(.244, .034, 8, 24);
  geometryCache.wheelHub = new T.CylinderGeometry(.072, .072, .135, 16);
  geometryCache.star = starGeometry();
  return geometryCache;
}

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  return object;
}

function instanced(geometry, material, transforms) {
  const object = new T.InstancedMesh(geometry, material, transforms.length);
  const matrix = new T.Matrix4();
  for (let i = 0; i < transforms.length; i++) {
    const item = transforms[i];
    matrix.compose(item.position, item.quaternion || new T.Quaternion(), item.scale || new T.Vector3(1, 1, 1));
    object.setMatrixAt(i, matrix);
  }
  object.instanceMatrix.needsUpdate = true;
  object.castShadow = true;
  object.receiveShadow = true;
  return object;
}

function addPedestal(group, enamel, geometry) {
  group.add(mesh(geometry.base, enamel));
  const lower = mesh(geometry.lowerRim, materialCache.gold, 0, .026, 0);
  lower.rotation.x = Math.PI / 2;
  group.add(lower);
  const upper = mesh(geometry.rim, materialCache.gold, 0, .18, 0);
  upper.rotation.x = Math.PI / 2;
  group.add(upper);
}

function infantry(group, enamel, geometry) {
  const body = mesh(geometry.body, enamel, 0, .21, 0);
  group.add(body);

  const face = mesh(geometry.head, enamel, 0, 1.27, .015);
  face.scale.set(.235, .255, .225);
  group.add(face);

  const dome = mesh(geometry.dome, enamel, 0, 1.48, -.005);
  dome.scale.set(.3, .18, .28);
  group.add(dome);
  const brim = mesh(geometry.helmetRim, materialCache.gold, 0, 1.39, 0);
  brim.rotation.x = Math.PI / 2;
  group.add(brim);
  group.add(mesh(geometry.crest, materialCache.gold, 0, 1.65, -.01));
  group.add(mesh(geometry.button, materialCache.gold, 0, .76, .3));
}

function horse(group, enamel, geometry) {
  const figure = new T.Group();
  // Turn the sculpt a little across the guide camera so the mane and nose
  // keep a legible chess-knight profile at icon size.
  figure.rotation.y = -.72;
  group.add(figure);

  const neck = mesh(geometry.neck, enamel);
  figure.add(neck);

  const head = mesh(geometry.horseHead, enamel, 0, 1.36, .2);
  head.scale.set(.275, .35, .39);
  head.rotation.x = -.24;
  figure.add(head);
  const muzzle = mesh(geometry.horseMuzzle, enamel, 0, 1.22, .5);
  muzzle.scale.set(.18, .145, .27);
  muzzle.rotation.x = -.16;
  figure.add(muzzle);

  const leftEar = mesh(geometry.ear, enamel, -.13, 1.66, .18);
  leftEar.rotation.z = -.1;
  leftEar.rotation.x = -.1;
  const rightEar = mesh(geometry.ear, enamel, .13, 1.66, .18);
  rightEar.rotation.z = .1;
  rightEar.rotation.x = -.1;
  figure.add(leftEar, rightEar);

  const maneTransforms = [];
  for (let i = 0; i < 6; i++) {
    const y = .47 + i * .18;
    maneTransforms.push({
      position: new T.Vector3(0, y, -.34 + i * .035),
      quaternion: new T.Quaternion().setFromEuler(new T.Euler(-.78, 0, i % 2 ? .1 : -.1)),
      scale: new T.Vector3(.92 - i * .045, 1.02, .72)
    });
  }
  figure.add(instanced(geometry.mane, enamel, maneTransforms));

  const eye = mesh(geometry.eye, materialCache.gold, .2, 1.41, .5);
  figure.add(eye);
  const bridle = mesh(geometry.bridle, materialCache.gold, 0, 1.23, .72);
  figure.add(bridle);
  const bridleBand = mesh(geometry.bridleBand, materialCache.gold, 0, 1.39, .48);
  bridleBand.rotation.x = Math.PI / 2;
  figure.add(bridleBand);
}

function cannon(group, enamel, geometry) {
  const figure = new T.Group();
  // A slight opposite yaw gives the carriage a clear toy-cannon side view
  // while keeping the star readable from the guide camera.
  figure.rotation.y = -.52;
  group.add(figure);

  const body = mesh(geometry.cannonBody, enamel, 0, .76, .02);
  body.scale.set(.39, .4, .37);
  figure.add(body);

  const barrelAngle = Math.PI / 2 - .42;
  const barrel = mesh(geometry.barrel, enamel, 0, 1.14, .2);
  barrel.rotation.x = barrelAngle;
  figure.add(barrel);
  figure.add(mesh(geometry.cannonMuzzle, materialCache.gold, 0, 1.14 + Math.sin(.42) * .38, .2 + Math.cos(.42) * .38));

  const wheelTransforms = [-.46, .46].map(x => ({
    position: new T.Vector3(x, .48, .015),
    quaternion: new T.Quaternion().setFromEuler(new T.Euler(0, 0, Math.PI / 2)),
    scale: new T.Vector3(1, 1, 1)
  }));
  figure.add(instanced(geometry.wheel, enamel, wheelTransforms));

  const rimTransforms = [-.527, .527].map(x => ({
    position: new T.Vector3(x, .48, .015),
    quaternion: new T.Quaternion().setFromEuler(new T.Euler(0, Math.PI / 2, 0)),
    scale: new T.Vector3(1, 1, 1)
  }));
  figure.add(instanced(geometry.wheelRim, materialCache.gold, rimTransforms));
  const hubTransforms = [-.535, .535].map(x => ({
    position: new T.Vector3(x, .48, .015),
    quaternion: new T.Quaternion().setFromEuler(new T.Euler(0, 0, Math.PI / 2)),
    scale: new T.Vector3(1, 1, 1)
  }));
  figure.add(instanced(geometry.wheelHub, materialCache.gold, hubTransforms));

  figure.add(mesh(geometry.star, materialCache.gold, 0, .76, .388));
  const sideStar = mesh(geometry.star, materialCache.gold, .382, .76, .02);
  sideStar.rotation.y = Math.PI / 2;
  figure.add(sideStar);
}

function checkedValue(value) {
  if (!VALUES.includes(value)) throw new RangeError('createPiece(value, seat): value must be 1, 5 or 10');
  return value;
}

function checkedSeat(seat) {
  if (!Number.isInteger(seat) || seat < 0 || seat > 2) throw new RangeError('createPiece(value, seat): seat must be 0, 1 or 2');
  return seat;
}

/** Create one centred, upright army counter. */
export function createPiece(value, seat) {
  checkedValue(value);
  checkedSeat(seat);
  const geometry = makeGeometry();
  const group = new T.Group();
  group.userData = { value, seat };
  const enamel = materialCache.enamel[seat];
  addPedestal(group, enamel, geometry);
  if (value === 1) infantry(group, enamel, geometry);
  else if (value === 5) horse(group, enamel, geometry);
  else cannon(group, enamel, geometry);
  return group;
}

function atlasCanvas(width, height) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  throw new Error('pieceAtlas() needs a canvas-capable browser');
}

async function canvasDataUrl(canvas) {
  if (typeof canvas.toDataURL === 'function') return canvas.toDataURL('image/png');
  if (typeof canvas.convertToBlob !== 'function' || typeof FileReader === 'undefined') throw new Error('pieceAtlas() needs PNG canvas export');
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Could not read atlas image'));
    reader.readAsDataURL(blob);
  });
}

async function renderAtlas() {
  const width = 240;
  const height = 220;
  const canvas = atlasCanvas(width, height);
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xfff4dc, 0x263b69, 1.8));
    const key = new T.DirectionalLight(0xfff0d2, 2.9);
    key.position.set(-3.5, 6, 4.5);
    scene.add(key);
    const fill = new T.DirectionalLight(0x9fc8ff, .72);
    fill.position.set(4, 2.5, -4);
    scene.add(fill);

    const camera = new T.PerspectiveCamera(27, width / height, .1, 30);
    camera.position.set(1.75, 1.52, 4.8);
    camera.lookAt(0, .84, 0);

    const atlas = [];
    for (let seat = 0; seat < 3; seat++) {
      const row = [];
      for (const value of VALUES) {
        const piece = createPiece(value, seat);
        scene.add(piece);
        renderer.render(scene, camera);
        row.push(await canvasDataUrl(canvas));
        scene.remove(piece);
      }
      atlas.push(row);
    }
    return atlas;
  } finally {
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss?.();
    }
  }
}

/** Render the nine transparent counter portraits once, sharing one renderer. */
export function pieceAtlas() {
  if (!atlasPromise) atlasPromise = renderAtlas();
  return atlasPromise;
}
