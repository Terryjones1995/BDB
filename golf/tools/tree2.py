"""grow trees branch by branch and hang real twigs on them. y-up metres.
returns wood (V, quads, UV) and twig cards (V, quads, UV, tint). Twig and bark photos: ez-tree by Daniel Greenheck (MIT)"""
import numpy as np
def nz(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
def rot(v,ax,a):
    c,s=np.cos(a),np.sin(a); return v*c+np.cross(ax,v)*s+ax*np.dot(ax,v)*(1-c)
def perp(d,rng): r=rng.normal(size=3); r-=d*np.dot(r,d); return r/np.linalg.norm(r)
class Tree:
    def __init__(s,seed): s.rng=np.random.default_rng(seed); s.V=[];s.F=[];s.U=[];s.n=0; s.cards=[]; s.flare=1.
    def tube(s,P,R,k,v0=0.):
        """one branch as a tapering tube"""
        P=np.array(P); T=nz(np.gradient(P,axis=0)); u=perp(T[0],s.rng); L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]); a=np.linspace(0,2*np.pi,k+1); rep=max(1,round(2*np.pi*R[0]/.75)); m=len(P)
        for i in range(m):
            u=u-T[i]*np.dot(u,T[i]); u/=np.linalg.norm(u)+1e-9; w=np.cross(T[i],u); s.V.append(P[i]+R[i]*(np.cos(a)[:,None]*u+np.sin(a)[:,None]*w)); s.U.append(np.stack([a/(2*np.pi)*rep,np.full(k+1,(v0+L[i])/.95)],1))
        g=np.arange(m-1)[:,None]*(k+1)+np.arange(k)[None]+s.n; s.F.append(np.stack([g,g+1,g+k+2,g+k+1],-1).reshape(-1,4)); s.n+=m*(k+1)
    def grow(s,p,d,L,r,step=.3,gnarl=.10,up=.0,end=.25,k=7,bend=None):
        """walk a branch; returns its points, directions and radii"""
        n=max(3,int(round(L/step))); P=[p];D=[d];R=[r]; w=s.rng.normal(size=3)*gnarl
        for i in range(n):
            t=(i+1)/n; w=w*.6+s.rng.normal(size=3)*gnarl*.8; d=d+w*.5+np.array([0,(up(t) if callable(up) else up)*L/n,0]); d=d/np.linalg.norm(d); p=p+d*L/n; P.append(p);D.append(d);R.append(max(.004,r*(1-(1-end)*t**.9)))
        s.tube(P,R,k); return np.array(P),np.array(D),np.array(R)
    def card(s,p,d,size,tint=1.,roll=None,droop=.25):
        s.cards.append((p,d/np.linalg.norm(d),size,tint,s.rng.normal()*.9 if roll is None else roll,droop))
    def mesh(s):
        W=(np.concatenate(s.V),np.concatenate(s.F),np.concatenate(s.U)); N=len(s.cards); nx,ny=3,4; V=np.zeros((N,nx*ny,3));U=np.zeros((N,nx*ny,2));T=np.zeros((N,nx*ny))
        for i,(p,d,sz,tint,roll,dr) in enumerate(s.cards):
            up=np.array([0,1.,0]); side=np.cross(d,up); side=side/(np.linalg.norm(side)+1e-6) if np.linalg.norm(side)>.05 else perp(d,s.rng); nrm=np.cross(side,d); side,nrm=side*np.cos(roll)+nrm*np.sin(roll),nrm*np.cos(roll)-side*np.sin(roll)
            for b in range(ny):
                v=b/(ny-1); c=p+d*sz*v+np.array([0,-dr*sz*v*v*.5,0])
                for a in range(nx): u=a/(nx-1)-.5; j=b*nx+a; V[i,j]=c+side*u*sz-nrm*abs(u)*abs(u)*sz*.35; U[i,j]=(a/(nx-1),v)
            T[i]=tint
        q=np.array([[b*nx+a,b*nx+a+1,(b+1)*nx+a+1,(b+1)*nx+a] for b in range(ny-1) for a in range(nx-1)]); F=(np.arange(N)[:,None,None]*nx*ny+q[None]).reshape(-1,4); return W,(V.reshape(-1,3),F,U.reshape(-1,2),T.reshape(-1))
