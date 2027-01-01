"""skin, eyes, brows, hair and beard. The head is unrolled round its axis: u = angle (seam at the back), v = height"""
from head import *
import cv2
from scipy.ndimage import map_coordinates
from PIL import Image
TW,TH,EH=1024,560,64                     # head map, plus a strip for the eye picture
srgb=lambda x:np.where(x<=.0031308,12.92*x,1.055*np.power(np.maximum(x,1e-9),1/2.4)-.055)
def vn3(p,k,seed,o=4):
    """smooth 3d noise at points p (N,3), k cells per metre"""
    r=np.random.default_rng(seed); G=r.random((32,32,32)).astype(np.float32); s=0;t=0;a=1
    for i in range(o): q=(p*k*2**i+i*7.3)%32; s=s+a*map_coordinates(G,q.T,order=1,mode='grid-wrap'); t+=a; a*=.55
    return (s/t-.5)*1.8+.5
ss=ss_
class Head:
    def __init__(s,D):
        s.D=D; s.H=H=head_frame(D); v=D.BB['v']; s.F=[[q[0] for q in f] for f in D.B.g['body']]; c=np.array([v[f].mean(0) for f in s.F]); s.y0=D.q('neck01')[1]-.115
        s.keep=np.where((c[:,1]>s.y0)&(np.abs(c[:,0])<.155)&(c[:,1]>s.y0+.45*np.maximum(0,np.abs(c[:,0])-.075)))[0]; nk=D.q('neck01'); s.nk=nk; s.keep=s.keep[(c[:,1]>neckline(nk,c)-.030)[s.keep]]; s.faces=[s.F[i] for i in s.keep]; s.u=np.unique(np.concatenate(s.faces)); s.v=v; s.nrm=pbd.vnormals(v,pbd.tri(s.F)); s.y1=H['top']+.004
        def mask(n): m=np.zeros(len(v)); i,d=target(n); m[i]=np.linalg.norm(d,axis=1); return m/m.max()
        s.M=dict(lip=np.maximum(mask('mouth/mouth-lowerlip-volume-incr'),mask('mouth/mouth-upperlip-volume-incr')),bag=np.maximum(mask('eyes/l-eye-bag-incr'),mask('eyes/r-eye-bag-incr')))
        l=np.where(s.M['lip']>.4)[0]; s.mouth=v[l].mean(0); s.mw=np.abs(v[l][:,0]).max(); ch=s.u[(np.abs(v[s.u][:,0])<.012)&(v[s.u][:,2]>s.mouth[2]-.035)]; s.chin=v[ch][np.argmin(v[ch][:,1])]
        e=[k for k in s.u if abs(v[k,0])>H['rx']+.002 and v[k,1]<H['eye'][1]+.05 and v[k,1]>H['eye'][1]-.07]; s.ear=np.array([np.abs(v[e][:,0]).max(),v[e][:,1].mean(),v[e][:,2].mean()]); s.cz=H['cz']
    def uv(s,p): return np.stack([np.arctan2(p[:,0],p[:,2]-s.cz)/(2*np.pi)+.5,(p[:,1]-s.y0)/(s.y1-s.y0)],1)
    def px(s,p): q=s.uv(p); return np.stack([q[:,0]*TW,(1-q[:,1])*TH],1)
    def ao(s,n=72):
        b=BVHTree.FromPolygons([tuple(p) for p in s.v],[tuple(f) for f in s.F]); r=np.random.default_rng(2); D_=norm_(r.normal(size=(n,3))); o=np.ones(len(s.v))
        for k in s.u:
            p=s.v[k]+s.nrm[k]*.0012; h=0;t=0
            for d in D_:
                q=d@s.nrm[k]
                if q>.05: t+=q; h+=q*(b.ray_cast(Vector(p),Vector(d),.09)[0] is not None)
            o[k]=1-h/t
        return o
    def raster(s):
        """per texel: position, normal and masks of the outermost skin"""
        v=s.v; P=s.px(v); rad=np.hypot(v[:,0],v[:,2]-s.cz); T=pbd.tri(s.faces); order=np.argsort(rad[T].mean(1)); idm=np.zeros((TH,TW,3),np.uint8); T=T[order]; tri2=P[T]; wrap=(tri2[:,:,0].max(1)-tri2[:,:,0].min(1))>TW/2
        for i,t in enumerate(tri2):
            if wrap[i]: continue
            k=i+1; c=t.mean(0); q=c+(t-c)*1.06; cv2.fillConvexPoly(idm,np.round(q*256).astype(np.int32),(k&255,(k>>8)&255,k>>16),cv2.LINE_8,8)
        ids=idm[...,0].astype(int)|(idm[...,1].astype(int)<<8)|(idm[...,2].astype(int)<<16); ys,xs=np.nonzero(ids); k=ids[ys,xs]-1; a,b,c=tri2[k,0],tri2[k,1],tri2[k,2]; p=np.stack([xs+.5,ys+.5],1); d=(b[:,1]-c[:,1])*(a[:,0]-c[:,0])+(c[:,0]-b[:,0])*(a[:,1]-c[:,1]); d=np.where(np.abs(d)<1e-9,1e-9,d); w0=((b[:,1]-c[:,1])*(p[:,0]-c[:,0])+(c[:,0]-b[:,0])*(p[:,1]-c[:,1]))/d; w1=((c[:,1]-a[:,1])*(p[:,0]-c[:,0])+(a[:,0]-c[:,0])*(p[:,1]-c[:,1]))/d; W=np.clip(np.stack([w0,w1,1-w0-w1],1),0,1); W/=W.sum(1,keepdims=True); return ys,xs,lambda A:(A[T[k]]*W.reshape(len(k),3,*([1]*(A.ndim-1)))).sum(1)
