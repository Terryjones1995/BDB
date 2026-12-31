// offline sky painter: atmosphere, ray marched cumulus and cirrus, eroded mountains and forested hills with haze.
// output: float RGB, w x h, az 0..180 deg away from the sun (mirrored in the game), elevation through elev(v)
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>
typedef float f; typedef struct{f x,y,z;}V;
#define PI 3.14159265f
static V v(f x,f y,f z){V a={x,y,z};return a;} static V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} static V mul(V a,f s){return v(a.x*s,a.y*s,a.z*s);} static V mulv(V a,V b){return v(a.x*b.x,a.y*b.y,a.z*b.z);} static f dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static V nrm(V a){return mul(a,1/sqrtf(dot(a,a)+1e-20f));} static V mix(V a,V b,f t){return add(mul(a,1-t),mul(b,t));}
static f cl(f x,f a,f b){return x<a?a:x>b?b:x;} static f ss(f a,f b,f x){f t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);} static f lerp(f a,f b,f t){return a+(b-a)*t;}
static inline unsigned hsh(int x,int y,int z){unsigned h=(unsigned)x*374761393u^(unsigned)y*668265263u^(unsigned)z*2147483647u*3u+(unsigned)z*1442695041u; h=(h^(h>>13))*1274126177u; return h^(h>>16);} static inline f rnd(int x,int y,int z){return (hsh(x,y,z)&0xffffff)/16777216.f;}
static f n3(f x,f y,f z){int i=(int)floorf(x),j=(int)floorf(y),k=(int)floorf(z);f a=x-i,b=y-j,c=z-k;a=a*a*a*(a*(a*6-15)+10);b=b*b*b*(b*(b*6-15)+10);c=c*c*c*(c*(c*6-15)+10);
 return lerp(lerp(lerp(rnd(i,j,k),rnd(i+1,j,k),a),lerp(rnd(i,j+1,k),rnd(i+1,j+1,k),a),b),lerp(lerp(rnd(i,j,k+1),rnd(i+1,j,k+1),a),lerp(rnd(i,j+1,k+1),rnd(i+1,j+1,k+1),a),b),c);}
static f wor(f x,f y,f z){int i=(int)floorf(x),j=(int)floorf(y),k=(int)floorf(z);f m=9;for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int c=-1;c<2;c++){int X=i+a,Y=j+b,Z=k+c;f dx=X+rnd(X,Y,Z)-x,dy=Y+rnd(X+91,Y,Z)-y,dz=Z+rnd(X,Y+57,Z)-z,d=dx*dx+dy*dy+dz*dz;if(d<m)m=d;}return 1-sqrtf(m);}
static f fbm(f x,f y,f z,int o){f a=.5,s=0,t=0;for(int i=0;i<o;i++){s+=a*n3(x,y,z);t+=a;x=x*2.03f+17;y=y*2.03f+31;z=z*2.03f+7;a*=.5f;}return s/t;}
static int W_,H_,TH; static float*O; static int THEME; static V SUN; static f COV,CSEED; static const V SC={1.f*4.6f,.93f*4.6f,.82f*4.6f};
static f elev(f t){return -1.6f+91.6f*powf(t,1.5f);}      // t 0 bottom .. 1 top
static V clear_(V d){f y=cl(d.y,0,1),c=dot(d,SUN);V zen=v(.070f,.205f,.62f),mid=v(.225f,.455f,.92f),hor=v(.66f,.80f,.98f);f h=expf(-y*5.2f),m=expf(-y*1.55f);V s=mix(zen,mid,m);s=mix(s,hor,h*.92f);f g=powf(cl(c,0,1),6)*.10f+powf(cl(c,0,1),48)*.28f+powf(cl(c,0,1),600)*1.1f;s=add(s,mul(v(1,.90f,.70f),g*(.55f+.45f*h)));f back=ss(.2f,-1,c)*.12f;s=mul(s,1-back*.5f);return mul(s,.98f);}
#define CB 1150.f
#define CT 3300.f
static f shapeq(V p){f a=fbm(p.x*.00019f+CSEED,3.7f,p.z*.00019f,3),b=fbm(p.x*.00062f+CSEED*2,9.1f,p.z*.00062f,3);return a*.62f+b*.38f;}
static f dens(V p,int lo){f h=(p.y-CB)/(CT-CB);if(h<0||h>1)return 0;f c=shapeq(p);f cov=ss(1-COV,1-COV+.13f,c);if(cov<=0)return 0;f top=.20f+.80f*cov*ss(1-COV,1-COV+.30f,c+.06f);f pr=ss(0,.05f,h)*(1-ss(top*.55f,top,h));if(pr<=0)return 0;
  f q=.00108f;f w=wor(p.x*q+CSEED,p.y*q*1.05f,p.z*q)*.60f+wor(p.x*q*2.3f,p.y*q*2.3f+5,p.z*q*2.3f+CSEED)*.28f+wor(p.x*q*4.9f,p.y*q*4.9f,p.z*q*4.9f)*.12f;f d=cov*pr-(1-w)*1.02f*(1-.22f*h)+.20f;if(d<=0)return 0;
  if(!lo){f k=.0050f;f e=wor(p.x*k,p.y*k,p.z*k)*.46f+wor(p.x*k*2.6f+3,p.y*k*2.6f,p.z*k*2.6f)*.30f+fbm(p.x*k*3.f,p.y*k*3.f,p.z*k*3.f,3)*.24f;d-=(1-e)*.50f*(1-ss(.05f,.85f,d));if(d<=0)return 0;}return cl(d*3.4f,0,1);}
