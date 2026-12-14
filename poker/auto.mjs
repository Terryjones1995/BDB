// One deadline per completed hand. A dialog, background tab or late card
// reveal can delay a deal without restarting the seven seconds.
export const NEXT_HAND_DELAY=7000;
export function autoHands({next,tick=()=>{}}){
  let hand,deadline=0,timer,fired=false,paused=false;
  function reset(){
    clearTimeout(timer);
    hand=undefined;deadline=0;fired=false;paused=false;
  }
  function attempt(){
    if(paused||fired)return;
    if(Date.now()<deadline)return count();
    const id=hand;
    fired=true;
    tick(0);
    // A successful submission owns the transition until a new snapshot.
    // A temporary refusal must leave the old hand eligible for another try.
    if(next()===false&&id===hand){
      fired=false;
      if(!paused)timer=setTimeout(attempt,500);
    }
  }
  function count(){
    clearTimeout(timer);
    const left=Math.max(0,deadline-Date.now());
    const seconds=Math.ceil(left/1000);
    if(seconds)tick(seconds);
    // Never deal within a UI repaint, even when returning from a hidden tab.
    timer=setTimeout(attempt,seconds?left-(seconds-1)*1000:0);
  }
  function update({id,canDeal,enabled,paused:hold=false,waitUntil=0}){
    if(hand!==id){reset();hand=id}
    clearTimeout(timer);
    if(!canDeal||!enabled){deadline=0;paused=true;return}
    if(fired)return;
    deadline=Math.max(deadline||Date.now()+NEXT_HAND_DELAY,waitUntil);
    paused=hold;
    if(!paused)count();
  }
  return {update,reset};
}
