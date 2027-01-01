"""a small kit for modelling buildings and props, and for baking sun and sky light into their corners.
x right, y up, z toward the front. Every face is cut into small squares so baked shadows have somewhere to land."""
import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
import bpy, numpy as np, math, json, struct, gzip
from mathutils.bvhtree import BVHTree; from mathutils import Vector
PLAIN,SIDING,STONE,SHINGLE,GLASS,WOOD,BRICK,METAL,CLOTH,PICTURE=range(10)
EL,AZ=math.radians(40),math.radians(-25); SUN=np.array([math.cos(EL)*math.cos(AZ),math.sin(EL),math.cos(EL)*math.sin(AZ)])      # same sun as scenery.js
n_=lambda v:np.asarray(v,float)/max(1e-12,np.linalg.norm(v))
hexc=lambda h:tuple(int(h[i:i+2],16)/255 for i in(1,3,5))
class Model:
    def __init__(s,cell=.7): s.V=[];s.N=[];s.C=[];s.M=[];s.F=[];s.U=[]; s.cell=cell; s.T=np.eye(4); s.sh=[]; s.stack=[]; s.flags=[]; s.spots=[]; s.floors=[]
    # placing
    def push(s,x=0,y=0,z=0,ry=0,sc=1.): s.stack.append(s.T.copy()); c,q=math.cos(ry),math.sin(ry); m=np.array([[c*sc,0,q*sc,x],[0,sc,0,y],[-q*sc,0,c*sc,z],[0,0,0,1]]); s.T=s.T@m; return s
    def pop(s): s.T=s.stack.pop(); return s
    def __enter__(s): return s
    def __exit__(s,*a): s.pop()
    def put(s,P,N,F,mat,col,uv=None):
        o=len(s.V); R=s.T[:3,:3]; P=np.asarray(P,float)@R.T+s.T[:3,3]; N=np.asarray(N,float)@R.T; N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9); s.V+=list(P); s.N+=list(N); c=hexc(col) if isinstance(col,str) else col; s.C+=[c]*len(P); s.M+=[mat]*len(P); s.U+=list(uv if uv is not None else np.zeros((len(P),2))); s.F+=[tuple(o+i for i in f) for f in F]
    def quad(s,a,b,c,d,mat,col,cell=None,uv=False):
        """a b c d counter-clockwise seen from outside"""
        a,b,c,d=[np.asarray(q,float) for q in(a,b,c,d)]; k=cell or s.cell; nu=max(1,min(60,int(math.ceil(max(np.linalg.norm(b-a),np.linalg.norm(c-d))/k)))); nv=max(1,min(60,int(math.ceil(max(np.linalg.norm(d-a),np.linalg.norm(c-b))/k)))); u=np.linspace(0,1,nu+1)[None,:,None]; v=np.linspace(0,1,nv+1)[:,None,None]; P=((a*(1-u)+b*u)*(1-v)+(d*(1-u)+c*u)*v).reshape(-1,3); n=n_(np.cross(c-a,d-b)); w=nu+1
        F=[]; [F.extend([(j*w+i,j*w+i+1,(j+1)*w+i+1),(j*w+i,(j+1)*w+i+1,(j+1)*w+i)]) for j in range(nv) for i in range(nu)]; U=None
        if uv: uu,vv=np.meshgrid(np.linspace(0,1,nu+1),np.linspace(0,1,nv+1)); U=np.stack([uu.ravel(),vv.ravel()],1)
        s.put(P,np.repeat(n[None],len(P),0),F,mat,col,U)
    def tri(s,a,b,c,mat,col,k=6):
        """a triangle, cut up"""
        a,b,c=[np.asarray(q,float) for q in(a,b,c)]; k=max(1,int(math.ceil(max(np.linalg.norm(b-a),np.linalg.norm(c-a),np.linalg.norm(c-b))/s.cell))); n=n_(np.cross(b-a,c-a)); P=[];ix={}
        for i in range(k+1):
            for j in range(k+1-i): ix[i,j]=len(P); P.append(a+(b-a)*i/k+(c-a)*j/k)
        F=[]
        for i in range(k):
            for j in range(k-i):
                F.append((ix[i,j],ix[i+1,j],ix[i,j+1]))
                if j<k-i-1: F.append((ix[i+1,j],ix[i+1,j+1],ix[i,j+1]))
        s.put(P,np.repeat(n[None],len(P),0),F,mat,col)
    def box(s,x0,x1,y0,y1,z0,z1,mat,col,skip='',cell=None,top=None):
        """skip: letters of faces to leave out. l r b t n(back) f(front). top: (mat,col) for the top face"""
        q=lambda *p:s.quad(*p,mat,col,cell); tm,tc=top or (mat,col)
        if 'f' not in skip: q((x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1))
        if 'n' not in skip: q((x1,y0,z0),(x0,y0,z0),(x0,y1,z0),(x1,y1,z0))
        if 'r' not in skip: q((x1,y0,z1),(x1,y0,z0),(x1,y1,z0),(x1,y1,z1))
        if 'l' not in skip: q((x0,y0,z0),(x0,y0,z1),(x0,y1,z1),(x0,y1,z0))
        if 't' not in skip: s.quad((x0,y1,z1),(x1,y1,z1),(x1,y1,z0),(x0,y1,z0),tm,tc,cell)
        if 'b' not in skip: q((x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1))
    def lathe(s,prof,mat,col,seg=16,a0=0,a1=2*math.pi,smooth=True,cols=None,mats=None):
        """spin (radius,height) points round the y axis. cols/mats: one per band"""
        prof=[np.array(p,float) for p in prof]; full=abs(a1-a0-2*math.pi)<1e-6; A=np.linspace(a0,a1,seg+1)
        for b,(p,q) in enumerate(zip(prof,prof[1:])):
            d=q-p; L=np.linalg.norm(d)
            if L<1e-9: continue
            nr=np.array([d[1],-d[0]])/L; k=max(1,int(math.ceil(L/s.cell))); P=[];N=[];F=[]
            for j in range(k+1):
                r,y=p+d*j/k
                for i,a in enumerate(A):
                    if smooth: P.append((math.sin(a)*r,y,math.cos(a)*r)); N.append((math.sin(a)*nr[0],nr[1],math.cos(a)*nr[0]))
                    else:
                        for g in(-1,1): m=a+g*(A[1]-A[0])/2; P.append((math.sin(a)*r,y,math.cos(a)*r)); N.append((math.sin(m)*nr[0],nr[1],math.cos(m)*nr[0]))
            w=(seg+1)*(1 if smooth else 2)
            for j in range(k):
                for i in range(seg): u,v=(i,i+1) if smooth else(i*2+1,i*2+2); F+=[(j*w+u,j*w+v,(j+1)*w+v),(j*w+u,(j+1)*w+v,(j+1)*w+u)]
            s.put(P,N,F,mats[b] if mats else mat,cols[b] if cols else col)
    def rod(s,a,b,r,mat,col,seg=8,r1=None):
        a,b=np.asarray(a,float),np.asarray(b,float); d=n_(b-a); u=n_(np.cross(d,[0,0,1.] if abs(d[2])<.9 else [1.,0,0])); w=np.cross(d,u); r1=r if r1 is None else r1; P=[];N=[]
        for q,R in((a,r),(b,r1)):
            for i in range(seg+1): t=2*math.pi*i/seg; k=math.cos(t)*u+math.sin(t)*w; P.append(q+k*R); N.append(k)
        s.put(P,N,[f for i in range(seg) for f in((i,i+1,seg+2+i),(i,seg+2+i,seg+1+i))],mat,col)
    def ball(s,c,r,mat,col,seg=14,rows=8,sy=1.):
        P=[];N=[]
        for j in range(rows+1):
            t=math.pi*j/rows
            for i in range(seg+1): a=2*math.pi*i/seg; k=np.array([math.sin(t)*math.sin(a),math.cos(t),math.sin(t)*math.cos(a)]); P.append(np.array(c)+k*[r,r*sy,r]); N.append(k)
        w=seg+1; s.put(P,N,[f for j in range(rows) for i in range(seg) for f in((j*w+i,(j+1)*w+i,(j+1)*w+i+1),(j*w+i,(j+1)*w+i+1,j*w+i+1))],mat,col)
    def gable(s,x0,x1,z0,z1,y,h,mat=SHINGLE,col='#4b5157',wall=SIDING,wcol='#efe9da',over=.55,th=.18,trim='#f7f4ea',ends='lr'):
        """pitched roof with its ridge along x"""
        zc=(z0+z1)/2; hz=(z1-z0)/2; sl=h/hz; X0,X1=x0-over,x1+over; ye=y-over*sl; r=y+h
        s.quad((X0,ye+th,z1+over),(X1,ye+th,z1+over),(X1,r+th,zc),(X0,r+th,zc),mat,col); s.quad((X1,ye+th,z0-over),(X0,ye+th,z0-over),(X0,r+th,zc),(X1,r+th,zc),mat,col)
        s.quad((X0,ye,z1+over),(X0,r,zc),(X1,r,zc),(X1,ye,z1+over),PLAIN,trim); s.quad((X1,ye,z0-over),(X1,r,zc),(X0,r,zc),(X0,ye,z0-over),PLAIN,trim)
        for zz,sg in((z1+over,1),(z0-over,-1)): a,b=(X0,X1) if sg>0 else(X1,X0); s.quad((a,ye-.06,zz),(b,ye-.06,zz),(b,ye+th,zz),(a,ye+th,zz),PLAIN,trim)
        for X,sg,k in((X1,1,'r'),(X0,-1,'l')):
            for za,zb in(((z1+over,zc),(zc,z0-over)) if sg>0 else((z0-over,zc),(zc,z1+over))):
                ya=ye if abs(za-zc)>1e-6 else r; yb=ye if abs(zb-zc)>1e-6 else r; s.quad((X,ya-.10,za),(X,yb-.10,zb),(X,yb+th,zb),(X,ya+th,za),PLAIN,trim)
            x=x1 if sg>0 else x0
            if k in ends: s.tri((x,y,z1),(x,y,z0),(x,r,zc),wall,wcol) if sg>0 else s.tri((x,y,z0),(x,y,z1),(x,r,zc),wall,wcol)
        s.shade((x0+x1)/2,zc,(x1-x0)/2+over,hz*.35,r); s.shade((x0+x1)/2,zc,(x1-x0)/2+over,hz+over,ye+h*.35)
    def hip(s,x0,x1,z0,z1,y,h,mat=SHINGLE,col='#4b5157',over=.6,th=.16,trim='#f7f4ea'):
        a,b,c,d=x0-over,x1+over,z0-over,z1+over; w=min(b-a,d-c)/2; ye=y-over*h/w*.6; zc=(c+d)/2; xc=(a+b)/2; r0,r1=((a+w,zc),(b-w,zc)) if b-a>d-c else((xc,d-w),(xc,c+w)); t=ye+th; R=y+h
        if b-a>d-c: p,q=(r0[0],R,zc),(r1[0],R,zc); s.quad((a,t,d),(b,t,d),q,p,mat,col); s.quad((b,t,c),(a,t,c),p,q,mat,col); s.tri((b,t,d),(b,t,c),q,mat,col); s.tri((a,t,c),(a,t,d),p,mat,col)
        else: p,q=(xc,R,r0[1]),(xc,R,r1[1]); s.quad((b,t,d),(b,t,c),q,p,mat,col); s.quad((a,t,c),(a,t,d),p,q,mat,col); s.tri((a,t,d),(b,t,d),p,mat,col); s.tri((b,t,c),(a,t,c),q,mat,col)
        s.box(a,b,ye-.06,t,c,d,PLAIN,trim,skip='t'); s.shade((a+b)/2,zc,(b-a)/2,(d-c)/2,ye+h*.3); s.shade(xc,zc,max(.3,(b-a)/2-w),max(.3,(d-c)/2-w),R)
    def window(s,x,y,z,w,h,ry=0,cols=2,rows=2,trim='#fbf9f2',shut=None,sill=True,glass='#26343d',arch=False):
        """centre of the bottom edge, facing +z before turning"""
        with s.push(x,y,z,ry):
            g=.035; s.quad((-w/2,0,g),(w/2,0,g),(w/2,h,g),(-w/2,h,g),GLASS,glass,cell=.9); t=.09; d=.085
            for a,b,c,e in((-w/2-t,w/2+t,h,h+t),(-w/2-t,w/2+t,-t,0),(-w/2-t,-w/2,0,h),(w/2,w/2+t,0,h)): s.box(a,b,c,e,0,d,PLAIN,trim,skip='n')
            for i in range(1,cols): q=-w/2+w*i/cols; s.box(q-.02,q+.02,0,h,g,.06,PLAIN,trim,skip='nbt')
            for i in range(1,rows): q=h*i/rows; s.box(-w/2,w/2,q-.02,q+.02,g,.06,PLAIN,trim,skip='nlr')
            if sill: s.box(-w/2-.16,w/2+.16,-t-.06,-t,0,.15,PLAIN,trim,skip='n')
            if shut: [s.box(a,b,-.02,h+.02,0,.06,WOOD,shut,skip='n') for a,b in((-w/2-t-.46,-w/2-t-.03),(w/2+t+.03,w/2+t+.46))]
    def flag(s,x,y,z,w=1.5): q=s.T@np.array([x,y,z,1]); s.flags.append([round(float(v),2) for v in(*q[:3],w)])
    def spot(s,x,y,z,ry=0.,sit=0):
        """somewhere a spectator can stand or sit, facing ry"""
        q=s.T@np.array([x,y,z,1]); d=s.T[:3,:3]@np.array([math.sin(ry),0,math.cos(ry)]); s.spots.append([round(float(v),2) for v in(*q[:3],math.atan2(d[0],d[2]))]+[sit])
    def floor(s,x0,x1,z0,z1,cut=0.):
        """paving or decking: no grass grows here. cut: corner to take off"""
        c=cut; P=[(x0+c,z0),(x1-c,z0),(x1,z0+c),(x1,z1-c),(x1-c,z1),(x0+c,z1),(x0,z1-c),(x0,z0+c)] if c else [(x0,z0),(x1,z0),(x1,z1),(x0,z1)]; s.floors.append([[round(float(v),2) for v in(s.T@np.array([x,0,z,1]))[[0,2]]] for x,z in P])
    def shade(s,cx,cz,hx,hz,h): p=[s.T@np.array([cx+a*hx,0,cz+b*hz,1]) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))]; s.sh.append([[round(float(q[0]),2),round(float(q[2]),2)] for q in p]+[round(float(h*np.linalg.norm(s.T[:3,1])+s.T[1,3]),2)])
