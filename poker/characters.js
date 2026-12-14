import {cardFace} from './cards.js';
import * as T from '../chess/vendor/three.module.min.js';

// Shared wardrobe and facial geometry for the live players and profile previews.
const faces=[
  ['#cd8357','#261823',0,0],['#89472d','#210f19',1,1],['#eab990','#211b27',2,0],['#ffccab','#9a341e',3,1],
  ['#b16a41','#18141b',4,0],['#d78a61','#492335',5,1],['#804128','#141018',6,0],['#ffd5ad','#d99548',7,1],
  ['#e5a078','#643326',3,0],['#713923','#160f19',4,1],['#f7c59c','#b4a593',0,0],['#af633e','#170e21',7,0],
  ['#e9aa87','#241a21',6,1],['#ac603c','#1a1824',2,1],['#f5cda8','#d5ced2',5,1],['#be7748','#341e19',1,0],
  ['#eeb788','#542518',5,0]
];
const fabrics=['#283248','#8c203a','#184885','#126257','#e7d5b4','#dc5515','#d19532','#b61831'];
const sphere=new T.SphereGeometry(1,14,10);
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
    ball(root,cloth,...point(.925,-1.325,.26),.267,.259,.301);
    if(!casual){
      line(root,jacket===6?gold:'#716471',.008,[point(.39,-.419,.423),point(.24,-.84,.559),point(.05,-1.258,.561)]);
      if(s===1)panel(root,'#fff1db',[[.46,-.894,.464],[.57,-.776,.426],[.589,-.843,.427],[.665,-.811,.397],[.713,-.894,.382]]);
    }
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
// Skin is a continuous mesh. Recess the sockets, bring out cheekbones and
// taper the jaw. A little warm color under the eyes and on the cheeks keeps
// those features legible under the overhead casino lights.
function faceMesh(head,skin,feminine,id){
  const base=new T.Color(skin),tint=new T.Color('#aa4330');
  const rings=[[-.81,.028,.073,.196],[-.769,.224,.25,.201],[-.679,feminine ? .346:.44,.405,.12],
    [-.494,.532,.524,.053],[-.327,.59,.567,.027],[-.175,.639,.607,.006],[.029,.642,.627],
    [.236,.657,.645],[.475,.611,.594],[.68,.487,.501],[.793,.273,.317],[.823,.005,.01]];
  const pts=[],colors=[],indices=[],steps=64;
  const bump=(x,y,rx,ry)=>Math.exp(-(x*x/(rx*rx)+y*y/(ry*ry)));
  for(let j=0;j<=55;j++){
    const y=-.81+1.633*j/55;
    const k=Math.max(1,rings.findIndex(r=>r[0]>=Math.min(y,.823)));
    const a=rings[k-1],b=rings[k],f=(y-a[0])/(b[0]-a[0]);
    const at=i=>T.MathUtils.lerp(a[i]||0,b[i]||0,f);
    for(let i=0;i<steps;i++){
      const angle=2*Math.PI*i/steps,front=Math.max(0,Math.cos(angle));
      const x=at(1)*Math.sin(angle),u=Math.abs(x);
      const cheek=bump(u-.349,y+.214,.19,.135)*front;
      const socket=bump(u-.249,y+.014,.174,.106)*front;
      const brow=bump(u-.248,y-.127,.247,.079)*front;
      const chin=bump(x,y+.621,.223,.148)*front;
      const nose=bump(x,y+.104,.084,.207)*front;
      const z=at(3)+at(2)*Math.cos(angle)+.053*cheek-.055*socket+.04*brow+.051*chin+.103*nose;
      pts.push(x,y,z);
      const c=base.clone().lerp(tint,cheek*.21);
      c.multiplyScalar(1-.23*socket-.085*brow-.12*bump(x,y+.326,.12,.04)*front);
      colors.push(c.r,c.g,c.b);
      if(j){
        const start=(j-1)*steps,left=start+i,right=start+(i+1)%steps;
        indices.push(left,right,left+steps,right,right+steps,left+steps);
      }
    }
  }
  const g=new T.BufferGeometry();
  for(const [key,data] of [['position',pts],['color',colors]])g.setAttribute(key,new T.Float32BufferAttribute(data,3));
  g.setIndex(indices);g.computeVertexNormals();
  const face=new T.Mesh(g,shaded);head.add(face);
  face.scale.x=.975+.011*(id%5);
}

