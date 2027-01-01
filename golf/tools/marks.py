"""the landmarks: one per hole that has earned it. usage: marks.py [names]   writes landmarks.gz for the game"""
import sys; sys.path.insert(0,'/home/claude/gfx/scripts')
from lm import *
W='#f7f4ea'
def railing(m,x0,x1,z,y,h=.95,gap=.16,axis='x',col=W):
    """white balustrade along x (or along z when axis is z; then x0,x1 are z values and z is x)"""
    L=x1-x0; n=max(1,int(round(L/2.4))); B=(lambda a,b,c,d,e,f:m.box(a,b,c,d,e,f,PLAIN,col,cell=3)) if axis=='x' else (lambda a,b,c,d,e,f:m.box(e,f,c,d,a,b,PLAIN,col,cell=3))
    B(x0,x1,y+h-.06,y+h,z-.045,z+.045); B(x0,x1,y+.10,y+.15,z-.03,z+.03)
    for i in range(n+1): a=x0+L*i/n; B(a-.06,a+.06,y,y+h+.06,z-.06,z+.06)
    for i in range(1,int(L/gap)): a=x0+gap*i; B(a-.016,a+.016,y+.15,y+h-.06,z-.016,z+.016)
def column(m,x,z,y,h,r=.17):
    m.push(x,y,z); m.box(-r*1.5,r*1.5,0,.14,-r*1.5,r*1.5,PLAIN,W,cell=3); m.lathe([(r*1.25,.14),(r*1.25,.20),(r,.26),(r*.84,h-.28),(r*.98,h-.24),(r*1.3,h-.14)],PLAIN,W,seg=12); m.box(-r*1.45,r*1.45,h-.14,h,-r*1.45,r*1.45,PLAIN,W,cell=3); m.pop()
def chimney(m,x,z,y0,y1,w=.9,d=.7):
    m.box(x-w/2,x+w/2,y0,y1,z-d/2,z+d/2,STONE,'#a89c8a',skip='b'); m.box(x-w/2-.09,x+w/2+.09,y1,y1+.16,z-d/2-.09,z+d/2+.09,STONE,'#c4b9a6'); [m.lathe([(.13,y1+.16),(.11,y1+.55)],PLAIN,'#a5573a',seg=10) if False else m.rod((x+a,y1+.16,z),(x+a,y1+.58,z),.12,PLAIN,'#a5573a',10,.10) for a in(-.2,.2)]
def dormer(m,x,y,z,w=1.7,h=1.5,roof='#3f4a46',depth=3.,siding='#efe9da'):
    """little gabled window on a roof that faces +z"""
    with m.push(x,y,z):
        m.box(-w/2,w/2,-1.2,h,-depth,0,SIDING,siding,skip='tbn')
        with m.push(0,0,-depth/2,math.pi/2): m.gable(-depth/2,depth/2,-w/2,w/2,h,w*.42,SHINGLE,roof,SIDING,siding,over=.18,th=.10,ends='lr')
        m.window(0,.15,.0,w*.58,h*.80,cols=2,rows=2,sill=True)
def umbrella(m,x,z,y,cols,r=1.35,h=2.35):
    m.rod((x,y,z),(x,y+h+.1,z),.028,WOOD,'#8a6a48',6); k=8
    for i in range(k):
        a,b=2*math.pi*i/k,2*math.pi*(i+1)/k; p=lambda t,q,d=0:(x+math.sin(t)*q,y+h-(q/r)**1.25*.50-d,z+math.cos(t)*q); c=cols[i%len(cols)]
        for q0,q1 in((.02,.5),(.5,1.)): m.quad(p(a,r*q1),p(b,r*q1),p(b,r*q0),p(a,r*q0),CLOTH,c,cell=1)
        m.quad(p(a,r,.14),p(b,r,.14),p(b,r),p(a,r),CLOTH,c,cell=1)
    m.push(x,y,z); m.lathe([(.50,.70),(.50,.735),(.01,.735)],WOOD,'#e9e2d0',seg=14); m.lathe([(.01,.0),(.28,.0),(.28,.05),(.05,.09),(.05,.70)],METAL,'#3c4144',seg=10); m.pop()
    for i in range(4): chair(m,x+math.sin(i*math.pi/2+.5)*.95,z+math.cos(i*math.pi/2+.5)*.95,y,i*math.pi/2+.5+math.pi)
def chair(m,x,z,y,ry,col='#f3efe2'):
    with m.push(x,y,z,ry):
        m.box(-.22,.22,.42,.46,-.22,.22,WOOD,col,cell=3); m.box(-.22,.22,.46,.90,-.24,-.20,WOOD,col,cell=3); [m.box(a-.02,a+.02,0,.42,b-.02,b+.02,WOOD,col,cell=3,skip='tb') for a in(-.19,.19) for b in(-.19,.19)]; m.spot(0,.02,0,0,1)
def planter(m,x,z,y,r=.34):
    m.push(x,y,z); m.lathe([(.01,.02),(r*.7,.02),(r,.46),(r*1.1,.48),(r*1.1,.54),(r*.9,.54),(r*.9,.48),(.01,.48)],STONE,'#cfc4ae',seg=12); rng=np.random.default_rng(int(abs(x*7+z*13))+1)
    for i in range(26): a=rng.random()*6.28; q=math.sqrt(rng.random())*r*1.05; g=rng.random()<.5; m.ball((math.sin(a)*q,.56+rng.random()*.30*(1.15-q/r),math.cos(a)*q),.09+rng.random()*.05 if g else .045+rng.random()*.03,PLAIN,['#3f7030','#4c8038','#35602a'][rng.integers(0,3)] if g else ['#e8643c','#f2f0e6','#d94f6b','#f0b83c'][rng.integers(0,4)],6,4)
    m.pop()
