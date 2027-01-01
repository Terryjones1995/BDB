"""put a golfer together and write it for the game. usage: build.py golfer|bdb"""
import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
from face import *; import gzip,json,struct,glob; from PIL import ImageDraw,ImageFont
kind=sys.argv[-1]; OUT='/home/claude/bdb/golf/assets/'; reset(); D=Dresser(kind); R=D.R; NB=len(R.names); K=pickle.load(open(f'/home/claude/gfx/out/{kind}_wear.pkl','rb')); D.HS,_=head_surf(D); h=Head(D); H=h.H; bdb=kind=='bdb'; v=D.BB['v']; W=D.BB['w']; Fb=h.F; nb=pbd.vnormals(v,pbd.tri(Fb)); P=[]
EXP=[]                                                         # smile, frown, blink: where every face point goes
for sh in (dict(zip(['mouth-corner-puller','mouth-upward-retraction','eye-left-slit','eye-right-slit','eyebrows-left-up','eyebrows-right-up'],[1.0,.18,.34,.34,.22,.22])),{'mouth-depression':.85,'mouth-compression':.25,'eyebrows-left-inner-up':.7,'eyebrows-right-inner-up':.7,'eye-left-slit':.22,'eye-right-slit':.22},{'eye-left-closure':1.,'eye-right-closure':1.}):
    o=np.zeros_like(v)
    for n_,w_ in sh.items(): i_,q_=target('expression/units/caucasian/'+n_); o[i_]+=q_*w_/10
    EXP.append(o); print('face shape moves',round(float(np.linalg.norm(o,axis=1).max()*1000),1),'mm')
EXP=np.stack(EXP,1)
one=lambda b,n:(lambda w:(w.__setitem__((slice(None),R.i[b]),1),w)[1])(np.zeros((n,NB)))
def part(name,V,F,w,col,tint=0,rough=.8,metal=0,uv=None,N=None,lod=None):
    V=np.asarray(V,float); T=F if isinstance(F,np.ndarray) and F.shape[1]==3 else pbd.tri(F); N=pbd.vnormals(V,T) if N is None else N; m=np.zeros((len(V),4)); m[:,0]=tint; m[:,1]=rough; m[:,2]=metal; m[:,3]=0 if uv is None else 1; P.append(dict(name=name,V=V,N=N,T=T,w=w,uv=np.zeros((len(V),2)) if uv is None else uv,col=np.broadcast_to(np.asarray(col,float),(len(V),3)),m=m,lod=T if lod is None else pbd.tri(lod),ex=np.zeros((len(V),3,3)),den=np.zeros(len(V))))
def take(ids): F=[Fb[i] for i in ids]; u=np.unique(np.concatenate(F)); ix=-np.ones(len(v),int); ix[u]=np.arange(len(u)); return u,[[int(ix[a]) for a in f] for f in F]
po,ch,dt=K['polo'],K['chinos'],K['details']; cy=po['fit'][:,1]; keepF=lambda F,y:[f for f in F if y[f].mean()>D.belt-.004]; CL=lambda x:np.stack([x[:,0]+.5,x[:,1]/2],1)      # cloth coordinates ride in the uv
part('polo',po['bind'],keepF(po['F2'],cy),po['w'],(1,1,1),1,.86,uv=CL(po['rest']),lod=keepF(po['F'],cy))
def deco(n,VF,src,col,tint=0,rough=.8,metal=0): V,F=VF; part(n,V,F,near_weights(V,src['bind'],src['w']),col,tint,rough,metal)
nC=po['n']; DI=[]; DW=[]; a_,b_=submap(po['F'],nC); DI.append(a_); DW.append(b_)
co_=dt['collar']; V_,F_=shell(co_['V'],co_['F'],pbd.vnormals(co_['V'],pbd.tri(co_['F'])),.0018); part('collar',V_,F_,np.concatenate([co_['w']]*2),(1,)*3,6,.9); deco('placket',dt['placket'],po,(.97,)*3,1,.9); [deco('button',b,po,(.80,.80,.77),0,.35) for b in dt['buttons']]; [deco('cuff',b,po,(1,)*3,6,.92) for b in dt['cuffs']]
m_=P[0]['m']; pb=po['bind']; eg=np.array(sorted({i for L in face_loops(po['F2']) if abs(pb[L][:,0]).mean()>.2 for i in L})); q_=cKDTree(pb[eg]).query(pb)[0]<.0165; m_[q_,0]=6; m_[q_,3]=0
CS=Surf(po['bind'][:nC],po['F'])                                # trim rides on the shirt cage
for q in P[1:]:
    I=np.zeros((len(q['V']),4),int); w4=np.zeros((len(q['V']),4))
    if q['name']=='collar': nk_=len(co_['V']); I[:,0]=nC+np.arange(2*nk_)%nk_; w4[:,0]=1; DI.append(I); DW.append(w4); continue
    for i,p_ in enumerate(q['V']): _,_,t_,b_=CS.near(p_); I[i,:3]=t_; w4[i,:3]=np.clip(b_,0,1)
    DI.append(I); DW.append(w4/w4.sum(1,keepdims=True))
