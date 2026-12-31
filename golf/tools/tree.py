"""grow trees: crowns by space colonisation, conifers by whorls, palms by fronds. y-up metres. Returns wood (V,F) and leaves (V,F,colour)"""
import numpy as np
from scipy.spatial import cKDTree
def nz(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
def frames(d,rng,up=.0):
    """random orthonormal frames whose first axis is d; third axis leans to +y by `up`"""
    d=nz(d); r=rng.normal(size=d.shape); r[:,1]+=up*6; n=nz(r-(r*d).sum(1,keepdims=True)*d); return np.stack([d,np.cross(n,d),n],-1)
def tubes(P,par,R,sides=6):
    """every node to its parent"""
    k=np.where(par>=0)[0]; a,b=P[par[k]],P[k]; d=nz(b-a); r=np.where(np.abs(d[:,1:2])<.9,np.array([[0,1.,0]]),np.array([[1.,0,0]])); u=nz(np.cross(d,r)); v=np.cross(d,u); t=np.linspace(0,2*np.pi,sides+1)[:-1]; ring=lambda c,rr:c[:,None]+rr[:,None,None]*(np.cos(t)[None,:,None]*u[:,None]+np.sin(t)[None,:,None]*v[:,None]); ra=np.minimum(R[par[k]],R[k]*1.35); A,B=ring(a,ra),ring(b,R[k]); n=len(k); V=np.concatenate([A,B],1).reshape(-1,3); o=np.arange(n)[:,None]*2*sides; i=np.arange(sides); j=(i+1)%sides; F=np.stack([o+i,o+j,o+j+sides,o+i+sides],-1).reshape(-1,4); return V,F
def crown(rng,blobs,n):
    """points inside a cloud of ellipsoids, denser toward the skin"""
    vol=np.array([b[3]*b[4]*b[5] for b in blobs]); c=rng.choice(len(blobs),n,p=vol/vol.sum()); B=np.array(blobs)[c]; d=nz(rng.normal(size=(n,3))); r=rng.random(n)**.22; return B[:,:3]+d*r[:,None]*B[:,3:6]
def colonise(rng,att,trunk,D=.28,di=2.2,dk=.55,it=160,trop=.10):
    P=np.array(trunk); par=np.array([-1]+list(range(len(trunk)-1))); alive=np.ones(len(att),bool)
    for _ in range(it):
        A=att[alive]
        if len(A)==0: break
        d,i=cKDTree(P).query(A); m=d<di
        if not m.any(): di*=1.4; continue
        s=np.zeros_like(P); np.add.at(s,i[m],nz(A[m]-P[i[m]])); g=np.where(np.abs(s).sum(1)>0)[0]; new=P[g]+D*nz(nz(s[g])+np.array([0,trop,0])+rng.normal(size=(len(g),3))*.16); dd,_=cKDTree(P).query(new); ok=dd>D*.45; new,g=new[ok],g[ok]
        if len(new)==0: break
        P=np.concatenate([P,new]); par=np.concatenate([par,g]); d2,_=cKDTree(new).query(att); alive&=d2>dk
    return P,par
def radii(P,par,tip=.007,e=2.35):
    n=len(P); acc=np.zeros(n); kids=np.bincount(par[par>=0],minlength=n); r=np.zeros(n)
    for k in range(n-1,-1,-1):
        r[k]=max(tip,acc[k]**(1/e)) if kids[k] else tip
        if par[k]>=0: acc[par[k]]+=r[k]**e
    return r,kids
def leafmesh(pos,R,size,shape,col):
    T,F=shape; V=pos[:,None]+np.einsum('nij,nmj->nmi',R,T[None]*size[:,None,None]); n,m=len(pos),len(T); G=(np.arange(n)[:,None,None]*m+np.array(F)[None]).reshape(-1,len(F[0])); return V.reshape(-1,3),G,np.repeat(col,m,0)
LEAF=(np.array([[0,0,0],[.35,.30,.07],[.72,.24,.05],[1,0,-.10],[.72,-.24,.05],[.35,-.30,.07],[.5,0,-.02]]),[[0,1,6],[1,2,6],[2,3,6],[3,4,6],[4,5,6],[5,0,6]])
SMALL=(np.array([[0,0,0],[.45,.30,.05],[1,0,-.06],[.45,-.30,.05]]),[[0,1,2],[0,2,3]])
def tint(rng,n,base,dv=.22,dh=.10):
    b=np.array(base)[None]*(1+dv*(rng.random((n,1))*2-1)); h=rng.random((n,1))*2-1; return np.clip(b*(1+dh*h*np.array([[1.6,.2,-1.]])),.002,1)
def broadleaf(seed,h=10.,w=8.,base=.24,col=(.105,.205,.038),nb=11,att=7000,leaf=.165,per=17,flat=.75):
    rng=np.random.default_rng(seed); y0=h*base; H=h-y0; R=w/2; blobs=[[0,y0+H*.55,0,R*.55,H*.42,R*.55]]
    for i in range(nb):
        a=i*2.39996+rng.random()*.6; q=(i+.5)/nb; y=y0+H*(.20+.68*q); rr=R*.62*np.sin(np.pi*np.clip(.18+.74*q,0,1))**.7*(.8+.4*rng.random()); s=R*(.36+.16*rng.random())*(1.05-.35*q); blobs.append([np.cos(a)*rr,y,np.sin(a)*rr,s,s*flat,s])
    A=crown(rng,blobs,att); tr=[np.array([0,-.2,0])]; n=max(4,int(y0*1.15/.28)); wob=np.cumsum(rng.normal(size=(n,2))*.018,0)
    for i in range(n): tr.append(np.array([wob[i,0],(i+1)*.28,wob[i,1]]))
    P,par=colonise(rng,A,tr,D=.21,di=1.9,dk=.34); r,kids=radii(P,par); r*=(h*.021)/r[1]; r=np.maximum(r,.006); r[0]*=1.7; r[1]*=1.25; V,F=tubes(P,par,r,7)
    tw=np.where(r<np.quantile(r,.86))[0]; tw=tw[P[tw,1]>y0*.8]; i=np.repeat(tw,per); n=len(i); pos=P[i]+rng.normal(size=(n,3))*.155; c=np.array([0,y0+H*.35,0]); out=nz(P[i]-c); d=nz(rng.normal(size=(n,3))+out*.7+np.array([0,-.35,0])); R_=frames(d,rng,up=.22); col_=tint(rng,n,col); depth=np.clip(np.linalg.norm((P[i]-c)/np.array([R,H*.6,R]),axis=1),0,1)[:,None]; col_*=(.70+.40*depth)*(.86+.28*rng.random((len(tw),1))[np.repeat(np.arange(len(tw)),per)]); size=leaf*(.7+.6*rng.random(n))
    return (V,F),leafmesh(pos,R_,size,LEAF if leaf>.12 else SMALL,col_)
def conifer(seed,h=12.,w=4.4,base=.07,col=(.058,.128,.040),whorl=.36,dens=1.,droop=.30,irregular=.12,needle=.085,crownpow=.78):
    """spruce and fir: whorls of drooping boughs carrying flat sprays of needles"""
    rng=np.random.default_rng(seed); P=[np.array([0,-.2,0])]; par=[-1]; n=int(h/.3)
    for i in range(n): P.append(np.array([rng.normal()*.008*i**.5,(i+1)*h/n,rng.normal()*.008*i**.5])); par.append(i)
    r=[h*.017*(1-i/(n+1))**.9+.012 for i in range(n+1)]; twigs=[];tdir=[];tage=[]; y=h*base
    while y<h*.985:
        q=(y/h-base)/(1-base); L0=w/2*(1-q)**crownpow*(1-.35*np.exp(-q*9))*(.80+.40*rng.random()); k=max(4,int((5+rng.integers(0,3))*dens)); a0=rng.random()*7
        for b in range(k):
            a=a0+b*2*np.pi/k+rng.normal()*.18; L=max(.12,L0*(1+rng.normal()*irregular)); el=np.radians(12+42*q+rng.normal()*7); m=max(3,int(L/.2)); base_i=min(n,max(1,int(round(y/h*n)))); q0=P[base_i]*np.array([1,0,1])+np.array([0,y,0]); prev=base_i; d=np.array([np.cos(a)*np.cos(el),np.sin(el),np.sin(a)*np.cos(el)]); side=np.array([-np.sin(a),0,np.cos(a)])
            for s in range(m):
                t=(s+1)/m; d=nz(d+np.array([0,-droop*(1-q*.6)*.26/m*3.2+(.22/m*2.2 if t>.6 else 0),0])+rng.normal(size=3)*.035); q0=q0+d*L/m; P.append(q0.copy()); par.append(prev); prev=len(P)-1; r.append(max(.005,.012+.018*L/w*2*(1-t)))
                sp=L*.34*(1-t*.72)+.10
                for sg in(1,-1):
                    nt=max(1,int(sp/.10))
                    for u in range(nt):
                        f=(u+.6)/nt*sp; twigs.append(q0+side*sg*f*.88+d*f*.45+np.array([0,-.10*f-.02+rng.normal()*.025,0])); tdir.append(nz(side*sg*.75+d*.65+np.array([0,-.12,0])+rng.normal(size=3)*.12)); tage.append(t*.6+.4*u/nt)
                twigs.append(q0); tdir.append(d); tage.append(t)
        y+=whorl*(1.15-.5*q)*(.85+.3*rng.random())
    P,par,r=np.array(P),np.array(par),np.array(r); V,F=tubes(P,par,r,6); T,TD,ag=np.array(twigs),nz(np.array(tdir)),np.array(tage); per=9; i=np.repeat(np.arange(len(T)),per); n=len(i); s=(np.tile(np.arange(per),len(T))+rng.random(n))/per; ax=TD[i]; pos=T[i]+ax*(s[:,None]-.35)*.16; nd=nz(ax*.62+nz(np.cross(ax,rng.normal(size=(n,3))))*.8+np.array([0,.12,0])); R_=frames(nd,rng,up=.1); c=tint(rng,n,col,.25,.12)*(.70+.62*ag[i][:,None]**1.5); return (V,F),leafmesh(pos,R_,needle*(1.1+.8*rng.random(n)),(np.array([[0,-.13,0],[0,.13,0],[1.15,0,.02]]),[[0,1,2]]),c)
def pine(seed,h=14.,w=6.,base=.42,col=(.066,.135,.040)):
    """long needled pine: bare trunk, layered plates of tufts"""
    rng=np.random.default_rng(seed); blobs=[]; k=11
    for i in range(k):
        q=i/(k-1); a=i*2.39996+rng.random(); y=h*(base+.02+(.96-base)*q); rr=w*.36*(1-q)**.55*(.5+.6*rng.random()); s=w*(.20+.10*rng.random())*(1.05-.42*q); blobs.append([np.cos(a)*rr,y,np.sin(a)*rr,s,s*.42,s])
    A=crown(rng,blobs,3600); n=int(h*.93/.3); wob=np.cumsum(rng.normal(size=(n,2))*.012,0); tr=[np.array([0,-.2,0])]+[np.array([wob[i,0],(i+1)*.3,wob[i,1]]) for i in range(n)]; P,par=colonise(rng,A,tr,D=.26,di=2.2,dk=.40,trop=.05); r,kids=radii(P,par,.009); r*=h*.0155/r[1]; r=np.maximum(r,.009); r[0]*=1.5; r[1]*=1.15; V,F=tubes(P,par,r,7)
    tw=np.where((r<np.quantile(r,.82)))[0]; tw=tw[(tw>n)&(P[tw,1]>h*base*.92)]; tw=np.repeat(tw,2); C=P[tw]+rng.normal(size=(len(tw),3))*.10; per=34; i=np.repeat(np.arange(len(C)),per); n=len(i); up=nz(rng.normal(size=(len(C),3))*.55+np.array([0,.8,0])+nz(C*np.array([1,0,1]))*.6)[i]; nd=nz(up*.55+rng.normal(size=(n,3))*.62); R_=frames(nd,rng); c=tint(rng,n,col,.28,.12)*(.75+.5*rng.random((len(C),1))[i]); return (V,F),leafmesh(C[i],R_,.21*(.8+.5*rng.random(n)),(np.array([[0,-.030,0],[0,.030,0],[1,0,-.05]]),[[0,1,2]]),c)
def palm(seed,h=10.,col=(.115,.205,.045),fronds=34,L=3.0,bend=.9):
    rng=np.random.default_rng(seed); n=46; a=rng.random()*7; t=np.linspace(0,1,n); x=bend*t**1.8; P=np.stack([np.cos(a)*x,t*h-.15,np.sin(a)*x],1); r=np.interp(t,[0,.04,.12,.9,1],[.27,.20,.155,.115,.13])*(1+.05*(np.arange(n)%2)); V,F=tubes(P,np.arange(n)-1,r,10); top=P[-1]; pos=[];Rm=[];sz=[];cc=[]; WV=[V];WF=[F]; off=len(V)
    for i in range(fronds):
        q=i/(fronds-1); az=i*2.39996+rng.normal()*.12; el=np.radians(78-128*q**.85+rng.normal()*5); l=L*(.72+.28*np.sin(np.pi*min(1,q+.25)))*(.92+.16*rng.random()); m=22; d=np.array([np.cos(az)*np.cos(el),np.sin(el),np.sin(az)*np.cos(el)]); p=top+np.array([0,.05,0])+d*.1; M=[p]
        for s in range(m): d=nz(d+np.array([0,-.105*(1.1-.3*q)*(s/m+.35),0])); p=p+d*l/m; M.append(p)
        M=np.array(M); v,f=tubes(M,np.arange(len(M))-1,np.linspace(.022,.004,len(M)),5); WV.append(v); WF.append(f+off); off+=len(v); dead=q>.93; T=nz(np.gradient(M,axis=0)); side=nz(np.cross(T,np.array([0,1.,0]))); nn=np.cross(side,T)
        for s in np.linspace(.12,.995,58):
            k=s*m; j=int(min(m-1,k)); f_=k-j; pt=M[j]*(1-f_)+M[j+1]*f_; ll=l*.235*np.sin(np.pi*min(1,.16+.80*s))**.8*(.9+.2*rng.random())
            for sg in(1,-1):
                dv=nz(side[j]*sg*.86+T[j]*.62-nn[j]*.05+np.array([0,-.32,0])+rng.normal(size=3)*.05); b=nz(np.cross(dv,nn[j])); pos.append(pt); Rm.append(np.stack([dv,b,np.cross(dv,b)],-1)); sz.append(ll); cc.append(np.array([.20,.135,.06]) if dead else np.array(col)*(.8+.45*rng.random())*np.array([1+.25*q,1,1-.2*q]))
    LF=(np.array([[0,0,0],[.12,.030,.004],[.60,.030,-.045],[1,0,-.17],[.60,-.030,-.045],[.12,-.030,.004],[.5,0,-.02]]),[[0,1,6],[1,2,6],[2,3,6],[3,4,6],[4,5,6],[5,0,6]]); return (np.concatenate(WV),np.concatenate(WF)),leafmesh(np.array(pos),np.array(Rm),np.array(sz),LF,np.array(cc))
def bush(seed,w=2.6,h=1.7,col=(.085,.165,.036),leaf=.075,flower=None,fl=0,per=12):
    rng=np.random.default_rng(seed); blobs=[[0,h*.42,0,w*.34,h*.42,w*.34]]
    for i in range(9): a=i*2.39996+rng.random(); rr=w*.27*(.7+.5*rng.random()); s=w*(.17+.08*rng.random()); blobs.append([np.cos(a)*rr,h*(.36+.30*rng.random()),np.sin(a)*rr,s,min(s,h*.34),s])
    A=crown(rng,blobs,3000); P,par=colonise(rng,A,[np.array([0,-.05,0]),np.array([0,.06,0])],D=.085,di=1.2,dk=.13,it=90,trop=.06); r,k=radii(P,par,.003); r=np.clip(r*.03/r[1],.003,.03); V,F=tubes(P,par,r,5); tw=np.where(P[:,1]>h*.05)[0]; i=np.repeat(tw,per); n=len(i); c0=np.array([0,h*.2,0]); out=nz(P[i]-c0); d=nz(rng.normal(size=(n,3))+out*.9); R_=frames(d,rng,up=.3); dep=np.clip(np.linalg.norm((P[i]-c0)/np.array([w/2,h*.8,w/2]),axis=1),0,1)[:,None]; C=tint(rng,n,col)*(.62+.5*dep); L=leafmesh(P[i]+rng.normal(size=(n,3))*.05,R_,leaf*(.7+.6*rng.random(n)),SMALL,C)
    if flower is not None:
        m=np.where((dep[:,0]>.68)&(out[:,1]>-.25))[0]; m=rng.choice(m,min(fl,len(m)),replace=False); pos=P[i[m]]+out[m]*.055; K=len(m); per2=5; j=np.repeat(np.arange(K),per2); a=np.tile(np.arange(per2)*2*np.pi/per2,K)+np.repeat(rng.random(K)*7,per2); fr=frames(out[m]+rng.normal(size=(K,3))*.35,rng); ax=fr[j]; dv=nz(ax[:,:,1]*np.cos(a)[:,None]+ax[:,:,2]*np.sin(a)[:,None]+ax[:,:,0]*.45); b=nz(np.cross(dv,ax[:,:,0])); RR=np.stack([dv,b,np.cross(dv,b)],-1); fc=tint(rng,K,flower,.22,.10)[j]; q=leafmesh(pos[j],RR,np.full(len(j),.052),SMALL,fc); o=len(L[0]); L=(np.concatenate([L[0],q[0]]),np.concatenate([L[1],q[1]+o]),np.concatenate([L[2],q[2]]))
    return (V,F),L
def grass(seed,n=420,h=.9,w=.9,col=(.32,.24,.09),tipc=(.52,.40,.17),lean=.5,width=.006,heads=0,headc=(.30,.17,.07)):
    """a clump of tall blades (fescue, reeds)"""
    rng=np.random.default_rng(seed); a=rng.random(n)*2*np.pi; rr=w*.32*np.sqrt(rng.random(n)); base=np.stack([np.cos(a)*rr,np.zeros(n),np.sin(a)*rr],1); H=h*(.55+.5*rng.random(n)); out=nz(base+rng.normal(size=(n,3))*.12*w)*np.array([1,0,1]); K=6; t=np.linspace(0,1,K); le=lean*(.4+rng.random(n)); C=base[:,None]+out[:,None]*(le[:,None]*t[None]**2.1*H[:,None])[:,:,None]+np.array([0,1,0])*(H[:,None]*(t[None]-.28*le[:,None]*t[None]**2.4))[:,:,None]; sd=nz(np.cross(out,np.array([0,1.,0]))+rng.normal(size=(n,3))*.4); ww=width*(1-.85*t**1.6)[None,:,None]; V=np.stack([C-sd[:,None]*ww,C+sd[:,None]*ww],2).reshape(-1,3); o=np.arange(n)[:,None]*2*K; q=np.arange(K-1)[None]*2; F=np.stack([o+q,o+q+1,o+q+3,o+q+2],-1).reshape(-1,4); m=(t[None,:,None]**1.1); c=(np.array(col)*(1-m)+np.array(tipc)*m)*(.75+.5*rng.random((n,1,1))); c=np.repeat(c.reshape(-1,3),2,0)
    if heads:
        k=rng.choice(n,heads,replace=False); P=C[k,-1]; d=nz(C[k,-1]-C[k,-2]); u=nz(np.cross(d,rng.normal(size=(heads,3)))); v=np.cross(d,u); L=[];G=[]; s=8; Lh=.11 if h<1.2 else .20; rad=.010 if h<1.2 else .019
        for z,rq in((-.0,.4),(.12,1),(.85,1),(1,.35)):
            for j in range(s): L.append(P+d*Lh*z+rad*rq*(u*np.cos(j*2*np.pi/s)+v*np.sin(j*2*np.pi/s)))
        L=np.stack(L,1); o2=len(V)+np.arange(heads)[:,None]*4*s
        for z in range(3):
            for j in range(s): G.append(np.stack([o2[:,0]+z*s+j,o2[:,0]+z*s+(j+1)%s,o2[:,0]+(z+1)*s+(j+1)%s,o2[:,0]+(z+1)*s+j],-1))
        V=np.concatenate([V,L.reshape(-1,3)]); F=np.concatenate([F,np.concatenate(G)]); c=np.concatenate([c,np.tile(np.array(headc)[None],(heads*4*s,1))*(.8+.4*rng.random((heads*4*s,1)))])
    return None,(V,F,c)
MODELS={'oak1':lambda:broadleaf(3,9.5,9.6,.20,nb=13,att=8000),'oak2':lambda:broadleaf(11,9.,8.6,.24,col=(.115,.215,.040)),'oak3':lambda:broadleaf(27,10.5,9.,.26,col=(.090,.185,.036),nb=14,att=8000),'maple1':lambda:broadleaf(41,10.,6.6,.18,col=(.145,.235,.045),nb=12,flat=.95,leaf=.13),'maple2':lambda:broadleaf(52,8.6,6.4,.20,col=(.125,.225,.048),nb=10,flat=.9,leaf=.13),
 'spruce1':lambda:conifer(5,12.5,5.0),'spruce2':lambda:conifer(8,11.5,4.6,col=(.068,.138,.048),irregular=.17),'spruce3':lambda:conifer(15,13.,5.4,.10,col=(.055,.120,.036),irregular=.2,droop=.42),'pine1':lambda:pine(4,14.5,6.6),'pine2':lambda:pine(9,13.,6.0,.38,col=(.072,.142,.044)),
 'palm1':lambda:palm(2,10.,bend=.8),'palm2':lambda:palm(6,9.,bend=1.7,fronds=30),'palm3':lambda:palm(13,11.,bend=.35,fronds=36,L=3.1),
 'bush1':lambda:bush(1),'bush2':lambda:bush(7,3.0,1.9,col=(.070,.150,.034)),'azalea1':lambda:bush(3,2.6,1.5,col=(.075,.145,.040),flower=(.80,.070,.24),fl=2600),'azalea2':lambda:bush(5,2.5,1.45,col=(.075,.150,.045),flower=(.86,.80,.80),fl=2400),
 'fescue1':lambda:grass(1),'fescue2':lambda:grass(4,360,.8,1.1,col=(.27,.23,.08),lean=.7,heads=60,headc=(.42,.30,.13)),'reeds1':lambda:grass(2,210,1.7,1.1,col=(.085,.15,.04),tipc=(.20,.26,.08),lean=.28,width=.014,heads=22)}
