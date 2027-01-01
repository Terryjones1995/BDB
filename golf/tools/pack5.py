"""the tree atlases. pack5.py DST [q]: new trees from out/trees2, palms, flowers, reeds and long grass from out/sprF or out/spr"""
import os; os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
import cv2,sys,json,numpy as np
from PIL import Image
srgb=lambda x:np.where(x<=.0031308,12.92*x,1.055*np.power(np.maximum(x,1e-9),1/2.4)-.055)
D=sys.argv[1]; Q=int(sys.argv[2]) if len(sys.argv)>2 else 84; SRC=['out/trees2','out/sprF','out/spr']; P=10
SETS={'park':['oak1','oak2','oak3','maple1','maple2','ash1','birch1','spruce1','spruce2','bush1','azalea1','azalea2','reeds1'],'pine':['spruce1','spruce2','spruce3','pine1','pine2','pine3','birch2','bush2','azalea2','fescue2','reeds1'],'coast':['palm1','palm2','palm3','oak2','ash2','bush1','bush2','azalea1','fescue1','fescue2','reeds1']}
def find(n):
    for s in SRC:
        if os.path.exists(f'{s}/{n}.json'): return s
def load(src,n,v):
    for q in (v,'L'):
        f=f'{src}/{n}_{q}.exr'
        if os.path.exists(f): a=cv2.imread(f,cv2.IMREAD_UNCHANGED)[...,:4].astype(np.float32); return a[...,[2,1,0,3]]
def fill(rgb,a):
    w=(a>.06).astype(np.float32)[...,None]; c=rgb*w; lv=[(c,w)]
    while min(lv[-1][0].shape[:2])>2: c0,w0=lv[-1]; h_,w_=(c0.shape[0]+1)//2,(c0.shape[1]+1)//2; lv.append((cv2.resize(c0,(w_,h_),interpolation=cv2.INTER_AREA).reshape(h_,w_,3),cv2.resize(w0,(w_,h_),interpolation=cv2.INTER_AREA).reshape(h_,w_,1)))
    c=lv[-1][0]/np.maximum(lv[-1][1],1e-4)
    for c0,w0 in lv[-2::-1]: up=cv2.resize(c,(c0.shape[1],c0.shape[0]),interpolation=cv2.INTER_LINEAR).reshape(c0.shape); k=np.clip(w0*4,0,1); c=np.where(w0>1e-4,c0/np.maximum(w0,1e-4),0)*k+up*(1-k)
    return c
out={}
for th,L in SETS.items():
    items=[]; info={}
    for n in L:
        s=find(n)
        if not s: print('missing',n); continue
        j=json.load(open(f'{s}/{n}.json')); info[n]=dict(w=round(j['w'],3),h=round(j['h'],3))
        for v in ('L','B')+(() if n[:3] in('fes','ree') else ('T',)):
            im=load(s,n,v)
            if v=='T' and not os.path.exists(f'{s}/{n}_T.exr'): im=cv2.resize(im,(max(8,im.shape[1]//2),)*2)
            if s=='out/trees2' and v=='B' and im.shape[0]>600: im=cv2.resize(im,None,fx=.62,fy=.62,interpolation=cv2.INTER_AREA)
            items.append((n,v,im))
    W=4096
    items.sort(key=lambda q:-q[2].shape[0]); y=P; pos=[]; sh=[]
    for n,v,im in items:
        h,w=im.shape[:2]; best=None
        for s in sh:
            if s[2]+w+P<=W and h<=s[1] and (best is None or s[1]<best[1]): best=s
        if best is None: best=[y,h,P]; sh.append(best); y+=h+P
        pos.append((n,v,im,best[2],best[0])); best[2]+=w+P
    H=int(np.ceil(y/64)*64); A=np.zeros((H,W,3),np.float32); Al=np.zeros((H,W),np.float32)
    for n,v,im,px,py in pos:
        h,w=im.shape[:2]; a=np.clip(im[...,3],0,1); rgb=im[...,:3]/np.maximum(a[...,None],.02); A[py:py+h,px:px+w]=rgb*(a>.02)[...,None]; Al[py:py+h,px:px+w]=a; info[n][v]=[round(px/W,5),round(1-(py+h)/H,5),round(w/W,5),round(h/H,5)]
    A=fill(A,Al); f=f'{D}/trees-{th}.webp'; Image.fromarray((np.clip(np.dstack([srgb(np.clip(A,0,1)),Al]),0,1)*255+.5).astype(np.uint8),'RGBA').save(f,quality=Q,method=6,exact=True,alpha_quality=88); out[th]=dict(size=[W,H],sprites=info); print(th,W,H,os.path.getsize(f)//1024,'KB','clipped %.2f%%'%(100*((A>1).any(-1)&(Al>.5)).mean()), {n:tuple(im.shape[:2]) for n,v,im in items if v=='L'})
open(f'{D}/trees.json','w').write(json.dumps(out,separators=(',',':')))
