import { potLayers } from './pots.js';

const profiles = [
  // Soglie di ingresso e rilancio, frequenza di bluff, frazione di piatto.
  { enter: 0.39, raise: 0.69, bluff: 0.06, size: 0.55 },
  { enter: 0.49, raise: 0.77, bluff: 0.02, size: 0.50 }, // Ada, selettiva
  { enter: 0.27, raise: 0.80, bluff: 0.02, size: 0.40 }, // Nino, propenso a chiamare
  { enter: 0.35, raise: 0.60, bluff: 0.17, size: 0.80 }, // Lia, aggressiva
  { enter: 0.45, raise: 0.66, bluff: 0.07, size: 0.60 }, // Elio, selettivo e aggressivo
  { enter: 0.34, raise: 0.73, bluff: 0.12, size: 0.45 }  // Mira, opportunista
];

const rank = card => card % 13 + 2;
const suit = card => Math.floor(card / 13);

function preflopStrength([first, second]) {
  const high = Math.max(rank(first), rank(second));
  const low = Math.min(rank(first), rank(second));
  if (high === low) return 0.49 + (high - 2) * 0.041;
  const gap = high === 14 && low <= 5 ? low - 1 : high - low;
  return 0.13 + (high - 2) * 0.030 + (low - 2) * 0.018
    + (suit(first) === suit(second) ? 0.075 : 0)
    + (gap === 1 ? 0.055 : gap === 2 ? 0.025 : 0);
}

function drawBonus(cards, board, known) {
  if (board.length === 5) return 0;
  const flush = cards.some(card => known.filter(other => suit(other) === suit(card)).length === 4);
  const ranks = new Set(known.map(rank));
  if (ranks.has(14)) ranks.add(1);
  const missing = new Set();
  for (let start = 1; start <= 10; start++) {
    const window = [start, start + 1, start + 2, start + 3, start + 4];
    if (!cards.some(card => window.includes(rank(card)) || (rank(card) === 14 && start === 1))) continue;
    const gaps = window.filter(value => !ranks.has(value));
    if (gaps.length === 1) missing.add(gaps[0] === 1 ? 14 : gaps[0]);
  }
  return Math.max(flush ? 0.16 : 0, missing.size >= 2 ? 0.14 : missing.size ? 0.07 : 0);
}

function postflopStrength(cards, board) {
  const known = [...cards, ...board];
  const score = simulationScore(known);
  const category = Math.floor(score / 15 ** 5);
  // Sul river, una combinazione che gioca il board ha poco valore privato.
  if (board.length === 5 && score === simulationScore(board)) return 0.25;
  const [first, second] = cards.map(rank);
  const top = Math.max(...board.map(rank));
  const privatePair = first === second || board.some(card => rank(card) === first || rank(card) === second);
  const privateTopPair = first === top || second === top || (first === second && first > top);
  const pairedRanks = new Set(board.map(rank)).size < board.length;
  const strength = [
    0.16 + (Math.max(first, second) - 2) * 0.012,
    privateTopPair ? 0.65 : privatePair ? 0.51 : 0.29,
    pairedRanks ? (privateTopPair ? 0.70 : privatePair ? 0.61 : 0.35) : 0.76,
    pairedRanks && !privatePair ? 0.40 : 0.84,
    0.88, 0.92, 0.96, 0.98, 1
  ][category];
  return Math.min(1, strength + (category < 2 ? drawBonus(cards, board, known) : 0));
}

function positionBonus(view, seat) {
  const seats = view.players.length;
  const last = view.board.length ? view.dealer : (view.bigBlindSeat ?? view.dealer);
  const distance = index => (index - last + seats - 1) % seats;
  const acting = view.players.filter(player => !player.folded && !player.allIn);
  const earlier = acting.filter(player => distance(player.seat) < distance(seat)).length;
  if (acting.length < 2) return 0;
  return (earlier / (acting.length - 1) - 0.5) * 0.14;
}

