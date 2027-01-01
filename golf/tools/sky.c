// offline sky painter, second version.
// air: Rayleigh, Mie and ozone with a second-bounce term. clouds: cumulus built from heaps of spheres into voxel grids, eroded with noise,
// lit through the grid with several orders of scattering. land: eroded mountains or rolling woods, far off in the haze.
// output: float RGB, w x h, azimuth 0..180 deg away from the sun (mirrored in the game), elevation through elev(v)
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <pthread.h>
typedef float f; typedef struct{f x,y,z;}V;
#define PI 3.14159265f
#define INL static inline __attribute__((always_inline))
INL V v(f x,f y,f z){V a={x,y,z};return a;} INL V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} INL V sub(V a,V b){return v(a.x-b.x,a.y-b.y,a.z-b.z);} INL V mul(V a,f s){return v(a.x*s,a.y*s,a.z*s);} INL V mulv(V a,V b){return v(a.x*b.x,a.y*b.y,a.z*b.z);} INL f dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} INL f len(V a){return sqrtf(dot(a,a));} INL V nrm(V a){return mul(a,1/sqrtf(dot(a,a)+1e-20f));} INL V mix(V a,V b,f t){return add(mul(a,1-t),mul(b,t));} INL V ex(V a){return v(expf(-a.x),expf(-a.y),expf(-a.z));}
INL f cl(f x,f a,f b){return x<a?a:x>b?b:x;} INL f ss(f a,f b,f x){f t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);} INL f lerp(f a,f b,f t){return a+(b-a)*t;}
INL unsigned hsh(int x,int y,int z){unsigned h=(unsigned)x*374761393u^(unsigned)y*668265263u^(unsigned)z*1442695041u;h=(h^(h>>13))*1274126177u;return h^(h>>16);} INL f rnd(int x,int y,int z){return (hsh(x,y,z)&0xffffff)/16777216.f;}
typedef struct{unsigned s;}R; static f rr(R*r){r->s=r->s*1664525u+1013904223u;unsigned h=r->s;h^=h>>15;h*=2246822519u;h^=h>>13;return (h&0xffffff)/16777216.f;} static f ru(R*r,f a,f b){return a+(b-a)*rr(r);}
static f n3(f x,f y,f z){int i=(int)floorf(x),j=(int)floorf(y),k=(int)floorf(z);f a=x-i,b=y-j,c=z-k;a=a*a*a*(a*(a*6-15)+10);b=b*b*b*(b*(b*6-15)+10);c=c*c*c*(c*(c*6-15)+10);
 return lerp(lerp(lerp(rnd(i,j,k),rnd(i+1,j,k),a),lerp(rnd(i,j+1,k),rnd(i+1,j+1,k),a),b),lerp(lerp(rnd(i,j,k+1),rnd(i+1,j,k+1),a),lerp(rnd(i,j+1,k+1),rnd(i+1,j+1,k+1),a),b),c);}
static f fbm(f x,f y,f z,int o){f a=.5,s=0,t=0;for(int i=0;i<o;i++){s+=a*n3(x,y,z);t+=a;x=x*2.03f+17;y=y*2.03f+31;z=z*2.03f+7;a*=.5f;}return s/t;}
static f wor(f x,f y,f z){int i=(int)floorf(x),j=(int)floorf(y),k=(int)floorf(z);f m=9;for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int c=-1;c<2;c++){int X=i+a,Y=j+b,Z=k+c;f dx=X+rnd(X,Y,Z)-x,dy=Y+rnd(X+91,Y,Z)-y,dz=Z+rnd(X,Y+57,Z)-z,d=dx*dx+dy*dy+dz*dz;if(d<m)m=d;}return 1-sqrtf(m);}
/* ---- tiling noise volume: billows at three sizes ---- */
#define NV 128
static f*NT; static int TH=2;
static f worT(f x,f y,f z,int P){int i=(int)floorf(x),j=(int)floorf(y),k=(int)floorf(z);f m=9;for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int c=-1;c<2;c++){int X=i+a,Y=j+b,Z=k+c,x_=((X%P)+P)%P,y_=((Y%P)+P)%P,z_=((Z%P)+P)%P;f dx=X+rnd(x_,y_,z_+P*7)-x,dy=Y+rnd(x_+91,y_,z_+P*3)-y,dz=Z+rnd(x_,y_+57,z_+P)-z,d=dx*dx+dy*dy+dz*dz;if(d<m)m=d;}return 1-cl(sqrtf(m),0,1);}
static void*nwork(void*a){long id=(long)a;for(int z=id;z<NV;z+=TH)for(int y=0;y<NV;y++)for(int x=0;x<NV;x++){f q=8.f/NV;NT[(z*NV+y)*NV+x]=worT(x*q,y*q,z*q,8)*.54f+worT(x*q*2,y*q*2,z*q*2,16)*.29f+worT(x*q*4,y*q*4,z*q*4,32)*.17f;}return 0;}
INL f nt(f x,f y,f z){x*=NV;y*=NV;z*=NV;int i=(int)floorf(x),j=(int)floorf(y),k=(int)floorf(z);f a=x-i,b=y-j,c=z-k;int i1=(i+1)&127,j1=(j+1)&127,k1=(k+1)&127;i&=127;j&=127;k&=127;
#define N_(a,b,c) NT[((c)*NV+(b))*NV+(a)]
 return lerp(lerp(lerp(N_(i,j,k),N_(i1,j,k),a),lerp(N_(i,j1,k),N_(i1,j1,k),a),b),lerp(lerp(N_(i,j,k1),N_(i1,j,k1),a),lerp(N_(i,j1,k1),N_(i1,j1,k1),a),b),c);}