def strokes(img,al,pts,col,w0,w1):
    for P,c in zip(pts,col):
        n=len(P)
        for i in range(n-1):
            t=i/(n-1); th=max(1,int(round(w0*(1-t)+w1*t))); p,q=[tuple(np.round(z*16).astype(int)) for z in(P[i],P[i+1])]; cv2.line(img,p,q,tuple(float(x) for x in c),th,cv2.LINE_AA,4); cv2.line(al,p,q,1.,th,cv2.LINE_AA,4)
def paint(h,kind):
    s=h; H=s.H; v=s.v; ys,xs,f=s.raster(); ao=s.ao(); p=f(v); lip=f(s.M['lip']); bag=f(s.M['bag']); aot=f(ao); rng=np.random.default_rng(5); eye=H['eye']; ex=H['ex']; bdb=kind=='bdb'
    base=np.array((.50,.315,.225)) if bdb else np.array((.475,.290,.200)); C=np.repeat(base[None],len(p),0); n1=vn3(p,55,1); n2=vn3(p,210,2); n3=vn3(p,900,3,2); C*=(1+.10*(n1-.5)+.07*(n3-.5))[:,None]; red=lambda k:np.array([1.05,.80,.76])*k[:,None]+(1-k[:,None]); ax=np.abs(p[:,0])
    nose=np.exp(-((ax/.016)**2+((p[:,1]-(eye[1]-.040))/.017)**2))*(p[:,2]>eye[2]+.018); ears=ss(H['rx']-.001,H['rx']+.006,ax)*(np.abs(p[:,1]-s.ear[1])<.04); cheeks=np.exp(-(((ax-.040)/.021)**2+((p[:,1]-(eye[1]-.036))/.020)**2))*(p[:,2]>s.cz); k=np.clip(nose*(.9 if bdb else .5)+cheeks*(.85 if bdb else .42)+ears*.6+.35*(n2-.5)*cheeks+.22*np.clip(n1-.55,0,1),0,1); C*=red(k)
    C*=(1-.17*np.clip(bag,0,1)*(1.3 if bdb else .8))[:,None]*np.array([1,.97,1.0]); C*=1-.09*ss(eye[1]+.006,eye[1]+.016,p[:,1])[:,None]*np.exp(-((ax-ex)/.02)**2)[:,None]*ss(eye[1]+.030,eye[1]+.02,p[:,1])[:,None]
    if bdb: fy=(p[:,1]-(eye[1]+.043))/.0085; ln=np.clip(np.cos((fy+.7*(vn3(p,28,8,2)-.5))*2*np.pi)*3-2.15,0,1)*ss(.055,.03,ax)*(np.abs(p[:,1]-(eye[1]+.052))<.019)*(p[:,2]>s.cz+.04); C*=(1-.20*ln)[:,None]
    L=ss(.30,.52,lip); lc=np.array((.40,.175,.150)) if bdb else np.array((.36,.150,.125)); C=C*(1-L[:,None]*.80)+(lc*(1+.35*(n3-.5)[:,None]))*L[:,None]*.80; seam=np.exp(-((p[:,1]-s.mouth[1]-.0002)/.0011)**2)*(ax<s.mw)*(p[:,2]>s.mouth[2]-.03); C*=(1-.62*seam)[:,None]
    jaw=ss(s.mouth[1]+.024,s.mouth[1]+.010,p[:,1]-.55*np.maximum(0,ax-.030)-.05*ss(.05,.07,ax))*ss(s.chin[1]-.030,s.chin[1]-.006,p[:,1]+.50*np.maximum(0,s.chin[2]-.02-p[:,2]))*(p[:,2]>s.cz-.030); side=ss(.052,.062,ax)*(p[:,2]>s.cz-.012)*(p[:,2]<s.cz+.026)*(p[:,1]<eye[1]+.012)*(p[:,1]>s.mouth[1]-.01); B_=np.clip(np.maximum(jaw*ss(s.cz-.030,s.cz+.005,p[:,2]),side),0,1)*(1-L)*(1-ears); st=B_*(.92 if bdb else .24)*(.75+.5*n3); C=C*(1-st[:,None])+np.array((.140,.100,.070) if bdb else (.115,.085,.072))*st[:,None]
    img=np.zeros((TH,TW,3),np.float32); img[:]=base; A=np.zeros((TH,TW),np.float32); img[ys,xs]=C; A[ys,xs]=1; aoI=np.ones((TH,TW),np.float32); aoI[ys,xs]=aot
    for sx in(1,-1): ec=s.D.q('eye.L' if sx>0 else 'eye.R'); d=np.linalg.norm(p-ec,axis=1); m=np.exp(-((d-.0128)/.0012)**2)*(p[:,2]>ec[2]); img[ys,xs]*=(1-.72*np.clip(m,0,1)*np.where(p[:,1]>ec[1],1,.5))[:,None]
    pts=[];col=[]; dark=np.array((.085,.070,.058)) if bdb else np.array((.055,.040,.030))
    for sx in(1,-1):
        for i in range(330 if bdb else 260):
            t=rng.random()**.9; x=.013+.043*t; arch=.0235+.0062*np.sin(np.pi*min(1,t*1.12)*.82)-.0055*float(ss(.62,1,t)); th=(.0060 if bdb else .0050)*(1-.62*t**1.6); y=eye[1]+arch+(rng.random()-.5)*th*1.6; ang=np.radians(68*(1-t)**1.5+(rng.random()-.5)*26-8*t); ln=.0075*(.7+.5*rng.random()); P=[(sx*(x+np.cos(ang*(1-.5*q))*ln*q),y+np.sin(ang*(1-.7*q))*ln*q) for q in np.linspace(0,1,4)]; z=np.array([np.array(s.D.HS.b.ray_cast(Vector((X,Y,.4)),Vector((0,0,-1)),.6)[0] or (X,Y,.15)) for X,Y in P]); pts.append(s.px(z)); g=rng.random(); col.append(np.array((.22,.185,.150)) if bdb and g<.30 else dark*(.7+.7*g))
    lay=np.zeros((TH,TW,3),np.float32); cov=np.zeros((TH,TW),np.float32); strokes(lay,cov,pts,col,2,1); c3=np.clip(cov,0,1)[...,None]*.88; img=img*(1-c3)+lay*c3
    q=np.zeros((TH,TW)); y=p[:,1]; z=p[:,2]-s.cz; line=np.where(z>.0,eye[1]+.058-.052*ss(.052,.066,ax)*ss(.075,.030,z),eye[1]-.004-.050*ss(.0,-.05,z)); hm=ss(-.003,.013,y-line+.006*(n2-.5))*(1-ears*.95); q[ys,xs]=hm; hc=np.array((.130,.096,.068)) if bdb else np.array((.060,.042,.030)); sm=(q*(.93 if bdb else .90))[...,None]; img=img*(1-sm)+hc*sm
    pts=[];col=[]; idx=rng.choice(np.where(hm>.25)[0],5200)
    for i in idx:
        a=p[i]; d=norm_(np.array([a[0]*.1,-1.,-.35]) if a[2]>s.cz-.05 or a[1]<eye[1]+.02 else np.array([a[0]*.1,-1.,.05])); P=s.px(np.array([a+d*t_*(.010+.006*rng.random()) for t_ in(0,.5,1)]))
        if np.ptp(P[:,0])<60: pts.append(P); g=rng.random(); col.append(np.array((.27,.235,.20))*(.8+.4*g) if bdb and g<.42 else hc*(.45+1.5*g))
    lay=np.zeros((TH,TW,3),np.float32); cov=np.zeros((TH,TW),np.float32); strokes(lay,cov,pts,col,1,1); c3=(np.clip(cov,0,1)*ss(.35,.75,q))[...,None]*.7; img=img*(1-c3)+lay*c3
    w=(A>.5).astype(np.float32); bl=lambda a,s_:cv2.GaussianBlur(a,(0,0),s_)
    for s_ in(3,9,30): k=bl(w,s_)[...,None]; g=bl(img*w[...,None],s_)/np.maximum(k,1e-4); m=(w<.5)&(k[...,0]>.02); img[m]=g[m]; w[m]=1
    img*=(.55+.45*np.clip(aoI*1.15,0,1))[...,None]
    E=np.zeros((EH,TW,3),np.float32); E[:]=(.62,.57,.53); yy,xx=np.mgrid[0:EH,0:EH]; r=np.hypot(xx-31.5,yy-31.5)/32; a=np.arctan2(yy-31.5,xx-31.5); fib=.5+.5*np.sin(a*37+3*np.sin(a*11)); e=np.stack([.66-.10*r+.02*fib,.60-.14*r,.565-.15*r],-1); ir=np.array((.115,.080,.045) if bdb else (.070,.098,.112)); iris=ir*(.55+.75*fib[...,None]*ss(.13,.40,r)[...,None])*(1.25-.6*ss(.30,.46,r))[...,None]; m=ss(.475,.445,r)[...,None]; e=e*(1-m)+iris*m; m=ss(.50,.46,r)*ss(.38,.45,r); e=e*(1-.62*m[...,None]); m=ss(.205,.175,r)[...,None]; e=e*(1-m)+.006*m; E[:,:EH]=e; return np.concatenate([img,E])
