import { cards, legalActions, suits } from './partita.mjs';

const deck = Object.values(cards);

function best(options, score) {
  let choice;
  let highest = -Infinity;
  for (const option of options) {
    const value = score(option);
    if (value > highest) {
      choice = option;
      highest = value;
    }
  }
  return choice;
}

// Stima prudenziale dei punti sostenibili, inclusa la carta del socio se esterna.
function contract(hand, suit, rank) {
  const trumps = hand.filter(card => card.suit === suit);
  const called = deck.find(card => card.suit === suit && card.value === rank);
  const alone = trumps.includes(called);
  let estimate = alone ? 17 : 35 + called.strength * 0.8;
  for (const card of hand) {
    if (card.suit === suit) estimate += 5 + card.points * 0.85;
    else estimate += card.points * (card.value === 1 ? 0.85 : 0.5);
  }
  return estimate;
}

function bid(view, actions) {
  const hand = view.hand.map(id => cards[id]);
  const ceilings = new Map();
  return best(actions, action => {
    if (action.type === 'pass') return 0;
    if (!ceilings.has(action.rank)) {
      ceilings.set(action.rank, Math.max(...suits.map(suit => contract(hand, suit, action.rank))));
    }
    return ceilings.get(action.rank) - action.target;
  });
}

function beats(card, incumbent, trump) {
  if (card.suit === incumbent.suit) return card.strength > incumbent.strength;
  return card.suit === trump;
}

// Prima della rivelazione nessun posto ignoto riceve un trattamento individuale.
function ally(view, seat) {
  if (seat === view.seat) return 1;
  if (view.role === 'solo') return 0;
  if (seat === view.caller) return Number(view.role === 'partner');
  if (view.revealed !== null) {
    return view.role === 'defender' ? Number(seat !== view.revealed) : Number(seat === view.revealed);
  }
  if (view.role === 'partner') return 0;
  return view.role === 'caller' ? 0.25 : 2 / 3;
}

function play(view, actions) {
  const known = new Set(view.hand);
  for (const trick of view.history) for (const move of trick.plays) known.add(move.card);
  let leader;
  let pot = 0;
  for (const move of view.trick) {
    known.add(move.card);
    pot += cards[move.card].points;
    if (!leader || beats(cards[move.card], cards[leader.card], view.trump)) leader = move;
  }
  const unseen = deck.filter(card => !known.has(card.id));
  const remaining = 4 - view.trick.length;
  const otherTrumps = unseen.filter(card => card.suit === view.trump).length;
  const ownTrumps = view.hand.filter(id => cards[id].suit === view.trump).length;

  return best(actions, action => {
    const card = cards[action.card];
    const takesLead = !leader || beats(card, cards[leader.card], view.trump);
    const winningCard = takesLead ? card : cards[leader.card];
    const winningSeat = takesLead ? view.seat : leader.seat;
    const threats = unseen.filter(other => beats(other, winningCard, view.trump)).length;
    // Rischio euristico che uno dei posti successivi superi la carta in testa.
    const hold = 1 / (1 + remaining * threats * 0.075);
    let futureSupport = 0;
    for (let offset = 1; offset <= remaining; offset++) {
      futureSupport += ally(view, (view.seat + offset) % 5) / remaining;
    }
    const support = hold * ally(view, winningSeat) + (1 - hold) * futureSupport;
    const trump = card.suit === view.trump;
    const reserve = trump && otherTrumps ? 2.8 + card.strength * 0.38 : card.strength * 0.13;
    let score = (2 * support - 1) * (pot + card.points + remaining * 2 + 1) - reserve;
    if (!leader && trump && otherTrumps) {
      if (view.role === 'caller' && view.revealed === null) score += 3;
      if (view.role === 'solo' && ownTrumps >= 3) score += 5;
    }
    return score;
  });
}

export function choose(view) {
  const actions = legalActions(view);
  if (actions.length <= 1) return actions[0] ?? null;
  if (view.phase === 'auction') return bid(view, actions);
  if (view.phase === 'declare') {
    const hand = view.hand.map(id => cards[id]);
    return best(actions, action => contract(hand, action.suit, view.bid.rank));
  }
  return play(view, actions);
}
