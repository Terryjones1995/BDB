import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
from swing import *; from bl_util import *; import swing
SHAPES.update(m1=(dict(gender=1.,age=33,muscle=.55,weight=.52,height=.55,prop=.6),{}),m2=(dict(gender=1.,age=58,muscle=.42,weight=.82,height=.50,prop=.4),{}),f1=(dict(gender=0.,age=29,muscle=.5,weight=.45,height=.55,prop=.65),{}),f2=(dict(gender=0.,age=52,muscle=.42,weight=.70,height=.46,prop=.45),{}))
reset(); light_rig(); ground()
for i,k in enumerate(('m1','m2','f1','f2')):
    B=load_body(k); v=B['v']; R=B['rig']
    for nm,col in(('helper-tights',(.5,.1,.08)),('helper-hair',(.1,.06,.03))):
        F=[[q[0] for q in f] for f in B['g'][nm]]; u=np.unique(np.concatenate(F)); print(k,nm,'lo',np.round(v[u].min(0),3),'hi',np.round(v[u].max(0),3)); ix=-np.ones(len(v),int); ix[u]=np.arange(len(u)); mesh_obj(k+nm,y2z(v[u]+[i*1.3,0,0]),[[int(ix[a]) for a in f] for f in F],mat(k+nm,col))
    F=[[q[0] for q in f] for f in B['g']['body']]; cen=np.array([v[f].mean(0) for f in F]); nk=R.S['neck'][1][1]; hw=B['w'][:,R.i['head']]+B['w'][:,R.i['neck']]; kp=[f for f,c in zip(F,cen) if c[1]>nk-.02 and abs(c[0])<.16 or any(B['w'][f][:,R.i['hand.'+s]].mean()+sum(B['w'][f][:,R.i[f'{n}{q}.{s}']].mean() for n in FING for q in(1,2,3))>.3 for s in 'LR') or c[1]<.11]; u=np.unique(np.concatenate(kp)); ix=-np.ones(len(v),int); ix[u]=np.arange(len(u)); mesh_obj(k+'skin',y2z(v[u]+[i*1.3,0,0]),[[int(ix[a]) for a in f] for f in kp],mat(k+'s',(.5,.3,.2)))
    print(k,'height',round(v[:13380,1].max(),3),{n:np.round(R.S[n][1],3).tolist() for n in('hips','neck','head','arm.L','fore.L','hand.L','thigh.L','shin.L','foot.L')})
shot('/home/claude/gfx/out/crowd/c0.png',(1.95,-7.2,1.3),(1.95,0,.9),1500,720,50,16)
shot('/home/claude/gfx/out/crowd/c0b.png',(3.2,4.2,1.8),(2.6,0,1.45),900,560,60,16)