SWD=[np.concatenate([a[1],b[0]]) for a,b in zip(K['swing'],co_['d'])]; SWN=[np.concatenate([a[2],b[1]]) for a,b in zip(K['swing'],co_['d'])]
part('chinos',ch['bind'],ch['F2'],ch['w'],(1,1,1),2,.88,uv=CL(ch['rest']),lod=ch['F']); nS=nC+len(co_['V']); a_,b_=submap(ch['F'],ch['n']); DI.append(a_+nS); DW.append(b_); DI=np.concatenate(DI); DW=np.concatenate(DW); nD=len(DI); assert nD==sum(len(q['V']) for q in P)
TR=K['trousers']; TK=trouser_keys([q[0] for q in K['swing']],[q[0] for q in TR]); SHD,SHN=SWD,SWN; SWD=[np.concatenate([a,TR[i][1]]) for a,i in zip(SHD,TK)]
deco('belt',dt['belt'],ch,(.022,.022,.024) if bdb else (.050,.024,.013),0,.42); [deco('buckle',b,ch,(.80,)*3,0,.24,1) for b in dt['buckle']]; [deco('loop',b,ch,(.97,)*3,2,.9) for b in dt['loops']]
PC={'upper':((.80,.80,.78),.38),'saddle':((.055,.028,.016) if bdb else (.030,.050,.115),.34),'tongue':((.76,.76,.74),.5),'toe':((.80,.80,.78),.36),'sole':((.62,.61,.58),.7),'welt':((.30,.27,.24),.7),'sock':((.80,.80,.80),.95),'lace':((.84,.84,.84),.9)}
for V,F,pt,w in K['shoes']:                                    # each part keeps its own vertices so the colours stay crisp
    for nm in PC:
        G=[f for f,p_ in zip(F,pt) if p_==nm]; u=np.unique(np.concatenate(G)); ix=-np.ones(len(V),int); ix[u]=np.arange(len(u)); N=pbd.vnormals(np.asarray(V,float),pbd.tri([f for f,p_ in zip(F,pt) if (p_ in('sole','welt'))==(nm in('sole','welt')) and (p_ in('sock','lace'))==(nm in('sock','lace'))]))[u]; part('shoe',V[u],[[int(ix[a]) for a in f] for f in G],w[u],PC[nm][0],0,PC[nm][1],N=N)
im=paint(h,kind); SK=np.array((.50,.315,.225)) if bdb else np.array((.475,.290,.200)); u,F=take(h.keep); uv=h.uv(v[u]); T=pbd.tri(F).copy(); V=v[u]; N=nb[u]; w=W[u]; span=np.ptp(uv[T][:,:,0],axis=1)>.5; extra={}
for t in np.where(span)[0]:                                    # triangles across the seam at the back get their own copies
    for j in range(3):
        a=T[t,j]
        if uv[a,0]<.5: extra.setdefault(a,len(V)+len(extra)); T[t,j]=extra[a]
