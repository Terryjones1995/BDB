import * as T from '../chess/vendor/three.module.min.js';
import { coast, rng, TILT, teamColors } from './world.js';

// Each island is one mesh. The moving fleet and the items that change hands
// stay separate so a capture never needs to rebuild the landscape.
const tau = 2 * Math.PI;
const material = new T.MeshLambertMaterial({vertexColors: true, side: T.DoubleSide});
const color = new T.Color();
class Model {
  points = [];
  colors = [];
  tri(a, b, c, paint, shade = 1) {
    this.points.push(...a, ...b, ...c);
    const {r,g,b:blue} = color.set(paint).multiplyScalar(shade);
    for (let i=0; i<3; i++) this.colors.push(r,g,blue);
  }
  quad(a,b,c,d,paint,shade) {
    this.tri(a,b,c,paint,shade);
    this.tri(c,d,a,paint,shade);
  }
  join(lo, hi, paint) {
    for (let i=0; i<lo.length; i++) {
      const j = (i+1) % lo.length;
      this.quad(lo[i], hi[i], hi[j], lo[j], paint, .92 + (i*13%9)*.018);
    }
  }
  cap(rim, peak, paint) {
    rim.forEach((v,i) => this.tri(v, peak, rim[(i+1)%rim.length], paint, .95 + (i*7%5)*.022));
  }
  tower(x,y,z,r,top,h,paint,n=8,angle=0) {
    const ring = (a,b) => Array.from({length:n}, (_,i) => {
      const theta = i*tau/n + angle;
      return [x+a*Math.cos(theta), b, z+a*Math.sin(theta)];
    });
    const base = ring(r,y);
    if (!top) this.cap(base,[x,y+h,z],paint);
    else {
      const rim = ring(top,y+h);
      this.join(base,rim,paint);
      this.cap(rim,[x,y+h,z],paint);
    }
  }
  box(x,y,z,w,h,d,paint) {
    const ring = v => [[x-w/2,v,z-d/2],[x+w/2,v,z-d/2],[x+w/2,v,z+d/2],[x-w/2,v,z+d/2]];
    const rim = ring(y+h);
    this.join(ring(y),rim,paint);
    this.quad(...rim,paint);
  }
  mesh() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.points,3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors,3));
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo,material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

function palm(m,x,z,h,angle) {
  const dx = Math.cos(angle)*h*.21, dz = Math.sin(angle)*h*.21;
  const tip = [x+dx,.2+h,z+dz];
  let last;
  for (let i=0; i<=4; i++) {
    const t=i/4, r=h*(.06-.03*t);
    const ring = Array.from({length:5},(_,j) => [x+dx*t*t+Math.sin(j*tau/5)*r,.16+t*(h+.04),z+dz*t*t+Math.cos(j*tau/5)*r]);
    if (last) m.join(last,ring,i%2 ? '#99522d' : '#c27b3c');
    last=ring;
  }
  for (let i=0; i<8; i++) {
    const a = i*2.4 + angle;
    const leaf = (len,side,up) => [tip[0]+h*(len*Math.sin(a)+side*Math.cos(a)),tip[1]+h*up,tip[2]+h*(len*Math.cos(a)-side*Math.sin(a))];
    const high = i%2 ? .09 : 0;
    const left = leaf(.29,-.118,high+.05), right = leaf(.29,.118,high+.05);
    const mid = leaf(.32,0,high+.16), end = leaf(.56,0,high*3-.14);
    const paint = ['#318c46','#59bc36','#1ca556','#93cf35'][i%4];
    m.quad(tip,left,end,mid,paint);
    m.quad(tip,mid,end,right,paint,.78);
  }
}

function beacon(m) {
  const tier = (y,r,t,h,c) => m.tower(0,y,-.12,r,t,h,c,10);
  tier(.16,.256,.22,.12,'#62617a');
  tier(.28,.21,.161,.23,'#fff5d9');
  tier(.51,.161,.136,.15,'#fa4625');
  tier(.66,.136,.116,.16,'#fffbea');
  tier(.82,.185,.185,.06,'#563438');
  tier(.88,.12,.12,.18,'#ffce27');
  for (let n=0;n<6;n++) m.tower(.125*Math.cos(n*tau/6),.88,-.12+.125*Math.sin(n*tau/6),.013,.013,.17,'#442634',5);
  tier(1.06,.175,0,.16,'#f54b21');
  tier(1.2,.035,.014,.07,'#ffcd34');
}

