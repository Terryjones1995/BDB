import {surface} from './cards.js';

const cloth=[
  ['#147957','#06513f','#062e2b'],
  ['#1f6581','#0b3d61','#0c2032'],
  ['#984058','#662336','#31141d'],
];
const TAU=2*Math.PI;
export function oval(layout,t,scale=1){
  const {top,radius,portrait}=layout;
  const bottom=portrait?1.015:1.023;
  const power=portrait ? 0.8:.81;
  const x=Math.cos(t),y=Math.sin(t);
  return [.5+radius*Math.sign(x)*Math.pow(Math.abs(x),power)*scale,
    (top+bottom)/2+(bottom-top)/2*Math.sign(y)*Math.pow(Math.abs(y),power)*scale];
}
function grain(c,strength){
  const {width,height}=c.canvas;
  const image=c.getImageData(0,0,width,height),pixels=image.data;
  for(let i=0;i<pixels.length;i+=4){
    const amt=(Math.random()-.5)*strength;
    pixels[i]+=amt;pixels[i+1]+=amt;pixels[i+2]+=amt;
  }
  c.putImageData(image,0,0);
}
export function felt(layout,style,lobby){
  const {w,h,portrait,center,board,gap}=layout;
  const scale=Math.min(devicePixelRatio*1.2,1930/w,1450/h);
  const c=surface(Math.round(w*scale),Math.round(h*scale));
  c.scale(scale,scale);
  const pal=cloth[style];
  c.save();c.translate(w/2,h*.58);c.scale(w*.56,h*.52);
  const g=c.createRadialGradient(-.05,-.16,.01,0,0,1);
  g.addColorStop(0,pal[0]);g.addColorStop(.68,pal[1]);g.addColorStop(1,pal[2]);c.fillStyle=g;
  c.fillRect(-2,-2,4,4);c.restore();
  for(const [r,color,weight] of [[.872,'#e1bf71aa',1.5],[.858,'#ffe5a944',.9],[.703,'#e4e9bb49',1.5]]){
    c.beginPath();
    for(let i=0;i<=192;i++){
      const [u,v]=oval(layout,TAU*i/192,r);
      c.lineTo(u*w,v*h);
    }
    c.strokeStyle=color;c.lineWidth=weight;c.closePath();c.stroke();
  }
  if(!lobby){
    const width=gap*.92,height=gap*1.23;
    for(const [u,v] of board){
      c.beginPath();c.roundRect(u*w-width/2,v*h-height/2,width,height,width*.085);
      c.fillStyle='#00151725';c.fill();c.strokeStyle='#fff6b841';c.lineWidth=1.5;c.stroke();
    }
    c.save();
    c.translate(w*.5,h*center);
    c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#fff9c92c';c.font='bold '+gap*1.14+'px Georgia,serif';c.fillText('♠',0,gap*.02);
    c.font='bold '+gap*.245+'px Georgia,serif';c.letterSpacing=gap*.045+'px';
    c.fillText('VELVET',-gap*1.34,0);c.fillText('ACE',gap*1.27,0);
    c.restore();
  }
  c.save();c.textAlign='center';c.fillStyle='#fce9ab99';
  c.font='bold '+Math.max(8,Math.min(w*.011,h*.024))+'px Georgia,serif';
  c.letterSpacing=portrait?'1px':'3px';
  if(!lobby&&portrait)c.fillText('NO LIMIT  •  TEXAS HOLD’EM',w*.50,h*.627);
  c.restore();
  if(!lobby){
    c.save();
    for(const seat of layout.seats){
      if(!seat.rail)continue;
      const [x,y]=seat.rail;
      c.save();c.translate(x*w,y*h);c.scale(seat.body*.91,seat.body*.53);
      const shade=c.createRadialGradient(0,0,0,0,0,1);
      shade.addColorStop(0,'#00180fcc');shade.addColorStop(1,'#00180f00');
      c.fillStyle=shade;c.fillRect(-1,-1,2,2);c.restore();
    }
    c.restore();
  }
  grain(c,21);
  return c.canvas;
}
export function hideTexture(){
  const c=surface(512,256);
  c.fillStyle='#674137';c.fillRect(0,0,512,256);
  grain(c,34);
  return c.canvas;
}
export function shadowTexture(){
  const c=surface(128,128);
  const g=c.createRadialGradient(64,64,15,64,64,64);
  g.addColorStop(0,'#010408dc');g.addColorStop(1,'#0000');
  c.fillStyle=g;c.fillRect(0,0,128,128);
  return c.canvas;
}