function thresholdAction(view) {
  const seat = view.turn;
  const player = view.players[seat];
  const { legal, bigBlind, pot, currentBet, board, npcRoll = 0.5 } = view;
  const profile = profiles[seat] ?? profiles[0];
  const call = legal.callAmount;
  const stackInBlinds = (player.balance + player.streetBet) / bigBlind;
  const opponents = view.players.filter(other => other.seat !== seat && !other.folded);
  const ceiling = player.contribution + call;
  const eligible = view.difficulty === 'media'
    ? view.players.reduce((total, other) => total + Math.min(other.contribution, ceiling), 0)
    : pot;
  const potOdds = call / Math.max(1, eligible + call);
  const stackPressure = call / Math.max(1, player.balance);
  const quality = (view.difficulty === 'media' ? (2 - opponents.length) * 0.045 : 0) + (board.length ? postflopStrength(player.cards, board) : preflopStrength(player.cards))
    + positionBonus(view, seat) + (npcRoll - 0.5) * 0.08;
  const price = (potOdds - 0.2) * 0.48 + stackPressure * 0.12;
  const shortStack = stackInBlinds <= 4;
  const bluff = legal.check && board.length !== 5 && stackInBlinds > 6 && npcRoll < profile.bluff && (view.difficulty !== 'media' || opponents.some(other => !other.allIn));
  if (legal.raise && (quality >= profile.raise + price - (shortStack ? 0.10 : 0) || bluff)) {
    const increment = Math.max(bigBlind, Math.round((eligible + call) * profile.size));
    const target = shortStack ? legal.maxRaiseTo : Math.max(currentBet, player.streetBet + call) + increment;
    const amount = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, target));
    return { type: 'raise', seat, amount };
  }
  if (legal.check) return { type: 'check', seat };
  if (legal.call && (quality >= profile.enter + price || !legal.fold)) return { type: 'call', seat };
  if (legal.fold) return { type: 'fold', seat };
  throw new Error('Nessuna mossa disponibile per la CPU.');
}

function easyAction(view) {
  const { turn: seat, board, legal, players, bigBlind } = view;
  const player = players[seat], profile = profiles[seat];
  const strength = board.length ? postflopStrength(player.cards, board) : preflopStrength(player.cards);
  const pressure = legal.callAmount / Math.max(bigBlind, player.balance);
  if (legal.raise && strength > Math.max(0.73, profile.raise) + 0.08)
    return { type: 'raise', seat, amount: legal.minRaiseTo };
  if (legal.check) return { type: 'check', seat };
  if (legal.call && (strength >= profile.enter * 0.85 + pressure * 0.1 || !legal.fold)) return { type: 'call', seat };
  return { type: 'fold', seat };
}

// Rank seven cards directly during simulations. The showdown still uses bestFive,
// which also returns the five physical cards for display.
export function simulationScore(cards) {
  const count = Array(15).fill(0), suits = [0,0,0,0], masks = [0,0,0,0];
  let all = 0;
  for (const card of cards) {
    const r = rank(card), s = suit(card);
    count[r]++; suits[s]++; masks[s] |= 1 << r; all |= 1 << r;
  }
  function straight(mask) {
    if (mask & (1 << 14)) mask |= 2;
    const runs = mask & (mask << 1) & (mask << 2) & (mask << 3) & (mask << 4);
    return runs ? 31 - Math.clz32(runs) : 0;
  }
  const flush = suits.findIndex(n => n >= 5);
  const flushStraight = flush >= 0 ? straight(masks[flush]) : 0;
  const groups = [[],[],[],[],[]], ranks = [];
  for (let r=14;r>=2;r--) if (count[r]) { groups[count[r]].push(r); ranks.push(r); }
  const [ , , pairs, trips, quads] = groups;
  const encode = (cat, values) => {
    let n=cat;
    for(let i=0;i<5;i++) n=n*15+(values[i]||0);
    return n;
  };
  if (flushStraight) return encode(8,[flushStraight]);
  if (quads.length) return encode(7,[quads[0],ranks.find(r=>r!==quads[0])]);
  if (trips.length && (trips.length>1 || pairs.length)) return encode(6,[trips[0],Math.max(trips[1]||0,pairs[0]||0)]);
  if (flush>=0) return encode(5,ranks.filter(r=>masks[flush] & (1<<r)));
  if (straight(all)) return encode(4,[straight(all)]);
  if (trips.length) return encode(3,[trips[0],...ranks.filter(r=>r!==trips[0]).slice(0,2)]);
  if (pairs.length>=2) return encode(2,[...pairs.slice(0,2),ranks.find(r=>r!==pairs[0]&&r!==pairs[1])]);
  if (pairs.length) return encode(1,[pairs[0],...ranks.filter(r=>r!==pairs[0]).slice(0,3)]);
  return encode(0,ranks);
}

