"""grow turf blade by blade and light it with the course's own sun, seen the way a golfer sees it.
ground: turf3.py ground KIND px spp out.npy   a tile looked at along the hole from EL degrees up, stretched back onto the ground, divided by what flat white ground would give
cards:  turf3.py cards KIND spp outdir       little clumps with see-through edges, for real blades near the camera
KIND: fair, rough, green"""
import sys,os,math,json; sys.path.insert(0,'/home/claude/gfx/scripts')
import numpy as np, bpy
from mathutils import Vector
from bl_util import reset
EL=27.; SUN_EL,SUN_AZ=40.,-25.        # game axes: y up, +z down the hole, +x to the player's left
K={ # tile m, blades per m2, length, width, lean, colours root/tip, dry share
 'fair':dict(T=1.0,n=42000,L=.0155,W=.0024,lean=.55,root=(.030,.050,.010),mid=(.088,.140,.030),tip=(.150,.205,.060),dry=.035,soil=(.055,.046,.022),hv=.25,clump=.25),
 'rough':dict(T=2.0,n=15000,L=.078,W=.0042,lean=.75,root=(.022,.038,.008),mid=(.068,.112,.024),tip=(.130,.180,.050),dry=.05,soil=(.045,.036,.018),hv=.45,clump=.75),
 'green':dict(T=.6,n=150000,L=.0058,W=.0011,lean=.6,root=(.040,.066,.016),mid=(.098,.152,.040),tip=(.150,.205,.070),dry=.02,soil=(.060,.052,.026),hv=.15,clump=.12)}
def tnoise(x,y,T,k,seed):
    """smooth noise that repeats every T metres, k cells across"""
    g=np.random.default_rng(seed).random((k,k)); u=(x/T%1)*k; v=(y/T%1)*k; i=np.floor(u).astype(int); j=np.floor(v).astype(int); a=u-i; b=v-j; a=a*a*(3-2*a); b=b*b*(3-2*b); G=lambda p,q:g[q%k,p%k]; return (G(i,j)*(1-a)+G(i+1,j)*a)*(1-b)+(G(i,j+1)*(1-a)+G(i+1,j+1)*a)*b
def blades(P,rng,x,z,T,seed,cut=None):
    """ribbons four segments long. returns verts (game axes), quads, colours"""
    n=len(x); d=tnoise(x,z,T,max(3,int(T/.16)),seed)*.6+tnoise(x,z,T,max(4,int(T/.07)),seed+1)*.4; hue=tnoise(x,z,T,4,seed+2); L=P['L']*(1-P['hv']+2*P['hv']*rng.random(n))*(1+P['clump']*(d-.5)*2); a=rng.random(n)*2*np.pi
    # blades in a tuft lean out from its middle, with a little comb along the hole
    dx=tnoise(x+.01,z,T,max(3,int(T/.16)),seed)-tnoise(x-.01,z,T,max(3,int(T/.16)),seed); dz=tnoise(x,z+.01,T,max(3,int(T/.16)),seed)-tnoise(x,z-.01,T,max(3,int(T/.16)),seed); ux=np.cos(a)-dx*14*P['clump']; uz=np.sin(a)-dz*14*P['clump']+.18; q=np.hypot(ux,uz)+1e-6; ux/=q; uz/=q
    lean=P['lean']*(.35+1.1*rng.random(n)); S=5; t=np.linspace(0,1,S); w=P['W']*(.7+.6*rng.random(n)); px=-uz; pz=ux; tw=(rng.random(n)-.5)*1.6; V=np.zeros((n,S*2,3)); C=np.zeros((n,S*2,3)); dry=rng.random(n)<P['dry']; val=.72+.56*rng.random(n); rt,md,tp=(np.array(P[k]) for k in('root','mid','tip'))
    for k in range(S):
        r=lean*t[k]**1.7*L; h=L*t[k]*(1-.30*lean*t[k]); ww=w*.5*np.clip(1.15-t[k]**3*1.1,.06,1); ca,sa=np.cos(tw*t[k]),np.sin(tw*t[k]); sx=px*ca+ux*sa; sz=pz*ca+uz*sa; cx=x+ux*r; cz=z+uz*r
        for s in(0,1): g=(s*2-1)*ww; V[:,k*2+s]=np.stack([cx+sx*g,h,cz+sz*g],1)
        c=(rt*(1-t[k]*2)+md*t[k]*2 if t[k]<.5 else md*(2-t[k]*2)+tp*(t[k]*2-1))[None]*val[:,None]*(1+(hue-.5)[:,None]*np.array([.42,.10,-.16])); c=np.where(dry[:,None],np.array([.30,.235,.105])*(.45+.75*t[k])*val[:,None],c); C[:,k*2]=C[:,k*2+1]=c
    if cut: V[...,1]=np.minimum(V[...,1],cut*(1+.06*rng.random((n,1))))
    F=np.array([[k*2,k*2+1,k*2+3,k*2+2] for k in range(S-1)]); return V.reshape(-1,3),(np.arange(n)[:,None,None]*S*2+F[None]).reshape(-1,4),C.reshape(-1,3)
