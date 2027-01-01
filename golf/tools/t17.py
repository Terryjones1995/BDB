"""put the tucked-in rows of the shirt back under the belt at every saved moment. usage: t17.py golfer|bdb"""
import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
from wear import *
kind=sys.argv[-1]; f=f'/home/claude/gfx/out/{kind}_wear.pkl'; K=pickle.load(open(f,'rb')); reset(); D=Dresser(kind); R=D.R; po=K['polo']; Q=K['po_c']; n=len(Q['x']); w=Q['w']; base=po['bind'][:n]; T=pbd.tri(Q['F']); bn=pbd.vnormals(base,T); y=Q['fit'][:,1]; tuck=(y<D.belt+.010)&(y<D.belt+.05); out=[]
for nm,dl,dn,W,P in K['swing']:
    sk=R.skin(base,w,W,P); dl=dl.copy(); dl[tuck]=0; n0=norm_(R.skin(base+bn*.01,w,W,P)-sk); out.append((nm,dl,pbd.vnormals(sk+dl,T)-n0,W,P))
K['swing']=out; pickle.dump(K,open(f,'wb')); print(kind,'tucked',int(tuck.sum()),'of',n,'belt',round(D.belt,3),'rest height of the hem',np.round(np.percentile(po['rest'][:n][np.abs(y-D.belt-.004)<.004][:,1]-D.belt,[0,50,100]),4))