function hardAction(view) {
  const { turn: seat, players, board, legal, bigBlind, currentBet, npcRoll = 0.5 } = view;
  const hero = players[seat], profile = profiles[seat];
  const rivals = players.filter(p => p.seat !== seat && !p.folded);
  const bettors = rivals.filter(p => !p.allIn);
  // Complete only legal calls up to the hero's price, including pending opponents.
  const projected = players.map(p => ({ ...p, contribution: p.contribution +
    (p.folded ? 0 : Math.min(p.balance, Math.max(0,currentBet - p.streetBet))) }));
  const pending = bettors.filter(p => p.streetBet < currentBet);
  const potCache = new Map();
  function potsAfterFolds(mask) {
    if (!potCache.has(mask)) {
      const positions = projected.map(p => mask & (1 << p.seat)
        ? { ...players[p.seat], folded: true } : p);
      potCache.set(mask, potLayers(positions).filter(p => p.eligible.includes(seat)));
    }
    return potCache.get(mask);
  }
  const visible = new Set([...board,...hero.cards]);
  const unknown = Array.from({length:52},(_,i)=>i).filter(i=>!visible.has(i));
  let randomState = (npcRoll * 4294967296) >>> 0;
  function random() {
    randomState = (Math.imul(randomState,1664525)+1013904223)>>>0;
    return randomState / 4294967296;
  }
  // Stronger public betting lines bias the sampled range toward plausible pairs.
  // No card from the actual deck, burns or opponents' hands reaches this function.
  const lines = rivals.map(p => {
    const moves = (view.bettingLine || []).filter(m=>m.seat===p.seat);
    const pressure = moves.filter(m => m.type === 'raise' || m.type === 'call');
    const observed = { preflop: 0, flop: 3, turn: 4, river: 5 };
    const boardLength = Math.max(0, ...pressure.map(m => observed[m.street] ?? 0));
    return { seat:p.seat, raises:moves.filter(m=>m.type==='raise').length,
      calls:moves.filter(m=>m.type==='call').length, board:board.slice(0,boardLength) };
  });
  const samples = 64;
  let showdownShare = 0, payout = 0, available = 0;
  for(let trial=0;trial<samples;trial++){
    const deck = unknown.slice();
    function draw(){ const i=Math.floor(random()*deck.length), card=deck[i];deck[i]=deck.at(-1);deck.pop();return card; }
    const hands=[];
    for(const line of lines){
      let pair=[draw(),draw()];
      if(line.raises || line.calls>1) {
        const alternatives = Math.min(3,line.raises || 1);
        for(let i=0;i<alternatives;i++){
          const other=[draw(),draw()];
          const score = cards=>preflopStrength(cards) + (cards.some(c=>line.board.some(b=>rank(c)===rank(b))) ? 0.35 : 0);
          const keepOther=score(other)>score(pair);
          deck.push(...(keepOther?pair:other));
          if(keepOther) pair=other;
        }
      }
      hands[line.seat]=pair;
    }
    let foldMask = 0;
    for (const rival of pending) {
      const price = projected[rival.seat].contribution - rival.contribution;
      const cards = hands[rival.seat];
      const strength = board.length ? postflopStrength(cards, board) : preflopStrength(cards);
      if (strength < profiles[rival.seat].enter + price / Math.max(1, view.pot + price) * 0.4) {
        foldMask |= 1 << rival.seat;
      }
    }
    const pots = potsAfterFolds(foldMask);
    const runout=board.slice();
    while(runout.length<5)runout.push(draw());
    const own=simulationScore([...runout,...hero.cards]),scores=[];
    for(const rival of rivals)scores[rival.seat]=simulationScore([...runout,...hands[rival.seat]]);
    function share(seats) {
      let tied=1;
      for(const other of seats){if(other===seat)continue;if(scores[other]>own)return 0;if(scores[other]===own)tied++;}
      return 1/tied;
    }
    for (const pot of pots) {
      payout += pot.amount * share(pot.eligible) / samples;
      available += pot.amount / samples;
    }
    showdownShare+=share(bettors.filter(p => !(foldMask & (1 << p.seat))).map(p=>p.seat));
  }
  const marginal = showdownShare/samples;
  const odds = payout-legal.callAmount;
  const short = hero.balance/bigBlind < 8;
  const value = marginal > Math.max(1/(bettors.length+1)+0.09,0.52+(profile.raise-0.7)*0.45);
  const bluff = bettors.length===1 && rivals.length===1 && legal.check && !short &&
    npcRoll < profile.bluff * (positionBonus(view,seat)>0 ? 1 : 0.45);
  const openPremium = !board.length && !(view.bettingLine || []).some(m => m.type === 'raise') &&
    preflopStrength(hero.cards) >= 0.78;
  if (legal.raise && bettors.length && (value && odds>=0 || openPremium || bluff)) {
    const effective = Math.max(...bettors.map(p=>p.balance+p.streetBet));
    const base=hero.streetBet+legal.callAmount;
    const size = short&&value ? hero.balance+hero.streetBet : base+Math.max(bigBlind,Math.round(available*profile.size));
    const amount=Math.max(legal.minRaiseTo,Math.min(legal.maxRaiseTo,effective,size));
    return {type:'raise',seat,amount};
  }
  if(legal.check)return {type:'check',seat};
  const margin = (0.03 + (profile.enter-0.38)*0.15 - positionBonus(view,seat)*0.24) * available;
  if(legal.call && (odds>=margin || !legal.fold))return {type:'call',seat};
  return {type:'fold',seat};
}

export function chooseNpcAction(view) {
  // A royal flush on the table guarantees the same best five for everyone.
  if (view.board.length === 5 && view.board.every(c => rank(c) >= 10 && suit(c) === suit(view.board[0]))) {
    return { type: view.legal.check ? 'check' : 'call', seat: view.turn };
  }
  if(view.difficulty==='facile')return easyAction(view);
  if(view.difficulty==='difficile')return hardAction(view);
  return thresholdAction(view);
}