def leafy(seed,h=14.,w=12.,bole=.22,limbs=12,sub=8,twigs=5,cards=4,leaf=1.05,ang=(38,72),form=lambda q:np.sin(np.pi*np.clip(.20+.80*q,0,1))**.75,lead=.80,rad=.021,gn=.11,up=.16,lev2=.46,lev3=.42,droop=.3,lean=.02,fill=.35):
    """broad leaved trees: a trunk, limbs that arch out and up, branches, twigs, and a photographed spray of leaves on every twig"""
    t=Tree(seed); g=t.rng; d0=nz(np.array([g.normal()*lean,1,g.normal()*lean])); P,D,R=t.grow(np.array([0,-.25,0.]),d0,h*lead+.25,h*rad,step=.45,gnarl=.035,up=.04,end=.16,k=12); R0=R.copy()
    # root flare
    t.V[0]=t.V[0]*np.array([1.7,1,1.7]); t.V[1]=P[1]+(t.V[1]-P[1])*1.22; cy=h*(bole+(1-bole)*.45)
    def shade(p): q=p-np.array([0,cy,0]); e=np.linalg.norm(q/np.array([w/2,h*(1-bole)/2,w/2])); return np.clip(.55+.5*e,.55,1.08)*(1+g.normal()*.07)
    for i in range(limbs):
        q=(i+.5+g.normal()*.18)/limbs; y=h*(bole+(lead-bole)*q**.92); j=int(np.clip(np.searchsorted(P[:,1],y),1,len(P)-1)); az=i*2.39996+g.normal()*.35; a=np.radians(ang[1]+(ang[0]-ang[1])*q+g.normal()*6); d=np.array([np.cos(az)*np.sin(a),np.cos(a),np.sin(az)*np.sin(a)]); L=w*.5*form(q)*(.86+.28*g.random())/max(.5,np.sin(a))*1.02; r=min(R[j]*.72,h*rad*(.34+.30*(1-q)))
        B,E,Rb=t.grow(P[j],d,L,r,step=.34,gnarl=gn,up=lambda s:up*(1.3-s)*.9,end=.20,k=8)
        for m in range(sub):
            u=.22+.78*(m+.4+g.random()*.3)/sub; k=int(np.clip(round(u*(len(B)-1)),1,len(B)-1)); sd=perp(E[k],g); sd=sd+np.array([0,.25,0]); sd=sd/np.linalg.norm(sd); aa=np.radians(46+g.normal()*9); d2=E[k]*np.cos(aa)+sd*np.sin(aa); L2=L*lev2*(1.18-.62*u)*(.75+.5*g.random()); C,G,Rc=t.grow(B[k],nz(d2),max(.5,L2),max(.010,Rb[k]*.55),step=.28,gnarl=gn*1.1,up=.10,end=.25,k=5)
            for z in range(twigs):
                v=.25+.75*(z+.5)/twigs; k2=int(np.clip(round(v*(len(C)-1)),1,len(C)-1)); s3=perp(G[k2],g); a3=np.radians(48+g.normal()*12); d3=nz(G[k2]*np.cos(a3)+s3*np.sin(a3)+np.array([0,.10,0])); L3=max(.35,L2*lev3*(1.1-.5*v)); E3,G3,_=t.grow(C[k2],d3,L3,max(.006,Rc[k2]*.5),step=.25,gnarl=gn*1.2,up=.02,end=.3,k=4)
                for c in range(cards):
                    e=(c+.6)/cards; k3=int(np.clip(round(e*(len(E3)-1)),0,len(E3)-1)); s4=perp(G3[k3],g); dd=nz(G3[k3]*(.75 if c<cards-1 else 1.5)+s4*.75+np.array([0,-.12,0])); t.card(E3[k3],dd,leaf*(.72+.5*g.random()),shade(E3[k3]),droop=droop)
            t.card(C[-1],nz(G[-1]+g.normal(size=3)*.2),leaf*(.9+.3*g.random()),shade(C[-1]),droop=droop)
            if g.random()<fill: k2=len(C)//2; t.card(C[k2],nz(perp(G[k2],g)+G[k2]*.4),leaf*.8,shade(C[k2])*.9,droop=droop)
        t.card(B[-1],nz(E[-1]),leaf*1.1,shade(B[-1]),droop=droop)
    for c in range(9): t.card(P[-1-(c%3)],nz(D[-1]+perp(D[-1],g)*(.3+.9*g.random())),leaf*(.8+.4*g.random()),1.02,droop=droop)
    return t
