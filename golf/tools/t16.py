"""only the trousers through every move, from saved clothes. usage: t16.py golfer|bdb"""
import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
from wear import *
kind=sys.argv[-1]; f=f'/home/claude/gfx/out/{kind}_wear.pkl'; K=pickle.load(open(f,'rb')); reset(); D=Dresser(kind); t=time.time(); K['trousers']=swing_trousers(D,K['chinos'],K['shoes']); print('trousers',round(time.time()-t),'s'); pickle.dump(K,open(f,'wb'))
