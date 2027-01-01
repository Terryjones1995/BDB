"""turf tiles and grass cards for the game. pack3.py assets [kinds...]. tiles are stored with their average at one quarter, so the game can colour them"""
import sys,os,json,numpy as np,cv2; sys.path.insert(0,'/home/claude/gfx/scripts')
from PIL import Image
O='/home/claude/gfx/out'; D=sys.argv[1]; srgb=lambda x:np.where(x<=.0031308,12.92*x,1.055*np.power(np.maximum(x,1e-9),1/2.4)-.055); KB=lambda p:os.path.getsize(p)//1024
def even(a,k):
    """take out the slow changes in brightness, so the repeat is hard to spot"""
    h,w=a.shape[:2]; b=np.tile(a,(3,3,1)).astype(np.float32); b=cv2.GaussianBlur(cv2.resize(b,(w*3//8,h*3//8),interpolation=cv2.INTER_AREA),(0,0),k*w/8); b=cv2.resize(b,(w*3,h*3),interpolation=cv2.INTER_LINEAR)[h:2*h,w:2*w]; return a/np.maximum(b,1e-4)
gain={}
for k,S,q,ev,con in (('fair',2048,76,.10,.92),('rough',2048,76,.16,1.),('green',1024,76,.10,.9),('litter',1024,78,.14,1.)):
    f=f'{O}/tg_{k}.npy'
    if not os.path.exists(f): continue
    a=np.load(f).astype(np.float32); gain[k]=a.mean((0,1)); a=even(a,ev); a=a/a.mean((0,1)); a=np.maximum(1+(a-1)*con,0)
    if a.shape[0]!=S: a=cv2.resize(a,(S,S),interpolation=cv2.INTER_AREA)
    Image.fromarray((np.clip(srgb(np.clip(a/4,0,1)),0,1)*255+.5).astype(np.uint8)).save(f'{D}/turf-{k}.webp',quality=q,method=6); print(k,'clipped',round(float((a>4).mean()*100),2),'%',KB(f'{D}/turf-{k}.webp'),'KB')
def fill(c,a):
    w=(a>.25).astype(np.float32)[...,None]; lv=[(c*w,w)]
    while min(lv[-1][0].shape[:2])>2: c0,w0=lv[-1]; h_,w_=(c0.shape[0]+1)//2,(c0.shape[1]+1)//2; lv.append((cv2.resize(c0,(w_,h_),interpolation=cv2.INTER_AREA).reshape(h_,w_,3),cv2.resize(w0,(w_,h_),interpolation=cv2.INTER_AREA).reshape(h_,w_,1)))
    c=lv[-1][0]/np.maximum(lv[-1][1],1e-4)
    for c0,w0 in lv[-2::-1]: up=cv2.resize(c,(c0.shape[1],c0.shape[0]),interpolation=cv2.INTER_LINEAR).reshape(c0.shape); k=np.clip(w0*4,0,1); c=np.where(w0>1e-4,c0/np.maximum(w0,1e-4),0)*k+up*(1-k)
    return c
C=np.zeros((512,2048,3),np.float32); A=np.zeros((512,2048),np.float32)
for r,k in ((1,'fair'),(0,'rough')):        # long grass in the top half, short below
    for v in range(4):
        a=np.load(f'{O}/cards/{k}{v}.npy').astype(np.float32); al=np.clip(a[...,3],0,1); c=a[...,:3]/np.maximum(al,.02)[...,None]/gain.get(k,np.array([.045,.058,.02])); c=fill(c,al); c=cv2.resize(c,(512,256),interpolation=cv2.INTER_AREA if c.shape[0]>256 else cv2.INTER_CUBIC); al=cv2.resize(al,(512,256),interpolation=cv2.INTER_AREA if a.shape[0]>256 else cv2.INTER_LINEAR); al[:3]=0; u=al[60:170] if k=='fair' else al[60:200]; cu=c[60:170] if k=='fair' else c[60:200]; c=c/((cu*u[...,None]).sum((0,1))/u.sum()); c=1+(c-1)*.85; C[r*256:r*256+256,v*512:v*512+512]=np.maximum(c,0); A[r*256:r*256+256,v*512:v*512+512]=al; print(k,v,'mean',((c*al[...,None]).sum((0,1))/al.sum()).round(2))
Image.fromarray((np.clip(np.dstack([srgb(np.clip(C/4,0,1)),A]),0,1)*255+.5).astype(np.uint8),'RGBA').save(f'{D}/turf-cards.webp',quality=84,method=6,exact=True,alpha_quality=92); print('cards',KB(f'{D}/turf-cards.webp'),'KB')