def flagpole(m,x,z,y,h=9.): m.flag(x,y+h-.15,z,1.9); m.rod((x,y,z),(x,y+h,z),.055,PLAIN,'#f5f5f0',8,.03); m.ball((x,y+h+.06,z),.09,METAL,'#d9b24a',8,6); m.box(x-.3,x+.3,y-.3,y+.12,z-.3,z+.3,STONE,'#b9ae9b')
def steps(m,x0,x1,z,y,n,rise=.17,run=.34,col='#c9bfac'): [m.box(x0,x1,y-3 if i==n-1 else y-rise*(i+1)-.4,y-rise*(i+1)+rise-.0,z+run*i,z+run*(i+1),STONE,col,skip='nb') for i in range(n)]
def clubhouse(roof='#3c4a45',sid='#f0eadb',shut='#21483a'):
    """long white clubhouse with a porch, a pillared front gable and a cupola. front is +z, lawn level is 0"""
    m=Model(.75); fl=1.0; st='#a79b88'
    # stone base, running down into the slope
    m.box(-25,25,-3.5,fl-.12,-5.2,5.2,STONE,st,skip='tb'); m.box(-12,12,-3.5,fl-.12,-6.6,6.6,STONE,st,skip='tb'); m.box(-25.4,25.4,-3.5,fl-.12,5.2,9.2,STONE,st,skip='tnb'); m.quad((-25.4,fl,9.35),(25.4,fl,9.35),(25.4,fl,4.5),(-25.4,fl,4.5),WOOD,'#b59c7a'); m.box(-25.5,25.5,fl-.14,fl,9.2,9.4,WOOD,W,skip='b')
    # the two wings and the main block
    for sx in(-1,1):
        a,b=(11,24.5) if sx>0 else(-24.5,-11); m.box(a,b,fl,5.0,-4.8,4.8,SIDING,sid,skip='tb'+('l' if sx>0 else 'r')); m.gable(a,b,-4.8,4.8,5.0,3.7,SHINGLE,roof,SIDING,sid,ends='r' if sx>0 else 'l'); cx=(a+b)/2
        for q in(-4.3,0,4.3): dormer(m,cx+q,5.55,3.55,1.75,1.45,roof,3.4,sid)
        for q in(-5.0,-1.7,1.7,5.0): m.window(cx+q,fl+.55,4.8,1.25,2.15,cols=2,rows=3,shut=shut)
        e=b if sx>0 else a; r_=math.pi/2*sx
        for zz in(-2.4,2.4): m.window(e,fl+.75,zz,1.2,1.9,r_,cols=2,rows=3,shut=shut)
        m.window(e,5.5,0,1.2,1.5,r_,cols=2,rows=2); [m.window(cx+q,fl+.75,-4.8,1.2,1.9,math.pi,cols=2,rows=3,shut=shut) for q in(-4.3,0,4.3)]; chimney(m,(b-2.2) if sx>0 else(a+2.2),-1.2,5.,10.1,1.15,.9)
    m.box(-11,11,fl,7.9,-6.2,6.2,SIDING,sid,skip='tb'); m.gable(-11,11,-6.2,6.2,7.9,4.3,SHINGLE,roof,SIDING,sid); m.box(-11.06,11.06,4.55,4.80,-6.26,6.26,PLAIN,W,skip='tb')
    for x in(-8.9,-6.2,6.2,8.9): m.window(x,5.35,6.2,1.2,1.75,cols=2,rows=2,shut=shut)
    for x in(-8.9,-6.2,6.2,8.9): m.window(x,fl+.45,6.2,1.35,2.35,cols=2,rows=3)
    for x in(-8,-4,0,4,8): m.window(x,5.35,-6.2,1.2,1.75,math.pi,cols=2,rows=2,shut=shut); m.window(x,fl+.75,-6.2,1.3,2.1,math.pi,cols=2,rows=3)
    for sx in(-1,1): [m.window(11*sx,5.35,z,1.2,1.75,math.pi/2*sx,cols=2,rows=2,shut=shut) for z in(5.0,-5.0)]
    for x in(-7.5,7.5): dormer(m,x,8.55,4.55,1.9,1.55,roof,3.8,sid)
    for x in(-9.3,9.3): chimney(m,x,-2.2,9.,13.6,1.25,1.0)
    # the porch, all along the front
    ph=4.15
    for sx in(-1,1):
        xs=[sx*q for q in(5.6,8.0,10.4,12.9,15.4,17.9,20.4,22.7,25.0)]; [column(m,x,8.95,fl,ph-fl-.02) for x in xs]; a,b=sorted((xs[0],xs[-1])); m.box(a-.2,b+.2,ph,ph+.34,8.78,9.14,PLAIN,W); railing(m,a,b,8.95,fl); z0=6.2
        m.quad((a-.5,ph+.34,9.45),(b+.5,ph+.34,9.45),(b+.5,ph+1.15,4.7),(a-.5,ph+1.15,4.7),SHINGLE,roof); m.quad((a-.5,ph+.30,9.45),(a-.5,ph+1.1,4.7),(b+.5,ph+1.1,4.7),(b+.5,ph+.30,9.45),PLAIN,'#dfe6e6'); m.box(a-.5,b+.5,ph+.20,ph+.36,9.40,9.50,PLAIN,W); e=b if sx>0 else a; m.box(e-.18,e+.18,ph,ph+.34,5.,9.,PLAIN,W); railing(m,5.0,8.9,e,fl,axis='z')
        for q in(13.2,16.4,19.6,22.8): m.push(sx*q,fl,7.0,0 if q!=16.4 else .2); chair(m,-.5,0,0,0,'#2f5a46'); chair(m,.5,0,0,0,'#2f5a46'); m.pop()
    m.shade(0,7.2,25.5,2.3,ph+.4)
    # pillared gable over the front door
    with m.push(0,0,7.6,-math.pi/2): m.gable(-2.2,1.9,-4.6,4.6,8.0,2.6,SHINGLE,roof,SIDING,sid,over=.5,ends='r' if False else 'lr')
    m.box(-4.75,4.75,7.55,8.05,9.15,9.5,PLAIN,W); [m.box(x-.17,x+.17,7.55,8.05,6.2,9.3,PLAIN,W) for x in(-4.6,4.6)]; [column(m,x,9.3,fl,6.55,.27) for x in(-4.35,-1.75,1.75,4.35)]; m.quad((-4.6,7.56,9.3),(-4.6,7.56,6.2),(4.6,7.56,6.2),(4.6,7.56,9.3),PLAIN,'#dfe6e6')
    m.box(-4.6,4.6,4.35,4.55,6.2,7.6,WOOD,W); railing(m,-4.5,4.5,7.55,4.55); m.window(0,5.1,6.2,2.2,2.3,cols=4,rows=2); [m.window(x,5.1,6.2,1.2,2.3,cols=2,rows=3) for x in(-2.9,2.9)]
    with m.push(0,8.7,9.56): m.lathe([(.62,0),(.62,.10),(.50,.10)],PLAIN,W,seg=20); m.T=m.T@np.array([[1,0,0,0],[0,0,-1,0],[0,1,0,0],[0,0,0,1.]]); m.lathe([(.62,-.02),(.62,.10),(.50,.10)],PLAIN,W,seg=22); m.lathe([(.50,.06),(.001,.06)],GLASS,'#26343d',seg=22)
    m.box(-1.15,1.15,fl,fl+2.5,6.2,6.32,WOOD,'#7a2f22',skip='nb'); m.box(-1.4,-1.15,fl,fl+2.75,6.2,6.36,PLAIN,W,skip='nb'); m.box(1.15,1.4,fl,fl+2.75,6.2,6.36,PLAIN,W,skip='nb'); m.box(-1.4,1.4,fl+2.5,fl+2.85,6.2,6.40,PLAIN,W,skip='n'); [m.window(x,fl+.95,6.32,.62,1.35,cols=2,rows=3,sill=False) for x in(-.55,.55)]; [m.window(x,fl+.5,6.2,1.3,2.3,cols=2,rows=3) for x in(-2.9,2.9)]
    steps(m,-4.4,4.4,9.35,fl,6)
    # cupola with a clock, copper cap and weathervane
    with m.push(0,11.3,0):
        m.box(-1.75,1.75,-.6,1.2,-1.75,1.75,SIDING,sid,skip='b'); m.box(-1.95,1.95,1.2,1.42,-1.95,1.95,PLAIN,W); m.box(-1.35,1.35,1.42,3.9,-1.35,1.35,PLAIN,W,skip='b')
        for i in range(4):
            with m.push(0,0,0,i*math.pi/2): m.window(0,1.75,1.35,1.25,1.65,cols=3,rows=3)
        m.box(-1.65,1.65,3.9,4.12,-1.65,1.65,PLAIN,W); m.lathe([(1.75,4.12),(1.62,4.35),(1.05,4.95),(.62,5.75),(.30,6.3),(.10,6.5),(.0,6.52)],METAL,'#5f9a86',seg=8,smooth=False,a0=math.pi/8,a1=math.pi/8+2*math.pi); m.rod((0,6.4,0),(0,8.0,0),.035,METAL,'#3a3f42',6); m.rod((-.55,7.6,0),(.6,7.6,0),.03,METAL,'#d9b24a',6); m.tri((.6,7.48,0),(.95,7.6,0),(.6,7.72,0),METAL,'#d9b24a'); m.tri((.6,7.72,0),(.95,7.6,0),(.6,7.48,0),METAL,'#d9b24a'); m.ball((0,7.95,0),.08,METAL,'#d9b24a',8,6); m.shade(0,0,1.4,1.4,4.9)
    # flagstone terrace, wall, tables
    m.quad((-16,.06,19),(16,.06,19),(16,.06,10.9),(-16,.06,10.9),STONE,'#c6bba6'); m.box(-16.2,16.2,-3,.06,18.9,19.2,STONE,st,skip='tb')
    for a,b in((-16.3,-3.2),(3.2,16.3)): m.box(a,b,-3,.62,19.0,19.4,STONE,st,skip='b'); m.box(a-.06,b+.06,.62,.72,18.94,19.46,STONE,'#cfc5b2')
    for sx in(-1,1): m.box(sx*16.15-.2,sx*16.15+.2,-3,.62,10.9,19.2,STONE,st,skip='b'); m.box(sx*16.15-.26,sx*16.15+.26,.62,.72,10.9,19.3,STONE,'#cfc5b2')
    for i,(x,z) in enumerate(((-13,14),(-9.2,16.4),(-5.6,13.6),(5.6,13.6),(9.2,16.4),(13,14))): umbrella(m,x,z,.06,('#e8742a','#fbf6e6') if i%2 else('#0f5a40','#fbf6e6'))
    for x in(-3.0,3.0): planter(m,x,19.2,.72)
    for x in(-4.9,4.9): planter(m,x,10.4,.06,.42)
    for x in(-20,20): flagpole(m,x,14.5,0,10.)
    m.box(-4.2,4.2,-3,.02,19.2,20.4,STONE,'#c6bba6',skip='b'); m.floor(-25.4,25.4,-5.2,9.5); m.floor(-16.3,16.3,9,19.4); m.floor(-4.3,4.3,19,20.5); return m

def merlons(m,x0,x1,z,y,t=.45,w=.9,h=.85,axis='x',col='#b5ab9a'):
    n=max(2,int(round((x1-x0)/(w*1.75)))); g=(x1-x0)/(n-.43)
    for i in range(n): a=x0+g*i; (m.box(a,a+g*.57,y,y+h,z-t/2,z+t/2,STONE,col,skip='b') if axis=='x' else m.box(z-t/2,z+t/2,y,y+h,a,a+g*.57,STONE,col,skip='b'))
def rtower(m,x,z,r,h,roof=None,col='#b5ab9a',y0=-4.,slits=3,seg=20):
    """round tower, either battlemented or with a pointed roof"""
    with m.push(x,0,z):
        m.lathe([(r*1.10,y0),(r*1.06,1.2),(r,1.6),(r,h),(r*1.14,h+.5),(r*1.14,h+1.1)],STONE,col,seg=seg); m.lathe([(r*1.14,h+1.1),(r*.86,h+1.1),(r*.86,h+.35),(.01,h+.35)],STONE,'#a09685',seg=seg)
        for i in range(int(seg/2)):
            a=2*math.pi*i/(seg/2); m.push(0,0,0,a); m.box(-.34,.34,h+1.1,h+1.9,r*.86,r*1.14,STONE,col,skip='b'); m.pop()
        for k in range(slits):
            for a in(-.9,0,.9): m.push(0,0,0,a+k*.35); m.box(-.11,.11,2.6+k*(h-4)/max(1,slits),3.9+k*(h-4)/max(1,slits),r*.96,r*1.012,PLAIN,'#15181a',skip='n'); m.pop()
        if roof: m.lathe([(r*1.22,h+1.0),(r*.62,h+1.0+r*1.55),(.02,h+1.0+r*3.1)],SHINGLE,roof,seg=seg); m.rod((0,h+1+r*3.0,0),(0,h+1+r*3.0+2.2,0),.05,METAL,'#3a3f42',6); m.flag(0,h+1+r*3.0+2.1,0,1.6)
        m.shade(0,0,r,r,h+1.5+(r*1.6 if roof else 0))
