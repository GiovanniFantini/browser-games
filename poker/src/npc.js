import { evaluateHand } from './rank.js';

const rank = id => id % 13 + 2;
const suit = id => Math.floor(id / 13);
const straights = [
  [14, 2, 3, 4, 5],
  ...Array.from({ length: 9 }, (_, i) => [2, 3, 4, 5, 6].map(value => value + i)),
];

function findOneCardDraw(cards) {
  for (const card of cards) {
    const sameSuit = cards.filter(other => suit(other) === suit(card));
    if (sameSuit.length === 4) return { keep: sameSuit, outs: 9 };
  }

  let best = null;
  for (const discard of cards) {
    const keep = cards.filter(card => card !== discard);
    const ranks = keep.map(rank);
    const completions = straights.filter(straight => ranks.every(value => straight.includes(value)));
    if (!completions.length) continue;

    const outs = completions.length * 4;
    const high = completions.at(-1).at(-1);
    if (!best || outs > best.outs || (outs === best.outs && high > best.high)) {
      best = { keep, outs, high };
    }
  }
  return best;
}

function discards(cards, [category, mainRank, secondRank], draw) {
  let keep;
  switch (category) {
    case 0:
      keep = draw?.keep ?? cards.filter(card => mainRank >= 11 && rank(card) === mainRank);
      break;
    case 1:
    case 3:
    case 7:
      keep = cards.filter(card => rank(card) === mainRank);
      break;
    case 2:
      keep = cards.filter(card => rank(card) === mainRank || rank(card) === secondRank);
      break;
    default:
      keep = cards;
  }
  return cards.filter(card => !keep.includes(card));
}

// These values drive decisions on a common scale. They are not showdown probabilities.
function handStrength([category, mainRank], beforeDraw, outs) {
  switch (category) {
    case 0: return 0.08 + 0.01 * (mainRank - 2) + 0.025 * outs;
    case 1: return beforeDraw ? 0.34 + 0.018 * (mainRank - 2) : 0.22 + 0.029 * (mainRank - 2);
    case 2: return 0.64 + 0.012 * (mainRank - 3);
    case 3: return 0.81 + 0.005 * (mainRank - 2);
    case 4: return 0.89 + 0.004 * (mainRank - 5);
    case 5: return 0.94;
    case 6: return 0.99;
    default: return 1.06;
  }
}


// Approximate category frequencies in a rival's final hand, conditioned on
// the number of replacements. Reweight again using that seat's public bets.
const ranges = [
  [.02,.04,.05,.07,.29,.26,.24,.025,.005],
  [.15,.18,.39,.03,.075,.085,.085,.005,0],
  [.14,.27,.12,.405,.009,.006,.04,.01,0],
  [.18,.59,.16,.065,.001,.001,.002,.001,0],
  [.44,.43,.075,.047,.003,.002,.002,.001,0]
];
function equityAgainst(score, rival, line, before) {
  const count = before ? 4 : Math.min(rival.drawCount ?? 4,4);
  const weights = ranges[count];
  let total=0, beaten=0;
  for(let cat=0;cat<weights.length;cat++){
    // The full line matters: raising on both streets strengthens the range.
    const weight=weights[cat]*Math.exp(Math.min(3,line)*Math.min(cat,5)*0.25);
    total+=weight;
    if(score[0]>cat)beaten+=weight;
    if(score[0]===cat)beaten+=weight*((score[1]-1.5)/13);
  }
  return beaten/total;
}

// Each contribution band has its own eligible opponents. Dead chips still fund it.
function potEquity(players, seat, call, chances) {
  const cap = players[seat].contribution + call;
  const paid = players.map((player, index) => index === seat ? cap : Math.min(cap, player.contribution));
  const coverage = players.map(player => Math.min(cap, player.contribution + player.balance));
  const levels = [...new Set([...paid, ...coverage])].filter(level => level > 0).sort((a, b) => a - b);
  let lower = 0, expected = 0, total = 0;
  for (const level of levels) {
    let count = 0, probability = 1;
    for (const [index, amount] of paid.entries()) {
      if (amount >= level) count++;
      // A player yet to call can still contest the band up to their remaining stack.
      if (index !== seat && !players[index].folded && coverage[index] >= level) {
        probability *= chances.get(index);
      }
    }
    const portion = (level - lower) * count;
    expected += probability * portion;
    total += portion;
    lower = level;
  }
  return total ? expected / total : 0;
}

