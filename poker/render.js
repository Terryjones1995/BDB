import {wagerPose,potSpot} from './wagers.mjs';
import {cardFace,chipArt,buttonArt,courtReady} from './cards.js';
import {felt,oval} from './felt.js';
import {layout} from './layout.js';
import {cardPose,prizePose} from './deal.mjs';

const mix=(a,b,t)=>a+(b-a)*t;
function planar(canvas){
  let key='',texture;
  return ({layout:L,prefs,state,me,lobby,plan})=>{
    const {w,h,chip,hole,portrait,deck,seats,gap,rival}=L;
    const d=Math.min(devicePixelRatio,2);
    canvas.width=w*d;canvas.height=h*d;
    const c=canvas.getContext('2d');c.scale(d,d);
    const frame=[w,h,prefs.felt,lobby].join();
    if(frame!==key){key=frame;texture=felt(L,prefs.felt,lobby)}
    const pack=Math.min(h*.132,w*(portrait ? 0.102:.066));
    function face(card,x,y,size,rot=0,width=1){
      c.save();c.translate(x*w,y*h);c.rotate(rot);c.scale(width,1);
      c.shadowBlur=7;c.shadowColor='#0008';c.shadowOffsetY=4;
      c.drawImage(cardFace(card,prefs.deck,prefs.four),-size/2,-size*.7,size,size*1.4);
      c.restore();
    }
    function deal(ms,cue,id,x,y,size,rot=0,hand=false){
      const {visible,travel,arc,turn,lift,up}=cardPose(cue,ms,hand);
      if(!visible)return;
      if(hand){
        x=mix(.5+Math.sign(rot)*rival*.71/w,x,lift);
        y=mix(.811,y,lift);
        size=mix(rival*1.42,size,lift);
      }
      face(turn<.5?-1:id,mix(deck[0],x,travel),mix(deck[1],y,travel)-arc*.075-up*.026,
        mix(pack,size,travel)*(1+up*.12),mix(.23,rot,travel)+arc*.55,Math.abs(Math.cos(Math.PI*turn)));
    }
    const button=buttonArt();
    function stack(x,y,i,n=1,spin=0,size=1){
      const width=chip*(i<0 ? 0.8:size);
      for(let j=0;j<n;j++){
        c.save();c.translate(x*w,y*h-width*.12*j);c.beginPath();
        c.ellipse(0,0,width*.5,width*.42,0,0,Math.PI*2);c.clip();
        c.scale(1,.84);c.rotate(spin);
        c.drawImage(i<0?button:chipArt(i),-width/2,-width/2,width,width);
        c.restore();
      }
    }
    return ms=>{
      c.clearRect(0,0,w,h);c.save();
      for(const [r,fill] of [[1.02,'#19151a'],[1,'#965f35'],[.989,'#372022'],[.905,'#bf9b61'],[.892,'#08312d']]){
        c.beginPath();
        for(let i=0;i<=160;i++){
          const [x,y]=oval(L,i*Math.PI/80,r);
          c.lineTo(x*w,y*h);
        }
        c.closePath();c.fillStyle=fill;c.fill();
      }
      c.clip();c.drawImage(texture,0,0,w,h);c.restore();
      face(-1,...deck,pack,.23);
      const cards=lobby?[51,38]:state.players[me].hole;
      if(lobby){
        stack(.235,.892,1,6);stack(.78,.89,3,8);
      }else{
        state.board.forEach((id,i)=>deal(ms,plan?.board[i],id,...L.board[i],gap*.89));
        state.players.forEach((p,i)=>{
          const loc=seats[i];
          if(i!==me&&!p.folded&&p.hole.length===2){
            p.hole.forEach((id,j)=>{
              const cue=plan?.holes[i][j];
              if(id<0&&!plan?.fresh)return;
              deal(ms,cue,id,loc.cards[0]+(j-.5)*rival*(id<0 ? .83:1.1)/w,loc.cards[1],rival,(j-.5)*.24);
            });
          }

          if(state.button===i)stack(...loc.dealer,-1);
        });
      }
      if(lobby||!state.players[me].folded){
        cards.forEach((id,i)=>deal(ms,plan?.holes[me][i],id,.5+(i-.5)*hole*.85/w,.9,hole,(i-.5)*.31,true));
      }
      if(!lobby){
        const bets=plan?.wagers.moves||[];
        const balance=(state.result?.pot??state.pot)-bets.reduce((n,m)=>n+(ms<m.end?m.amount:0),0);
        if(balance>0&&(plan?.prize==null||ms<plan.prize+355)){
          stack(...potSpot(L),balance>=500?4:1,Math.min(8,Math.ceil(balance/100)),0,.73);
        }
        for(const move of bets)move.tokens.forEach(({index,count},i)=>{
          const {x,y,lift,spin,visible}=wagerPose(L,me,move,i,move.tokens.length,ms);
          if(!visible)return;
          c.save();c.fillStyle='#0005';c.beginPath();
          c.ellipse(x*w,y*h,chip*.51,chip*.32,0,0,Math.PI*2);c.fill();c.restore();
          stack(x,y-lift*chip/h,index,count,spin,.91);
        });
      }
      if(plan?.prize!=null)for(const {seat} of state.result.awards){
        const [x,y]=seat===me?[.22,.87]:seats[seat].pos;
        for(let i=0;i<12;i++){
          const {travel,arc,spread,visible}=prizePose(ms,plan.prize,i);
          if(visible)stack(mix(L.pot[0],x,travel)+spread*chip*2.3/w,mix(L.pot[1],y,travel)-arc*chip*(1+i%4)/h,1+i%5);
        }
      }
    };
  };
}

