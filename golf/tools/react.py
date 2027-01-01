"""what the golfers do when they are not swinging: celebrate, slump, wait their turn.
Poses are set by hand in body terms (hips, chest, head, where each hand goes), solved with the same two-bone arms and legs, then run through the same twist joints as the captured swings."""
import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
from swing import *
import swing as SWM
FPS=120
rot=lambda y,p,r=0:RY(np.radians(y))@aa(np.array([1.,0,0]),np.radians(p))@aa(np.array([0,0,1.]),np.radians(r))
def slerp(A,B,t):
    """rotation matrices A to B"""
    D=np.swapaxes(A,-1,-2)@B; q=np.stack([D[...,2,1]-D[...,1,2],D[...,0,2]-D[...,2,0],D[...,1,0]-D[...,0,1]],-1); s=np.linalg.norm(q,axis=-1); a=np.arctan2(s,np.trace(D,axis1=-2,axis2=-1)-1); return A@aa(np.where(s[...,None]>1e-9,q,np.array([1.,0,0])),a*t)
def curve(keys,T):
    """keys: [(seconds, value or list)] -> smooth curve sampled at T, easing in and out of every key"""
    t=np.array([k[0] for k in keys],float); v=np.array([np.atleast_1d(k[1]) for k in keys],float); return PchipInterpolator(t,v,axis=0)(np.clip(T,t[0],t[-1])) if len(t)>1 else np.repeat(v,len(T),0)
def arm_roll(rig,sd,U,F):
    """upper arm rotation with the elbow hinge square to the bend"""
    k=rig.i; ua=norm(rig.bind[k['fore.'+sd]]-rig.bind[k['arm.'+sd]]); fa=norm(rig.bind[k['hand.'+sd]]-rig.bind[k['fore.'+sd]]); fr=lambda a,b:(lambda h:np.stack([a,h,np.cross(a,h)],1))(norm(np.cross(a,b))); return fr(U,F)@fr(ua,fa).T
