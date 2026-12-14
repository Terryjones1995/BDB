import coasts from './coasts.mjs';
import {COUNTRIES} from './atlas.mjs';

const W=1700,H=780;
const colors=['#4198d7','#e4604c','#efb440'];
const $=id=>document.getElementById(id);
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
function axis(value,pairs) {
  for(let i=1;i<pairs.length;i++){
    const [left,a]=pairs[i-1], [right,b]=pairs[i];
    if(value<=right) return a+(b-a)*(value-left)/(right-left);
  }
  return pairs.at(-1)[1];
}
// A board projection gives the crowded central meridians more room.
const xAxis=[[-180,14],[-130,135],[-100,248],[-85,325],[-65,440],[-50,515],[-11,678],[0,744],[20,889],[40,1028],[60,1133],[90,1280],[120,1415],[145,1520],[180,1682]], yAxis=[[-56,752],[-35,652],[-15,560],[0,496],[22,390],[32,337],[42,267],[52,190],[62,124],[70,72],[84,18]];
function project(lon,lat){
  return [axis(lon,xAxis),axis(lat,yAxis)];
}
const offsets={GBR:[-9,-1],KOR:[-4,14],JPN:[8,-3],PAN:[-10,-6],CUB:[9,-9],VEN:[11,-9],COL:[-9,5],ESP:[-8,5],SWE:[0,-4],CHL:[-10,-2],ARG:[9,4],BOL:[8,6],FRA:[-2,-1],ITA:[5,5],PAK:[0,-3],NZL:[-11,0]};
const anchors=COUNTRIES.map(c=>{
  const [x,y]=project(c.lon,c.lat);
  const [dx,dy]=offsets[c.code]||[0,0];
  return [x+dx,y+dy];
});
const forms=Object.entries(coasts).map(([code,rings])=>{
  const id=COUNTRIES.find(c=>c.code===code)?.id;
  const path=new Path2D();
  const polygons=rings.map(ring=>{
    const poly=[];
    for(let i=0;i<ring.length;i+=2){
      const point=project(ring[i]/100,ring[i+1]/100);
      if(i===0)path.moveTo(...point);else path.lineTo(...point);
      poly.push(point);
    }
    path.closePath();
    return poly;
  });
  return {id,path,polygons};
});

function layer(id){
  const cv=$(id);
  cv.width=W*1.5; cv.height=H*1.5;
  const c=cv.getContext('2d');
  c.scale(1.5,1.5);
  return c;
}

function ocean(c) {
  c.fillStyle='#a6d7da53';
  c.font='800 16px Nunito,sans-serif';
  c.letterSpacing='5px';
  for(const [title,x,y] of [['PACIFIC',64,425],['ATLANTIC',517,356],['INDIAN OCEAN',1065,594],['SOUTH PACIFIC',83,607]]) c.fillText(title,x,y);
  const coast=new Path2D();
  forms.forEach(s=>coast.addPath(s.path));
  c.lineJoin='round';
  for(const [w,color] of [[45,'#74dedc12'],[27,'#57c8ca26'],[18,'#88e4dd2b']]){
    c.lineWidth=w;c.strokeStyle=color;c.stroke(coast);
  }
  c.save();c.translate(3,10);c.fillStyle='#04192c99';c.shadowColor='#072036';c.shadowBlur=10;c.fill(coast);c.restore();
}
// Natural Earth SR_50M shading, averaged to a 6-samples-per-degree grid.
// Decode once and sample on the board projection. Low-power devices can
// still use the solid map if they do not support streaming decompression.
async function shade(){
  if(!window.DecompressionStream)return;
  const res=await fetch(new URL('./terrain.bin',import.meta.url));
  if(!res.ok)return;
  const stream=res.body.pipeThrough(new DecompressionStream('gzip'));
  const grid=new Uint8Array(await new Response(stream).arrayBuffer());
  if(grid.length!==2160*1080)return;
  const canvas=$('relief'),c=layer('relief');
  const {width,height}=canvas;
  const inverse=pairs=>pairs.map(([a,b])=>[b,a]).sort((a,b)=>a[0]-b[0]);
  const lon=inverse(xAxis),lat=inverse(yAxis);
  const col=Array.from({length:width},(_,i)=>clamp(Math.floor((axis(i/1.5,lon)+180)*6),0,2159));
  const raster=c.createImageData(width,height);
  for(let y=0;y<height;y++){
    const line=clamp(Math.floor((90-axis(y/1.5,lat))*6),0,1079)*2160;
    for(let x=0;x<width;x++){
      const value=128+(grid[line+col[x]]-206)*5;
      const k=4*(y*width+x);
      raster.data[k]=raster.data[k+1]=raster.data[k+2]=value;
      raster.data[k+3]=255;
    }
  }
  c.putImageData(raster,0,0);
  c.globalCompositeOperation='destination-in';
  const mask=new Path2D();
  for(const form of forms)mask.addPath(form.path);
  c.fill(mask);
}