def castle():
    """The Moat: gatehouse, curtain wall, corner towers and a keep. front +z"""
    m=Model(.9); c='#b8ae9d'; d='#a89e8d'
    for sx in(-1,1): a,b=(4.6,17) if sx>0 else(-17,-4.6); m.box(a,b,-4,7.2,-.9,.9,STONE,c,skip='b'); merlons(m,a+.2,b-.2,.68,7.2); m.box(a,b,6.6,7.2,.9,1.15,STONE,d,skip='n'); m.shade((a+b)/2,0,(b-a)/2,.9,7.6); [m.box(q-.11,q+.11,3.2,4.8,.85,.93,PLAIN,'#15181a',skip='n') for q in np.linspace(a+2.2,b-2.6,4)]
    for sx in(-1,1): rtower(m,sx*18.5,0,2.9,10.5,'#3b4a6b',c,slits=3); rtower(m,sx*3.9,1.0,2.0,9.6,None,c,slits=3,seg=16); m.box(sx*18.5-.8,sx*18.5+.8,-4,6.6,-20,-1,STONE,c,skip='b'); merlons(m,-19.5,-2.5,sx*18.5,6.6,axis='z'); rtower(m,sx*18.5,-20.5,2.5,9.,None,c,slits=2,seg=16); m.shade(sx*18.5,-10.5,.8,9.5,7.)
    m.box(-2.6,2.6,4.3,9.2,-1.6,1.9,STONE,c,skip='b'); merlons(m,-2.4,2.4,1.7,9.2); m.box(-2.6,-1.75,-4,4.3,-1.6,1.9,STONE,c,skip='tb'); m.box(1.75,2.6,-4,4.3,-1.6,1.9,STONE,c,skip='tb'); m.shade(0,0,2.6,1.9,9.6); m.box(-1.75,1.75,0,4.3,-.6,-.5,WOOD,'#3a2416',skip='b')
    for i in range(8):                                                # the arch over the gate
        a,b=math.pi*i/8,math.pi*(i+1)/8; p=lambda t,r,z:(-math.cos(t)*r,2.55+math.sin(t)*r,z); m.quad(p(b,1.75,1.92),p(a,1.75,1.92),p(a,2.15,1.92),p(b,2.15,1.92),STONE,'#d0c7b5'); m.quad(p(a,1.75,1.92),p(b,1.75,1.92),p(b,1.75,-.5),p(a,1.75,-.5),STONE,d); m.quad(p(b,1.75,1.9),p(b,1.75,1.9)[:1]+(4.3,1.9),p(a,1.75,1.9)[:1]+(4.3,1.9),p(a,1.75,1.9),STONE,c)
    for x in np.linspace(-1.5,1.5,6): m.rod((x,.0,.9),(x,4.1,.9),.055,METAL,'#2b2e30',6)
    for y in(1.0,2.0,3.0): m.rod((-1.7,y,.9),(1.7,y,.9),.05,METAL,'#2b2e30',6)
    m.box(-1.9,1.9,.08,.34,1.9,14.5,WOOD,'#7a5836'); [m.rod((sx*1.8,5.2,2.1),(sx*1.8,.40,9.0),.05,METAL,'#3a3f42',6) for sx in(-1,1)]; [m.box(sx*1.9-.08,sx*1.9+.08,.34,.54,1.9,14.5,WOOD,'#5f4329',skip='b') for sx in(-1,1)]; m.quad((-1.9,.0,15.7),(1.9,.0,15.7),(1.9,.34,14.5),(-1.9,.34,14.5),WOOD,'#7a5836'); [m.box(sx*1.5-.2,sx*1.5+.2,-4,-.2,zz-.2,zz+.2,WOOD,'#4f3a26',skip='tb') for sx in(-1,1) for zz in(6,10,14)]
    [m.spot(x,7.2,-.15,0) for x in(-13.4,-8.1,7.3,12.2)]
    with m.push(0,0,-12):                                             # the keep
        m.box(-6,6,-4,14.5,-5,5,STONE,c,skip='b'); m.box(-6.3,6.3,13.9,14.5,-5.3,5.3,STONE,d); merlons(m,-6,6,5.0,14.5); merlons(m,-6,6,-5.0,14.5); merlons(m,-5,5,6.0,14.5,axis='z'); merlons(m,-5,5,-6.0,14.5,axis='z'); m.shade(0,0,6,5,15); rtower(m,-5.2,-4.2,1.7,18.5,'#3b4a6b',c,slits=3,seg=14)
        for x in(-3.6,0,3.6):
            for y in(8.2,11.0): m.window(x,y,5.0,.9,1.5,cols=2,rows=2,trim='#d8d0bf',sill=False)
    m.floor(-2,2,1.5,15.9); m.floor(-20,20,-1.2,1.2); m.floor(-6.5,6.5,-17.5,-6.5); return m
def boulder(m,x,y,z,r,seed,col='#7d766b',sy=.7):
    rng=np.random.default_rng(seed); k=rng.normal(size=(6,3)); ph=rng.random(6)*6.28; P=[];N=[];S,RR=14,9
    for j in range(RR+1):
        t=math.pi*j/RR
        for i in range(S+1): a=2*math.pi*(i%S)/S; d=np.array([math.sin(t)*math.sin(a),math.cos(t),math.sin(t)*math.cos(a)]); q=1+.16*sum(math.sin(3*(d@k[u])+ph[u]) for u in range(6))/2; P.append(np.array([x,y,z])+d*[r*q,r*q*sy,r*q])
    w=S+1; F=[f for j in range(RR) for i in range(S) for f in((j*w+i,(j+1)*w+i,(j+1)*w+i+1),(j*w+i,(j+1)*w+i+1,j*w+i+1))]; V=np.array(P)
    for f in F:                                                       # flat faces read as broken rock
        n=np.cross(V[f[1]]-V[f[0]],V[f[2]]-V[f[0]])
        if np.linalg.norm(n)>1e-9: m.put(V[list(f)],[n]*3,[(0,1,2)],PLAIN,tuple(np.array(hexc(col))*(.86+.28*rng.random())))
def lighthouse():
    """white tower with red bands on a rock in the sea, keeper's cottage beside it. y 0 is the waterline"""
    m=Model(.8); rng=np.random.default_rng(4)
    for i in range(15): a=rng.random()*6.28; q=3+rng.random()*8; boulder(m,math.sin(a)*q*1.25,.1+rng.random()*.9,math.cos(a)*q,2.6+rng.random()*2.6,i+1,['#857d70','#756e63','#94897a'][i%3])
    boulder(m,0,1.0,0,9.5,40,'#8a8173',.34); y=3.7
    with m.push(0,y,0):
        m.lathe([(3.5,-1.5),(3.5,.5),(3.2,.7)],STONE,'#b4aa99',seg=24); R=lambda h:2.75-1.05*(h/17.)**.8; hs=[.7,3.6,7.2,10.8,14.4,17.2]; m.lathe([(R(h),h) for h in hs],PLAIN,W,seg=28,cols=['#f6f3ea','#c43a2c','#f6f3ea','#c43a2c','#f6f3ea']); m.lathe([(R(17.2),17.2),(2.35,17.6),(2.35,17.8),(.01,17.8)],PLAIN,'#2f3538',seg=28); [m.rod((math.sin(a)*2.25,17.8,math.cos(a)*2.25),(math.sin(a)*2.25,18.8,math.cos(a)*2.25),.03,METAL,'#2f3538',5) for a in np.linspace(0,6.283,17)[:-1]]
        for h in(18.3,18.8): [m.rod((math.sin(a)*2.25,h,math.cos(a)*2.25),(math.sin(b)*2.25,h,math.cos(b)*2.25),.028,METAL,'#2f3538',5) for a,b in zip(np.linspace(0,6.283,17),np.linspace(0,6.283,17)[1:])]
        m.lathe([(1.35,17.8),(1.35,18.5)],PLAIN,'#c43a2c',seg=16); m.lathe([(1.30,18.5),(1.30,20.4)],GLASS,'#31424a',seg=12,smooth=False); m.ball((0,19.4,0),.55,PLAIN,'#fff3c4',10,8); m.lathe([(1.65,20.35),(1.55,20.6),(.9,21.5),(.22,22.0),(.16,22.3),(.01,22.5)],METAL,'#b5382b',seg=16); m.rod((0,22.3,0),(0,23.6,0),.03,METAL,'#3a3f42',5)
        for h,a in((3.4,.3),(7.6,-.4),(11.6,.5)): m.window(math.sin(a)*(R(h)-.06),h,math.cos(a)*(R(h)-.06),.55,1.0,a,cols=2,rows=2)
        m.push(0,0,0,-.6); m.box(-.6,.6,.3,2.6,2.3,3.0,PLAIN,W,skip='nb'); m.box(-.45,.45,.3,2.35,3.0,3.04,WOOD,'#274b63',skip='n'); m.pop(); m.shade(0,0,2.5,2.5,17.5); m.shade(0,0,1.5,1.5,22)
        with m.push(-6.6,-.35,-1.0,.25): m.box(-3.1,3.1,-3,2.9,-2.2,2.2,SIDING,'#f6f3ea',skip='tb'); m.gable(-3.1,3.1,-2.2,2.2,2.9,1.9,SHINGLE,'#a5392d',SIDING,'#f6f3ea',over=.35); [m.window(x,.9,2.2,.95,1.2,shut='#274b63') for x in(-1.8,1.8)]; m.box(-.5,.5,0,2.1,2.2,2.26,WOOD,'#274b63',skip='nb'); chimney(m,1.8,-.3,3.6,5.7,.7,.6); m.window(3.1,.9,0,.95,1.2,math.pi/2); m.window(-3.1,.9,0,.95,1.2,-math.pi/2)
    m.spot(math.sin(.35)*1.85,21.5,math.cos(.35)*1.85,.35); return m
