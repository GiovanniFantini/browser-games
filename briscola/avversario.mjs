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

const cardNumber = new Map(deck.map((id, index) => [id, index]));
const cardPoints = deck.map(id => cards[id].points);

// Le tabelle contengono soltanto proprietà delle quaranta carte stampate.
const trumpTables = new Map([...new Set(deck.map(id => cards[id].suit))].map(trump => [trump, {
  beats: deck.map(lead => deck.map(reply => Number(winner(lead, reply, trump)))),
  cost: deck.map(id => reserve(id, trump)),
}]));

// Valore esatto delle tre prese senza tallone. Il primo posto massimizza
// il proprio margine e il secondo sceglie la risposta peggiore per lui.
function finalMargin(first, second, firstMask, secondMask, beats) {
  let bestLead = -Infinity;
  for (let i = 0; i < 3; i++) {
    if (!(firstMask & (1 << i))) continue;
    const a = first[i], left = firstMask ^ (1 << i);
    let worstReply = Infinity;
    for (let j = 0; j < 3; j++) {
      if (!(secondMask & (1 << j))) continue;
      const b = second[j], right = secondMask ^ (1 << j);
      let result = cardPoints[a] + cardPoints[b];
      if (beats[a][b]) {
        if (left) result += finalMargin(second, first, right, left, beats);
        result = -result;
      } else if (left) result += finalMargin(first, second, left, right, beats);
      worstReply = Math.min(worstReply, result);
      if (worstReply <= bestLead) break;
    }
    bestLead = Math.max(bestLead, worstReply);
  }
  return bestLead;
}

function playOut(hand, rivalHand, stock, threats, initialLead, move, margin, tables) {
  const { beats, cost } = tables;
  const hands = [hand.slice(), rivalHand.slice()];
  let leader = initialLead < 0 ? 0 : 1;
  for (let draw = 0; draw < stock.length; draw += 2) {
    const n = stock.length - draw;

    function select(seat, lead) {
      const mine = hands[seat], theirs = hands[1 - seat];
      let advantage = 0;
      if (n === 2) {
        let hiddenCost = cost[stock[draw]], count = 1;
        for (const id of theirs) if (id !== lead) { hiddenCost += cost[id]; count++; }
        advantage = hiddenCost / count - cost[stock[draw + 1]];
      }
      let best = -Infinity, choice = 0;
      for (let i = 0; i < mine.length; i++) {
        const card = mine[i];
        let value;
        if (lead >= 0) {
          const stake = cardPoints[card] + cardPoints[lead] + advantage;
          value = (beats[lead][card] ? stake + 1 : -stake) - cost[card];
        } else {
          // L'unione fra mano rivale e tallone coperto è esattamente
          // l'insieme ignoto al posto simulato. Il loro ordine non conta.
          let danger = threats[draw][card];
          for (const other of theirs) danger += beats[card][other];
          const total = n - 1 + theirs.length;
          let safe = 1;
          for (let k = 0; k < theirs.length; k++) safe *= Math.max(0, total - danger - k) / (total - k);
          value = (2 * safe - 1) * (cardPoints[card] + advantage) + safe * 2.5 - cost[card];
        }
        if (value > best) { best = value; choice = i; }
      }
      return choice;
    }
    const replyingNow = !draw && initialLead >= 0;
    const leadIndex = replyingNow ? -1 : !draw ? move : select(leader, -1);
    const lead = replyingNow ? initialLead : hands[leader][leadIndex];
    const other = 1 - leader;
    const responseIndex = replyingNow ? move : select(other, lead);
    const reply = hands[other][responseIndex];
    const wonBy = beats[lead][reply] ? other : leader;
    margin += (wonBy ? -1 : 1) * (cardPoints[lead] + cardPoints[reply]);
    if (!replyingNow) hands[leader].splice(leadIndex, 1);
    hands[leader].push(stock[draw + Number(wonBy !== leader)]);
    hands[other].splice(responseIndex, 1);
    hands[other].push(stock[draw + Number(wonBy !== other)]);
    leader = wonBy;
  }
  const future = finalMargin(hands[leader], hands[1 - leader], 7, 7, beats);
  return margin + (leader === 0 ? future : -future);
}

// A ritroso il vincitore di ciascuna presa è il leader della successiva.
// Per ogni decisione passata si conserva il solo insieme allora pubblico.
function rivalDecisions(view, tables) {
  const events = [];
  let leader = view.lead ? 1 : 0; // negli scenari il posto 0 è il bot
  const played = view.played;
  function event(index, choice, lead) {
    const seen = new Set(played.slice(0, index).flat());
    seen.add(view.trump.carta);
    const available = deck.filter(id => !seen.has(id)).map(id => cardNumber.get(id));
    const danger = deck.map((_, card) => available.reduce((n, other) => n + tables.beats[card][other], 0));
    return { choice, lead, danger, total: available.length - 3 };
  }
  if (view.lead) events.push(event(played.length, cardNumber.get(view.lead), -1));
  for (let i = played.length - 1; i >= 0 && events.length < 6; i--) {
    const [a,b] = played[i].map(id => cardNumber.get(id));
    if (tables.beats[a][b]) leader = 1 - leader;
    events.push(event(i, leader ? a : b, leader ? -1 : a));
  }
  return events;
}