static f hg(f c,f g){return (1-g*g)/powf(1+g*g-2*g*c,1.5f)/(4*PI);}
static void clouds(V o,V d,V*col,f*tr,int px,int py){*tr=1;*col=v(0,0,0);if(d.y<.012f)return;f t0=(CB-o.y)/d.y,t1=(CT-o.y)/d.y;if(t0>52000)return;if(t1>70000)t1=70000;f c=dot(d,SUN);f ph=lerp(hg(c,.72f),hg(c,-.18f),.42f)*.62f+.030f;int N=(int)cl(70+90*(1-d.y)*1.3f,70,170);f dt=(t1-t0)/N;f t=t0+dt*rnd(px,py,77);V amb0=v(.50f,.65f,.90f),amb1=v(.34f,.40f,.46f);f T=1;f dist=0,wsum=0;
  for(int i=0;i<N&&T>.012f;i++,t+=dt){V p=add(o,mul(d,t));f q=dens(p,0);if(q<=.003f)continue;f s=0,ls=70;V l=p;for(int j=0;j<7;j++){l=add(l,mul(SUN,ls));s+=dens(l,j>2)*ls;ls*=1.55f;}
    f sig=.0135f,od=s*sig;f light=expf(-od)*.80f+expf(-od*.24f)*.30f+expf(-od*.07f)*.13f;f pow_=1-.62f*expf(-q*dt*sig*2.2f-od*.5f);f h=cl((p.y-CB)/(CT-CB)*1.5f,0,1);V am=mul(mix(amb1,amb0,.25f+.75f*h),.44f*(1-.40f*q));V S=add(mul(SC,light*ph*pow_*4.9f),am);f a=1-expf(-q*sig*dt);*col=add(*col,mul(S,a*T));dist+=t*a*T;wsum+=a*T;T*=1-a;}
  *tr=T;if(wsum>.001f){dist/=wsum;f hz=1-expf(-dist/31000.f);V bg=clear_(nrm(v(d.x,cl(d.y,.02f,1)*.6f,d.z)));*col=add(mul(*col,1-hz),mul(bg,hz*wsum));}}
static f cirrus(V d){if(d.y<.05f)return 0;f t=9000/d.y;V p=mul(d,t);f x=p.x*.00009f+CSEED,z=p.z*.00009f;f w=fbm(x*2+3,1.5f,z*2,4);f a=fbm(x*1.0f+w*1.4f,z*5.5f+w*1.1f,2.2f,5);f b=fbm(x*.6f,z*.6f,8,3);return ss(.50f,.78f,a)*ss(.42f,.66f,b)*ss(.05f,.25f,d.y);}
static f mnt(f x,f z,int o){f a=1,s=0,am=.5,px=0,pz=0;x*=.000165f;z*=.000165f;f t=0;for(int i=0;i<o;i++){f n=n3(x+px*.18f,i*7.3f+CSEED,z+pz*.18f);n=1-fabsf(2*n-1);n*=n;f g=n*a;s+=am*g;t+=am;a=cl(g*2.1f,0,1);px+=n;pz-=n;f X=x*1.62f-z*1.18f,Z=x*1.18f+z*1.62f;x=X+13;z=Z-7;am*=.52f;}return s/t;}
static f PKH,HILLH,MD0,MD1,HD0;
static f ter(f x,f z,int o){f r=sqrtf(x*x+z*z);f big=ss(MD0,MD1,r);f h=0;if(big>0&&PKH>0){f m=mnt(x,z,o);h+=PKH*big*(powf(m,1.25f)*1.75f)*(.62f+.75f*fbm(x*.00007f+5+CSEED,4,z*.00007f,2));}
  f hl=ss(HD0,HD0*2.6f,r);h+=HILLH*hl*(fbm(x*.00055f+CSEED,2.2f,z*.00055f,o>5?5:4)*1.25f-.28f)*(1+.8f*ss(2500,9000,r));return h;}