static V SUN; static int THEME,W_,H_; static float*O; static f SEED;
/* ---- air ---- */
#define RG 6360e3f
#define RT 6460e3f
static const V BR={5.802e-6f,13.558e-6f,33.1e-6f},BO={.650e-6f,1.881e-6f,.085e-6f}; static f BM=3.996e-6f*2.6f,G_=.80f; static const V SI={1.f,.965f,.90f}; static f SKY=17.5f;
INL void air(f h,f*r,f*m,f*o){*r=expf(-h/8000);*m=expf(-h/1200);f t=1-fabsf(h-25000)/15000;*o=t>0?t:0;}
static V sunT(V p){f h=len(p)-RG;f b=dot(p,SUN),c=dot(p,p)-RT*RT,d=-b+sqrtf(fmaxf(b*b-c,0));int n=18;V od=v(0,0,0);for(int i=0;i<n;i++){f s=(i+.5f)/n;s=s*s;f ds=d*((i+1.f)*(i+1.f)-(f)i*i)/(n*n);V q=add(p,mul(SUN,d*s));f r,m,o;air(len(q)-RG,&r,&m,&o);od=add(od,add(add(mul(BR,r*ds),v(BM*1.11f*m*ds,BM*1.11f*m*ds,BM*1.11f*m*ds)),mul(BO,o*ds)));}(void)h;return ex(od);}
static V MS[32];      // light that has bounced more than once, by height
static V skyray(V d,f tmax,V*Tout,int ms);
static void msinit(void){for(int i=0;i<32;i++)MS[i]=v(0,0,0);V tmp[32];for(int i=0;i<32;i++){f h=powf(i/31.f,2)*60000;V p=v(0,RG+h+5,0);V L2=v(0,0,0),F=v(0,0,0);int n=0;for(int a=0;a<10;a++)for(int b=0;b<16;b++){f cy=-1+2*(a+.5f)/10,sy=sqrtf(1-cy*cy),az=b*PI/8;V d=v(sy*cosf(az),cy,sy*sinf(az));f B=dot(p,d),C=dot(p,p)-RG*RG,D=B*B-C,t;int hit=B<0&&D>0;if(hit)t=-B-sqrtf(D);else t=-B+sqrtf(B*B-dot(p,p)+RT*RT);int N=24;V T=v(1,1,1),L=v(0,0,0),fm=v(0,0,0);for(int k=0;k<N;k++){f s0=(f)k/N,s1=(k+1.f)/N;s0*=s0;s1*=s1;f ds=t*(s1-s0);V q=add(p,mul(d,t*(s0+s1)/2));f r,m,o;air(len(q)-RG,&r,&m,&o);V sc=add(mul(BR,r),v(BM*m,BM*m,BM*m)),e=add(add(mul(BR,r),v(BM*1.11f*m,BM*1.11f*m,BM*1.11f*m)),mul(BO,o));V st=ex(mul(e,ds));V sun=sunT(q);V S=mul(mulv(sc,sun),1/(4*PI));V w=v((1-st.x)/fmaxf(e.x,1e-12f),(1-st.y)/fmaxf(e.y,1e-12f),(1-st.z)/fmaxf(e.z,1e-12f));L=add(L,mulv(T,mulv(S,w)));fm=add(fm,mulv(T,mulv(sc,w)));T=mulv(T,st);}
   if(hit){V q=add(p,mul(d,t));V s=sunT(q);f c=fmaxf(dot(nrm(q),SUN),0);L=add(L,mul(mulv(T,s),c*.16f/PI));}L2=add(L2,L);F=add(F,fm);n++;}L2=mul(L2,1.f/n);F=mul(F,1.f/n);tmp[i]=v(L2.x/(1-F.x),L2.y/(1-F.y),L2.z/(1-F.z));}memcpy(MS,tmp,sizeof MS);}
