import * as T from '../chess/vendor/three.module.min.js';
import {cardFace,chipArt,buttonArt,denominations} from './cards.js';
import {felt,oval,hideTexture,shadowTexture} from './felt.js';
import {hand} from './hands.js';
import {cardPose,prizePose,ease,progress} from './deal.mjs';

const tau=Math.PI*2;
const mix=T.MathUtils.lerp;

// Perspective camera looking down on the cushion. Project fixed seat anchors
// back onto the felt so that nameplates and stacks stay together on resize.
export function createScene(canvas){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,1,12000);
  const base=new T.Group(),live=new T.Group();
  scene.add(base,live,new T.HemisphereLight(0xfff3e1,0x9d9fba,1.83));
  for(const [x,y,z,power,color] of [[-4,8,5,2.15,0xffe3bf],[6,4,2,1.05,0xffdfba],[1,-2,5,.32,0x9fbfff]]){
    const light=new T.DirectionalLight(color,power);
    light.position.set(x,y,z);scene.add(light);
  }
  const materials=new Map(),textures=new Map(),forms=new Map(),hands=new Map();
  const geometry=(key,make)=>{
    if(!forms.has(key))forms.set(key,make());
    return forms.get(key);
  };
  function mat(key,make){
    if(!materials.has(key))materials.set(key,make());
    return materials.get(key);
  }
  function tex(image,key=image){
    if(textures.has(key))return textures.get(key);
    const map=new T.CanvasTexture(image);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    textures.set(key,map);
    return map;
  }
  function flat(image){
    return mat(image,()=>new T.MeshBasicMaterial({map:tex(image),alphaTest:.48,side:T.DoubleSide}));
  }
  const ivory=new T.MeshLambertMaterial({color:'#e3d2b4'});
  const gold=new T.MeshPhongMaterial({color:'#d1a058',shininess:52,specular:0xffcf87,side:T.DoubleSide});
  const leatherMap=tex(hideTexture());leatherMap.wrapS=leatherMap.wrapT=T.RepeatWrapping;
  leatherMap.repeat.set(10,1);
  const leather=new T.MeshPhongMaterial({map:leatherMap,color:'#684e49',shininess:27,specular:0x786057,side:T.DoubleSide});
  const walnut=new T.MeshPhongMaterial({color:'#482222',shininess:36,specular:0x986646,side:T.DoubleSide});
  const dark=new T.MeshLambertMaterial({color:'#140f18',side:T.DoubleSide});
  const shade=new T.MeshBasicMaterial({map:tex(shadowTexture()),transparent:true,depthWrite:false,opacity:.84});
  const dealer=flat(buttonArt());
  let view,layout,prefs,distance,tilt,cos,sin,home,baseKey,cloth,deckWidth,anims=[];
  function plane(u,v){
    const sy=(.5-v)*layout.h;
    const y=sy/(cos-sy*sin/distance),factor=1+y*sin/distance;
    return {x:(u-.5)*layout.w*factor,y,factor};
  }
  function screen(u,v,z=0){
    const factor=1-z/distance;
    return new T.Vector3((u-.5)*layout.w*factor,(.5-v)*layout.h*factor,z);
  }
  function point(u,v,z=0){
    const p=plane(u,v);
    return new T.Vector3(p.x,p.y,z*p.factor).applyAxisAngle(new T.Vector3(1,0,0),-tilt);
  }
  function mesh(group,geo,material){
    const object=new T.Mesh(geo,material);
    group.add(object);return object;
  }
  function rebuild(){
    for(const child of base.children)child.geometry.dispose();
    base.clear();
    if(cloth){cloth.map.dispose();cloth.dispose()}
    const {w,h,portrait}=layout;
    distance=Math.max(h*1.95,w*1.05);
    tilt=portrait ? 0.53:.80;sin=Math.sin(tilt);cos=Math.cos(tilt);
    Object.assign(camera,{aspect:w/h,fov:2*Math.atan(h/(2*distance))*180/Math.PI,far:distance*6});
    camera.position.z=distance;camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,2250/w,1740/h));
    renderer.setSize(w,h,false);
    const detail=160,depth=Math.min(h*.054,w*.04);
    const strip=(rows,material,isFelt=false)=>{
      const xyz=[],uv=[],indices=[];
      rows.forEach(([r,z],j)=>{
        for(let i=0;i<=detail;i++){
          const [u,v]=oval(layout,i/detail*tau,r);
          const p=point(u,v,z*depth);
          xyz.push(p.x,p.y,p.z);
          if(isFelt)uv.push(u,1-v);else uv.push(i/detail,j/(rows.length-1));
          if(i&&j){
            const n=j*(detail+1)+i,a=n-detail-1;
            indices.push(a-1,n-1,n,a-1,n,a);
          }
        }
      });
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geo.setIndex(indices);geo.computeVertexNormals();
      mesh(base,geo,material);
    };
    const map=new T.CanvasTexture(felt(layout,prefs.felt,home));
    map.colorSpace=T.SRGBColorSpace;
    cloth=new T.MeshBasicMaterial({map,side:T.DoubleSide});
    strip(Array.from({length:16},(_,i)=>[i*.94/15,0]),cloth,true);
    strip([[.985,-1.75],[1.011,-1.58],[1.012,-.62],[1.004,.08]],walnut);
    strip([[1.008,-1.45],[1.018,-1.39],[1.018,-1.25],[1.01,-1.23]],gold);
    strip([[1.009,-.63],[1.019,-.52],[1.019,-.38],[1.006,-.3]],gold);
    strip([[1.01,-.3],[1.017,-.21],[1.02,.08],[1.016,.34],[1.004,.53],[.986,.68],[.952,.78],[.929,.72],[.912,.53],[.903,.19],[.908,-.1]],leather);
    strip([[.991,.654],[.994,.64]],walnut);
    strip([[.91,.01],[.902,.134],[.896,.136],[.89,.025]],gold);
    strip([[.889,.055],[.879,.022]],dark);
    // Small brass seat markers inset in the padded rail.
    for(let i=0;i<16;i++){
      const [x,y]=oval(layout,(i+.5)*tau/16,.955);
      const stud=mesh(base,new T.SphereGeometry(1,10,6),gold);
      stud.position.copy(point(x,y,.76*depth));stud.rotation.x=-tilt;
      stud.scale.set(depth*.112,depth*.112,depth*.05);
    }
  }
  function shadow(u,v,w,h){
    const o=mesh(live,geometry('shadow',()=>new T.PlaneGeometry(1,1)),shade);
    o.position.copy(point(u,v,.6));
    const k=plane(u,v).factor;
    o.rotation.x=-tilt;o.scale.set(k*w,k*h,1);return o;
  }
  function cardObject(id,thick=false){
    const o=new T.Group();
    const face=flat(cardFace(id,prefs.deck,prefs.four));
    const back=flat(cardFace(-1,prefs.deck));
    const plane=geometry('card',()=>new T.PlaneGeometry(1,1.4));
    const top=mesh(o,plane,face);top.position.z=.003;
    const bottom=mesh(o,plane,back);bottom.position.z=-.004;bottom.rotation.y=Math.PI;
    if(thick){
      const edge=mesh(o,geometry('stack',()=>new T.BoxGeometry(.988,1.38,.21)),ivory);
      edge.position.z=-.105;
    }
    live.add(o);return o;
  }
  function chips(u,v,value,diameter,count,moving=false){
    const factor=plane(u,v).factor;
    const isButton=value===-1;
    const side=isButton?ivory:mat('edge'+value,()=>new T.MeshLambertMaterial({map:tex(chipArt(value,true))}));
    const cap=isButton?dealer:flat(chipArt(value));
    const cylinder=geometry('chips'+count,()=>{
      const g=new T.CylinderGeometry(.5,.5,.135*count,36,count, false,Math.PI);
      const uv=g.attributes.uv;
      for(let i=0;i<=count;i++)for(let j=0;j<37;j++)uv.setY(i*37+j,count-i);
      return g;
    });
    if(!isButton)side.map.wrapT=T.RepeatWrapping;
    const pile=mesh(live,cylinder,[side,cap,side]);
    pile.scale.setScalar(factor*diameter);
    pile.rotation.x=Math.PI/2-tilt;
    pile.rotation.y=Math.PI/2;
    pile.position.copy(point(u,v,diameter*.068*count+1));
    if(!moving)shadow(u+.003,v+.005,diameter*1.42,diameter*1.42);
    return pile;
  }
  function stack(x,y,value,d,limit=3){
    if(!value)return;
    let col=0;
    for(let i=denominations.length-1;i>=0&&col<limit;i--){
      const n=Math.floor(value/denominations[i]);
      if(!n)continue;
      value%=denominations[i];
      chips(x+col*d*.91/layout.w,y+(col%2)*d*.21/layout.h,i,d,Math.min(10,n));
      col++;
    }
    if(!col)chips(x,y,0,d,1);
  }
  function deal(id,u,v,w,rotation,cue,depth=2,handIndex=null){
    const o=cardObject(id),isHand=handIndex!==null;
    const sign=handIndex?1:-1;
    const start=point(...layout.deck,deckWidth*.25),target=point(u,v,depth);
    const size=w*plane(u,v).factor,fromSize=deckWidth*plane(...layout.deck).factor;
    const shade=shadow(u+.003,v+.006,w*1.41,w*2.1);
    const ground=shade.position.clone();
    let fingers,held,grip;
    if(isHand){
      const key=prefs.skin+':'+handIndex;
      if(!hands.has(key))hands.set(key,hand(sign,prefs.skin));
      fingers=hands.get(key);o.add(fingers);
      const scale=layout.hole*(home?1.08:1),z=distance*.35;
      held=screen(.5+sign*.419*scale/layout.w,home ? 0.905:.895,z+handIndex*4);
      grip=scale*(1-z/distance);
    }
    function draw(ms){
      const {visible,travel,arc,turn,up,lift}=cardPose(cue,ms,isHand);
      o.visible=visible;
      shade.visible=visible&&(!isHand||lift<.75);
      if(!visible)return;
      const bend=arc*layout.h*.054;
      o.position.lerpVectors(start,target,travel);
      o.position.y+=bend;
      o.position.z+=arc*deckWidth*.8+up*w*.62;
      shade.position.lerpVectors(start,ground,travel);
      shade.position.y+=bend;
      const k=mix(fromSize,size,travel);
      o.scale.set(k,k*mix(1,1.02/cos,travel),k);
      o.rotation.set(-tilt,id>=0?Math.PI*(1-turn):0,mix(-.23,rotation,travel)+arc*.55);
      if(isHand){
        o.position.lerp(held,lift);
        o.position.y+=up*grip*.16;
        o.scale.lerp(new T.Vector3(grip,grip,grip),lift);
        o.rotation.x=mix(-tilt,-.135,lift);
        o.rotation.y=sign*(Math.PI*(1-turn)+.08*turn);
        o.rotation.z=mix(o.rotation.z,-sign*.145,lift);
        fingers.visible=turn>.54;
        fingers.position.y=-Math.max(0,(1-turn)*2.6);
      }
    }
    if(cue?.pitch!=null||cue?.turn!=null)anims.push(draw);
    else draw(0);
  }
  function privateCards(ids,pair){
    const width=layout.rival*1.42;
    ids.forEach((id,i)=>deal(id,.5+(i-.5)*width/layout.w,.811,width,(.5-i)*.15,pair?.[i],5+i*3,i));
  }
  function build(old,change){
    live.clear();
    const {w,h,seats,chip,rival,deck,center,portrait,gap}=layout;
    deckWidth=Math.min(h*.132,w*(portrait ? 0.102:.066));
    const pack=cardObject(-1,true);
    pack.position.copy(point(...deck,deckWidth*.215));pack.rotation.set(-tilt,0,-.23);
    pack.scale.setScalar(deckWidth*plane(...deck).factor);
    shadow(...deck,deckWidth*1.5,deckWidth*2.24);
    if(home){
      for(const [x,y,values] of [[.218,.85,[9,6,3]],[.778,.85,[5,9,4]],[.725,.454,[4,6]],[.225,.49,[3,4]]]){
        if(portrait&&y<.7)continue;
        values.forEach((n,i)=>chips(x+(i-1)*chip*1.06/w,y+(i%2)*.021,(n+i)%6,chip*1.32,n));
      }
      privateCards([51,38],null);return;
    }
    const {state,me,plan}=view;
    const newHand=!old||old.hand!==state.hand;
    const pot=state.pot||state.result?.pot||0;
    if(pot)stack(.5-chip/w*3.05,layout.pot[1],pot,chip*.59,2);
    for(let i=0;i<state.board.length;i++){
      const [u,v]=layout.board[i];
      deal(state.board[i],u,v,gap*.89,0,plan?.board[i],6);
    }
    const previous=old?.players||[];
    for(let seat=0;seat<state.players.length;seat++){
      const p=state.players[seat],loc=seats[seat];
      if(p.stack&&seat!==me&&!p.revealed){
        const [u,v]=loc.cards;
        const direction=u>.5?1:-1;
        const edge=Math.abs(u-.5)>.26;
        if(!portrait||seat===state.button&&!edge)stack(u+direction*rival*1.32/w-(direction<0?chip*.46/w:0),v+.02,p.stack,chip*.64,2);
      }
      if(seat===me){
        if(!portrait)stack(.245,.817,p.stack,chip*1.1);
        if(p.hole.length===2&&!p.folded)privateCards(p.hole,plan?.holes[seat]);
      }else if(p.hole.length===2&&!p.folded){
        const [cx,cy]=loc.cards;
        for(let j=0;j<2;j++){
          const id=p.hole[j],d=rival*(id<0 ? 1 : 1.08);
          deal(id,cx+(j-.5)*(id<0 ? .63 : 1.04)*d/w,cy,d,(.5-j)*.20,plan?.holes[seat][j],4+2*j);
        }
      }
      if(p.bet>0){
        const [u,v]=loc.bet;
        stack(u,v,p.bet,chip*.68,1);
        if(change&&!newHand&&p.bet>previous[seat]?.bet){
          const token=chips(u,v,1,chip*.71,1,true);
          const target=token.position.clone(),origin=point(...loc.pos,10);
          anims.push(ms=>{
            const t=progress(ms,0,320);
            token.position.lerpVectors(origin,target,ease(t));
            token.position.z+=Math.sin(t*Math.PI)*chip;
            token.rotation.z=5*t;token.visible=t<1;
          });
        }
      }
      if(seat===state.button)chips(...loc.dealer,-1,chip*.86,1);
    }
    if(plan?.prize!=null){
      for(const award of state.result.awards){
        const origin=point(...layout.pot,18);
        const to=award.seat===me?[.26,.84]:seats[award.seat].pos;
        for(let i=0;i<12;i++){
          const token=chips(.5,center,1+i%5,chip*.94,1,true);
          const end=point(...to,8+i*1.6);
          anims.push(ms=>{
            const {travel,arc,spread,visible}=prizePose(ms,plan.prize,i);
            token.visible=visible;
            if(!visible)return;
            token.position.lerpVectors(origin,end,travel);
            token.position.x+=spread*chip*2.3;
            token.position.y+=arc*chip*(1+i%4);
            token.position.z+=arc*chip*2.5;
            token.rotation.z=i+travel*5;
            token.rotation.x=Math.PI/2-tilt+arc*2;
          });
        }
      }
    }
  }
  function show(data){
    const nextKey=[data.layout.w,data.layout.h,data.lobby,data.prefs.felt].join(':');
    layout=data.layout;view=data;prefs=data.prefs;home=data.lobby;
    anims=[];
    if(baseKey!==nextKey){baseKey=nextKey;rebuild()}
    build(data.previous,!!data.plan);
    return ms=>{
      for(const draw of anims)draw(ms);
      renderer.render(scene,camera);
    };
  }
  return {show};
}