def play(rig,B,base,keys,secs,lead=.35,feet=None,rel=None):
    """base: (W,root) to start from. keys: dict of curves. returns Clip"""
    k=rig.i; n=int(secs*FPS)+1; T=np.arange(n)/FPS; c={a:curve(v,T) for a,v in keys.items()}; W0,r0=base; P0=rig.pos(W0[None],r0[None])[0]; W=np.repeat(W0[None],n,0); root=r0+c['root']; HL,HR=Hand(rig,'L'),Hand(rig,'R'); sgn=np.sign(np.cross(HR.F[:,0],HR.F[:,1])@HR.F[:,2]); G=np.zeros((n,3)); C=np.zeros((n,3)); wh=lambda b:rig.bind[k[b]]
    for i in range(n):
        hp=rot(*c['hips'][i]); ch=rot(*c['chest'][i]); hd=rot(*c['head'][i]); W[i,k['hips']]=hp; W[i,k['spine1']]=slerp(hp,ch,.30); W[i,k['spine2']]=slerp(hp,ch,.66); W[i,k['chest']]=ch; W[i,k['neck']]=slerp(ch,hd,.45); W[i,k['head']]=hd
        for sd,sx in(('L',1),('R',-1)):
            up,fw=np.radians(c['clav'+sd][i]); W[i,k['clav.'+sd]]=ch@aa(np.array([0,1.,0]),-fw*sx)@aa(np.array([0,0,1.]),up*sx)
    Q=rig.pos(W,root)
    for i in range(n):
        yr=RY(np.radians(c['chest'][i,0]))
        for sd,sx in(('L',1),('R',-1)):
            ax=lambda v:yr@np.array([v[0]*sx,v[1],v[2]]); S=Q[i,k['arm.'+sd]]; w=S+ax(c['w'+sd][i]); l1=np.linalg.norm(wh('fore.'+sd)-wh('arm.'+sd)); l2=np.linalg.norm(wh('hand.'+sd)-wh('fore.'+sd)); d=w-S; h=ax(c['e'+sd][i]); el,wr=ik2(S,w,S+d*.5+h,l1,l2); U,F=norm(el-S),norm(wr-el); A=arm_roll(rig,sd,U,F); W[i,k['arm.'+sd]]=A; W[i,k['fore.'+sd]]=align(A@norm(wh('hand.'+sd)-wh('fore.'+sd)),F)@A
            if sd=='L':
                C[i]=norm(ax(c['club'][i])); q=F-(F@C[i])*C[i]+ax([0,-.10,-.22]); q=norm(q-(q@C[i])*C[i]); H,f,w_,nn=hand_from_club(HL,C[i],q,np.radians(52)); W[i,k['hand.L']]=H; G[i]=wr+f*.083+nn*.020
            else: f=norm(F+ax(c['bend'][i])); nn=ax(c['palm'][i]); nn=norm(nn-(nn@f)*f); W[i,k['hand.R']]=HR.frame(f,norm(np.cross(nn,f))*sgn,nn)
    for sd in 'LR':                                            # feet stay where they are, knees point with the feet and hips
        fo,th,sh=k['foot.'+sd],k['thigh.'+sd],k['shin.'+sd]; an=P0[fo]+(c['foot'+sd] if 'foot'+sd in c else 0); Q=rig.pos(W,root); an=np.broadcast_to(an,(n,3)); ta=norm(rig.bind[sh]-rig.bind[th]); sa=norm(rig.bind[fo]-rig.bind[sh]); l1=np.linalg.norm(rig.bind[sh]-rig.bind[th]); l2=np.linalg.norm(rig.bind[fo]-rig.bind[sh])
        fr=lambda a,z:(lambda h:np.stack([a,h,np.cross(a,h)],-1))(norm(np.cross(a,z))); z=np.array([0,0,1.]); kf=norm(W0[fo]@z*np.array([1,.0,1]))*.55+W[:,k['hips']]@z*.45; kn,wr=ik2(Q[:,th],an,(Q[:,th]+an)/2+kf,l1,l2); W[:,th]=fr(norm(kn-Q[:,th]),kf)@fr(ta,z).T; W[:,sh]=fr(norm(wr-kn),kf)@fr(sa,z).T
        for b in('foot','toe'): W[:,k[b+'.'+sd]]=W0[k[b+'.'+sd]]
    for sd in 'LR':
        for f in FING:
            for q in(1,2,3): W[:,k[f'{f}{q}.{sd}']]=W[:,k['hand.'+sd]]
    split_twist(rig,W); Lw=np.zeros_like(W); par=rig.par; loc=lambda X:np.stack([X[k_] if p<0 else X[p].T@X[k_] for k_,p in enumerate(par)]); L0=loc(W0); e=np.clip(T/lead,0,1); e=e*e*(3-2*e)
    for i in range(n):                                         # ease out of the pose he was in
        L=loc(W[i]); L=slerp(L0,L,e[i]) if e[i]<1 else L
        for k_,p in enumerate(par): W[i,k_]=L[k_] if p<0 else W[i,p]@L[k_]
    root=r0+(root-r0)*e[:,None]; out=Clip(); out.W=W; out.root=root; out.P=rig.pos(W,root); out.T=T; out.G=G; out.C=C; out.fist=c['fist'][:,0]; out.loose=c['loose'][:,0]; return out
def fingers(rig,sd='R'):
    """a fist and a relaxed hand, as rotations against the hand"""
    g=SWM._grip.setdefault((id(rig),sd),None) or grip_solve(rig,sd,np.radians(50) if sd=='R' else np.radians(52),(.078,0,.022) if sd=='R' else (.083,0,.020)); SWM._grip[(id(rig),sd)]=g; out={}; H=Hand(rig,sd); f_,w_,n_=H.F.T
    cl={}; mid=[]; pal=.0125                                     # each finger closes until its tip rests on the palm
    for m,sp in(('index',.02),('middle',0),('ring',-.03),('pinky',-.06)):
        ch=g[m][1]; top=lambda a:min((ch(np.array([1.54*a,1.70*a,.78*a,sp]))[1][i]-H.wr)@n_ for i in(1,2)); lo,hi=.6,1.15
        for _ in range(24): q=(lo+hi)/2; lo,hi=(q,hi) if top(q)>pal else (lo,q)
        cl[m]=(1.54*lo,1.70*lo,.78*lo,sp); print(m,'closes',round(np.degrees(sum(cl[m][:3]))),'degrees',end=' ')
    for m in('index','middle'): _,q=g[m][1](np.array(cl[m])); mid.append((q[0]+q[1])/2)
    x0,ch=g['thumb']; pad=(mid[0]*.35+mid[1]*.65)+n_*.0165-w_*.002; knk=mid[0]+n_*.012+w_*.016
    def cost(x): _,q=ch(x); lim=np.maximum(0,np.array([-x[3]-.05,-x[4]-.1,x[3]-1.1,x[4]-1.4])); return 1e3*((q[2]-pad)@(q[2]-pad)*3+(q[1]-knk)@(q[1]-knk)*1.2)+.05*(x[:3]@x[:3])+.03*(x[3:]@x[3:])+30*(lim@lim)
    th=min((minimize(cost,s_,method='Nelder-Mead',options=dict(maxiter=6000,xatol=1e-4,fatol=1e-8)) for s_ in(x0,x0*0,x0+[.4,0,.4,.3,.4],x0+[-.4,0,-.4,.3,.4],[.6,.4,0,.4,.6],[-.6,.4,0,.4,.6],[.6,-.4,0,.4,.6],[-.6,-.4,.3,.4,.6])),key=lambda r:r.fun); print('thumb rests',np.round(1000*np.linalg.norm(ch(th.x)[1][2]-pad),1),'mm from the fingers')
    for nm in('fist','loose'):
        R={}
        for m,(x,chain) in g.items():
            y=(th.x if m=='thumb' else np.array(cl[m])) if nm=='fist' else (x*.35 if m=='thumb' else np.array([{'index':.22,'middle':.30,'ring':.36,'pinky':.40}[m],.42,.26,0])); q,_=chain(y); R[m]=[q[0],q[0].T@q[1],q[1].T@q[2]]
        out[nm]=R
    return out
