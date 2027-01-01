"""tailor the clothes on a body: cut -> loosen -> settle in the golf stance -> carry back to the bind pose"""
from dress import *; import pbd
from scipy.spatial import cKDTree
def subdiv(F,arr):
    """split every face into quads. arr: list of per-vertex arrays. original vertices keep their numbers"""
    n=len(arr[0]); e={}
    for f in F:
        for a,b in zip(f,f[1:]+f[:1]):
            k=(min(a,b),max(a,b))
            if k not in e: e[k]=n+len(e)
    m=n+len(e); G=[]
    for i,f in enumerate(F):
        for j in range(len(f)): a,b,p=f[j],f[(j+1)%len(f)],f[j-1]; G.append([a,e[(min(a,b),max(a,b))],m+i,e[(min(a,p),max(a,p))]])
    ek=np.array(list(e.keys())); return G,[np.concatenate([A,(A[ek[:,0]]+A[ek[:,1]])/2,np.array([A[f].mean(0) for f in F])]) for A in arr]
def uncrease(x,F,pin,it=8,lim=.35):
    """open up folds that are sharper than cloth can be: smooth only where neighbouring faces turn hard against each other"""
    x=x.copy(); n=len(x); ef={}
    for i,f in enumerate(F):
        for a,b in zip(f,f[1:]+f[:1]): ef.setdefault((min(a,b),max(a,b)),[]).append(i)
    E=np.array([k for k,v in ef.items() if len(v)==2]); P2=np.array([v for v in ef.values() if len(v)==2]); e=pbd.edges(F); I=np.r_[e[:,0],e[:,1]]; K=np.r_[e[:,1],e[:,0]]; d=np.bincount(I,minlength=n)[:,None]
    for _ in range(it):
        fn=norm_(np.array([np.cross(x[f[2]]-x[f[0]],x[f[-1]]-x[f[1]]) for f in F])); c=(fn[P2[:,0]]*fn[P2[:,1]]).sum(1); bad=np.zeros(n); np.maximum.at(bad,E[c<lim].ravel(),1.)
        for _ in range(2): q=bad.copy(); np.maximum.at(q,I,bad[K]*.75); bad=q
        bad[pin]=0; s=np.zeros((n,3)); np.add.at(s,I,x[K]); x+=(s/d-x)*(.55*bad)[:,None]
    return x
def tidy_edges(x,F,pin,it=10,reach=3):
    """even out the free edges (sleeve ends) and ease the cloth next to them into line"""
    x=x.copy(); n=len(x); e=pbd.edges(F); I=np.r_[e[:,0],e[:,1]]; K=np.r_[e[:,1],e[:,0]]; d=np.bincount(I,minlength=n)[:,None]; near=np.zeros(n)
    for L in face_loops(F):
        L=np.array(L)
        if pin[L].mean()>.5 or len(L)<8: continue
        q=x[L]; c=q.mean(0); r0=np.linalg.norm(q-c,axis=1).mean()
        for _ in range(it): q=(np.roll(q,1,0)+2*q+np.roll(q,-1,0))/4
        c=q.mean(0); q=c+(q-c)*(r0/np.linalg.norm(q-c,axis=1).mean()); x[L]=q; near[L]=1
    edge=near>0
    for _ in range(reach): z=near.copy(); np.maximum.at(z,I,near[K]*.72); near=z
    near[edge]=0; near[pin]=0
    for _ in range(6): s=np.zeros((n,3)); np.add.at(s,I,x[K]); x+=(s/d-x)*(.6*near)[:,None]
    return x
def arm_share(R,w,S): return sum(w[:,R.i[b+S]] for b in('arm.','armtw.','fore.','foretw.','hand.'))+.68*w[:,R.i['delt.'+S]]+.5*w[:,R.i['clav.'+S]]
def tags(R,w,hi=.62,lo=.34): l,r=arm_share(R,w,'L'),arm_share(R,w,'R'); return (np.maximum(l,r)<hi)*1+(l>lo)*2+(r>lo)*4        # each sleeve only ever meets its own arm
def leash(R,w,y,belt): a=np.maximum(arm_share(R,w,'L'),arm_share(R,w,'R')); return .030+.088*(1-.76*np.clip(a,0,1)**5)*np.clip((y-belt)/.07,0,1)
def grab(o,R): return z2y(co(o)),[list(f.vertices) for f in o.data.polygons],weights_of(o,R)
def relax(x,F,it,lam=.5,keep=None):
    e=pbd.edges(F); n=len(x); I=np.r_[e[:,0],e[:,1]]; K=np.r_[e[:,1],e[:,0]]; d=np.bincount(I,minlength=n)[:,None]
    for _ in range(it): s=np.zeros((n,3)); np.add.at(s,I,x[K]); y=x+(s/d-x)*lam; x=y if keep is None else np.where(keep[:,None],x,y)
    return x
def boundary(F,n):
    cnt={}
    for f in F:
        for a,b in zip(f,f[1:]+f[:1]): k=(min(a,b),max(a,b)); cnt[k]=cnt.get(k,0)+1
    b=np.zeros(n,bool); [b.__setitem__(list(k),True) for k,c in cnt.items() if c==1]; return b
