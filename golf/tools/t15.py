"""look at the bare shoulders through the swing. usage: t15.py golfer|bdb P4,P9,P95 [shirt]"""
import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
from wear import *
kind=sys.argv[1]; ks=sys.argv[2].split(','); shirt=len(sys.argv)>3; reset(); D=Dresser(kind); R,c=D.R,D.c; light_rig(ang=(48,0,60)); ground(); sk=mat('skin',(.72,.45,.33),.5); cl=mat('cloth',(.85,.20,.03),.85); pt=mat('chino',(.52,.44,.33),.9); KK=pickle.load(open(f'/home/claude/gfx/out/{kind}_wear.pkl','rb'))['chinos']; b=[[q[0] for q in f] for f in D.B.g['body']]
if shirt: K=pickle.load(open(f'/home/claude/gfx/out/{kind}_wear.pkl','rb')); po=K['polo']; I,W4=submap(po['F'],po['n']); names=[a for a,_,_ in KEYS]
for k in ks:
    t=int(c.E[k]); W,P=c.W[t],c.P[t]; o=[mesh_obj('b',y2z(R.skin(D.BB['v'],D.BB['w'],W,P)),b,sk)]; ch=P[R.i['chest']]; ww=KK['w'] if KK['w'].shape[1]==len(R.names) else np.insert(KK['w'],sorted(R.i['delt.'+q]-i for i,q in enumerate('LR')),0,axis=1); o.append(mesh_obj('c',y2z(R.skin(KK['bind'],ww,W,P)),KK['F2'],pt))
    if shirt: dl=K['swing'][names.index(k)][1]; x=R.skin(po['bind'],po['w'],W,P)+(dl[I]*W4[:,:,None]).sum(1); o.append(mesh_obj('p',y2z(x),[f for f in po['F2'] if po['fit'][:,1][f].mean()>D.belt-.012],cl))
    for i,(ex,ez) in enumerate(((3,0.6),(1.2,3),(-1.5,-2.6),(3,-1.6))): e=y2z(ch+np.array([ex,.25,ez])); shot(f'/home/claude/gfx/out/t15_{k}_{i}.png',tuple(e),tuple(y2z(ch+np.array([0,.08,0]))),420,420,lens=95,samples=8)
    for q in o: bpy.data.objects.remove(q)
