/* Big-headed low-poly golfers. makeGolfer() returns a figure you can pose:
   g.swing = angle of the arms in the swing plane (0 address/impact, + backswing, - follow-through). He faces +z with the
   target on his left, which is his local +x (three.js is right-handed), so the backswing turns him toward -x.
   g.club(index) changes the club in his hands, g.react('cheer'|'sulk'|null). */
import * as THREE from 'three';

const SKINS = ['#f2c9a0', '#d9a273', '#a86f45', '#6b4428', '#f6d7b8'];
function faceTexture(skin, kind, img){
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const draw = () => {
    const x = c.getContext('2d');
    x.fillStyle = skin; x.fillRect(0, 0, 256, 256);
    if (kind === 'bdb' && img && img.complete && img.naturalWidth){
      const iw = img.naturalWidth, ih = img.naturalHeight, s = Math.min(iw, ih) * .78;
      x.save(); x.beginPath(); x.ellipse(128, 132, 92, 104, 0, 0, Math.PI * 2); x.clip();
      x.drawImage(img, (iw - s) / 2, ih * .08, s, s * 1.1, 34, 22, 188, 220); x.restore();
    } else {
      x.fillStyle = '#1d1d24';
      x.beginPath(); x.ellipse(96, 120, 11, 15, 0, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.ellipse(160, 120, 11, 15, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(99, 115, 4, 0, 7); x.fill(); x.beginPath(); x.arc(163, 115, 4, 0, 7); x.fill();
      x.strokeStyle = '#7a3b2a'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.arc(128, 150, 30, .25, Math.PI - .25); x.stroke();
      x.fillStyle = 'rgba(255,120,120,.35)'; x.beginPath(); x.arc(78, 160, 14, 0, 7); x.fill(); x.beginPath(); x.arc(178, 160, 14, 0, 7); x.fill();
    }
  };
  draw();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (kind === 'bdb' && img && !img.complete) img.addEventListener('load', () => { draw(); t.needsUpdate = true; }, {once: true});
  return t;
}

function clubMesh(kind){
  const g = new THREE.Group();
  const shaftLen = kind === 'wood' ? 1.08 : kind === 'putter' ? .86 : .96;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.008, .011, shaftLen, 6), new THREE.MeshStandardMaterial({color: 0xc9ced6, metalness: .8, roughness: .3}));
  shaft.position.y = -shaftLen / 2; g.add(shaft);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.014, .013, .22, 8), new THREE.MeshStandardMaterial({color: 0x1d1d24}));
  grip.position.y = -.08; g.add(grip);
  let head;
  if (kind === 'wood'){ head = new THREE.Mesh(new THREE.SphereGeometry(.065, 12, 8), new THREE.MeshStandardMaterial({color: 0x1d2440, metalness: .5, roughness: .3})); head.scale.set(1.5, .7, 1); head.position.set(.05, -shaftLen, .02); }
  else if (kind === 'putter'){ head = new THREE.Mesh(new THREE.BoxGeometry(.12, .035, .04), new THREE.MeshStandardMaterial({color: 0x9aa3ad, metalness: .8, roughness: .25})); head.position.set(.05, -shaftLen, 0); }
  else { head = new THREE.Mesh(new THREE.BoxGeometry(.09, .05, .015), new THREE.MeshStandardMaterial({color: 0xd5dae2, metalness: .85, roughness: .2})); head.position.set(.04, -shaftLen, .01); head.rotation.x = -.3; }
  g.add(head);
  g.userData.len = shaftLen;
  return g;
}

