import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
from wear import *
kind=sys.argv[-1]; reset(); D=Dresser(kind); sh=[D.shoe(q) for q in 'LR']; t=time.time(); ch=D.chinos([(a,[f for f,p in zip(b,c) if p in('upper','saddle','tongue','toe','sock')],d) for a,b,c,d in sh]); print('chinos',len(ch['x']),round(time.time()-t),'s',flush=True)
bp_=belt_parts(D,ch); V1,F1=bp_['belt']; keep=[f for f in ch['F'] if ch['bind'][f][:,1].mean()>D.belt-.07]; u=np.unique(np.concatenate(keep)); ix=-np.ones(len(ch['bind']),int); ix[u]=np.arange(len(u)); V2=ch['bind'][u]; F2_=[[int(ix[a]) for a in f] for f in keep]; ring=(np.concatenate([V1+pbd.vnormals(V1,pbd.tri(F1))*.0030,V2]),[list(f) for f in F1]+[[a+len(V1) for a in f] for f in F2_],np.concatenate([near_weights(V1,ch['bind'],ch['w']),ch['w'][u]]))
t=time.time(); po=D.polo(ring); print('polo',len(po['x']),round(time.time()-t),'s',flush=True); dt=shirt_trim(D,po); dt.update(bp_); t=time.time(); sw=swing_cloth(D,po,ring); D.sub=submap(po['F'],po['n']); dt['collar']=collar_fit(D,po,dt,sw); print('swing cloth',round(time.time()-t),'s',flush=True)
tr=swing_trousers(D,ch,sh); print('trousers',round(time.time()-t),'s',flush=True)
pickle.dump(dict(trousers=tr,polo=po,chinos=ch,shoes=sh,details=dt,swing=sw,ring=ring,po_c=D.po_c),open(f'/home/claude/gfx/out/{kind}_wear.pkl','wb')); print('saved',kind)
if 'noshot' in sys.argv: sys.exit()

light_rig(); ground(); sk=mat('skin',(.72,.45,.33),.5,sss=.2); cl=mat('cloth',(.85,.20,.03),.85); pt=mat('chino',(.52,.44,.33),.9); wh=mat('u',(.86,.86,.85),.42); nv=mat('n',(.03,.05,.12),.4); lt=mat('leather',(.16,.07,.03),.45); mt=mat('metal',(.8,.8,.82),.25,metal=1)
mesh_obj('polo',y2z(po['x']),[f for f in po['F2'] if po['fit'][:,1][f].mean()>D.belt-.012],cl); mesh_obj('ch',y2z(ch['x']),ch['F2'],pt)
for V,F,part,w in sh:
    for m,ps in((wh,('upper','toe','tongue','sole','welt','sock','lace')),(nv,('saddle',))): mesh_obj('s',y2z(D.pose(V,w)),[f for f,p in zip(F,part) if p in ps],m)
def put(VF,src,m): V,F=VF; w=near_weights(V,src['bind'],src['w']); mesh_obj('d',y2z(D.pose(V,w)),F,m)
mesh_obj('d',y2z(D.pose(dt['collar']['V'],dt['collar']['w'])),dt['collar']['F'],wh); put(dt['placket'],po,cl); [put(b,po,wh) for b in dt['buttons']]; [put(b,po,cl) for b in dt['cuffs']]; put(dt['belt'],ch,lt); [put(b,ch,mt) for b in dt['buckle']]; [put(b,ch,pt) for b in dt['loops']]
b=[[q[0] for q in f] for f in D.B.g['body']]; bp=D.pose(D.BB['v'],D.BB['w']); v=D.BB['v']; aw=sum(D.BB['w'][:,D.R.i[x+S]] for x in('arm.','armtw.','fore.','foretw.','hand.') for S in 'LR'); mesh_obj('b',y2z(bp),[f for f in b if v[f][:,1].mean()>D.q('neck01')[1]-.03 and abs(v[f][:,0].mean())<.12 or abs(v[f][:,0].mean())>.29],sk)
for n,e,l,z in(('a',(-2.9,-.35,1.35),(0,-.22,.88),62),('b',(.5,-3.1,1.3),(0,-.15,.88),62),('c',(-1.9,2.3,1.5),(0,-.12,.90),62),('d',(.9,-1.1,.5),(0,-.05,.12),60)): shot(f'/home/claude/gfx/out/t12_{kind}_{n}.png',e,l,480,700,lens=z,samples=10)
