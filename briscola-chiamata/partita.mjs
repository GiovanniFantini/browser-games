export const suits = Object.freeze(['denari', 'coppe', 'spade', 'bastoni']);
const ranks = [
  [1, 'Asso', 11], [3, 'Tre', 10], [10, 'Re', 4], [9, 'Cavallo', 3],
  [8, 'Fante', 2], [7, 'Sette', 0], [6, 'Sei', 0], [5, 'Cinque', 0],
  [4, 'Quattro', 0], [2, 'Due', 0],
];
export const cards = Object.freeze(Object.fromEntries(suits.flatMap(suit =>
  ranks.map(([value, name, points], index) => {
    const id = `${suit}-${value}`;
    return [id, Object.freeze({ id, suit, value, label: `${name} di ${suit}`, strength: 10 - index, points })];
  }))));

const seats = [0, 1, 2, 3, 4];
const following = seat => (seat + 1) % seats.length;
const sessionLength = 5;

// Versione 1: Mulberry32. L'ordine iniziale del mazzo fa parte del formato di replay.
function draw(generator, limit) {
  generator.rng = (generator.rng + 0x6d2b79f5) >>> 0;
  let word = generator.rng;
  word = Math.imul(word ^ (word >>> 15), word | 1);
  word ^= word + Math.imul(word ^ (word >>> 7), word | 61);
  return Math.floor(((word ^ (word >>> 14)) >>> 0) * limit / 0x100000000);
}

function deal(seed, dealer, handNumber, scores, rules) {
  const generator = { rng: seed };
  const deck = Object.keys(cards);
  for (let index = deck.length - 1; index > 0; index--) {
    const swap = draw(generator, index + 1);
    [deck[index], deck[swap]] = [deck[swap], deck[index]];
  }
  const hands = seats.map(() => []);
  const first = following(dealer);
  deck.forEach((card, index) => hands[(first + index) % seats.length].push(card));
  return {
    rules, rngVersion: 1, rng: generator.rng, phase: 'auction', turn: first, dealer, hands,
    handNumber, scores, bid: null, passed: [], auction: [], caller: null, trump: null,
    calledCard: null, holder: null, revealed: null, trick: [], history: [], result: null,
  };
}

export function newSession(seed = 0, rules = 2) {
  const generator = { rng: seed >>> 0 };
  const dealer = draw(generator, seats.length);
  return deal(generator.rng, dealer, 1, seats.map(() => 0), rules);
}

function roleFor(state, seat) {
  if (state.holder === null) return null;
  if (seat === state.caller) return seat === state.holder ? 'solo' : 'caller';
  return seat === state.holder ? 'partner' : 'defender';
}

export function viewFor(state, seat) {
  if (!seats.includes(seat)) throw new RangeError('Posto sconosciuto');
  const { phase, turn, dealer, bid, passed, auction, caller, trump, calledCard,
    revealed, trick, history, scores, handNumber, result } = state;
  const blind = state.rules === 2 && state.calledCard !== null && history.length === 0;
  const rank = calledCard ? cards[calledCard].value : null;
  const visibleTrick = blind ? trick.map(play =>
    cards[play.card].value === rank ? { seat: play.seat, card: null } : play) : trick;
  return structuredClone({
    seat, phase, turn, dealer, hand: state.hands[seat], counts: state.hands.map(hand => hand.length),
    rules: state.rules, blind, calledRank: rank, bid, passed, auction, caller,
    trump: blind && seat !== caller ? null : trump,
    calledCard: blind && seat !== caller ? null : calledCard,
    role: blind && seat !== caller ? null : roleFor(state, seat),
    revealed, trick: visibleTrick, history, scores, handNumber, result,
  });
}

export function legalActions({ seat, turn, phase, hand, bid, rules }) {
  if (seat !== turn) return [];
  if (phase === 'auction') {
    const actions = [{ type: 'pass' }];
    if (bid?.rank === 2) {
      for (let target = bid.target + 1; target <= 120; target++) {
        actions.push({ type: 'bid', rank: 2, target });
      }
    } else {
      const start = bid ? ranks.findIndex(([rank]) => rank === bid.rank) + 1 : 0;
      for (const [rank] of ranks.slice(start)) actions.push({ type: 'bid', rank, target: 61 });
    }
    return actions;
  }
  if (phase === 'reveal') return [{ type: 'reveal' }];
  if (phase === 'declare') return suits.flatMap(suit => {
    const standard = { type: 'declare', suit };
    if (rules !== 2 || bid.rank !== 2 || !hand.includes(suit + '-2')) return [standard];
    const [rank] = [...ranks].reverse().find(([value]) => !hand.includes(suit + '-' + value));
    return [{ ...standard, rank }, standard];
  });
  if (phase === 'play') return hand.map(card => ({ type: 'play', card }));
  if (seat === 0 && ['finished', 'redeal', 'result'].includes(phase)) return [{ type: 'next' }];
  return [];
}