def clocktower():
    """Clock-In Corner: a brick works clock. The faces are pictures, so the hands can show the real time"""
    m=Model(.9); b='#9a4f38'; t='#d9cfbb'; h=21.
    m.box(-3.5,3.5,-4,1.3,-3.5,3.5,STONE,'#a89d8c',skip='b'); m.box(-3.0,3.0,1.3,h,-3.0,3.0,BRICK,b,skip='b')
    for sx in(-1,1):
        for sz in(-1,1): m.box(sx*3.0-.35,sx*3.0+.35,1.3,h,sz*3.0-.35,sz*3.0+.35,BRICK,'#8a4531',skip='b')
    for y in(7.2,13.2,h): m.box(-3.5,3.5,y,y+.45,-3.5,3.5,STONE,t)
    m.box(-2.9,2.9,h+.45,h+6.2,-2.9,2.9,BRICK,b,skip='b'); m.box(-3.4,3.4,h+6.2,h+6.7,-3.4,3.4,STONE,t); m.lathe([(4.9,h+6.7),(3.4,h+8.2),(1.5,h+12.4),(.05,h+15.)],METAL,'#5f9a86',seg=4,smooth=False,a0=math.pi/4,a1=math.pi/4+2*math.pi); m.rod((0,h+14.6,0),(0,h+17.2,0),.05,METAL,'#3a3f42',6); m.ball((0,h+15.4,0),.25,METAL,'#d9b24a',10,8); m.shade(0,0,3.3,3.3,h+7); m.shade(0,0,1.4,1.4,h+12)
    for i in range(4):
        with m.push(0,0,0,i*math.pi/2):
            m.quad((-2.1,h+1.25,2.96),(2.1,h+1.25,2.96),(2.1,h+5.45,2.96),(-2.1,h+5.45,2.96),PICTURE,'#ffffff',cell=2.2,uv=True); [m.box(a,b_,c,d,2.9,3.1,STONE,t,skip='n') for a,b_,c,d in((-2.35,2.35,h+5.45,h+5.75),(-2.35,2.35,h+.95,h+1.25),(-2.35,-2.1,h+1.25,h+5.45),(2.1,2.35,h+1.25,h+5.45))]
            for y in(3.2,9.0,15.2): [m.window(x,y,3.0,.95,2.4,cols=2,rows=3,trim=t) for x in(-1.2,1.2)]
    with m.push(7.4,0,0): m.box(-4,4,-4,4.6,-3.2,3.2,BRICK,b,skip='tb'); m.gable(-4,4,-3.2,3.2,4.6,2.6,SHINGLE,'#3f4549',BRICK,b); [m.window(x,1.5,3.2,1.5,2.0,cols=3,rows=3,trim=t) for x in(-2.2,0.4)]; m.box(1.9,3.3,0,2.9,3.2,3.26,WOOD,'#274b63',skip='nb'); [m.spot(x,0,z,a) for x,z,a in((2.55,4.3,math.pi),(1.9,5.1,2.6),(1.0,5.5,2.0),(.1,5.6,1.7))]
    m.floor(-3.6,3.6,-3.6,3.6); m.floor(3.4,11.5,-3.3,3.3); return m
def stand(w=26.,rows=9):
    """bleachers with a canvas back. people are added in the game. rows start at z=4 and climb toward -z"""
    m=Model(1.2); d=.82; rise=.40; zb=4-rows*d
    for i in range(rows):
        z=4-i*d; y=.55+i*rise; m.box(-w/2,w/2,y-.06,y,z-d,z-.02,WOOD,'#c9c4b8',skip='b' if i else ''); m.box(-w/2,w/2,y+.38,y+.44,z-d+.02,z-d+.34,METAL,'#dfe3e5'); [m.box(x-.03,x+.03,y,y+.38,z-d+.10,z-d+.16,METAL,'#9aa0a4',skip='tb',cell=5) for x in np.linspace(-w/2+.6,w/2-.6,9)]; m.quad((-w/2,y-rise if i else -3,z-.02),(w/2,y-rise if i else -3,z-.02),(w/2,y-.06,z-.02),(-w/2,y-.06,z-.02),PLAIN,'#0f4a35')
    H=.55+rows*rise+1.3; m.quad((w/2,-3,zb-.1),(-w/2,-3,zb-.1),(-w/2,H,zb-.1),(w/2,H,zb-.1),CLOTH,'#0f4a35'); m.quad((-w/2,H-1.2,zb-.06),(w/2,H-1.2,zb-.06),(w/2,H,zb-.06),(-w/2,H,zb-.06),CLOTH,'#f0ebda')
    for sx in(-1,1):
        x=sx*w/2; P=[(x,-3,4),(x,.55,4),(x,H-1.0,zb),(x,-3,zb)]; m.quad(*(P if sx<0 else P[::-1]),CLOTH,'#0f4a35'); m.rod((x,.55,4),(x,1.6,4),.04,METAL,'#dfe3e5',6); m.rod((x,1.55,4),(x,H-.1,zb),.04,METAL,'#dfe3e5',6); m.rod((x,0,zb),(x,H+2.2,zb),.06,METAL,'#dfe3e5',8); m.flag(x,H+2.1,zb,1.1)
    m.rod((-w/2,1.45,4.02),(w/2,1.45,4.02),.035,METAL,'#dfe3e5',6); [m.rod((x,.5,4.02),(x,1.45,4.02),.03,METAL,'#dfe3e5',5) for x in np.linspace(-w/2,w/2,12)]; m.quad((-w/2,.05,4.05),(w/2,.05,4.05),(w/2,.62,4.05),(-w/2,.62,4.05),CLOTH,'#e8742a'); m.shade(0,(4+zb)/2,w/2,(4-zb)/2*.35,H*.55); m.shade(0,zb+.5,w/2,.6,H); m.floor(-w/2-.1,w/2+.1,zb-.2,4.2); return m
def board():
    """leaderboard. the front is a picture drawn by the game"""
    m=Model(1.); m.box(-4.4,4.4,2.2,8.2,-.35,.25,PLAIN,'#0b3d2c',skip='f'); m.quad((-4.4,2.2,.25),(4.4,2.2,.25),(4.4,8.2,.25),(-4.4,8.2,.25),PICTURE,'#ffffff',cell=3,uv=True); [m.box(a,b,c,d,-.45,.42,WOOD,W) for a,b,c,d in((-4.7,4.7,8.2,8.5),(-4.7,4.7,1.9,2.2),(-4.7,-4.4,2.2,8.2),(4.4,4.7,2.2,8.2))]; [m.box(x-.2,x+.2,-3,2.0,-.2,.2,WOOD,W,skip='tb') for x in(-3.6,0,3.6)]; m.gable(-4.7,4.7,-.8,.8,8.5,.9,SHINGLE,'#3c4a45',PLAIN,W,over=.3,th=.1); m.shade(0,0,4.7,.4,9.); return m
def bridge(L=13.,w=2.6,rise=1.15):
    """old stone footbridge running along z. y 0 is the bank"""
    m=Model(.55); c='#b0a694'; n=18; top=lambda z:.10+rise*math.cos(math.pi*z/L)**1.0 if abs(z)<L/2 else .10; zs=np.linspace(-L/2-1.2,L/2+1.2,n+5); aw=L*.34; arch=lambda z:(-1.6+1.75*math.sqrt(max(0,1-(z/aw)**2))) if abs(z)<aw else -4.
    for a,b in zip(zs,zs[1:]): m.quad((-w/2,top(a),a),(-w/2,top(b),b),(w/2,top(b),b),(w/2,top(a),a),STONE,'#c2b8a5')
    zz=sorted(set(np.round(np.r_[zs,np.linspace(-aw,aw,25)],4)))
    for sx in(-1,1):
        for a,b in zip(zz,zz[1:]):
            X=sx*(w/2+.32); lo=lambda z,q:arch(z) if abs(z)<aw-1e-3 or(abs(q)<aw) else -4.; la,lb=(arch(a),arch(b)) if max(abs(a),abs(b))<=aw+1e-3 else(-4.,-4.); P=[(X,la,a),(X,lb,b),(X,top(b)+.62,b),(X,top(a)+.62,a)]; m.quad(*(P[::-1] if sx>0 else P),STONE,c); xi=sx*w/2; P=[(xi,top(a),a),(xi,top(b),b),(xi,top(b)+.62,b),(xi,top(a)+.62,a)]; m.quad(*(P if sx>0 else P[::-1]),STONE,c); a_,b_=sorted((xi-sx*.06,X+sx*.06)); m.quad((a_,top(a)+.70,a),(a_,top(b)+.70,b),(b_,top(b)+.70,b),(b_,top(a)+.70,a),STONE,'#cfc5b2'); P=[(X+sx*.06,top(a)+.60,a),(X+sx*.06,top(b)+.60,b),(X+sx*.06,top(b)+.70,b),(X+sx*.06,top(a)+.70,a)]; m.quad(*(P[::-1] if sx>0 else P),STONE,'#cfc5b2')
    A=np.linspace(-aw,aw,25)
    for a,b in zip(A,A[1:]): m.quad((w/2+.32,arch(a),a),(w/2+.32,arch(b),b),(-w/2-.32,arch(b),b),(-w/2-.32,arch(a),a),STONE,'#8f8676')
    for sx in(-1,1):
        for z in(-L/2-1.2,L/2+1.2): m.box(sx*(w/2+.16)-.36,sx*(w/2+.16)+.36,-3,1.15,z-.36,z+.36,STONE,c,skip='b'); m.ball((sx*(w/2+.16),1.38,z),.27,STONE,'#cfc5b2',10,8)
    m.shade(0,0,w/2+.3,L/2,.9); m.spot(.72,1.24,.5,1.35); return m
