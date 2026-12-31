// small position based cloth solver: settles garments on a posed body
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef float f; static f mx2(f a,f b){return a>b?a:b;}
#define V(a,i) (a+3*(i))
#define D(x,y) (x[0]*y[0]+x[1]*y[1]+x[2]*y[2])
static void closest(const f*p,const f*a,const f*b,const f*c,f*o,f*w){ // closest point on a triangle
  f ab[3],ac[3],ap[3]; for(int k=0;k<3;k++){ab[k]=b[k]-a[k];ac[k]=c[k]-a[k];ap[k]=p[k]-a[k];}
  f d1=D(ab,ap),d2=D(ac,ap); if(d1<=0&&d2<=0){w[0]=1;w[1]=w[2]=0;goto e;}
  {f bp[3];for(int k=0;k<3;k++)bp[k]=p[k]-b[k];f d3=D(ab,bp),d4=D(ac,bp); if(d3>=0&&d4<=d3){w[1]=1;w[0]=w[2]=0;goto e;}
   f vc=d1*d4-d3*d2; if(vc<=0&&d1>=0&&d3<=0){f v=d1/(d1-d3);w[0]=1-v;w[1]=v;w[2]=0;goto e;}
   f cp[3];for(int k=0;k<3;k++)cp[k]=p[k]-c[k];f d5=D(ab,cp),d6=D(ac,cp); if(d6>=0&&d5<=d6){w[2]=1;w[0]=w[1]=0;goto e;}
   f vb=d5*d2-d1*d6; if(vb<=0&&d2>=0&&d6<=0){f v=d2/(d2-d6);w[0]=1-v;w[2]=v;w[1]=0;goto e;}
   f va=d3*d6-d5*d4; if(va<=0&&(d4-d3)>=0&&(d5-d6)>=0){f v=(d4-d3)/((d4-d3)+(d5-d6));w[1]=1-v;w[2]=v;w[0]=0;goto e;}
   f den=1/(va+vb+vc),v=vb*den,u=vc*den; w[0]=1-v-u;w[1]=v;w[2]=u;}
  e: for(int k=0;k<3;k++)o[k]=a[k]*w[0]+b[k]*w[1]+c[k]*w[2];
}
typedef struct{int n; f h; int H; int*head,*next;}Grid;
static unsigned hs(int x,int y,int z,int H){return ((unsigned)(x*73856093)^(unsigned)(y*19349663)^(unsigned)(z*83492791))%H;}
static void gbuild(Grid*g,const f*x,int n,f h){g->n=n;g->h=h;g->H=n*2+7;g->head=realloc(g->head,sizeof(int)*g->H);g->next=realloc(g->next,sizeof(int)*n);memset(g->head,-1,sizeof(int)*g->H);
  for(int i=0;i<n;i++){unsigned q=hs((int)floorf(x[3*i]/h),(int)floorf(x[3*i+1]/h),(int)floorf(x[3*i+2]/h),g->H);g->next[i]=g->head[q];g->head[q]=i;}}