function auctionStep(state, seat, action) {
  const passed = action.type === 'pass' ? [...state.passed, seat] : state.passed;
  const bid = action.type === 'bid' ? { seat, rank: action.rank, target: action.target } : state.bid;
  const auction = [...state.auction, { seat, ...action }];
  const next = { ...state, passed, bid, auction };
  if (bid && (bid.target === 120 || passed.length === seats.length - 1)) {
    return { ...next, phase: 'declare', turn: bid.seat, caller: bid.seat };
  }
  if (passed.length === seats.length) return { ...next, phase: 'redeal', turn: 0 };
  let turn = following(seat);
  while (turn === bid?.seat || passed.includes(turn)) turn = following(turn);
  return { ...next, turn };
}

function finishHand(state) {
  const { caller, holder, history, bid } = state;
  const points = history.reduce((sum, trick) =>
    sum + (trick.winner === caller || trick.winner === holder ? trick.points : 0), 0);
  const won = points >= bid.target;
  const partner = holder === caller ? null : holder;
  const delta = seats.map(seat => {
    let stake = -1;
    if (seat === caller) stake = partner === null ? 4 : 2;
    else if (seat === partner) stake = 1;
    return won ? stake : -stake;
  });
  return {
    ...state, turn: 0, phase: state.handNumber === sessionLength ? 'finished' : 'result',
    scores: state.scores.map((score, seat) => score + delta[seat]),
    result: { points, target: bid.target, won, partner, delta },
  };
}

function placeCard(state, seat, card) {
  const hands = state.hands.map((hand, owner) => owner === seat ? hand.filter(id => id !== card) : hand);
  const trick = [...state.trick, { seat, card }];
  const blind = state.rules === 2 && !state.history.length;
  const revealed = !blind && card === state.calledCard ? seat : state.revealed;
  const next = { ...state, hands, revealed, trick, turn: following(seat) };
  if (trick.length < seats.length) return next;

  if (blind) return { ...next, phase: 'reveal', turn: state.caller };
  return collect(next);
}

function collect(state) {
  const { trick } = state;
  let best = trick[0];
  let points = 0;
  for (const play of trick) {
    const candidate = cards[play.card];
    const incumbent = cards[best.card];
    points += candidate.points;
    if (candidate.suit === incumbent.suit ? candidate.strength > incumbent.strength : candidate.suit === state.trump) {
      best = play;
    }
  }
  const history = [...state.history, { plays: trick, winner: best.seat, points }];
  const taken = { ...state, phase: 'play', turn: best.seat, trick: [], history };
  return history.length === 8 ? finishHand(taken) : taken;
}

export function apply(state, seat, action) {
  if (!action || typeof action !== 'object' || !seats.includes(seat) || seat !== state.turn) return state;
  const choices = legalActions({ seat, turn: state.turn, phase: state.phase, hand: state.hands[seat], bid: state.bid, rules: state.rules });
  // Solo i campi canonici entrano nel verbale pubblico.
  const canonical = choices.find(choice =>
    Object.keys(choice).length === Object.keys(action).length && Object.entries(choice).every(([key, value]) => Object.hasOwn(action, key) && action[key] === value));
  if (!canonical) return state;
  if (canonical.type === 'next') {
    if (state.phase === 'finished') return newSession(state.rng);
    const number = state.handNumber + (state.phase === 'result' ? 1 : 0);
    return deal(state.rng, following(state.dealer), number, state.scores, state.rules);
  }
  if (canonical.type === 'reveal') {
    const shown = state.trick.find(play => play.card === state.calledCard);
    return collect({ ...state, revealed: shown?.seat ?? null });
  }
  if (canonical.type === 'declare') {
    const trump = canonical.suit;
    const calledCard = `${trump}-${canonical.rank ?? state.bid.rank}`;
    const holder = state.hands.findIndex(hand => hand.includes(calledCard));
    return { ...state, phase: 'play', turn: following(state.dealer), trump, calledCard, holder };
  }
  if (canonical.type === 'play') return placeCard(state, seat, canonical.card);
  return auctionStep(state, seat, canonical);
}
