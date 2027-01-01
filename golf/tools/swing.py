"""Build the golf clips: motion-captured body + club path from swing positions + both hands solved onto the grip.
Canonical space: y up, golfer faces +z (toward the ball), target is +x (his left)."""
import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
from rig import *
from scipy.ndimage import gaussian_filter1d
from scipy.interpolate import PchipInterpolator
from scipy.optimize import minimize
RY=lambda a: np.array([[np.cos(a),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]])
def smooth(x,s): return gaussian_filter1d(x,s,axis=0,mode='nearest')
def orth(R): u,_,v=np.linalg.svd(R); d=np.sign(np.linalg.det(u@v)); u[...,:,2]*=d[...,None]; return u@v
def ik2(S,W,E,l1,l2):
    """elbow for a two bone chain: S shoulder, W wrist target, E current elbow (bend hint)"""
    d=W-S; L=np.linalg.norm(d,axis=-1,keepdims=True); u=d/L; L=np.minimum(L,(l1+l2)*.999); a=(l1*l1-l2*l2+L*L)/(2*L); h=np.sqrt(np.maximum(l1*l1-a*a,1e-9)); e=E-S; e=e-(e*u).sum(-1,keepdims=True)*u; return S+u*a+norm(e)*h, S+u*L
class Hand:
    """bind pose hand frame: f wrist to knuckles, w pinky to index side, n out of the palm"""
    def __init__(s,rig,sd):
        p=lambda n:rig.S[n+'.'+sd][1]; s.sd=sd; s.wr=p('hand'); f=norm(p('middle1')-s.wr); w=p('index1')-p('pinky1'); w=norm(w-(w@f)*f); n=np.cross(f,w); curl=p('middle3')-p('middle1')
        if curl@n<0: n=-n
        s.F=np.stack([f,w,n],1); s.rig=rig
    def frame(s,f,w,n): return np.stack([f,w,n],-1)@s.F.T
def hand_from_club(H,c,q,delta):
    """hand rotation given the club direction c and q, the direction across the shaft that both sets of knuckles lean to. delta: angle between knuckle direction and shaft"""
    f=np.cos(delta)*c+np.sin(delta)*q; w=norm(c-(c*f).sum(-1,keepdims=True)*f); n=np.cross(f,w); n=n*np.sign(np.cross(H.F[:,0],H.F[:,1])@H.F[:,2]); return H.frame(f,w,n),f,w,n
def key_dirs(keys,T): t=np.array([k[0] for k in keys],float); d=norm(np.array([k[1] for k in keys],float)); return norm(PchipInterpolator(t,d,axis=0)(np.clip(T,t[0],t[-1])))
def twist(R,ax):
    """angle of rotation R about unit axis ax (swing-twist split)"""
    q=np.stack([R[...,2,1]-R[...,1,2],R[...,0,2]-R[...,2,0],R[...,1,0]-R[...,0,1]],-1); return 2*np.arctan2(q@ax,1+np.trace(R,axis1=-2,axis2=-1))
class Clip: """W (T,B,3,3) world rotations, P (T,B,3) joint positions, club: grip point G and direction C, ball position"""
def limb(rig,W,Q,S,E,H,Wt):
    """move a two bone limb so its end sits at Wt, keep the bend direction, carry the rotations along"""
    k=rig.i; s,e,h=k[S],k[E],k[H]; l1=np.linalg.norm(rig.bind[e]-rig.bind[s]); l2=np.linalg.norm(rig.bind[h]-rig.bind[e]); el,wr=ik2(Q[:,s],Wt,Q[:,e],l1,l2); W[:,s]=align(Q[:,e]-Q[:,s],el-Q[:,s])@W[:,s]; W[:,e]=align(Q[:,h]-Q[:,e],wr-el)@W[:,e]; return el,wr