def conifer(seed,h=15.,w=5.6,base=.06,whorl=.34,per=6,leaf=.85,droop=.55,crown=.86,tipup=.35,rad=.0155,gaps=.12,lean=.01):
    """spruce and fir: tiers of boughs that sag and lift at the tips, each one feathered with sprays"""
    t=Tree(seed); g=t.rng; P,D,R=t.grow(np.array([0,-.2,0.]),nz(np.array([g.normal()*lean,1,g.normal()*lean])),h+.2,h*rad,step=.4,gnarl=.012,up=.05,end=.05,k=10); t.V[0]=t.V[0]*np.array([1.5,1,1.5]); y=h*base
    while y<h*.985:
        q=(y/h-base)/(1-base); L0=w*.5*((1-q)**crown)*(1-.30*np.exp(-q*12)); n=max(3,int(round(per*(1-.35*q)+g.normal()*.6))); a0=g.random()*7
        for b in range(n):
            if g.random()<gaps*(1-q): continue
            az=a0+b*2*np.pi/n+g.normal()*.16; L=max(.22,L0*(.80+.34*g.random())); el=np.radians(-4+44*q**1.3+g.normal()*5); d=np.array([np.cos(az)*np.cos(el),np.sin(el),np.sin(az)*np.cos(el)]); j=int(np.clip(round(y/h*(len(P)-1)),1,len(P)-1)); p=P[j].copy(); p[1]=y; sag=droop*(1-.7*q)
            B,E,Rb=t.grow(p,d,L,max(.010,.010+.016*L/(w*.5)),step=.26,gnarl=.035,up=lambda s:(-sag*(1-s)*.55+tipup*max(0,s-.55)*1.3),end=.2,k=5); m=len(B); sh=lambda e:np.clip(.50+.62*e,.5,1.08)*(1+g.normal()*.07)
            for k in range(1,m):
                e=k/(m-1); side=nz(np.cross(E[k],np.array([0,1.,0]))); ll=leaf*np.clip(.42+.75*L/(w*.5),.45,1.1)*(1.05-.42*e)
                for s in(1,-1):
                    dd=nz(E[k]*.78+side*s*(.80+g.normal()*.12)+np.array([0,-.16+g.normal()*.07,0])); t.card(B[k],dd,ll*(.8+.35*g.random()),sh(e),roll=g.normal()*.35,droop=.35)
                if k%2: t.card(B[k],nz(E[k]+np.array([0,.25,0])+g.normal(size=3)*.15),ll*.8,sh(e),roll=g.normal()*.6,droop=.3)
            t.card(B[-1],nz(E[-1]),leaf*(.65+.3*g.random()),1.05,roll=g.normal()*.3,droop=.1)
        y+=whorl*(1.05-.45*q)*(.8+.4*g.random())
    for c in range(5): t.card(P[-2],nz(np.array([g.normal()*.35,1,g.normal()*.35])),.55,1.05,droop=0)
    return t
def pine(seed,h=17.,w=8.,bole=.45,limbs=17,leaf=.78,rad=.0165,lean=.03):
    """tall pine: bare trunk, crooked limbs in layers, needles bunched at the ends"""
    t=Tree(seed); g=t.rng; P,D,R=t.grow(np.array([0,-.25,0.]),nz(np.array([g.normal()*lean,1,g.normal()*lean])),h*.97+.25,h*rad,step=.5,gnarl=.030,up=.05,end=.10,k=11); t.V[0]=t.V[0]*np.array([1.5,1,1.5])
    for i in range(limbs):
        q=(i+.5+g.normal()*.25)/limbs; y=h*(bole+(.96-bole)*q); j=int(np.clip(np.searchsorted(P[:,1],y),1,len(P)-1)); az=i*2.39996+g.normal()*.4; a=np.radians(84-34*q+g.normal()*8); d=np.array([np.cos(az)*np.sin(a),np.cos(a),np.sin(az)*np.sin(a)]); L=w*.5*(np.sin(np.pi*np.clip(.30+.66*q,0,1))**.8)*(.70+.5*g.random()); B,E,Rb=t.grow(P[j],d,max(.6,L),max(.02,R[j]*.42),step=.3,gnarl=.15,up=lambda s:.20*s,end=.25,k=7)
        for m in range(7):
            u=.34+.66*(m+.5)/7; k=int(np.clip(round(u*(len(B)-1)),1,len(B)-1)); s2=perp(E[k],g)+np.array([0,.55,0]); d2=nz(E[k]*.75+nz(s2)*.8); C,G,_=t.grow(B[k],d2,max(.35,L*.34*(1.2-.6*u)),max(.008,Rb[k]*.45),step=.22,gnarl=.14,up=.28,end=.3,k=4)
            for z in range(10): k2=int(np.clip(round((.30+.70*(z+.5)/10)*(len(C)-1)),0,len(C)-1)); dd=nz(G[k2]*.8+perp(G[k2],g)*.75+np.array([0,.35,0])); t.card(C[k2],dd,leaf*(.65+.5*g.random()),np.clip(.62+.5*u,.6,1.06)*(1+g.normal()*.08),droop=.05)
        for z in range(5): t.card(B[-1],nz(E[-1]+perp(E[-1],g)*(.2+.8*g.random())+np.array([0,.3,0])),leaf*(.8+.35*g.random()),1.04,droop=.05)
    for c in range(12): t.card(P[-1-(c%3)],nz(D[-1]*.8+perp(D[-1],g)*(.3+.8*g.random())),leaf*(.8+.4*g.random()),1.05,droop=.05)
    return t
