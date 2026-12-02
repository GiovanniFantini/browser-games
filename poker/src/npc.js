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
  if (phase === 'draw') return { type: 'draw', seat, cards: discards(cards, score, draw) };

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
