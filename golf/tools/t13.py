"""look at the shirt through the swing: plain skinning (left) against the settled cloth (right)"""
import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
from wear import *
kind=sys.argv[1]; ks=sys.argv[2].split(','); reset(); D=Dresser(kind); K=pickle.load(open(f'/home/claude/gfx/out/{kind}_wear.pkl','rb')); po=K['polo']; I,W4=submap(po['F'],po['n']); names=[a for a,b,f in KEYS]; light_rig(); ground(); cl=mat('cloth',(.85,.20,.03),.85); sk=mat('skin',(.72,.45,.33),.5,sss=.2); pt=mat('chino',(.52,.44,.33),.9); b=[[q[0] for q in f] for f in D.B.g['body']]; objs=[]
for k in ks:
    for o in objs: bpy.data.objects.remove(o)
    objs=[]; i=names.index(k); t,dl,dn=K['swing'][i]; W,P=D.c.W[t],D.c.P[t]; x=D.R.skin(po['bind'],po['w'],W,P); fine=(dl[I]*W4[:,:,None]).sum(1); F2=[f for f in po['F2'] if po['fit'][:,1][f].mean()>D.belt-.012]; off=np.array([.75,0,0])
    for s_,X in((-1,x),(1,x+fine)):
        h=X+off*s_; o=mesh_obj('p',y2z(h),F2,cl); objs.append(o); bp=D.R.skin(D.BB['v'],D.BB['w'],W,P)+off*s_; objs.append(mesh_obj('b',y2z(bp),b,sk)); ch=K['chinos']; objs.append(mesh_obj('c',y2z(D.R.skin(ch['bind'],ch['w'],W,P)+off*s_),ch['F2'],pt))
    shot(f'/home/claude/gfx/out/t13_{k}.png',(0,-4.2,1.5),(0,0,1.05),1000,640,lens=50,samples=8); shot(f'/home/claude/gfx/out/t13_{k}b.png',(0,4.2,1.5),(0,0,1.05),1000,640,lens=50,samples=8)