def soles(rig,B,W,P,sd): ids=B['foot'+sd]; return np.array([rig.skin(B['v'][ids],B['w'][ids],W[t],P[t])[:,1].min() for t in range(len(W))])
def build(rig,B,path,ev,keys,L,ballT,grip=(.055,.088),deltaL=np.radians(52),deltaR=np.radians(50),pL=(.083,0,.020),pR=(.078,0,.022),lean=np.radians(14),sm=1.6,plant_until='P8',yaw=None,squash=.035,flat=.35,qs=5.):
    """ev: dict of frame numbers. keys: [(event,(target,up,forward))] club directions"""
    m=retarget(rig,path); f0,f1=ev['start'],ev['end']; A=RY(-np.pi/2); W=(A@m['W'])[f0-1:f1]; P=(m['P']@A.T)[f0-1:f1]; i=m['names'].index; k=rig.i; T=len(W); t=np.arange(T); E={a:b-f0 for a,b in ev.items()}
    root=P[:,i('Hips')].copy(); a=P[0,i('LeftToeBase')]-P[0,i('RightToeBase')]; y=np.arctan2(a[2],a[0]) if yaw is None else yaw; R=RY(y); W=R@W; root=root@R.T
    W=orth(smooth(W,sm)); root=smooth(root,sm); c0=root[0].copy(); root[:,[0,2]]-=c0[[0,2]]
    # tip the upper body over the ball and sit into the stance, easing off after impact
    e0,e1=E['P75'],E.get('P95',E['P75']+30); lw=1-np.clip((t-e0)/(e1-e0),0,1); lw=lw*lw*(3-2*lw)
    for b in ('hips','spine1','spine2','chest','neck','head','clav.L','clav.R','arm.L','arm.R','fore.L','fore.R','hand.L','hand.R'): W[:,k[b]]=aa(np.array([1.,0,0]),lean*lw*{'hips':.45,'spine1':.7,'spine2':.9,'head':.75}.get(b,1.))@W[:,k[b]]
    root[:,2]-=lw*lean*.22; root[:,1]-=lw*squash; Q=rig.pos(W,root)
    for sd in 'LR':
        for b in('hand','thumb1','thumb2','thumb3')+tuple(f'{n}{q}' for n in FING[1:] for q in(1,2,3)): W[:,k[b+'.'+sd]]=W[:,k['hand.'+sd]]
    up=np.array([0,1.,0]); u=np.einsum('tij,j->ti',W[:,k['foot.L']],up); W[:,k['foot.L']]=align(u,norm(up+(u-up)*flat))@W[:,k['foot.L']]   # lead foot stays mostly flat
    lo0=min(soles(rig,B,W[:1],Q[:1],'L')[0],soles(rig,B,W[:1],Q[:1],'R')[0]); root[:,1]-=lo0; Q[:,:,1]-=lo0; pu=E.get(plant_until,T-1)
    for sd in 'LR':
        an,to=k['foot.'+sd],k['toe.'+sd]; tp=Q[:,to].copy(); w=np.ones(T) if sd=='L' else 1-np.clip((t-pu)/14.,0,1); w=w*w*(3-2*w); hold=tp[0]*w[:,None]+tp*(1-w[:,None]); hold[:,1]=tp[0,1]; off=np.einsum('tij,j->ti',W[:,an],rig.bind[to]-rig.bind[an]); limb(rig,W,Q,'thigh.'+sd,'shin.'+sd,'foot.'+sd,smooth(hold-off,1.2)); Q=rig.pos(W,root)
    for sd in 'LR': # toes stay flat when the heel lifts
        to=k['toe.'+sd]; an=k['foot.'+sd]; fwd=W[:,an]@np.array([0,0,1.]); pitch=np.arcsin(np.clip(-fwd[:,1],-1,1)); ax=norm(np.cross(np.array([0,1.,0]),fwd)); W[:,to]=aa(ax,-np.clip(pitch-pitch[0],0,1.1))@W[:,an]
    Q=rig.pos(W,root)
    for sd in 'LR': # every foot touches the turf
        for _ in range(2): lo=smooth(soles(rig,B,W,Q,sd),2); an=k['foot.'+sd]; limb(rig,W,Q,'thigh.'+sd,'shin.'+sd,'foot.'+sd,Q[:,an]-np.stack([lo*0,lo,lo*0],1)); Q=rig.pos(W,root)
    Q=shoulder_blades(rig,W,root)
    C=norm(smooth(key_dirs([(E[e],d) for e,d in keys],t),2.2)); HL,HR=Hand(rig,'L'),Hand(rig,'R'); hl,hr=k['hand.L'],k['hand.R']; pL,pR=np.array(pL),np.array(pR); feet=(Q[0,k['foot.L']]+Q[0,k['foot.R']])/2; bT=feet[0]+ballT
    wl=1-.65*np.clip((t-E['P75'])/max(1,E['P9']-E['P75']),0,1); perp=lambda a,C:a-(a*C).sum(-1,keepdims=True)*C; st=dict(rw=Q[:,hr].copy(),er=Q[:,k['fore.R']].copy())
    def across(C,LW):
        """one roll of the club that suits both wrists: lead wrist flat going back, trail wrist flat going through"""
        q=wl[:,None]*perp(norm(LW-Q[:,k['fore.L']]),C)+(1.05-wl)[:,None]*perp(norm(st['rw']-st['er']),C); q=smooth(q,qs); return norm(perp(q,C))
    def solve(C,LW): q=across(C,LW); st['q']=q; RL,f,w,n=hand_from_club(HL,C,q,deltaL); return RL,LW+f*pL[0]+w*pL[1]+n*pL[2]
    def assist(sd,Wt,l,amt=.055):
        """let the shoulder blade slide so the arm can reach"""
        nonlocal Q
        a,c_=k['arm.'+sd],k['clav.'+sd]; d=Wt-Q[:,a]; ex=smooth(np.clip(np.linalg.norm(d,axis=1)-l*.965,0,amt),3); new=Q[:,a]+norm(d)*ex[:,None]; W[:,c_]=align(Q[:,a]-Q[:,c_],new-Q[:,c_])@W[:,c_]; Q=rig.pos(W,root)
    LW=Q[:,hl].copy(); ii=E['P7']; ww=np.exp(-.5*((t-ii)/7.)**2); w0=np.exp(-.5*(t/10.)**2)
    for it in range(8):
        RL,G=solve(C,LW); hd=.018; dT=bT-.024-G[0,0]; dU=hd-G[0,1]; dF=np.sqrt(max(L*L-dT*dT-dU*dU,.01)); ball=np.array([bT,.0,G[0,2]+dF]); head=ball+[-.024,hd,0]
        C=C+w0[:,None]*(norm(head-G)-C); r=np.linalg.norm(head-G[ii]); C=norm(C+ww[:,None]*(norm(head-G[ii])-C[ii])[None]); LW=LW+ww[:,None]*(norm(head-G[ii])*(r-L))[None]
    # lead arm to the grip; trail hand below it on the same grip, palm facing it. If the trail arm cannot reach, both hands come in until it can
    ln=lambda a,b:np.linalg.norm(rig.bind[k[b]]-rig.bind[k[a]]); l1,l2=ln('arm.R','fore.R'),ln('fore.R','hand.R'); lR=(l1+l2)*.992; lL=(ln('arm.L','fore.L')+ln('fore.L','hand.L'))*.992; assist('R',LW+C*.10,lR); assist('L',LW,lL); SR,SL=Q[:,k['arm.R']],Q[:,k['arm.L']]; Q0=Q.copy()
    for it in range(80):
        RL,G=solve(C,LW); r=np.linalg.norm(head-G[ii]); C=norm(C+ww[:,None]*(norm(head-G[ii])-C[ii])[None]); LW=LW+ww[:,None]*(norm(head-G[ii])*(r-L))[None]; RL,G=solve(C,LW); GR=G+C*grip[1]
        RR,f,w,n=hand_from_club(HR,C,st['q'],deltaR); RWr=GR-(f*pR[0]+w*pR[1]+n*pR[2]); ER,_=ik2(SR,RWr,Q0[:,k['fore.R']],l1,l2); st['rw']=RWr; st['er']=ER; d=RWr-SR; mv=smooth(np.maximum(np.linalg.norm(d,axis=1)-lR,0),4); dl=LW-SL; ml=smooth(np.maximum(np.linalg.norm(dl,axis=1)-lL,0),4)      # both arms have to reach
        if mv.max()<.002 and ml.max()<.002: break
        LW=LW-norm(d)*mv[:,None]-norm(dl)*ml[:,None]
    limb(rig,W,Q,'arm.L','fore.L','hand.L',LW); Q=rig.pos(W,root); limb(rig,W,Q,'arm.R','fore.R','hand.R',RWr); W[:,hl]=RL; W[:,hr]=RR; Q=rig.pos(W,root); reach=np.linalg.norm(Q[:,hr]-RWr,axis=1); rl=np.linalg.norm(Q[:,hl]-LW,axis=1)
    split_twist(rig,W); out=Clip(); out.W=W; out.root=root; out.P=rig.pos(W,root); out.G=G; out.C=C; out.ball=ball; out.E=E; out.L=L; out.feet=feet; out.reach=reach; out.reachL=rl; return out