def neckline(nk,p):
    """height of the shirt's neck edge above every point: high at the nape, over the shoulders, open at the throat"""
    t=np.arctan2(p[:,0],p[:,2]-nk[2]-.005); return nk[1]-.030-.017*np.cos(t)-.018*np.cos(2*t)
class Dresser:
    def __init__(s,kind):
        s.kind=kind; s.BB=SW.load_body(kind); s.R=R=s.BB['rig']; s.B=Body(kind,s.BB)
        s.c=c=SW.build(R,s.BB,'/home/claude/gfx/dl/mocap/64_10.bvh',SW.EV10,SW.FULL,.885,.02); SW.grip_pose(R,c.W); s.W,s.P=c.W[0],R.pos(c.W[:1],c.root[:1])[0]
        t=s.B.obj('tights1','helper-tights',sub=1); s.tb,s.tF,s.tw=grab(t,R); s.tp=R.skin(s.tb,s.tw,s.W,s.P); bpy.data.objects.remove(t); s.q=lambda b,t=False:s.B.j(b,t); s.belt=s.q('upperleg01.L')[1]+.105
    def pose(s,x,w): return s.R.skin(x,w,s.W,s.P)
    def unpose(s,x,w): return s.R.unskin(x,w,s.W,s.P)
    def polo(s,belt_ring):
        R=s.R; q=s.q; belt=s.belt; o=s.B.obj('polo0','helper-tights',sub=1); p,F,w=grab(o,R); ar=lambda w:sum(w[:,R.i[b+S]]*(.5 if b=='delt.' else 1) for b in('arm.','armtw.','fore.','foretw.','hand.','delt.') for S in 'LR'); armw=ar(w); phi=np.ones(len(p)); sh,nk=q('upperarm01.L'),q('neck01')
        for S,sx in(('L',1),('R',-1)): a=q('upperarm01.'+S); b=q('lowerarm01.'+S); ln=np.linalg.norm(b-a); d=(b-a)/ln; m=(p[:,0]*sx>0)&((p-a)@d>.02)&(armw>.45); phi[m]=np.minimum(phi[m],.74*ln-(p[m]-a)@d)
        ax=norm_(np.array([0,1.,.30])); n0=np.array([0,nk[1]-.04,nk[2]-.022]); yl=neckline(nk,p); m=(p[:,1]>nk[1]-.17)&(np.hypot(p[:,0],p[:,2]-nk[2]-.005)<.16); phi[m]=np.minimum(phi[m],yl[m]-p[m,1]); phi=np.minimum(phi,p[:,1]-(belt-.055)); cut_iso(o,phi); p,F,w=grab(o,R); bpy.data.objects.remove(o)
        n=pbd.vnormals(p,pbd.tri(F)); armw=ar(w); y=p[:,1]; up=np.clip((y-belt)/(sh[1]-belt),0,1); rr=lambda x:np.linalg.norm((x-n0)-((x-n0)@ax)[:,None]*ax,axis=1)
        off=.0065+.0150*np.sin(np.clip(1-up,0,1)*np.pi*.62)*(1-armw)+.0080*armw; off*=np.clip((y-(belt-.03))/.06,.3,1); bd=boundary(F,len(p))
        nk0=p[bd&(p[:,1]>nk[1]-.13)&(rr(p)<.115)]; dn=cKDTree(nk0).query(p)[0]; kn=.10*np.clip(1-dn/.050,0,1)**1.5; w=w*(1-kn[:,None]); w[:,R.i['neck']]+=kn      # the neckline follows the neck a little
        fit=relax(p+n*off[:,None],F,6,.5,keep=bd); k=np.clip((sh[1]-.14-fit[:,1])/(sh[1]-.14-belt),0,1); drop=np.zeros_like(fit); drop[:,1]=-.046*k; long=fit+drop; neck=bd&(fit[:,1]>nk[1]-.13)&(rr(fit)<.115); s.neck_n0,s.neck_ax=n0,ax; pin=(fit[:,1]<belt+.004)|neck; RV,RF,RW=belt_ring; off0=len(s.tp); BF=[list(f) for f in s.tF]+[[i+off0 for i in f] for f in RF]; bx=np.concatenate([s.tp,s.pose(RV,RW)])
        bm=np.concatenate([tags(R,s.tw),np.ones(len(RV),int)]); g=s.pose(fit,w); C1=pbd.Cloth(long,F,pin,BF,len(bx),bend=2.5e-5,cm=tags(R,w),bm=bm,maxd=leash(R,w,fit[:,1],belt)); x=C1.run(g,g,bx,300,18,thick=.0045,fric=.22); x=uncrease(x,F,pin); x=C1.run(x,g,bx,90,18,thick=.0045,fric=.3); s.po_c=dict(F=F,w=w,long=long,fit=fit,pin=pin,x=x,BF=BF)
        F2,(x2,long2,w2,fit2,nk2)=subdiv(F,[x,long,w,fit,neck[:,None].astype(float)]); w2/=w2.sum(1,keepdims=True); pin2=(fit2[:,1]<belt+.004)|(nk2[:,0]>.99)
        g2=s.pose(fit2,w2); C2=pbd.Cloth(long2,F2,pin2,BF,len(bx),bend=6e-5,shear=2e-7,cm=tags(R,w2),bm=bm,maxd=leash(R,w2,fit2[:,1],belt)); x2=np.where(pin2[:,None],g2,x2); x2=C2.run(x2,g2,bx,190,26,thick=.0040,selfd=.0045,fric=.3); x2=uncrease(x2,F2,pin2,it=6); x2=tidy_edges(x2,F2,pin2,6,2); x2=C2.run(x2,g2,bx,26,26,thick=.0042,selfd=.0045,fric=.4); BS=Surf(s.pose(RV,RW),RF); hem=np.where((fit2[:,1]<belt+.05)&~pin2)[0]
        for _ in range(3):                                       # the belt never shows through
            for i in hem:
                h_,n_,_,_=BS.near(x2[i]); q_=(x2[i]-h_)@n_
                if q_<.0040 and np.linalg.norm(x2[i]-h_)<.03: x2[i]+=n_*(.0042-q_)
        return dict(F=F,F2=F2,x=x2,w=w2,n=len(x),bind=s.unpose(x2,w2),rest=long2,fit=fit2,pin=pin,wc=w)
    def chinos(s,shoes):
        R=s.R; q=s.q; belt=s.belt; o=s.B.obj('ch0','helper-tights',sub=1); p,F,w=grab(o,R); aw_=sum(w[:,R.i[b+S]] for b in('arm.','armtw.','fore.','foretw.','hand.') for S in 'LR'); cut_iso(o,np.minimum(np.minimum(p[:,1]-.112,(belt+.014)-p[:,1]),(.3-aw_)*.3)); p,F,w=grab(o,R); n=pbd.vnormals(p,pbd.tri(F)); y=p[:,1]; hip,kn=q('upperleg01.L')[1],q('lowerleg01.L')[1]
        of=np.interp(y,[.11,.22,.36,kn,.70,.86,hip,belt+.02],[.036,.034,.027,.026,.021,.0145,.0105,.0065]); bd=boundary(F,len(p))&(y>.5); fit=relax(p+n*of[:,None],F,8,.5,keep=bd); x=fit.tolist(); w=w.tolist(); lp=loops(o); bpy.data.objects.remove(o); hit={(a,b) for f in F for a,b in zip(f,f[1:]+f[:1])}
        for L in lp:                                             # legs carry on straight down to the hem
            c=fit[L].mean(0)
            if c[1]>.3: continue
            sd='L' if c[0]>0 else 'R'; prev=list(L); ww=np.zeros(len(R.names)); ww[R.i['shin.'+sd]]=1; fwd=(prev[0],prev[1]) in hit
            for y1 in(.100,.089,.079,.070,.062,.056):
                cur=[]
                for i in L: a=np.array(x[i]); d=a-c; k=(.112-y1)/.056; cur.append(len(x)); x.append([a[0]+d[0]*.03*k,y1+.014*k*max(0,d[2]/.06),a[2]+d[2]*.08*k+.004*k]); w.append(ww.tolist())
                N=len(L)
                for i in range(N): a,b,c1,d1=prev[i],prev[(i+1)%N],cur[(i+1)%N],cur[i]; F.append([b,a,d1,c1] if fwd else [a,b,c1,d1])
                prev=cur
        x=np.array(x); w=np.array(w); w/=w.sum(1,keepdims=True); pin=x[:,1]>belt-.026; bx,BF=s.tp,[list(f) for f in s.tF]; off=len(bx)
        for V,SF,SW_ in shoes: bx=np.concatenate([bx,s.pose(V,SW_)]); BF+=[[i+off for i in f] for f in SF]; off+=len(V)
        y=pbd.settle(s.pose(x,w),x,F,pin,s.pose(x,w),bx,BF,steps=320,iters=18,bend=2.5e-5,thick=.0042,selfd=.008,fric=.3)
        F2,(y2,r2,w2)=subdiv(F,[y,x,w]); w2/=w2.sum(1,keepdims=True); pin2=r2[:,1]>belt-.026
        y2=pbd.settle(y2,r2,F2,pin2,y2,bx,BF,steps=220,iters=26,bend=6e-5,thick=.0038,selfd=.005,fric=.3,ramp=0,shear=2e-7); y2=uncrease(y2,F2,pin2,it=5); bind=s.unpose(y2,w2); k=np.clip((.44-r2[:,1])/.30,0,1); k=(k*k*(3-2*k))[:,None]; bind=bind*(1-k)+(r2+np.array([0,0,.002]))*k      # clean hems
        return dict(F=F,F2=F2,x=s.pose(bind,w2),w=w2,n=len(x),bind=bind,rest=r2)
    def shoe(s,sd):
        V,F,part,Ws=shoe(s.B,s.R,sd); w=np.zeros((len(V),len(s.R.names)))
        for i,d in enumerate(Ws):
            for b,x in d.items(): w[i,s.R.i[b+'.'+sd]]=x
        return V,[list(f) for f in F],part,w