def bake(m,ry=0.,rays=40,reach=9.,ground=True,free=False):
    """sun and sky at every corner, for a model that will stand turned by ry"""
    V,N=np.array(m.V),np.array(m.N); F=m.F; B=BVHTree.FromPolygons([tuple(p) for p in V],F); c,q=math.cos(-ry),math.sin(-ry); su=np.array([c*SUN[0]+q*SUN[2],SUN[1],-q*SUN[0]+c*SUN[2]]); rng=np.random.default_rng(2); R=rng.normal(size=(rays,3)); R/=np.linalg.norm(R,axis=1,keepdims=True); js=[Vector(n_(su+rng.normal(size=3)*.035)) for _ in range(5)]; ao=np.ones(len(V)); so=np.zeros(len(V)); uq={}
    for i,(p,n) in enumerate(zip(V,N)):
        k=(tuple(np.round(p,3)),tuple(np.round(n,2)))
        if k in uq: ao[i],so[i]=ao[uq[k]],so[uq[k]]; continue
        uq[k]=i; o=Vector(p+n*.012); d=R*np.sign(R@n)[:,None]; w=d@n; hit=0.
        for j in range(rays):
            if ground and d[j,1]<0: hit+=w[j]*.45; continue
            r=B.ray_cast(o,Vector(d[j]),reach)
            if r[0] is not None: hit+=w[j]*(1-.55*r[3]/reach)
        ao[i]=1-hit/w.sum()
        if n@su>-.05: so[i]=np.mean([B.ray_cast(o,j,80.)[0] is None for j in js])
    m.sun,m.ao=(np.ones(len(V)) if free else so),ao; return m      # free: it turns, so it cannot carry its own shadows