INL V msat(f h){f q=sqrtf(cl(h/60000,0,1))*31;int i=(int)q;if(i>30)i=30;return mix(MS[i],MS[i+1],q-i);}
INL f hg(f c,f g){return (1-g*g)/(powf(1+g*g-2*g*c,1.5f)*4*PI);}
static V skyray(V d,f tmax,V*Tout,int nn){V p=v(0,RG+40,0);f B=dot(p,d),t=-B+sqrtf(fmaxf(B*B-dot(p,p)+RT*RT,0));f D=B*B-dot(p,p)+RG*RG;if(B<0&&D>0)t=fminf(t,-B-sqrtf(D));if(tmax>0&&tmax<t)t=tmax;f c=dot(d,SUN),pr=3/(16*PI)*(1+c*c),pm=.86f*hg(c,G_)+.14f*hg(c,-.2f);V T=v(1,1,1),L=v(0,0,0);for(int k=0;k<nn;k++){f s0=(f)k/nn,s1=(k+1.f)/nn;s0*=s0;s1*=s1;f ds=t*(s1-s0);V q=add(p,mul(d,t*(s0+s1)/2));f h=len(q)-RG,r,m,o;air(h,&r,&m,&o);V sr=mul(BR,r);f sm=BM*m;V e=add(add(sr,v(sm*1.11f,sm*1.11f,sm*1.11f)),mul(BO,o)),st=ex(mul(e,ds)),sun=sunT(q),M=msat(h);V S=add(mulv(sun,add(mul(sr,pr),v(sm*pm,sm*pm,sm*pm))),mulv(M,add(sr,v(sm,sm,sm))));V w=v((1-st.x)/fmaxf(e.x,1e-12f),(1-st.y)/fmaxf(e.y,1e-12f),(1-st.z)/fmaxf(e.z,1e-12f));L=add(L,mulv(T,mulv(S,w)));T=mulv(T,st);}if(Tout)*Tout=T;return mulv(mul(L,SKY),SI);}
/* ---- cumulus ---- */
typedef struct{int nx,ny,nz;f vs;V lo;f*d,*s,*a,*d0;f w,h;}C; typedef struct{int c;V p;f k;f fade;}I;
#define MAXC 24
static C CL[MAXC]; static int nC=0; static I IN_[400]; static int nI=0;
INL f tri(const C*c,const f*g,f x,f y,f z){int i=(int)x,j=(int)y,k=(int)z;if(x<0||y<0||z<0||i>=c->nx-1||j>=c->ny-1||k>=c->nz-1)return 0;f a=x-i,b=y-j,e=z-k;const f*q=g+((size_t)k*c->ny+j)*c->nx+i;size_t Y=c->nx,Z=(size_t)c->nx*c->ny;return lerp(lerp(lerp(q[0],q[1],a),lerp(q[Y],q[Y+1],a),b),lerp(lerp(q[Z],q[Z+1],a),lerp(q[Z+Y],q[Z+Y+1],a),b),e);}
typedef struct{V c;f r;int lv;}S;
static void heap(S*s,int*n,int cap,V c,f r,int lv,int mx,R*g,f base){if(*n>=cap)return;s[*n].c=c;s[*n].r=r;s[*n].lv=lv;(*n)++;if(lv>=mx)return;int k=lv==0?13:9;for(int i=0;i<k;i++){f y=ru(g,-.25f,1),a=ru(g,0,2*PI),q=sqrtf(fmaxf(0,1-y*y)),nr=r*ru(g,.30f,.52f);V d=v(cosf(a)*q,y,sinf(a)*q);V p=add(c,mul(d,r*ru(g,.72f,.98f)));if(p.y-nr*.2f<base)continue;heap(s,n,cap,p,nr,lv+1,mx,g,base);}}
typedef struct{C*c;S*s;int n;int id,job;f sd;}J;
static f SIG=.052f;
static void*cwork(void*a){J*j=a;C*c=j->c;size_t Y=c->nx,Z=(size_t)c->nx*c->ny;
 for(int z=j->id;z<c->nz;z+=TH)for(int y=0;y<c->ny;y++)for(int x=0;x<c->nx;x++){size_t i=z*Z+y*Y+x;
  if(j->job==0){V p=v(c->lo.x+x*c->vs,c->lo.y+y*c->vs,c->lo.z+z*c->vs);f sc=1/(c->w*.42f);f wa=c->w*.050f/c->vs,wb=c->w*.020f/c->vs;f w1x=nt(p.x*sc*1.7f+.11f,p.y*sc*1.7f,p.z*sc*1.7f+j->sd)-.55f,w1y=nt(p.x*sc*1.7f+.47f,p.y*sc*1.7f+j->sd,p.z*sc*1.7f)-.55f,w1z=nt(p.x*sc*1.7f+j->sd,p.y*sc*1.7f+.71f,p.z*sc*1.7f)-.55f,w2x=nt(p.x*sc*5.1f,p.y*sc*5.1f+.2f,p.z*sc*5.1f)-.55f,w2z=nt(p.x*sc*5.1f+.5f,p.y*sc*5.1f,p.z*sc*5.1f)-.55f;f m=tri(c,c->d0,x+(w1x*wa+w2x*wb)*1.9f,y+(w1y*wa*.8f+w2x*wb*.6f)*1.9f,z+(w1z*wa+w2z*wb)*1.9f);if(m<=-.9f||m==0){c->d[i]=0;continue;}f w=nt(p.x*sc+j->sd,p.y*sc*1.1f,p.z*sc),w2=nt(p.x*sc*3.1f+.3f,p.y*sc*3.1f+j->sd,p.z*sc*3.1f);f hh=cl(p.y/c->h,0,1);f e=m+(w-.56f)*.62f+(w2-.56f)*.30f;f b=ss(-.008f,.045f,hh+(w2-.55f)*.05f);      // flat, slightly ragged base
   f soft=lerp(.34f,.15f,ss(.05f,.45f,hh));c->d[i]=ss(0,soft,e)*b*lerp(.55f,1,ss(.02f,.35f,hh));}
  else if(j->job==1){f o=0,st=.9f;f X=x,Y_=y,Z_=z;X+=SUN.x*.5f;Y_+=SUN.y*.5f;Z_+=SUN.z*.5f;for(int k=0;k<46;k++){f q=tri(c,c->d,X,Y_,Z_);o+=q*st;X+=SUN.x*st;Y_+=SUN.y*st;Z_+=SUN.z*st;st*=1.045f;if(Y_>c->ny||X<0||Z_<0||X>c->nx||Z_>c->nz)break;}c->s[i]=o*c->vs*SIG;}
  else {if(c->d[i]<=0&&((x+y+z)&1)){c->a[i]=-1;continue;}static const f D[9][3]={{0,1,0},{.8f,.6f,0},{-.8f,.6f,0},{0,.6f,.8f},{0,.6f,-.8f},{.68f,.12f,.68f},{-.68f,.12f,.68f},{.68f,.12f,-.68f},{-.68f,.12f,-.68f}},WT[9]={1.3f,1,1,1,1,.55f,.55f,.55f,.55f};f t=0,wt=0;for(int q=0;q<9;q++){f o=0,st=1.6f,X=x,Y_=y,Z_=z;for(int k=0;k<15;k++){X+=D[q][0]*st;Y_+=D[q][1]*st;Z_+=D[q][2]*st;if(X<0||Y_>c->ny||Z_<0||X>c->nx||Z_>c->nz)break;o+=tri(c,c->d,X,Y_,Z_)*st;st*=1.14f;}t+=WT[q]*expf(-o*c->vs*SIG*.16f);wt+=WT[q];}c->a[i]=t/wt;}}
 return 0;}
