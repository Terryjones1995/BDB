"""spectators. Four body types in golf day clothes cut from the base mesh's own body suit, posed by hand, thinned to three levels of detail.
Every part carries a number, so the game can mix hats, hair, sleeves and leg lengths on the same body. Writes crowd.gz"""
import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
from react import *; from bl_util import *; import pbd, gzip, json, struct
from wear import Surf, strip, outward, near_weights, face_loops, relax; from mathutils.bvhtree import BVHTree; from mathutils import Vector; from scipy.spatial import cKDTree
SHAPES.update(
 m1=(dict(gender=1.,age=33,muscle=.55,weight=.52,height=.55,prop=.6,race=(('caucasian',.6),('african',.4))),{}),
 m2=(dict(gender=1.,age=56,muscle=.42,weight=.80,height=.50,prop=.4),{'head/head-fat-incr':.3}),
 f1=(dict(gender=0.,age=29,muscle=.5,weight=.46,height=.55,prop=.65,race=(('caucasian',.5),('asian',.5))),{}),
 f2=(dict(gender=0.,age=50,muscle=.42,weight=.66,height=.48,prop=.45),{}))
KINDS=('m1','m2','f1','f2')
# parts the game can leave out, and what colours them
ALWAYS,TROUSER,BARE,CAP,SUNHAT,HAIRTOP,HAIRLOW,LONG,SHADES=range(9)
SKIN,TOP,BOTTOM,HAIR,HAT,SHOE,FORE,BEARD,SELF=range(9)           # FORE: sleeve or bare arm, BEARD: skin or whiskers, SELF: the colour as it is
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
def sub(v,F): u=np.unique(np.concatenate(F)); ix=-np.ones(len(v),int); ix[u]=np.arange(len(u)); return u,[[int(ix[a]) for a in f] for f in F]
def lip(V,F,keep,d=.012):
    """turn the open edges of a garment inward, so there is no seeing up a sleeve"""
    N=pbd.vnormals(V,pbd.tri(F)); V=list(V); F=list(F); src=list(range(len(V)))
    for L in face_loops(F):
        c=np.mean([V[i] for i in L],0)
        if not keep(c): continue
        o=len(V); V+=[np.array(V[i])-N[i]*d for i in L]; src+=L; m=len(L); F+=[[L[i],o+i,o+(i+1)%m,L[(i+1)%m]] for i in range(m)]
    return np.array(V),F,np.array(src)
def carve(V,F,phi,*A):
    """cut a mesh along phi = 0 and keep the side where it is positive. A: per-corner values to carry along"""
    T=pbd.tri(F); new={}; P=[*V]; A=[[*a] for a in A]; out=[]
    def mid(i,j):
        k=(min(i,j),max(i,j))
        if k not in new: i,j=k; t=np.clip(phi[i]/(phi[i]-phi[j]),0,1); new[k]=len(P); P.append(P[i]*(1-t)+P[j]*t); [a.append(a[i]*(1-t)+a[j]*t) for a in A]
        return new[k]
    for t in T:
        on=[phi[i]>0 for i in t]; n=sum(on)
        if n==3: out.append([int(i) for i in t])
        elif n: 
            k=on.index(True) if n==1 else on.index(False); a,b,c=int(t[k]),int(t[(k+1)%3]),int(t[(k+2)%3]); ab,ca=mid(a,b),mid(c,a); out+=[[a,ab,ca]] if n==1 else [[ab,b,c],[ab,c,ca]]
    u=np.unique(out); ix=-np.ones(len(P),int); ix[u]=np.arange(len(u)); return np.array(P)[u],[[int(ix[i]) for i in t] for t in out],*[np.array(a)[u] for a in A]
