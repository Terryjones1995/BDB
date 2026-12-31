"""pack rendered sprites into one atlas per theme, plus the turf tiles and the skies. usage: pack.py trees SRC DST q | turf SRC DST | sky RAW w h DST"""
import os; os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
import cv2,sys,json,numpy as np
from PIL import Image
srgb=lambda x:np.where(x<=.0031308,12.92*x,1.055*np.power(np.maximum(x,1e-9),1/2.4)-.055)
SETS={'park':['oak1','oak2','oak3','maple1','maple2','spruce1','spruce2','bush1','azalea1','azalea2','reeds1'],'pine':['spruce1','spruce2','spruce3','pine1','pine2','oak3','bush1','azalea2','fescue2','reeds1'],'coast':['palm1','palm2','palm3','oak2','bush1','bush2','azalea1','fescue1','fescue2','reeds1']}
def load(src,n,v):
    for q in (v,'L'):
        f=f'{src}/{n}_{q}.exr'
        if os.path.exists(f): a=cv2.imread(f,cv2.IMREAD_UNCHANGED)[...,:4].astype(np.float32); return a[...,[2,1,0,3]]
def fill(rgb,a):
    """spread the colours into the empty area so smaller mip levels have no dark fringe"""
    w=(a>.06).astype(np.float32)[...,None]; c=rgb*w; lv=[(c,w)]
    while min(lv[-1][0].shape[:2])>2: c0,w0=lv[-1]; h_,w_=(c0.shape[0]+1)//2,(c0.shape[1]+1)//2; lv.append((cv2.resize(c0,(w_,h_),interpolation=cv2.INTER_AREA).reshape(h_,w_,3),cv2.resize(w0,(w_,h_),interpolation=cv2.INTER_AREA).reshape(h_,w_,1)))
    c=lv[-1][0]/np.maximum(lv[-1][1],1e-4)
    for c0,w0 in lv[-2::-1]: up=cv2.resize(c,(c0.shape[1],c0.shape[0]),interpolation=cv2.INTER_LINEAR).reshape(c0.shape); k=np.clip(w0*4,0,1); c=np.where(w0>1e-4,c0/np.maximum(w0,1e-4),0)*k+up*(1-k)
    return c
if sys.argv[1]=='trees':
    src,dst=sys.argv[2:4]; out={}; Q=int(sys.argv[4]) if len(sys.argv)>4 else 82; P=8
    for th,L in SETS.items():
        items=[]; info={}
        for n in L:
            j=json.load(open(f'{src}/{n}.json')); info[n]=dict(w=j['w'],h=j['h'])
            for v in ('L','B')+(() if n[:3] in('fes','ree') else ('T',)):
                im=load(src,n,v)
                if v=='T' and not os.path.exists(f'{src}/{n}_T.exr'): im=cv2.resize(im,(max(8,im.shape[1]//2),)*2)
                items.append((n,v,im))
        items.sort(key=lambda q:-q[2].shape[0]); W=2048; y=P; pos=[]; shelves=[]
        for n,v,im in items:
            h,w=im.shape[:2]; best=None
            for s in shelves:
                if s[2]+w+P<=W and h<=s[1] and (best is None or s[1]<best[1]): best=s
            if best is None: best=[y,h,P]; shelves.append(best); y+=h+P
            pos.append((n,v,im,best[2],best[0])); best[2]+=w+P
        H=int(np.ceil(y/64)*64); A=np.zeros((H,W,3),np.float32); Al=np.zeros((H,W),np.float32)
        for n,v,im,px,py in pos:
            h,w=im.shape[:2]; a=np.clip(im[...,3],0,1); rgb=im[...,:3]/np.maximum(a[...,None],.02); A[py:py+h,px:px+w]=rgb*(a>.02)[...,None]; Al[py:py+h,px:px+w]=a; info[n][v]=[round(px/W,5),round(1-(py+h)/H,5),round(w/W,5),round(h/H,5)]
        A=fill(A,Al); Image.fromarray((np.clip(np.dstack([srgb(np.clip(A,0,1)),Al]),0,1)*255+.5).astype(np.uint8),'RGBA').save(f'{dst}/trees-{th}.webp',quality=Q,method=6,exact=True,alpha_quality=90); out[th]=dict(size=[W,H],sprites=info); print(th,W,H,os.path.getsize(f'{dst}/trees-{th}.webp')//1024,'KB')
    open(f'{dst}/trees.json','w').write(json.dumps(out,separators=(',',':')))
elif sys.argv[1]=='turf':
    src,dst=sys.argv[2:4]
    def blurw(a,s): p=min(a.shape[0]//2,int(s*4)); b=cv2.GaussianBlur(np.pad(a,((p,p),(p,p),(0,0)),mode='wrap'),(0,0),s); return b[p:-p,p:-p]
    lin=lambda u:np.where(u<=.04045,u/12.92,((u+.055)/1.055)**2.4)
    for n,S,q in(('fair',1024,80),('rough',1024,80),('green',1024,78),('sand',512,84),('path',256,82)):
        c=lin(np.asarray(Image.open(f'{src}/{n}_c.png'),np.float32)/255).astype(np.float32); m=c.mean((0,1)); c=c/np.maximum(blurw(c,c.shape[0]*.07),1e-3)*m; c=cv2.resize(c,(S,S),interpolation=cv2.INTER_AREA); g=.36/m.max() if n in('fair','rough','green') else 1.0; Image.fromarray((np.clip(srgb(np.clip(c*g,0,1)),0,1)*255+.5).astype(np.uint8)).save(f'{dst}/turf-{n}.webp',quality=q,method=6); print(n,'mean',np.round(m*g,3),os.path.getsize(f'{dst}/turf-{n}.webp')//1024,'KB')
    Image.open(f'{src}/sand_n.png').resize((512,512),Image.LANCZOS).save(f'{dst}/turf-sand-n.webp',quality=88,method=6)
else:
    raw,w,h,dst=sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),sys.argv[5]; x=np.fromfile(raw,np.float32).reshape(h,w,3)*.66; x=srgb(np.clip(x,0,1)); x+=(np.random.default_rng(1).random(x.shape)-.5)/255; Image.fromarray((np.clip(x,0,1)*255+.5).astype(np.uint8)).save(dst,quality=88,method=6); print(dst,os.path.getsize(dst)//1024,'KB')