def face_loops(F):
    """ordered boundary loops from a face list"""
    c={(a,b) for f in F for a,b in zip(f,f[1:]+f[:1])}; nx={a:b for (a,b) in c if (b,a) not in c}; out=[]; seen=set()
    for s_ in nx:
        L=[]; q=s_
        while q not in seen and q in nx: L.append(q); seen.add(q); q=nx[q]
        if L: out.append(L)
    return out
class Surf:
    """closest point queries on a mesh"""
    def __init__(s,x,F): s.x=x; s.T=pbd.tri(F); s.n=pbd.vnormals(x,s.T); s.b=BVHTree.FromPolygons([tuple(p) for p in x],[tuple(int(i) for i in t) for t in s.T])
    def near(s,p):
        h,n,i,d=s.b.find_nearest(Vector(p)); h=np.array(h); t=s.T[i]; a,b,c=s.x[t]; v0,v1,v2=b-a,c-a,h-a; d00,d01,d11,d20,d21=v0@v0,v0@v1,v1@v1,v2@v0,v2@v1; q=d00*d11-d01*d01+1e-18; v=(d11*d20-d01*d21)/q; w=(d00*d21-d01*d20)/q; return h,norm_(s.n[t[0]]*(1-v-w)+s.n[t[1]]*v+s.n[t[2]]*w),t,(1-v-w,v,w)
    def trace(s,p,d,L,ds=.004):
        """walk along the surface from p in direction d; returns points and normals at the distances L"""
        out=[]; cum=0; h,n,t,_=s.near(p); q=h; d=norm_(d-(d@n)*n); L=list(L)
        while L:
            while L and cum>=L[0]-1e-9: out.append((q.copy(),n.copy())); L.pop(0)
            if not L: break
            st=min(ds,L[0]-cum); h2,n2,t,_=s.near(q+d*st); e=h2-q; l=np.linalg.norm(e); d=norm_(e-(e@n2)*n2) if l>1e-6 else d; q,n=h2,n2; cum+=st
        return out
