"""skeleton for the golfers and transfer of the motion capture onto it. y-up metres, facing +z, left = +x."""
import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
import numpy as np
from mh import *; from bvh import load as bvh_load, fk as bvh_fk
def norm(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-12)
def align(a,b):
    """smallest rotation taking direction a to b"""
    a,b=norm(np.asarray(a,float)),norm(np.asarray(b,float)); v=np.cross(a,b); c=(a*b).sum(-1); K=np.zeros(np.broadcast(a[...,0],b[...,0]).shape+(3,3))
    K[...,0,1],K[...,0,2],K[...,1,0],K[...,1,2],K[...,2,0],K[...,2,1]=-v[...,2],v[...,1],v[...,2],-v[...,0],-v[...,1],v[...,0]
    return np.eye(3)+K+K@K/np.maximum(1+c,1e-9)[...,None,None]
def aa(axis,ang):
    axis=norm(np.asarray(axis,float)); ang=np.asarray(ang,float); K=np.zeros(np.broadcast_shapes(axis.shape[:-1],ang.shape)+(3,3)); axis=np.broadcast_to(axis,K.shape[:-2]+(3,))
    K[...,0,1],K[...,0,2],K[...,1,0],K[...,1,2],K[...,2,0],K[...,2,1]=-axis[...,2],axis[...,1],axis[...,2],-axis[...,0],-axis[...,1],axis[...,0]
    s=np.sin(ang)[...,None,None];c=np.cos(ang)[...,None,None]; return np.eye(3)+s*K+(1-c)*(K@K)
FING=('thumb','index','middle','ring','pinky')
def skeleton(J):
    """name -> (parent, bind position)"""
    S={'hips':(None,J['root'][0]),'spine1':('hips',J['spine05'][0]),'spine2':('spine1',J['spine03'][0]),'chest':('spine2',J['spine01'][0]),'neck':('chest',J['neck01'][0]),'head':('neck',J['head'][0])}
    for s in 'LR':
        S.update({'clav.'+s:('chest',J['clavicle.'+s][0]),'arm.'+s:('clav.'+s,J['upperarm01.'+s][0]),'armtw.'+s:('clav.'+s,J['upperarm01.'+s][0]),'delt.'+s:('clav.'+s,J['upperarm01.'+s][0]),'fore.'+s:('arm.'+s,J['lowerarm01.'+s][0]),'foretw.'+s:('fore.'+s,J['lowerarm01.'+s][0]),'hand.'+s:('fore.'+s,J['wrist.'+s][0]),
          'thigh.'+s:('hips',J['upperleg01.'+s][0]),'shin.'+s:('thigh.'+s,J['lowerleg01.'+s][0]),'foot.'+s:('shin.'+s,J['foot.'+s][0]),'toe.'+s:('foot.'+s,np.mean([J[f'toe{i}-1.{s}'][0] for i in(1,2,3)],0))})
        for i,n in enumerate(FING):
            for b in(1,2,3): S[f'{n}{b}.{s}']=('hand.'+s if b==1 else f'{n}{b-1}.{s}',J[f'finger{i+1}-{b}.{s}'][0])
    return S
CMU={'hips':'Hips','spine1':'LowerBack','spine2':'Spine','chest':'Spine1','neck':'Neck1','head':'Head'}
for s,n in (('L','Left'),('R','Right')): CMU.update({'clav.'+s:n+'Shoulder','arm.'+s:n+'Arm','fore.'+s:n+'ForeArm','hand.'+s:n+'Hand','thigh.'+s:n+'UpLeg','shin.'+s:n+'Leg','foot.'+s:n+'Foot','toe.'+s:n+'ToeBase'})
class Rig:
    def __init__(s,J):
        s.J=J; s.S=skeleton(J); s.names=list(s.S); s.par=[s.names.index(s.S[n][0]) if s.S[n][0] else -1 for n in s.names]; s.bind=np.array([s.S[n][1] for n in s.names]); s.i={n:k for k,n in enumerate(s.names)}
    def pos(s,W,root):
        """joint positions from world rotations W (T,B,3,3) and hips position"""
        P=np.zeros(W.shape[:2]+(3,))
        for k,p in enumerate(s.par): P[:,k]=root if p<0 else P[:,p]+np.einsum('tij,j->ti',W[:,p],s.bind[k]-s.bind[p])
        return P
    def skin(s,v,w,W,P):
        """linear blend skinning for one frame: v (N,3), w (N,B)"""
        q=np.einsum('bij,nj->nbi',W,v)-np.einsum('bij,bj->bi',W,s.bind)[None]+P[None]; return (q*w[:,:,None]).sum(1)
    def unskin(s,q,w,W,P):
        A=np.einsum('nb,bij->nij',w,W); t=(w[:,:,None]*(P-np.einsum('bij,bj->bi',W,s.bind))[None]).sum(1); return np.linalg.solve(A,(q-t)[:,:,None])[:,:,0]
def retarget(rig,path):
    js,dt,D=bvh_load(path); Pp,R=bvh_fk(js,D); nm=[j.name for j in js]; ix=lambda n:nm.index(n)
    fr=np.arange(1,len(D)); T=len(fr); W=np.repeat(np.eye(3)[None,None],T,0).repeat(len(rig.names),1)
    child={'arm':'fore','fore':'hand','thigh':'shin','shin':'foot'}; cc={'arm':'ForeArm','fore':'Hand','thigh':'Leg','shin':'Foot'}
    for b,c in CMU.items():
        k=ix(c); d=R[fr,k]@R[0,k].T; A=np.eye(3); base,_,sd=b.partition('.')
        if base in child:
            mine=rig.S[f'{child[base]}.{sd}'][1]-rig.S[b][1]; side='Left' if sd=='L' else 'Right'; theirs=Pp[0,ix(side+cc[base])]-Pp[0,k]; A=align(mine,theirs)
        if base=='hand': A=align(rig.S['middle1.'+sd][1]-rig.S[b][1],np.array([1. if sd=='L' else -1.,0,0]))
        W[:,rig.i[b]]=d@A
    leg_mine=np.linalg.norm(rig.S['shin.L'][1]-rig.S['thigh.L'][1])+np.linalg.norm(rig.S['foot.L'][1]-rig.S['shin.L'][1]); leg_cmu=np.linalg.norm(js[ix('LeftLeg')].offset)+np.linalg.norm(js[ix('LeftFoot')].offset)
    sc=leg_mine/leg_cmu; return dict(W=W,P=Pp[fr]*sc,names=nm,sc=sc,dt=dt)
