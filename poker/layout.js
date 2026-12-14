// Projected rail positions relative to the viewer. Every player is seated
// at the near edge of their own screen.
export function layout(w,h,n,me,lobby){
  const portrait=w<h*1.13,small=w<650;
  const places=portrait?
    [[.134,.718],[.162,.345],[.50,.232],[.838,.345],[.866,.718]]:
    [[.085,.591],[.25,.393],[.50,.328],[.75,.393],[.915,.591]];
  const sets={2:[2],3:[1,3],4:[0,2,4],5:[0,1,3,4],6:[0,1,2,3,4]};
  const seats=[];
  const center=portrait ? .506:.598;
  const gap=Math.min(w*(portrait ? .148:.078),h*(portrait ? .114:.144));
  const chip=Math.max(13,Math.min(w*(portrait ? .055:.033),h*.071));
  const board=Array.from({length:5},(_,i)=>[.5+(i-2)*gap/w,center]);
  seats[me]={pos:[.5,.92],cards:[.5,.90],bet:[.5,portrait ? .667:.722],
    dealer:[.64,.716],bank:portrait?[.256,.73]:[.238,.815]};
  for(const [k,index] of sets[n].entries()){
    const seat=(me+k+1)%n,[x,y]=places[index];
    const close=index===0||index===4,mid=index===2;
    const sign=Math.sign(.5-x);
    let body=Math.min(w*(portrait ? (mid ? .33:.294) : (close ? .22:.202)),
       h*(portrait ? (mid ? .186:.211) : close ? .382:mid ? .303:.345));
    const rail=[x,y-Math.min(portrait?16:19,h*.04)/h];
    if(portrait&&close)body=Math.min(body,h*.137);
    if(portrait&&mid)body=Math.min(body,Math.max(36,rail[1]*h-38));
    const cards=portrait?
      [x+sign*(close ? .175:.132),y+(mid ? .102:close?-.018:-.036)]:
      [x+sign*(close ? .121:.082),y+(mid ? .069:close?-.004:.071)];
    const bet=mid?(portrait?[.5,.314]:[.555,.396]):portrait?
      [x+sign*(close ? .205:.177),close ? .624:.373]:
      [x+sign*(close ? .173:.1),close ? .617:.463];
    const bank=mid?(portrait?[.396,.309]:[.406,.371]):portrait?
      [x+sign*.136,y+(close ? .016:.018)]:[x+sign*(close ? .091:.018),y+(close ? .056:.065)];
    const dealer=mid?[.59,portrait ? .31:.408]:
      [x+sign*(portrait ? .137:.072),y+(close ? .052:.032)];
    seats[seat]={pos:[x,y],rail,body,cards,bet,bank,dealer,sign,close,mid};
  }
  const top=lobby?(portrait ? .353:.355):(portrait ? .212:.281);
  return {w,h,portrait,small,top,seats,center,board,gap,chip,
    hole:Math.min(w*(portrait ? .26:.134),h*(portrait ? .217:.245)),
    rival:Math.min(w*(portrait ? .067:.038),h*.073),
    deck:portrait?[.19,.812]:[.118,.78],
    pot:portrait?[.5,.405]:[.5,.446],
    radius:lobby ? .62:portrait ? .535:.523};
}
