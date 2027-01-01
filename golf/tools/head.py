"""cap, glasses, hair and beard cards"""
from wear import *
def head_frame(D):
    v=D.BB['v']; b=np.unique(np.concatenate([[q[0] for q in f] for f in D.B.g['body']])); h=b[(v[b][:,1]>D.q('head')[1]-.10)&(np.abs(v[b][:,0])<.14)]; top=v[h][:,1].max(); eye=np.array([D.q('eye.L'),D.q('eye.R')]); e=eye.mean(0); hv=v[h]; m=np.abs(hv[:,1]-(e[1]+.045))<.012; rx=np.abs(hv[m][:,0]).max(); zf=hv[m][:,2].max(); zb=hv[(hv[:,1]>e[1]-.02)][:,2].min(); return dict(top=top,eye=e,ex=abs(eye[0,0]),rx=rx,zf=zf,zb=zb,cz=(zf+zb)/2,rz=(zf-zb)/2)
def head_surf(D):
    F=[[q[0] for q in f] for f in D.B.g['body']]; v=D.BB['v']; y0=D.q('head')[1]-.12; F=[f for f in F if v[f][:,1].mean()>y0 and abs(v[f][:,0].mean())<.15]; u=np.unique(np.concatenate(F)); ix=-np.ones(len(v),int); ix[u]=np.arange(len(u)); return Surf(v[u],[[int(ix[i]) for i in f] for f in F]),u
def cap(D,H,S):
    """six panel cap: crown over the skull, curved peak, button, sweatband edge"""
    out={}; e=H['eye']; yb=e[1]+.047; cz=H['cz']-.002; n=60; K=15; tilt=lambda a:-.022*(1-np.cos(a))/2-.004*np.sin(a)**2; cols=[]; topy=H['top']+.017; base=[]; An=np.linspace(0,2*np.pi,n+1)
    for a in An[:-1]: d=np.array([np.sin(a),0,np.cos(a)]); o=np.array([0,yb+tilt(a),cz]); h=S.b.ray_cast(Vector(o+d*.3),Vector(-d),.3); base.append((np.linalg.norm(np.array(h[0])-o) if h[0] is not None else H['rz'])+.0075)
    base=np.array(base); base=np.convolve(np.r_[base[-4:],base,base[:4]],np.ones(9)/9,'valid')
    for a,r in zip(An[:-1],base):
        d=np.array([np.sin(a),0,np.cos(a)]); y=yb+tilt(a); front=np.clip(np.cos(a),0,1)**1.5; c=[np.array([0,y+.006,cz])+d*(r-.004),np.array([0,y-.0005,cz])+d*(r-.0015),np.array([0,y,cz])+d*(r+.0005)]
        for t in np.linspace(0,1,K)[1:]: ph=t*np.pi/2; rr=(r+.0012)*np.cos(ph)**(.80-.10*front); c.append(np.array([0,y+(topy-y)*np.sin(ph)**(1.0-.16*front),cz-.004*np.sin(ph)])+d*rr)
        cols.append(c)
    V,F=strip(cols,True); out['crown']=(V,outward(V,F,np.array([0,yb+.03,cz]))); out['crown_meta']=(yb,cz,topy); b=np.array([0,topy+.0002,cz-.004]); V,F=strip([[b+np.array([np.sin(a)*r,h,np.cos(a)*r]) for r,h in((.0085,-.0015),(.0082,.0015),(.0055,.0036),(.0001,.0042))] for a in np.linspace(0,2*np.pi,17)[:-1]],True); out['button']=(V,outward(V,F,b-[0,.02,0])); A=np.radians(66); cols=[]
    for q in np.linspace(-1,1,21):
        a=q*A; d=np.array([np.sin(a),0,np.cos(a)]); r=np.interp(a%(2*np.pi),An,np.r_[base,base[0]]); p0=np.array([0,yb+tilt(a)+.0005,cz])+d*(r-.001); L=.078*np.sqrt(max(0,1-abs(q)**2.6)); c=[]
        for t in np.linspace(0,1,8): x=p0+np.array([np.sin(a)*.22,0,1.])*L*t; k=min(1,L/.05); x[1]+=-.020*t*(L/.078)-.030*(x[0]/.075)**2*(1-(1-t)**2.2)+.0015*k; c.append(x)
        cols.append(c)
    V,F=strip(cols); F=outward(V,F,np.array([0,yb-.5,cz+.1])); out['peak']=shell(V,F,pbd.vnormals(V,pbd.tri(F)),.0030); return out