function bestDraw(cards, score, project, noise){
  const standard=discards(cards,score,project);
  if(score[0]>=2)return standard;
  const candidates=[standard];
  if(score[0]===1){

    const four=cards.find(c=>cards.filter(d=>suit(d)===suit(c)).length===4);
    if(four!==undefined)candidates.push(cards.filter(c=>suit(c)!==suit(four)));
  }else{
    const high=cards.filter(c=>rank(c)>=11);
    if(high.length>=2)candidates.push(cards.filter(c=>!high.includes(c)));
    if(project)candidates.push(cards.filter(c=>rank(c)!==score[1]));
  }
  if(candidates.length===1)return standard;
  let seed=(noise*0x100000000)>>>0;
  const deck=Array.from({length:52},(_,i)=>i).filter(c=>!cards.includes(c));
  const values=candidates.map(()=>0);
  for(let sample=0;sample<48;sample++){
    const sampleDeck=deck.slice();
    for(let i=0;i<5;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const j=i+Math.floor(seed/0x100000000*(sampleDeck.length-i));
      [sampleDeck[i],sampleDeck[j]]=[sampleDeck[j],sampleDeck[i]];
    }
    for(const [i,drop] of candidates.entries()){
      const hand=cards.filter(c=>!drop.includes(c)).concat(sampleDeck.slice(0,drop.length));
      const [cat,high]=evaluateHand(hand).score;
      values[i]+=handStrength([cat,high],false,0);
    }
  }
  return candidates[values.indexOf(Math.max(...values))];
}