static f treeh(f x,f z){return 11*(wor(x*.075f,3.3f,z*.075f)*.65f+wor(x*.16f,8,z*.16f)*.35f);}
static int march(V o,V d,V*col){if(PKH<=0&&HILLH<=0)return 0;if(d.y>.42f)return 0;f t=HD0*.9f,pt=t,mx=34000;for(int i=0;i<620&&t<mx;i++){V p=add(o,mul(d,t));if(p.y>PKH*2.4f+400&&d.y>0)return 0;f th=t<5200?treeh(p.x,p.z)*ss(5200,3800,t):0;f h=p.y-ter(p.x,p.z,8)-th;if(h<.0011f*t*.35f){f a=pt,b=t;for(int k=0;k<8;k++){f m=(a+b)/2;V q=add(o,mul(d,m));f hh=q.y-ter(q.x,q.z,9)-(m<5200?treeh(q.x,q.z)*ss(5200,3800,m):0);if(hh<0)b=m;else a=m;}t=b;goto hit;}pt=t;t+=cl(h*.36f,1.2f+t*.0012f,900);}
  return 0;
 hit:{V p=add(o,mul(d,t));f e=fmaxf(2.2f,t*.0011f);f hc=ter(p.x,p.z,11);f tcov;V n=nrm(v(ter(p.x-e,p.z,11)-ter(p.x+e,p.z,11),2*e,ter(p.x,p.z-e,11)-ter(p.x,p.z+e,11)));
  f slope=1-n.y;f nz_=fbm(p.x*.004f,1,p.z*.004f,4);f line=PKH>0?PKH*.62f*(.8f+.45f*nz_):1e6f;tcov=(1-ss(.34f,.52f,slope+.12f*(nz_-.5f)))*(1-ss(line*.86f,line*1.12f,hc+slope*300));if(PKH<=0)tcov=(1-ss(.5f,.7f,slope))*(1-.92f*ss(.585f,.61f,fbm(p.x*.0011f+CSEED,7,p.z*.0011f,3)));
  V rock=mix(v(.155f,.142f,.135f),v(.30f,.275f,.255f),fbm(p.x*.006f,p.y*.021f,p.z*.006f,5));V grassc=mix(v(.085f,.135f,.036f),v(.145f,.165f,.052f),nz_);V g=mix(rock,grassc,(1-ss(.22f,.40f,slope))*(1-ss(line*.95f,line*1.35f,hc)));f snow=PKH>0?ss(PKH*1.02f,PKH*1.42f,hc+260*(nz_-.5f))*ss(.60f,.34f,slope):0;g=mix(g,v(.86f,.89f,.95f),snow);
  f k=.030f;f cn=wor(p.x*k*2.4f,2,p.z*k*2.4f);f e2=2.2f;V tn=n;if(t<5200){tn=nrm(v(treeh(p.x-e2,p.z)-treeh(p.x+e2,p.z),e2*1.7f,treeh(p.x,p.z-e2)-treeh(p.x,p.z+e2)));tn=nrm(add(mul(tn,.75f),mul(n,.6f)));}else{f a=(rnd((int)floorf(p.x*.11f),3,(int)floorf(p.z*.11f))-.5f)*.7f,b=(rnd((int)floorf(p.x*.11f),9,(int)floorf(p.z*.11f))-.5f)*.7f;tn=nrm(add(n,v(a,0,b)));}
  f c3=fbm(p.x*.019f,11,p.z*.019f,6),c4=fbm(p.x*.0032f+9,4,p.z*.0032f,4);V leafc=mix(v(.026f,.060f,.020f),v(.080f,.135f,.036f),cl((c3-.5f)*3.2f+.42f,0,1)*.75f+.25f*cn);leafc=mix(leafc,v(.055f,.080f,.022f),ss(.5f,.7f,c4)*.5f);if(THEME==1)leafc=mix(leafc,v(.030f,.066f,.026f),.6f);V alb=mix(g,leafc,tcov);n=nrm(mix(n,tn,tcov));f nl=cl(dot(n,SUN),0,1);
  f sh=1;{f s=20+t*.004f;for(int i=0;i<26;i++){V q=add(p,mul(SUN,s));f hh=q.y-ter(q.x,q.z,7);if(hh<0){sh=0;break;}sh=fminf(sh,.35f+hh/s*9);s*=1.32f;if(q.y>PKH*2.4f+300)break;}sh=cl(sh,0,1);}
  f ao=lerp(1,cl(.35f+.45f*cn+.9f*(c3-.4f),.25f,1.15f),tcov)*(.62f+.38f*n.y);V am=mul(mix(v(.20f,.26f,.20f),v(.40f,.57f,.92f),.5f+.5f*n.y),ao*.95f);V c=mulv(alb,add(mul(SC,nl*sh/PI*(1+.15f*tcov)),am));if(tcov>0)c=add(c,mulv(mul(leafc,tcov*.35f*sh*cl(.4f-dot(n,SUN)*.5f+cl(dot(d,SUN),0,1)*.6f,0,1)),SC));
  f fogd=t/(PKH>0?27000.f:13500.f);f fg=1-expf(-powf(fogd,1.12f)*1.02f);fg*=expf(-fmaxf(p.y,0)/5200.f);V hz=clear_(nrm(v(d.x,.035f,d.z)));hz=mix(hz,v(.42f,.60f,.92f),.30f);*col=add(mul(c,1-fg),mul(hz,fg*.93f));return 1;}}
