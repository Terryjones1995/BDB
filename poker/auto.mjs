// Only the offline table or the host advances a hand. Repeated room updates
// and show/muck decisions retain the same deadline for that hand.
export const NEXT_HAND_DELAY=7000;
export function autoHands({next,tick=()=>{}}){
  let hand,deadline=0,timer,fired=false;
  function stop(){
    clearTimeout(timer);
    deadline=0;
  }
  function reset(){
    stop();
    hand=undefined;
    fired=false;
  }
  function count(){
    clearTimeout(timer);
    const left=Math.max(0,deadline-Date.now());
    const seconds=Math.ceil(left/1000);
    tick(seconds);
    // Never deal inside a UI repaint, even if a background tab wakes late.
    timer=setTimeout(()=>{
      if(Date.now()<deadline)return count();
      fired=true;
      if(seconds)tick(0);
      next();
    },seconds?left-(seconds-1)*1000:0);
  }
  function update({id,canDeal,enabled,waitUntil=0}){
    if(hand!==id){reset();hand=id}
    if(!canDeal||!enabled)return stop();
    if(fired)return;
    deadline=Math.max(deadline||Date.now()+NEXT_HAND_DELAY,waitUntil);
    count();
  }
  return {update,reset};
}