static void runj(C*c,S*s,int n,int job,f sd){pthread_t t[16];J j[16];for(int i=0;i<TH;i++){j[i]=(J){c,s,n,i,job,sd};pthread_create(t+i,0,cwork,j+i);}for(int i=0;i<TH;i++)pthread_join(t[i],0);}
// w wide, h high, tow towers. elong stretches it along x
static int cumulus(unsigned seed,f w,f h,int tow,f elong){C*c=&CL[nC];R g={seed*7919u+13};S*s=malloc(sizeof(S)*40000);int n=0;f hw=w/2;
 for(int i=0;i<tow;i++){f a=i*2.39996f+rr(&g),q=sqrtf((i+.35f)/tow);V b=v(cosf(a)*q*hw*.66f*elong,0,sinf(a)*q*hw*.66f);f top=h*(1-.72f*q*q)*ru(&g,.55f,1.05f),r=hw*ru(&g,.22f,.36f)*(1-.25f*q);f y=r*.35f;int k=0;V lean=v(ru(&g,-.2f,.2f),0,ru(&g,-.2f,.2f));
  while(k<9){heap(s,&n,40000,add(b,v(lean.x*y,y,lean.z*y)),r,0,2,&g,0);if(y+r>top)break;y+=r*ru(&g,.55f,.95f);r*=ru(&g,.70f,.95f);k++;}}
 V lo=v(1e9,0,1e9),hi=v(-1e9,0,-1e9);for(int i=0;i<n;i++){lo.x=fminf(lo.x,s[i].c.x-s[i].r);lo.z=fminf(lo.z,s[i].c.z-s[i].r);hi.x=fmaxf(hi.x,s[i].c.x+s[i].r);hi.z=fmaxf(hi.z,s[i].c.z+s[i].r);hi.y=fmaxf(hi.y,s[i].c.y+s[i].r);}
 f pad=w*.06f;lo.x-=pad;lo.z-=pad;hi.x+=pad;hi.z+=pad;hi.y+=pad;lo.y=-pad*.6f;f vs=fmaxf(hi.x-lo.x,hi.z-lo.z)/250;c->vs=vs;c->nx=(int)((hi.x-lo.x)/vs)+2;c->ny=(int)((hi.y-lo.y)/vs)+2;c->nz=(int)((hi.z-lo.z)/vs)+2;c->lo=lo;c->w=w;c->h=hi.y;size_t N=(size_t)c->nx*c->ny*c->nz;c->d=malloc(N*4);c->s=malloc(N*4);c->a=malloc(N*4);for(size_t i=0;i<N;i++)c->d[i]=-1;
 for(int q=0;q<n;q++){S*p=s+q;f R_=p->r*1.45f;int x0=(int)fmaxf(0,(p->c.x-R_-lo.x)/vs),x1=(int)fminf(c->nx-1,(p->c.x+R_-lo.x)/vs),y0=(int)fmaxf(0,(p->c.y-R_-lo.y)/vs),y1=(int)fminf(c->ny-1,(p->c.y+R_-lo.y)/vs),z0=(int)fmaxf(0,(p->c.z-R_-lo.z)/vs),z1=(int)fminf(c->nz-1,(p->c.z+R_-lo.z)/vs);f amp=p->lv==0?1:p->lv==1?.62f:.40f;
  for(int z=z0;z<=z1;z++)for(int y=y0;y<=y1;y++){size_t i=((size_t)z*c->ny+y)*c->nx+x0;for(int x=x0;x<=x1;x++,i++){f dx=lo.x+x*vs-p->c.x,dy=lo.y+y*vs-p->c.y,dz=lo.z+z*vs-p->c.z,m=(1-sqrtf(dx*dx+dy*dy+dz*dz)/p->r)*amp;if(m>c->d[i])c->d[i]=m;}}}
 c->d0=malloc(N*4);memcpy(c->d0,c->d,N*4);runj(c,s,n,0,seed*.137f);free(c->d0);runj(c,s,n,1,0);runj(c,s,n,2,0);for(size_t i=1;i+1<N;i++)if(c->a[i]<0)c->a[i]=fmaxf(0,(fmaxf(c->a[i-1],0)+fmaxf(c->a[i+1],0))*.5f);free(s);fprintf(stderr,"cloud %d: %d spheres, %dx%dx%d, %.0f m voxels\n",nC,n,c->nx,c->ny,c->nz,vs);return nC++;}