TILE,FUV=.026,20.                       # one tile of strands in metres, and how many fit in the 0..1 of the stored coordinates
def tess(V,T,N,D):
    """split every triangle in four, rounding with the normals. D: other per-vertex values to carry along"""
    e={}; P=list(V); M=list(N); Q=list(D); G=[]
    def mid(a,b):
        k=(min(a,b),max(a,b))
        if k not in e: p=(V[a]+V[b])/2; e[k]=len(P); P.append(p*.35+((p-((p-V[a])@N[a])*N[a])+(p-((p-V[b])@N[b])*N[b]))/2*.65); M.append(norm_(N[a]+N[b])); Q.append((D[a]+D[b])/2)
        return e[k]
    for a,b,c in T: ab,bc,ca=mid(a,b),mid(b,c),mid(c,a); G+=[(a,ab,ca),(ab,b,bc),(ca,bc,c),(ab,bc,ca)]
    return np.array(P),np.array(G),np.array(M),np.array(Q)
def fur(h,kind,cap=None):
    """patches of scalp and beard that the game draws many times over, each copy a little further out along the strands.
    returns [(V,F,uv,colour,normal,strand vector,how thickly it grows)]"""
    s=h; S=s.D.HS; H=s.H; eye=H['eye']; cz=s.cz; ear=s.ear; out=[]; bdb=kind=='bdb'; ctr=np.array([0,eye[1]+.028,cz])
    line=lambda p:np.where(p[:,2]-cz>0,eye[1]+.060-.056*ss(.050,.066,np.abs(p[:,0]))*ss(.075,.030,p[:,2]-cz),eye[1]-.006-.046*ss(.0,-.05,p[:,2]-cz)); noear=lambda p:1-ss(.004,-.004,H['rx']-.002-np.abs(p[:,0]))*ss(.040,.030,np.abs(p[:,1]-ear[1]))*ss(.026,.018,np.abs(p[:,2]-ear[2]))
    def patch(mask,strands,uvf,times):
        m=mask(S.x,S.n); keep=S.T[(m[S.T]>.01).any(1)]; u=np.unique(keep); ix=-np.ones(len(S.x),int); ix[u]=np.arange(len(u)); V,T,N,Q=S.x[u],ix[keep],S.n[u],np.zeros((len(u),1))
        for _ in range(times): V,T,N,Q=tess(V,T,N,Q)
        m=mask(V,N); T=T[(m[T]>.01).any(1)]; u=np.unique(T); ix=-np.ones(len(V),int); ix[u]=np.arange(len(u)); V,N,T=V[u],N[u],ix[T]; d,L,C=strands(V,N); k=vn3(V,95,21); q=vn3(V,60,22,2)-.5; q2=vn3(V,60,23,2)-.5; t=np.stack([q,q2*.6,-q2*.4],1); d=norm_(d+t*.55); sv=d*(L*(.72+.56*k))[:,None]; out.append((V,T,np.clip(uvf(V)/TILE/FUV+.5,0,1),C,N,sv,np.clip(m[u],0,1)))
    def scalp(p): d=p-ctr; r=np.linalg.norm(d,axis=1); a=np.arccos(np.clip(d[:,1]/r,-1,1))*.105; f=np.arctan2(d[:,0],d[:,2]+1e-9); return np.stack([a*np.cos(f),a*np.sin(f)],1)
    jaw=lambda p:np.stack([.085*np.arctan2(p[:,0],p[:,2]-cz+.01),p[:,1]-eye[1]+.06],1)
    if bdb:
        brown,grey=np.array((.115,.076,.049)),np.array((.265,.236,.204)); tone=lambda g:brown*(1-g[:,None])+grey*g[:,None]
        def st(p,n): top=ss(eye[1]+.050,eye[1]+.090,p[:,1]); fr=ss(cz+.030,cz+.085,p[:,2]); side=norm_(n*.34+np.array([0,-.92,-.42])); bk=ss(cz+.005,cz-.075,p[:,2]); fl=np.stack([p[:,0]*1.5,-.10-.95*bk,-1+.55*bk],1); fl=fl-(fl*n).sum(1,keepdims=True)*n; tp=norm_(n*(.34+.52*fr[:,None])+norm_(fl)*(1-.40*fr[:,None])); return norm_(side*(1-top[:,None])+tp*top[:,None]),.0070+top*(.0120+.013*fr),tone(np.clip(.20+.52*(1-top)+.30*(vn3(p,40,24)-.5),0,1))
        patch(lambda p,n:ss(-.004,.019,p[:,1]-line(p)+.007*(vn3(p,130,31)-.5)-.007*np.exp(-((np.abs(p[:,0])-.043)/.013)**2)*(p[:,2]>cz+.02))*noear(p),st,scalp,1)
        def bm(p,n): ax=np.abs(p[:,0]); up=s.mouth[1]+.017+.55*np.maximum(0,ax-.030)+.030*ss(.046,.062,ax); lp=ss(1.25,.95,((p[:,1]-s.mouth[1])/.0088)**2+(ax/(s.mw*1.0))**2); return ss(.004,-.006,p[:,1]-up)*(1-lp)*ss(cz-.010,cz+.012,p[:,2])*ss(s.chin[1]-.030,s.chin[1]-.020,p[:,1])*ss(-.97,-.90,n[:,1])*ss(H['rx']+.006,H['rx']+.001,ax)*noear(p)
        def bs(p,n): ax=np.abs(p[:,0]); mus=ss(s.mouth[1]+.001,s.mouth[1]+.005,p[:,1])*ss(s.mw*1.25,s.mw*1.05,ax); low=ss(s.mouth[1]-.002,s.chin[1],p[:,1])*ss(cz+.02,cz+.085,p[:,2]); d=norm_(n*(.50-.12*mus[:,None])+np.stack([np.sign(p[:,0])*(.12+.75*mus*ss(.0,.012,ax)),-.95+.25*mus,.06+0*ax],1)); return d,.0060+.0030*mus+.0135*low,tone(np.clip(.22+.40*ss(s.mouth[1],s.chin[1],p[:,1])*ss(.050,.0,ax)+.25*(vn3(p,45,25)-.5),0,1))*np.array([1.06,1.0,.94])
        patch(lambda p,n:bm(p,n)*(.55+.9*vn3(p,150,33)).clip(0,1),bs,jaw,1)
    else:
        capy=cap['crown_meta'][0]-.004; patch(lambda p,n:ss(-.004,.016,p[:,1]-line(p)+.006*(vn3(p,130,31)-.5))*noear(p)*ss(.010,.002,p[:,1]-(capy-.011*(1-(p[:,2]-cz)/.1)+.004)),lambda p,n:(norm_(n*.30+np.array([0,-.95,-.38])),np.full(len(p),.0085),np.repeat(np.array([[.060,.040,.027]]),len(p),0)*(.8+.5*vn3(p,40,24))[:,None]),scalp,1)
    return out