def dress(kind):
    """list of parts: V F w rgb region part, all in the rest pose"""
    B=load_body(kind); v,w,g,R=B['v'],B['w'],B['g'],B['rig']; J=lambda n:R.S[n][1]; fc=lambda n:[[q[0] for q in f] for f in g[n]]; T=fc('helper-tights'); H=fc('body'); P=[]; fem=kind[0]=='f'
    nT=pbd.vnormals(v,pbd.tri(T)); nB=pbd.vnormals(v,pbd.tri(H)); hipy,kny=J('thigh.L')[1],J('shin.L')[1]; hem=hipy-.055; cut=kny+.065; top=v[np.unique(np.concatenate(H))][:,1].max()
    def along(p,s): a,b=J('arm.'+s),J('fore.'+s); return ((p-a)@(b-a))/((b-a)@(b-a))
    armw=np.maximum(*[sum(w[:,R.i[b+'.'+s]] for b in('arm','armtw','fore','foretw','hand')+tuple(f'{n}{q}' for n in FING for q in(1,2,3)))+.5*w[:,R.i['delt.'+s]] for s in 'LR']); t=np.where(v[:,0]>0,along(v,'L'),along(v,'R')); isarm=armw>.5
    def part(name,V,F,W_,rgb,reg,pt): n=len(V); P.append(dict(name=name,V=np.asarray(V,float),F=F,w=W_,rgb=np.broadcast_to(np.asarray(rgb,float),(n,3)).copy(),reg=np.broadcast_to(reg,(n,)).copy(),pt=pt))
    # shirt, hanging loose over the waist
    SL=.66; nk=J('neck'); big=np.full(len(v),9.); dz=(v[:,2]-nk[2])/.06; col=nk[1]+(.020 if fem else -.006)-.040*np.clip(dz,0,1)+.016*np.clip(-dz,0,1); near=(np.abs(v[:,0])<(.095 if fem else .11))&~isarm
    phi=np.minimum.reduce([np.where(isarm,big,v[:,1]-hem),np.where(isarm,(SL-t)*.27,big),np.where(near,col-v[:,1],big)]); V,F,w1,n1,a1,t1=carve(v,T,phi,w,nT,isarm*1.,t); off=.008+.014*ss(hipy+.16,hem,V[:,1])*(1-a1)+a1*(.004+.011*ss(.2,SL,t1)); E=np.unique(np.concatenate(face_loops(F))); e0=V[E]+n1[E]*off[E][:,None]; V=V+n1*off[:,None]; V=relax(V,F,10 if fem else 8,.5,keep=None); V=V+n1*.004; V[E]=.35*V[E]+.65*e0
    L=max(face_loops(F),key=lambda L:V[L][:,1].mean()); c=V[L]; n=norm((c-c.mean(0))*[1,.2,1]); m=len(L); V,F,s=lip(V,F,lambda c:c[1]<J('chest')[1]+.02 or abs(c[0])>.15); part('top',V,F,w1[s],(1,1,1),TOP,ALWAYS)
    q=np.concatenate([c+[0,-.006,0]+n*.002,c+[0,.016,0]-n*.006,c+[0,.014,0]+n*.001,c+[0,-.010,0]+n*.017]); part('collar',q,outward(q,[[j*m+i,j*m+(i+1)%m,(j+1)*m+(i+1)%m,(j+1)*m+i] for j in range(3) for i in range(m)],c.mean(0)-[0,.1,0]),np.concatenate([w1[L]]*4),(.93,)*3,TOP,ALWAYS)
    # shorts, and the two kinds of leg below them
    V,F,w1,n1=carve(v,T,np.where(isarm,-1,np.minimum(hipy-.022-v[:,1],v[:,1]-cut)),w,nT); V=V+n1*(.001+.007*ss(hipy-.02,hipy-.08,V[:,1])+.008*ss(hipy-.1,cut,V[:,1]))[:,None]; E=np.unique(np.concatenate(face_loops(F))); e0=V[E].copy(); V=relax(V,F,5,.5); V[E]=e0; V,F,s=lip(V,F,lambda c:c[1]<hipy-.05,.008); part('bottom',V,F,w1[s],(1,1,1),BOTTOM,ALWAYS)
    V,F,w1,n1=carve(v,T,np.minimum(cut-v[:,1],v[:,1]-.072),w,nT); p=V; sx=np.where(p[:,0]>0,1,-1); ax=np.stack([np.interp(p[:,1],[J('foot.L')[1],kny],[J('foot.L')[0],J('shin.L')[0]])*sx,p[:,1],np.interp(p[:,1],[J('foot.L')[1],kny],[J('foot.L')[2]+.004,J('shin.L')[2]])],1); r=p-ax; rl=np.linalg.norm(r,axis=1); want=np.maximum(rl+.0148,np.interp(p[:,1],[.08,kny,cut],[.064,.068,0])); V=ax+r/rl[:,None]*want[:,None]; k_=ss(cut-.10,cut,p[:,1])[:,None]; V=V*(1-k_)+(p+n1*.016)*k_; E=np.unique(np.concatenate(face_loops(F))); e0=V[E].copy(); V=relax(V,F,4,.5); V[E]=e0; V,F,s=lip(V,F,lambda c:c[1]<.2); part('trouser',V,F,w1[s],(1,1,1),BOTTOM,TROUSER)
    V,F,w1,n1=carve(v,H,np.where(isarm,-1,np.minimum(cut+.05-v[:,1],v[:,1]-.07)),w,nB); sock=V[:,1]<.155; part('leg',V+n1*(sock*.004)[:,None],F,w1,np.where(sock[:,None],(.86,.86,.85),(.97,.95,.94)),np.where(sock,SELF,SKIN),BARE)
    V,F,w1,n1=carve(v,T,.105-v[:,1],w,nT); V=V+n1*.006; V[:,1]=np.maximum(V[:,1]-.004,-.002); V,F,s=lip(V,F,lambda c:True,.010); part('shoe',V,F,w1[s],np.where(V[:,1:2]<.020,(.80,.79,.76),(1,1,1)),np.where(V[:,1]<.020,SELF,SHOE),ALWAYS)
    # arms and hands
    m=isarm&(t>SL-.14); F=[f for f in H if m[f].all()]; u,F=sub(v,F); hand=sum(w[u][:,R.i[b+'.'+s]] for s in 'LR' for b in('hand',)+tuple(f'{n}{q}' for n in FING for q in(1,2,3))); part('arm',v[u]+nB[u]*(.003*(hand<.5))[:,None],F,w[u],(1,.98,.97),np.where(hand>.6,SKIN,FORE),ALWAYS)
    # head: features are painted into the corners
    nk=J('neck'); hw=w[:,R.i['head']]+w[:,R.i['neck']]; F=[f for f in H if (v[f][:,1].mean()>nk[1]-.055 and hw[f].mean()>.35 and abs(v[f][:,0]).mean()<.12)]; u,F=sub(v,F); p=v[u]; jb=joints(v*10); e=np.array([jb['eye.L'][0],jb['eye.R'][0]])/10; eye=e.mean(0); mo=(np.array(jb['oris01'][1])+np.array(jb['oris05'][1]))/20; rgb=np.ones((len(u),3)); fr=ss(0,.03,p[:,2]-eye[2]+.045)
    for q in e: d=p[:,:2]-q[:2]; rgb*=(1-.50*fr*np.exp(-(d[:,0]/.017)**2-((d[:,1]-.001)/.0095)**2))[:,None]; rgb*=(1-fr*(.60 if not fem else .48)*np.exp(-((d[:,0]-np.sign(q[0])*.002)/.019)**4-((d[:,1]-.0205)/.0058)**2))[:,None]
    d=p-mo; rgb*=1-fr[:,None]*np.exp(-(d[:,0]/.021)**4-(d[:,1]/.0085)**2)[:,None]*np.array([.20,.50,.48] if fem else [.20,.40,.40]); rgb*=1-fr[:,None]*(np.exp(-((np.abs(p[:,0])-.036)/.018)**2-((p[:,1]-eye[1]+.040)/.020)**2))[:,None]*np.array([.0,.13,.13]); rgb*=(1-.22*np.exp(-((p[:,1]-eye[1]+.118)/.018)**2)*ss(.02,-.01,np.abs(p[:,2]-eye[2]+.02)-.02))[:,None]
    jaw=(p[:,1]<mo[1]+.018)&(p[:,1]>mo[1]-.062)&(p[:,2]>eye[2]-.075)&~((np.abs(d[:,0])<.022)&(np.abs(d[:,1])<.0075)&(p[:,2]>eye[2]-.02))&((p[:,1]<mo[1]-.008)|(np.abs(p[:,0])>.030+.1*(p[:,1]-mo[1]))|(p[:,1]>mo[1]+.005)&(np.abs(p[:,0])<.028)|(p[:,2]<eye[2]-.03)); jaw&=p[:,1]<eye[1]-.030-.35*np.maximum(0,eye[2]-.055-p[:,2]); part('head',p,F,w[u],rgb,np.where(jaw,BEARD,SKIN),ALWAYS)
    one=lambda n:(lambda a:(a.__setitem__((slice(None),R.i['head']),1),a)[1])(np.zeros((n,len(R.names))))
    for s,q in zip('lr',e): F=fc(f'helper-{s}-eye'); u,F=sub(v,F); p=v[u]; c=(p.max(0)+p.min(0))/2; r=np.ptp(p[:,1])/2; d=np.linalg.norm((p-c)[:,:2],axis=1)/r; F=[f for f in F if p[f][:,2].mean()>c[2]+r*.25]; u2,F=sub(p,F); part('eye',p[u2]+[0,0,.0008],outward(p[u2],F,c),one(len(u2)),np.where(d[u2][:,None]<.55,(.05,.035,.025),(.74,.72,.70)),SELF,ALWAYS)
    # hair: the scalp pushed out, in a part that fits under a hat and a part that does not
    HS=Surf(*(lambda u,F:(v[u],F))(*sub(v,[f for f in H if v[f][:,1].mean()>nk[1] and abs(v[f][:,0].mean())<.13 and hw[f].mean()>.5]))); cz=(eye[2]-.075); ang=lambda p:np.abs(np.degrees(np.arctan2(p[:,0],p[:,2]-cz))); line=lambda p:eye[1]+np.interp(ang(p),[0,35,58,72,84,100,112,135,180],[.066,.062,.048,.022,-.004,.018,-.030,-.062,-.074])
    F=[f for f in H if hw[f].mean()>.5 and v[f][:,1].mean()>nk[1]]; u,F=sub(v,F); p=v[u]; k=p[:,1]-line(p); ear=(np.abs(p[:,0])>np.interp(p[:,2],[cz-.06,cz+.02],[.070,.076]))&(p[:,1]<eye[1]+.020)&(p[:,1]>eye[1]-.055)
    F=[f for f in F if k[f].mean()>0 and not ear[f].mean()>.5]; u2,F=sub(p,F); q=p[u2]; kk=k[u2]; th=(.003+(.016 if fem else .010)*ss(0,.06,kk)+.005*ss(eye[1]+.06,top,q[:,1])); V=q+norm(nB[u][u2]*.7+norm(q-[0,eye[1],cz])*.6)*th[:,None]; V=relax(V,F,3,.5); hb=eye[1]+.040; rng=np.random.default_rng(3); tone=.80+.34*vn(V,60)
    for nm,pt,mk in(('hairlow',HAIRLOW,lambda y:y<hb+.012),('hairtop',HAIRTOP,lambda y:y>=hb+.002)):
        G=[f for f in F if mk(V[f][:,1].mean())]; u3,G=sub(V,G); part(nm,V[u3],G,one(len(u3)),tone[u3][:,None],HAIR,pt)
    hs=Surf(V,F)
    # long hair: a curtain round the back and sides
    cols=[]; A=np.radians(np.linspace(78,282,19)); drop=.205 if kind=='f1' else .115; sh=J('neck')[1]
    for a in A:
        d=np.array([np.sin(a),0,np.cos(a)]); back=.5-.5*np.cos(a); o=np.array([0,eye[1]+.045,cz]); h=hs.b.ray_cast(Vector(o+d*.3),Vector(-d),.3); r0=np.linalg.norm(np.array(h[0])-o) if h[0] is not None else .085; c=[o+d*(r0-.004)]
        for t_ in np.linspace(0,1,8)[1:]: y=-(.115+drop*(.72+.28*back))*t_; r=r0+.010*np.sin(np.pi*min(1,t_*1.3))-.016*t_**2+(.012*back*t_ if t_<.7 else .010*back); c.append(o+d*r+np.array([0,y,-.012*t_*back]))
        cols.append(c)
    V,F=strip(cols); F=outward(V,F,np.array([0,eye[1]-.05,cz])); wl=one(len(V)); lo=ss(sh+.02,sh-.07,V[:,1])[:,None]; wl=wl*(1-.55*lo); wl[:,R.i['neck']]+=.25*lo[:,0]; wl[:,R.i['chest']]+=.30*lo[:,0]; part('long',V,F,wl,(.78+.36*vn(V*np.array([1,.12,1]),90))[:,None],HAIR,LONG)
    # cap and sun hat
    yb=eye[1]+.046; n=18; An=np.linspace(0,2*np.pi,n+1)[:-1]; base=[]
    for a in An: d=np.array([np.sin(a),0,np.cos(a)]); o=np.array([0,yb-.018*(1-np.cos(a))/2,cz]); h=HS.b.ray_cast(Vector(o+d*.3),Vector(-d),.3); base.append((np.linalg.norm(np.array(h[0])-o) if h[0] is not None else .08)+.012)
    base=np.array(base); cols=[]; ty=top+.022
    for a,r in zip(An,base): d=np.array([np.sin(a),0,np.cos(a)]); y=yb-.018*(1-np.cos(a))/2; f=max(0,np.cos(a))**1.5; cols.append([np.array([0,y+.004,cz])+d*(r-.008)]+[np.array([0,y+(ty-y)*np.sin(q)**(1-.16*f),cz])+d*r*np.cos(q)**(.80-.1*f) for q in np.linspace(0,np.pi/2,7)])
    V,F=strip(cols,True); part('cap',V,outward(V,F,np.array([0,yb+.02,cz])),one(len(V)),(1,1,1),HAT,CAP); cols=[]
    for a in np.radians(np.linspace(-64,64,9)): d=np.array([np.sin(a),0,np.cos(a)]); r=np.interp(a%(2*np.pi),np.r_[An,2*np.pi],np.r_[base,base[0]]); o=np.array([0,yb,cz])+d*(r-.002); L=.080*np.sqrt(max(0,1-abs(a/1.12)**2.6)); cols.append([o+np.array([np.sin(a)*.2,0,1])*L*s_+[0,-.020*s_*L/.08-.028*(o[0]/.075)**2*s_,0] for s_ in(0,.5,1)])
    V,F=strip(cols); F=outward(V,F,np.array([0,yb-.5,cz])); part('peak',np.concatenate([V,V-[0,.004,0]]),F+[[i+len(V) for i in f[::-1]] for f in F],one(2*len(V)),np.r_[np.ones((len(V),3)),np.full((len(V),3),.55)],HAT,CAP)
    cols=[]
    for a,r in zip(An,base): d=np.array([np.sin(a),0,np.cos(a)]); o=np.array([0,yb+.004,cz-.004]); w_=.082+.010*np.cos(2*a); cols.append([o+d*(r+q)+[0,h,0] for q,h in((w_,-.030),(w_*.55,-.012),(.004,.002),(.006,.016),(.000,.022),(-.010,.078),(-.026,.096),(-.060,.100),(-base.max()-.0,.101))])
    V,F=strip(cols,True); k=len(cols[0]); rgb=np.ones((len(V),3)); [rgb.__setitem__(slice(i*k+2,i*k+4),.30) for i in range(n)]; part('sunhat',V,outward(V,F,np.array([0,yb+.01,cz])),one(len(V)),rgb,HAT,SUNHAT)
    # wraparound sunglasses
    cols=[]
    for x in np.linspace(-.062,.062,9): h=HS.b.ray_cast(Vector((x,eye[1]+.002,eye[2]+.2)),Vector((0,0,-1)),.4); z=(h[0][2] if h[0] is not None else eye[2]-.02); z=max(z,eye[2]+.006-abs(x)**2*9)+.009; hh=.0155-.006*np.exp(-(x/.008)**2)-.05*max(0,abs(x)-.05); cols.append([[x,eye[1]+.003+hh,z],[x,eye[1]+.002-hh*1.05,z-.003]])
    V,F=strip([[np.array(q) for q in c] for c in cols]); part('shades',V,outward(V,F,np.array([0,eye[1],cz])),one(len(V)),(.015,.016,.02),SELF,SHADES)
    return P,R,B
