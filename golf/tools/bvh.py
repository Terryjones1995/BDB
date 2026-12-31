"""BVH motion files: load, and forward kinematics"""
import numpy as np
class J: pass
def load(path):
    L=open(path).read().split('\n'); js=[]; st=[]; i=0; end=False; ch=0
    while not L[i].strip().startswith('MOTION'):
        t=L[i].split()
        if t:
            if t[0] in('ROOT','JOINT'): j=J(); j.name=t[1]; j.par=st[-1] if st else -1; js.append(j); st.append(len(js)-1)
            elif t[0]=='End': end=True
            elif t[0]=='OFFSET' and not end: js[st[-1]].offset=np.array([float(x) for x in t[1:4]])
            elif t[0]=='CHANNELS': js[st[-1]].ch=t[2:]; js[st[-1]].at=ch; ch+=int(t[1])
            elif t[0]=='}':
                if end: end=False
                else: st.pop()
        i+=1
    n=int(L[i+1].split()[1]); dt=float(L[i+2].split()[2]); D=np.array([[float(x) for x in l.split()] for l in L[i+3:i+3+n] if l.strip()]); return js,dt,D
def rot(ax,a):
    c,s=np.cos(a),np.sin(a); o,z=np.ones_like(a),np.zeros_like(a); M={'X':[o,z,z,z,c,-s,z,s,c],'Y':[c,z,s,z,o,z,-s,z,c],'Z':[c,-s,z,s,c,z,z,z,o]}[ax]; return np.stack(M,-1).reshape(a.shape+(3,3))
def fk(js,D):
    T=len(D); P=np.zeros((T,len(js),3)); R=np.zeros((T,len(js),3,3))
    for k,j in enumerate(js):
        m=np.repeat(np.eye(3)[None],T,0); t=np.repeat(j.offset[None],T,0).copy()
        for q,c in enumerate(j.ch):
            x=D[:,j.at+q]
            if c.endswith('position'): t[:,'XYZ'.index(c[0])]=x+(j.offset['XYZ'.index(c[0])] if j.par>=0 else 0)
            else: m=m@rot(c[0],np.radians(x))
        if j.par<0: P[:,k]=t; R[:,k]=m
        else: P[:,k]=P[:,j.par]+np.einsum('tij,tj->ti',R[:,j.par],t); R[:,k]=R[:,j.par]@m
    return P,R
