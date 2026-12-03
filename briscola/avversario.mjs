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

function medium(view) {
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

function easy(view) {
  const trump = view.trump.seme;
  return best(view.hand, id => {
    const cost = reserve(id, trump);
    if (!view.lead) return -cost;
    const gain = cards[view.lead].points + cards[id].points;
    return (winner(view.lead, id, trump) ? gain + 0.3 : 0) - cost;
  }).id;
}

// La stima tiene conto dei punti ancora catturabili da una briscola e
// della possibilità che un carico fuori seme esca ancora perdente.
function reserveTable(pack, trump) {
  const strongest = {};
  for (const id of pack) {
    const { suit, strength } = cards[id];
    strongest[suit] = Math.max(strongest[suit] || 0, strength);
  }
  const value = {};
  for (const id of deck) {
    const c = cards[id];
    value[id] = c.suit === trump ? 7 + c.points * 1.25 + c.strength * .22 :
      c.points * ((strongest[c.suit] || 0) <= c.strength ? .77 : .32);
  }
  return value;
}

function nextTrick(leaders, responders, trump, values, leaderPoints, responderPoints) {
  function potential(hand) {
    const total = hand.reduce((sum,id) => sum + values[id], 0);
    const trumps = hand.filter(id => cards[id].suit === trump).length;
    return total - Math.max(0,trumps-1)*1.4;
  }
  function cost(hand,id) {
    const anotherTrump = cards[id].suit === trump && hand.some(c=>c!==id && cards[c].suit===trump);
    return values[id] - (anotherTrump ? 1.4 : 0);
  }
  const leaderCosts = leaders.map(id=>cost(leaders,id));
  const replyCosts = responders.map(id=>cost(responders,id));
  let bestLead = -Infinity;
  for (const [i,lead] of leaders.entries()) {
    let worstReply = Infinity;
    for (const [j,reply] of responders.entries()) {
      const points = cards[lead].points + cards[reply].points;
      const replyWins = winner(lead, reply, trump);
      let swing = replyWins ? -points : points;
      if (replyWins && responderPoints < 61 && responderPoints + points >= 61) swing -= 80;
      if (!replyWins && leaderPoints < 61 && leaderPoints + points >= 61) swing += 80;
      worstReply = Math.min(worstReply, swing - leaderCosts[i] + replyCosts[j]);
    }
    bestLead = Math.max(bestLead,worstReply);
  }
  return bestLead + potential(leaders) - potential(responders);
}

function hard(view) {
  if (view.hand.length < 2 || !view.stockCount) return medium(view);
  const trump = view.trump.seme;
  const seen = new Set([...view.hand, ...view.played.flat(), view.lead, view.trump.carta]);
  const unknown = deck.filter(id => !seen.has(id));
  if (view.lead && view.points[1] < 61) {
    const closes = view.hand.filter(id => winner(view.lead, id, trump) &&
      view.points[1] + cards[view.lead].points + cards[id].points >= 61);
    if (closes.length) return best(closes,id => -reserve(id,trump)).id;
  }
  const totals = view.hand.map(() => 0);
  const opponentCount = view.handCounts[0];
  const finalDraw = view.stockCount === 2;
  const sampleCount = finalDraw ? unknown.length : 24;
  let seed = 27739;
  for (const id of seen) if (id) seed = (Math.imul(seed, 31) + deck.indexOf(id)) >>> 0;
  const shuffle = pack => {
    for (let i=pack.length-1;i>0;i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor(seed / 4294967296 * (i+1));
      [pack[i],pack[j]] = [pack[j],pack[i]];
    }
    return pack;
  };
  const margin = view.points[1] - view.points[0];
  for (let sample=0;sample<sampleCount;sample++) {
    // All'ultima pesca si provano tutte le identità della coperta, una volta
    // ciascuna. Prima si campiona solo dall'insieme pubblico delle ignote.
    const pack = finalDraw ? [...unknown.filter((_, i) => i !== sample), unknown[sample], view.trump.carta]
      : [...shuffle([...unknown]), view.trump.carta];
    const rival = pack.slice(0, opponentCount);
    const stock = pack.slice(opponentCount);
    const values = finalDraw ? null : reserveTable(stock.slice(2), trump);
    for (const [i,id] of view.hand.entries()) {
      const afterPlay = view.hand.filter(c => c !== id);
      function outcome(reply) {
        const won = view.lead ? winner(view.lead, id, trump) : !winner(id, reply, trump);
        const stake = cards[id].points + cards[view.lead || reply].points;
        const mine = [...afterPlay, stock[won ? 0 : 1]];
        const theirs = [...(view.lead ? rival : rival.filter(c => c !== reply)), stock[won ? 1 : 0]];
        const signed = won ? stake : -stake;
        if (finalDraw) {
          const future = won ? endgame(mine, theirs, null, trump).score : -endgame(theirs, mine, null, trump).score;
          // Fino a quattro identità equiprobabili: i punti possono sciogliere
          // una parità di esiti, mai compensare una vittoria persa.
          return 1024 * Math.sign(margin + signed + future) + signed + future;
        }
        if (won && view.points[1] < 61 && view.points[1] + stake >= 61) return 80 + stake;
        if (!won && view.points[0] < 61 && view.points[0] + stake >= 61) return -80 - stake;
        // La prossima presa viene valutata con la miglior risposta avversaria.
        const leaders = won ? mine : theirs;
        const responders = won ? theirs : mine;
        const next = nextTrick(leaders, responders, trump, values,
          view.points[won ? 1 : 0] + stake, view.points[won ? 0 : 1]);
        return signed + (won ? next : -next);
      }
      totals[i] += view.lead ? outcome(null) : Math.min(...rival.map(outcome));
    }
  }
  return view.hand[totals.indexOf(Math.max(...totals))];
}

export function choose(view, difficulty = 'media') {
  if (difficulty === 'facile') return easy(view);
  if (difficulty === 'difficile') return hard(view);
  return medium(view);
}