def vn(p,k):                                                   # soft noise
    r=np.random.default_rng(1).normal(size=(12,3)); ph=np.random.default_rng(2).random(12)*6.28; return np.clip(.5+.5*np.mean([np.sin(k*(p@norm(a))+b) for a,b in zip(r,ph)],0)*2.2,0,1)
BUDGET=dict(top=(440,150,54),collar=(70,20,0),bottom=(240,84,34),trouser=(170,56,24),leg=(150,48,22),shoe=(130,40,14),arm=(440,112,36),head=(640,140,36),eye=(14,0,0),hairlow=(130,40,14),hairtop=(80,30,10),long=(110,40,14),cap=(110,44,16),peak=(34,14,6),sunhat=(140,56,24),shades=(16,8,0))
def thin(V,F,n):
    """collapse a mesh to about n triangles"""
    T=pbd.tri(F)
    if len(T)<=n: return V,T
    o=mesh_obj('t',y2z(V),T); m=o.modifiers.new('d','DECIMATE'); m.ratio=n/len(T); m.use_collapse_triangulate=True; d=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); a=np.empty(len(d.vertices)*3); d.vertices.foreach_get('co',a); d.calc_loop_triangles(); t=np.empty(len(d.loop_triangles)*3,np.int32); d.loop_triangles.foreach_get('vertices',t); bpy.data.objects.remove(o); return z2y(a.reshape(-1,3)),t.reshape(-1,3)
