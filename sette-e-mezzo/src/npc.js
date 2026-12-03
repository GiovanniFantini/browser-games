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
  const opponents = [];
  for (const [seat, player] of view.players.entries()) {
    if (seat === view.bank || player.status !== 'stood' || !player.bet) continue;
    const hands = possibleHands(player, unseen);
    const total = new Float64Array(LIMIT + 2);
    const byFirst = new Map();
    let mass = 0;
    for (const { first, score } of hands) {
      const weight = hard && score.half < 9 ? 0.4 : 1;
      const outcomes = new Float64Array(total.length);
      for (let half = 0; half < total.length; half++) {
        const wins = half <= LIMIT && half >= score.half;
        outcomes[half] = weight * (wins ? 1 : score.royal ? -2 : -1);
        total[half] += outcomes[half];
      }
      mass += weight;
      byFirst.set(first, { outcomes, weight });
    }
    opponents.push({ stake: player.bet, total, mass, byFirst });
  }
  return (score, first, second) => {
    const half = score.bust ? LIMIT + 1 : score.half;
    let payoff = 0;
    for (const opponent of opponents) {
      const one = opponent.byFirst.get(first);
      const two = opponent.byFirst.get(second);
      const mass = opponent.mass - (one?.weight ?? 0) - (two?.weight ?? 0);
      if (mass > 1e-8) payoff += opponent.stake *
        (opponent.total[half] - (one?.outcomes[half] ?? 0) - (two?.outcomes[half] ?? 0)) / mass;
    }
    return payoff;
  };
}

// Prima del turno del banco la sua unica carta è coperta. Enumeriamo anche
// una seconda carta quando starebbe: il suo valore in quel caso è ignorato.
// Così tutte le coppie ordinate hanno lo stesso peso.
function guestPayoffs(unseen) {
  const size = unseen.length;
  const finalScore = new Int8Array(40 * 40);
  const wins = new Uint16Array(LIMIT + 1);
  const involving = DECK.map(() => new Uint16Array(LIMIT + 1));
  for (const first of unseen) {
    const initial = scoreHand([first]);
    for (const second of unseen) {
      if (first === second) continue;
      const score = initial.half >= 10 ? initial : scoreHand([first, second]);
      const half = score.bust ? -1 : score.half;
      finalScore[40 * first + second] = half;
      for (let target = half + 1; target <= LIMIT; target++) {
        wins[target]++;
        involving[first][target]++;
        involving[second][target]++;
      }
    }
  }
  return (score, first, second) => {
    if (score.bust) return -1;
    const half = score.half;
    let favorable = wins[half], remaining = size;
    for (const card of [first, second]) {
      if (card === undefined) continue;
      favorable -= involving[card][half];
      remaining--;
    }
    if (second !== undefined) {
      // Le due permutazioni contenenti entrambe le pescate sono state tolte due volte.
      favorable += Number(finalScore[40 * first + second] < half)
        + Number(finalScore[40 * second + first] < half);
    }
    return (score.royal ? 3 : 2) * favorable / (remaining * (remaining - 1)) - 1;
  };
}

function drawValue(cards, unseen, payoff, lookAhead) {
  let total=0;
  for(const id of unseen){
    const hand=[...cards,id],score=scoreHand(hand);
    let value=payoff(score,id);
    if(lookAhead && !score.bust && score.half<LIMIT && unseen.length>1){
      let next=0;
      for(const second of unseen) if(second!==id) next+=payoff(scoreHand([...hand,second]),id,second);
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
  const payoff=seat===bank ? bankPayoffs(view,unseen,hard) : guestPayoffs(unseen);
  return drawValue(cards,unseen,payoff,hard)>payoff(current)+1e-9 ? {type:'hit',seat} : stand;
}