function simpleBet(view, category, high){
  const {turn:seat,legal,players,pot}=view;
  if(legal.bet&&(category>=2 || category===1&&high>=12&&!legal.toCall)){
    return {type:'bet',seat,amount:Math.min(legal.maxBet,Math.max(legal.minBet,players[seat].roundBet+legal.toCall+Math.max(2,Math.round(pot/3))))};
  }
  if(legal.check)return {type:'check',seat};
  if(legal.call && (category>0 || legal.toCall<=2&&high>=12))return {type:'call',seat};
  return {type:legal.fold?'fold':'call',seat};
}
export function chooseNpcAction(view) {
  const { phase, turn: seat, dealer, players, legal, pot, npcRoll = 0.5, actions = [] } = view;
  if (phase === 'result') return legal.next ? { type: 'next', seat: 0 } : null;
  if (seat == null || !['bet1', 'draw', 'bet2'].includes(phase)) return null;
  if (phase === 'draw' && !legal.draw) return null;
  if (phase !== 'draw' && !legal.check && !legal.fold && !legal.call && !legal.bet) return null;

  const player = players[seat];
  const cards = player.cards;
  const { score } = evaluateHand(cards);
  const [category] = score;
  const draw = category === 0 && phase !== 'bet2' ? findOneCardDraw(cards) : null;
  if (phase === 'draw') {
    const drop = view.difficulty==='media'||view.difficulty==='difficile'
      ? bestDraw(cards,score,draw,npcRoll) : discards(cards,score,view.difficulty==='facile'?null:draw);
    return {type:'draw',seat,cards:drop};
  }
  if(view.difficulty==='facile')return simpleBet(view,category,score[1]);

  const opponents = players
    .map((opponent, index) => ({ opponent, index }))
    .filter(({ opponent, index }) => index !== seat && !opponent.folded);
  const canBet = opponents.filter(({ opponent }) => opponent.balance > 0);
  const position = index => (index - dealer + players.length - 1) % players.length;
  const inPosition = canBet.every(({ index }) => position(seat) > position(index));

  const beforeDraw = phase === 'bet1';
  const cost = Math.min(legal.toCall, player.balance);
  const contributionAfterCall = player.contribution + cost;
  const unreachable = players.reduce((total, other) =>
    total + Math.max(0, other.contribution - contributionAfterCall), 0);
  const eligiblePot = Math.max(0, pot - unreachable);
  const potOdds = cost / (eligiblePot + cost || 1);
  const stackPressure = cost / (player.balance || 1);

  const aggressor = actions.findLast(action => action.phase === phase && action.type === 'bet');
  const drawPressure = beforeDraw ? 0 : Math.max(0, ...opponents.map(({ opponent }) => {
    if (opponent.drawCount === 0) return 0.13;
    if (opponent.drawCount === 1) return 0.07;
    return 0;
  }));
  const strength = handStrength(score, beforeDraw, draw?.outs ?? 0)
    - 0.055 * Math.max(0, opponents.length - 1)
    - drawPressure
    - (cost > 0 && aggressor && aggressor.seat !== seat ? 0.045 : 0)
    + 0.07 * (0.5 - npcRoll);

  if(view.difficulty==='difficile' || view.difficulty==='media'){
    // Before the exchange, a pair retains its improvement potential.
    const advanced = view.difficulty==='difficile';
    const chances = new Map();
    for(const {opponent,index} of opponents){
      const line=actions.filter(a=>a.seat===index&&a.type==='bet')
        .reduce((n,a)=>n+(a.phase==='bet2'?1.5:0.8),0);
      chances.set(index, equityAgainst(score,opponent,advanced ? line : Number(aggressor?.seat===index),beforeDraw));
    }
    let equity = potEquity(players, seat, cost, chances);
    if(beforeDraw)equity=Math.max(equity,Math.max(0,strength)*0.52);
    const canBluff=advanced&&opponents.length===1&&canBet.length===1&&inPosition&&
      (beforeDraw?draw?.outs>=8:opponents[0].opponent.drawCount>=3)&&
      !aggressor && npcRoll<0.14;
    const value=equity>(advanced?(cost?0.68:0.48):(cost?0.72:0.54));
    if(legal.bet&&canBet.length&&(value||canBluff)){
      const fraction=canBluff?0.55:equity>0.85?1:0.58;
      const effective=Math.max(...canBet.map(({opponent})=>opponent.roundBet+opponent.balance));
      const amount=Math.max(legal.minBet,Math.min(legal.maxBet,effective,player.roundBet+legal.toCall+Math.round((eligiblePot+cost)*fraction)));
      return {type:'bet',seat,amount};
    }
    if(legal.check)return {type:'check',seat};
    if(legal.call && (equity>=potOdds+(advanced?0.035:0.065)*stackPressure||!legal.fold))return {type:'call',seat};
    return {type:'fold',seat};
  }
  const openingThreshold = inPosition ? 0.49 : 0.56;
  const raiseThreshold = 0.76 + 0.14 * potOdds + 0.1 * stackPressure;
  const bluff = !beforeDraw && cost === 0 && category === 0 && inPosition
    && opponents.length === 1 && canBet.length === 1
    && canBet[0].opponent.drawCount >= 3 && npcRoll < 0.06;

  if (legal.bet && (strength >= (cost > 0 ? raiseThreshold : openingThreshold) || bluff)) {
    const fraction = bluff || category < 2 ? 0.4 : category < 4 ? 0.55 : 0.75;
    const currentBet = player.roundBet + legal.toCall;
    const target = currentBet + Math.round(fraction * (eligiblePot + cost));
    const effectiveMax = Math.max(...canBet.map(({ opponent }) => opponent.roundBet + opponent.balance));
    const amount = Math.min(legal.maxBet, Math.max(legal.minBet, Math.min(target, effectiveMax)));
    return { type: 'bet', seat, amount };
  }

  const callThreshold = 0.26 + 0.8 * potOdds + 0.18 * stackPressure - (inPosition ? 0.055 : 0);
  if (legal.call && strength >= callThreshold) return { type: 'call', seat };
  if (legal.check) return { type: 'check', seat };
  if (legal.fold) return { type: 'fold', seat };
  return legal.call ? { type: 'call', seat } : null;
}
