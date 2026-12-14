import * as T from '../chess/vendor/three.module.min.js';

// One portrait studio for the whole table. A single context draws different
// poses into the seat canvases, so a six-player game needs no extra contexts.
const faces=[
  ['#cd8357','#261823',0,0],['#89472d','#210f19',1,1],['#eab990','#211b27',2,0],['#ffccab','#9a341e',3,1],
  ['#b16a41','#18141b',4,0],['#d78a61','#492335',5,1],['#804128','#141018',6,0],['#ffd5ad','#d99548',7,1],
  ['#e5a078','#643326',3,0],['#713923','#160f19',4,1],['#f7c59c','#b4a593',0,0],['#af633e','#170e21',7,0],
  ['#e9aa87','#241a21',6,1],['#ac603c','#1a1824',2,1],['#f5cda8','#d5ced2',5,1],['#be7748','#341e19',1,0],
  ['#eeb788','#542518',5,0]
];
const fabrics=['#283248','#8c203a','#184885','#126257','#e7d5b4','#dc5515','#d19532','#b61831'];
const sphere=new T.SphereGeometry(1,24,16);
const materials=new Map();
const dark='#211623',gold='#fac26a';
function material(color){
  if(!materials.has(color))materials.set(color,new T.MeshPhongMaterial({
    color,side:T.DoubleSide,shininess:color===gold?65:18,specular:color===gold?0xfce2ae:0x181319
  }));
  return materials.get(color);
}
function mesh(root,geo,color,x=0,y=0,z=0){
  const m=new T.Mesh(geo,material(color));root.add(m);m.position.set(x,y,z);return m;
}
function ball(root,color,x,y,z,w,h,d,angle=0){
  const m=mesh(root,sphere,color,x,y,z);
  m.scale.set(w,h,d);m.rotation.z=angle;return m;
}
function line(root,color,radius,points){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  return mesh(root,new T.TubeGeometry(path,12,radius,7,false),color);
}
// Elliptical cross sections give the jaw, skull, jackets and hats different silhouettes.
function contour(root,color,rows){
  const pts=[],indices=[],n=32;
  rows.forEach(([y,w,d,z=0],j)=>{
    for(let i=0;i<n;i++){
      const angle=i*Math.PI*2/n;
      pts.push(w*Math.sin(angle),y,z+d*Math.cos(angle));
      if(j){
        const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n;
        indices.push(a,b,a+n,b,b+n,a+n);
      }
    }
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  g.setIndex(indices);g.computeVertexNormals();return mesh(root,g,color);
}
function panel(root,color,points){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
  const indices=[];
  for(let i=2;i<points.length;i++)indices.push(0,i-1,i);
  g.setIndex(indices);g.computeVertexNormals();mesh(root,g,color);
}
function coat(root,skin,jacket){
  const cloth=fabrics[jacket],casual=jacket===5||jacket===7;
  const lapel=jacket===4?'#faf1d6':jacket===1?'#49152e':jacket===3?'#0d3731':'#16192b';
  contour(root,cloth,[[-1.64,.77,.46],[-.93,.92,.53],[-.62,.98,.46],[-.48,.87,.4],[-.29,.41,.31],[-.3,0,0]]);
  ball(root,skin,0,-.24,0,.31,.49,.32);
  panel(root,casual?dark:'#fff6dc',[[0,-1.28,.575],[-.42,-.39,.41],[0,-.33,.44],[.42,-.39,.41]]);
  for(const s of [-1,1]){
    const point=(x,y,z)=>[s*x,y,z];
    ball(root,cloth,...point(.922,-1.03,.07),.303,.638,.418,s*.28);
    if(jacket===5){
      ball(root,cloth,...point(.47,-.42,.1),.48,.23,.47,-s*.32);
      line(root,'#fbe5b7',.018,[point(.23,-.5,.48),point(.29,-.72,.56),point(.28,-1.01,.548)]);
    }else{
      panel(root,lapel,[point(.035,-1.39,.562),point(.35,-.326,.409),point(.704,-.531,.406),
        point(.543,-.645,.482),point(.64,-.74,.48)]);
      panel(root,casual?cloth:'#fff6ec',[point(0,-.52,.515),point(.34,-.299,.404),point(.257,-.732,.542)]);
      if(!casual)ball(root,jacket===6?'#831932':dark,...point(.132,-.572,.564),.156,.105,.058,s*.19);
    }
    // Elbows on the rail, with cuff, wrist and curled fingers.
    ball(root,cloth,...point(.85,-1.36,.426),.517,.219,.34,s*-.11);
    ball(root,'#efdfc5',...point(.5,-1.34,.606),.118,.19,.205);
    ball(root,skin,...point(.32,-1.337,.702),.237,.152,.189,s*-.05);
    for(let i=0;i<4;i++)ball(root,skin,...point(.16+i*.083,-1.385,.839),.054,.102-i*.006,.071,-s*.23);
    ball(root,skin,...point(.222,-1.238,.753),.143,.064,.077,s*.18);
  }
  if(!casual)ball(root,dark,0,-.575,.596,.074,.076,.059);
  if(jacket===7)line(root,gold,.014,[[.36,-.498,.484],[.172,-.972,.575],[.096,-1.29,.576]]);
  for(const y of [-.91,-1.128])ball(root,gold,0,y,.568,.036,.036,.026);
}
function styleHair(head,hair,style,long,hat){
  const h=(...args)=>ball(head,hair,...args);
  h(0,.22,-.177,.711,.675,.643);
  if(long){
    for(const s of [-1,1]){
      h(s*.55,-.102,-.176,.263,.912,.427,s*.145);
      if(style%2)h(s*.599,-.377,.067,.186,.619,.227,s*.193);
    }
  }
  if(style===4||style===1){
    for(let i=0;i<15;i++){
      const a=(i-7)*.18;
      h(Math.sin(a)*.65,.182+Math.cos(a)*.58,0,.204,.231,.494);
    }
  }else if(style!==6){
    for(const sign of [-1,1])h(sign*.59,.262,.05,.114,.365,.33,sign*.16);
    if(!hat){
      const dir=style%2?1:-1;
      for(let i=0;i<6;i++)h(dir*(-.22+i*.074),.57+i*.046,.286-i*.053,.51-i*.018,.201,.37,dir*(.285+i*.03));
      h(dir*.435,.51,.21,.289,.226,.43,-dir*.49);
      if(style===5)h(.16,.91,-.26,.36,.313,.421);
      if(style===2||style===7)h(-dir*.34,.482,.392,.386,.159,.293,dir*.61);
    }
  }
  if(hat===1){
    ball(head,'#201d29',0,.554,0,.989,.071,.923,-.055);
    contour(head,'#292536',[[.51,.743,.74],[.94,.658,.623],[1.039,.592,.578],[.98,.01,.01]]);
    contour(head,'#8f203b',[[.56,.756,.747],[.717,.728,.709]]);
    ball(head,gold,.43,.645,.61,.069,.067,.042);
  }else if(hat===2){
    ball(head,'#941832',0,.526,-.017,.771,.485,.757);
    ball(head,'#74162d',0,.497,.566,.732,.058,.611);
    ball(head,'#fce0a1',0,.742,.663,.109,.116,.036);
    ball(head,'#501222',0,.74,.693,.055,.056,.024);
  }else if(hat===3){
    contour(head,gold,[[.547,.714,.727],[.75,.761,.752],[.761,.714,.694]]);
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5,x=Math.sin(a),z=Math.cos(a);
      const tip=mesh(head,new T.ConeGeometry(.205,.415,5),gold,x*.73,.884,z*.73);
      tip.rotation.y=a;
      ball(head,gold,x*.73,1.086,z*.73,.057,.057,.057);
      ball(head,i%2?'#128289':'#ce273c',x*.758,.68,z*.759,.061,.067,.06);
    }
  }
}
function actor(id,outfit){
  const [skin,hair,style,feminine]=faces[id]||faces[0];
  const jacket=outfit&7,hat=(outfit>>3)&3,glasses=(outfit>>5)&3;
  const root=new T.Group(),head=new T.Group();
  coat(root,skin,jacket);
  head.position.set(0,.402,.049);
  root.add(head);
  const jaw=feminine ? .425:.52;
  contour(head,skin,[[-.772,.02,.023,.20],[-.743,.226,.245,.182],[-.615,jaw,.417,.102],[-.394,.581,.557,.031],
    [-.15,.665,.632],[.204,.668,.65],[.468,.614,.598],[.68,.487,.501],[.793,.273,.317],[.823,.01,.01]]);
  const eyes=[];
  for(const s of [-1,1]){
    const x=s*.263;
    ball(head,skin,s*.654,-.098,.002,.122,.202,.108,-s*.24);
    ball(head,'#a55949',s*.702,-.106,.074,.048,.098,.035);
    if(feminine)ball(head,gold,s*.695,-.281,.063,.051,.065,.049);
    const eye=new T.Group();head.add(eye);eyes.push(eye);eye.position.set(x,-.029,.561);
    eye.rotation.y=s*.34;
    ball(eye,'#351f29',0,.012,.012,.169,.114,.072,s*.086);
    ball(eye,'#fff1da',0,-.004,.02,.16,.099,.077,s*.086);
    ball(eye,id%3?'#64402d':'#30605b',-s*.024,0,.087,.081,.092,.03);
    ball(eye,'#17131a',-s*.024,.004,.104,.052,.067,.019);
    ball(eye,'#fff6db',-s*.024-.022,.034,.126,.022,.022,.009);
    line(head,hair,feminine ? .028:.044,[[s*.101,.137,.647],[s*.265,.195+.019*(id%3),.598],[s*.451,.155,.466]]);
    if(glasses){
      const frame=glasses===1?'#111222':glasses===2?gold:'#693727';
      const lens=glasses===3?'#382729':glasses===2?'#452827':'#131c2c';
      const r=glasses===3 ? .191:.234;
      const rim=mesh(head,new T.TorusGeometry(r,.026,8,28),frame,x,-.017,.689);
      rim.scale.y=glasses===3?1:.789;
      if(glasses!==3){
        ball(head,lens,x,-.019,.692,r,r*.8,.052);
        ball(head,'#888598',x-.054,.058,.74,.098,.018,.009,.28);
      }
      line(head,frame,.02,[[s*.478,-.013,.677],[s*.625,.019,.405],[s*.693,.023,.028]]);
    }
  }
  if(glasses)line(head,glasses===2?gold:dark,.022,[[-.09,0,.719],[0,.03,.747],[.09,0,.719]]);
  const nose=ball(head,skin,0,-.136,.624,.079,.186,.081);
  nose.rotation.x=-.24;
  ball(head,skin,0,-.235,.689,.11,.082,.084);
  for(const s of [-1,1])ball(head,'#8c4438',s*.056,-.28,.728,.029,.016,.019);
  if(!feminine&&[0,4,6,10,15].includes(id)){
    contour(head,hair,[[-.806,.07,.117,.217],[-.746,.307,.303,.186],[-.609,.521,.443,.107],[-.503,.557,.501,.066]]);
    for(const s of [-1,1]){
      ball(head,hair,s*.518,-.357,.256,.103,.303,.17,-s*.415);
      ball(head,hair,s*.113,-.369,.592,.151,.053,.061,-s*.241);
    }
  }
  const lips=feminine?'#9d263e':'#652c29';
  line(head,lips,feminine ? .035:.024,[[-.19,-.419,.545],[-.068,-.453,.571],[.069,-.451,.574],[.18,-.395,.552]]);
  styleHair(head,hair,style,!!feminine,hat);
  return {root,head,eyes};
}

const scene=new T.Scene(),camera=new T.OrthographicCamera(-1.63,1.63,1.63,-1.63,.1,22);
camera.position.set(0,.25,8);camera.lookAt(0,0,0);
scene.add(new T.HemisphereLight(0xfff2e4,0xc7bacd,1.47));
for(const [x,y,z,color,power] of [[-3,4,5,0xffead2,2.05],[4,1,2,0xb2d9ff,1.11],[2,3,-2,0xffc071,3.2]]){
  const light=new T.DirectionalLight(color,power);
  light.position.set(x,y,z);scene.add(light);
}
let studio;
const pictures=new Map();
const models=new Map();
function model(id,outfit){
  const key=id+':'+outfit;
  if(models.has(key))return models.get(key);
  if(models.size>=20){
    const [old,figure]=models.entries().next().value;
    figure.root.traverse(obj=>{if(obj.geometry&&obj.geometry!==sphere)obj.geometry.dispose()});
    models.delete(old);
  }
  const figure=actor(id,outfit);
  models.set(key,figure);
  return figure;
}

function flat(c,id,outfit){
  const [skin,hair]=faces[id]||faces[0];
  const oval=(x,y,w,h,color)=>{
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
  };
  oval(128,222,96,73,fabrics[outfit&7]);oval(128,87,62,66,hair);
  oval(128,105,54,61,skin);
  for(const x of [107,149]){
    oval(x,99,11,8,'white');oval(x,99,6,7,dark);
    if((outfit>>5)&3)oval(x,99,19,14,dark);
  }
  oval(128,136,15,3,'#8b3343');
  if((outfit>>3)&3){
    const color=['',dark,'#af2232',gold][(outfit>>3)&3];
    oval(128,40,59,28,color);oval(128,57,74,10,color);
  }
}
export function portrait(canvas,player,yaw=0,pose=0){
  const id=player.avatar,outfit=player.outfit||0;
  const cacheKey=[id,outfit,yaw].join(':');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  if(!pose&&pictures.has(cacheKey)){ctx.drawImage(pictures.get(cacheKey),0,0);return}
  if(studio===undefined){
    const surface=document.createElement('canvas');
    const context=surface.getContext('webgl2',{alpha:true,antialias:true});
    studio=context?new T.WebGLRenderer({canvas:surface,context,alpha:true,antialias:true}):null;
    studio?.setSize(256,256,false);
  }
  if(!studio||studio.getContext().isContextLost())return flat(ctx,id,outfit);
  const {root,head,eyes}=model(id,outfit);
  root.rotation.y=yaw;
  head.rotation.set(.04+.145*pose,-yaw*.19+.105*pose,(id%3-1)*.046);
  for(const eye of eyes)eye.scale.y=1-.87*Math.max(0,1-Math.abs(pose-.67)*10);
  scene.add(root);
  studio.render(scene,camera);
  scene.remove(root);
  ctx.drawImage(studio.domElement,0,0);
  if(!pose){
    if(pictures.size>=64)pictures.delete(pictures.keys().next().value);
    const copy=document.createElement('canvas');copy.width=copy.height=256;
    copy.getContext('2d').drawImage(canvas,0,0);
    pictures.set(cacheKey,copy);
  }
}

export function character(av,player,yaw=0){
  const canvas=document.createElement('canvas');av.append(canvas);
  portrait(canvas,player,yaw);
  if(BDB.reduced)return;
  let busy=false;
  const glance=()=>{
    if(busy)return;
    busy=true;
    let frame=0;
    function pose(){
      if(!av.isConnected)return;
      frame++;
      portrait(canvas,player,yaw,frame===16?0:Math.sin(Math.PI*frame/16));
      if(frame<16)setTimeout(pose,47);else busy=false;
    }
    pose();
  };
  av.onpointerenter=glance;
  if(av.closest('.active,.won'))glance();
}
