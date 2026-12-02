import { cards, other, scores, winner } from './partita.mjs';

const deck = Object.keys(cards);

export function vistaNpc(state) {
  const lastDrawTrick = state.history[16];
  return {
    hand: [...state.hands[1]],
    trump: { ...state.briscola },
    trumpRecipient: lastDrawTrick ? other(lastDrawTrick.taker) : null,
    lead: state.phase === 'risposta' ? state.lead : null,
    played: state.history.map(trick => [...trick.played]),
    stockCount: state.stock.length,
    handCounts: state.hands.map(hand => hand.length),
    points: scores(state),
  };
}

function best(hand, evaluate) {
  let score = -Infinity;
  let id;
  for (const card of hand) {
    const value = evaluate(card);
    if (value > score) {
      id = card;
      score = value;
    }
  }
  return { id, score };
}

// A tallone esaurito le carte mancanti appartengono tutte all'altro posto.
// Il valore è il margine di punti futuri per il giocatore che deve agire.
function endgame(hand, opponent, lead, trump) {
  return best(hand, id => {
    const left = hand.filter(card => card !== id);
    if (!lead) return -endgame(opponent, left, id, trump).score;
    const points = cards[lead].points + cards[id].points;
    const wins = winner(lead, id, trump);
    if (!left.length) return wins ? points : -points;
    if (wins) return points + endgame(left, opponent, null, trump).score;
    return -points - endgame(opponent, left, null, trump).score;
  });
}

// Una briscola conservata può prendere un carico in una presa successiva.
function reserve(id, trump) {
  const { points, strength, suit } = cards[id];
  if (suit === trump) return points * 1.15 + 3.5 + strength * 0.18;
  return points * 0.65 + strength * 0.025;
}

// Probabilità che nessuna carta della mano avversaria batta l'uscita,
// stimata sulle carte ignote, senza reinserimento.
function safeLead(id, unknown, count, trump) {
  const safe = unknown.filter(card => !winner(id, card, trump)).length;
  if (safe < count) return 0;
  let probability = 1;
  for (let i = 0; i < count; i++) probability *= (safe - i) / (unknown.length - i);
  return probability;
}

export function choose(view) {
  if (view.hand.length < 2) return view.hand[0];
  const trump = view.trump.seme;
  const seen = new Set([...view.hand, ...view.played.flat(), view.lead]);
  if (view.stockCount) seen.add(view.trump.carta);
  const unknown = deck.filter(id => !seen.has(id));
  if (!view.stockCount) return endgame(view.hand, unknown, view.lead, trump).id;

  // Nella presa 17 chi perde pesca la scoperta. La confrontiamo con il
  // valore medio dell'unica pescata coperta, fra tutte le identità possibili.
  let drawAdvantage = 0;
  if (view.stockCount === 2) {
    const hiddenValue = unknown.reduce((sum, id) => sum + reserve(id, trump), 0) / unknown.length;
    drawAdvantage = hiddenValue - reserve(view.trump.carta, trump);
  }
  return best(view.hand, id => {
    const points = cards[id].points;
    const cost = reserve(id, trump);
    if (view.lead) {
      const stake = points + cards[view.lead].points + drawAdvantage;
      return (winner(view.lead, id, trump) ? stake + 1 : -stake) - cost;
    }
    const safe = safeLead(id, unknown, view.handCounts[0], trump);
    // Se può batterci, stimiamo che l'avversario prenda. Un carico rischioso
    // resta in mano. Un'uscita ormai franca può metterne al sicuro i punti.
    return (2 * safe - 1) * (points + drawAdvantage) + safe * 2.5 - cost;
  }).id;
}
