"""light the new trees and take their pictures. spr2.py outdir px_per_m samples names... ; views: L (sun from the left, a little behind the camera), B (sun from the left, ahead), T (from above)"""
import sys,os,json,time,math; sys.path.insert(0,'/home/claude/gfx/scripts')
import numpy as np, bpy
from mathutils import Vector
from bl_util import reset
import tree2
OUT,PPM,SPP=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]); names=sys.argv[4:] or list(tree2.MODELS); VW=os.environ.get('VIEWS','LBT'); A='/home/claude/gfx/dl/ez/pk/package/src/lib/assets/'; EL=math.radians(40); os.makedirs(OUT,exist_ok=True)
# leaf photo: file, colour matrix rows (r,g,b out of r,g,b in), how much light comes through
LEAF={'oak':('leaves/oak_color.png',[[1.02,.16,0],[.05,1.02,0],[0,.22,.62]],.46),'ash':('leaves/ash_color.png',[[1.05,.22,0],[.06,1.20,0],[0,.18,.60]],.46),'linden':('leaves/aspen_color.png',[[.16,.18,0],[.25,.27,0],[.028,.065,.34]],.46),'aspen':('leaves/aspen_color.png',[[.24,.26,0],[.34,.36,0],[.045,.09,.36]],.50),'pine':('leaves/pine_color.png',[[1.05,.14,0],[.06,1.12,.02],[0,.16,1.0]],.26)}
def setup():
    s=reset(); s.view_settings.view_transform='Raw'; s.view_settings.look='None'; s.render.film_transparent=True; s.cycles.max_bounces=8; s.cycles.transmission_bounces=6; s.cycles.transparent_max_bounces=40; s.cycles.use_denoising=True; s.cycles.denoising_prefilter='ACCURATE'; s.render.filter_size=1.05; s.cycles.sample_clamp_indirect=6
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; nt=w.node_tree; bg=nt.nodes['Background']; N=nt.nodes.new; tc=N('ShaderNodeTexCoord'); sp=N('ShaderNodeSeparateXYZ'); mr=N('ShaderNodeMath'); mr.operation='MULTIPLY_ADD'; mr.inputs[1].default_value=.5; mr.inputs[2].default_value=.5; rp=N('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'],sp.inputs[0]); nt.links.new(sp.outputs[2],mr.inputs[0]); nt.links.new(mr.outputs[0],rp.inputs[0]); nt.links.new(rp.outputs[0],bg.inputs[0]); e=rp.color_ramp.elements; e[0].position=.47; e[0].color=(.070,.105,.036,1); e[1].position=.52; e[1].color=(.52,.68,.92,1); q=e.new(1.); q.color=(.30,.44,.74,1)
    L=bpy.data.lights.new('sun','SUN'); L.energy=4.6; L.angle=.010; L.color=(1,.945,.84); o=bpy.data.objects.new('sun',L); s.collection.objects.link(o); return s,o