def split_twist(rig,W):
    k=rig.i
    for sd in 'LR':
        fa=norm(rig.bind[k['hand.'+sd]]-rig.bind[k['fore.'+sd]]); ua=norm(rig.bind[k['fore.'+sd]]-rig.bind[k['arm.'+sd]]); F=W[:,k['fore.'+sd]]; U=W[:,k['arm.'+sd]]; d=F@fa; F0=align(U@fa,d)@U
        tau=twist(np.swapaxes(F0,-1,-2)@W[:,k['hand.'+sd]],fa); tau=np.unwrap(tau); tau-=2*np.pi*np.round(np.median(tau)/(2*np.pi)); W[:,k['fore.'+sd]]=F0@aa(fa,.12*tau); W[:,k['foretw.'+sd]]=F0@aa(fa,.62*tau)
        Cw=W[:,k['clav.'+sd]]; U0=align(Cw@ua,U@ua)@Cw; ut=np.unwrap(twist(np.swapaxes(U0,-1,-2)@U,ua)); W[:,k['armtw.'+sd]]=U0@aa(ua,.35*ut)
        da,db=Cw@ua,U@ua; Ch=W[:,k['chest']]; fw=Ch@np.array([0,0,1.]); hv=norm(da)+norm(db); hv=hv+fw*.35*np.clip((-(da*db).sum(-1)-.75)/.25,0,1)[:,None]; W[:,k['delt.'+sd]]=align(da,norm(hv))@Cw@aa(ua,.16*ut)      # halfway between shoulder blade and arm: keeps the shoulder round