static void put(int c,f azdeg,f dist,f base,f k,f fade){f a=azdeg*PI/180;IN_[nI++]=(I){c,v(cosf(a)*dist,base-dist*dist/(2*RG),sinf(a)*dist),k,fade};}
static V cloudamb0={.50f,.655f,.92f},cloudamb1={.30f,.335f,.36f}; static f CSUN=4.75f;
static void clouds(V d,V*col,f*tr,f*dist,R*g){*tr=1;*col=v(0,0,0);*dist=0;struct{f a,b;int i;}h[64];int n=0;V o=v(0,30,0);for(int i=0;i<nI&&n<64;i++){I*q=IN_+i;C*c=CL+q->c;f k=q->k;V lo=add(q->p,mul(c->lo,k)),hi=add(lo,v(c->nx*c->vs*k,c->ny*c->vs*k,c->nz*c->vs*k));f t0=0,t1=1e9;
   for(int a=0;a<3;a++){f D=a==0?d.x:a==1?d.y:d.z,O_=a==0?o.x:a==1?o.y:o.z,A=a==0?lo.x:a==1?lo.y:lo.z,B=a==0?hi.x:a==1?hi.y:hi.z;if(fabsf(D)<1e-7f){if(O_<A||O_>B){t1=-1;break;}continue;}f p=(A-O_)/D,r=(B-O_)/D;if(p>r){f w=p;p=r;r=w;}t0=fmaxf(t0,p);t1=fminf(t1,r);}if(t1>t0){h[n].a=t0;h[n].b=t1;h[n].i=i;n++;}}
 for(int i=1;i<n;i++)for(int j=i;j>0&&h[j].a<h[j-1].a;j--){__typeof__(h[0]) w=h[j];h[j]=h[j-1];h[j-1]=w;}
 f cs=dot(d,SUN),T=1,ws=0,ds=0;f ph[5];{f g1=.80f;for(int i=0;i<5;i++){ph[i]=lerp(hg(cs,g1),hg(cs,-.28f*g1),.36f);g1*=.52f;}}
 for(int q=0;q<n&&T>.008f;q++){I*in=IN_+h[q].i;C*c=CL+in->c;f k=in->k,st=c->vs*k*.62f,t=h[q].a+st*rr(g);f sg=SIG*in->fade;V inv=add(q==0?o:o,mul(in->p,-1));f iv=1/(k*c->vs);
  for(;t<h[q].b&&T>.008f;t+=st){V p=add(inv,mul(d,t));f X=p.x*iv-c->lo.x/c->vs,Y=p.y*iv-c->lo.y/c->vs,Z=p.z*iv-c->lo.z/c->vs;f r=tri(c,c->d,X,Y,Z);if(r<=.002f){continue;}
   V w=add(p,in->p);f e1=nt(w.x*.00165f,w.y*.00165f,w.z*.00165f),e2=nt(w.x*.0071f+.31f,w.y*.0071f,w.z*.0071f);f er=(1-e1)*.56f+(1-e2)*.27f;r=cl((r-er*.66f*(1-.72f*r))/(1-er*.52f),0,1);if(r<=.002f)continue;
   f od=tri(c,c->s,X,Y,Z)*k*in->fade,am=tri(c,c->a,X,Y,Z);f L=0,A=1,B=1;for(int i=0;i<5;i++){L+=A*expf(-od*B)*ph[i];A*=.60f;B*=.37f;}f hh=cl(p.y/(c->h*k),0,1);f sh=.22f+.78f*powf(am,.8f);
   V S_=add(mulv(mul(SI,CSUN*L*3.3f),v(1,.985f,.955f)),mul(mix(cloudamb1,cloudamb0,ss(0,.8f,hh*.5f+am*.6f)),.56f*sh));f a=1-expf(-r*sg*st);*col=add(*col,mul(S_,a*T));ws+=a*T;ds+=a*T*t;T*=1-a;}}
 *tr=T;*dist=ws>0?ds/ws:0;}