def strip(cols,close=False):
    n,m=len(cols),len(cols[0]); V=[p for c in cols for p in c]; F=[]
    for i in range(n if close else n-1):
        for j in range(m-1): a,b=i*m+j,((i+1)%n)*m+j; F.append([a,b,b+1,a+1])
    return np.array(V),F
def shell(V,F,N,t):
    n=len(V); G=[list(f) for f in F]+[[i+n for i in f[::-1]] for f in F]; cnt={(a,b) for f in F for a,b in zip(f,f[1:]+f[:1])}
    for (a,b) in cnt:
        if (b,a) not in cnt: G.append([b,a,a+n,b+n])
    return np.concatenate([V,V-N*t]),G
def outward(V,F,ref):
    c=np.array([V[f].mean(0) for f in F]); n=np.array([np.cross(V[f[1]]-V[f[0]],V[f[2]]-V[f[0]]) for f in F]); return [f[::-1] for f in F] if ((c-ref)*n).sum()<0 else F
def shirt_trim(D,po):
    """collar, placket, buttons and cuffs, built on the finished shirt in the bind pose"""
    out={}; S=Surf(po['bind'],po['F2']); ax,n0=D.neck_ax,D.neck_n0; fit=po['bind']; bd=boundary(po['F2'],len(fit)); r=(fit-n0)-((fit-n0)@ax)[:,None]*ax; rad=np.linalg.norm(r,axis=1); nk=np.where(bd&(fit[:,1]>n0[1]-.10)&(rad<.12))[0]
    fz=norm_(np.array([0,0,1.])-ax*ax[2]); fx=np.cross(ax,fz); th=np.arctan2(r[nk]@fx,r[nk]@fz); o=np.argsort(th); nk,th=nk[o],th[o]; T3=np.concatenate([th-2*np.pi,th,th+2*np.pi]); P3=np.concatenate([fit[nk]]*3); at=lambda a:np.array([np.interp(a,T3,P3[:,q]) for q in range(3)]); cols=[]; A=np.linspace(np.radians(9),np.radians(351),49)
    for a in A:
        a_=a if a<np.pi else a-2*np.pi; b=(at(a_-.06)+at(a_)*2+at(a_+.06))/4; rd=norm_(np.sin(a_)*fx+np.cos(a_)*fz); f=np.clip(1-abs(a_)/np.radians(62),0,1); f=f*f*(3-2*f); Lf=.034+.030*f; h=.027-.009*f; tilt=np.sign(a_)*(.55*f)*np.cross(ax,rd)
        pts=[b-ax*.004+rd*.002,b+ax*h*.35-rd*.003,b+ax*h*.75-rd*.007,b+ax*h-rd*.0055,b+ax*(h+.0015)-rd*.0010,b+ax*h*.86+rd*.0040]; s_=np.linspace(.009,Lf,6); tr=S.trace(b+rd*.003,rd+tilt,s_); cols.append(pts+[q+m*(.0030+.0040*np.exp(-(d-.009)/.008)) for d,(q,m) in zip(s_,tr)])
    V,F=strip(cols); F=outward(V,F,n0-ax*.02); out['collar_cage']=dict(V=V,F=F,nk=nk,th=th,A=A,m=len(cols[0]))
    b=at(0.); s_=np.linspace(0,.150,16); mid=S.trace(b,np.array([0,-1.,.15]),s_); cols=[]
    for x in(-.0170,-.0160,-.006,0,.006,.0160,.0170):
        c=[]
        for d,(q,m) in zip(s_,mid): lat=norm_(np.cross(np.array([0,1.,0]),m)); h,m2,_,_=S.near(q+lat*x); c.append(h+m2*(.0022 if abs(x)<.0165 else .0002))
        cols.append(c)
    V,F=strip(cols); out['placket']=(V,outward(V,F,np.array([0,V[:,1].mean(),-.05]))); bt=[]
    for d in(.052,.094):
        (q,m),=S.trace(b,np.array([0,-1.,.15]),[d]); m=norm_(m); u=norm_(np.cross(np.array([0,1.,0]),m)); w_=np.cross(m,u); o_=q+m*.0024; ring=lambda r_,h:[o_+m*h+r_*(np.cos(t)*u+np.sin(t)*w_) for t in np.linspace(0,2*np.pi,15)[:-1]]; V,F=strip([[a_,b_,c_,d_,o_+m*.0011] for a_,b_,c_,d_ in zip(ring(.0056,0),ring(.0058,.0014),ring(.0048,.0021),ring(.0036,.0013))],True); bt.append((V,outward(V,F,o_-m*.01)))
    out['buttons']=bt; cf=[]
    for sd,sx in(('L',1),('R',-1)):
        a_=D.q('upperarm01.'+sd); b_=D.q('lowerarm01.'+sd); d=norm_(b_-a_); e=[L for L in face_loops(po['F2']) if (fit[L][:,0]*sx).mean()>.2][0]; c=fit[e].mean(0); k=2 if len(e)>90 else 1; e=e[:len(e)//k*k]; q_=fit[e].copy(); cols=[]
        for _ in range(14): q_=(np.roll(q_,1,0)+2*q_+np.roll(q_,-1,0))/4
        for q in q_[::k]: out_=norm_(q-c-((q-c)@d)*d); tr=S.trace(q,-d,[.0005,.008,.016,.0225,.0232]); cols.append([q-out_*.0030-d*.012,q-out_*.0020+d*.0005,q+d*.0014,tr[0][0]+tr[0][1]*.0022]+[p_+m*.0022 for p_,m in tr[1:4]]+[tr[4][0]+tr[4][1]*.0002])
        V,F=strip(cols,True); tst=[f for i,f in enumerate(F) if i%7 in(4,5)]; cf.append((V,F if outward(V,tst,c) is tst else [f[::-1] for f in F]))
    out['cuffs']=cf; return out
def belt_parts(D,ch):
    out={}; C=Surf(ch['bind'],ch['F2']); by=D.belt-.004; ctr=np.array([0,by,ch['bind'][np.abs(ch['bind'][:,1]-by)<.01][:,2].mean()]); An=np.linspace(0,2*np.pi,73)[:-1]
    def waist(a): d=np.array([np.sin(a),0,np.cos(a)]); hit=C.b.ray_cast(Vector(ctr+d*.45),Vector(-d),.5); return np.linalg.norm((np.array(hit[0])-ctr)[[0,2]]) if hit[0] is not None else .15
    rr=np.array([waist(a) for a in An]); rr=np.maximum(rr,np.roll(rr,1)); rr=np.maximum(rr,np.roll(rr,-1)); rr=np.convolve(np.r_[rr[-3:],rr,rr[:3]],np.ones(7)/7,'valid')+.0035; dip=lambda a:-.008*np.cos(a)*(np.cos(a)>0); cols=[]
    for a,r_ in zip(An,rr): d=np.array([np.sin(a),0,np.cos(a)]); o_=ctr+[0,dip(a),0]; cols.append([o_+d*(r_-.004)+[0,y,0] if q else o_+d*(r_+.0002+z)+[0,y,0] for q,y,z in((1,-.0175,0),(0,-.0170,.0006),(0,-.0145,.0018),(0,.0145,.0018),(0,.0170,.0006),(1,.0175,0))])
    V,F=strip(cols,True); out['belt']=(V,outward(V,F,ctr)); o_=ctr+[0,dip(0),rr[0]+.0022]
    def bar(p,q,r_): d=norm_(q-p); u=norm_(np.cross(d,[0,0,1.])); w_=np.array([0,0,1.]); V,F=strip([[c_+r_*(u*np.cos(t)+w_*np.sin(t)*.8) for t in np.linspace(0,2*np.pi,7)] for c_ in(p,q)]); return V,outward(V,F,(p+q)/2)
    X,Y=.0215,.0225; cr=[np.array([x,y,0]) for x,y in((-X,-Y),(X,-Y),(X,Y),(-X,Y))]; out['buckle']=[bar(o_+cr[i],o_+cr[(i+1)%4],.0026) for i in range(4)]+[bar(o_+[-X,0,.001],o_+[X*.95,0,.003],.0018)]; lo=[]
    for a in np.radians([32,-32,95,-95,150,-150,180]):
        i=int(round((a%(2*np.pi))/(2*np.pi)*72))%72; d=np.array([np.sin(a),0,np.cos(a)]); t=np.array([np.cos(a),0,-np.sin(a)]); oo=ctr+[0,dip(a),0]+d*rr[i]; V,F=strip([[oo+t*x+d*z+[0,y,0] for y,z in((-.026,-.004),(-.0215,.0022),(0,.0042),(.0215,.0022),(.026,-.004))] for x in(-.0048,-.0042,.0042,.0048)]); lo.append((V,outward(V,F,ctr)))
    out['loops']=lo; return out
def near_weights(V,x,w): d,i=cKDTree(x).query(V,k=4); k=1/(d+1e-4); k/=k.sum(1,keepdims=True); q=(w[i]*k[:,:,None]).sum(1); return q/q.sum(1,keepdims=True)

KEYS=[('P2','P3',0.),('P3','P4',.42),('P4','P5',0.),('P5','P6',0.),('P7','P75',0.),('P8','P9',0.),('P9','P95',0.),('P10','rest',0.),('rest','end',0.),('end','end',0.)]
ACTS={'cheer':[.30,.50,.72,.92,3.1],'sulk':[.45,1.2],'pcheer':[.30,.50,.72,.92,3.1],'psulk':[.45,1.2],'wait':[0.]}
def act_times(kn):
    """for the game: at which second of each performance which shirt shape is worn (0 = as cut)"""
    ix=lambda a,i:kn.index((a,i))+1; end=kn.index('end>end')+1; ch=lambda a,z:[[0,z],[.30,ix(a,0)],[.50,ix(a,1)],[.72,ix(a,2)],[.92,ix(a,3)],[1.30,ix(a,2)],[1.9,ix(a,2)],[3.0,ix(a,4)]]; sl=lambda a,z:[[0,z],[.45,ix(a,0)],[1.2,ix(a,1)]]
    return dict(cheer=ch('cheer',end),sulk=sl('sulk',end),pcheer=ch('pcheer',0),psulk=sl('psulk',0),wait=[[0,ix('wait',0)]])
def swing_cloth(D,po,ring,step=2):
    """carry the shirt through the whole swing and every performance, a couple of frames at a time so the arms never leave the sleeves, and keep its shape at the key moments. returns [(name, offsets from plain skinning per cage vertex, change of normal, W, P)]"""
    from react import reactions,slerp
    R,c,Q=D.R,D.c,D.po_c; F,w,pin=Q['F'],Q['w'],Q['pin']; n=len(Q['x']); base=po['bind'][:n]; T=pbd.tri(F); RV,RF,RW=ring; bn=pbd.vnormals(base,T); out=[]; hem=np.where((Q['fit'][:,1]<D.belt+.045)&(Q['fit'][:,1]>D.belt+.010)&~pin)[0]
    S=pbd.Cloth(Q['long'],F,pin,Q['BF'],len(D.tb)+len(RV),bend=2.5e-5,cm=tags(R,w),bm=np.concatenate([tags(R,D.tw),np.ones(len(RV),int)]),maxd=leash(R,w,base[:,1],D.belt)); te=pbd.edges(D.tF); tI,tK=np.r_[te[:,0],te[:,1]],np.r_[te[:,1],te[:,0]]; td=np.maximum(np.bincount(tI,minlength=len(D.tb)),1)[:,None]; ta=np.maximum(arm_share(R,D.tw,'L'),arm_share(R,D.tw,'R')); soft_=(np.clip(ta/.12,0,1)*np.clip((1.02-ta)/.10,0,1))[:,None]*.62
    def body(W,P,k):
        """the body as a collider, with the shoulders rounded off where plain skinning leaves them pointed"""
        x=R.skin(D.tb,D.tw,W,P)
        for _ in range(10): q=np.stack([np.bincount(tI,x[tK,j],len(x)) for j in range(3)],1)/td; x=x+(q-x)*soft_*k
        return np.concatenate([x,R.skin(RV,RW,W,P)])
    def run(WW,PP,keys,x,k0=1.,tag=''):
        """keys: {frame: name}. x: where the cloth is at frame 0"""
        sk0=R.skin(base,w,WW[0],PP[0]); x=sk0.copy() if x is None else x.copy(); t=0; last=max(keys); fr=sorted(keys)
        def keep(t,x):
            W,P=WW[t],PP[t]; sk=R.skin(base,w,W,P); bx=body(W,P,min(1,k0+t/40.)); y=S.run(x,sk,bx,60,20,thick=.0060,fric=.25); y=uncrease(y,F,pin,it=9,lim=.45); y=S.run(y,sk,bx,20,20,thick=.0060,fric=.35); y=tidy_edges(y,F,pin); y=S.run(y,sk,bx,5,20,thick=.0060,fric=.5); y=tidy_edges(y,F,pin,5,2); BS=Surf(R.skin(RV,RW,W,P),RF)
            for _ in range(3):                                   # the belt never shows through the hem
                for i in hem:
                    h_,n_,_,_=BS.near(y[i]); q_=(y[i]-h_)@n_
                    if q_<.0085 and np.linalg.norm(y[i]-h_)<.035: y[i]+=n_*(.0090-q_)
            dl=y-sk; n0=norm_(R.skin(base+bn*.01,w,W,P)-sk); out.append((keys[t],dl,pbd.vnormals(y,T)-n0,W.copy(),P.copy())); m=np.linalg.norm(dl,axis=1); print(tag,keys[t],'frame',t,'moved up to',round(float(m.max()*100),1),'cm, typical',round(float(np.median(m)*1000),1),'mm',flush=True); return y
        if 0 in keys: x=keep(0,x)
        while t<last:
            t1=min([t+step]+[k for k in fr if k>t]); W,P=WW[t1],PP[t1]; sk=R.skin(base,w,W,P); bx=body(W,P,min(1,k0+t1/40.)); v=np.linalg.norm(sk-sk0,axis=1).max(); x=S.run(x+(sk-sk0),sk,bx,int(np.clip(v/.006,4,14)),18,thick=.0060,fric=.25); t=t1; sk0=sk
            if t in keys: x=keep(t,x)
        return x
    end=run(c.W,c.P,{int(round(c.E[a]+(c.E[b]-c.E[a])*f)):a+'>'+b for a,b,f in KEYS},None,0.); pt=SW.swing_of(R,D.BB,'putt'); A=reactions(R,D.BB,c,pt); fr=lambda a:{int(round(t*120)):(a,i) for i,t in enumerate(ACTS[a])}
    for a in('cheer','sulk'): run(A[a].W,A[a].P,fr(a),end,1.,a)
    for a in('pcheer','psulk'): run(A[a].W,A[a].P,fr(a),None,0.,a)
    par=R.par; loc=lambda X:np.stack([X[i] if p<0 else X[p].T@X[i] for i,p in enumerate(par)]); L0,L1=loc(pt.W[0]),loc(A['wait'].W[0]); WW=[]; rt=[]                          # from the stance up to standing
    for i in range(61):
        L=slerp(L0,L1,(lambda t:t*t*(3-2*t))(i/60)); W=L.copy()
        for k,p in enumerate(par): W[k]=L[k] if p<0 else W[p]@L[k]
        WW.append(W); rt.append(pt.root[0]+(A['wait'].root[0]-pt.root[0])*i/60)
    WW=np.array(WW); run(WW,R.pos(WW,np.array(rt)),{60:('wait',0)},None,0.,'wait'); return out
def swing_trousers(D,ch,shoes,step=2):
    """the same for the trousers: legs cross and hips open, so the seat and thighs have to hang properly. The hems keep their clean cut."""
    from react import reactions,slerp
    R,c=D.R,D.c; n=ch['n']; F=ch['F']; w=ch['w'][:n]; base=ch['bind'][:n]; rest=ch['rest'][:n]; pin=rest[:,1]>D.belt-.026; T=pbd.tri(F); bn=pbd.vnormals(base,T); out=[]; leg=lambda w,S:sum(w[:,R.i[b+S]] for b in('thigh.','shin.','foot.','toe.'))
    BV,BW,BF=[D.tb],[D.tw],[list(f) for f in D.tF]; off=len(D.tb); l,r=leg(D.tw,'L'),leg(D.tw,'R'); arm=np.maximum(arm_share(R,D.tw,'L'),arm_share(R,D.tw,'R')); bm=[((np.maximum(l,r)<.72)*1+(l>.28)*2+(r>.28)*4)*(arm<.3)]
    for i,(V,SF,P_,SW_) in enumerate(shoes): BV.append(V); BW.append(SW_); BF+=[[a+off for a in f] for f,p in zip(SF,P_) if p in('upper','saddle','tongue','toe','sock')]; off+=len(V); bm.append(np.full(len(V),2 if i==0 else 4))
    BV,BW=np.concatenate(BV),np.concatenate(BW); l,r=leg(w,'L'),leg(w,'R'); y=rest[:,1]; q=np.clip((.44-y)/.30,0,1); fade=(1-q*q*(3-2*q))[:,None]; hip=D.q('upperleg01.L')[1]; md=np.interp(y,[.10,.40,.62,hip-.10,hip-.01,D.belt-.055,D.belt],[.015,.040,.060,.080,.045,.013,.005])
    S=pbd.Cloth(rest,F,pin,BF,len(BV),bend=2.5e-5,cm=(np.maximum(l,r)<.72)*1+(l>.28)*2+(r>.28)*4,bm=np.concatenate(bm),maxd=md)
    def run(WW,PP,keys,tag=''):
        sk0=R.skin(base,w,WW[0],PP[0]); x=sk0.copy(); t=0; last=max(keys); fr=sorted(keys)
        while t<last:
            t1=min([t+step]+[k for k in fr if k>t]); W,P=WW[t1],PP[t1]; sk=R.skin(base,w,W,P); bx=R.skin(BV,BW,W,P); v=np.linalg.norm(sk-sk0,axis=1).max(); x=S.run(x+(sk-sk0),sk,bx,int(np.clip(v/.006,3,12)),18,thick=.0048,fric=.25); t=t1; sk0=sk
            if t in keys: x=S.run(x,sk,bx,50,20,thick=.0048,fric=.25); x=uncrease(x,F,pin,it=6,lim=.40); x=S.run(x,sk,bx,20,20,thick=.0048,fric=.35); dl=(x-sk)*fade; z=sk+dl; n0=norm_(R.skin(base+bn*.01,w,W,P)-sk); out.append((keys[t],dl,pbd.vnormals(z,T)-n0)); m=np.linalg.norm(dl,axis=1); print('trousers',keys[t],'moved up to',round(float(m.max()*100),1),'cm, typical',round(float(np.median(m)*1000),1),'mm',flush=True)
    run(c.W,c.P,{int(round(c.E[a]+(c.E[b]-c.E[a])*f)):a+'>'+b for a,b,f in KEYS}); pt=SW.swing_of(R,D.BB,'putt'); A=reactions(R,D.BB,c,pt)
    for a,t in(('pcheer',.5),('psulk',1.2)): run(A[a].W,A[a].P,{int(t*120):a})
    par=R.par; loc=lambda X:np.stack([X[i] if p<0 else X[p].T@X[i] for i,p in enumerate(par)]); L0,L1=loc(pt.W[0]),loc(A['wait'].W[0]); WW=[]; rt=[]
    for i in range(61):
        L=slerp(L0,L1,(lambda t:t*t*(3-2*t))(i/60)); W=L.copy()
        for k,p in enumerate(par): W[k]=L[k] if p<0 else W[p]@L[k]
        WW.append(W); rt.append(pt.root[0]+(A['wait'].root[0]-pt.root[0])*i/60)
    WW=np.array(WW); run(WW,R.pos(WW,np.array(rt)),{60:'wait'}); return out
def trouser_keys(names,tn):
    """which trouser shape goes with each shirt shape"""
    return [tn.index(a if isinstance(a,str) else {'cheer':'end>end','sulk':'end>end'}.get(a[0],a[0])) for a in names]
def submap(F,n):
    """for every vertex of the subdivided shirt, the cage vertices it comes from and their shares"""
    e={}
    for f in F:
        for a,b in zip(f,f[1:]+f[:1]):
            k=(min(a,b),max(a,b))
            if k not in e: e[k]=len(e)
    I=np.zeros((n+len(e)+len(F),4),int); W=np.zeros((len(I),4)); I[:n,0]=np.arange(n); W[:n,0]=1
    for (a,b),i in e.items(): I[n+i,:2]=a,b; W[n+i,:2]=.5
    for i,f in enumerate(F): g=f[:4]; I[n+len(e)+i,:len(g)]=g; W[n+len(e)+i,:len(g)]=1/len(g)
    return I,W

def collar_fit(D,po,tr,sw):
    """fit the collar to the shirt in the stance and at every moment of the swing. returns its bind shape, weights and offsets"""
    R,c=D.R,D.c; C=tr['collar_cage']; V,F,nk,th,A,m=C['V'],C['F'],C['nk'],C['th'],C['A'],C['m']; k=len(V); nC=po['n']; w=np.zeros((k,len(R.names))); w[:,R.i['chest']]=.9; w[:,R.i['neck']]=.1; row=np.tile(np.arange(m),k//m); col=np.repeat(np.arange(k//m),m); pin=row<=4; cage=po['F']; CT=pbd.tri(cage)
    T3=np.concatenate([th-2*np.pi,th,th+2*np.pi]); Aw=np.where(A<np.pi,A,A-2*np.pi); ringp=lambda x:np.stack([np.interp(Aw,T3,np.tile(x[nk][:,q],3)) for q in range(3)],1)
    def soft(q,it): 
        for _ in range(it): e=np.concatenate([2*q[:1]-q[1:2],q,2*q[-1:]-q[-2:-1]]); q=(e[:-2]+2*e[1:-1]+e[2:])/4
        return q
    CL=pbd.Cloth(V,F,pin,cage,nC,bend=1.5e-6,shear=5e-8,maxd=np.full(k,.030)); b0=soft(ringp(po['bind']),4); out=[]; bind=None; rel=None
    for dl,W,P in [(None,c.W[0],c.P[0])]+[(q[1],q[3],q[4]) for q in sw]:
        full=R.skin(po['bind'],po['w'],W,P)
        if dl is not None: I,W4=D.sub; full=full+(dl[I]*W4[:,:,None]).sum(1)
        shirt=full[:nC]; bk=soft(ringp(full),4); rg=R.skin(V,w,W,P); rb=R.skin(b0,w[:len(b0)],W,P); g=rg+soft(bk-rb,3)[col]; x=CL.run(g,g,shirt,90,30,thick=.0032,fric=.2,selfd=0.); x=relax(x,F,2,.35,keep=pin)
        if bind is None: bind=R.unskin(x,w,W,P); base_n=pbd.vnormals(bind,pbd.tri(F)); continue
        sk=R.skin(bind,w,W,P); n0=norm_(R.skin(bind+base_n*.01,w,W,P)-sk); out.append((x-sk,pbd.vnormals(x,pbd.tri(F))-n0))
    return dict(V=bind,F=F,w=w,d=out)
