"""paint tileable ground textures blade by blade (sun baked out). usage: turf.py out"""
import sys,cv2,numpy as np
OUT=sys.argv[1]
def srgb(x): x=np.clip(x,0,1); return np.where(x<=.0031308,12.92*x,1.055*np.power(np.maximum(x,1e-9),1/2.4)-.055)
def wrapdraw(img,pts,col,S):
    a=np.array(pts); lo,hi=a.min(0),a.max(0)
    for dx in((0,) if lo[0]>=0 and hi[0]<S else (0,S,-S)):
        for dy in((0,) if lo[1]>=0 and hi[1]<S else (0,S,-S)):
            q=a+[dx,dy]
            if q[:,0].max()<0 or q[:,1].max()<0 or q[:,0].min()>S or q[:,1].min()>S: continue
            cv2.fillConvexPoly(img,np.round(q*16).astype(np.int32),col,cv2.LINE_AA,4)
def noise(S,k,rng,o=4):
    out=np.zeros((S,S),np.float32); a=1;t=0
    for i in range(o):
        n=k*2**i
        if n>S//2: break
        g=rng.random((n,n)).astype(np.float32); g=np.pad(g,2,mode='wrap'); b=cv2.resize(g,None,fx=S/n,fy=S/n,interpolation=cv2.INTER_CUBIC); o_=int(round(2*S/n)); out+=a*b[o_:o_+S,o_:o_+S]; t+=a; a*=.55
    return out/t
def blades(S,mpx,n,L,W,lean,base,tip,dry,rng,soil=(.030,.026,.012),curl=.35,hvar=.35):
    """S px tile, mpx metres per pixel; blades of length L (m) seen from above"""
    col=np.zeros((S,S,3),np.float32); col[:]=np.array(soil)*(.6+.8*noise(S,24,rng)[...,None]); den=noise(S,5,rng,3); hue=noise(S,3,rng,3); order=np.sort(rng.random(n)*hvar+np.linspace(0,1,n)*(1-hvar))
    for i in range(n):
        h=(.35+.65*order[i]); x,y=rng.random(2)*S; d_=den[int(y)%S,int(x)%S]; a=rng.random()*2*np.pi; l=L*(.55+.6*rng.random())*(.7+.6*d_)*lean/mpx; w=W*(.7+.6*rng.random())/mpx*.5; c=rng.normal(0,curl); K=5; P=[];px,py=x,y;aa=a
        for k in range(K+1): P.append((px,py)); aa+=c/K; px+=np.sin(aa)*l/K; py-=np.cos(aa)*l/K
        P=np.array(P); T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True)+1e-6; N=np.stack([-T[:,1],T[:,0]],1); t=np.linspace(0,1,K+1); ww=w*np.clip(1.12-t**2.2*1.05,.10,1); hh=hue[int(y)%S,int(x)%S]; isdry=rng.random()<dry; b0=np.array((.36,.29,.12)) if isdry else np.array(base)*(1+.5*(hh-.5)*np.array([1.4,.4,-.4])); t0=np.array((.55,.46,.22)) if isdry else np.array(tip)*(1+.6*(hh-.5)*np.array([1.5,.4,-.5])); v=(.70+.6*rng.random())*(.34+.66*h)
        for k in range(K):
            q=(t[k]+t[k+1])/2; c0=(b0*(1-q)+t0*q)*v*(.52+.48*q)
            for sg in(1,-1): wrapdraw(col,[P[k],P[k]+N[k]*ww[k]*sg,P[k+1]+N[k+1]*ww[k+1]*sg,P[k+1]],tuple(float(z) for z in c0*(1+.10*sg)),S)
    return col
def sand(S,mpx,rng):
    y,x=np.mgrid[0:S,0:S].astype(np.float32); wob=noise(S,3,rng,2); rows=np.sin((x/S*22+(wob-.5)*1.2)*2*np.pi); h=rows*.0042*(.55+.9*noise(S,4,rng,2))+noise(S,8,rng,5)*.012+rng.random((S,S)).astype(np.float32)*.0011
    f=lambda a:cv2.GaussianBlur(np.pad(a,8,mode='wrap'),(0,0),.8)[8:-8,8:-8]; h=f(h); gx=(np.roll(h,-1,1)-np.roll(h,1,1))/(2*mpx); gy=(np.roll(h,-1,0)-np.roll(h,1,0))/(2*mpx); n=np.stack([-gx*1.1,-gy*1.1,np.ones_like(h)],2); n/=np.linalg.norm(n,axis=2,keepdims=True); g=rng.random((S,S,1)).astype(np.float32); c=np.array((.60,.49,.335))*(.90+.16*noise(S,6,rng,5)[...,None])*(.90+.20*g); c[rng.random((S,S))<.012]*=.55; c[rng.random((S,S))<.010]*=1.35; c*=(.80+.20*np.clip((h-h.min())/(h.max()-h.min())*1.5,0,1))[...,None]; return c.astype(np.float32),n
if __name__=='__main__':
    r=lambda s:np.random.default_rng(s); w=lambda n,c:cv2.imwrite(f'{OUT}/{n}_c.png',(srgb(c)[...,::-1]*255+.5).astype(np.uint8)); S=1024
    w('fair',blades(S,1.6/S,52000,.050,.0036,.80,(.060,.128,.018),(.180,.330,.052),.015,r(1)))           # 1.6 m tile
    w('rough',blades(S,2.4/S,46000,.150,.0062,.72,(.046,.105,.016),(.150,.290,.050),.035,r(2),curl=.6))   # 2.4 m tile
    w('green',blades(S,.9/S,60000,.017,.0017,.85,(.072,.150,.026),(.170,.325,.066),.004,r(3)))            # 0.9 m tile
    c,n=sand(S,2.2/S,r(4)); w('sand',c); cv2.imwrite(f'{OUT}/sand_n.png',(np.stack([n[...,0]*.5+.5,-n[...,1]*.5+.5,n[...,2]],2)[...,::-1]*255+.5).astype(np.uint8))
    R=r(5); n0=noise(512,10,R,6); w('path',(np.array((.40,.385,.36))*(.82+.30*n0[...,None])*(.88+.24*R.random((512,512,1)))).astype(np.float32))
