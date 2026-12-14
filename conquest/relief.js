import {createPiece} from './pieces.js';
import * as T from '../chess/vendor/three.module.min.js';

// Tilted orthographic table. The front faces project onto the same coordinates
// as the accessible counters and the 2D hit areas used for small countries.
export function relief(canvas, shapes, width, height) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(1.6, Math.max(1.2,devicePixelRatio)));
  renderer.setSize(width,height,false);
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(0,width,height,0,1,5000);
  const tilt=.88, rise=Math.sqrt(1-tilt*tilt);
  camera.position.set(0,-1800*rise,1800*tilt);
  camera.lookAt(0,0,0);
  scene.add(new T.HemisphereLight(0xfffbeb,0x8bb3e8,1.8));
  const sun=new T.DirectionalLight(0xfff6df,1.86);
  sun.position.set(-.7,.5,1);
  scene.add(sun);
  const rim=new T.LineBasicMaterial({color:'#fae6b4',transparent:true,opacity:.83});
  const meshes=[];
  const side=new T.MeshLambertMaterial({color:'#274355'});
  for (const {id,polygons} of shapes) {
    const edges=[];
    const paths=polygons.map(poly=>{
      const points=poly.map(([x,y])=>new T.Vector2(x,(height-y)/tilt));
      points.forEach((p,i)=>{
        const q=points[(i+1)%points.length];
        edges.push(p.x,p.y,.34,q.x,q.y,.34);
      });
      return new T.Shape(points);
    });
    const depth=id===undefined?5:13;
    const geo=new T.ExtrudeGeometry(paths,{depth,bevelEnabled:false});
    geo.translate(0,0,-depth);
    const surface=new T.MeshLambertMaterial();
    const mesh=new T.Mesh(geo,[surface,side]);
    scene.add(mesh);
    const outline=new T.BufferGeometry();
    outline.setAttribute('position',new T.Float32BufferAttribute(edges,3));
    const border=new T.LineSegments(outline,rim);
    mesh.add(border);
    meshes.push({id,mesh,surface});
  }
  // The active counter stands on the raised tile. The other 47 use small
  // fixed portraits of these meshes so the board stays cheap to repaint.
  const models=new Map();
  let current=null;
  return (paint,from,to,piece)=>{
    for (const {id,mesh,surface} of meshes) {
      surface.color.set(paint(id));
      // Raise selected pieces clear of the table without moving their hit areas.
      const lifted=id===from||id===to;
      mesh.position.z=lifted?13:0;
      mesh.scale.z=lifted?2:1;
    }
    if(current)current.visible=false;
    if(piece){
      const key=piece.owner+'-'+piece.value;
      if(!models.has(key)){
        const model=createPiece(piece.value,piece.owner);
        models.set(key,model);
        scene.add(model);
      }
      current=models.get(key);
      current.visible=true;
      const [x,y]=piece.position;
      const r=piece.scale,z=38;
      current.position.set(x-3*r,(height-y-14*r-rise*z)/tilt,z);
      current.rotation.set(.73,-.35,0);
      current.scale.setScalar(25*r);
    }
    renderer.render(scene,camera);
  };
}