if extra: e=np.array(list(extra)); V=np.concatenate([V,V[e]]); N=np.concatenate([N,N[e]]); w=np.concatenate([w,w[e]]); uv=np.concatenate([uv,uv[e]+[1,0]])
sink=np.clip(neckline(h.nk,V)-.003-V[:,1],0,.03); V=V-N*np.minimum(sink*.5,.011)[:,None]      # tucked in under the shirt
part('head',V,T,w,(1,1,1),4,.52,0,np.stack([np.clip(uv[:,0],0,1),1-(1-uv[:,1])*TH/(TH+EH)],1),N); P[-1]['ex']=EXP[np.concatenate([u,u[e]]) if extra else u]; face_u=u; cen=np.array([v[f].mean(0) for f in Fb])
for sd in 'LR':
    a,b,c=D.q('upperarm01.'+sd),D.q('lowerarm01.'+sd),D.q('wrist.'+sd); ln=np.linalg.norm(b-a); d=(b-a)/ln; fl=np.linalg.norm(c-b); fd=(c-b)/fl; aw=.5*W[:,R.i['delt.'+sd]]+sum(W[:,R.i[b_+'.'+sd]] for b_ in ('arm','armtw','fore','foretw','hand')+tuple(f'{n}{q}' for n in FING for q in(1,2,3))); arm=(np.array([aw[f].mean() for f in Fb])>.5)&((cen-a)@d>.34*ln); al=(cen-b)@fd; glove=sd=='L'; cut=fl-.030
    ids=np.where(arm&((al<cut+.012) if glove else True))[0]; u,F=take(ids); p=v[u]; n1=vn3(p,45,4); hd=np.clip(((p-c)@fd)/.02,0,1); knk=np.zeros(len(u))
    for f in FING[1:]:
        for q in(1,2,3): knk=np.maximum(knk,np.exp(-(np.linalg.norm(p-R.S[f'{f}{q}.{sd}'][1]-np.array([0,.008,0]),axis=1)/.009)**2))
    part('arm',p,F,W[u],SK*(1+.12*(n1-.5))[:,None]*(1-.10*hd[:,None]*np.array([.2,1,1]))*(1-knk[:,None]*np.array([.02,.20,.20])),4,.55,N=nb[u])
    if glove:
        ids=np.where(arm&(al>=cut))[0]; u,F=take(ids); p=v[u]+nb[u]*.0011; L=max(face_loops(F),key=len); e=np.array(L); q=len(p); p2=np.concatenate([p,p[e]+nb[u][e]*.0011-fd*.0035,p[e]-nb[u][e]*.0022-fd*.003]); m=len(L); F=F+[[L[i],L[(i+1)%m],q+(i+1)%m,q+i][::-1] for i in range(m)]+[[q+i,q+(i+1)%m,q+m+(i+1)%m,q+m+i][::-1] for i in range(m)]; T=pbd.tri(F); s1=np.zeros(len(p2))
        for f in FING:
            for z in(1,2,3): s1=np.maximum(s1,np.exp(-(np.linalg.norm(p2-R.S[f'{f}{z}.{sd}'][1],axis=1)/.011)**2))
        part('glove',p2,T,np.concatenate([W[u],W[u][e],W[u][e]]),np.array((.80,.80,.785))*(1-.14*s1[:,None]),0,.48)
hw=lambda n:one('head',n)
for sd in 'LR':
    F=[[q[0] for q in f] for f in D.B.g['helper-l-eye' if sd=='L' else 'helper-r-eye']]; u=np.unique(np.concatenate(F)); ix=-np.ones(len(v),int); ix[u]=np.arange(len(u)); F=[[int(ix[a]) for a in f] for f in F]; p=v[u]; c=(p.max(0)+p.min(0))/2; r=np.ptp(p[:,1])/2; q=(p-c)/r; part('eye',p,outward(p,F,c),hw(len(p)),(1,1,1),0,.08,0,np.stack([(31.5+np.clip(q[:,0],-.97,.97)*32)/TW,1-(TH+31.5-np.clip(q[:,1],-.97,.97)*32)/(TH+EH)],1))
C=cap(D,H,D.HS)
def logo(S_,c,d,wm,hm,box,off,src):
    """a small patch laid on the surface, showing a corner of the picture"""
    r=norm_(np.cross([0,1.,0],d)); up=np.cross(d,r); nx,ny=9,7; V=[];U=[]
    for i in range(nx):
        for j in range(ny): a,b=i/(nx-1),j/(ny-1); p=c+r*(a-.5)*wm+up*(b-.5)*hm; hit=S_.b.ray_cast(Vector(p+d*.15),Vector(-d),.4); V.append((np.array(hit[0]) if hit[0] is not None else p)+d*off); U.append([(box[0]+a*box[2])/TW,1-(TH+box[1]+(1-b)*box[3])/(TH+EH)])
    F=[[i*ny+j,(i+1)*ny+j,(i+1)*ny+j+1,i*ny+j+1] for i in range(nx-1) for j in range(ny-1)]; V=np.array(V); part('logo',V,outward(V,F,V.mean(0)-d*.2),hw(len(V)) if src is None else near_weights(V,src['bind'],src['w']),(1,1,1),0,.85,0,np.array(U))