_grip={}
def grip_solve(rig,sd,delta,p,rad=.0125):
    """bend each finger so it wraps the shaft, and lay the thumb along it. Works in the hand's bind frame, once per hand"""
    H=Hand(rig,sd); f,w,n=H.F.T; c=np.cos(delta)*f+np.sin(delta)*w; o=H.wr+f*p[0]+w*p[1]+n*p[2]; hx=norm(np.cross(f,n)); hx=hx*(1 if np.cross(hx,f)@n>0 else -1); dist=lambda q:np.linalg.norm((q-o)-((q-o)@c)*c); J=rig.J; fi={m:i+1 for i,m in enumerate(FING)}; out={}
    for m in FING:
        b=[rig.S[f'{m}{q}.{sd}'][1] for q in(1,2,3)]+[J[f'finger{fi[m]}-3.{sd}'][1]]
        if m=='thumb':
            bx=norm(np.cross(b[1]-b[0],b[3]-b[1]))
            def chain(x,b=b,bx=bx): A=aa(f,x[0])@aa(w,x[1])@aa(n,x[2]); R1=A; R2=R1@aa(bx,x[3]); R3=R2@aa(bx,x[4]); p2=b[0]+R1@(b[1]-b[0]); p3=p2+R2@(b[2]-b[1]); p4=p3+R3@(b[3]-b[2]); return (R1,R2,R3),(p2,p3,p4)
            def cost(x): _,q=chain(x); d=[dist(a) for a in q]; al=norm(q[2]-q[1])@c; top=((q[2]-o)@n); return 60*(d[2]-rad-.0095)**2*1e3+30*max(0,rad+.010-d[1])**2*1e3+20*(d[1]-rad-.014)**2*1e3+1.5*(1-al)+.10*(x[:3]@x[:3])+.12*(x[3:]@x[3:])+2*max(0,-.004-top)**2*1e3
            best=min((minimize(cost,x0,method='Nelder-Mead',options=dict(maxiter=4000,xatol=1e-4,fatol=1e-7)) for x0 in ([0,0,0,0,0],[.3,.2,0,.1,.1],[-.3,-.2,0,.1,.1],[.5,-.3,.3,0,0],[-.5,.3,-.3,0,0])),key=lambda r:r.fun)
        else:
            idx=m=='index' and sd=='R'
            def chain(x,b=b): ab=aa(n,x[3]); R1=ab@aa(hx,x[0]); R2=ab@aa(hx,x[0]+x[1]); R3=ab@aa(hx,x[0]+x[1]+x[2]); p2=b[0]+R1@(b[1]-b[0]); p3=p2+R2@(b[2]-b[1]); p4=p3+R3@(b[3]-b[2]); return (R1,R2,R3),(p2,p3,p4)
            def cost(x): _,q=chain(x); d=[dist(a) for a in q]; g=[rad+.0105,rad+.009,rad+.0075]; bad=sum(max(0,v)**2 for v in (-x[0]-.1,-x[1],-x[2],x[0]-1.55,x[1]-1.9,x[2]-1.2)); return 1e4*((d[0]-g[0])**2+(d[1]-g[1])**2+(.5 if idx else 1)*(d[2]-g[2])**2)+20*bad+.6*x[3]**2+.05*(x[2]-.6*x[1])**2
            best=min((minimize(cost,x0,method='Nelder-Mead',options=dict(maxiter=4000,xatol=1e-4,fatol=1e-7)) for x0 in ([.8,1.1,.6,0],[1.1,1.3,.8,0],[.5,1.5,.5,0])),key=lambda r:r.fun)
        out[m]=(best.x,chain)
    return out
