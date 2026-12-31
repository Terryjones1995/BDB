"""body as a Blender mesh, cutting patterns out of it, and the shoes"""
import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
import time,pickle; from bl_util import *; import bmesh; from mathutils.bvhtree import BVHTree
import swing as SW; from mh import *; from rig import norm as norm_, FING
class Body:
    def __init__(s,kind,BB): s.g=BB['g']; s.vt=BB['vt']; s.v=BB['v']; s.R=BB['rig']; s.J=s.R.J; s.W=BB['w']; s.kind=kind
    def j(s,b,tail=False): return s.J[b][1 if tail else 0]
    def obj(s,name,grp,sub=0):
        F=[[c[0] for c in q] for q in s.g[grp]]; used=np.unique(np.concatenate([np.array(f) for f in F])); idx=-np.ones(len(s.v),int); idx[used]=np.arange(len(used)); o=mesh_obj(name,y2z(s.v[used]),[idx[f] for f in F])
        for i,b in enumerate(s.R.names):
            w=s.W[used,i]; q=np.where(w>1e-4)[0]
            if len(q):
                vg=o.vertex_groups.new(name=b); [vg.add([int(a)],float(w[a]),'REPLACE') for a in q]
        if sub: md=o.modifiers.new('s','SUBSURF'); md.levels=md.render_levels=sub; md.boundary_smooth='PRESERVE_CORNERS'; apply(o)
        return o
def apply(o):
    bpy.context.view_layer.objects.active=o; dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg); old=o.data; o.modifiers.clear(); o.data=me; bpy.data.meshes.remove(old)
def co(o): a=np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co',a); return a.reshape(-1,3)
def weights_of(o,R):
    nm={g.index:R.i[g.name] for g in o.vertex_groups if g.name in R.i}; w=np.zeros((len(o.data.vertices),len(R.names)))
    for v in o.data.vertices:
        for q in v.groups:
            if q.group in nm: w[v.index,nm[q.group]]=q.weight
    return w/np.maximum(w.sum(1,keepdims=True),1e-9)
def cut_iso(o,phi,snap=.2):
    """keep the part of a mesh where phi>0, with a clean new edge along phi=0"""
    bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); ph={v:float(phi[v.index]) for v in bm.verts}
    for e in list(bm.edges):                                   # pull vertices that nearly touch the line onto it, so no slivers
        a,b=e.verts; pa,pb=ph[a],ph[b]
        if pa*pb<0:
            f=pa/(pa-pb)
            if f<snap: a.co=a.co.lerp(b.co,f); ph[a]=0.
            elif f>1-snap: b.co=a.co.lerp(b.co,f); ph[b]=0.
    for e in list(bm.edges):
        a,b=e.verts; pa,pb=ph[a],ph[b]
        if pa*pb<0: _,n=bmesh.utils.edge_split(e,a,pa/(pa-pb)); ph[n]=0.
    for f in list(bm.faces):
        z=[v for v in f.verts if ph[v]==0]; s=[ph[v] for v in f.verts]
        if len(z)>=2 and min(s)<0<max(s):
            for i in range(len(z)):
                for k in range(i+1,len(z)):
                    if f.is_valid and not any(z[k] in e.verts for e in z[i].link_edges if e in f.edges):
                        try: bmesh.utils.face_split(f,z[i],z[k]); break
                        except ValueError: pass
                else: continue
                break
    dead=[f for f in bm.faces if sum(ph[v] for v in f.verts)<=0]; bmesh.ops.delete(bm,geom=dead,context='FACES'); lo=[v for v in bm.verts if not v.link_faces]; bmesh.ops.delete(bm,geom=lo,context='VERTS'); bm.to_mesh(o.data); bm.free(); o.data.update()
def loops(o):
    """ordered boundary loops of a mesh object"""
    F=[list(f.vertices) for f in o.data.polygons]; c={(a,b) for f in F for a,b in zip(f,f[1:]+f[:1])}; nx={a:b for a,b in c if (b,a) not in c}; out=[]; seen=set()
    for s in nx:
        L=[]; q=s
        while q not in seen and q in nx: L.append(q); seen.add(q); q=nx[q]
        if L: out.append(L)
    return out
