"""pack the layered sky. pack4.py DST: clouds-near.webp and clouds-far.webp (colour with alpha) and sky-park/pine/coast.webp (no clouds, alpha = open sky)"""
import sys,os,numpy as np
from PIL import Image
D=sys.argv[1]; K=1/1.515; O='/home/claude/gfx/out/'
def srgb(c): return np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-9)**(1/2.4)-.055)
def grow(c,a,n=24):      # push colour out past the edges, so nothing dark bleeds in
    c=c*a; w=a.copy()
    for s in (1,2,4,8,16,32):
        for ax in (0,1):
            for d in (-s,s):
                c=c+np.roll(c,d,ax)*.5; w=w+np.roll(w,d,ax)*.5
    return c/np.maximum(w,1e-6)
def size(p): return f'{os.path.basename(p)} {os.path.getsize(p)//1024} KB'
for n,w in (('near',4096),('far',4096)):
    p=O+f'c_{n}.raw'
    if not os.path.exists(p): continue
    a=np.fromfile(p,'<f4'); a=a.reshape(a.size//4//w,w,4); al=np.clip(a[...,3:],0,1); col=a[...,:3]/np.maximum(al,1e-4); col=np.where(al>.02,col,grow(np.where(al>.02,col,0),(al>.02).astype('f4')))
    im=np.concatenate([np.clip(srgb(np.clip(col*K/1.45,0,1)),0,1),al],-1); q=D+f'/clouds-{n}.webp'; Image.fromarray(np.uint8(im*255+.5),'RGBA').save(q,quality=82,method=6,exact=True,alpha_quality=80); print(size(q),im.shape,'max',(col*K*(al>.5)).max().round(2),'cover',(al>.5).mean().round(3))
for n in ('park','pine','coast'):
    p=O+f'b_{n}.raw'
    if not os.path.exists(p): continue
    a=np.fromfile(p,'<f4').reshape(-1,4096,4); im=np.concatenate([np.clip(srgb(np.clip(a[...,:3]*K,0,1)),0,1),np.clip(a[...,3:],0,1)],-1); q=D+f'/sky-{n}.webp'
    rng=np.random.default_rng(1); im[...,:3]+=(rng.random(im.shape[:2]+(1,))-.5)*(1.2/255); Image.fromarray(np.uint8(np.clip(im,0,1)*255+.5),'RGBA').save(q,quality=90,method=6,exact=True,alpha_quality=70); print(size(q),im.shape)