def aim_sun(o,az): d=Vector((math.cos(az)*math.cos(EL),math.sin(az)*math.cos(EL),math.sin(EL))); o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
def img(f,non=False): i=bpy.data.images.load(A+f,check_existing=True); i.colorspace_settings.name='Non-Color' if non else 'sRGB'; return i
def leafmat(k):
    f,M,tr=LEAF[k]; m=bpy.data.materials.new('leaf'); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); N=n.nodes.new; L=n.links.new; t=N('ShaderNodeTexImage'); t.image=img(f); t.image.alpha_mode='CHANNEL_PACKED'; t.interpolation='Linear'; sp=N('ShaderNodeSeparateColor'); L(t.outputs[0],sp.inputs[0]); cb=N('ShaderNodeCombineColor'); vc=N('ShaderNodeVertexColor'); vc.layer_name='Tint'
    for r in range(3):
        prev=None
        for c in range(3):
            if M[r][c]==0: continue
            q=N('ShaderNodeMath'); q.operation='MULTIPLY_ADD' if prev else 'MULTIPLY'; q.inputs[1].default_value=M[r][c]; L(sp.outputs[c],q.inputs[0]); 
            if prev: L(prev.outputs[0],q.inputs[2])
            prev=q
        L(prev.outputs[0],cb.inputs[r])
    mu=N('ShaderNodeMix'); mu.data_type='RGBA'; mu.blend_type='MULTIPLY'; mu.inputs[0].default_value=1; L(cb.outputs[0],mu.inputs[6]); L(vc.outputs[0],mu.inputs[7]); wm=N('ShaderNodeMix'); wm.data_type='RGBA'; wm.blend_type='MULTIPLY'; wm.inputs[0].default_value=1; wm.inputs[7].default_value=(1.5,1.3,.55,1); L(mu.outputs[2],wm.inputs[6])
    d=N('ShaderNodeBsdfDiffuse'); L(mu.outputs[2],d.inputs[0]); tl=N('ShaderNodeBsdfTranslucent'); L(wm.outputs[2],tl.inputs[0]); m1=N('ShaderNodeMixShader'); m1.inputs[0].default_value=tr; L(d.outputs[0],m1.inputs[1]); L(tl.outputs[0],m1.inputs[2]); g=N('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value=.46; g.inputs['Color'].default_value=(.95,1,.85,1); m2=N('ShaderNodeMixShader'); m2.inputs[0].default_value=.030; L(m1.outputs[0],m2.inputs[1]); L(g.outputs[0],m2.inputs[2]); tp=N('ShaderNodeBsdfTransparent'); cut=N('ShaderNodeMath'); cut.operation='GREATER_THAN'; cut.inputs[1].default_value=.5; L(t.outputs[1],cut.inputs[0]); m3=N('ShaderNodeMixShader'); L(cut.outputs[0],m3.inputs[0]); L(tp.outputs[0],m3.inputs[1]); L(m2.outputs[0],m3.inputs[2]); o=N('ShaderNodeOutputMaterial'); L(m3.outputs[0],o.inputs[0]); return m
def barkmat(k):
    m=bpy.data.materials.new('bark'); m.use_nodes=True; n=m.node_tree; b=n.nodes['Principled BSDF']; N=n.nodes.new; L=n.links.new; t=N('ShaderNodeTexImage'); t.image=img(f'bark/{k}_color_1k.jpg'); nm=N('ShaderNodeTexImage'); nm.image=img(f'bark/{k}_normal_1k.jpg',True); nn=N('ShaderNodeNormalMap'); nn.inputs[0].default_value=1.4; L(nm.outputs[0],nn.inputs['Color']); L(nn.outputs[0],b.inputs['Normal']); mu=N('ShaderNodeMix'); mu.data_type='RGBA'; mu.blend_type='MULTIPLY'; mu.inputs[0].default_value=1; mu.inputs[7].default_value={'oak':(1.0,.92,.84,1),'willow':(.80,.78,.74,1),'pine':(1.35,1.2,1.05,1),'birch':(1.15,1.13,1.08,1)}[k]; L(t.outputs[0],mu.inputs[6]); L(mu.outputs[2],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.95; b.inputs['Specular IOR Level'].default_value=.15; return m
def quads(name,V,F,U,mat,tint=None):
    me=bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co',np.stack([V[:,0],-V[:,2],V[:,1]],1).astype(np.float32).ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.astype(np.int32).ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,4,dtype=np.int32)); me.polygons.foreach_set('loop_total',np.full(len(F),4,np.int32)); me.polygons.foreach_set('use_smooth',[True]*len(F)); uv=me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv',U[F.ravel()].astype(np.float32).ravel()); me.update(calc_edges=True)
    if tint is not None: a=me.color_attributes.new('Tint','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[np.repeat(tint[:,None],3,1)*np.array([1,1,1]),np.ones(len(tint))].astype(np.float32).ravel())
    me.materials.append(mat); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
s,sun=setup(); cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; co=bpy.data.objects.new('c',cam); s.collection.objects.link(co); s.camera=co; s.cycles.samples=SPP; s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_depth='16'; s.render.image_settings.color_mode='RGBA'
for nm in names:
    lf,bk,mk=tree2.MODELS[nm]; T0=time.time(); (WV,WF,WU),(CV,CF,CU,CT)=mk().mesh(); objs=[quads('wood',WV,WF,WU,barkmat(bk)),quads('leaf',CV,CF,CU,leafmat(lf),CT)]; hx=np.percentile(np.abs(CV[:,0]),99.7)*1.03; hz=np.percentile(np.abs(CV[:,2]),99.7)*1.03; W=2*max(hx,hz)*1.01; H=max(np.percentile(CV[:,1],99.95)*1.015,WV[:,1].max()*1.0); z0=0.
    gr=bpy.data.meshes.new('g'); gr.from_pydata([(-60,-60,-.02),(60,-60,-.02),(60,60,-.02),(-60,60,-.02)],[],[(0,1,2,3)]); gm=bpy.data.materials.new('g'); gm.use_nodes=True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.070,.085,.030,1); gr.materials.append(gm); go=bpy.data.objects.new('g',gr); s.collection.objects.link(go); go.visible_camera=False; objs.append(go)
    for v in VW:
        k=1. if v=='L' else .5 if v=='B' else .30
        if v in 'LB':
            s.render.resolution_x=int(round(W*PPM*k)); s.render.resolution_y=int(round((H-z0)*PPM*k)); cam.ortho_scale=max(W,H-z0); co.location=(0,-60,(H+z0)/2); co.rotation_euler=(math.radians(90),0,0); aim_sun(sun,math.radians(180+22) if v=='L' else math.radians(180-42))
        else: s.render.resolution_x=s.render.resolution_y=int(round(W*PPM*k)); cam.ortho_scale=W; co.location=(0,0,60); co.rotation_euler=(0,0,0); aim_sun(sun,math.radians(90))
        s.render.filepath=f'{OUT}/{nm}_{v}.exr'; bpy.ops.render.render(write_still=True)
    json.dump(dict(w=float(W),h=float(H-z0)),open(f'{OUT}/{nm}.json','w')); print('TREE',nm,round(W,1),round(H,1),'cards',len(CT)//12,round(time.time()-T0),'s',flush=True)
    for o in objs: bpy.data.objects.remove(o)