REST=lambda:dict(hips=(0,0,0),chest=(0,0,0),head=(0,0,0),root=(0,0,0),clavL=(0,0),clavR=(0,0),wL=(.12,-.50,.07),wR=(.11,-.505,.045),eL=(.14,0,-.15),eR=(.14,0,-.15),pL=(-1,0,-.3),pR=(-1,0,-.3),bL=(0,0,.05),bR=(0,0,.05),curl=(.35,.35),sit=0)
POSES=dict(
 stand=dict(hips=(0,1,-1.5),chest=(3,2,1.5),head=(0,2,0),root=(.018,-.008,0)),
 folded=dict(hips=(4,1,1.5),chest=(0,0,-1),head=(0,1,0),root=(-.015,-.008,0),wL=(-.215,-.225,.215),eL=(.30,-.26,.02),pL=(0,0,-1),wR=(-.195,-.185,.165),eR=(.30,-.26,.02),pR=(0,0,-1),bL=(0,.1,0),bR=(0,.1,0),clavL=(0,10),clavR=(0,10)),
 clapo=dict(chest=(0,3,0),head=(0,0,0),wL=(-.03,-.185,.335),wR=(-.03,-.215,.325),eL=(.22,-.22,-.1),eR=(.22,-.22,-.1),pL=(-1,0,-.1),pR=(-1,0,-.1),bL=(0,.55,.1),bR=(0,.45,.1),curl=(.08,.08)),
 claps=dict(chest=(0,4,0),head=(0,0,0),wL=(-.158,-.165,.350),wR=(-.150,-.200,.345),eL=(.22,-.22,-.1),eR=(.22,-.22,-.1),pL=(-1,0,0),pR=(-1,0,0),bL=(0,.55,.1),bR=(0,.45,.1),curl=(.05,.05),clavL=(0,6),clavR=(0,6)),
 cheer=dict(chest=(0,-9,0),head=(0,-15,0),hips=(0,-2,0),root=(0,.0,.0),wL=(.17,.455,.10),wR=(.19,.43,.13),eL=(.30,-.05,.05),eR=(.30,-.05,.05),pL=(0,0,1),pR=(0,0,1),bL=(-.1,.2,0),bR=(-.1,.2,0),clavL=(26,8),clavR=(24,8),curl=(.10,.10)),
 pump=dict(chest=(-10,-4,-3),head=(0,-8,0),hips=(-4,1,0),root=(0,-.02,0),wL=(.06,-.02,.34),wR=(.05,.34,.20),eL=(.20,-.22,.02),eR=(.26,-.10,.10),pL=(-1,0,0),pR=(-1,0,0),bL=(0,.3,0),bR=(0,.1,0),clavL=(6,6),clavR=(22,12),curl=(1,1)),
 groan=dict(chest=(0,-6,0),head=(0,6,0),hips=(0,0,0),wL=(-.075,.270,.045),wR=(-.075,.270,.045),eL=(.40,.16,.10),eR=(.40,.16,.10),pL=(-.75,-.65,0),pR=(-.75,-.65,0),bL=(-.3,.15,0),bR=(-.3,.15,0),clavL=(20,4),clavR=(20,4),curl=(.25,.25)),
 sit=dict(sit=1,hips=(0,-8,0),chest=(0,7,0),head=(0,-2,0),aL=(.125,.155,.335),aR=(.135,.155,.325),eL=(.20,.05,-.16),eR=(.20,.05,-.16),pL=(0,-1,0),pR=(0,-1,0),bL=(0,-.2,.3),bR=(0,-.2,.3),curl=(.3,.3)),
 sitfwd=dict(sit=1,hips=(0,8,0),chest=(0,33,0),head=(0,4,0),aL=(.045,.160,.435),aR=(.030,.130,.450),eL=(.30,-.10,-.08),eR=(.30,-.10,-.08),pL=(-1,.2,0),pR=(-1,.2,0),bL=(-.1,-.25,.1),bR=(-.1,-.25,.1),curl=(.6,.6)),
 sitclapo=dict(sit=1,hips=(0,-5,0),chest=(0,6,0),head=(0,-1,0),wL=(-.03,-.185,.335),wR=(-.03,-.215,.325),eL=(.22,-.22,-.1),eR=(.22,-.22,-.1),pL=(-1,0,-.1),pR=(-1,0,-.1),bL=(0,.55,.1),bR=(0,.45,.1),curl=(.08,.08)),
 sitclaps=dict(sit=1,hips=(0,-5,0),chest=(0,7,0),head=(0,-1,0),wL=(-.158,-.165,.350),wR=(-.150,-.200,.345),eL=(.22,-.22,-.1),eR=(.22,-.22,-.1),pL=(-1,0,0),pR=(-1,0,0),bL=(0,.55,.1),bR=(0,.45,.1),curl=(.05,.05),clavL=(0,6),clavR=(0,6)))
