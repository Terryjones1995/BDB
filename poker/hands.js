import * as T from '../chess/vendor/three.module.min.js';

export const skinColors=['#eab38b','#c38154','#874930','#583226'];

// A tapered sweep keeps the finger joints continuous when the cards tilt.
// Coordinates are in card widths, with +Z toward the player.
function sweep(points,material){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p.slice(0,3))));
  const rings=(points.length-1)*5,sides=16,vertices=[],triangles=[];
  const axis=new T.Vector3(0,0,1);
  for(let i=0;i<=rings;i++){
    const t=i/rings,center=path.getPoint(t),tangent=path.getTangent(t);
    const normal=tangent.clone().cross(axis).normalize();
    const up=normal.clone().cross(tangent).normalize();
    const a=Math.min(Math.floor(i/5),points.length-2),f=i/5-a;
    const radius=T.MathUtils.lerp(points[a][3],points[a+1][3],f);
    const depth=T.MathUtils.lerp(points[a][4]??points[a][3],points[a+1][4]??points[a+1][3],f);
    for(let j=0;j<sides;j++){
      const theta=2*Math.PI*j/sides;
      const p=center.clone().addScaledVector(normal,Math.cos(theta)*radius).addScaledVector(up,Math.sin(theta)*depth);
      vertices.push(p.x,p.y,p.z);
      if(i){
        const v=i*sides+j,w=i*sides+(j+1)%sides;
        triangles.push(v-sides,v,w,w,w-sides,v-sides);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setIndex(triangles);geo.computeVertexNormals();
  return new T.Mesh(geo,material);
}

export function hand(side,skin){
  const group=new T.Group();
  const color=new T.Color(skinColors[skin]);
  const body=new T.MeshPhongMaterial({color,shininess:10,specular:0x241810,side:T.DoubleSide});
  const nail=new T.MeshPhongMaterial({color:color.clone().lerp(new T.Color('#ffd4bd'),.42),shininess:28,specular:0x453023});
  const darker=new T.MeshLambertMaterial({color:color.clone().multiplyScalar(.66),side:T.DoubleSide});
  const ball=(mat,x,y,z,w,h,d,angle=0)=>{
    const o=new T.Mesh(new T.SphereGeometry(1,22,16),mat);
    o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.z=angle;group.add(o);
  };
  group.scale.x=side;
  // Index and middle fingers support the back of the card.
  group.add(sweep([[.96,-.92,-.28,.175],[.77,-.55,-.24,.165],[.64,-.27,-.22,.109],
    [.57,-.13,-.185,.105],[.49,-.10,-.15,.088],[.31,-.17,-.14,.062],[.28,-.2,-.15,.007]],body));
  group.add(sweep([[.91,-.94,-.32,.17],[.8,-.62,-.25,.14],[.68,-.43,-.2,.104],
    [.56,-.31,-.166,.103],[.45,-.3,-.158,.085],[.33,-.34,-.15,.02]],darker));
  ball(body,.8,-.78,-.043,.30,.50,.213,.46);
  ball(body,1.02,-1.07,-.07,.31,.46,.238,.51);
  // The pad is on the player's side of the card, just across its outer edge.
  group.add(sweep([[.92,-.96,.044,.225,.166],[.747,-.697,.075,.196,.145],
    [.626,-.488,.116,.152,.132],[.54,-.33,.139,.136,.118],
    [.463,-.214,.14,.132,.115],[.39,-.145,.123,.104,.093],
    [.355,-.117,.106,.070,.064],[.337,-.105,.104,.003,.003]],body));
  ball(nail,.421,-.19,.246,.077,.10,.019,.75);
  const cuff=new T.MeshPhongMaterial({color:'#f4edda',shininess:8});
  const jacket=new T.MeshPhongMaterial({color:'#162437',shininess:12});
  group.add(sweep([[.9,-.94,-.065,.38,.30],[.995,-1.065,-.05,.39,.31],[1.07,-1.145,-.05,.40,.315]],cuff));
  group.add(sweep([[1.02,-1.1,-.055,.42,.32],[1.19,-1.36,-.05,.44,.37],[1.7,-1.85,-.07,.48,.39]],jacket));
  return group;
}
