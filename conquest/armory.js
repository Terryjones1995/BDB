const $=id=>document.getElementById(id);
const ranks=[[10,'cannon','cannons'],[5,'horse','horses'],[1,'infantry','infantry']];

// An army always has one source of truth: its troop count. The miniatures
// are just denominations, including when a loss breaks up a larger piece.
export function composition(troops){
  return ranks.flatMap(([value,single,plural])=>{
    const count=Math.floor(troops/value);
    troops%=value;
    return count?[{value,count,name:count===1?single:plural}]:[];
  });
}

export function describeArmy(army){
  const row=$('figures');
  row.hidden=!army||!army.troops;
  if(row.hidden)return;
  row.dataset.seat=army.owner;
  const list=composition(army.troops);
  row.title=list.map(p=>p.count+' '+p.name).join(' + ');
  row.setAttribute('aria-label',row.title);
  row.replaceChildren(...list.map(({count,value,name})=>{
    const item=document.createElement('b'),model=document.createElement('i');
    model.dataset.value=value;
    item.append(model,count+' '+name);
    return item;
  }));
}

let viewer;
async function display(){
  const [T,{createPiece}]=await Promise.all([import('../chess/vendor/three.module.min.js'),import('./pieces.js')]);
  const canvas=$('models');
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-3,3,1,-1,.1,50);
  camera.position.set(0,2.5,8);camera.lookAt(0,.9,0);
  scene.add(new T.HemisphereLight(0xfff8e1,0xbdd3ff,1.7));
  for(const [x,y,z,intensity] of [[-3,5,4,2.75],[4,2,-3,2.2],[2,1,6,.7]]){
    const light=new T.DirectionalLight(0xfff7ea,intensity);
    light.position.set(x,y,z);scene.add(light);
  }
  const pieces=[1,5,10].map((value,i)=>{
    const piece=createPiece(value,i);
    scene.add(piece);
    return piece;
  });
  let angle=-.2,start=null,frame;
  function draw(){
    for(const p of pieces)p.rotation.y=angle;
    renderer.render(scene,camera);
  }
  function size(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const unit=Math.min(w/6.6,h/2.35);
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));
    renderer.setSize(w,h,false);
    camera.left=-(camera.right=w/(2*unit));camera.bottom=-(camera.top=h/(2*unit));
    camera.updateProjectionMatrix();
    pieces.forEach((piece,i)=>{piece.position.x=(i-1)*w/(3*unit)});
    draw();
  }
  new ResizeObserver(size).observe(canvas);
  canvas.onpointerdown=e=>{
    cancelAnimationFrame(frame);
    start={x:e.clientX,angle};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(start){angle=start.angle+(e.clientX-start.x)*.022;draw()}
  };
  canvas.onpointerup=canvas.onpointercancel=()=>{start=null};
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();cancelAnimationFrame(frame);
    angle+=e.key==='ArrowLeft'?-.3:.3;draw();
  };
  canvas.addEventListener('webglcontextlost',()=>{
    cancelAnimationFrame(frame);canvas.hidden=true;$('piece-fallback').hidden=false;
  });
  return ()=>{
    // The cached viewer survives closing the guide, even if the GPU did not.
    const lost=renderer.getContext().isContextLost();
    $('piece-fallback').hidden=!lost;canvas.hidden=lost;
    cancelAnimationFrame(frame);
    if(lost)return;
    angle=-.22;size();
    if(BDB.reduced)return;
    const begin=performance.now();
    function spin(now){
      const t=Math.min(1,(now-begin)/1250);
      angle=-.22+.95*(1-t)**3;
      draw();
      if(t<1&&canvas.clientWidth)frame=requestAnimationFrame(spin);
    }
    frame=requestAnimationFrame(spin);
  };
}
export async function showPieces(){
  if(new URLSearchParams(location.search).get('2d')==='1'||!window.WebGL2RenderingContext)return;
  try{
    viewer??=display();
    const show=await viewer;
    if($('pieces').offsetWidth)show();
  }catch{
    $('models').hidden=true;$('piece-fallback').hidden=false;
  }
}
