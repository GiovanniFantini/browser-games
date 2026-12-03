import { scoreHand } from './score.js';

const DECK = Array.from({length:40}, (_, id) => id);
const LIMIT = 15;

// Distribuzione condizionata alla mano visibile e allo stato pubblico del posto.
function possibleHands(player, unseen) {
  if (player.cards[0] !== null) return [{first:null, score:scoreHand(player.cards)}];
  return unseen.map(first=>({first,score:scoreHand([first,...player.cards.slice(1)])}))
    .filter(hand=>!hand.score.bust);
}

function bankPayoffs(view, unseen, hard) {
  const values = Array(LIMIT + 2).fill(0);
  for (const [seat,player] of view.players.entries()) {
    if (seat===view.bank || player.status!=='stood' || !player.bet) continue;
    const hands=possibleHands(player,unseen);
    const weights=hands.map(({score})=>hard && score.half<9 ? 0.4 : 1);
    const mass=weights.reduce((a,b)=>a+b,0);
    for(let i=0;i<hands.length;i++){
      const {half,royal}=hands[i].score;
      const weight=player.bet*weights[i]/mass;
      for(let total=0;total<=LIMIT;total++) values[total]+=weight*(total>=half ? 1 : royal ? -2 : -1);
      values[LIMIT+1]-=weight*(royal?2:1);
    }
  }
  return score=>values[score.bust?LIMIT+1:score.half];
}

// Stima del totale finale del banco. Su un totale basso può pescare;
// il campionamento delle due carte non ripete la stessa identità.
function guestPayoffs(view, unseen) {
  const distribution=Array(LIMIT+2).fill(0);
  const banker=view.players[view.bank];
  const hands=possibleHands(banker,unseen);
  for(const {first,score} of hands){
    if(score.half>=10 || !unseen.length){distribution[score.half]++;continue;}
    const cards=first===null ? banker.cards : [first,...banker.cards.slice(1)];
    const count=unseen.length-Number(first!==null);
    if(!count){distribution[score.half]++;continue;}
    for(const id of unseen){
      if(id===first)continue;
      const after=scoreHand([...cards,id]);
      distribution[after.bust?LIMIT+1:after.half]+=1/count;
    }
  }
  const winProb=[];
  let wins=distribution[LIMIT+1];
  for(let total=0;total<=LIMIT;total++){
    winProb[total]=wins/hands.length;
    wins+=distribution[total];
  }
  return score=>score.bust ? -1 : (score.royal ? 3 : 2)*winProb[score.half]-1;
}

function drawValue(cards, unseen, payoff, lookAhead) {
  let total=0;
  for(const id of unseen){
    const hand=[...cards,id],score=scoreHand(hand);
    let value=payoff(score);
    if(lookAhead && !score.bust && score.half<LIMIT && unseen.length>1){
      let next=0;
      for(const second of unseen) if(second!==id) next+=payoff(scoreHand([...hand,second]));
      value=Math.max(value,next/(unseen.length-1));
    }
    total+=value;
  }
  return total/unseen.length;
}

export function chooseNpcAction(view) {
  const {phase,turn:seat,bank,players,legal,npcRoll=0.5,difficulty='media'}=view;
  if(seat==null)return null;
  if(phase==='bet' && legal.bet && legal.minBet<=legal.maxBet){
    const {minBet,maxBet}=legal;
    const balance=players[seat].balance;
    const deficit=Math.max(...players.map(p=>p.balance))-balance;
    const base=difficulty==='facile'?2:difficulty==='media'?1+Math.min(4,Math.floor(deficit/Math.max(3,9-view.round))):
      1+Math.min(4,Math.floor(deficit/Math.max(1,9-view.round)));
    const amount=Math.max(minBet,Math.min(maxBet,Math.min(base,maxBet)+Math.floor(npcRoll*3)-1));
    return {type:'bet',seat,amount};
  }
  if(phase!=='play' && phase!=='bank')return null;
  if(!legal.stand)return legal.hit?{type:'hit',seat}:null;
  const stand={type:'stand',seat};
  if(!legal.hit)return stand;
  const cards=players[seat].cards,current=scoreHand(cards);
  if(current.bust || current.half===LIMIT)return stand;
  if(difficulty==='facile')return current.half<13?{type:'hit',seat}:stand;

  const seen=new Set(players.flatMap(p=>p.cards));
  const unseen=DECK.filter(id=>!seen.has(id));
  if(!unseen.length)return stand;
  const hard=difficulty==='difficile';
  const payoff=seat===bank ? bankPayoffs(view,unseen,hard) : guestPayoffs(view,unseen);
  return drawValue(cards,unseen,payoff,hard)>payoff(current)+1e-9 ? {type:'hit',seat} : stand;
}