/* ---- thin high cloud ---- */
static f cirrus(V d){if(d.y<.035f)return 0;f t=9500/(d.y+.02f);f x=d.x*t*.000075f+SEED,z=d.z*t*.000075f;f a=.6f,c=cosf(a),s=sinf(a),u=x*c-z*s,w=x*s+z*c;f q1=fbm(u*.9f+5,w*.9f,2.1f,4),q2=fbm(u*.9f,w*.9f+9,7.7f,4);f n=fbm(u*1.1f+q1*2.2f,w*6.5f+q2*3.f,4,6),m=fbm(u*3.1f+q2*1.5f,w*17.f+q1*4.f,8,5),b=fbm(u*.42f+3,w*.42f,11,3);return cl(ss(.44f,.80f,n*.72f+m*.28f)*ss(.47f,.66f,b),0,1)*ss(.03f,.20f,d.y);}
/* ---- far land ---- */
static f nd(f x,f y,f*dx,f*dy){int i=(int)floorf(x),j=(int)floorf(y);f u=x-i,w=y-j,U=u*u*u*(u*(u*6-15)+10),W=w*w*w*(w*(w*6-15)+10),du=30*u*u*(u*(u-2)+1),dw=30*w*w*(w*(w-2)+1);f a=rnd(i,j,5),b=rnd(i+1,j,5),c=rnd(i,j+1,5),e=rnd(i+1,j+1,5),k1=b-a,k2=c-a,k4=a-b-c+e;*dx=du*(k1+k4*W);*dy=dw*(k2+k4*U);return a+k1*U+k2*W+k4*U*W;}
static f ero(f x,f z,int o){f a=0,b=1,X=0,Y=0,t=0;for(int i=0;i<o;i++){f dx,dy,n=nd(x,z,&dx,&dy);X+=dx;Y+=dy;a+=b*n/(1+X*X+Y*Y);t+=b;b*=.49f;f q=(.8f*x-.6f*z)*2.01f+11;z=(.6f*x+.8f*z)*2.01f+5;x=q;}return a;}
static f PKH,HILLH,MD0,MD1,HD0;
static f ter(f x,f z,int o){f r=sqrtf(x*x+z*z),h=0;if(PKH>0){f b=ss(MD0,MD1,r)*(1-.55f*ss(MD1*1.5f,MD1*3,r));h+=230*ss(4500,11000,r);if(b>0)h+=PKH*b*(ero(x*.00022f+SEED,z*.00022f,o)*.78f*(.35f+1.1f*fbm(x*.00006f+SEED*3,2,z*.00006f,3))+.06f);}f hl=ss(HD0,HD0*2.8f,r);h+=HILLH*hl*(fbm(x*.00042f+SEED,2.2f,z*.00042f,o>5?5:4)*1.5f-.42f)*(1+.9f*ss(2500,11000,r));return h-r*r/(2*RG);}
static f treeh(f x,f z){return 13*(wor(x*.070f,3.3f,z*.070f)*.6f+wor(x*.15f,8,z*.15f)*.4f);}
static int march(V d,V*col,f*td){V o=v(0,26,0);if(PKH<=0&&HILLH<=0)return 0;if(d.y>.34f)return 0;f t=HD0*.9f,pt=t,mx=60000;for(int i=0;i<900&&t<mx;i++){V p=add(o,mul(d,t));if(p.y>PKH*1.5f+HILLH*3+60&&d.y>0)return 0;f th=t<6000?treeh(p.x,p.z)*ss(6000,4200,t):0;f h=p.y-ter(p.x,p.z,8)-th;if(h<.0004f*t*.5f){f a=pt,b=t;for(int k=0;k<9;k++){f m=(a+b)/2;V q=add(o,mul(d,m));f hh=q.y-ter(q.x,q.z,10)-(m<6000?treeh(q.x,q.z)*ss(6000,4200,m):0);if(hh<0)b=m;else a=m;}t=b;goto hit;}pt=t;t+=cl(h*.33f,1.2f+t*.0010f,700);}return 0;
 hit:{V p=add(o,mul(d,t));*td=t;f e=fmaxf(2.5f,t*.0009f);V n=nrm(v(ter(p.x-e,p.z,12)-ter(p.x+e,p.z,12),2*e,ter(p.x,p.z-e,12)-ter(p.x,p.z+e,12)));f hc=p.y+t*t/(2*RG),sl=1-n.y,nz=fbm(p.x*.0035f,1,p.z*.0035f,5);f line=PKH>0?PKH*.52f*(.75f+.5f*nz):1e6f;f tc=(1-ss(.36f,.56f,sl+.16f*(nz-.5f)))*(1-ss(line*.80f,line*1.15f,hc+sl*250));if(PKH<=0)tc=(1-ss(.5f,.7f,sl))*(1-.85f*ss(.60f,.64f,fbm(p.x*.0011f+SEED,7,p.z*.0011f,3)));
  V rock=mix(v(.175f,.165f,.158f),v(.32f,.30f,.285f),fbm(p.x*.005f,p.y*.016f,p.z*.005f,6)),gr=mix(v(.085f,.118f,.040f),v(.150f,.160f,.062f),nz),g=mix(rock,gr,(1-ss(.20f,.42f,sl))*(1-ss(line*.9f,line*1.3f,hc)));f sn=PKH>0?ss(PKH*.66f,PKH*.92f,hc+300*(nz-.5f))*ss(.62f,.30f,sl):0;g=mix(g,v(.80f,.84f,.90f),sn);
  f c3=fbm(p.x*.017f,11,p.z*.017f,6),c4=fbm(p.x*.0026f+9,4,p.z*.0026f,4),cn=wor(p.x*.072f,2,p.z*.072f);V leaf=mix(v(.022f,.046f,.018f),v(.072f,.110f,.030f),cl((c3-.5f)*3+.45f,0,1)*.7f+.3f*cn);leaf=mix(leaf,v(.060f,.078f,.024f),ss(.48f,.70f,c4)*.6f);if(THEME==1)leaf=mix(leaf,v(.026f,.050f,.024f),.45f);V alb=mix(g,leaf,tc);V tn=n;
  if(t<6000){f q=2.4f;tn=nrm(v(treeh(p.x-q,p.z)-treeh(p.x+q,p.z),q*1.6f,treeh(p.x,p.z-q)-treeh(p.x,p.z+q)));tn=nrm(add(mul(tn,.8f),mul(n,.6f)));}else{f k=.10f;tn=nrm(add(n,v((fbm(p.x*k,3,p.z*k,3)-.5f)*1.5f,0,(fbm(p.x*k,9,p.z*k,3)-.5f)*1.5f)));}n=nrm(mix(n,tn,tc));f nl=cl(dot(n,SUN),0,1),sh=1;{f s=24+t*.004f;for(int i=0;i<30;i++){V q=add(p,mul(SUN,s));f hh=q.y-ter(q.x,q.z,8);if(hh<0){sh=0;break;}sh=fminf(sh,.3f+hh/s*10);s*=1.30f;if(q.y>PKH*1.5f+300)break;}sh=cl(sh,0,1);}
  f ao=lerp(1,cl(.30f+.5f*cn+.9f*(c3-.4f),.22f,1.1f),tc)*(.6f+.4f*n.y);V am=mul(mix(v(.17f,.20f,.15f),v(.40f,.545f,.80f),.5f+.5f*n.y),ao);V c=mulv(alb,add(mul(v(1.464f,1.38f,1.23f),nl*sh*(1+.15f*tc)),am));if(tc>0)c=add(c,mulv(mul(leaf,tc*.30f*sh*cl(.5f-dot(n,SUN)*.5f,0,1)),v(1.5f,1.4f,1.1f)));*col=c;return 1;}}