def picnic(m,x,z,ry=0):
    with m.push(x,0,z,ry): m.box(-.9,.9,.72,.77,-.38,.38,WOOD,'#a97c4f'); [m.box(-.9,.9,.42,.46,s_*.72-.13,s_*.72+.13,WOOD,'#a97c4f') for s_ in(-1,1)]; [m.rod((q,.72,s_*.15),(q,0,s_*.78),.035,WOOD,'#8a6238',5) for q in(-.65,.65) for s_ in(-1,1)]; [m.box(q-.03,q+.03,.38,.43,-.8,.8,WOOD,'#8a6238') for q in(-.65,.65)]; [m.spot(q,.02,s_*.72,math.pi if s_>0 else 0,1) for q in(-.46,.46) for s_ in(-1,1)]
def pavilion():
    """Break Room: a picnic shelter with a pop machine and a water cooler"""
    m=Model(.8); m.push(0,.07,0); m.box(-7,7,-3,.0,-4.5,4.5,STONE,'#c6bba6',skip='b'); wd='#8d6239'
    for x in(-6.2,-2.1,2.1,6.2):
        for z in(-3.8,3.8): m.box(x-.16,x+.16,0,3.0,z-.16,z+.16,WOOD,wd,skip='tb'); m.box(x-.28,x+.28,0,.7,z-.28,z+.28,STONE,'#a79b88',skip='b'); [m.rod((x+s_*.9,3.0,z),(x,2.2,z),.06,WOOD,wd,5) for s_ in(-1,1) if abs(x+s_*.9)<6.6]
    for z in(-3.8,3.8): m.box(-6.9,6.9,3.0,3.28,z-.14,z+.14,WOOD,wd)
    m.hip(-6.6,6.6,-4.1,4.1,3.3,2.9,SHINGLE,'#6b3f2c',over=.9,trim='#8d6239'); m.quad((-7.2,3.2,4.8),(-7.2,3.2,-4.8),(7.2,3.2,-4.8),(7.2,3.2,4.8),WOOD,'#a57a4e'); m.box(-1.2,1.2,5.6,6.5,-.7,.7,WOOD,'#8d6239',skip='b'); m.hip(-1.2,1.2,-.7,.7,6.5,.8,SHINGLE,'#6b3f2c',over=.35,trim='#8d6239')
    for x in(-4.2,0,4.2): picnic(m,x,.9)
    for x in(-2.2,2.2): picnic(m,x,-1.7,.1)
    with m.push(5.2,0,-3.2): m.box(-.55,.55,.06,2.0,-.45,.45,PLAIN,'#c92b2b'); m.quad((-.42,.72,.455),(.20,.72,.455),(.20,1.86,.455),(-.42,1.86,.455),GLASS,'#31424a'); [m.rod((q,1.02+.28*r_,.47),(q,1.16+.28*r_,.47),.05,PLAIN,['#e8742a','#3aa0d8','#f2f0e6','#4caf50'][(k+r_)%4],6) for k,q in enumerate((-.32,-.16,0.,.13)) for r_ in(0,1,2)]; m.quad((-.5,.25,.46),(.5,.25,.46),(.5,.6,.46),(-.5,.6,.46),PLAIN,'#f6f3ea')
    with m.push(-5.3,0,-3.3): m.box(-.18,.18,0,1.0,-.18,.18,PLAIN,'#f2f0e6'); m.lathe([(.01,1.0),(.10,1.02),(.17,1.14),(.17,1.46),(.01,1.5)],GLASS,'#7fb8d8',seg=12)
    m.spot(5.0,0,-2.0,math.pi); m.spot(-4.5,0,-2.7,-2.4); m.spot(-2.6,0,3.0,.3); m.floor(-7.1,7.1,-4.6,4.6); return m
def buggy():
    m=Model(.6); o='#f07a1e'; k='#1c1e20'
    for sx in(-1,1):
        for z,r in((1.25,.42),(-1.15,.52)): m.push(sx*.95,r,z); m.T=m.T@np.array([[0,1,0,0],[-1,0,0,0],[0,0,1,0],[0,0,0,1.]]); m.lathe([(r*.5,-.20),(r*.92,-.20),(r,-.13),(r,.13),(r*.92,.20),(r*.5,.20)],PLAIN,k,seg=18); m.lathe([(.01,.16*sx),(r*.5,.16*sx)][::1 if sx<0 else -1],METAL,'#c9ced4',seg=12); m.lathe([(.01,-.16*sx),(r*.5,-.16*sx)][::-1 if sx<0 else 1],METAL,'#c9ced4',seg=12); m.pop()
    m.box(-.55,.55,.42,.72,-1.3,1.5,PLAIN,o); m.quad((-.5,.72,1.5),(.5,.72,1.5),(.5,1.0,.5),(-.5,1.0,.5),PLAIN,o); m.quad((-.5,.72,1.5),(-.5,1.0,.5),(-.5,.72,.5),(-.5,.72,.5),PLAIN,o); m.quad((.5,.72,1.5),(.5,.72,.5),(.5,.72,.5),(.5,1.0,.5),PLAIN,o); m.box(-.5,.5,.72,.95,-1.3,-.9,PLAIN,k); [m.box(q-.2,q+.2,.72,1.25,-.5,-.38,PLAIN,k) for q in(-.27,.27)]
    for sx in(-1,1): R=lambda a,b:m.rod(a,b,.04,PLAIN,k,8); R((sx*.55,.7,.6),(sx*.5,1.75,.1)); R((sx*.5,1.75,.1),(sx*.5,1.75,-.7)); R((sx*.5,1.75,-.7),(sx*.55,.7,-1.25)); R((sx*.5,1.72,-.7),(sx*.55,.7,-.45)); m.ball((sx*.35,.92,1.35),.13,PLAIN,'#fbf6e0',10,8)
    for z in(.1,-.7): m.rod((-.5,1.75,z),(.5,1.75,z),.04,PLAIN,k,8)
    m.rod((-.35,1.83,.1),(.35,1.83,.1),.06,PLAIN,'#fbf6e0',8); m.rod((.45,.7,-1.2),(.45,2.9,-1.35),.014,PLAIN,k,5); m.quad((.45,2.55,-1.33),(.45,2.55,-1.83),(.45,2.88,-1.85),(.45,2.88,-1.35),CLOTH,'#ffd24a'); m.shade(0,0,.9,1.5,1.2); return m
def pillbox():
    """Bunker Mentality: a concrete bunker that has been told it is a golf course"""
    m=Model(.7); c='#a9a594'; m.lathe([(5.4,-3),(5.2,1.35)],PLAIN,c,seg=8,smooth=False,a0=math.pi/8,a1=math.pi/8+2*math.pi); m.lathe([(5.2,1.95),(5.25,2.6),(5.7,2.6),(5.7,2.95),(4.6,3.4),(.01,3.75)],PLAIN,c,seg=8,smooth=False,a0=math.pi/8,a1=math.pi/8+2*math.pi); m.lathe([(4.7,1.35),(4.7,1.95)],PLAIN,'#0c0e10',seg=8,smooth=False,a0=math.pi/8,a1=math.pi/8+2*math.pi); m.lathe([(5.2,1.35),(4.7,1.35)],PLAIN,c,seg=8,smooth=False,a0=math.pi/8,a1=math.pi/8+2*math.pi); m.lathe([(4.7,1.95),(5.2,1.95)],PLAIN,c,seg=8,smooth=False,a0=math.pi/8,a1=math.pi/8+2*math.pi); rng=np.random.default_rng(6)
    for i in range(8): a=math.pi/8+i*math.pi/4; m.push(0,0,0,a); m.box(-.2,.2,1.35,1.95,4.75,5.55,PLAIN,c,skip='tbn'); m.pop()
    for r_ in range(3):
        for i in range(20-r_): a=-1.15+2.3*(i+.5*(r_%2))/(20-r_); q=7.1-r_*.12; m.push(math.sin(a)*q,.14+r_*.25,math.cos(a)*q,a+rng.normal()*.05); m.T=m.T@np.diag([1.45,1,.9,1]); m.ball((0,0,0),.30,CLOTH,['#c2ae82','#b7a276','#cbb98e'][rng.integers(0,3)],10,6,.46); m.pop()
    m.rod((2.2,3.6,-1),(2.2,8.2,-1),.05,PLAIN,'#f5f5f0',8); m.flag(2.2,8.1,-1,1.3); m.rod((1.0,1.66,4.2),(1.0,1.9,7.6),.02,METAL,'#c9ced4',6); m.box(.88,1.06,1.82,1.94,7.5,7.66,METAL,'#c9ced4'); m.shade(0,0,5.0,5.0,3.1); m.floor(-5.4,5.4,-5.4,5.4,1.8); return m