def grip_pose(rig,W,open_=0.,deltaL=np.radians(52),deltaR=np.radians(50),pL=(.083,0,.020),pR=(.078,0,.022)):
    """curl the fingers round the grip. W already has every finger following its hand"""
    k=rig.i
    for sd,dl,p in(('L',deltaL,pL),('R',deltaR,pR)):
        key=(id(rig),sd); g=_grip.setdefault(key,None) or grip_solve(rig,sd,dl,p); _grip[key]=g; Rh=W[:,k['hand.'+sd]]
        for m,(x,chain) in g.items():
            R,_=chain(x*(1-open_))
            for q in(1,2,3): W[:,k[f'{m}{q}.{sd}']]=Rh@R[q-1]
EV10=dict(start=170,P2=222,P3=237,P4=288,P5=336,P6=345,P65=349,P7=354,P75=358,P8=362,P9=376,P95=392,P10=425,rest=500,end=560)
D=lambda t,u,f:(t,u,f)
FULL=[('start',D(-.07,-.87,.48)),('P2',D(-.93,-.12,.32)),('P3',D(-.42,.80,-.38)),('P4',D(.93,.14,-.30)),('P5',D(.05,.86,-.50)),('P6',D(-.93,.30,-.02)),('P65',D(-.80,-.42,.36)),('P7',D(-.10,-.86,.50)),('P75',D(.62,-.68,.38)),('P8',D(.96,-.10,.16)),('P9',D(.42,.86,-.30)),('P95',D(-.35,.72,-.62)),('P10',D(-.62,-.30,-.72)),('rest',D(-.52,-.42,-.74)),('end',D(.10,.55,-.40))]
def round_shoulders(rig,w):
    """hand the middle of the shoulder to the halfway joint, so skin turns round the joint instead of cutting the corner"""
    w=w.copy(); k=rig.i
    for sd in 'LR':
        arm=[k[b+'.'+sd] for b in('arm','armtw','fore','foretw','hand')+tuple(f'{n}{q}' for n in FING for q in(1,2,3))]; b=w[:,arm].sum(1); m=(b>1e-4)&(b<1-1e-4); tor=np.setdiff1d(np.arange(len(rig.names)),arm); q=b[m]
        w[np.ix_(m,tor)]*=(np.clip(1-2*q,0,1)/(1-q))[:,None]; w[np.ix_(m,arm)]*=(np.clip(2*q-1,0,1)/q)[:,None]; w[m,k['delt.'+sd]]+=1-np.abs(2*q-1)
    return w/w.sum(1,keepdims=True)