def ss_(a,b,x): t=np.clip((np.asarray(x,float)-a)/(b-a),0,1); return t*t*(3-2*t)
def shoe(B,R,sd):
    """a lofted golf shoe round the bare foot. returns verts, faces, the part each face belongs to, and bone weights per vertex"""
    sx=1 if sd=='L' else -1; v=B.v[:13380]; ft=v[(v[:,1]<.085)&(v[:,0]*sx>0)]; an=R.S['foot.'+sd][1]; to=R.S['toe.'+sd][1]; d=(to-an)*[1,0,1]; d/=np.linalg.norm(d); r=np.cross([0,1.,0],d); z=(ft-an)@d; z0,z1=z.min()-.010,z.max()+.016; L=z1-z0; o=an*[1,0,1]+d*z0; xs=(ft-an)@r; V=[];F=[];part=[]; P=lambda x,y,s:o+r*x+np.array([0,1.,0])*y+d*s*L
    S=np.r_[0,.008,.02,.05,.09,.14,.20,.27,.34,.41,.48,.55,.62,.69,.76,.83,.89,.94,.97,.99,1.]; wid=np.interp(S,[0,.02,.05,.09,.15,.3,.45,.6,.72,.84,.92,.975,1],[.0003,.018,.027,.0325,.0355,.0345,.0385,.0465,.0490,.0425,.0325,.0190,.0003]); 
    mid=np.array([np.interp(s,[0,.25,.5,.75,1],np.r_[0,0,np.median(xs[(z-z0)/L>.4]) if ((z-z0)/L>.4).any() else 0,np.median(xs[(z-z0)/L>.6]),np.median(xs[(z-z0)/L>.9])]) for s in S]); wid=wid*np.clip((np.percentile(xs[(z-z0)/L>.55],97)-np.percentile(xs[(z-z0)/L>.55],3))/2+.006,.044,.056)/.049
    hgt=np.interp(S,[0,.05,.12,.2,.3,.38,.45,.55,.66,.78,.9,1],[.070,.079,.077,.068,.066,.074,.083,.076,.062,.051,.044,.030]); sole=np.interp(S,[0,.3,.5,.8,1],[.021,.020,.017,.015,.017]); spring=np.interp(S,[0,.04,.65,.85,1],[.004,0,0,.003,.014]); n=len(S); M=9; op=(S>.045)&(S<.40)
    def grid(rows,names,close=False):
        b=len(V); m=len(rows[0]); V.extend([p for q in rows for p in q])
        for i in range(len(rows)-1):
            for j in range(m-1):
                q=names(i,j)
                if q: F.append([b+i*m+j,b+i*m+j+1,b+(i+1)*m+j+1,b+(i+1)*m+j]); part.append(q)
    rows=[]
    for i,s in enumerate(S):                                   # upper: side wall, over the top or down into the collar
        w,h,b0=wid[i],hgt[i],sole[i]+spring[i]; q=[]
        for a in np.linspace(0,1,M):
            if op[i]:
                if a<=.62: t=a/.62; x=w*(1-.20*t**1.8); y=b0-.004+(h-b0+.004)*t
                elif a<=.75: x=w*.80-.0055; y=h+.0005
                else: t=(a-.75)/.25; x=w*.80-.007; y=h-.030*t
            else: t=a*np.pi/2; x=w*np.cos(t)**.62; y=b0-.004+(h-b0+.004)*np.sin(t)**(.72 if s>.5 else .85)
            q.append((x,y))
        rows.append([P(mid[i]+x,y,s) for x,y in q]+[P(mid[i]-x,y,s) for x,y in q[-2::-1]])
    m=2*M-1; c=M-1
    def name(i,j):
        s=(S[i]+S[i+1])/2; k=min(j,m-2-j)
        if op[i] and op[i+1] and k>=c-1: return None          # the opening
        if s>.80: return 'toe'
        if .42<s<.70 and k>=c-2: return 'tongue'
        return 'saddle' if .36<s<.60 and k<=5 else 'upper'
    grid(rows,name)
    ring=[(1.035,0),(1.075,.35),(1.075,.8),(1.02,1.02)]; rs=[]
    for i,s in enumerate(S): w,b,u=wid[i],sole[i],spring[i]; q=[(w*a,u+b*e) for a,e in ring]; rs.append([P(mid[i],u,s)]+[P(mid[i]+x,y,s) for x,y in q]+[P(mid[i]+w*.9,u+b*1.02,s)]); 
    rs2=[]
    for i,s in enumerate(S): w,b,u=wid[i],sole[i],spring[i]; q=[(w*a,u+b*e) for a,e in ring]; rs2.append([P(mid[i],u,s)]+[P(mid[i]-x,y,s) for x,y in q]+[P(mid[i]-w*.9,u+b*1.02,s)])
    grid(rs,lambda i,j:'welt' if j==4 else 'sole'); a0=len(F); grid(rs2,lambda i,j:'welt' if j==4 else 'sole'); 
    for q in range(a0,len(F)): F[q]=F[q][::-1]
    def tube(pts,rad,nm,k=6):
        pts=np.array(pts); T=np.gradient(pts,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); rr=[]
        for p,t in zip(pts,T): u=np.cross(t,[.3,1,.2]); u/=np.linalg.norm(u); w=np.cross(t,u); rr.append([p+rad*(u*np.cos(q)+w*np.sin(q)) for q in np.linspace(0,2*np.pi,k+1)])
        grid(rr,lambda i,j:nm)
    top=lambda x,s:(lambda i:P(np.interp(s,S,mid)+x,np.interp(s,S,hgt)-.35*abs(x)**1.5*4+.0022,s))(0)
    for s in np.linspace(.455,.64,5): tube([top(x,s+.012*(1-abs(x)/.019)) for x in np.linspace(-.019,.019,7)],.0019,'lace')
    for q in(1,-1): tube([top(q*(.004+.018*np.sin(t*np.pi)),.452-.055*np.sin(t*np.pi*.92)*(1-.2*t))+np.array([0,.004*np.sin(t*np.pi),0]) for t in np.linspace(0,1,10)],.0016,'lace')
    leg=[]                                                      # sock up into the trouser leg
    for y in(.040,.062,.082,.105,.135): c_=an*[1,0,1]+np.array([0,y,0])+d*np.interp(y,[.04,.14],[-.002,-.008]); a_,b_=np.interp(y,[.04,.08,.14],[.030,.031,.036]),np.interp(y,[.04,.08,.14],[.046,.040,.042]); leg.append([c_+r*a_*np.cos(t)+d*b_*np.sin(t) for t in np.linspace(0,2*np.pi,19)])
    grid(leg,lambda i,j:'sock'); V=np.array(V); s=((V-o)@d)/L; tz=((to-o)@d)/L; w=[]
    for p,q in zip(V,s): t=float(ss_(tz-.05,tz+.13,q)); sh=float(ss_(.075,.13,p[1]))*(1-t); w.append({'toe':t,'shin':sh,'foot':max(0,1-t-sh)})
    c=V.mean(0)
    # make every part face outward
    nr=lambda f:np.cross(V[f[1]]-V[f[0]],V[f[2]]-V[f[0]]); 
    for nm,ref in(('upper',None),('sole',None)):
        pass
    G=[]
    for f,p_ in zip(F,part):
        ce=V[f].mean(0); q=ce-(o+d*(((ce-o)@d))+np.array([0,.035 if p_ not in('sock','lace') else ce[1],0]))
        if p_=='sole' and ce[1]<.012: q=np.array([0,-1.,0])
        if p_=='lace': q=None
        G.append(f if q is None or nr(f)@q>=0 else f[::-1])
    return V,G,part,w