def fur_texture(path,S=256,cells=23):
    """a tile of strands seen end on. red: how far out a strand reaches at this point, green: its own shade, blue: loose tufts"""
    rng=np.random.default_rng(3); g=(np.arange(S)+.5)/S*cells; X,Y=np.meshgrid(g,g); jx,jy,sh=[rng.random((cells,cells)) for _ in range(3)]; best=np.full((S,S),9.); shade=np.zeros((S,S)); ix,iy=X.astype(int),Y.astype(int)
    for a in(-1,0,1):
        for b in(-1,0,1): u,w=ix+a,iy+b; dx=u+.15+.7*jx[w%cells,u%cells]-X; dy=w+.15+.7*jy[w%cells,u%cells]-Y; d=np.hypot(dx,dy); m=d<best; best[m]=d[m]; shade[m]=sh[w%cells,u%cells][m]
    n=np.fft.ifft2(np.fft.fft2(rng.normal(size=(S,S)))*np.exp(-((np.fft.fftfreq(S)*S)[:,None]**2+(np.fft.fftfreq(S)*S)[None]**2)/(2*4.5**2))).real; n=np.clip(.5+n/n.std()*.22,0,1); Image.fromarray((np.dstack([np.clip(1-best/.82,0,1),shade,n])*255+.5).astype(np.uint8)).save(path,lossless=True,method=6)
