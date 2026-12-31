import bpy, numpy as np, math
from mathutils import Vector, Matrix
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.render.threads_mode='AUTO'
    s.cycles.samples=24; s.cycles.use_denoising=True; s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'
    return s
def y2z(p): p=np.asarray(p,float); return np.stack([p[...,0],-p[...,2],p[...,1]],-1)   # y-up metres -> blender z-up
def z2y(p): p=np.asarray(p,float); return np.stack([p[...,0],p[...,2],-p[...,1]],-1)
def mesh_obj(name,verts,faces,mat=None,uv=None,smooth=True):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in verts],[],[tuple(int(i) for i in f) for f in faces]); me.update()
    if uv is not None: l=me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv',np.asarray(uv,np.float32).ravel())
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o
def mat(name,col,rough=.6,metal=0,sss=0,spec=.5,coat=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; b.inputs['Specular IOR Level'].default_value=spec
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(1,.35,.2); b.inputs['Subsurface Scale'].default_value=.01
    return m
def light_rig(bg=(.55,.7,.9),bgs=.7,sun=3.2,ang=(50,0,35)):
    s=bpy.context.scene; w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; n=w.node_tree.nodes['Background']; n.inputs[0].default_value=(*bg,1); n.inputs[1].default_value=bgs
    L=bpy.data.lights.new('sun','SUN'); L.energy=sun; L.angle=.02; L.color=(1,.95,.86); o=bpy.data.objects.new('sun',L); o.rotation_euler=[math.radians(a) for a in ang]; s.collection.objects.link(o); return o
def ground(z=0,col=(.12,.3,.06)):
    return mesh_obj('ground',[(-20,-20,z),(20,-20,z),(20,20,z),(-20,20,z)],[(0,1,2,3)],mat('ground',col,.9),smooth=False)
def shot(path,eye,look,w=700,h=900,lens=60,samples=24):
    s=bpy.context.scene; c=bpy.data.cameras.new('c'); c.lens=lens; o=bpy.data.objects.new('c',c); s.collection.objects.link(o)
    o.location=eye; d=Vector(look)-Vector(eye); o.rotation_euler=d.to_track_quat('-Z','Y').to_euler(); s.camera=o
    s.render.resolution_x=w; s.render.resolution_y=h; s.cycles.samples=samples; s.render.filepath=path; s.render.image_settings.file_format='PNG'
    bpy.ops.render.render(write_still=True); bpy.data.objects.remove(o)
