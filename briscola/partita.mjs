const suits = ['denari', 'coppe', 'spade', 'bastoni'];
const ranks = [
  { value: 1, name: 'Asso', points: 11 },
  { value: 3, name: 'Tre', points: 10 },
  { value: 10, name: 'Re', points: 4 },
  { value: 9, name: 'Cavallo', points: 3 },
  { value: 8, name: 'Fante', points: 2 },
  { value: 7, name: 'Sette', points: 0 },
  { value: 6, name: 'Sei', points: 0 },
  { value: 5, name: 'Cinque', points: 0 },
  { value: 4, name: 'Quattro', points: 0 },
  { value: 2, name: 'Due', points: 0 },
];

export const rankOrder = Object.freeze(ranks.map((rank, index) =>
  Object.freeze({ ...rank, strength: ranks.length - index })));
// Il ripristino ricostruisce la distribuzione dal seme e dall’ordine originale del mazzo.
const ranksByValue = [...rankOrder].sort((a, b) => a.value - b.value);

export const cards = Object.freeze(Object.fromEntries(suits.flatMap(suit => ranksByValue.map(({ value, name, strength, points }) => {
  const id = `${suit}-${value}`;
  return [id, Object.freeze({ id, suit, value, label: `${name} di ${suit}`, strength, points })];
}))));

export const other = seat => 1 - seat;

function random(state) {
  state.rng = (Math.imul(state.rng, 1664525) + 1013904223) >>> 0;
  return state.rng / 0x100000000;
}

function deal(dealSeed, dealer) {
  const generator = { rng: dealSeed };
  const pack = Object.keys(cards);
  for (let index = pack.length - 1; index > 0; index--) {
    const swap = Math.floor(random(generator) * (index + 1));
    [pack[index], pack[swap]] = [pack[swap], pack[index]];
  }
  const hands = [[], []];
  for (let i = 0; i < 6; i++) hands[i % 2 === 0 ? other(dealer) : dealer].push(pack.shift());
  // La carta scoperta passa in coda perché le pescate partono dalla testa.
  const carta = pack.shift();
  pack.push(carta);
  return {
    dealSeed, rng: generator.rng, dealer, turn: other(dealer), phase: 'uscita',
    briscola: { carta, seme: cards[carta].suit }, stock: pack, hands,
    lead: null, piles: [[], []], history: [],
  };
}

export function newMatch(seed) {
  const generator = { rng: seed };
  const dealer = Math.floor(random(generator) * 2);
  return deal(generator.rng, dealer);
}

export function rematch(state) {
  return state.phase === 'finita' ? deal(state.rng, other(state.dealer)) : state;
}

export function winner(lead, reply, trump) {
  const first = cards[lead];
  const second = cards[reply];
  if (second.suit === first.suit) return second.strength > first.strength;
  // Tra semi diversi la risposta supera l’uscita solo se è briscola.
  return second.suit === trump;
}

export function play(state, seat, id) {
  if (state.phase === 'finita' || state.turn !== seat || !state.hands[seat].includes(id)) return state;
  const hands = state.hands.map((hand, index) => index === seat ? hand.filter(card => card !== id) : [...hand]);
  if (state.phase === 'uscita') {
    return { ...state, hands, lead: id, turn: other(seat), phase: 'risposta' };
  }

  const leader = other(seat);
  const taker = winner(state.lead, id, state.briscola.seme) ? seat : leader;
  const stock = [...state.stock];
  const draws = [];
  for (const recipient of [taker, other(taker)]) {
    if (!stock.length) break;
    const card = stock.shift();
    hands[recipient].push(card);
    draws.push({ seat: recipient, card });
  }
  const played = [state.lead, id];
  const piles = state.piles.map((pile, index) => index === taker ? pile.concat(played) : pile);
  return {
    ...state, hands, stock, piles, lead: null, turn: hands[taker].length ? taker : null,
    phase: hands[taker].length ? 'uscita' : 'finita',
    history: [...state.history, { leader, played, taker, draws }],
  };
}

export function scores(state) {
  return state.piles.map(pile => pile.reduce((sum, id) => sum + cards[id].points, 0));
}

// La posizione canonica si ricostruisce da distribuzione e mosse pubbliche.
// Il confronto verifica anche pescate, pile, ordine del tallone e mano residua.
export function restore(saved) {
  if (!saved || ![0, 1].includes(saved.dealer) || saved.dealSeed !== (saved.dealSeed >>> 0) ||
      !Array.isArray(saved.history) || saved.history.length > 20) return null;
  let state = deal(saved.dealSeed, saved.dealer);
  for (const trick of saved.history) {
    if (!Array.isArray(trick?.played) || trick.played.length !== 2) return null;
    for (const id of trick.played) {
      const next = play(state, state.turn, id);
      if (next === state) return null;
      state = next;
    }
  }
  if (saved.lead !== null) state = play(state, state.turn, saved.lead);
  return JSON.stringify(state) === JSON.stringify(saved) ? state : null;
}
