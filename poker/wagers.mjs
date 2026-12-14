// Deterministic chip-flight plans shared by the flat and 3D table renderers.
// The first six chip faces are the regular denominations; index 6 is the
// one-chip denomination used for odd blinds and custom stakes.
const CHIP_VALUES = [5, 25, 50, 100, 500, 1000, 1];
const ACTION_DURATION = 720;
const FRESH_DURATION = 780;
const MAX_TABLE_CHIPS = 60_000;
const MAX_REPRESENTATIVE_STACKS = 12;
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));


// Small wagers separate into individual pieces. Bigger bets leave the
// rail as staggered groups, with no more than six chips in a stack.
function chipTokens(amount) {
  // A real table can now carry more than the old animation budget. Keep the
  // wager's exact amount on the move for labels and pot accounting, but use a
  // fixed visual sample so a large bankroll cannot allocate thousands of chip
  // meshes or canvas stacks.
  if (amount > MAX_TABLE_CHIPS) {
    const units = Math.min(MAX_REPRESENTATIVE_STACKS * 6, Math.floor(amount / CHIP_VALUES[5]));
    const stacks = Array.from({ length: Math.floor(units / 6) }, () => ({ index: 5, count: 6 }));
    const remainder = units % 6;
    if (remainder) stacks.push({ index: 5, count: remainder });
    return stacks;
  }
  const tokens=[];
  const order=amount<=100?[2,1,0,6]:[5,4,3,2,1,0,6];
  for(const index of order){
    const value=CHIP_VALUES[index];
    let n=Math.floor(amount/value);
    if(index===2 && amount<=100 && !tokens.length && !(amount%50))n--;
    if(n<=0)continue;
    amount-=n*value;
    const portion=Math.min(6,Math.ceil(n/4));
    while(n){
      const count=Math.min(n,portion);
      tokens.push({index,count});n-=count;
    }
  }
  return tokens;
}

function paidMoves(old,next){
  if (!Array.isArray(next?.players)) return [];
  const fresh=!old||old.hand!==next.hand;
  if(!fresh&&old.result)return [];
  const moves=[];
  next.players.forEach((player,seat)=>{
    if (!player || typeof player !== 'object') return;
    const before=Array.isArray(old?.players) ? old.players[seat] : undefined;
    if(player.last==='Left')return;
    if(!fresh&&!before)return;
    // Settlement zeroes both bet and total. Recover each payment from
    // stacks before payout, including a short all-in with an uncalled refund.
    let amount;
    if(next.result&&before){
      const awards=Array.isArray(next.result.awards) ? next.result.awards : [];
      const won=awards.find(a=>a?.seat===seat)?.amount??0;
      amount=before.stack-player.stack+won;
    }else if(fresh)amount=player.bet;
    else amount=player.total-before.total;
    if(Number.isSafeInteger(amount)&&amount>0)moves.push({seat,amount});
  });
  return moves;
}

export function wagerPlan(old, next) {
  if (!Array.isArray(next?.players) || !next.players.length) return { moves: [], end: 0 };
  const fresh = !old || old.hand !== next.hand;
  const payments = paidMoves(old, next);
  const duration = fresh ? FRESH_DURATION : ACTION_DURATION;
  const spacing = fresh ? 80 : 45;
  const moves = payments.map(({ seat, amount }, order) => ({
    seat,
    amount,
    start: order * spacing,
    end: order * spacing + duration,
    tokens: chipTokens(amount),
  }));
  return {
    moves,
    end: moves.reduce((latest, move) => Math.max(latest, move.end), 0),
  };
}

export function potSpot(L, column = 0) {
  const width = Math.max(1, Number(L?.w) || 1);
  const chip = Math.max(1, Number(L?.chip) || 1);
  const [u, v] = L?.pot ?? [.5, .363];
  const clearance = Math.max(L?.portrait ? 50 : 64, chip * 1.85);
  const x = u - (clearance + chip * (.44 + (column % 3) * .66)) / width;
  const y = v + ((column % 3) - 1) * .011;
  return [clamp(x), clamp(y)];
}

export function wagerPose(L, me, move, index, count, ms) {
  const {w:width,h:height}=L;
  const seat = L.seats[move.seat]??L.seats[me];
  const origin = seat.bank;
  const line = seat.bet;
  const target = potSpot(L, index % 3);
  const {start,end}=move;
  const delay=index*Math.min(58,245/Math.max(1,count-1));
  const t=clamp((ms-start-delay)/(end-start-delay));
  const travel=t*t*(3-2*t);
  const arc=Math.sin(Math.PI*t);
  const spread=(index-(count-1)/2)*Math.min(.83,3.5/count);
  const bend=spread*arc*L.chip;
  const dx=(target[0]-origin[0])*width,dy=(target[1]-origin[1])*height;
  const length=Math.max(1,Math.hypot(dx,dy));
  const a=1-travel;
  const curve=i=>a*a*origin[i]+2*a*travel*line[i]+travel*travel*target[i];
  // A short skip on contact dies out before the chip joins the pile.
  const skip=t>.76 ? .125*Math.sin((t-.76)*Math.PI/.24):0;
  return {
    x:clamp(curve(0)-dy/length*bend/width),
    y:clamp(curve(1)+dx/length*bend/height),
    lift:Math.max(0,Math.sin(Math.min(1,t/.76)*Math.PI))*(.55+.15*(index%3))+skip,
    spin:(index%2?-1:1)*(travel*4.8+index*.47),
    visible:ms>=start+delay&&ms<end,
  };
}

export { CHIP_VALUES };