# hands are placed from their own shoulder: (outward, up, forward) in metres, in the direction the chest faces
HANG=dict(wL=(.09,-.475,.13),eL=(.10,-.05,-.12),wR=(.075,-.490,.075),eR=(.10,-.03,-.12))
def cheer(yaw,look,putt):
    t=0 if putt else .10; y=yaw
    return dict(root=[(0,(0,0,0)),(.30,(0,-.030 if putt else -.015,0)),(.50,(.005,.004,0)),(.70,(.005,-.012,0)),(.95,(.005,.002,0)),(3.2,(0,0,0))],
        hips=[(0,(y-(16 if putt else 8),4,0)),(.30,(y-(20 if putt else 10),7,0)),(.52,(y-(10 if putt else 4),1,0)),(3.2,(y-(14 if putt else 6),2,0))],
        chest=[(0,(y,9,0)),(.30,(y+10,14,2)),(.50,(y-10,-7,-3)),(.70,(y+4,2,2)),(.92,(y-4,-4,-1)),(1.3,(y,0,1)),(3.2,(y+2,3,0))],
        head=[(0,(look,8,0)),(.30,(look-6,14,0)),(.52,(look,-9,-3)),(1.3,(look,-4,-2)),(3.2,(look-4,-1,0))],
        clavL=[(0,(4,4)),(.5,(8,2)),(3.2,(2,2))],clavR=[(0,(0,0)),(.30,(-2,-10)),(.50,(22,14)),(.70,(6,4)),(.92,(14,8)),(1.3,(6,4)),(3.2,(0,2))],
        wL=[(0,(.10,-.36,.30)),(.35,(.12,-.42,.24)),(3.2,(.12,-.45,.19))],eL=[(0,(.14,-.06,-.12))],club=[(0,(.10,-.40,.80)),(.35,(.16,-.60,.74)),(3.2,(.14,-.80,.56))],
        wR=[(0,(.02,-.30,.22)),(.28,(.05,-.33,.05)),(.50,(.02,.09,.30)),(.70,(.03,-.14,.27)),(.92,(.02,.01,.29)),(1.30,(.03,-.12,.27)),(1.9,(.03,-.15,.27)),(3.0,(.115,-.40,.19)),(3.2,(.115,-.40,.19))],
        eR=[(0,(.16,-.10,-.14)),(.28,(.12,.02,-.24)),(.50,(.12,-.20,.04)),(1.30,(.14,-.16,-.12)),(3.2,(.12,-.05,-.14))],
        palm=[(0,(-1,0,0)),(.28,(-.9,.3,-.2)),(.50,(-.25,.1,-1)),(1.9,(-.30,.2,-1)),(3.0,(-1,0,-.2)),(3.2,(-1,0,-.2))],bend=[(0,(0,0,0)),(.5,(-.05,0,-.10)),(3.2,(0,0,.05))],
        fist=[(0,0),(.20,1),(2.2,1),(2.9,0),(3.2,0)],loose=[(0,0),(2.2,0),(2.9,1),(3.2,1)])
