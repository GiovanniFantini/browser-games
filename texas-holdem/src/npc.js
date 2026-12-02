import { bestFive } from './evaluate.js';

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
  const { score } = bestFive(known);
  const category = Math.floor(score / 15 ** 5);
  // Sul river, una combinazione che gioca il board ha poco valore privato.
  if (board.length === 5 && score === bestFive(board).score) return 0.25;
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

export function chooseNpcAction(view) {
  const seat = view.turn;
  const player = view.players[seat];
  const { legal, bigBlind, pot, currentBet, board, npcRoll = 0.5 } = view;
  const profile = profiles[seat] ?? profiles[0];
  const call = legal.callAmount;
  const stackInBlinds = (player.balance + player.streetBet) / bigBlind;
  const potOdds = call / Math.max(1, pot + call);
  const stackPressure = call / Math.max(1, player.balance);
  const quality = (board.length ? postflopStrength(player.cards, board) : preflopStrength(player.cards))
    + positionBonus(view, seat) + (npcRoll - 0.5) * 0.08;
  const price = (potOdds - 0.2) * 0.48 + stackPressure * 0.12;
  const shortStack = stackInBlinds <= 4;
  const bluff = legal.check && board.length !== 5 && stackInBlinds > 6 && npcRoll < profile.bluff;
  if (legal.raise && (quality >= profile.raise + price - (shortStack ? 0.10 : 0) || bluff)) {
    const increment = Math.max(bigBlind, Math.round((pot + call) * profile.size));
    const target = shortStack ? legal.maxRaiseTo : Math.max(currentBet, player.streetBet + call) + increment;
    const amount = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, target));
    return { type: 'raise', seat, amount };
  }
  if (legal.check) return { type: 'check', seat };
  if (legal.call && (quality >= profile.enter + price || !legal.fold)) return { type: 'call', seat };
  if (legal.fold) return { type: 'fold', seat };
  throw new Error('Nessuna mossa disponibile per la CPU.');
}