function terrain(p,i) {
  const m = new Model(), random = rng(65+i*27);
  const outline = coast(i);
  const ring = (scale,y) => outline.map(([x,z])=>[x*scale,y,z*scale*p.depth]);
  const layers = [[1,-.045],[.99,.028,'#b0734e'],[.92,.075,'#edb662'],[.73,.107,'#ffdd86'],[.68,.163,'#82af39'],[.59,.19,'#9bce44']];
  for (let k=1;k<layers.length;k++) m.join(ring(...layers[k-1]),ring(...layers[k]),layers[k][2]);
  m.cap(ring(.59,.19),[0,.195,0],i%3 ? '#b5d948':'#97d43a');
  // A basalt outcrop, a ring of weathered rocks and a few little shrubs.
  const side = i%2 ? -1:1;
  if (!p.beacon && i%3!==1) {
    for (let j=0;j<3;j++) {
      const x=side*(.24-j*.13), z=-.2-j*.035, h=(j===1 ? .46:.27)+random()*.15;
      m.tower(x,.16,z,.25,.075,h,'#7a8587',5,.2*j);
      m.tower(x,.16+h,z,.08,0,.036,'#c5cea4',5,.2*j);
    }
  }
  for (let j=0;j<10;j++) {
    const [u,v] = outline[Math.floor(random()*outline.length)];
    const r = .04+random()*.086, d=j<5 ? .94 : .55;
    const h = j<5 ? .04 : .145;
    m.tower(u*d,h,v*d*p.depth,r,r*.56,r*(.65+random()),j<5?'#949385':j%2?'#389343':'#7bc024',6,random());
  }
  if (p.beacon) beacon(m);
  for (let j=0;j<(p.beacon?2:3);j++) {
    const x=(j===0 ? side : -side)*(j===2 ? .29 : .46);
    const z=(j===2 ? .07 : -.14-random()*.11)*p.depth;
    const size=.36+random()*.29;
    if (i%4===0) {
      m.tower(x,.16,z,.04,.035,size*.3,'#7a4020');
      for (let k=0;k<3;k++) m.tower(x,.22+size*k*.23,z,size*(.32-k*.055),0,size*.55,['#087e55','#199b50','#57b93e'][k],6);
    } else palm(m,x,z,size,j*2.1+i);
  }
  // Plank piers face outwards. Keep the foreground free for the count.
  if (!p.decor) for (let k=0;k<6;k++) {
    const x=(.52+k*.088)*side;
    m.box(x,.1,.27*p.depth,.08,.032,.18,k%2?'#b56a35':'#d68c46');
    if (k%2) for (const s of [-1,1]) m.tower(x,-.03,.27*p.depth+s*.078,.02,.02,.205,'#80472b',5);
  }
  return m.mesh();
}

function colors(p,i,owner) {
  const m = new Model(), paint = teamColors[owner], side = i%2?-1:1;
  const x=p.beacon?side*.315:0, z=p.beacon ? .04 : .015;
  m.tower(x,.18,z,.021,.018,.77,'#442738',6);
  m.tower(x,.94,z,.046,.027,.05,'#ffd633');
  const tip=x+side*.44;
  m.quad([x,.91,z],[x,.65,z],[x+side*.23,.6,z+.055],[x+side*.23,.86,z+.055],paint);
  m.quad([x+side*.23,.86,z+.055],[x+side*.23,.6,z+.055],[tip,.63,z],[tip,.89,z],paint,.78);
  m.tri([x+side*.06,.86,z+.024],[x+side*.06,.71,z+.024],[x+side*.17,.76,z+.05],'#fff6d4');
  if (!p.beacon) {
    for (const s of [-1,1]) {
      const cx= s*.157, cz=s*.055+.105;
      m.box(cx,.18,cz,.224,.173,.23,'#ffecb6');
      m.box(cx,.18,cz+.117,.065,.124,.012,'#663321');
      m.tower(cx,.347,cz,.205,.032,.169,paint,4,tau/8);
    }
  }
  return m.mesh();
}