/* ---- put it together ---- */
static float VTOP=.70f;
static f elev(f t){return -1.6f+91.6f*powf(t,1.5f);}
static V airmix(V c,V d,f t){V T;V dd=d;if(dd.y<.002f)dd.y=.002f;dd=nrm(dd);V L=skyray(dd,t,&T,10);return add(mulv(c,T),L);}
static V sea(V d){f t=30/fmaxf(-d.y,1e-4f);V p=mul(d,t);f nx=0,nz=0,a=1,k=.05f;for(int i=0;i<6;i++){nx+=(n3(p.x*k,i*3.f,p.z*k*.6f)-.5f)*a;nz+=(n3(p.x*k+50,i*5.f,p.z*k*.6f)-.5f)*a;k*=2.1f;a*=.72f;if(k*t*.0006f>1)break;}V n=nrm(v(nx*.10f,1,nz*.10f));f c=cl(-dot(d,n),0,1),F=.02f+.98f*powf(1-c,5);V r=add(d,mul(n,2*c));r.y=fabsf(r.y)+.20f;V sk=skyray(nrm(r),0,0,14);V deep=mix(v(.010f,.090f,.120f),v(.007f,.048f,.090f),ss(200,2600,t));return airmix(add(mul(sk,F),mul(deep,(1-F)*1.3f)),d,t);}
static int AA=3,LAYER=0; /* 1: sky and land with no cumulus, alpha = open sky. 2: clouds alone, colour with alpha, for 180 degrees with the sun behind */
static int X0=0,X1=1<<30,Y0=0,Y1=1<<30;
static void*work(void*a){long id=(long)a;for(int y=id;y<H_;y+=TH){if(y<Y0||y>=Y1)continue;for(int x=X0<0?0:X0;x<W_&&x<X1;x++){R g={(unsigned)(y*7919+x*104729+17)};V acc=v(0,0,0);V base=v(0,0,0);int have=0;f al=0;for(int q=0;q<AA*AA;q++){f u=(x+(q%AA+.5f)/AA)/W_,vv=1-(y+(q/AA+.5f)/AA)/H_;f el=elev(LAYER==2?vv*VTOP:vv)*PI/180,az=LAYER==2?(.5f+u)*PI:u*PI;V d=v(cosf(el)*cosf(az),sinf(el),cosf(el)*sinf(az)),c;f td;
   if(LAYER==2){V cc;f T=1,D;if(d.y>-.002f)clouds(d,&cc,&T,&D,&g);if(T<1){V dd=d;if(dd.y<.0015f)dd.y=.0015f;V Ta,L=skyray(nrm(dd),D,&Ta,10);acc=add(acc,add(mulv(cc,Ta),mul(L,1-T)));al+=1-T;}continue;}
   if(d.y<.34f&&march(d,&c,&td)){c=airmix(c,d,td);}else if(THEME==2&&d.y<-.0015f)c=sea(d);else{V dd=d;if(dd.y<.0015f)dd.y=.0015f;dd=nrm(dd);if(!have){base=skyray(dd,0,0,40);have=1;}c=base;f ci=cirrus(d);if(ci>0)c=mix(c,v(1.18f,1.20f,1.25f),ci*(THEME==2?.42f:.55f)*ss(.02f,.3f,d.y));al+=d.y>.004f;if(LAYER!=1){V cc;f T,D;clouds(d,&cc,&T,&D,&g);if(T<1){V Ta,L=skyray(dd,D,&Ta,10);c=add(mul(c,T),add(mulv(cc,Ta),mul(L,1-T)));}}}acc=add(acc,c);}
  f*o=O+4*(y*(size_t)W_+x),k=1.f/(AA*AA);o[0]=acc.x*k;o[1]=acc.y*k;o[2]=acc.z*k;o[3]=al*k;}if(id==0&&y%64==0)fprintf(stderr,"row %d/%d\n",y,H_);}return 0;}