const shaded=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:20,specular:0x141112});
// Combine the rigid details once. Eyes, irises, head and hands keep their
// own joints without a draw call for every seam, hair or fingertip.
function batch(group){
  const points=[],normals=[],colors=[],indices=[];
  const v=new T.Vector3(),normal=new T.Matrix3();
  for(const part of [...group.children]){
    if(!part.isMesh||part.material.map)continue;
    part.updateMatrix();normal.getNormalMatrix(part.matrix);
    const g=part.geometry,attr=g.attributes,offset=points.length/3;
    for(let i=0;i<attr.position.count;i++){
      v.fromBufferAttribute(attr.position,i).applyMatrix4(part.matrix);points.push(v.x,v.y,v.z);
      v.fromBufferAttribute(attr.normal,i).applyMatrix3(normal).normalize();normals.push(v.x,v.y,v.z);
      if(attr.color)colors.push(attr.color.getX(i),attr.color.getY(i),attr.color.getZ(i));
      else{const c=part.material.color;colors.push(c.r,c.g,c.b)}
    }
    for(let i=0;i<(g.index?.count??attr.position.count);i++)indices.push(offset+(g.index?g.index.getX(i):i));
    group.remove(part);
    if(g!==sphere)g.dispose();
  }
  if(!points.length)return;
  const geo=new T.BufferGeometry();
  for(const [key,data] of [['position',points],['normal',normals],['color',colors]])geo.setAttribute(key,new T.Float32BufferAttribute(data,3));
  geo.setIndex(indices);group.add(new T.Mesh(geo,shaded));
}

const backs=new Map();
function heldCard(deck){
  if(!backs.has(deck)){
    const map=new T.CanvasTexture(cardFace(-1,deck));map.colorSpace=T.SRGBColorSpace;
    backs.set(deck,new T.MeshBasicMaterial({map,side:T.DoubleSide,alphaTest:.5}));
  }
  const g=new T.PlaneGeometry(.579,.813,8,1),p=g.attributes.position;
  for(let i=0;i<p.count;i++)p.setZ(i,-.39*p.getX(i)**2);
  return new T.Mesh(g,backs.get(deck));
}

function arm(root,skin,jacket,sign,deck){
  const elbow=new T.Group(),wrist=new T.Group();
  root.add(elbow);elbow.add(wrist);
  elbow.position.set(.994*sign,-1.339,.323);
  wrist.position.set(-.558*sign,.024,.643);
  const cloth=fabrics[jacket];
  const sleeve=ball(elbow,cloth,-.221*sign,0,.323,.494,.215,.234);
  sleeve.rotation.y=.895*sign;
  const cuff=ball(elbow,'#e3d9ce',-.418*sign,0,.531,.113,.182,.204);
  cuff.rotation.y=.64*sign;
  if(sign===-1){
    ball(elbow,gold,.457,.1,.619,.102,.082,.122);
    ball(elbow,dark,.471,.146,.659,.09,.066,.097);
  }
  ball(wrist,skin,0,0,0,.188,.154,.156);
  const card=heldCard(deck);
  card.position.set(-sign*.239,.223,.093+(sign>0 ? .045:0));
  card.rotation.set(-.195,sign*.13,-sign*.247);wrist.add(card);
  for(let i=0;i<4;i++){
    const x=sign*(.043-.063*i);
    const y=.063-i*.049;
    ball(wrist,skin,x,y,.152,.071,.087,.071,sign*.231);
    ball(wrist,skin,x-.042*sign,y+.033,.195,.065,.053,.047,sign*.19);
    ball(wrist,'#efbe9c',x-.054*sign,y+.035,.235,.026,.019,.009);
  }
  ball(wrist,skin,-.083*sign,.09,-.047,.124,.081,.099,sign*-.43);
  batch(elbow);batch(wrist);
  return {elbow,wrist,card,sign};
}

