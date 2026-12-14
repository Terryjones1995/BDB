import { ISLANDS } from './rules.mjs';

export const TILT = .765;
export const teamColors = ['#1476ff','#f33542','#ffad08'];
const tau = Math.PI*2;
export function rng(seed) {
  return () => ((seed = Math.imul(1664525,seed)+1013904223 >>> 0)/4294967296);
}
export function coast(i) {
  const rand=rng(787+i*517);
  return Array.from({length:26},(_,j)=>{
    const a=j*tau/26;
    const r=.93+.073*Math.cos(3*a+i)+.067*Math.sin(5*a+i*2)+.14*(rand()-.5);
    return [Math.cos(a)*r, Math.sin(a)*r];
  });
}

// Screen coordinates are shared by the camera, the chart and the accessible
// buttons. A taller north-south spacing makes the sea lanes usable in portrait.
export function layout(w,h) {
  const narrow=w<h*1.15;
  const dx=Math.min(w/(narrow?4.96:5.46),h*.395);
  const dy=Math.min(h/5.17,dx*1.5);
  const s=Math.min(dx*(narrow ? .386 : .348),dy*.68);
  const depth=Math.min(1.36,dy*.382/(s*TILT));
  const random=rng(274);
  const sites=ISLANDS.map(({q,r,beacon},i)=>({
    x:w/2+(q+r*.5+(random()-.5)*.096)*dx,
    y:h*.509+(r+(random()-.5)*.11)*dy,
    size:s*(.93+random()*.118)*(beacon?1.065:1),
    depth,beacon
  }));
  // Headlands at the edge of the chart aren't playable islands.
  for (const [x,y,k] of [[-.04,.035,1.95],[1.02,.105,1.6],[-.018,.962,1.6],[1.04,.945,2.05]]) {
    sites.push({x:x*w,y:y*h,size:Math.min(s*k,w*.195),depth:.85,decor:true});
  }
  return sites;
}

export function context(cv,w,h) {
  const dpr=Math.min(devicePixelRatio,2);
  cv.width=Math.round(w*dpr);
  cv.height=Math.round(h*dpr);
  const c=cv.getContext('2d');
  c.scale(dpr,dpr);
  return c;
}

function contour(c,vertices,p,k,paint,dy=0) {
  c.fillStyle=paint;
  c.beginPath();
  for (const [x,z] of vertices) c.lineTo(x*p.size*k,z*p.depth*TILT*p.size*k+dy);
  c.closePath();
  c.fill();
}

function flatIsland(c,p,i) {
  const shape=coast(i);
  for (const [scale,paint,y] of [[1,'#825234',.05],[1,'#f5be65',0],[.93,'#ffe794',-.06],[.74,'#71ac34',-.1],[.65,'#a8d84b',-.14]]) {
    contour(c,shape,p,scale,paint,p.size*y);
  }
  c.save();
  c.scale(p.size,p.size);
  for (const x of [-.45,.46]) {
    c.fillStyle='#805333';
    c.fillRect(x-.027,-.5,.054,.42);
    for (let j=0;j<6;j++) {
      c.fillStyle=j%2?'#1c9d50':'#087748';
      c.beginPath();
      const a=j*tau/6;
      c.ellipse(x+.1*Math.cos(a),-.5+.09*Math.sin(a),.173,.066,a,0,tau);
      c.fill();
    }
  }
  if (p.beacon) {
    c.fillStyle='#fff2d7'; c.fillRect(-.122,-.94,.244,.72);
    c.fillStyle='#db4531'; c.fillRect(-.122,-.64,.244,.146);
    c.fillRect(-.175,-1,.35,.08);
    c.fillStyle='#ffcd35'; c.fillRect(-.102,-1.143,.204,.16);
  }
  c.restore();
}

export function sea(canvas,w,h,sites,flat) {
  const c=context(canvas,w,h);
  const rand=rng(492);
  const water=c.createLinearGradient(0,0,w*.18,h);
  water.addColorStop(0,'#136d9c');
  water.addColorStop(.43,'#18a6bc');
  water.addColorStop(.77,'#0f97b6');
  water.addColorStop(1,'#0c709d');
  c.fillStyle=water;
  c.fillRect(0,0,w,h);
  for (let i=0;i<72;i++) {
    const x=rand()*w,y=rand()*h,r=rand()*.24*w;
    const gradient=c.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,i%3===1?'#23eee332':'#00469528');
    gradient.addColorStop(1,'#0b94ca00');
    c.fillStyle=gradient; c.fillRect(x-r,y-r,2*r,2*r);
  }
  for (let i=0;i<w*h/400;i++) {
    c.save(); c.translate(rand()*w,rand()*h);
    c.strokeStyle=i%3?'#a6fbff30':'#07549620';
    c.lineWidth=.8+rand()*2;
    c.beginPath();
    const len=2+rand()*14;
    c.moveTo(-len,0);c.quadraticCurveTo(-.35*len,-2,0,0);c.quadraticCurveTo(.35*len,2,len,0);
    c.stroke();
    c.restore();
  }
  sites.forEach((p,i)=>{
    c.save();
    c.translate(p.x,p.y);
    const shape=coast(i);
    for (const [scale,paint] of [[1.32,'#32eedb21'],[1.208,'#3dfcd944'],[1.135,'#5eefd596'],[1.053,'#d3fff4'],[1.018,'#177b87']]) {
      contour(c,shape,p,scale,paint);
    }
    if (flat) flatIsland(c,p,i);
    c.restore();
  });
}

// Painted lanes stop at the waterline, including in the flat renderer.
export function lanes(canvas,w,h,sites,from,to,targets) {
  const c=context(canvas,w,h);
  const dot=Math.max(1.35,Math.min(2.3,sites[0].size*.034));
  c.lineCap='round';
  ISLANDS.forEach(({neighbors},i)=>{
    for (const j of neighbors) {
      if (j<i) continue;
      const a=sites[i],b=sites[j];
      const dx=b.x-a.x,dy=b.y-a.y;
      const dist=Math.hypot(dx,dy);
      const linked=(from===i && targets.has(j)) || (from===j && targets.has(i));
      const aimed=linked && (i===to || j===to);
      const edge=p=>p.size*.98/Math.hypot(dx/dist,dy/dist/(p.depth*TILT));
      const start=edge(a),end=dist-edge(b);
      for (const shadow of [true,false]) {
        const radius=dot*(linked?1.47:1);
        const count=Math.max(2,Math.round((end-start)/(5*radius)));
        c.strokeStyle=shadow?'#12526c77':aimed?'#fff':linked?'#fff083':from===null?'#dcffffcc':'#dcffff66';
        c.setLineDash([.1,Math.max(.1,(end-start)/count-.1)]);
        c.lineWidth=2*radius+(shadow?1.15:0);
        c.beginPath();
        c.moveTo(a.x+dx*start/dist,a.y+dy*start/dist+(shadow?1:0));
        c.lineTo(a.x+dx*end/dist,a.y+dy*end/dist+(shadow?1:0));
        c.stroke();
      }
    }
  });
}
