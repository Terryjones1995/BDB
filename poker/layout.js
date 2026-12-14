// Seat coordinates are relative to the viewer. The near edge is always yours.
export function layout(w,h,n,me,lobby){
  const portrait=w<h*1.13;
  const small=w<650;
  const tight=portrait&&h/w<1.45;
  const positions=portrait?
    [[.15,tight ? 0.675:.635],[.135,tight ? 0.285:.321],[.50,.122],[.865,tight ? 0.285:.321],[.85,tight ? 0.675:.635]]:
    [[.105,.568],[.221,.265],[.50,.169],[.779,.265],[.895,.568]];
  const sets={2:[2],3:[1,3],4:[0,2,4],5:[0,1,3,4],6:[0,1,2,3,4]};
  const seatList=[];
  const center=portrait ? 0.484:.518;
  const gap=Math.min(w*(portrait ? 0.149:.076),h*(portrait ? 0.115:.16));
  const board=Array.from({length:5},(_,i)=>[.5+(i-2)*gap/w,center]);
  seatList[me]={pos:[.5,.92],cards:[.5,.90],bet:[.5,portrait ? 0.652:.703],dealer:[.61,.685]};
  for(const [k,index] of sets[n].entries()){
    const seat=(me+k+1)%n;
    const [x,y]=positions[index];
    const close=index===0||index===4;
    const mid=index===2;
    const sign=Math.sign(.5-x);
    const cards=portrait?
      [x+sign*(close ? 0.157:.14),y+(mid ? 0.122:close?-.012:-.024)]:
      [x+sign*(close ? 0.1:.073),y+(mid ? 0.142:close?-.032:.084)];
    const bet=mid?(portrait?[.625,.32]:[.617,.353]):portrait?
      [x+sign*(close ? 0.208:.197),close ? 0.579:mid ? 0.308:.343]:
      [x+sign*(close ? 0.168:.134),close ? 0.566:mid ? 0.364:.389];
    const dealer=[cards[0]+(sign||1)*(portrait ? 0.094:.052),cards[1]+(close ? 0.012:0)];
    seatList[seat]={pos:[x,y],cards,bet,dealer};
  }
  const top=lobby?(portrait ? 0.353:.355):(portrait ? 0.158:.177);
  return {w,h,portrait,small,top,seats:seatList,center,board,gap,
    chip:Math.max(13,Math.min(w*(portrait ? 0.054:.031),h*.071)),
    hole:Math.min(w*(portrait ? 0.26:.134),h*(portrait ? 0.217:.237)),
    rival:Math.min(w*(portrait ? 0.067:.038),h*.077),
    deck:portrait?[.18,.785]:[.138,.744],
    pot:portrait?[.5,.37]:[.5,.363],
    radius:lobby ? 0.62:portrait ? 0.505:.481};
}