export function makeGolfer({shirt = '#ff8a2b', pants = '#2b2d42', skin, hat, face = 'plain', faceImg = null, seed = 0} = {}){
  skin = skin || SKINS[seed % SKINS.length];
  const root = new THREE.Group();
  const mat = c => new THREE.MeshStandardMaterial({color: c, roughness: .75, flatShading: true});
  const shirtM = mat(shirt), pantsM = mat(pants), skinM = mat(skin), shoeM = mat('#f4f4f4'), hatM = mat(hat || shirt);
  const hips = new THREE.Group(); hips.position.y = .86; root.add(hips);
  // legs
  const legs = [];
  for (const sx of [-1, 1]){
    const leg = new THREE.Group(); leg.position.set(sx * .12, 0, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(.075, .62, 3, 8), pantsM); thigh.position.y = -.42; thigh.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(.12, .08, .24), shoeM); shoe.position.set(0, -.82, .05); shoe.castShadow = true;
    leg.add(thigh, shoe); leg.rotation.z = sx * .09; hips.add(leg); legs.push(leg);
  }
  // torso, tilted toward the ball
  const torso = new THREE.Group(); hips.add(torso);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.18, .3, 4, 10), shirtM); body.position.y = .3; body.scale.z = .8; body.castShadow = true;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, .06, 10), mat('#1d1d24')); belt.position.y = .06; belt.scale.z = .8;
  torso.add(body, belt);
  const head = new THREE.Group(); head.position.y = .76; torso.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(.21, 16, 12), skinM); skull.castShadow = true;
  const ft = faceTexture(skin, face, faceImg);
  const facePlate = new THREE.Mesh(new THREE.SphereGeometry(.212, 20, 14, -Math.PI * .32, Math.PI * .64, Math.PI * .22, Math.PI * .56), new THREE.MeshStandardMaterial({map: ft, roughness: .8}));
  facePlate.rotation.y = Math.PI / 2;   // turn the slice of sphere so the face looks forward (+z)
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.222, 16, 8, 0, Math.PI * 2, 0, Math.PI * .42), hatM); cap.position.y = .02; cap.castShadow = true;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .02, 16, 1, false, -Math.PI / 2, Math.PI), hatM); brim.position.set(0, .07, .14); brim.scale.z = 1.1;
  head.add(skull, facePlate, cap, brim);
  // arms and club swing together around the chest
  const arms = new THREE.Group(); arms.position.y = .5; torso.add(arms);
  const armM = shirtM;
  const hands = new THREE.Group(); hands.position.set(0, -.56, .2); arms.add(hands);
  // arms: short sleeves, bare forearms, a white glove on the lead (left) hand
  const gloveM = mat('#f6f6f2');
  const seg = (a, b, r, m) => {
    const len = a.distanceTo(b), c = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(.01, len - r * 2), 3, 8), m);
    c.position.copy(a).add(b).multiplyScalar(.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize()); c.castShadow = true; return c;
  };
  for (const sx of [-1, 1]){
    const sh = new THREE.Vector3(sx * .2, 0, 0), hd = new THREE.Vector3(sx * .02, -.56, .2), el = sh.clone().lerp(hd, .45);
    arms.add(seg(sh, el, .066, armM), seg(el, hd, .05, skinM));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8), sx > 0 ? gloveM : skinM); hand.position.copy(hd); arms.add(hand);
  }
  // neck and collar
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, .12, 10), skinM); neck.position.y = .58; torso.add(neck);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(.1, .035, 6, 14), mat(shirt === '#f4f4f4' ? '#d9d9d9' : '#ffffff')); collar.rotation.x = Math.PI / 2; collar.position.y = .54; collar.scale.y = .9; torso.add(collar);
  const logo = new THREE.Mesh(new THREE.CircleGeometry(.035, 12), mat('#ffffff')); logo.position.set(-.09, .42, .142); torso.add(logo);
  const wrist = new THREE.Group(); hands.add(wrist);
  let clubObj = clubMesh('iron'); wrist.add(clubObj);

  const g = {
    root, torso, head, arms, wrist, swing: 0, putt: false, mood: null, moodT: 0, bob: Math.random() * 6,
    club(kind){
      wrist.remove(clubObj); clubObj.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      clubObj = clubMesh(kind); wrist.add(clubObj);
      clubObj.traverse(o => { if (o.isMesh) o.castShadow = true; });
    },
    react(m){ g.mood = m; g.moodT = 0; },
    // stand at the ball: feet beside it, facing it, target to his left
    place(x, y, z, aim, putt){
      g.putt = !!putt;
      const ax = Math.sin(aim), az = Math.cos(aim);
      const back = putt ? .62 : .78;
      // a right-hander stands on the left of the ball looking down the line, facing it, target on his left
      root.position.set(x + az * back, y, z - ax * back);
      root.rotation.y = Math.atan2(-az, ax);
    },
    update(dt){
      g.bob += dt; g.moodT += dt;
      const s = g.swing, putt = g.putt;
      // address posture
      const tilt = putt ? .5 : .38;
      torso.rotation.set(tilt, 0, 0);
      hips.position.y = putt ? .8 : .84;
      hips.rotation.y = 0;
      // turn: shoulders coil on the way back and unwind through
      const turn = putt ? s * .15 : (s > 0 ? Math.min(1.05, s * .45) : Math.max(-1.25, s * .55));
      torso.rotation.y = -turn; hips.rotation.y = -turn * .35;
      arms.rotation.set(0, 0, -s);
      // wrists hinge on the way up and release through the ball
      const hinge = putt ? 0 : s > 0 ? Math.min(1.5, s * .75) : Math.max(-1.2, s * .6);
      wrist.rotation.set(0, 0, -hinge);
      // keep the head on the ball
      head.rotation.set(-tilt * .4, turn * .8, 0);
      if (s < -1.2) head.rotation.y = turn * .3;   // look up to watch it fly
      if (g.mood === 'cheer'){
        const k = Math.min(1, g.moodT * 3);
        arms.rotation.set(0, 0, 2.6 * k); torso.rotation.x = tilt * (1 - k); head.rotation.set(-.3 * k, 0, 0);
        root.position.y += Math.abs(Math.sin(g.moodT * 10)) * .012 * k;
        if (g.moodT > 2.2) g.mood = null;
      } else if (g.mood === 'sulk'){
        const k = Math.min(1, g.moodT * 2);
        head.rotation.set(.5 * k, 0, 0); torso.rotation.x = tilt + .2 * k;
        if (g.moodT > 2) g.mood = null;
      } else if (s === 0 && !putt){
        torso.rotation.x += Math.sin(g.bob * 1.8) * .01;
      }
    },
    dispose(){ root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material){ if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); },
  };
  g.club('iron');
  return g;
}