function ship(owner) {
  const m=new Model(), paint=teamColors[owner];
  // Shallow wake and a contact shadow under the hull.
  for (const side of [-1,1]) {
    m.tri([-.44,.012,.18*side],[.37,.012,0],[-.3,.012,0],'#0a6582');
    m.tri([-.5,.016,.225*side],[.3,.016,.08*side],[-.28,.016,.22*side],'#c3f9ed');
  }
  const hull = (v,s) => [[-.37*s,v,-.13*s],[.18*s,v,-.14*s],[.46*s,v,0],[.18*s,v,.14*s],[-.37*s,v,.13*s]];
  m.join(hull(0,.72),hull(.18,1),'#7c3726');
  m.join(hull(.18,1),hull(.215,1.02),'#ffbf53');
  m.cap(hull(.215,1.02),[0,.22,0],'#aa6339');
  m.tower(-.04,.2,0,.022,.018,.68,'#582e20',6);
  m.quad([-.06,.8,0],[-.06,.28,0],[-.36,.26,.076],[-.26,.65,.046],'#fffbe3');
  m.tri([0,.75,0],[.02,.28,0],[.36,.32,.06],paint);
  m.tri([-.04,.88,0],[-.04,.77,0],[-.26,.84,.03],paint);
  return m.mesh();
}

export function makeScene(canvas) {
  const renderer = new T.WebGLRenderer({canvas,alpha:true, antialias:true, powerPreference:'low-power'});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.1,9000);
  const sun=new T.DirectionalLight('#fff4dd',2.12);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.bias=-.0003;
  sun.shadow.normalBias=.6;
  scene.add(new T.HemisphereLight('#fffaff','#c2e1f7',1.97),sun);
  const group=new T.Group();
  scene.add(group);
  let fleet=[], moored=[], flags=[], points=[], home=[], lastOwners=[];
  function place(mesh,p,s=1) {
    mesh.position.copy(p);
    mesh.scale.setScalar(p.size*s);
    group.add(mesh);
    return mesh;
  }
  function remove(mesh) {
    if (!mesh) return;
    group.remove(mesh);
    mesh.geometry.dispose();
  }
  function resize(w,h,sites) {
    for (const mesh of [...group.children]) remove(mesh);
    const d=Math.max(w,h)*1.06;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio,2100/d));
    renderer.setSize(w,h,false);
    Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2});
    camera.position.set(0,3000*TILT,3000*Math.sqrt(1-TILT*TILT));
    camera.lookAt(0,0,0);
    camera.updateProjectionMatrix();
    sun.position.set(-.48*d,d,.34*d);
    Object.assign(sun.shadow.camera,{left:-d*.68,right:d*.68,bottom:-d*.68,top:d*.68,near:1,far:2.5*d});
    sun.shadow.camera.updateProjectionMatrix();
    points=sites;
    home=sites.map(p=>({x:p.x-w/2,y:0,z:(p.y-h/2)/TILT,size:p.size}));
    sites.forEach((p,i)=>place(terrain(p,i),home[i]));
    fleet=teamColors.map((_,i)=>{const boat=place(ship(i),home[0]);boat.castShadow=false;return boat;});
    // The three starting harbors have a little cutter at anchor. In
    // portrait, use the open water behind the outermost row instead.
    moored=[w<h?0:3,2,18].map((id,owner)=>{
      const side=owner===0?-1:1;
      const port=home[id];
      const boat=place(ship(owner),port,.86);
      boat.position.x+=side*port.size*1.62;
      boat.position.z+=port.size*.4;
      boat.rotation.y=(side===1?Math.PI:0)+.31;
      boat.castShadow=false;
      return boat;
    });
    flags=[]; lastOwners=[];
    renderer.shadowMap.needsUpdate=true;
  }
  function draw(state,travel) {
    state.islands.forEach(({owner},i)=>{
      if (lastOwners[i]===owner) return;
      remove(flags[i]);
      flags[i]=owner<0 ? null:place(colors(points[i],i,owner),home[i]);
      lastOwners[i]=owner;
      renderer.shadowMap.needsUpdate=true;
    });
    moored.forEach((boat,i)=>{
      const port=i===0?3:i===1?2:18;
      boat.visible=state.islands[port].owner===i;
    });
    fleet.forEach((boat,i)=>{
      boat.visible=travel?.owner===i;
      if (!boat.visible) return;
      const {from,to,t}=travel, a=home[from], b=home[to];
      const lift=Math.sin(Math.PI*t)*a.size;
      boat.scale.setScalar(a.size*.94);
      boat.position.set(a.x+(b.x-a.x)*t,.1*a.size+lift*.1,a.z+(b.z-a.z)*t+lift*.48);
      boat.rotation.y=Math.atan2(a.z-b.z,a.x-b.x)+Math.PI;
      boat.rotation.z=Math.sin(3*Math.PI*t)*.12;
    });
    renderer.render(scene,camera);
  }
  return {resize,draw};
}
