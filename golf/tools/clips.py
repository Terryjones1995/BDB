"""bake the swings for one body. usage: clips.py golfer|bdb"""
import sys,gzip,json,struct; sys.path.insert(0,'/home/claude/gfx/scripts')
from swing import *
kind=sys.argv[-1]; BB=load_body(kind); R=BB['rig']; MO='/home/claude/gfx/dl/mocap/'; OUT='/home/claude/bdb/golf/assets/'
EV13=dict(start=95,P2=140,P4=179,P5=215,P7=250,P75=262,P8=290,P9=312,P95=350,end=430)
PUTT=[('start',D(-.02,-.93,.36)),('P2',D(-.20,-.91,.36)),('P4',D(-.29,-.89,.35)),('P5',D(-.17,-.92,.36)),('P7',D(.0,-.93,.36)),('P8',D(.24,-.90,.36)),('P9',D(.33,-.88,.35)),('P95',D(.32,-.88,.35)),('end',D(.22,-.91,.36))]
SETS={'iron':('64_10',EV10,FULL,dict(L=.885,ballT=.02)),'wood':('64_10',EV10,FULL,dict(L=1.06,ballT=.17,lean=np.radians(9))),'wedge':('64_10',EV10,FULL,dict(L=.83,ballT=-.02,lean=np.radians(16))),'putt':('64_13',EV13,PUTT,dict(L=.80,ballT=.06,lean=np.radians(17),plant_until='end',squash=.02))}
def quat(M):
    """rotation matrices to unit quaternions x y z w"""
    m=M; q=np.zeros(m.shape[:-2]+(4,)); t=np.trace(m,axis1=-2,axis2=-1); c=np.stack([1+m[...,0,0]-m[...,1,1]-m[...,2,2],1-m[...,0,0]+m[...,1,1]-m[...,2,2],1-m[...,0,0]-m[...,1,1]+m[...,2,2],1+t],-1); k=np.argmax(c,-1); s=np.sqrt(np.maximum(np.take_along_axis(c,k[...,None],-1)[...,0],1e-9))*2; a,b,d=m[...,2,1]-m[...,1,2],m[...,0,2]-m[...,2,0],m[...,1,0]-m[...,0,1]; xy,xz,yz=m[...,0,1]+m[...,1,0],m[...,0,2]+m[...,2,0],m[...,1,2]+m[...,2,1]
    C=[np.stack(v,-1) for v in((s*s/4,xy,xz,a),(xy,s*s/4,yz,b),(xz,yz,s*s/4,d),(a,b,d,s*s/4))]
    for i in range(4): q=np.where((k==i)[...,None],C[i]/s[...,None],q)
    return q/np.linalg.norm(q,axis=-1,keepdims=True)
body=[i for i,n in enumerate(R.names) if not n.split('.')[0][:-1] in FING]; fing=[i for i in range(len(R.names)) if i not in body]; head=dict(names=R.names,body=body,fing=fing,clips={}); blobs=[]; off=0
for nm,(take,ev,keys,kw) in SETS.items():
    c=build(R,BB,MO+take+'.bvh',ev,keys,**kw); grip_pose(R,c.W); T=len(c.W); k=R.i; Lo=np.zeros_like(c.W)
    for i,p in enumerate(R.par): Lo[:,i]=c.W[:,i] if p<0 else np.swapaxes(c.W[:,p],-1,-2)@c.W[:,i]
    fr=np.unique(np.r_[np.arange(0,T,3),[c.E[e] for e in c.E if 0<=c.E[e]<T],T-1]); q=quat(Lo)
    for t in range(1,T): q[t]*=np.where((q[t]*q[t-1]).sum(-1,keepdims=True)<0,-1,1)
    imp=c.E['P7']; C=c.C[imp]; f=np.array([1.,0,0]); f=f-(f@C)*C; f/=np.linalg.norm(f); up=-C; rt=np.cross(up,f); M=np.stack([rt,up,f],1); Hw=c.W[imp,k['hand.L']]; cl=Hw.T@M; cp=Hw.T@(c.G[imp]-c.P[imp,k['hand.L']])
    err=np.array([np.linalg.norm(c.P[t,k['hand.L']]+c.W[t,k['hand.L']]@cp-c.G[t]) for t in range(T)]); hd=c.G+c.C*c.L; print(nm,'frames',T,'kept',len(fr),'reach R',c.reach.max().round(4),'L',c.reachL.max().round(4),'grip slip',round(err.max()*1000,1),'mm at',int(err.argmax()),'ball',c.ball.round(3),'head at address',hd[0].round(3),'impact',hd[imp].round(3),'lowest',hd[:,1].min().round(3))
    qi=np.round(q[fr][:,body]*32767).astype(np.int16); fi=np.round(q[0][fing]*32767).astype(np.int16); ro=c.root[fr].astype(np.float32); tm=((fr)/120.).astype(np.float32); E={e:round(c.E[e]/120.,4) for e in c.E if 0<=c.E[e]<T}
    rec=dict(M=M.round(5).ravel().tolist(),n=len(fr),off=off,ball=c.ball.round(4).tolist(),L=c.L,ev=E,club=[*quat(cl[None])[0].round(5).tolist(),*cp.round(5).tolist()]); b=tm.tobytes()+ro.tobytes()+qi.tobytes()+fi.tobytes(); b+=b'\0'*(-len(b)%4); blobs.append(b); off+=len(b); head['clips'][nm]=rec
j=json.dumps(head,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); raw=struct.pack('<4sI',b'BDBS',len(j))+j+b''.join(blobs); g=gzip.compress(raw,9); open(OUT+f'swing-{"b" if kind=="bdb" else "a"}.gz','wb').write(g); print(kind,'raw',len(raw)//1024,'KB gz',len(g)//1024,'KB')