void settle(int n,f*x,const f*wi,int m,const int*E,const f*L,const f*comp,const f*goal1,int ramp,int nb,const f*bx,const f*bn,int nt,const int*T,const int*vtS,const int*vtI,
  int steps,int iters,f dt,f g,f damp,f thick,f fric,f selfd,const int*ringS,const int*ringI,const f*thickv,f comprs,const int*cm,const int*bm,const f*maxd){
  f*v=calloc(3*n,sizeof(f)),*p=malloc(3*n*sizeof(f)),*g0=malloc(3*n*sizeof(f)),*lam=malloc(m*sizeof(f)); memcpy(g0,x,3*n*sizeof(f));
  Grid G={0},S={0}; gbuild(&G,bx,nb,.03f); f*cp=malloc(3*n*sizeof(f)),*cn=malloc(3*n*sizeof(f)); char*has=malloc(n);
  for(int s=0;s<steps;s++){
    f a=ramp>0?(s+1)/(f)ramp:1; if(a>1)a=1; a=a*a*(3-2*a);
    for(int i=0;i<n;i++) for(int k=0;k<3;k++){ if(wi[i]==0)p[3*i+k]=g0[3*i+k]*(1-a)+goal1[3*i+k]*a; else{ v[3*i+k]*=damp; if(k==1)v[3*i+k]-=g*dt; p[3*i+k]=x[3*i+k]+v[3*i+k]*dt; } }
    for(int i=0;i<n;i++){ has[i]=0; f*q=V(p,i); f best=1e9; int bi=-1; int cx=(int)floorf(q[0]/G.h),cy=(int)floorf(q[1]/G.h),cz=(int)floorf(q[2]/G.h);
      for(int r=1;r<=2&&bi<0;r++) for(int X=-r;X<=r;X++)for(int Y=-r;Y<=r;Y++)for(int Z=-r;Z<=r;Z++) for(int j=G.head[hs(cx+X,cy+Y,cz+Z,G.H)];j>=0;j=G.next[j]){ if(cm&&!(cm[i]&bm[j]))continue; f d=0;for(int k=0;k<3;k++){f e=q[k]-bx[3*j+k];d+=e*e;} if(d<best){best=d;bi=j;}}
      if(bi<0||best>.0064f)continue; f bd=1e9; for(int t=vtS[bi];t<vtS[bi+1];t++){const int*tr=T+3*vtI[t]; f o[3],w[3]; closest(q,V(bx,tr[0]),V(bx,tr[1]),V(bx,tr[2]),o,w); f d=0;for(int k=0;k<3;k++)d+=(q[k]-o[k])*(q[k]-o[k]); if(d<bd){bd=d;f l=0;for(int k=0;k<3;k++){cp[3*i+k]=o[k];cn[3*i+k]=bn[3*tr[0]+k]*w[0]+bn[3*tr[1]+k]*w[1]+bn[3*tr[2]+k]*w[2];l+=cn[3*i+k]*cn[3*i+k];} l=1/sqrtf(l+1e-12f);for(int k=0;k<3;k++)cn[3*i+k]*=l; has[i]=1;}} }
    memset(lam,0,m*sizeof(f)); f idt2=1/(dt*dt);
    for(int it=0;it<iters;it++){
      for(int e=0;e<m;e++){int i=E[2*e],j=E[2*e+1]; f wa=wi[i],wb=wi[j],ws=wa+wb; if(ws==0)continue; f*pa=V(p,i),*pb=V(p,j); f d[3],l=0;for(int k=0;k<3;k++){d[k]=pa[k]-pb[k];l+=d[k]*d[k];} l=sqrtf(l)+1e-9f; f C=l-L[e]; f al=comp[e]; if(C<0)al*=comprs; al*=idt2; f dl=(-C-al*lam[e])/(ws+al); lam[e]+=dl; f s_=dl/l; for(int k=0;k<3;k++){pa[k]+=wa*s_*d[k];pb[k]-=wb*s_*d[k];}}
      for(int i=0;i<n;i++) if(has[i]&&wi[i]>0){ f*q=V(p,i),*o=V(cp,i),*nr=V(cn,i); f sd=0;for(int k=0;k<3;k++)sd+=(q[k]-o[k])*nr[k]; f th=thick+(thickv?thickv[i]:0); if(sd<th){f c=th-sd; for(int k=0;k<3;k++)q[k]+=c*nr[k]; f dx[3],dn=0;for(int k=0;k<3;k++)dx[k]=q[k]-x[3*i+k]; for(int k=0;k<3;k++)dn+=dx[k]*nr[k]; f tl=0;f tt[3];for(int k=0;k<3;k++){tt[k]=dx[k]-dn*nr[k];tl+=tt[k]*tt[k];} tl=sqrtf(tl); f mx=fric*c; f r=tl>1e-9f?mx2(0,1-mx/tl):0; for(int k=0;k<3;k++)q[k]-=tt[k]*(1-r)*.5f;} }
      if(selfd>0&&it%4==3){ gbuild(&S,p,n,selfd*1.6f); for(int i=0;i<n;i++){ f*q=V(p,i); int cx=(int)floorf(q[0]/S.h),cy=(int)floorf(q[1]/S.h),cz=(int)floorf(q[2]/S.h);
          for(int X=-1;X<=1;X++)for(int Y=-1;Y<=1;Y++)for(int Z=-1;Z<=1;Z++) for(int j=S.head[hs(cx+X,cy+Y,cz+Z,S.H)];j>=0;j=S.next[j]) if(j>i){ f d[3],l=0;for(int k=0;k<3;k++){d[k]=q[k]-p[3*j+k];l+=d[k]*d[k];} if(l<selfd*selfd&&l>1e-12f){ int nbh=0; for(int r=ringS[i];r<ringS[i+1];r++) if(ringI[r]==j){nbh=1;break;} if(nbh)continue; l=sqrtf(l); f ws=wi[i]+wi[j]; if(ws==0)continue; f c=(selfd-l)/l/ws*.5f; for(int k=0;k<3;k++){q[k]+=wi[i]*c*d[k];p[3*j+k]-=wi[j]*c*d[k];} } } } }
    }
    if(maxd) for(int i=0;i<n;i++) if(wi[i]>0){ f*q=V(p,i); f d[3],l=0; for(int k=0;k<3;k++){d[k]=q[k]-goal1[3*i+k]; l+=d[k]*d[k];} l=sqrtf(l); if(l>maxd[i]) for(int k=0;k<3;k++) q[k]=goal1[3*i+k]+d[k]*maxd[i]/l; }   // never far from where the body carries it
    for(int i=0;i<3*n;i++){v[i]=(p[i]-x[i])/dt; x[i]=p[i];}
    for(int i=0;i<n;i++){f*q=V(v,i);f l=sqrtf(D(q,q)); if(l>1.5f)for(int k=0;k<3;k++)q[k]*=1.5f/l;}
  }
  free(v);free(p);free(g0);free(lam);free(cp);free(cn);free(has);free(G.head);free(G.next);free(S.head);free(S.next);
}