function likelihood(hand, event, tables) {
  const { choice, lead, danger, total } = event;
  function value(c) {
    if (lead >= 0) {
      const amount = cardPoints[lead] + cardPoints[c];
      return (tables.beats[lead][c] ? amount + 1 : -amount) - tables.cost[c];
    }
    const safeCards = total - danger[c] + hand.reduce((n, id) => n + tables.beats[c][id], 0);
    const safe = safeCards * (safeCards - 1) * (safeCards - 2) / (total * (total - 1) * (total - 2));
    return (2*safe - 1) * cardPoints[c] + safe*2.5 - tables.cost[c];
  }
  const scores = hand.map(value);
  const max = Math.max(...scores);
  const probs = scores.map(score => Math.exp((score - max) / 0.55));
  // Anche una giocata diversa dalla nostra ipotesi resta possibile.
  return 0.05 + 2.85 * probs[hand.indexOf(choice)] / (probs[0] + probs[1] + probs[2]);
}

// Risalendo una presa, una delle tre carte era appena stata pescata.
// Le tre ipotesi sono pesate in base alla giocata osservata.
function historyWeight(rival, events, responding, tables, random) {
  const hand = rival.slice();
  let weight = 1, index = 0;
  if (responding) {
    hand.push(events[0].choice);
    weight *= likelihood(hand, events[0], tables);
    index++;
  }
  for (; index < events.length; index++) {
    const event = events[index];
    const weights = hand.map((card, i) => {
      hand[i] = event.choice;
      const weight = likelihood(hand, event, tables);
      hand[i] = card;
      return weight;
    });
    const sum = weights[0] + weights[1] + weights[2];
    weight *= sum / 3;
    const r = random() * sum;
    hand[r < weights[0] ? 0 : r < weights[0] + weights[1] ? 1 : 2] = event.choice;
  }
  return weight;
}


function rolloutChoice(view, unknown, seed) {
  const hand = view.hand.map(id => cardNumber.get(id));
  const lead = view.lead ? cardNumber.get(view.lead) : -1;
  const face = cardNumber.get(view.trump.carta);
  const tables = trumpTables.get(view.trump.seme);
  const hidden = unknown.map(id => cardNumber.get(id));
  const totals = hand.map(() => 0);
  const margin = view.points[1] - view.points[0];
  const count = view.handCounts[0];
  const depth = view.stockCount;
  const threats = Array.from({length: depth}, () => new Uint8Array(40));
  const events = rivalDecisions(view, tables);
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const scenarios = [];
  let mass = 0;
  for (let sample = 0; sample < 256; sample++) {
    for (let i = hidden.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [hidden[i], hidden[j]] = [hidden[j], hidden[i]];
    }
    const weight = historyWeight(hidden.slice(0, count), events, lead >= 0, tables, random);
    mass += weight;
    scenarios.push({pack: hidden.slice(), mass});
  }
  // Ricampionamento sistematico: le 96 prosecuzioni sono le stesse per
  // ogni mossa. Una distribuzione più plausibile può comparire più volte.
  let index = 0;
  const samples = 96;
  const offset = random();
  for (let sample = 0; sample < samples; sample++) {
    const target = mass * (sample + offset) / samples;
    while (index < scenarios.length - 1 && scenarios[index].mass < target) index++;
    const pack = scenarios[index].pack;
    const rival = pack.slice(0, count);
    const stock = [...pack.slice(count), face];
    for (let draw = depth - 2; draw >= 0; draw -= 2) {
      for (let card = 0; card < 40; card++) {
        const beats = tables.beats[card];
        threats[draw][card] = beats[stock[draw]] + (draw + 2 < depth
          ? beats[stock[draw+1]] + threats[draw+2][card] : 0);
      }
    }
    for (let i = 0; i < hand.length; i++) {
      const outcome = playOut(hand, rival, stock, threats, lead, i, margin, tables);
      totals[i] += outcome + 24 * Math.sign(outcome);
    }
  }
  return view.hand[totals.indexOf(Math.max(...totals))];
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
  if (view.stockCount > 2) {
    let seed = 27739;
    for (const id of seen) if (id) seed = (Math.imul(seed, 31) + cardNumber.get(id)) >>> 0;
    return rolloutChoice(view, unknown, seed);
  }

  // Ultima pesca: ogni identità possibile della coperta determina tutta la
  // mano rivale. La risposta avversaria e il finale senza tallone sono esatti.
  const totals = view.hand.map(() => 0);
  const margin = view.points[1] - view.points[0];
  for (const hiddenDraw of unknown) {
    const rival = unknown.filter(card => card !== hiddenDraw);
    for (const [i, id] of view.hand.entries()) {
      const afterPlay = view.hand.filter(card => card !== id);
      function outcome(reply) {
        const won = view.lead ? winner(view.lead, id, trump) : !winner(id, reply, trump);
        const stake = cards[id].points + cards[view.lead || reply].points;
        const mine = [...afterPlay, won ? hiddenDraw : view.trump.carta];
        const theirs = [...(view.lead ? rival : rival.filter(card => card !== reply)),
          won ? view.trump.carta : hiddenDraw];
        const signed = won ? stake : -stake;
        const future = won ? endgame(mine, theirs, null, trump).score : -endgame(theirs, mine, null, trump).score;
        return 1024 * Math.sign(margin + signed + future) + signed + future;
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