def shrub(seed,w=2.8,h=1.7,stems=17,leaf=.52,cards=8):
    t=Tree(seed); g=t.rng
    for i in range(stems):
        az=i*2.39996+g.random(); q=np.sqrt((i+.3)/stems); a=np.radians(8+52*q+g.normal()*6); d=np.array([np.cos(az)*np.sin(a),np.cos(a),np.sin(az)*np.sin(a)]); L=(h*(1-.30*q)/max(.45,np.cos(a)*.9))*(.82+.25*g.random()); L=min(L,w*.58); B,E,Rb=t.grow(np.array([np.cos(az)*q*.16*w,-.05,np.sin(az)*q*.16*w]),d,L,.018,step=.16,gnarl=.10,up=.35,end=.3,k=5)
        for c in range(cards*3): e=.18+.82*g.random(); k=int(np.clip(round(e*(len(B)-1)),0,len(B)-1)); t.card(B[k],nz(E[k]*.55+perp(E[k],g)*.9+np.array([0,.10,0])),leaf*(.6+.6*g.random()),np.clip(.55+.5*e,.5,1.06)*(1+g.normal()*.08),droop=.3)
        t.card(B[-1],nz(E[-1]),leaf,1.05,droop=.15)
    return t
OV=lambda a,b:(lambda q:np.sin(np.pi*np.clip(a+b*q,0,1))**.7)
MODELS={ # leaf photo, bark photo, maker
 'oak1':('oak','oak',lambda:leafy(3,11.5,14.5,.20,15,9,6,5,1.12,ang=(36,80),up=.09)),'oak2':('oak','oak',lambda:leafy(17,11.,12.,.22,14,9,6,5,1.08,ang=(32,74),up=.10)),'oak3':('oak','oak',lambda:leafy(29,13.,13.5,.24,16,9,6,5,1.12,ang=(30,76),up=.10,form=OV(.24,.74))),
 'ash1':('ash','willow',lambda:leafy(5,13.5,10.5,.18,17,9,6,6,1.10,ang=(26,62),form=OV(.26,.70),lead=.90,up=.14,gn=.08)),'ash2':('ash','willow',lambda:leafy(8,12.,11.5,.17,16,9,6,6,1.10,ang=(30,68),form=OV(.22,.74),lead=.86,up=.12,gn=.09)),
 'maple1':('linden','willow',lambda:leafy(41,12.5,10.,.15,18,9,6,5,1.02,ang=(28,66),form=OV(.24,.72),lead=.90,up=.12,gn=.08)),'maple2':('linden','oak',lambda:leafy(52,10.5,10.5,.18,16,9,6,5,1.02,ang=(32,70),form=OV(.22,.76),lead=.86,up=.10)),
 'birch1':('aspen','birch',lambda:leafy(61,12.5,6.8,.24,19,8,5,5,.80,ang=(26,54),form=OV(.30,.66),lead=.95,rad=.0125,up=.04,gn=.09,droop=.6)),'birch2':('aspen','birch',lambda:leafy(66,11.,6.4,.22,17,8,5,5,.80,ang=(28,58),form=OV(.28,.68),lead=.94,rad=.0125,up=.03,gn=.10,droop=.6)),
 'spruce1':('pine','pine',lambda:conifer(5,16.,7.0,.04,.30,7,1.12)),'spruce2':('pine','pine',lambda:conifer(8,14.,6.0,.04,.28,7,1.06,.50,.92)),'spruce3':('pine','pine',lambda:conifer(15,17.5,7.8,.07,.33,7,1.18,.70,.84,gaps=.16)),
 'pine1':('pine','pine',lambda:pine(4,18.,9.2,.42,25,.98)),'pine2':('pine','pine',lambda:pine(9,16.,8.8,.34,23,.98)),'pine3':('pine','pine',lambda:pine(21,19.,8.6,.46,22,1.0)),
 'bush1':('ash','oak',lambda:shrub(1,2.9,1.75,22,.56,10)),'bush2':('oak','oak',lambda:shrub(7,3.1,1.9,22,.54,10)),}