function drawRoutes(c,from,to,targets){
  c.clearRect(0,0,W,H);
  c.lineCap='round';
  for(const src of COUNTRIES){
    for(const id of src.neighbors){
      if(id<src.id)continue;
      const active=(src.id===from&&targets.has(id))||(id===from&&targets.has(src.id));
      const aimed=active&&(id===to||src.id===to);
      let [x,y]=anchors[src.id],[u,v]=anchors[id];
      const wrap=Math.abs(x-u)>W*.66;
      if (wrap) u+=(u>x?-1:1)*W;
      const dist=Math.hypot(x-u,y-v);
      if(!active&&dist<151) continue;
      c.setLineDash(aimed?[]:active?[8,7]:[3,9]);
      const rise=wrap?-46:dist<150?0:(y+v>1040?1:-1)*Math.min(76,dist*.16);
      for(const shift of wrap?[0,u<0?W:-W]:[0]){
        c.beginPath();c.moveTo(x+shift,y);
        c.quadraticCurveTo((x+u)/2+shift,(y+v)/2+rise,u+shift,v);
        c.lineWidth=active?8:4;c.strokeStyle=active?'#07182fbf':'#0a2f4b77';c.stroke();
        c.lineWidth=active?4:2.3;c.strokeStyle=active?'#fff2a5':'#aee7e2c7';c.stroke();
      }
    }
  }
}