def glasses(D,H,S):
    """square black acetate frames"""
    e=H['eye']; ex=H['ex']; W,Hh=.0265,.0200; z=S.b.ray_cast(Vector((0,e[1]+.004,e[2]+.2)),Vector((0,0,-1)),.4)[0][2]+.004; parts=[]; lens=[]
    def outline(cx,s,g):
        P=[]
        for t in np.linspace(0,2*np.pi,41)[:-1]: c,si=np.cos(t),np.sin(t); k=5.0 if si>0 else 3.4; r=(abs(c)**k+abs(si)**k)**(-1/k); P.append([cx+s*c*r*(W+g)*(1+.06*si),e[1]-.006+si*r*(Hh+g)])
        return np.array(P)
    for s in(1,-1):
        cx=s*(ex+.0015); rings=[]
        for g,dz in((0,.0014),(0,-.0022),(.0046,-.0020),(.0050,0),(.0046,.0018)): p=outline(cx,s,g); rings.append(np.c_[p,z+dz-((np.abs(p[:,0]))/.075)**2*.012])
        V,F=strip([[r[i] for r in rings]+[rings[0][i]] for i in range(40)],True); c=np.array([cx,e[1],z]); par=[f for i,f in enumerate(F) if i%5==2]; parts.append((V,F if outward(V,par,c) is par else [f[::-1] for f in F])); p=outline(cx,s,.0005); q=np.c_[p,z-.0004-((np.abs(p[:,0]))/.075)**2*.012]; lens.append((np.concatenate([q,[[cx,e[1]-.006,z-.0004-(abs(cx)/.075)**2*.012]]]),[[i,(i+1)%40,40] if s>0 else [(i+1)%40,i,40] for i in range(40)]))
        ear=np.array([s*(H['rx']+.004),e[1]+.004,H['cz']-.004]); a=np.array([s*(ex+W+.0050),e[1]+.0065,z-.0105]); pts=[a+[s*-.004,0,.004],a+[s*.001,0,.001]]+[a*(1-t)+(ear+[0,.004,.01])*t+np.array([s*.0035*np.sin(t*np.pi),0,0]) for t in(.12,.35,.6,.85,1)]+[ear+[0,-.008,-.012],ear+[-s*.002,-.022,-.020]]; cols=[]
        for i,p in enumerate(pts): t=norm_(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]); u=norm_(np.cross([0,1.,0],t)); w_=np.cross(t,u); h=.0042 if i<4 else .0030; cols.append([p+u*.0018*x+w_*h*y for x,y in((-1,-1),(1,-1),(1,1),(-1,1),(-1,-1))])
        V,F=strip(cols); parts.append((V,outward(V,F,np.mean(pts,0))))
    b=[[np.array([x,e[1]+.0030+.0035*(1-(x/.0085)**2)+y,z+dz]) for y,dz in((-.0026,-.0015),(-.0026,.0018),(.0026,.0018),(.0026,-.0015),(-.0026,-.0015))] for x in np.linspace(-(ex+.0015-W-.001),(ex+.0015-W-.001),7)]; V,F=strip(b); parts.append((V,outward(V,F,np.array([0,e[1]+.005,z])))); return parts,lens
def cards(roots,norms,dirs,L,width,segs,curl,lift,rng,up=np.array([0,1.,0]),grav=0.):
    """tapered curved hair strips. lift, curl and grav can differ per strip. returns verts, faces, uv, per-vertex (strip, t)"""
    n=len(roots); f=lambda a:np.broadcast_to(np.asarray(a,float),(n,))[:,None]; L,w,curl,lift,grav=f(L),f(width),f(curl),f(lift),f(grav); d=norm_(dirs); sd=norm_(np.cross(d,norms)); q=roots.copy(); a=norm_(norms*lift+d*(1-lift)); c=rng.integers(0,4,n); V=[];U=[]; k=segs+1
    for j in range(k):
        t=j/segs; ww=w*(1-.55*t**1.5)/2; V.append(np.stack([q-sd*ww,q+sd*ww],1)); U.append(np.stack([np.stack([(c+.04)/4,np.full(n,1-t)],1),np.stack([(c+.96)/4,np.full(n,1-t)],1)],1)); a=norm_(a+d*curl/segs-up*grav/segs); q=q+a*L/segs
    V=np.stack(V,1).reshape(-1,3); U=np.stack(U,1).reshape(-1,2); b=np.arange(n)[:,None]*2*k+np.arange(segs)[None]*2; F=np.stack([b,b+1,b+3,b+2],-1).reshape(-1,4); M=np.stack([np.repeat(np.arange(n),2*k),np.tile(np.repeat(np.arange(k)/segs,2),n)],1); return V,F.tolist(),U,M