def pack(models,path,extra=None):
    """models: name -> baked Model. one gz: a JSON index and the corners"""
    head={};blobs=[];off=0
    for nm,m in models.items():
        V,N,C,M,U=np.array(m.V),np.array(m.N),np.array(m.C),np.array(m.M),np.array(m.U); key=np.c_[np.round(V,3),np.round(N,2),np.round(C,2),M,np.round(m.sun,2),np.round(m.ao,2),np.round(U,3)]; _,ia,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); F=inv[np.array(m.F)]; F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])].astype(np.uint32); V,N,C,M,U,su,ao=V[ia],N[ia],C[ia],M[ia],U[ia],m.sun[ia],m.ao[ia]; lo=V.min(0); sc=(V.max(0)-lo).max()/65535; n=len(V)
        b=[np.c_[np.round((V-lo)/sc),np.zeros(n)].astype(np.uint16).tobytes(),np.c_[np.round(N*127),M].astype(np.int8).tobytes(),np.c_[np.round(np.clip(C,0,1)*255),np.zeros(n)].astype(np.uint8).tobytes(),np.c_[np.round(su*255),np.round(np.clip(ao,0,1)*255),np.round(np.clip(U,0,1)*255)].astype(np.uint8).tobytes(),F.tobytes()]; head[nm]=dict(n=n,i=int(F.size),off=off,lo=[round(float(x),4) for x in lo],sc=float(sc),shade=m.sh,flags=m.flags,spots=m.spots,floors=m.floors); [blobs.append(x) for x in b]; off+=sum(len(x) for x in b); print(nm,'corners',n,'triangles',F.size//3)
    head['_']=extra or {}; j=json.dumps(head,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); raw=struct.pack('<4sI',b'BDBL',len(j))+j+b''.join(blobs); g=gzip.compress(raw,9); open(path,'wb').write(g); print('raw',len(raw)//1024,'KB gz',len(g)//1024,'KB')