def sulk(yaw,look,putt):
    y=yaw; sh=lambda a,b:[(1.2,(look+8,34,0)),(1.55,(look-14,36,0)),(1.95,(look+12,36,0)),(2.35,(look-9,35,0)),(2.75,(look+5,34,0)),(3.4,(look,33,2))]
    return dict(root=[(0,(0,0,0)),(.8,(0,-.020,0)),(3.4,(0,-.024,0))],hips=[(0,(y-(14 if putt else 8),4,0)),(.8,(y-(12 if putt else 8),2,1)),(3.4,(y-(12 if putt else 8),2,1))],
        chest=[(0,(y,8,0)),(.45,(y,2,0)),(1.0,(y+2,19,2)),(3.4,(y+2,20,2))],head=[(0,(look,2,0)),(.40,(look,-14,0)),(.80,(look+4,20,0))]+sh(0,0),
        clavL=[(0,(4,4)),(.45,(9,2)),(1.0,(-5,12)),(3.4,(-5,12))],clavR=[(0,(0,0)),(.45,(8,0)),(1.0,(-6,12)),(3.4,(-6,12))],
        wL=[(0,(.10,-.40,.28)),(1.0,(.085,-.475,.15)),(3.4,(.085,-.478,.14))],eL=[(0,(.12,-.05,-.12))],club=[(0,(.10,-.62,.70)),(1.0,(.14,-.88,.42)),(3.4,(.14,-.89,.40))],
        wR=[(0,(.04,-.38,.20)),(.45,(.10,-.44,.16)),(1.0,(.130,-.478,.060)),(3.4,(.130,-.480,.055))],eR=[(0,(.12,-.05,-.12))],palm=[(0,(-1,0,0)),(1.0,(-1,0,-.35)),(3.4,(-1,0,-.35))],bend=[(0,(0,0,.04))],fist=[(0,0)],loose=[(0,0),(.5,1),(3.4,1)])
def wait(yaw,look):
    """standing about, weight going from foot to foot, looking round now and then. loops"""
    n=9; tt=np.linspace(0,8,n); s=np.sin(2*np.pi*tt/8); c=np.cos(2*np.pi*tt/8); K=lambda f:[(a,f(x,z)) for a,x,z in zip(tt,s,c)]
    return dict(root=K(lambda s,c:(.022*s,-.004*abs(s),0)),hips=K(lambda s,c:(yaw-6+2*c,2,-2.2*s)),chest=K(lambda s,c:(yaw+2*s,3+.8*c,1.6*s)),head=[(0,(look,3,0)),(2.2,(look,3,1)),(2.9,(look-24,6,0)),(4.4,(look-26,5,0)),(5.2,(look+3,2,-1)),(8,(look,3,0))],
        clavL=[(0,(0,3))],clavR=[(0,(0,3))],wL=K(lambda s,c:(.135-.012*s,-.455,.150)),eL=[(0,(.12,-.05,-.12))],club=[(0,(.16,-.93,.30))],wR=K(lambda s,c:(.150+.010*s,-.468,.060+.008*c)),eR=[(0,(.16,-.02,-.12))],palm=[(0,(-1,0,-.30))],bend=[(0,(0,0,.03))],fist=[(0,0)],loose=[(0,1)])
def reactions(rig,B,iron,putt):
    """name -> clip. the full ones start from the end of a full swing, the putting ones from the end of a putt"""
    e=iron.E['end']; f=putt.E['end']; F=(iron.W[e],iron.root[e]); q=putt.root[f].copy(); G=(putt.W[f],q); up=np.array([0,rig.bind[rig.i['hips']][1]-.018-q[1],.0]); shift=lambda d:{**d,'root':[(a,tuple(np.array(v)+(0 if a==0 else up*min(1,a/.3))+(0 if a==0 else np.array([-q[0]*.6,0,-.02-q[2]*.6])))) for a,v in d['root']]}
    lo=wait(18,30); s0=(putt.W[0],putt.root[0].copy()); u0=np.array([-s0[1][0],rig.bind[rig.i['hips']][1]-.016-s0[1][1],-.015-s0[1][2]]); lo['root']=[(a,tuple(np.array(v)+u0)) for a,v in lo['root']]
    out=dict(cheer=play(rig,B,F,cheer(92,88,False),3.2),sulk=play(rig,B,F,sulk(94,86,False),3.4),pcheer=play(rig,B,G,shift(cheer(52,72,True)),3.2,lead=.30),psulk=play(rig,B,G,shift(sulk(34,62,True)),3.4,lead=.45),wait=play(rig,B,s0,lo,8.,lead=1e-3)); return out
