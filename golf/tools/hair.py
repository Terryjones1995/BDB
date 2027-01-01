"""a full head of hair and a beard for the plain golfer, borrowed from BDB's and laid onto this skull, so looks can change from hole to hole.
writes assets/hair.gz: header json, then position u16x4 (w = ao), normal i8x4, skin index u8x4, skin weight u8x4, uv u16x2, colour u8x4 (a = how dense), strand u8x4, smile, frown, blink i8x4, region u8x4 (top, sides, jaw, lip and chin), index u32"""
import sys,json,gzip,struct,numpy as np; sys.path.insert(0,'/home/claude/gfx/scripts')
from scipy.spatial import cKDTree
from gol import load
a,b=load('a'),load('b'); f=np.unique(b['fur']); mp=np.full(b['h']['n'],-1); mp[f]=np.arange(len(f)); I=mp[b['fur']]; P=b['pos'][f].copy(); Q=P.copy(); N=len(f)
T=a['body']; T=T[(a['k'][T]==4).all(1)]; C=a['pos'][T]; keep=C[:,:,1].min(1)>1.55; T=T[keep]; C=C[keep]; cen=C.mean(1); tn=np.cross(C[:,1]-C[:,0],C[:,2]-C[:,0]); tn/=np.linalg.norm(tn,axis=1,keepdims=True)+1e-12
out=(cen-np.array([0,1.72,.05])); flip=(tn*out).sum(1)<0; 
P[:,1]-=.0200; P[:,1:]=P[:,1:]  # the two skulls sit 2 cm apart
def closest(p,A,B,C_):
    """closest point on many triangles to one point each"""
    ab,ac,ap=B-A,C_-A,p-A; d1=(ab*ap).sum(-1);d2=(ac*ap).sum(-1);bp=p-B;d3=(ab*bp).sum(-1);d4=(ac*bp).sum(-1);cp=p-C_;d5=(ab*cp).sum(-1);d6=(ac*cp).sum(-1); va=d3*d6-d5*d4;vb=d5*d2-d1*d6;vc=d1*d4-d3*d2; den=1/np.maximum(va+vb+vc,1e-18); v=vb*den;w=vc*den; r=A+ab*v[...,None]+ac*w[...,None]; u=1-v-w
    def put(m,V,W_): nonlocal r,u,v,w; r=np.where(m[...,None],A+ab*V[...,None]+ac*W_[...,None],r); u=np.where(m,1-V-W_,u); v=np.where(m,V,v); w=np.where(m,W_,w)
    e=(d4-d3)/np.maximum((d4-d3)+(d5-d6),1e-18); put((va<=0)&(d4-d3>=0)&(d5-d6>=0),1-e,e); e=d2/np.where(np.abs(d2-d6)<1e-18,1,d2-d6); put((vb<=0)&(d2>=0)&(d6<=0),0*e,e); e=d1/np.where(np.abs(d1-d3)<1e-18,1,d1-d3); put((vc<=0)&(d1>=0)&(d3<=0),e,0*e)
    put((d6>=0)&(d5<=d6),0*d1,0*d1+1); put((d3>=0)&(d4<=d3),0*d1+1,0*d1); put((d1<=0)&(d2<=0),0*d1,0*d1); return r,np.stack([u,v,w],-1)
_,nn=cKDTree(cen).query(P,k=40); best=np.full(N,9.); res=P.copy(); bar=np.zeros((N,3)); ti=np.zeros(N,int); bn=b['nor'][f]
for j in range(40):
    t=nn[:,j]; r,w=closest(P,C[t,0],C[t,1],C[t,2]); d=np.linalg.norm(r-P,axis=1); nv=a['nor'][T[t]].mean(1); ok=(nv*bn).sum(1)>.1; d=np.where(ok,d,d+1); m=d<best; best=np.where(m,d,best); res[m]=r[m]; bar[m]=w[m]; ti[m]=t[m]
print('moved mm: mean',(best*1000).mean().round(1),'max',(best*1000).max().round(1)); V=T[ti]
mixv=lambda A:np.einsum('nk,nkc->nc',bar,A[V].astype(float)); nor=mixv(a['nor']); nor/=np.linalg.norm(nor,axis=1,keepdims=True)+1e-9; res+=nor*.0006
dom=V[np.arange(N),bar.argmax(1)]; i8=lambda i:np.frombuffer(a['raw'][i],np.int8).reshape(-1,4)
y,x,z=Q[:,1],np.abs(Q[:,0]),Q[:,2]; S=lambda e0,e1,v:(lambda t:t*t*(3-2*t))(np.clip((v-e0)/(e1-e0),0,1))
beard=S(1.722,1.700,y)*S(.036,.050,z); top=S(1.778,1.806,y)*(1-beard); lip=beard*np.maximum(S(.050,.040,x)*S(1.660,1.668,y)*S(.12,.14,z),S(.040,.028,x)*S(1.664,1.654,y)*S(.10,.12,z)); side=(1-beard)*(1-top); jaw=beard*(1-lip)
reg=np.stack([top,side,jaw,lip],1); print('regions',reg.sum(0).round())
c=b['col'][f].astype(float); l=(c[:,:3]/255)**2.2@np.array([.2126,.7152,.0722]); l/=np.median(l); l=np.clip(l,.35,2.2)**.55; col=np.clip(l*.62,0,1)**(1/2.2)*255
s=a['h']['sc']; lo=np.array(a['h']['lo']); q=np.clip(np.round((res-lo)/s),0,65535); w4=lambda A,d:np.concatenate([A,np.zeros((N,1))+d],1)
parts=[w4(q,65535).astype(np.uint16),w4(np.round(nor*127),0).astype(np.int8),a['si'][dom],np.frombuffer(a['raw'][3],np.uint8).reshape(-1,4)[dom],np.round(b['uv'][f]*65535).astype(np.uint16),np.concatenate([np.repeat(col[:,None],3,1),b['col'][f][:,3:4]],1).round().astype(np.uint8),b['mat'][f],*[np.round(mixv(i8(i))).astype(np.int8) for i in (14,15,16)],np.round(reg*255).astype(np.uint8),I.astype(np.uint32)]
B=[p.tobytes() for p in parts]; B=[p+b'\0'*((4-len(p)%4)%4) for p in B]; h=json.dumps(dict(n=N,idx=int(I.size),lens=[len(p) for p in B])).encode(); h+=b' '*((4-len(h)%4)%4); o='/home/claude/bdb/golf/assets/hair.gz'; gzip.open(o,'wb',9).write(b'HAIR'+struct.pack('<I',len(h))+h+b''.join(B)); import os; print(os.path.getsize(o)//1024,'KB')
# landmarks of the face for the shape changes
sk=np.unique(T); p=a['pos'][sk]; n=p[np.argmax(p[:,2])]; print('nose tip',n.round(4)); m=(np.abs(p[:,0])>.06)&(p[:,1]<1.66)&(p[:,1]>1.60); print('jaw width at 1.63',np.abs(p[m][:,0]).max().round(3))