def mesh(name,V,F,C,mat):
    me=bpy.data.meshes.new(name); me.vertices.add(len(V)); B=np.stack([V[:,0],-V[:,2],V[:,1]],1); me.vertices.foreach_set('co',B.astype(np.float32).ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.astype(np.int32).ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,4,dtype=np.int32)); me.polygons.foreach_set('loop_total',np.full(len(F),4,np.int32)); me.update(calc_edges=True)
    a=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[C,np.ones(len(C))].astype(np.float32).ravel()); me.materials.append(mat); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
def grassmat():
    m=bpy.data.materials.new('blade'); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); N=n.nodes.new; L=n.links.new; c=N('ShaderNodeVertexColor'); c.layer_name='Col'; d=N('ShaderNodeBsdfDiffuse'); t=N('ShaderNodeBsdfTranslucent'); g=N('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value=.38; g.inputs['Color'].default_value=(.9,1,.85,1); hs=N('ShaderNodeMix'); hs.data_type='RGBA'; hs.blend_type='MULTIPLY'; hs.inputs[0].default_value=1; hs.inputs[7].default_value=(1.5,1.25,.55,1); L(c.outputs[0],hs.inputs[6]); L(c.outputs[0],d.inputs[0]); L(hs.outputs[2],t.inputs[0]); m1=N('ShaderNodeMixShader'); m1.inputs[0].default_value=.36; L(d.outputs[0],m1.inputs[1]); L(t.outputs[0],m1.inputs[2]); fr=N('ShaderNodeFresnel'); fr.inputs[0].default_value=1.38; mu=N('ShaderNodeMath'); mu.operation='MULTIPLY'; mu.inputs[1].default_value=.55; L(fr.outputs[0],mu.inputs[0]); m2=N('ShaderNodeMixShader'); L(mu.outputs[0],m2.inputs[0]); L(m1.outputs[0],m2.inputs[1]); L(g.outputs[0],m2.inputs[2]); o=N('ShaderNodeOutputMaterial'); L(m2.outputs[0],o.inputs[0]); return m
def soilmat(col):
    m=bpy.data.materials.new('soil'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=1; b.inputs['Specular IOR Level'].default_value=0; return m
def scene(spp):
    s=reset(); s.view_settings.view_transform='Raw'; s.view_settings.look='None'; s.cycles.samples=spp; s.cycles.max_bounces=6; s.cycles.transmission_bounces=4; s.cycles.use_denoising=spp<200; s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_depth='16'; s.render.filter_size=1.1
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; nt=w.node_tree; bg=nt.nodes['Background']; tc=nt.nodes.new('ShaderNodeTexCoord'); sp=nt.nodes.new('ShaderNodeSeparateXYZ'); rp=nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'],sp.inputs[0]); nt.links.new(sp.outputs[2],rp.inputs[0]); rp.color_ramp.elements[0].position=.495; rp.color_ramp.elements[0].color=(.075,.115,.038,1); rp.color_ramp.elements[1].position=.505; rp.color_ramp.elements[1].color=(.42,.56,.80,1); mr=nt.nodes.new('ShaderNodeMath'); mr.operation='MULTIPLY_ADD'; mr.inputs[1].default_value=.5; mr.inputs[2].default_value=.5; nt.links.new(sp.outputs[2],mr.inputs[0]); nt.links.new(mr.outputs[0],rp.inputs[0]); nt.links.new(rp.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=1.
    L=bpy.data.lights.new('sun','SUN'); L.energy=4.6; L.angle=.012; L.color=(1,.945,.84); o=bpy.data.objects.new('sun',L); s.collection.objects.link(o); e,a=math.radians(SUN_EL),math.radians(SUN_AZ); g=(math.cos(e)*math.cos(a),math.sin(e),math.cos(e)*math.sin(a)); o.rotation_euler=Vector((g[0],-g[2],g[1])).to_track_quat('Z','Y').to_euler(); return s
def cam(s,at,el,w,h,px,py):
    """look along the hole (+z) from el degrees up, w x h metres in the picture plane"""
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.sensor_fit='HORIZONTAL'; c.ortho_scale=w; c.clip_end=50; o=bpy.data.objects.new('c',c); s.collection.objects.link(o); e=math.radians(el); d=np.array([0,-math.sin(e),math.cos(e)]); p=np.array(at)-d*10; o.location=(p[0],-p[2],p[1])
    # picture x must run to the player's right, which is -x in the game
    o.rotation_euler=Vector((d[0],-d[2],d[1])).to_track_quat('-Z','Y').to_euler(); s.camera=o; s.render.resolution_x=px; s.render.resolution_y=py; s.render.pixel_aspect_x=1; s.render.pixel_aspect_y=1; return o
def render(path): s=bpy.context.scene; s.render.filepath=path; bpy.ops.render.render(write_still=True); os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'; import cv2; a=cv2.imread(path,cv2.IMREAD_UNCHANGED); return a[...,[2,1,0]+([3] if a.shape[2]>3 else [])]
if __name__=='__main__':
    os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'; mode,kind=sys.argv[1:3]; P=K[kind]; rng=np.random.default_rng({'fair':1,'rough':2,'green':3}[kind]); T=P['T']
    if mode=='ground':
        px,spp,out=int(sys.argv[3]),int(sys.argv[4]),sys.argv[5]; s=scene(spp); n=int(P['n']*T*T); x=rng.random(n)*T; z=rng.random(n)*T; V,F,C=blades(P,rng,x,z,T,7); o=mesh('turf',V,F,C,grassmat())
        for i in(-1,0,1):
            for j in(-1,0,1):
                if i or j: q=bpy.data.objects.new('t',o.data); q.location=(i*T,-j*T,0); s.collection.objects.link(q)
        g=mesh('soil',np.array([[-3*T,0,-3*T],[4*T,0,-3*T],[4*T,0,4*T],[-3*T,0,4*T]]),np.array([[0,1,2,3]]),np.ones((4,3)),soilmat(P['soil'])); e=math.radians(EL); py=int(round(px*math.sin(e)*1.25)); py+=py%2; cam(s,(T/2,0,T/2),EL,T,0,px,py); s.render.pixel_aspect_y=1; s.render.pixel_aspect_x=1
        # the picture is T wide, and py rows cover T*sin(el): squeeze the pixels to fit exactly
        s.render.pixel_aspect_x=1; s.render.pixel_aspect_y=max(1e-3,(T*math.sin(e)/py)/(T/px));
        if s.render.pixel_aspect_y<1: s.render.pixel_aspect_x=1/s.render.pixel_aspect_y; s.render.pixel_aspect_y=1
        a=render('/home/claude/gfx/out/turf_%s.exr'%kind)[...,:3]; sun=np.array([1,.945,.84])*4.6/np.pi*math.sin(math.radians(SUN_EL)); flat=sun+np.array([.42,.56,.80]); import cv2; a=cv2.resize(a/flat,(px,px),interpolation=cv2.INTER_CUBIC); np.save(out,a.astype(np.float16)); m=a.mean((0,1)); print(kind,'effective albedo',m.round(4),'r/g',round(float(m[0]/m[1]),2),'b/g',round(float(m[2]/m[1]),2),'contrast',round(float((a@[.2126,.7152,.0722]).std()/(a@[.2126,.7152,.0722]).mean()),2))
    else:
        spp,out=int(sys.argv[3]),sys.argv[4]; os.makedirs(out,exist_ok=True); D={'fair':dict(w=.070,d=.022,n=170,h=.0235,L=.0165),'rough':dict(w=.26,d=.075,n=260,h=.130,L=.096),'green':None}[kind]; inf=[]
        for v in range(4):
            s=scene(spp); s.render.film_transparent=True; r2=np.random.default_rng(40+v+(9 if kind=='rough' else 0)); n=D['n']; u=(r2.random(n)+r2.random(n)*.6-.8)/.8 if kind=='rough' else r2.random(n)*2-1; x=u*D['w']*.5*(.86 if kind=='fair' else .62); z=(r2.random(n)-.5)*D['d']; Q={**P,'L':D['L'],'lean':P['lean']*(.8 if kind=='fair' else .9),'clump':.3}; V,F,C=blades(Q,r2,x,z,5.,90+v)
            if kind=='rough': V=V.reshape(n,-1,3); k=(1-.45*np.abs(u))[:,None]; V[...,1]*=k; V[...,0]+=u[:,None]*V[...,1]*.35; V=V.reshape(-1,3)
            mesh('c',V,F,C,grassmat()); e=14; W,H=D['w'],D['h']; px=512; py=int(px*H/W); cam(s,(0,H/2*.96,0),e,W,H,px,py); a=render(f'{out}/{kind}{v}.exr'); inf.append((a.shape,a[...,3].mean())); sun=np.array([1,.945,.84])*4.6/np.pi*math.sin(math.radians(SUN_EL)); a=a.astype(np.float32); a[...,:3]/=sun+np.array([.42,.56,.80]); np.save(f'{out}/{kind}{v}.npy',a.astype(np.float16))
        json.dump(dict(w=D['w'],h=D['h']),open(f'{out}/{kind}.json','w')); print(kind,inf)
