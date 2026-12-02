import { scoreHand } from './score.js';

const DECK = Array.from({ length: 40 }, (_, id) => id);
const LIMIT = 15;

function bankLoss(bank, opponent, stake) {
  // Difference from winning the stake. Equal totals favor the bank.
  return bank.bust || bank.half < opponent.half ? (opponent.royal ? 3 : 2) * stake : 0;
}

function bankShouldHit(players, seat, current, draws) {
  let lossChange = 0;
  for (const [index, player] of players.entries()) {
    if (index === seat || player.status !== 'stood' || player.bet <= 0) continue;

    // At most the first card is hidden. Test each possible identity without
    // letting that same card also appear as the bank's draw.
    const hidden = player.cards[0] === null;
    const possibleFirstCards = hidden ? draws.map(draw => draw.id) : [player.cards[0]];
    let totalChange = 0;
    let combinations = 0;
    for (const first of possibleFirstCards) {
      const opponent = scoreHand(hidden ? [first, ...player.cards.slice(1)] : player.cards);
      if (opponent.bust) continue;
      const standLoss = bankLoss(current, opponent, player.bet);
      for (const { id, score } of draws) {
        if (hidden && id === first) continue;
        totalChange += bankLoss(score, opponent, player.bet) - standLoss;
        combinations++;
      }
    }
    if (combinations > 0) lossChange += totalChange / combinations;
  }
  return lossChange < 0;
}

export function chooseNpcAction(view) {
  const { phase, turn: seat, bank, players, legal, npcRoll = 0.5 } = view;
  if (seat == null) return null;
  if (phase === 'bet' && legal.bet && legal.minBet <= legal.maxBet) {
    // Bets precede the deal. Vary them within the limits supplied by the table.
    const amount = legal.minBet + Math.floor(npcRoll * (legal.maxBet - legal.minBet + 1));
    return { type: 'bet', seat, amount };
  }
  if (phase !== 'play' && phase !== 'bank') return null;
  if (!legal.stand) return legal.hit ? { type: 'hit', seat } : null;
  const stand = { type: 'stand', seat };
  if (!legal.hit) return stand;

  const cards = players[seat].cards;
  const current = scoreHand(cards);
  if (current.bust || current.half === LIMIT) return stand;

  const visible = new Set(players.flatMap(player => player.cards.filter(id => id !== null)));
  const draws = DECK.filter(id => !visible.has(id)).map(id => ({
    id,
    score: scoreHand([...cards, id])
  }));
  const shouldHit = seat === bank
    ? bankShouldHit(players, seat, current, draws)
    : draws.some(({ score }) => !score.bust && score.half > current.half)
      && draws.filter(({ score }) => score.bust).length * 2 < draws.length;
  return shouldHit ? { type: 'hit', seat } : stand;
}
