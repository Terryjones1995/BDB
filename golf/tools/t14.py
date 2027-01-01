"""only the swing part again, from saved clothes. usage: t14.py golfer|bdb"""
import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
from wear import *
kind=sys.argv[-1]; f=f'/home/claude/gfx/out/{kind}_wear.pkl'; K=pickle.load(open(f,'rb')); reset(); D=Dresser(kind); D.po_c=K['po_c']; t=time.time(); K['swing']=swing_cloth(D,K['polo'],K['ring']); D.neck_n0=np.array([0,D.q('neck01')[1]-.04,D.q('neck01')[2]-.022]); D.neck_ax=norm_(np.array([0,1.,.30])); D.sub=submap(K['polo']['F'],K['polo']['n']); tr=shirt_trim(D,K['polo']); K['details'].update(tr); K['details']['collar']=collar_fit(D,K['polo'],tr,K['swing']); print('swing cloth',round(time.time()-t),'s'); pickle.dump(K,open(f,'wb'))