def shoulder_blades(rig,W,root,up=np.radians(20),fwd=np.radians(24)):
    """shoulder blades travel with the arms: up when an arm lifts, round the ribs when it crosses the chest. hands stay where they are"""
    k=rig.i; Q=rig.pos(W,root); st=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); Ch=W[:,k['chest']]
    for sd,sx in(('L',1),('R',-1)):
        ua=norm(rig.bind[k['fore.'+sd]]-rig.bind[k['arm.'+sd]]); u=np.einsum('tji,tj->ti',Ch,W[:,k['arm.'+sd]]@ua); wr=Q[:,k['hand.'+sd]].copy(); el=np.arccos(np.clip(-u[:,1],-1,1)); e=up*st(np.radians(55),np.radians(135),el); p=fwd*st(.05,.85,-u[:,0]*sx)+fwd*.35*st(.3,1.,u[:,2]); e=smooth(e-e[0],3); p=smooth(p-p[0],3)
        Rz=aa(np.array([0,0,1.]),e*sx); Ry=aa(np.array([0,1.,0]),-p*sx); W[:,k['clav.'+sd]]=Ch@Ry@Rz@np.swapaxes(Ch,-1,-2)@W[:,k['clav.'+sd]]; Q=rig.pos(W,root); limb(rig,W,Q,'arm.'+sd,'fore.'+sd,'hand.'+sd,wr); Q=rig.pos(W,root)
    return Q
def load_body(kind):
    v,vt,g=load_base(); m,d=SHAPES[kind]; v=detail(macro(v,**m),d); low=v[:13380,1].min(); J={k:((a-[0,low,0])/10,(b-[0,low,0])/10,p) for k,(a,b,p) in joints(v).items()}; v=(v-[0,low,0])/10; rig=Rig(J)
    W=weights(); bm=dict(BM); used={b for l in bm.values() for b in l}; bm['head']=[b for b in W if b not in used]; w=np.zeros((len(v),len(rig.names)))
    for b,l in bm.items():
        for q in l:
            if q in W and len(W[q]): np.add.at(w[:,rig.i[b]],W[q][:,0].astype(int),W[q][:,1])
    w/=np.maximum(w.sum(1,keepdims=True),1e-9); w=round_shoulders(rig,w); B=dict(v=v,w=w,g=g,vt=vt,rig=rig)
    for s,x in(('L',1),('R',-1)): B['foot'+s]=np.where((v[:13380,1]<.09)&(v[:13380,0]*x>0))[0]
    return B
MO='/home/claude/gfx/dl/mocap/'
EV13=dict(start=95,P2=140,P4=179,P5=215,P7=250,P75=262,P8=290,P9=312,P95=350,end=430)
PUTT=[('start',D(-.02,-.93,.36)),('P2',D(-.20,-.91,.36)),('P4',D(-.29,-.89,.35)),('P5',D(-.17,-.92,.36)),('P7',D(.0,-.93,.36)),('P8',D(.24,-.90,.36)),('P9',D(.33,-.88,.35)),('P95',D(.32,-.88,.35)),('end',D(.22,-.91,.36))]
SETS={'iron':('64_10',EV10,FULL,dict(L=.885,ballT=.02)),'wood':('64_10',EV10,FULL,dict(L=1.06,ballT=.17,lean=np.radians(9))),'wedge':('64_10',EV10,FULL,dict(L=.83,ballT=-.02,lean=np.radians(16))),'putt':('64_13',EV13,PUTT,dict(L=.80,ballT=.06,lean=np.radians(17),plant_until='end',squash=.02))}
def swing_of(rig,BB,nm): take,ev,keys,kw=SETS[nm]; c=build(rig,BB,MO+take+'.bvh',ev,keys,**kw); grip_pose(rig,c.W); return c