SEAT=.44
def pose(R,spec):
    """one pose from a few numbers: world rotations and joint positions. origin under the hips, on the ground (or on the step in front of the seat)"""
    p={**REST(),**spec}; k=R.i; wh=lambda b:R.bind[k[b]]; W=np.repeat(np.eye(3)[None],len(R.names),0); hp,ch,hd=rot(*p['hips']),rot(*p['chest']),rot(*p['head']); W[k['hips']],W[k['chest']],W[k['head']]=hp,ch,hd; W[k['spine1']],W[k['spine2']],W[k['neck']]=slerp(hp,ch,.30),slerp(hp,ch,.66),slerp(ch,hd,.45)
    for sd,sx in(('L',1),('R',-1)): up,fw=np.radians(p['clav'+sd]); W[k['clav.'+sd]]=ch@aa(np.array([0,1.,0]),-fw*sx)@aa(np.array([0,0,1.]),up*sx)
    th=(wh('thigh.L')+wh('thigh.R'))/2; off=th-wh('hips'); root=np.array([0,SEAT+.092,0])-hp@off+[0,0,-.02] if p['sit'] else wh('hips')-[0,0,th[2]]+np.array(p['root']); Q=R.pos(W[None],root[None])[0]; yr=RY(np.radians(p['chest'][0]))
    for sd,sx in(('L',1),('R',-1)):
        ax=lambda q:yr@np.array([q[0]*sx,q[1],q[2]]); l1=np.linalg.norm(wh('fore.'+sd)-wh('arm.'+sd)); l2=np.linalg.norm(wh('hand.'+sd)-wh('fore.'+sd)); S=Q[k['arm.'+sd]]; sc=(l1+l2)/.56
        if 'a'+sd in p: a=p['a'+sd]; kl=np.linalg.norm(wh('shin.L')-wh('thigh.L'))/.45; w=np.array([a[0]*sx,SEAT+a[1],a[2]*kl])
        else: w=S+ax(p['w'+sd])*sc
        el,wr=ik2(S,w,S+(w-S)*.5+ax(p['e'+sd]),l1,l2); U,Fw=norm(el-S),norm(wr-el); A=arm_roll(R,sd,U,Fw); W[k['arm.'+sd]]=A; W[k['fore.'+sd]]=align(A@norm(wh('hand.'+sd)-wh('fore.'+sd)),Fw)@A
        H=Hand(R,sd); sgn=np.sign(np.cross(H.F[:,0],H.F[:,1])@H.F[:,2]); f=norm(Fw+ax(p['b'+sd])); nn=ax(p['p'+sd]); nn=norm(nn-(nn@f)*f); W[k['hand.'+sd]]=H.frame(f,norm(np.cross(nn,f))*sgn,nn); c=np.cross(H.F[:,0],H.F[:,2]); q=p['curl'][0 if sd=='L' else 1]
        for n in FING:
            a=0.
            for j,b in zip((1,2,3),(1.35,1.65,.8) if n!='thumb' else (.25,.5,.5)): a+=b*q; W[k[f'{n}{j}.{sd}']]=W[k['hand.'+sd]]@aa(c,a)
        # legs
        T_,Sh,Fo=k['thigh.'+sd],k['shin.'+sd],k['foot.'+sd]; l1=np.linalg.norm(wh('shin.'+sd)-wh('thigh.'+sd)); l2=np.linalg.norm(wh('foot.'+sd)-wh('shin.'+sd)); hipj=Q[T_]; an=np.array([sx*(.125 if p['sit'] else .105),wh('foot.L')[1],hipj[2]+l1*.97]) if p['sit'] else np.array([sx*.105,wh('foot.L')[1],-.02 if sx>0 else .01])
        kn,wr=ik2(hipj,an,(hipj+an)/2+(np.array([sx*.04,.3,.3]) if p['sit'] else np.array([sx*.03,0,.3])),l1,l2); a,b=norm(kn-hipj),norm(wr-kn); x=np.cross(a,b); h=-norm(x) if np.linalg.norm(x)>.12 else -norm(hp@np.array([1.,0,0])); fr=lambda a,h:(lambda h:np.stack([a,h,np.cross(a,h)],1))(norm(h-(h@a)*a)); xb=np.array([-1.,0,0]); W[T_]=fr(a,h)@fr(norm(wh('shin.'+sd)-wh('thigh.'+sd)),xb).T; W[Sh]=fr(b,h)@fr(norm(wh('foot.'+sd)-wh('shin.'+sd)),xb).T; W[Fo]=W[k['toe.'+sd]]=RY(np.radians(sx*-4.))
    W=W[None]; split_twist(R,W); return W[0],R.pos(W,root[None])[0]
