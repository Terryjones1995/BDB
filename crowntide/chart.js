import {ISLANDS} from './rules.mjs';
import {layout,sea,lanes,rng,TILT} from './world.js';

const $=id=>document.getElementById(id);
const colors=['blue','red','gold'];
const flat=new URLSearchParams(location.search).get('2d')==='1';

export function chart(pick,clear) {
  let width,height,sites,scene,screen,flight,frame;
  const buttons=ISLANDS.map(({name,beacon},i)=>{
    const button=document.createElement('button');
    button.type='button';
    button.id='isle-'+i;
    const marker=document.createElement('span'), label=document.createElement('span');
    marker.className='marker';
    label.className='label';
    label.textContent=name;
    button.append(marker,label);
    if (beacon) {
      const prize=$('captains').querySelector('.count svg').cloneNode(true);
      prize.classList.add('prize');
      button.append(prize);
    }
    button.onclick=()=>pick(i);
    button.onkeydown=e=>{
      const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
      if (!direction) return;
      e.preventDefault();
      const [x,y]=direction;
      const rank=j=>{
        const dx=sites[j].x-sites[i].x,dy=sites[j].y-sites[i].y;
        const dot=dx*x+dy*y;
        return dot>0 ? dot/Math.hypot(dx,dy):0;
      };
      const best=ISLANDS[i].neighbors.slice().sort((a,b)=>rank(b)-rank(a))[0];
      if (rank(best)>.4) buttons[best].focus();
    };
    $('islands').append(button);
    return button;
  });
  $('islands').onclick=e=>{if(e.target===$('islands'))clear()};
  const rand=rng(256);
  for (let i=0;i<52;i++){
    const star=document.createElement('i');
    Object.assign(star.style,{left:rand()*100+'%',top:rand()*100+'%',animationDelay:-rand()*5.4+'s'});
    $('sparkles').append(star);
  }
  function render() {
    if (!screen || !scene) return;
    let trip;
    if (flight) {
      const t=Math.min(1,(performance.now()-flight.start)/540);
      if (t<1) {
        trip={...flight,t};
        cancelAnimationFrame(frame);
        frame=requestAnimationFrame(render);
      } else flight=null;
    }
    scene.draw(screen.state,trip);
  }
  function paint() {
    if (!screen || !width) return;
    const {state,from,to,targets,names}=screen;
    lanes($('lanes'),width,height,sites,from,to,targets);
    buttons.forEach((b,i)=>{
      const {owner,ships}=state.islands[i], {name,beacon}=ISLANDS[i];
      b.className='isle '+(colors[owner]||'neutral');
      b.classList.toggle('beacon',beacon);
      b.classList.toggle('chosen',from===i);
      b.classList.toggle('aim',to===i);
      b.classList.toggle('target',to!==i&&targets.has(i));
      b.firstElementChild.textContent=ships;
      b.setAttribute('aria-label',[name,beacon?'lighthouse':'island',names[owner]||'neutral',ships+' ships',targets.has(i)?'reachable':''].filter(Boolean).join(', '));
      b.setAttribute('aria-pressed',from===i||to===i);
    });
  }
  function resize(){
    const host=$('stage');
    width=host.clientWidth;
    height=host.clientHeight;
    if (!width||!height) return;
    const reserve=parseFloat(getComputedStyle(host).getPropertyValue('--reserve'));
    sites=layout(width,Math.max(100,height-reserve));
    sites.filter(p=>p.decor&&p.y>height*.4).forEach(p=>p.y+=reserve);
    $('chart').classList.toggle('flat',!scene);
    sea($('water'),width,height,sites,!scene);
    buttons.forEach((b,i)=>{
      const {x,y,size,depth}=sites[i];
      Object.assign(b.style,{left:x+'px',top:y+'px',width:Math.max(36,2.02*size)+'px',height:Math.max(34,size*depth*TILT*2.1)+'px'});
      b.style.setProperty('--size',Math.min(29,Math.max(16,size*.374))+'px');
    });
    scene?.resize(width,height,sites);
    paint();
    render();
  }
  function fallback() {
    cancelAnimationFrame(frame);
    scene=null;
    $('land').hidden=true;
    resize();
  }
  $('land').addEventListener('webglcontextlost',fallback);
  if (!flat && window.WebGL2RenderingContext) {
    import('./scenery.js').then(({makeScene})=>{
      scene=makeScene($('land'));
      resize();
    }).catch(error=>{
      console.warn('Using flat chart',error);
      fallback();
    });
  }
  new ResizeObserver(resize).observe($('stage'));
  return {
    update(next){
      const changed=next.state!==screen?.state;
      screen=next;
      paint();
      if (changed) render();
    },
    animate(action,owner) {
      if (BDB.reduced || action?.to===undefined) return;
      const node=buttons[action.to];
      node.classList.add('bump');
      if (action.type==='sail' && scene) {
        flight={owner,from:action.from,to:action.to,start:performance.now()};
        render();
      }
    },
    stop() {
      flight=null;
      cancelAnimationFrame(frame);
    }
  };
}