def mill():
    """windmill body; the sails are their own model so they can turn"""
    m=Model(.8); m.lathe([(5.2,-4),(5.0,1.6)],STONE,'#a79b88',seg=8,smooth=False); m.lathe([(4.7,1.6),(3.1,12.6)],SIDING,'#e9e2d0',seg=8,smooth=False); m.lathe([(5.0,1.6),(4.7,1.6)],STONE,'#cfc5b2',seg=8,smooth=False); R=lambda y:4.7-1.6*(y-1.6)/11.
    m.lathe([(6.0,4.6),(6.0,4.75),(3.9,4.75)],WOOD,'#9a7148',seg=8,smooth=False); m.lathe([(3.9,4.6),(6.0,4.6)],WOOD,'#9a7148',seg=8,smooth=False)
    for i in range(16): a=2*math.pi*i/16; r_=5.85*(1 if i%2==0 else math.cos(math.pi/8)); p=(math.sin(a)*r_,4.75,math.cos(a)*r_); m.rod(p,(p[0],5.7,p[2]),.05,WOOD,W,5); b=2*math.pi*(i+1)/16; q=5.85*(1 if i%2 else math.cos(math.pi/8)); m.rod((p[0],5.65,p[2]),(math.sin(b)*q,5.65,math.cos(b)*q),.045,WOOD,W,5); i%2==0 and m.rod((math.sin(a)*4.2,2.9,math.cos(a)*4.2),(math.sin(a)*5.7,4.6,math.cos(a)*5.7),.07,WOOD,'#9a7148',5)
    for i,ys in((0,(1.7,6.2,9.4)),(1,(6.2,)),(2,(2.4,9.4)),(6,(2.4,9.4)),(7,(6.2,)),(4,(6.2,))):
        for y in ys:
            a=math.pi/8+i*math.pi/4; r_=R(y+.6)*math.cos(math.pi/8); w_=.95
            if i==0 and y<2: m.push(0,0,0,a); m.box(-.65,.65,1.6,3.9,r_-.3,r_+.12,WOOD,'#7a2f22',skip='nb'); m.pop()
            else: m.window(math.sin(a)*(r_+.05),y,math.cos(a)*(r_+.05),w_,1.25,a,cols=2,rows=2)
    m.lathe([(3.45,12.6),(3.5,13.0),(2.7,14.9),(1.2,16.1),(.02,16.5)],SHINGLE,'#5b4a3a',seg=16); m.rod((0,13.9,1.5),(0,14.2,4.6),.26,WOOD,'#5f4329',10); m.shade(0,0,3.8,3.8,11); m.shade(0,0,2.6,2.6,15); [m.spot(math.sin(a)*5.0,4.75,math.cos(a)*5.0,a) for a in(-.5,.75)]; m.floor(-5,5,-5,5,1.5); return m
def sails():
    m=Model(1.); m.lathe([(.01,-.3),(.34,-.3),(.34,.3),(.01,.3)],WOOD,'#5f4329',seg=10); m.T=np.eye(4)
    for i in range(4):
        a=i*math.pi/2; c,s_=math.cos(a),math.sin(a); p=lambda u,v,z=0:(c*u-s_*v,s_*u+c*v,z); m.rod(p(0,0),p(0,8.6),.12,WOOD,'#6b4a2c',6,.07)
        for u in(.35,.95,1.55): m.rod(p(u,1.5,.05+u*.12),p(u,8.4,.02+u*.05),.03,WOOD,'#8a6238',5)
        for v in np.arange(1.5,8.5,.69): m.rod(p(-.05,v),p(1.6,v,.16),.03,WOOD,'#8a6238',5)
        for k in range(4): v0,v1=1.6+k*1.72,1.6+(k+1)*1.72-.04; m.quad(p(.06,v0,.03),p(1.5,v0,.20),p(1.5,v1,.14),p(.06,v1,.02),CLOTH,'#f3ecd8',cell=2)
    return m
def boathouse():
    """Lakeside: a jetty with a red canoe and a little boathouse. z runs out over the water"""
    m=Model(.7); u=1.35; m.box(-3.4,3.4,-3,.1+u,-9.6,-3,STONE,'#a79b88',skip='b'); m.box(-3,3,.1+u,3.0+u,-9.2,-3.6,SIDING,'#9c3b2e',skip='tb')
    with m.push(0,0,-6.4,math.pi/2): m.gable(-2.8,2.8,-3,3,3.0+u,2.1,SHINGLE,'#474c50',SIDING,'#9c3b2e',over=.5)
    m.box(-1.1,1.1,.1+u,2.4+u,-3.6,-3.54,WOOD,W,skip='nb'); m.box(-.03,.03,.1+u,2.4+u,-3.56,-3.50,WOOD,'#9c3b2e',skip='nb'); [m.window(x,1.0+u,-3.6,.7,1.0) for x in(-2.1,2.1)]; m.window(3,1.1+u,-6.4,1.0,1.0,math.pi/2); m.window(-3,1.1+u,-6.4,1.0,1.0,-math.pi/2); m.quad((-1.1,.12,1.2),(1.1,.12,1.2),(1.1,.1+u,-3),(-1.1,.1+u,-3),WOOD,'#b08a5e')
    m.box(-1.1,1.1,.0,.12,1.2,9,WOOD,'#b08a5e'); m.box(-4.2,4.2,.0,.12,9,11.2,WOOD,'#b08a5e'); [m.rod((x,-3,z),(x,.55,z),.10,WOOD,'#7a5836',7) for z in(3,6,9.2) for x in(-1.1,1.1)]; [m.rod((x,-3,z),(x,.75,z),.10,WOOD,'#7a5836',7) for z in(9.2,11.1) for x in(-4.1,4.1)]
    def canoe(x,y,z,ry,col):
        with m.push(x,y,z,ry):
            n=12; S=lambda t:(math.sin(math.pi*t)**.55)
            for i in range(n):
                a,b=i/n,(i+1)/n; za,zb=-2.3+4.6*a,-2.3+4.6*b; wa,wb=.42*S(a),.42*S(b); ya,yb=.36+.20*(2*a-1)**4,.36+.20*(2*b-1)**4
                for sx in(-1,1): P=[(sx*wa,ya,za),(sx*wb,yb,zb),(sx*wb*.55,.02,zb),(sx*wa*.55,.02,za)]; m.quad(*(P if sx<0 else P[::-1]),PLAIN,col); m.quad(*[(q[0]*.93,q[1],q[2]) for q in(P[::-1] if sx<0 else P)],WOOD,'#c79a63')
                m.quad((-wa*.55,.04,za),(-wb*.55,.04,zb),(wb*.55,.04,zb),(wa*.55,.04,za),WOOD,'#b98d57')
            for q in(-1.0,1.0): m.box(-.36,.36,.26,.30,q-.1,q+.1,WOOD,'#c79a63')
    canoe(1.75,-.56,6.6,.05,'#c8332a'); canoe(-5.0,-.56,10.4,.2,'#2f6f9a'); canoe(-2.6,.13,10.1,1.57,'#e8a23a'); [m.rod((-2.6+i*.3,.12,8.95),(-2.5+i*.3,1.5,9.5),.02,WOOD,'#c79a63',5) for i in range(0)]; m.rod((3.4,.12,10.1),(3.4,2.6,10.1),.05,WOOD,W,6); m.ball((3.4,2.75,10.1),.16,PLAIN,'#fff3c4',8,6); m.shade(0,-6,3.2,2.9,3.9); m.shade(0,3,1.1,6,.3); m.spot(-3.7,.12,10.8,0); m.spot(.6,.12,10.5,.2); m.floor(-3.5,3.5,-9.7,-2.9); return m
def truck():
    """The Long Haul: a rig with BDB's name down the side"""
    m=Model(.9); k='#1c1e20'
    def wheel(x,z):
        m.push(x,.5,z); m.T=m.T@np.array([[0,1,0,0],[-1,0,0,0],[0,0,1,0],[0,0,0,1.]]); m.lathe([(.01,-.17),(.26,-.17),(.46,-.17),(.5,-.10),(.5,.10),(.46,.17),(.26,.17),(.01,.17)],PLAIN,k,seg=16,cols=['#c9ced4',k,k,k,k,k,'#c9ced4']); m.pop()
    m.box(-1.28,1.28,1.1,4.0,-8.4,4.6,PLAIN,'#f6f3ea')
    for sx in(-1,1): P=[(sx*1.29,1.35,4.3),(sx*1.29,1.35,-8.1),(sx*1.29,3.85,-8.1),(sx*1.29,3.85,4.3)]; m.quad(*(P if sx>0 else [P[1],P[0],P[3],P[2]]),PICTURE,'#ffffff',cell=3,uv=True); [wheel(sx*1.08,z) for z in(-7.2,-6.0,3.6,4.8,8.1)]; m.rod((sx*.95,1.0,5.5),(sx*.95,4.3,5.5),.09,METAL,'#dfe3e5',8); m.box(sx*1.02-.25,sx*1.02+.25,.45,.95,-3.5,1.5,METAL,'#aeb4b8')
    m.box(-.5,.5,.7,1.1,-8.2,8.4,PLAIN,k); m.box(-1.2,1.2,.75,3.1,5.3,7.3,PLAIN,'#e8742a'); m.box(-1.0,1.0,.75,1.95,7.3,8.9,PLAIN,'#e8742a'); m.quad((-1.05,2.05,7.33),(1.05,2.05,7.33),(1.02,2.95,7.30),(-1.02,2.95,7.30),GLASS,'#26343d'); [m.quad(*((sx*1.21,2.0,z) for z in(0,)),*[] ) if False else None for sx in(1,)]
    for sx in(-1,1): P=[(sx*1.21,2.0,7.1),(sx*1.21,2.0,6.1),(sx*1.21,2.9,6.1),(sx*1.21,2.9,7.05)]; m.quad(*(P if sx>0 else [P[1],P[0],P[3],P[2]]),GLASS,'#26343d'); m.ball((sx*.72,1.2,8.92),.16,GLASS,'#dfe8ee',8,6); m.box(sx*1.05-.28,sx*1.05+.28,.75,1.15,7.5,8.75,PLAIN,'#e8742a')
    m.quad((-.55,.95,8.92),(.55,.95,8.92),(.55,1.85,8.92),(-.55,1.85,8.92),METAL,'#dfe3e5'); m.box(-1.1,1.1,.45,.75,8.8,9.1,METAL,'#dfe3e5'); m.box(-1.1,1.1,3.1,3.9,5.3,6.6,PLAIN,'#e8742a'); m.shade(0,-2,1.3,6.5,4.); m.shade(0,7,1.2,1.9,3.); m.spot(2.0,0,6.3,1.2); m.spot(-2.0,0,6.3,-1.2); return m