int main(int c,char**a){W_=atoi(a[1]);H_=atoi(a[2]);THEME=atoi(a[3]);TH=atoi(a[4]);AA=atoi(a[5]);SEED=atof(a[6]);if(getenv("LAYER"))LAYER=atoi(getenv("LAYER"));if(getenv("VTOP"))VTOP=atof(getenv("VTOP"));if(getenv("CROP"))sscanf(getenv("CROP"),"%d,%d,%d,%d",&X0,&Y0,&X1,&Y1);f el=atof(a[7])*PI/180;SUN=v(cosf(el),sinf(el),0);NT=malloc((size_t)NV*NV*NV*4);pthread_t t[16];for(long i=0;i<TH;i++)pthread_create(t+i,0,nwork,(void*)i);for(int i=0;i<TH;i++)pthread_join(t[i],0);
 if(THEME==1)BM=3.996e-6f*1.9f;if(THEME==2)BM=3.996e-6f*2.9f;msinit();R g={(unsigned)(SEED*977)+5};
 if(THEME==0){PKH=0;HILLH=150;HD0=900;} if(THEME==1){PKH=2350;HILLH=130;HD0=900;MD0=9000;MD1=21000;} if(THEME==2){PKH=0;HILLH=0;HD0=1500;}
 int big[6],mid[7],sm[6];unsigned s0=(unsigned)(SEED*31);for(int i=0;i<(THEME==2?5:4);i++)big[i]=cumulus(s0+i,THEME==2?3600:2700,ru(&g,1100,THEME==2?2600:1750),11,ru(&g,1.1f,1.6f));for(int i=0;i<6;i++)mid[i]=cumulus(s0+20+i,1500,ru(&g,480,900),8,ru(&g,1.f,1.7f));for(int i=0;i<5;i++)sm[i]=cumulus(s0+40+i,760,ru(&g,190,380),5,ru(&g,1.f,1.9f));
 f B=THEME==2?900:THEME==1?1500:1250;
 if(LAYER==2){const char*w=getenv("PART");int far=w&&w[0]=='f';nI=0;f busy[80][3];int nb=0;
  if(!far){int want=atoi(getenv("N")?getenv("N"):"15");for(int t=0;t<4000&&nb<want;t++){int kind=nb<4?0:nb<10?1:2;f D=kind==0?ru(&g,6600,11500):kind==1?ru(&g,4600,9300):ru(&g,3100,6000),k=ru(&g,.85f,1.25f);int id=kind==0?big[nb%4]:kind==1?mid[nb%6]:sm[nb%5];f hw=atanf(CL[id].w*k*.95f/D)*180/PI,eh=atanf((CL[id].h*k*.5f+B)/D)*180/PI,az=ru(&g,90+hw+1,270-hw-1);int ok=1;for(int i=0;i<nb&&ok;i++)if(fabsf(busy[i][0]-az)<(busy[i][1]+hw)*.72f&&fabsf(busy[i][2]-eh)<6.0f)ok=0;if(!ok)continue;busy[nb][0]=az;busy[nb][1]=hw;busy[nb][2]=eh;nb++;put(id,az,D,B*ru(&g,.97f,1.04f),k,kind==2?.8f:1);}}
  else for(int i=0;i<100;i++){f q=(i+.5f)/100,D=lerp(13500,52000,powf(q,.85f));int k=rr(&g)<.40f?sm[i%5]:rr(&g)<.86f?mid[i%6]:big[i%4];f z=ru(&g,.8f,1.4f)*(1+.3f*q),hw=atanf(CL[k].w*z*.95f/D)*180/PI,az=ru(&g,90+hw+.5f,270-hw-.5f);put(k,az,D,B*ru(&g,.97f,1.03f),z,1);}
  fprintf(stderr,"%d clouds\n",nI);}
 O=calloc((size_t)W_*H_*4,4);for(long i=0;i<TH;i++)pthread_create(t+i,0,work,(void*)i);for(int i=0;i<TH;i++)pthread_join(t[i],0);FILE*fp=fopen(a[8],"wb");fwrite(O,4,(size_t)W_*H_*4,fp);fclose(fp);return 0;}
