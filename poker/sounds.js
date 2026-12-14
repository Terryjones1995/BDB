// Short, locally synthesized card slides and ceramic chip clicks.
let context;
export function unlock(){
  if(BDB.sfx.muted)return;
  try{
    context??=new AudioContext();
    if(context.state==='suspended')context.resume().catch(()=>{});
  }catch{}
}
function tone(freq,delay,length,volume,type='sine'){
  if(!context||BDB.sfx.muted)return;
  const o=context.createOscillator(),g=context.createGain(),t=context.currentTime+delay;
  o.type=type;o.frequency.value=freq;
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.002);
  g.gain.exponentialRampToValueAtTime(.0001,t+length);
  o.connect(g).connect(context.destination);o.start(t);o.stop(t+length+.01);
}
export function chips(){
  for(const [index,f] of [1175,2250,1600].entries()){
    tone(f,index*.032,.071,.053);tone(f*2.1,index*.032,.05,.012);
  }
}
export function deal(count){
  if(!context||BDB.sfx.muted)return;
  const buf=context.createBuffer(1,Math.floor(context.sampleRate*.13),context.sampleRate);
  const data=buf.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  for(let i=0;i<count;i++){
    const source=context.createBufferSource(),filter=context.createBiquadFilter(),g=context.createGain();
    const t=context.currentTime+i*.095;
    source.buffer=buf;
    filter.type='bandpass';filter.frequency.setValueAtTime(2900,t);filter.frequency.linearRampToValueAtTime(480,t+.08);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.12,t+.022);g.gain.exponentialRampToValueAtTime(.0001,t+.125);
    source.connect(filter).connect(g).connect(context.destination);source.start(t);
  }
}
export function win(){[391.99,493.88,587.33,783.99].forEach((f,i)=>tone(f,i*.092,.49,.09,'triangle'))}
export function tick(){tone(680,0,.09,.06);tone(1460,0,.05,.019)}
