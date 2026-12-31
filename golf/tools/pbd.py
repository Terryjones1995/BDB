import numpy as np, ctypes
_l=ctypes.CDLL('/home/claude/gfx/scripts/cloth.so'); P=lambda a:a.ctypes.data_as(ctypes.c_void_p)
def tri(F): return np.array([(f[0],f[i],f[i+1]) for f in F for i in range(1,len(f)-1)],np.int32)
def vnormals(x,T): n=np.cross(x[T[:,1]]-x[T[:,0]],x[T[:,2]]-x[T[:,0]]); o=np.zeros_like(x); [np.add.at(o,T[:,k],n) for k in range(3)]; return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-12)
def edges(F): s=set(); [s.add((min(f[i],f[(i+1)%len(f)]),max(f[i],f[(i+1)%len(f)]))) for f in F for i in range(len(f))]; return np.array(sorted(s),np.int32)
def constraints(F,n,stretch,shear,bend):
    """edges, face diagonals and two-away bend links"""
    e=edges(F); dg=[(f[0],f[2]) for f in F if len(f)==4]+[(f[1],f[3]) for f in F if len(f)==4]; nb=[[] for _ in range(n)]
    for a,b in e: nb[a].append(b); nb[b].append(a)
    q=set((min(a,b),max(a,b)) for a,b in dg)|set(map(tuple,e)); bl=set()
    for v in range(n):
        N=nb[v]
        for i in range(len(N)):
            for j in range(i+1,len(N)):
                a,b=min(N[i],N[j]),max(N[i],N[j])
                if (a,b) not in q: bl.add((a,b))
    E=np.concatenate([e,np.array(dg,np.int32).reshape(-1,2),np.array(sorted(bl),np.int32).reshape(-1,2)]).astype(np.int32); C=np.concatenate([np.full(len(e),stretch),np.full(len(dg),shear),np.full(len(bl),bend)]).astype(np.float32); return E,C,nb
def settle(x0,rest,F,pin,goal,bx,BF,steps=260,iters=14,dt=1/120.,g=9.8,damp=.985,thick=.0035,fric=.35,selfd=.005,ramp=80,stretch=1e-8,shear=4e-7,bend=2e-5,thickv=None,comprs=1.,seed=0):
    n=len(x0); E,C,nb=constraints(F,n,stretch,shear,bend); L=np.linalg.norm(rest[E[:,0]]-rest[E[:,1]],axis=1).astype(np.float32)
    o=np.random.default_rng(seed).permutation(len(E)); E,C,L=E[o].copy(),C[o].copy(),L[o].copy()
    T=tri(BF); bn=vnormals(bx,T).astype(np.float32); vt=[[] for _ in range(len(bx))]; [vt[v].append(i) for i,t in enumerate(T) for v in t]; vs=np.cumsum([0]+[len(a) for a in vt]).astype(np.int32); vi=np.array([a for b in vt for a in b],np.int32)
    ring=[set(a) for a in nb]; ring=[set().union(r,*[ring[j] for j in r])-{i} for i,r in enumerate(ring)]; rs=np.cumsum([0]+[len(a) for a in ring]).astype(np.int32); ri=np.array([a for b in ring for a in b],np.int32)
    x=x0.astype(np.float32).copy(); w=np.where(pin,0,1).astype(np.float32); G=goal.astype(np.float32).copy(); B=bx.astype(np.float32).copy(); tv=None if thickv is None else thickv.astype(np.float32).copy(); c=ctypes.c_float
    _l.settle(n,P(x),P(w),len(E),P(E),P(L),P(C),P(G),ramp,len(B),P(B),P(bn),len(T),P(T),P(vs),P(vi),steps,iters,c(dt),c(g),c(damp),c(thick),c(fric),c(selfd),P(rs),P(ri),None if tv is None else P(tv),c(comprs),None,None,None); return x.astype(float)
class Cloth:
    """same solver with everything that does not change worked out once, for running through an animation"""
    def __init__(s,rest,F,pin,BF,nb,stretch=1e-8,shear=4e-7,bend=2e-5,seed=0,cm=None,bm=None,maxd=None):
        n=s.n=len(rest); E,C,nbr=constraints(F,n,stretch,shear,bend); L=np.linalg.norm(rest[E[:,0]]-rest[E[:,1]],axis=1).astype(np.float32); o=np.random.default_rng(seed).permutation(len(E)); s.E,s.C,s.L=E[o].copy(),C[o].copy(),L[o].copy(); s.T=tri(BF)
        vt=[[] for _ in range(nb)]; [vt[v].append(i) for i,t in enumerate(s.T) for v in t]; s.vs=np.cumsum([0]+[len(a) for a in vt]).astype(np.int32); s.vi=np.array([a for b in vt for a in b],np.int32)
        ring=[set(a) for a in nbr]; ring=[set().union(r,*[ring[j] for j in r])-{i} for i,r in enumerate(ring)]; s.rs=np.cumsum([0]+[len(a) for a in ring]).astype(np.int32); s.ri=np.array([a for b in ring for a in b],np.int32); s.w=np.where(pin,0,1).astype(np.float32); s.cm=None if cm is None else np.asarray(cm,np.int32).copy(); s.bm=None if bm is None else np.asarray(bm,np.int32).copy(); s.maxd=None if maxd is None else np.asarray(maxd,np.float32).copy()
    def run(s,x,goal,bx,steps,iters=18,dt=1/120.,g=9.8,damp=.98,thick=.005,fric=.25,selfd=.009,comprs=1.):
        c=ctypes.c_float; x=x.astype(np.float32).copy(); G=goal.astype(np.float32).copy(); B=bx.astype(np.float32).copy(); bn=vnormals(bx,s.T).astype(np.float32)
        _l.settle(s.n,P(x),P(s.w),len(s.E),P(s.E),P(s.L),P(s.C),P(G),1,len(B),P(B),P(bn),len(s.T),P(s.T),P(s.vs),P(s.vi),steps,iters,c(dt),c(g),c(damp),c(thick),c(fric),c(selfd),P(s.rs),P(s.ri),None,c(comprs),None if s.cm is None else P(s.cm),None if s.bm is None else P(s.bm),None if s.maxd is None else P(s.maxd)); return x.astype(float)
