"""what lies under the trees: pine straw, old leaves, twigs, cones and a bit of moss. litter.py px spp out.npy (same view and light as turf3.py)"""
import sys,os,math; sys.path.insert(0,'/home/claude/gfx/scripts'); from turf3 import *
T=2.0; px,spp,out=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]; rng=np.random.default_rng(11); s=scene(spp)
def ribbons(n,L,W,hi,cols,bend,thick):
    """things lying about: each a bent strip near the ground"""
    x,z=rng.random(n)*T,rng.random(n)*T; a=rng.random(n)*2*np.pi; l=L*(.6+.7*rng.random(n)); w=W*(.7+.6*rng.random(n)); y0=rng.random(n)**1.6*thick; pit=rng.normal(0,.10,n); S=5; t=np.linspace(-.5,.5,S); c=np.asarray(cols)[rng.integers(0,len(cols),n)]*(.55+.8*rng.random((n,1)))*(.55+.6*(y0/thick)[:,None]); cv=rng.normal(0,bend,n); V=np.zeros((n,S*2,3))
    for k in range(S):
        aa=a+cv*t[k]; cx=x+np.cos(aa)*l*t[k]; cz=z+np.sin(aa)*l*t[k]; h=y0+np.abs(pit*l*t[k])*.5+.002; ww=w*.5*(1-hi*(abs(t[k])*2)**2)
        for q in(0,1): V[:,k*2+q]=np.stack([cx-np.sin(aa)*ww*(q*2-1),h+(q*2-1)*ww*.25,cz+np.cos(aa)*ww*(q*2-1)],1)
    F=np.array([[k*2,k*2+1,k*2+3,k*2+2] for k in range(S-1)]); return V.reshape(-1,3),(np.arange(n)[:,None,None]*S*2+F[None]).reshape(-1,4),np.repeat(c,S*2,0)
parts=[ribbons(46000,.14,.0021,.2,[(.235,.125,.055),(.29,.165,.075),(.19,.10,.05),(.33,.20,.10)],.5,.030),ribbons(2600,.062,.040,.95,[(.24,.13,.05),(.30,.19,.07),(.17,.095,.05),(.25,.20,.07),(.11,.13,.04)],.8,.036),ribbons(260,.30,.0095,.5,[(.10,.075,.055),(.15,.115,.085)],.5,.034)]
o0=0; VV=[];FF=[];CC=[]
for V,F,C in parts: VV.append(V); FF.append(F+o0); CC.append(C); o0+=len(V)
# a few blades of woodland grass and some moss
P=dict(K['rough']); P.update(L=.11,W=.0042,lean=.9,dry=.12,clump=.5); n=5200; x,z=rng.random(n)*T,rng.random(n)*T; d=tnoise(x,z,T,5,5); k=rng.random(n)<np.clip((d-.52)*4,0,1); V,F,C=blades(P,rng,x[k],z[k],T,9); VV.append(V); FF.append(F+o0); CC.append(C*np.array([.95,.9,.9])); o=mesh('litter',np.concatenate(VV),np.concatenate(FF),np.concatenate(CC),grassmat())
for i in(-1,0,1):
    for j in(-1,0,1):
        if i or j: q=bpy.data.objects.new('t',o.data); q.location=(i*T,-j*T,0); s.collection.objects.link(q)
mesh('soil',np.array([[-3*T,0,-3*T],[4*T,0,-3*T],[4*T,0,4*T],[-3*T,0,4*T]]),np.array([[0,1,2,3]]),np.ones((4,3)),soilmat((.060,.040,.024))); e=math.radians(EL); py=int(round(px*math.sin(e)*1.25)); py+=py%2; cam(s,(T/2,0,T/2),EL,T,0,px,py); s.render.pixel_aspect_y=(T*math.sin(e)/py)/(T/px)
if s.render.pixel_aspect_y<1: s.render.pixel_aspect_x=1/s.render.pixel_aspect_y; s.render.pixel_aspect_y=1
import cv2
a=render('/home/claude/gfx/out/litter.exr')[...,:3]; flat=np.array([1,.945,.84])*4.6/np.pi*math.sin(math.radians(SUN_EL))+np.array([.42,.56,.80]); a=cv2.resize(a/flat,(px,px),interpolation=cv2.INTER_CUBIC); np.save(out,a.astype(np.float16)); print('litter',a.mean((0,1)).round(4))