if not bdb:
    V,F=C['crown']; k_=len(V)//60; col=np.ones((len(V),3)); [col.__setitem__(slice(i*k_,(i+1)*k_),.80) for i in range(0,60,10)]; part('cap',V,F,hw(len(V)),col,3,.86); [part('cap',C[q][0],C[q][1],hw(len(C[q][0])),(.96,)*3,6 if q=='button' else 3,.86) for q in('button','peak')]; logo(Surf(V,F),np.array([0,C['crown_meta'][0]+.038,H['zf']]),norm_(np.array([0,.30,1.])),.066,.036,(70,2,112,60),.0009,None)
else: GP,GL=glasses(D,H,D.HS); [part('frame',V,F,hw(len(V)),(.012,.012,.014),0,.22) for V,F in GP]
for V,F,U,Cc,Nn,sv,den in fur(h,kind,C): part('hair',V,F,hw(len(V)),Cc,5,0,0,U,N=Nn); P[-1]['m'][:,1:4]=np.clip(sv/.05*.5+.5,0,1)*np.array([1,1,2.55]); P[-1]['den']=den; d_,i_=cKDTree(v[face_u]).query(V,k=3); k_=1/(d_+.002); k_/=k_.sum(1,keepdims=True); P[-1]['ex']=(EXP[face_u][i_]*k_[:,:,None,None]).sum(1)*(np.array([1,1,0])[None,:,None])     # whiskers go with the skin
I=Image.fromarray((np.clip(srgb(np.clip(im,0,1)),0,1)*255+.5).astype(np.uint8)); d=ImageDraw.Draw(I); ff=[f for f in glob.glob('/usr/share/fonts/truetype/**/*.ttf',recursive=True) if f.endswith(('DejaVuSans-Bold.ttf','LiberationSans-Bold.ttf'))]; fnt=ImageFont.truetype(ff[0],40) if ff else ImageFont.load_default(40)
bg=(24,46,98) if bdb else (245,244,238); d.rectangle([64,TH,250,TH+EH],fill=bg); d.rounded_rectangle([72,TH+4,180,TH+60],9,fill=bg,outline=(255,138,43) if bdb else (30,40,60),width=3); d.text((126,TH+32),'BDB',fill=(255,255,255) if bdb else (22,40,84),font=fnt,anchor='mm'); I.save(OUT+f'golfer-{"b" if bdb else "a"}.webp',quality=90,method=6)
E=D.c.E; fr=[(0,.40,None),(E['P4'],.20,'P4'),(E['P9'],.18,'P9'),(E['rest'],.22,'rest')]; sw=K['swing']; kn=[q[0].split('>')[0] if isinstance(q[0],str) else q[0] for q in sw]; tot_=[np.zeros(len(q['V'])) for q in P]
for ph,(t_,wt,key) in enumerate(fr):
    W_,P_=D.c.W[t_],D.c.P[t_]; X=[]; NN=[]; o=0; allF=[]; dl=None if key is None else (SWD[kn.index(key)][DI]*DW[:,:,None]).sum(1); at=0
    for q in P:
        x=R.skin(q['V'],q['w'],W_,P_); n_=norm_(R.skin(q['V']+q['N']*.01,q['w'],W_,P_)-x)
        if at<nD:
            if dl is not None: x=x+dl[at:at+len(x)]; n_=pbd.vnormals(x,q['T'])
        at+=len(x); X.append(x); NN.append(n_)
        if q['name'] not in('hair','logo'): allF.append(q['T']+o)
        o+=len(x)
    AV=np.concatenate(X); AT=np.concatenate(allF); B=BVHTree.FromPolygons([tuple(p) for p in AV],[tuple(int(i) for i in t) for t in AT]); rays=norm_(np.random.default_rng(4+ph).normal(size=(30,3))); rv=[Vector(r) for r in rays]
    for q,x,N,ac in zip(P,X,NN,tot_):
        if q['name'] in('hair','eye'): ac+=wt; continue
        cs=N@rays.T
        for i in range(len(x)):
            hit=tot=0; p=Vector(x[i]+N[i]*.0030)
            for j in np.where(cs[i]>.08)[0]:
                c=cs[i,j]; tot+=c; r=B.ray_cast(p,rv[j],.35)
                if r[0] is not None: hit+=c*(1-.6*r[3]/.35)
            ac[i]+=wt*(1-hit/max(tot,1e-6))