static V sea(V o,V d){f t=o.y/fmaxf(-d.y,1e-4f);V p=add(o,mul(d,t));f nx=0,nz=0,a=1,k=.05f;for(int i=0;i<6;i++){nx+=(n3(p.x*k,i*3.f,p.z*k*.6f)-.5f)*a;nz+=(n3(p.x*k+50,i*5.f,p.z*k*.6f)-.5f)*a;k*=2.1f;a*=.72f;if(k*t*.0006f>1)break;}V n=nrm(v(nx*.10f,1,nz*.10f));f c=cl(-dot(d,n),0,1);f F=.02f+.98f*powf(1-c,5);V r=add(d,mul(n,2*c));r.y=fabsf(r.y)+.20f;V sk=clear_(nrm(r));V deep=mix(v(.012f,.115f,.150f),v(.008f,.060f,.110f),ss(200,2600,t));V col=add(mul(sk,F),mul(deep,(1-F)*1.35f));f fg=1-expf(-t/26000.f);return mix(col,clear_(nrm(v(d.x,.02f,d.z))),fg);}
static void*work(void*a){long id=(long)a;for(int y=id;y<H_;y+=TH)for(int x=0;x<W_;x++){V acc=v(0,0,0);for(int q=0;q<4;q++){f u=(x+(q%2+.5f)/2)/W_,vv=1-(y+(q/2+.5f)/2)/H_;f el=elev(vv)*PI/180,az=u*PI;V d=v(cosf(el)*cosf(az),sinf(el),cosf(el)*sinf(az));V o=v(0,THEME==2?9:26,0);V c,m;
   if(march(o,d,&m))c=m;else if(THEME==2&&d.y<0)c=sea(o,d);else{V dd=d;if(dd.y<0)dd.y=0;c=clear_(nrm(dd));c=mix(c,v(1.02f,1.03f,1.06f),cirrus(d)*.62f);V cc;f T;clouds(o,d,&cc,&T,x*2+q%2,y*2+q/2);c=add(mul(c,T),cc);}acc=add(acc,c);}
  f*o=O+3*(y*(size_t)W_+x);o[0]=acc.x/4;o[1]=acc.y/4;o[2]=acc.z/4;}return 0;}
int main(int c,char**a){W_=atoi(a[1]);H_=atoi(a[2]);THEME=atoi(a[3]);TH=atoi(a[4]);COV=atof(a[5]);CSEED=atof(a[6]);f el=atof(a[7])*PI/180;SUN=v(cosf(el),sinf(el),0);
 if(THEME==0){PKH=0;HILLH=330;HD0=700;MD0=1e9;MD1=2e9;} if(THEME==1){PKH=2900;HILLH=170;HD0=700;MD0=3600;MD1=10500;} if(THEME==2){PKH=0;HILLH=0;HD0=1500;MD0=1e9;MD1=2e9;}
 O=calloc((size_t)W_*H_*3,4);pthread_t t[16];for(long i=0;i<TH;i++)pthread_create(t+i,0,work,(void*)i);for(int i=0;i<TH;i++)pthread_join(t[i],0);FILE*fp=fopen(a[8],"wb");fwrite(O,4,(size_t)W_*H_*3,fp);fclose(fp);return 0;}