def build(kind,lods=(0,1,2),ao=True):
    P,R,B=dress(kind); out=dict(V=[],F=[],w=[],rgb=[],reg=[],pt=[],own=[]); idx=[]; o=0
    for L in lods:
        tr=[]
        for i,q in enumerate(P):
            n=BUDGET[q['name']][L]
            if not n: continue
            V,T=thin(q['V'],q['F'],n); d,j=cKDTree(q['V']).query(V,k=3); k=1/(d+2e-4); k/=k.sum(1,keepdims=True); w=(q['w'][j]*k[:,:,None]).sum(1); out['V'].append(V); out['w'].append(w/w.sum(1,keepdims=True)); out['rgb'].append((q['rgb'][j]*k[:,:,None]).sum(1)); out['reg'].append(q['reg'][j[:,0]]); out['pt'].append(np.full(len(V),q['pt'])); out['own'].append(np.full(len(V),L*100+i)); tr.append(T+o); o+=len(V)
        idx.append(np.concatenate(tr))
    M={k:np.concatenate(v) for k,v in out.items() if k!='F'}; M['idx']=idx; M['names']=[q['name'] for q in P]; rays=norm(np.random.default_rng(7).normal(size=(26,3))); M['pos']=[];M['nor']=[];M['ao']=[];M['neck']=[]; M['R']=R
    for nm,sp in POSES.items():
        W,Q=pose(R,sp); x=R.skin(M['V'],M['w'],W,Q); N=np.zeros_like(x)
        for T in idx: N+=pbd.vnormals(x,T)
        N=norm(N); a=np.ones(len(x)); M['neck'].append(Q[R.i['neck']]+W[R.i['neck']]@np.array([0,.02,0]))
        if ao:
            for L,T in zip(lods,idx):
                keep=~np.isin(M['pt'][T[:,0]],(TROUSER,CAP,SUNHAT,LONG,SHADES)); t=BVHTree.FromPolygons([tuple(p) for p in x],[tuple(int(i) for i in f) for f in T[keep]]); ids=np.unique(T)
                for i in ids:
                    c=rays@N[i]; r=rays*np.sign(c)[:,None]; c=np.abs(c); s=Vector(x[i]+N[i]*.006); hit=sum(c[j]*(1-.7*h[3]/.4) for j in range(len(r)) if (h:=t.ray_cast(s,Vector(r[j]),.4))[0] is not None); a[i]=1-hit/c.sum()
        M['pos'].append(x);M['nor'].append(N);M['ao'].append(a)
    print(kind,'corners',len(M['V']),'triangles',[len(t) for t in idx]); return M
