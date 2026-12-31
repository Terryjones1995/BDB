"""MakeHuman (CC0 assets) in numpy: morph the base body, get joints and skin weights."""
import numpy as np, json, os
MH='/home/claude/gfx/dl/mh/makehuman/data/'
def load_base():
    v=[];vt=[];groups={};g=None
    for l in open(MH+'3dobjs/base.obj'):
        p=l.split()
        if not p: continue
        if p[0]=='v': v.append([float(x) for x in p[1:4]])
        elif p[0]=='vt': vt.append([float(x) for x in p[1:3]])
        elif p[0]=='g': g=p[1]; groups.setdefault(g,[])
        elif p[0]=='f': groups[g].append([[int(q or 0)-1 for q in t.split('/')[:2]] for t in p[1:]])
    return np.array(v),np.array(vt),groups
_t={}
def target(name):
    if name not in _t:
        a=[l.split() for l in open(MH+'targets/'+name+'.target') if l.strip() and l[0]!='#']
        a=np.array(a,dtype=float) if a else np.zeros((0,4)); _t[name]=(a[:,0].astype(int),a[:,1:4])
    return _t[name]
def macro(v,gender=1.,age=30,muscle=.5,weight=.5,height=.5,prop=.5,race=(('caucasian',1.),)):
    a=(age-1)/24*.5 if age<25 else .5+(age-25)/65*.5
    old=max(0,a*2-1) if a>=.5 else 0; young=1-old if a>=.5 else max((a-.1875)*3.2,0); child=0 if a>=.5 else max(min(1,5.333*a)-young,0)
    G={'male':gender,'female':1-gender}; A={'young':young,'old':old,'child':child}
    def tri(x,n): mx=max(0,x*2-1); mn=max(0,1-x*2); return {'max'+n:mx,'min'+n:mn,'average'+n:1-mx-mn}
    M=tri(muscle,'muscle');W=tri(weight,'weight');Ht={'maxheight':max(0,height*2-1),'minheight':max(0,1-height*2)}
    P={'idealproportions':max(0,prop*2-1),'uncommonproportions':max(0,1-prop*2)}
    v=v.copy()
    def add(n,w):
        if w>1e-4 and os.path.exists(MH+'targets/'+n+'.target'): i,d=target(n); v[i]+=d*w
        elif w>1e-4: print('missing',n)
    for g,gw in G.items():
        for ag,aw in A.items():
            for r,rw in race: add(f'macrodetails/{r}-{g}-{ag}',gw*aw*rw)
            for m,mw in M.items():
                for w,ww in W.items():
                    k=gw*aw*mw*ww; add(f'macrodetails/universal-{g}-{ag}-{m}-{w}',k)
                    for h,hw in Ht.items(): add(f'macrodetails/height/{g}-{ag}-{m}-{w}-{h}',k*hw)
                    for p,pw in P.items(): add(f'macrodetails/proportions/{g}-{ag}-{m}-{w}-{p}',k*pw)
    return v
def detail(v,d):
    v=v.copy()
    for n,w in d.items(): i,dd=target(n); v[i]+=dd*w
    return v
def joints(v):
    s=json.load(open(MH+'rigs/default.mhskel')); J={k:v[np.array(i)].mean(0) for k,i in s['joints'].items()}
    return {b:(J[d['head']],J[d['tail']],d['parent']) for b,d in s['bones'].items()}
def weights(n=19158): return {b:np.array(w) for b,w in json.load(open(MH+'rigs/default_weights.mhw'))['weights'].items()}
SHAPES={
 'golfer':(dict(age=29,muscle=.62,weight=.47,height=.56,prop=.7),{'chin/chin-jaw-drop-decr':.2,'head/head-square':.25,'nose/nose-scale-horiz-decr':.15}),
 'bdb':(dict(age=44,muscle=.52,weight=.74,height=.58,prop=.55),{'head/head-square':.45,'head/head-fat-incr':.35,'chin/chin-width-incr':.35,'head/head-scale-horiz-incr':.15,'nose/nose-scale-horiz-incr':.35,'nose/nose-volume-incr':.2,'cheek/l-cheek-volume-incr':.35,'cheek/r-cheek-volume-incr':.35}),
}
BM={'hips':['root','pelvis.L','pelvis.R'],'spine1':['spine05','spine04'],'spine2':['spine03','spine02'],'chest':['spine01','breast.L','breast.R'],'neck':['neck01','neck02','neck03']}
for S in 'LR':
    BM.update({'clav.'+S:['clavicle.'+S,'shoulder01.'+S],'armtw.'+S:['upperarm01.'+S],'arm.'+S:['upperarm02.'+S],'fore.'+S:['lowerarm01.'+S],'foretw.'+S:['lowerarm02.'+S],
     'hand.'+S:['wrist.'+S]+[f'metacarpal{i}.'+S for i in(1,2,3,4)],'thigh.'+S:['upperleg01.'+S,'upperleg02.'+S],'shin.'+S:['lowerleg01.'+S,'lowerleg02.'+S],'foot.'+S:['foot.'+S],'toe.'+S:[f'toe{a}-{b}.'+S for a in range(1,6) for b in(1,2,3)]})
    for i,n in enumerate(('thumb','index','middle','ring','pinky')):
        for b in(1,2,3): BM[f'{n}{b}.'+S]=[f'finger{i+1}-{b}.'+S]
