import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
from crowd import *
k=sys.argv[-1] if sys.argv[-1] in KINDS else 'm1'; reset(); light_rig(ang=(50,0,35)); ground(); M=build(k,ao=False)
H={'m1':(TROUSER,SUNHAT,HAIRTOP,LONG),'m2':(BARE,CAP,SUNHAT,LONG,SHADES),'f1':(TROUSER,CAP,SUNHAT,SHADES),'f2':(BARE,CAP,HAIRTOP,SHADES)}[k]
for i,n in enumerate(POSES): preview(M,i,(i-5)*1.05,H)
shot(f'/home/claude/gfx/out/crowd/{k}.png',(0,-15.5,1.5),(0,0,1.0),2000,480,50,16)
for L in(1,2): [preview(M,i,(i-5)*1.05,H,L,-3.2*L) for i in range(len(POSES))]
shot(f'/home/claude/gfx/out/crowd/{k}_l.png',(0,-15.5,4.5),(0,3.0,.9),2000,700,50,16)
shot(f'/home/claude/gfx/out/crowd/{k}_c.png',(-3.3,-5.2,1.55),(-3.1,0,1.15),1500,700,50,20)