COL={SKIN:(.46,.28,.20),FORE:(.46,.28,.20),BEARD:(.46,.28,.20),TOP:(.75,.18,.10),BOTTOM:(.60,.55,.44),HAIR:(.10,.055,.03),HAT:(.80,.80,.76),SHOE:(.75,.75,.75),SELF:(1,1,1)}
def preview(M,pi,x0,hide,L=0,z0=0.):
    """put one posed body in the Blender scene"""
    T=M['idx'][L]; T=T[~np.isin(M['pt'][T[:,0]],hide)]; u=np.unique(T); ix=-np.ones(len(M['V']),int); ix[u]=np.arange(len(u)); o=mesh_obj('p',y2z(M['pos'][pi][u]+[x0,z0,0]),ix[T]); c=np.array([COL[r] for r in M['reg'][u]])*M['rgb'][u]*M['ao'][pi][u][:,None]; a=o.data.color_attributes.new('c','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[c,np.ones(len(u))].astype(np.float32).ravel()); m=bpy.data.materials.get('vc')
    if not m: m=mat('vc',(1,1,1),.75); n=m.node_tree.nodes.new('ShaderNodeVertexColor'); n.layer_name='c'; m.node_tree.links.new(n.outputs[0],m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    o.data.materials.append(m); return o

def walk(V):
    """an order that always steps to a near neighbour, so the steps between corners stay small"""
    left=list(range(len(V))); at=left.pop(int(np.argmin(V[:,1]))); o=[at]
    while left: d=((V[left]-V[at])**2).sum(1); at=left.pop(int(np.argmin(d))); o.append(at)
    return o
def steps(a,bits):
    """whole numbers as differences, low bytes first and high bytes after"""
    d=np.diff(np.r_[0,a.astype(np.int64)]); z=np.where(d<0,-2*d-1,2*d).astype(np.uint16); return (z&255).astype(np.uint8).tobytes()+((z>>8).astype(np.uint8).tobytes() if bits>8 else b'')
def export(path='/home/claude/bdb/golf/assets/crowd.gz'):
    """one gz: a JSON index, then for each body the corners (colour, colour slot, part, head share, height), every pose (positions and shading as steps) and three triangle lists"""
    head=dict(poses=list(POSES),seat=SEAT,bodies={}); blobs=[]; off=0
    for k in KINDS:
        reset(); M=build(k); n=len(M['V']); own=np.zeros(n,int); at=0
        for i,t in enumerate(M['idx']): own[np.unique(t)]=i
        key=own*100+M['pt']; o=[]; [o.extend(np.where(key==q)[0][walk(M['V'][key==q])]) for q in np.unique(key)]; o=np.array(o); inv=np.empty(n,int); inv[o]=np.arange(n); idx=[inv[t] for t in M['idx']]; V,w,rgb,reg,pt=[M[q][o] for q in('V','w','rgb','reg','pt')]
        pos=np.stack(M['pos'])[:,o]; ao=np.stack(M['ao'])[:,o]; R=M['R']; lo,hi=pos.reshape(-1,3).min(0),pos.reshape(-1,3).max(0); sc=(hi-lo).max()/4095; hw=ss(M['neck'][0][1]-.02,M['neck'][0][1]+.05,pos[0][:,1]); hw[np.isin(pt,(CAP,SUNHAT,HAIRTOP,HAIRLOW,SHADES))]=1; hw[w[:,R.i['head']]>.9]=1; hw*=(w[:,R.i['head']]+w[:,R.i['neck']]>.25)
        T=[t[np.lexsort((t[:,2],t[:,1],t[:,0]))] for t in [np.array([np.roll(f,-int(np.argmin(f))) for f in t]) for t in idx]]
        b=[np.round(np.clip(rgb[:,i]/1.25,0,1)*255).astype(np.uint8).tobytes() for i in range(3)]+[reg.astype(np.uint8).tobytes(),pt.astype(np.uint8).tobytes(),np.round(hw*255).astype(np.uint8).tobytes(),np.round(np.clip(V[:,1]/2,0,1)*255).astype(np.uint8).tobytes()]
        for p,q in zip(pos,ao): b+=[steps(np.round((p[:,i]-lo[i])/sc),16) for i in range(3)]+[steps(np.round(np.clip(q,0,1)*31),8)]
        b+=[steps(t.ravel(),16) for t in T]
        head['bodies'][k]=dict(n=n,idx=[int(t.size) for t in T],off=off,lo=[round(float(q),4) for q in lo],sc=float(sc),neck=[[round(float(q),3) for q in p] for p in M['neck']],tall=round(float(pos[0][:,1].max()),3)); blobs+=b; off+=sum(len(q) for q in b)
    j=json.dumps(head,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); raw=struct.pack('<4sI',b'BDBC',len(j))+j+b''.join(blobs); g=gzip.compress(raw,9); open(path,'wb').write(g); print('raw',len(raw)//1024,'KB gz',len(g)//1024,'KB')
if __name__=='__main__' and sys.argv[0].endswith('crowd.py'): export()
