import {cardFace,chipArt,buttonArt,courtReady} from './cards.js';
import {felt,oval} from './felt.js';
import {layout} from './layout.js';

function planar(canvas){
  let key='',texture;
  return ({layout:L,prefs,state,me,lobby})=>{
    const {w,h,chip,hole,portrait,deck,seats,gap,rival}=L;
    const d=Math.min(devicePixelRatio,2);
    canvas.width=w*d;canvas.height=h*d;
    const c=canvas.getContext('2d');c.scale(d,d);
    const frame=[w,h,prefs.felt,lobby].join();
    if(frame!==key){key=frame;texture=felt(L,prefs.felt,lobby)}
    c.save();
    for(const [r,fill] of [[1.02,'#19151a'],[1,'#965f35'],[.989,'#372022'],[.905,'#bf9b61'],[.892,'#08312d']]){
      c.beginPath();
      for(let i=0;i<=160;i++){
        const [x,y]=oval(L,i*Math.PI/80,r);
        c.lineTo(x*w,y*h);
      }
      c.closePath();c.fillStyle=fill;c.fill();
    }
    c.clip();c.drawImage(texture,0,0,w,h);c.restore();
    function face(card,x,y,size,rot=0){
      c.save();c.translate(x*w,y*h);c.rotate(rot);
      c.shadowBlur=7;c.shadowColor='#0008';c.shadowOffsetY=4;
      c.drawImage(cardFace(card,prefs.deck,prefs.four),-size/2,-size*.7,size,size*1.4);
      c.restore();
    }
    function stack(x,y,i,n=1){
      const width=chip*(i<0 ? 0.8:1);
      for(let j=0;j<n;j++)c.drawImage(i<0?buttonArt():chipArt(i),x*w-width/2,y*h-width*.42-width*.12*j,width,width*.84);
    }
    face(-1,...deck,Math.min(h*.13,w*.074),.25);
    const cards=lobby?[51,38]:state.players[me].hole;
    if(lobby){
      stack(.235,.892,1,6);stack(.78,.89,3,8);
    }else{
      state.board.forEach((id,i)=>face(id,...L.board[i],gap*.89));
      state.players.forEach((p,i)=>{
        const loc=seats[i];
        if(i!==me&&!p.folded&&p.hole.length===2){
          p.hole.forEach((id,j)=>face(id,loc.cards[0]+(j-.5)*rival*.83/w,loc.cards[1],rival,(j-.5)*.24));
        }
        if(p.bet)stack(...loc.bet,3,2);
        if(state.button===i)stack(...loc.dealer,-1);
      });
    }
    if(lobby||!state.players[me].folded){
      cards.forEach((id,i)=>face(id,.5+(i-.5)*hole*.85/w,.9,hole,(i-.5)*.31));
    }
  };
}

export function renderer(stage,onLayout){
  const flat=document.getElementById('flat'),canvas=document.getElementById('table');
  let render=planar(flat),last=null;
  flat.hidden=false;canvas.hidden=true;
  function display(data){
    const w=stage.clientWidth,h=stage.clientHeight;
    if(!w||!h)return;
    last=data;
    const L=layout(w,h,data.state?.players.length||6,data.me,data.lobby);
    render({...data,layout:L});
    onLayout(L);
  }
  function repaint(){if(last)display({...last,animate:false})}
  function fallback(){
    render=planar(flat);
    canvas.hidden=true;flat.hidden=false;repaint();
  }
  canvas.addEventListener('webglcontextlost',fallback);
  if(!new URLSearchParams(location.search).has('2d')&&window.WebGL2RenderingContext){
    import('./scene.js').then(({createScene})=>{
      const scene=createScene(canvas);
      render=scene.show;
      canvas.hidden=false;flat.hidden=true;
      repaint();
    }).catch(error=>{console.warn('Using the flat table',error);fallback()});
  }
  new ResizeObserver(repaint).observe(stage);
  courtReady.then(repaint);
  return display;
}