for q,ac in zip(P,tot_):                                       # even out the ray noise
    e=np.unique(np.sort(np.concatenate([q['T'][:,[0,1]],q['T'][:,[1,2]],q['T'][:,[2,0]]]),1),axis=0); I=np.r_[e[:,0],e[:,1]]; J=np.r_[e[:,1],e[:,0]]; d_=np.maximum(np.bincount(I,minlength=len(ac)),1)
    if q['name'] not in('hair','eye','logo'):
        for _ in range(4): ac=.4*ac+.6*np.where(np.bincount(I,minlength=len(ac))>0,np.bincount(I,ac[J],len(ac))/d_,ac)
    q['ao']=ac
cat=lambda k:np.concatenate([q[k] for q in P]); ex=np.concatenate([q['ex'] for q in P]); pos=cat('V'); n=len(pos); lo,hi=pos.min(0),pos.max(0); sc=(hi-lo).max()/65535; qp=np.round((pos-lo)/sc); nor=np.round(cat('N')*127); w=cat('w'); si=np.argsort(-w,1)[:,:4]; sw=np.take_along_axis(w,si,1); sw/=sw.sum(1,keepdims=True); sw=np.round(sw*255).astype(int); sw[:,0]+=255-sw.sum(1); m=cat('m'); off=0; I0=[];I1=[];Ih=[]
for q in P: (Ih if q['name']=='hair' else I0).append(q['T']+off); q['name']!='hair' and I1.append(q['lod']+off); off+=len(q['V'])
I0,I1,Ih=[np.concatenate(a).astype(np.uint32) for a in(I0,I1,Ih)]; u8=lambda a:np.round(a).astype(np.uint8).tobytes()
comp=lambda x:np.round(np.sign(x)*np.sqrt(np.clip(np.abs(x),0,1))*127).astype(np.int8).transpose(0,2,1).tobytes()        # finer steps near zero
blobs=[np.c_[qp,np.round(np.clip(cat('ao'),0,1)*65535)].astype(np.uint16).tobytes(),np.c_[nor,np.zeros(n)].astype(np.int8).tobytes(),si.astype(np.uint8).tobytes(),sw.astype(np.uint8).tobytes(),np.round(np.clip(cat('uv'),0,1)*65535).astype(np.uint16).tobytes(),u8(np.c_[srgb(np.clip(cat('col'),0,1))*255,np.clip(cat('den'),0,1)*255]),u8(np.c_[m[:,0]*40,m[:,1]*255,m[:,2]*255,m[:,3]*100]),I0.tobytes(),I1.tobytes(),Ih.tobytes(),DI.astype(np.uint16).tobytes(),np.round(DW*255).astype(np.uint8).tobytes(),comp(np.stack(SHD)/.12),np.round(np.clip(np.stack(SHN)/2,-1,1)*127).astype(np.int8).transpose(0,2,1).tobytes()]+[np.c_[np.round(np.clip(ex[:,k]/.02,-1,1)*127),np.zeros(n)].astype(np.int8).tobytes() for k in range(3)]+[comp(np.stack([q[1] for q in TR])/.12),np.round(np.clip(np.stack([q[2] for q in TR])/2,-1,1)*127).astype(np.int8).transpose(0,2,1).tobytes()]
head=dict(n=n,lo=lo.tolist(),sc=float(sc),idx=[int(I0.size),int(I1.size),int(Ih.size)],bones=[[nm,R.par[i],*[round(float(x),5) for x in R.bind[i]]] for i,nm in enumerate(R.names)],lens=[len(b) for b in blobs],height=float(H['top']),cloth=dict(nD=int(nD),nC=int(nS),nT=int(ch['n']),tk=TK,k=len(K['swing']),acts=act_times([q[0] for q in K['swing']]),logo=[round(70/TW,5),round(1-(TH+62)/(TH+EH),5),round(112/TW,5),round(60/(TH+EH),5)],keys=KEYS,chest=round(float(D.q('upperarm01.L')[1]),3)))
if bdb: LV=[];LF=[]; [(LF.extend([[a+len(LV) for a in f] for f in F]),LV.extend(np.round(V,5).tolist())) for V,F in GL]; head['lens_v']=LV; head['lens_f']=LF
j=json.dumps(head,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); raw=struct.pack('<4sI',b'BDBG',len(j))+j+b''.join(b+b'\0'*(-len(b)%4) for b in blobs); g=gzip.compress(raw,9); open(OUT+f'golfer-{"b" if bdb else "a"}.gz','wb').write(g); print(kind,'verts',n,'tris',I0.size//3,'lod',I1.size//3,'hair',Ih.size//3,'raw',len(raw)//1024,'KB gz',len(g)//1024,'KB')