def lookout():
    """Pine Alley: a fire tower over the trees"""
    m=Model(1.); h=23.; wd='#8a6a48'; B,T=3.6,1.9
    lev=np.linspace(-3,h,6); R=lambda y:B+(T-B)*(y+3)/(h+3)
    for sx in(-1,1):
        for sz in(-1,1): m.rod((sx*R(-3),-3,sz*R(-3)),(sx*R(h),h,sz*R(h)),.17,WOOD,wd,8,.13)
    for a,b in zip(lev,lev[1:]):
        for i in range(4):
            c,s_=[(1,0),(0,1),(-1,0),(0,-1)][i]; q=lambda u,y:(c*R(y)-s_*u*R(y),y,s_*R(y)+c*u*R(y)); m.rod(q(-1,a),q(1,b),.06,WOOD,wd,5); m.rod(q(1,a),q(-1,b),.06,WOOD,wd,5); m.rod(q(-1,b),q(1,b),.08,WOOD,wd,5)
    m.box(-3.1,3.1,h,h+.2,-3.1,3.1,WOOD,'#a07a50'); railing(m,-3.0,3.0,3.0,h+.2,1.05,.35,col=wd); railing(m,-3.0,3.0,-3.0,h+.2,1.05,.35,col=wd); railing(m,-3.0,3.0,3.0,h+.2,1.05,.35,'z',wd); railing(m,-3.0,3.0,-3.0,h+.2,1.05,.35,'z',wd)
    m.box(-2.1,2.1,h+.2,h+1.3,-2.1,2.1,SIDING,'#5d6f4e',skip='b')
    for i in range(4):
        with m.push(0,h+1.3,0,i*math.pi/2): m.quad((-1.95,0,2.06),(1.95,0,2.06),(1.95,1.25,2.06),(-1.95,1.25,2.06),GLASS,'#26343d'); [m.box(x-.05,x+.05,0,1.3,2.02,2.14,WOOD,W,skip='n') for x in(-2.05,-.68,.68,2.05)]
    m.hip(-2.1,2.1,-2.1,2.1,h+2.6,1.7,SHINGLE,'#5b2f24',over=.8,trim='#8a6a48'); m.rod((0,h+4,0),(0,h+6.5,0),.03,METAL,'#3a3f42',5); m.shade(0,0,2.9,2.9,h); [m.shade(sx*2.6,sz*2.6,.16,.16,h*.9) for sx in(-1,1) for sz in(-1,1)]; [m.spot(x,h+.2,2.6,0) for x in(-1.3,.9)]; return m
def hoop():
    """Two Point Oh: regulation rim, irregular size"""
    m=Model(.9); k='#23282c'; m.box(-1.6,1.6,-3,.5,-4.6,-1.6,STONE,'#a79b88',skip='b'); m.rod((0,.4,-3.1),(0,9.2,-3.1),.42,METAL,'#3d5a80',14,.36); m.rod((0,9.0,-3.1),(0,11.6,-.35),.34,METAL,'#3d5a80',12,.28); m.rod((0,7.2,-3.1),(0,10.0,-.4),.14,METAL,'#3d5a80',8)
    m.box(-5.4,5.4,9.0,15.4,-.35,-.02,PLAIN,'#f6f3ea',skip='f'); m.quad((-5.4,9.0,-.02),(5.4,9.0,-.02),(5.4,15.4,-.02),(-5.4,15.4,-.02),PICTURE,'#ffffff',cell=3,uv=True); [m.box(a,b,c,d,-.42,.06,PLAIN,k) for a,b,c,d in((-5.6,5.6,15.4,15.62),(-5.6,5.6,8.78,9.0),(-5.6,-5.4,9.0,15.4),(5.4,5.6,9.0,15.4))]
    y=10.3; r=2.05; zc=.35+r; A=np.linspace(0,2*math.pi,33); [m.rod((math.sin(a)*r,y,zc+math.cos(a)*r),(math.sin(b)*r,y,zc+math.cos(b)*r),.10,PLAIN,'#ee5a1c',8) for a,b in zip(A,A[1:])]; m.box(-.55,.55,y-.35,y+.12,.0,.40,PLAIN,'#ee5a1c')
    N=12
    for lv in range(5):
        f0,f1=1-.44*(lv/5)**.8,1-.44*((lv+1)/5)**.8; y0,y1=y-lv*.62,y-(lv+1)*.62
        for i in range(N):
            a=2*math.pi*(i+.5*(lv%2))/N; p=(math.sin(a)*r*f0,y0,zc+math.cos(a)*r*f0)
            for s_ in(-.5,.5): b=a+s_*2*math.pi/N; m.rod(p,(math.sin(b)*r*f1,y1,zc+math.cos(b)*r*f1),.035,CLOTH,'#fbf9f2',5)
    m.shade(0,-.2,5.4,.3,15.4); m.shade(0,-3.1,.4,.4,9.); m.spot(-2.3,0,3.6,math.pi-.5); m.spot(1.7,0,4.4,math.pi+.3); m.spot(3.0,0,2.9,math.pi+.9); m.floor(-1.7,1.7,-4.7,-1.5); return m
def cabanas():
    """Palm Run: beach huts in a row"""
    m=Model(.7); cols=['#e8643c','#3aa6b9','#f2c14e','#5fb37a','#e07aa0']
    for i,c in enumerate(cols):
        with m.push((i-2)*4.1,0,0): 
            m.box(-1.6,1.6,-3,.35,-1.9,2.6,WOOD,'#b59c7a',skip='b'); m.box(-1.4,1.4,.35,2.7,-1.7,1.4,SIDING,c,skip='tb')
            with m.push(0,0,-.15,math.pi/2): m.gable(-2.1,1.9,-1.4,1.4,2.7,1.5,SHINGLE,'#f3eddd',SIDING,c,over=.28,th=.1)
            m.box(-.48,.48,.35,2.35,1.4,1.46,WOOD,W,skip='nb'); m.window(0,2.95,1.4,.55,.6,cols=2,rows=1); [m.box(s_*.95-.14,s_*.95+.14,.9,2.1,1.4,1.45,WOOD,W,skip='n') for s_ in(-1,1)]; [m.rod((s_*1.35,.35,2.45),(s_*1.35,2.65,2.45),.06,WOOD,W,6) for s_ in(-1,1)]
    for x in(-6.2,-2.1,2.1,6.2): umbrella(m,x,5.2,0,('#f6f3ea',cols[int(x)%5]),1.5,2.4)
    m.floor(-10.1,10.1,-2,2.7); return m
def sandcastle():
    """Sand Trap Hill: somebody had time on their hands. Bucket and spade left where they fell"""
    m=Model(.75); S,D,L='#e2c68c','#cfae72','#ecd6a4'; X=np.array([[1,0,0,0],[0,0,-1,0],[0,1,0,0],[0,0,0,1.]])
    def tip(ax,a): c,q=math.cos(a),math.sin(a); m.T=m.T@(np.array([[1,0,0,0],[0,c,-q,0],[0,q,c,0],[0,0,0,1.]]) if ax=='x' else np.array([[c,-q,0,0],[q,c,0,0],[0,0,1,0],[0,0,0,1.]]))
    m.lathe([(12.6,-1.2),(11.4,.05),(10.2,.45),(8.9,.95),(8.3,1.15),(.01,1.25)],PLAIN,D,seg=40)
    def teeth(r,y,n=7,h=.62): [(m.push(math.sin(a)*(r-.22),y,math.cos(a)*(r-.22),a),m.box(-.36,.36,-.02,h,-.24,.24,PLAIN,L,skip='b'),m.pop()) for a in np.linspace(0,2*math.pi,n+1)[:-1]]
    def turned(x,z,y,r,h,n=7):                                        # what comes out of a bucket
        with m.push(x,y,z): m.lathe([(r*1.02,-.3),(r,.05),(r*.985,.35),(r*.96,.42),(r*.80,h),(r*.78,h),(.01,h)],PLAIN,S,seg=28,cols=[D,D,S,S,L,L]); teeth(r*.80,h,n); m.shade(0,0,r*.8,r*.8,h)
    for x,z in((-5.2,-3.6),(5.2,-3.6),(-5.2,3.6),(5.2,3.6)): turned(x,z,1.1,1.75,4.0)
    for a,b in(((-5.2,3.6),(5.2,3.6)),((-5.2,-3.6),(5.2,-3.6)),((-5.2,-3.6),(-5.2,3.6)),((5.2,-3.6),(5.2,3.6))):
        (x0,z0),(x1,z1)=a,b; m.box(min(x0,x1)-(.5 if x0==x1 else 0),max(x0,x1)+(.5 if x0==x1 else 0),.9,3.5,min(z0,z1)-(.5 if z0==z1 else 0),max(z0,z1)+(.5 if z0==z1 else 0),PLAIN,S,skip='b')
        for t in np.linspace(.2,.8,7): x,z=x0+(x1-x0)*t,z0+(z1-z0)*t; m.box(x-.30,x+.30,3.48,4.05,z-.30,z+.30,PLAIN,L,skip='b')
    turned(0,-.6,1.1,3.0,5.2,10); turned(0,-.6,6.3,1.7,3.1,7); m.rod((0,9.2,-.6),(0,12.6,-.6),.07,WOOD,'#e9dcc0',6); m.flag(0,12.5,-.6,2.3)
    with m.push(0,1.1,4.12): m.lathe([(1.0,0),(1.0,1.15),(.8,1.75),(.45,2.1),(.01,2.2)],PLAIN,'#6f5630',seg=14,a0=-1.35,a1=1.35)      # the gate
    for x in(-2.9,2.9):
        for k in range(3): m.ball((x+.5*(k-1),2.2,4.12),.20,PLAIN,['#f6efe2','#e9a48c','#f6efe2'][k],8,6,.9)                  # shells pressed into the wall
    for a,y in((.5,3.4),(-.45,4.6),(0,7.7)): r=2.72 if y<6 else 1.48; m.ball((math.sin(a)*r,y,-.6+math.cos(a)*r),.30,PLAIN,'#7a5f36',8,6)
    with m.push(-10.6,2.15,4.9,-.7):                                  # the bucket, on its side
        tip('x',1.38); m.lathe([(.01,-2.3),(1.75,-2.3),(1.80,-2.15),(2.36,2.1),(2.56,2.1),(2.56,2.42),(2.30,2.42),(2.26,2.1),(1.70,-2.05),(.01,-2.05)],PLAIN,'#d8392c',seg=30,cols=['#b52d22','#d8392c','#e04a36','#f4efe2','#f4efe2','#f4efe2','#b52d22','#a8281e','#a8281e'])
        A=np.linspace(-math.pi/2,math.pi/2,15); [m.rod((math.sin(a)*2.5,2.25+math.cos(a)*.35,math.cos(a)*2.6),(math.sin(b)*2.5,2.25+math.cos(b)*.35,math.cos(b)*2.6),.09,PLAIN,'#f4efe2',6) for a,b in zip(A,A[1:])]; m.shade(0,0,1.9,1.9,2.)
    with m.push(10.2,-.4,3.6,.5):                                     # the spade, left standing
        tip('z',-.20); tip('x',-.12); B='#2f7fc2'; m.rod((0,2.6,0),(0,8.4,0),.24,PLAIN,'#f2c14e',10); m.rod((-1.0,8.5,0),(1.0,8.5,0),.25,PLAIN,B,10); [m.rod((q*.95,8.5,0),(0,7.5,0),.18,PLAIN,B,8) for q in(-1,1)]; n=8
        for i in range(n):                                            # curved blade
            a,b=-1+2*i/n,-1+2*(i+1)/n; f=lambda u:(u*1.35,.34*u*u); (xa,za),(xb,zb)=f(a),f(b); lo=lambda u:-1.3+.9*abs(u)**2.4; hi=lambda u:3.1-.35*abs(u)**3
            m.quad((xa,lo(a),za+.10),(xb,lo(b),zb+.10),(xb,hi(b),zb+.10),(xa,hi(a),za+.10),PLAIN,B); m.quad((xb,lo(b),zb-.06),(xa,lo(a),za-.06),(xa,hi(a),za-.06),(xb,hi(b),zb-.06),PLAIN,B); m.quad((xa,hi(a),za+.10),(xb,hi(b),zb+.10),(xb,hi(b),zb-.06),(xa,hi(a),za-.06),PLAIN,'#4a96d6')
        m.shade(0,0,1.2,.25,3.)
    m.shade(0,0,5.6,4.0,4.4); m.spot(1.7,.72,9.5,math.pi+.2); m.spot(2.9,.70,9.5,math.pi+.4); m.floor(-11.4,11.4,-11.4,11.4,3.4); return m
