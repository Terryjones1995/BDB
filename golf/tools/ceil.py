"""a seamless sheet of low cloud seen from below. ceil.py OUT.webp: red = how thick, green = how bright from underneath, blue = fine wisps"""
import sys,numpy as np
from scipy.ndimage import map_coordinates,gaussian_filter
from scipy.spatial import cKDTree
from PIL import Image
N=1024; rng=np.random.default_rng(11); yy,xx=np.mgrid[0:N,0:N]/N
def perlin(P,seed):
    r=np.random.default_rng(seed); a=r.random((P,P))*6.2832; gx,gy=np.cos(a),np.sin(a); x=xx*P; y=yy*P; i=x.astype(int); j=y.astype(int); u=x-i; v=y-j
    s=lambda t:t*t*t*(t*(t*6-15)+10)
    def d(di,dj): I=(i+di)%P; J=(j+dj)%P; return gx[J,I]*(u-di)+gy[J,I]*(v-dj)
    U,V=s(u),s(v); return ((d(0,0)*(1-U)+d(1,0)*U)*(1-V)+(d(0,1)*(1-U)+d(1,1)*U)*V)*1.5
def fbm(P,o,seed,g=.52): t=0; a=1; w=0
def fbm(P,o,seed,g=.52):
    t=np.zeros((N,N)); a=1.; w=0.
    for k in range(o): t+=a*perlin(P*2**k,seed+k); w+=a; a*=g
    return t/w
def billow(P,seed):      # round lumps, packed together
    r=np.random.default_rng(seed); g=np.stack(np.meshgrid(np.arange(P),np.arange(P)),-1).reshape(-1,2)+r.random((P*P,2)); pts=np.concatenate([g+[a*P,b*P] for a in(-1,0,1) for b in(-1,0,1)]); d,_=cKDTree(pts).query(np.stack([xx*P,yy*P],-1).reshape(-1,2)); return np.clip(1-d.reshape(N,N)*1.15,0,1)
def warp(f,dx,dy,k): return map_coordinates(f,[(yy*N+dy*k*N),(xx*N+dx*k*N)],order=1,mode='grid-wrap')
def even(f): r=np.argsort(np.argsort(f.ravel())).reshape(N,N)/(N*N); return r      # every thickness is equally common, so "cover" means what it says
wx,wy=fbm(3,4,50),fbm(3,4,70)
big=fbm(3,7,1,.5)+.34*billow(7,3)+.22*billow(15,4)+.12*billow(31,5); big=warp(big,wx,wy,.10); thick=even(big)*.86+.14*(big-big.min())/np.ptp(big)
fine=even(warp(fbm(6,7,90,.58)+.3*billow(24,9),wy,wx,.06))
h=gaussian_filter(big,3,mode='wrap'); gx=np.roll(h,-6,1)-np.roll(h,6,1); side=np.tanh(gx/gx.std()*.6)
lit=np.exp(-1.25*gaussian_filter(thick,2,mode='wrap'))*1.15+.13*side+.10*(fine-.5); lit=(lit-lit.min())/np.ptp(lit)
Image.fromarray(np.uint8(np.clip(np.stack([thick,lit,fine],-1),0,1)*255+.5)).save(sys.argv[1],quality=86,method=6)
import os; print(os.path.getsize(sys.argv[1])//1024,'KB',thick.mean().round(2),lit.mean().round(2),lit.std().round(2)); t=np.tile(np.uint8(lit*255),(1,2)); Image.fromarray(np.concatenate([t,np.tile(np.uint8(thick*255),(1,2))],0)).resize((1024,1024)).save('/home/claude/gfx/view/ceil.png')