export function renderer(stage,onLayout,onFrame){
  const flat=document.getElementById('flat'),canvas=document.getElementById('table');
  let render=planar(flat),last,drawFrame,frame,start=0,elapsed=0,idle,previousTime=0;
  // Keep the table alive without repainting the lobby, hidden tabs or the
  // reduced-motion table. Deal timing is independent of the idle frame rate.
  function breathe(now){
    if(!last||last.lobby||last.plan||canvas.hidden||BDB.reduced)return;
    if(now-previousTime>=1000/30){
      drawFrame?.(elapsed,now);previousTime=now;
    }
    idle=requestAnimationFrame(breathe);
  }
  function resumeTable(){
    cancelAnimationFrame(idle);
    if(!last?.plan&&!last?.lobby&&!canvas.hidden&&!BDB.reduced)idle=requestAnimationFrame(breathe);
  }
  flat.hidden=false;canvas.hidden=true;
  function repaint(){
    const w=stage.clientWidth,h=stage.clientHeight;
    if(!last||!w||!h)return;
    const L=layout(w,h,last.state?.players.length||6,last.me,last.lobby);
    drawFrame=render({...last,layout:L});
    drawFrame(elapsed);
    onLayout(L);resumeTable();
  }
  function tick(now){
    const plan=last.plan;
    elapsed=Math.max(0,now-start);
    drawFrame?.(elapsed);
    const done=elapsed>=plan.end;
    if(!done)frame=requestAnimationFrame(tick);
    else{
      last.plan=null;
      if(plan.fresh&&!flat.hidden)repaint();
      else resumeTable();
    }
    onFrame(plan,elapsed,done);
  }
  function display(data){
    const resume=data.plan&&last?.plan===data.plan;
    last=data;
    if(!resume){cancelAnimationFrame(frame);elapsed=0}
    repaint();
    if(!resume&&data.plan){
      start=performance.now();
      frame=requestAnimationFrame(tick);
    }
  }
  function fallback(){
    render=planar(flat);
    stage.classList.remove('live-table');
    canvas.hidden=true;flat.hidden=false;repaint();
  }
  canvas.addEventListener('webglcontextlost',fallback);
  if(!new URLSearchParams(location.search).has('2d')&&window.WebGL2RenderingContext){
    import('./scene.js').then(({createScene})=>{
      const scene=createScene(canvas);
      render=scene.show;
      canvas.hidden=false;flat.hidden=true;stage.classList.add('live-table');
      repaint();
    }).catch(error=>{console.warn('Using the flat table',error);fallback()});
  }
  new ResizeObserver(repaint).observe(stage);
  courtReady.then(repaint);
  return display;
}