def balloon(stripes,face=False,gores=24):
    """hot air balloon. y 0 is the bottom of the basket"""
    m=Model(3.); prof=[(.95,5.2),(2.6,7.0),(4.6,9.6),(6.3,12.6),(7.1,15.4),(7.0,18.0),(5.9,20.4),(3.9,22.2),(1.8,23.1),(.02,23.35)]; A=np.linspace(0,2*math.pi,gores+1)
    for b,(p,q) in enumerate(zip(prof,prof[1:])):
        d=np.array(q)-p; L=np.hypot(*d); nr=np.array([d[1],-d[0]])/L
        for i in range(gores):
            P=[];N=[]
            for a,(r,y) in((A[i],p),(A[i+1],p),(A[i+1],q),(A[i],q)): P.append((math.sin(a)*r,y,math.cos(a)*r)); N.append((math.sin(a)*nr[0],nr[1],math.cos(a)*nr[0]))
            mid=.5*(p[1]+q[1]); c=stripes[(i//2+(1 if mid>18.5 else 0))%len(stripes)] if not(11<mid<14.5) else stripes[(i//2+1)%len(stripes)]; m.put(P,N,[(0,1,2),(0,2,3)],CLOTH,c)
    if face:
        for s_ in(0,math.pi):                                         # the picture wraps the widest part, front and back
            n=10; rows=[(6.05,12.2),(6.62,13.6),(6.98,14.9),(7.13,16.2),(7.08,17.6),(6.78,18.8)]
            for (r0,y0),(r1,y1) in zip(rows,rows[1:]):
                for i in range(n): a,b=[s_+(-.46+.92*(i+k)/n) for k in(0,1)]; v=lambda y:(y-12.2)/6.6; P=[(math.sin(t)*r_*1.012,y,math.cos(t)*r_*1.012) for t,r_,y in((a,r0,y0),(b,r0,y0),(b,r1,y1),(a,r1,y1))]; m.put(P,[(math.sin(t),.1,math.cos(t)) for t in(a,b,b,a)],[(0,1,2),(0,2,3)],PICTURE,'#ffffff',[(i/n,v(y0)),((i+1)/n,v(y0)),((i+1)/n,v(y1)),(i/n,v(y1))])
    m.box(-.62,.62,0,1.05,-.62,.62,WOOD,'#a5713c'); m.box(-.68,.68,1.0,1.12,-.68,.68,WOOD,'#6b4526'); [m.rod((sx*.58,1.1,sz*.58),(sx*.7,5.3,sz*.7),.03,PLAIN,'#3a3f42',4) for sx in(-1,1) for sz in(-1,1)]; m.rod((-.3,2.6,0),(.3,2.6,0),.12,METAL,'#c9ced4',8)
    for i,(c,h) in enumerate((('#2b4a7a','#e0a982'),('#c8332a','#8a5a3c'))): x=-.25+.5*i; m.rod((x,.5,0),(x,1.45,0),.16,PLAIN,c,8,.14); m.ball((x,1.66,0),.13,PLAIN,h,8,6)
    return m
def sailboat(col='#f6f3ea',hull='#274b63'):
    m=Model(1.2); n=12
    for i in range(n):
        a,b=i/n,(i+1)/n; z=lambda t:-4.2+9.2*t; w=lambda t:1.35*min(1,(1-t)*2.6)**.6*(.8+.2*min(1,t*5)); y=lambda t:.95+.35*t*t
        for sx in(-1,1): P=[(sx*w(a),y(a),z(a)),(sx*w(b),y(b),z(b)),(sx*w(b)*.5,-.4,z(b)),(sx*w(a)*.5,-.4,z(a))]; m.quad(*(P if sx<0 else P[::-1]),PLAIN,hull); P=[(sx*w(a)*1.01,y(a)-.16,z(a)),(sx*w(b)*1.01,y(b)-.16,z(b)),(sx*w(b)*1.0,y(b),z(b)),(sx*w(a)*1.0,y(a),z(a))]; m.quad(*(P[::-1] if sx<0 else P),PLAIN,'#f6f3ea')
        m.quad((-w(a),y(a),z(a)),(w(a),y(a),z(a)),(w(b),y(b),z(b)),(-w(b),y(b),z(b)),WOOD,'#c9a06a')
    m.quad((1.28,.95,-4.2),(-1.28,.95,-4.2),(-.6,-.4,-4.2),(.6,-.4,-4.2),PLAIN,hull); m.box(-.7,.7,1.0,1.55,-1.6,1.6,PLAIN,'#f6f3ea',skip='b'); m.rod((0,1,.7),(0,13.2,.7),.08,PLAIN,'#e9e4d6',8,.05); m.rod((0,2.1,.7),(0,2.1,-3.9),.06,PLAIN,'#e9e4d6',6); K=8
    for i in range(K):                                                # bellied mainsail and jib
        a,b=i/K,(i+1)/K; S=lambda t,u:(math.sin(math.pi*u)*.55*(1-t)**.5,2.3+10.4*t,.62-(4.3*(1-t)**.9)*u); J=lambda t,u:(math.sin(math.pi*u)*.45*(1-t)**.5,1.7+9.2*t,4.6-3.7*t-(3.6*(1-t))*u*.98)
        for F,c in((S,col),(J,'#fbf9f2')):
            for k in range(4): u,v=k/4,(k+1)/4; m.quad(F(a,u),F(a,v),F(b,v),F(b,u),CLOTH,c,cell=9)
    return m
# name: (builder, the way it will face, how thoroughly to light it)
MODELS={'clubhouse':(clubhouse,math.pi),'castle':(castle,math.pi),'lighthouse':(lighthouse,math.pi),'clocktower':(clocktower,math.pi),'standl':(stand,math.pi-.62),'standr':(stand,math.pi+.62),'board':(board,math.pi),'bridge':(bridge,math.pi),'pavilion':(pavilion,math.pi),'buggy':(buggy,math.pi+.9),'pillbox':(pillbox,math.pi),'mill':(mill,math.pi),'sails':(sails,math.pi),'boathouse':(boathouse,math.pi),'truck':(truck,math.pi/2),'lookout':(lookout,math.pi),'hoop':(hoop,math.pi),'cabanas':(cabanas,math.pi),'sandcastle':(sandcastle,math.pi),
 'balloon1':(lambda:balloon(['#e8742a','#fbf6e6'],True),math.pi),'balloon2':(lambda:balloon(['#c8332a','#f2c14e','#2b6f9a','#fbf6e6']),math.pi),'balloon3':(lambda:balloon(['#0f5a40','#fbf6e6','#f2c14e','#fbf6e6']),math.pi),'sailboat':(sailboat,1.2)}
if __name__=='__main__':
    for nm in sys.argv[1:] or list(MODELS): f,ry=MODELS[nm]; m=f(); bake(m,ry,ground=not nm.startswith(('balloon','sails','sailboat')),free=nm.startswith(('balloon','sails'))); pack({nm:m},f'/home/claude/bdb/golf/assets/mark-{nm}.gz')