function actor(id,outfit,deck=0){
  const [skin,hair,style,feminine]=faces[id]||faces[0];
  const jacket=outfit&7,hat=(outfit>>3)&3,glasses=(outfit>>5)&3;
  const root=new T.Group(),head=new T.Group();
  coat(root,skin,jacket);
  head.position.set(0,.402,.049);
  root.add(head);
  const arms=[-1,1].map(sign=>arm(root,skin,jacket,sign,deck));
  faceMesh(head,skin,feminine,id);
  const eyes=[];
  for(const s of [-1,1]){
    const x=s*.249;
    ball(head,skin,s*.628,-.089,-.023,.106,.201,.108,-s*.24);
    ball(head,'#a55949',s*.668,-.106,.053,.043,.098,.035);
    if(feminine)ball(head,gold,s*.672,-.263,.064,.043,.06,.045);
    const eye=new T.Group(),iris=new T.Group();head.add(eye);eye.add(iris);
    eyes.push({eye,iris});eye.position.set(x,-.025,.537);
    eye.rotation.y=s*.34;
    ball(eye,'#f6e5cf',0,0,.016,.147,.067,.059,s*.095);
    line(eye,hair,.014,[[-.143,-.002,.024],[-.06,.057,.055],[.056,.058,.056],[.143,0,.024]]);
    ball(iris,'#251a19',0,0,.068,.064,.062,.014);
    ball(iris,id%3?'#775039':'#346560',0,0,.079,.051,.053,.01);
    ball(iris,'#12111a',0,.005,.086,.031,.036,.011);
    ball(iris,'#fff6db',-.02,.025,.097,.016,.016,.004);
    line(head,hair,feminine ? .021:.032,[[s*.1,.114,.657],[s*.257,.164+.014*(id%3),.611],[s*.405,.157,.523],[s*.476,.119,.446]]);
    batch(iris);batch(eye);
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
  const nose=ball(head,skin,0,-.151,.681,.068,.176,.076);
  nose.rotation.x=-.31;
  ball(head,skin,0,-.242,.722,.089,.069,.083);
  for(const s of [-1,1]){
    ball(head,skin,s*.064,-.254,.682,.058,.045,.061);
    ball(head,'#713429',s*.06,-.28,.727,.026,.011,.014);
  }
  if(!feminine&&[0,4,6,10,15].includes(id)){
    contour(head,hair,[[-.806,.07,.117,.217],[-.746,.307,.303,.186],[-.609,.521,.443,.107],[-.503,.557,.501,.066]]);
    for(const s of [-1,1]){
      ball(head,hair,s*.518,-.357,.256,.103,.303,.17,-s*.415);
      ball(head,hair,s*.113,-.369,.592,.151,.053,.061,-s*.241);
    }
  }
  const lips=feminine?'#9d263e':'#652c29';
  const smile=(id%4)*.011;
  line(head,feminine?'#b14a54':'#985445',.028,[[-.152,-.448,.557],[0,-.474,.594],[.152,-.444,.556]]);
  line(head,lips,.017,[[-.185,-.438+smile,.55],[-.075,-.438,.591],[0,-.444,.597],[.088,-.438,.589],[.183,-.434+smile,.551]]);
  styleHair(head,hair,style,!!feminine,hat);
  head.scale.set(.85,.94,.907);
  batch(root);batch(head);
  return {root,head,eyes,arms};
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

function flat(c,id,outfit,holding,pose){
  const [skin,hair]=faces[id]||faces[0];
  const oval=(x,y,w,h,color)=>{
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
  };
  oval(128,222,96,73,fabrics[outfit&7]);oval(128,87,62,66,hair);
  oval(128,105,54,61,skin);
  for(const x of [107,149]){
    const open=1-.88*Math.max(0,1-Math.abs(pose-.67)*10);
    oval(x,99,11,8*open,'white');oval(x,99,6,7*open,dark);
    if((outfit>>5)&3)oval(x,99,19,14,dark);
  }
  oval(128,136,15,3,'#8b3343');
  if((outfit>>3)&3){
    const color=['',dark,'#af2232',gold][(outfit>>3)&3];
    oval(128,40,59,28,color);oval(128,57,74,10,color);
  }
  if(holding)for(const side of [-1,1]){
    c.save();c.translate(128+side*21,205);c.rotate(.22*side);
    c.drawImage(cardFace(-1,0),-23,-33,46,66);c.restore();
    oval(128+side*40,224,16,13,skin);
  }
}
export function portrait(canvas,player,yaw=0,pose=0,holding=false){
  const id=player.avatar,outfit=player.outfit||0;
  const cacheKey=[id,outfit,yaw,holding].join(':');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  if(!pose&&pictures.has(cacheKey)){ctx.drawImage(pictures.get(cacheKey),0,0);return}
  if(studio===undefined){
    const surface=document.createElement('canvas');
    const context=surface.getContext('webgl2',{alpha:true,antialias:true});
    studio=context?new T.WebGLRenderer({canvas:surface,context,alpha:true,antialias:true}):null;
    studio?.setSize(256,256,false);
  }
  if(!studio||studio.getContext().isContextLost())return flat(ctx,id,outfit,holding,pose);
  const {root,head,eyes,arms}=model(id,outfit);
  for(const {card,elbow,sign} of arms){
    card.visible=holding;
    elbow.rotation.z=holding?-sign*(.215+pose*.12):0;
  }
  root.rotation.y=yaw;
  head.rotation.set(.04+.145*pose,-yaw*.19+.105*pose,(id%3-1)*.046);
  for(const {eye} of eyes)eye.scale.y=1-.87*Math.max(0,1-Math.abs(pose-.67)*10);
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
  const seated=av.closest('.seat');
  const holding=!!seated&&player.hole?.length===2&&!player.folded&&!player.revealed&&!av.closest('.pitching');
  portrait(canvas,player,yaw,0,holding);
  if(BDB.reduced)return;
  let busy=false;
  const glance=()=>{
    if(busy)return;
    busy=true;
    let frame=0;
    function pose(){
      if(!av.isConnected)return;
      frame++;
      portrait(canvas,player,yaw,frame===16?0:Math.sin(Math.PI*frame/16),holding);
      if(frame<16)setTimeout(pose,47);else busy=false;
    }
    pose();
  };
  av.onpointerenter=glance;
  if(av.closest('.active,.won'))glance();
  if(seated){
    const idle=()=>{
      if(!av.isConnected)return;
      if(!document.hidden)glance();
      setTimeout(idle,2950+Math.random()*2350);
    };
    setTimeout(idle,1200+Math.random()*2300);
  }
}

// Live seats use the table camera, lights and depth buffer. Only the lobby
// and small profile badges use the still portrait renderer above.
export function seatedPlayer(player,seat,deck){
  const {root,head,eyes,arms}=actor(player.avatar,player.outfit||0,deck);
  const chair=new T.Group(),group=new T.Group();group.add(chair,root);
  for(const side of [-1,1]){
    ball(chair,'#321f23',side*.912,-.618,-.603,.232,1.07,.286,-side*.104);
    ball(chair,'#754436',side*.909,-.611,-.407,.088,.935,.138,-side*.104);
    for(let i=0;i<6;i++)ball(chair,gold,side*(.916+i*.019),-.15-i*.199,-.273,.025,.025,.026);
  }
  ball(chair,'#321821',0,-.61,-.652,1.072,1.18,.27);
  batch(chair);
  const phase=seat*2.717+player.avatar*.491;
  const beat=2.72+((seat*7+player.avatar*3)%11)*.174;
  const blinkPeriod=3.13+((seat*3+player.avatar)%7)*.337;
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
  let aim=0,prior=0,attention=0,grip=0;
  function pose({time,gaze,active,holding,push,won,folded}){
    const t=time*.001;
    const delta=Math.min(.1,Math.max(0,t-prior));prior=t;
    aim+=(gaze-aim)*(1-Math.exp(-delta*5));
    attention+=(Number(active)-attention)*(1-Math.exp(-delta*5));
    grip+=(holding-grip)*(1-Math.exp(-delta*9));
    const breath=Math.sin(t*2*Math.PI/beat+phase);
    const lean=Math.sin(t*1.11+phase);
    const lookDown=holding*(.5+.5*Math.sin(t*1.57+phase))**4;
    const peek=holding*(.5+.5*Math.cos(t*1.16+phase))**3;
    const blinkAt=(t+phase)%blinkPeriod;
    const lid=smooth(blinkAt/.077)*(1-smooth((blinkAt-.085)/.137));
    const turn=attention*.075+lookDown*.205+peek*.076;
    root.rotation.set(.02+.024*lean+turn*.21,.055*Math.sin(t*.79+phase),.016*lean);
    root.position.set(.032*lean,.035*breath+(won ? .042:0),.035*breath+.097*attention);
    head.rotation.set(.061+turn+.051*breath+(folded ? .078:0)-(won ? .091:0),
      aim*.395+.081*lean+.036*Math.sin(2.5*t+phase),.051*Math.sin(t*.94+phase)+.012*breath);
    for(const {eye,iris} of eyes){
      eye.scale.y=1-.975*lid;
      iris.position.set(.031*aim+.009*Math.tanh(5*Math.sin(t*1.91+phase)),-.009-.013*lookDown,0);
    }
    for(const {elbow,wrist,card,sign} of arms){
      const slide=sign===1?push:0;
      const lift=(BDB.reduced?holding:grip)*(.139+.137*peek+.048*lookDown+.047*breath+.061*attention);
      elbow.rotation.z=-sign*(lift*.91-.032*lean);
      elbow.rotation.x=-lift*.59;
      wrist.position.set(-sign*(.558+.017*lean-.068*holding),.027+.026*breath+lift*.26,.643+slide*.33);
      wrist.rotation.x=-.032+holding*(.114+.117*peek);
      wrist.rotation.z=sign*(.041*lean+.066*holding);
      card.visible=holding>.01;
      card.scale.setScalar(smooth(holding));
      card.rotation.z=-sign*(.192+.084*peek);
    }
  }
  function dispose(){
    group.traverse(o=>{if(o.isMesh)o.geometry.dispose()});
  }
  return {group,pose,dispose,root};
}