export function createBoard(select,clear){
  const viewport=$('viewport'),world=$('world'),tokens=$('tokens');
  const bottom=layer('sea'),flat=layer('flat'),routes=layer('links');
  ocean(bottom);
  shade().catch(()=>{});
  let painted='', previousScale=0, draw3D=null, screen, fit=1,scale=1,x=0,y=0,drag,travelled=false;
  const pointers=new Map();
  const buttons=COUNTRIES.map(({id,name,code})=>{
    const b=document.createElement('button');
    b.type='button';
    b.className='army';b.id='country-'+code;
    const [left,top]=anchors[id];
    Object.assign(b.style,{left:left+'px',top:top+'px'});
    const n=document.createElement('b'),label=document.createElement('span');
    label.textContent=name;
    b.append(n,label);
    b.onclick=e=>{
      e.stopPropagation();
      if(e.detail && travelled) return;
      select(id);
    };
    b.onfocus=()=>{if(b.matches(':focus-visible'))reveal(id)};
    b.onkeydown=e=>{
      const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
      if(!direction)return;
      e.preventDefault();
      let next=null,min=Infinity;
      anchors.forEach(([u,v],j)=>{
        const dx=u-left,dy=v-top,forward=dx*direction[0]+dy*direction[1];
        if(forward<1)return;
        const cost=(dx*dx+dy*dy)/forward;
        if(cost<min){min=cost;next=j}
      });
      if(next!==null)buttons[next].focus();
    };
    tokens.append(b);
    return b;
  });
  function center(id) {
    const [u,v]=anchors[id];
    x=viewport.clientWidth/2-u*scale;
    y=viewport.clientHeight/2-v*scale;
  }
  function reveal(id) {
    const [u,v]=anchors[id],l=u*scale+x,t=v*scale+y;
    if(l<30||l>viewport.clientWidth-30||t<32||t>viewport.clientHeight-48){
      center(id);position();
    }
  }
  function position() {
    const w=viewport.clientWidth,h=viewport.clientHeight;
    const limit=(v,side,content)=>side>=content?(side-content)/2:clamp(v,side-content-10,10);
    x=limit(x,w,W*scale);
    y=limit(y,h,H*scale);
    world.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')';
    $('zoomOut').disabled=scale<=fit+.001;
    $('zoomIn').disabled=scale>=maximum()-.001;
    if(Math.abs(previousScale-scale)<.00001)return;
    previousScale=scale;
    world.style.setProperty('--token-scale',clamp(.87/scale,.62,1.19));
    world.classList.toggle('overview',scale<.58);
    if(screen?.from!=null&&draw3D)paint();
    // Cull the less important names when they would mask another counter.
    const ratio=clamp(.87/scale,.62,1.19);
    const boxes=anchors.map(([u,v])=>[u-21*ratio,v-21*ratio,u+21*ratio,v+21*ratio]);
    buttons.forEach((b,id)=>{
      const [u,v]=anchors[id],hw=(5+COUNTRIES[id].name.length*4.4)*ratio;
      const positions=[
        [u,v+32*ratio], [u,v-32*ratio],
        [u+25*ratio+hw,v], [u-25*ratio-hw,v],
        [u+hw*.64,v+33*ratio],[u-hw*.64,v+33*ratio]
      ];
      let found=false;
      if(scale>.48)for(const [cx,cy] of positions){
        const rect=[cx-hw,cy-9*ratio,cx+hw,cy+9*ratio];
        if(rect[0]<0||rect[2]>W||!boxes.every(([l,t,r,d])=>l>=rect[2]||t>=rect[3]||r<=rect[0]||d<=rect[1]))continue;
        b.style.setProperty('--lx',(cx-u)/ratio+'px');
        b.style.setProperty('--ly',(cy-v)/ratio+'px');
        boxes.push(rect);found=true;break;
      }
      b.classList.toggle('labelled',found);
    });
  }
  function maximum(){return Math.max(fit*2.75,1.45)}
  function home(reset){
    const w=viewport.clientWidth,h=viewport.clientHeight;
    if(!w||!h)return;
    fit=Math.min(w/W,h/H);
    scale=reset?fit:Math.max(.52,fit,Math.min(.605,h/H));
    x=(w-W*scale)/2;y=(h-H*scale)/2;
    if(scale>fit&&!reset&&screen){
      const first=screen.state.countries.findIndex(c=>c.owner===screen.me);
      if(first>=0)center(first);
    }
    position();
  }
  function zoom(multiplier,u=viewport.clientWidth/2,v=viewport.clientHeight/2){
    const factor=clamp(scale*multiplier,fit,maximum())/scale;
    x=u-(u-x)*factor;y=v-(v-y)*factor;
    scale*=factor;
    position();
  }
  $('zoomIn').onclick=()=>zoom(1.35);
  $('zoomOut').onclick=()=>zoom(1/1.35);
  $('fit').onclick=()=>home(true);
  const local=e=>{
    const rect=viewport.getBoundingClientRect();
    return [e.clientX-rect.left,e.clientY-rect.top];
  };
  viewport.addEventListener('wheel',e=>{
    e.preventDefault();
    zoom(Math.exp(clamp(-e.deltaY*.0016,-.35,.35)),...local(e));
  },{passive:false});
  function gesture(){
    const [a,b]=pointers.values();
    if(!b)return [...a,0];
    return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])];
  }
  viewport.onpointerdown=e=>{
    if(e.button!==0)return;
    pointers.set(e.pointerId,local(e));
    travelled=pointers.size>1;
    drag=gesture();
  };
  viewport.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,local(e));
    const [u,v,d]=gesture();
    const dx=u-drag[0],dy=v-drag[1];
    if(!travelled&&Math.hypot(dx,dy)<5)return;
    travelled=true;
    viewport.setPointerCapture(e.pointerId);
    x+=dx;y+=dy;
    if(d&&drag[2])zoom(d/drag[2],u,v);else position();
    drag=[u,v,d];
  };
  viewport.onlostpointercapture=viewport.onpointerup=viewport.onpointercancel=e=>{
    pointers.delete(e.pointerId);
    if(pointers.size)drag=gesture();
  };
  viewport.onclick=e=>{
    if(travelled)return;
    const [u,v]=local(e);
    const hit=forms.find(f=>f.id!==undefined&&flat.isPointInPath(f.path,(u-x)/scale*1.5,(v-y)/scale*1.5));
    if(hit)select(hit.id);else clear();
  };
  function paint(){
    if(!screen)return;
    const {state,from,to,targets,names}=screen;
    const tint=id=>{
      if(id===undefined)return '#9fae9d';
      const owner=state.countries[id].owner;
      if(id===from||id===to)return ['#92dafe','#ff9c83','#ffe99c'][owner];
      if(targets.has(id))return ['#63b5f0','#ff7661','#ffd164'][owner];
      return colors[owner];
    };
    const origin=from===null?null:state.countries[from];
    const piece=origin?.troops?{
      position:anchors[from],owner:origin.owner,value:origin.troops>=10?10:origin.troops>=5?5:1,
      scale:clamp(.87/scale,.62,1.19)
    }:null;
    world.classList.toggle('live-piece',!!(draw3D&&piece));
    const key=JSON.stringify([!!draw3D,from,to,piece,[...targets],state.countries.map(c=>c.owner)]);
    if(painted!==key){
      if(draw3D)draw3D(tint,from,to,piece);
      else{
        flat.clearRect(0,0,W,H);
        flat.lineWidth=1.6;flat.strokeStyle='#f6eaca';
        for(const {id,path} of forms){
          flat.fillStyle=tint(id);flat.fill(path);flat.stroke(path);
        }
      }
      drawRoutes(routes,from,to,targets);
      painted=key;
    }
    buttons.forEach((b,id)=>{
      const {owner,troops}=state.countries[id];
      b.dataset.seat=owner;
      b.dataset.value=troops>=10?10:troops>=5?5:troops>0?1:0;
      if(b.firstElementChild.textContent!==String(troops)){
        if(b.firstElementChild.textContent&&!BDB.reduced){
          b.firstElementChild.animate([{transform:'translateY(-6px) scale(1.18)'},{transform:'none'}],{duration:325,easing:'ease-out'});
        }
        b.firstElementChild.textContent=troops;
      }
      b.classList.toggle('picked',id===from||id===to);
      b.classList.toggle('origin',id===from);
      b.classList.toggle('possible',targets.has(id));
      b.setAttribute('aria-pressed',id===from||id===to);
      b.setAttribute('aria-label',[COUNTRIES[id].name,names[owner],troops+' troops',targets.has(id)?'available':''].filter(Boolean).join(', '));
    });
  }
  function fallback(){
    draw3D=null;
    $('terrain').hidden=true;$('flat').hidden=false;
    paint();
  }
  $('terrain').addEventListener('webglcontextlost',fallback);
  if(new URLSearchParams(location.search).get('2d')!=='1'&&window.WebGL2RenderingContext){
    import('./relief.js').then(({relief})=>{
      draw3D=relief($('terrain'),forms,W,H);
      $('flat').hidden=true;
      paint();
    }).catch(error=>{console.warn('Flat world map enabled',error);fallback()});
  } else fallback();
  world.style.width=W+'px';world.style.height=H+'px';
  // The controls can wrap as armies change. Keep the player’s chosen
  // front in view when that changes the board height on a phone.
  let lastWidth=0;
  const observer=new ResizeObserver(()=>{
    const width=viewport.clientWidth;
    if(!width||width!==lastWidth)home(false);
    else{
      fit=Math.min(width/W,viewport.clientHeight/H);
      scale=clamp(scale,fit,maximum());
      position();
      if(screen?.from!=null)reveal(screen.from);
    }
    lastWidth=width;
  });
  observer.observe(viewport);
  home(false);
  return {update(next){
    const prev=screen;
    screen=next;
    if(!prev||prev.state!==next.state||prev.from!==next.from||prev.to!==next.to||prev.me!==next.me||prev.names.join()!==next.names.join())paint();
  },reveal,home};
}
