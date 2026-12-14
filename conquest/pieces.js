/* World Command's small army: original, stylised tabletop counters. */

import * as T from '../chess/vendor/three.module.min.js';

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

  return geometryCache;
}

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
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

function checkedSeat(seat) {
  if (!Number.isInteger(seat) || seat < 0 || seat > 2) throw new RangeError('createPiece(seat): seat must be 0, 1 or 2');
  return seat;
}

/** Create one centred, upright troop counter for a seat. */
export function createPiece(seat) {
  checkedSeat(seat);
  const geometry = makeGeometry();
  const group = new T.Group();
  group.userData = { seat };
  const enamel = materialCache.enamel[seat];
  addPedestal(group, enamel, geometry);
  infantry(group, enamel, geometry);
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
      const piece = createPiece(seat);
      scene.add(piece);
      renderer.render(scene, camera);
      row.push(await canvasDataUrl(canvas));
      scene.remove(piece);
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

/** Render the three transparent troop portraits once, sharing one renderer. */
export function pieceAtlas() {
  if (!atlasPromise) atlasPromise = renderAtlas();
  return atlasPromise;
}
