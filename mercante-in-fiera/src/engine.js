const NUM_CARDS = 40;
const NUM_BUYERS = 4;
const NUM_LOTS = 8;
const NAMES = ['Tu', 'Ada', 'Nino', 'Lia'];
const ids = () => Array.from({ length: NUM_CARDS }, (_, index) => index);

function normaliseSeed(seed) {
  if (typeof seed === 'string') {
    let hash = 2166136261;
    for (const letter of seed) hash = Math.imul(hash ^ letter.codePointAt(0), 16777619);
    return hash >>> 0;
  }
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Seme non valido.');
  return seed;
}

// Two Fisher-Yates shuffles advance the private deck stream. The NPCs use their own stream.
function shuffle(deck, random) {
  for (let i = deck.length - 1; i > 0; i--) {
    random.deck = (random.deck + 0x6d2b79f5) >>> 0;
    let value = random.deck;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    const j = Math.floor((((value ^ (value >>> 14)) >>> 0) / 4294967296) * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function newGame(seed = globalThis.crypto.getRandomValues(new Uint32Array(1))[0]) {
  const initialSeed = normaliseSeed(seed);
  const random = { deck: initialSeed };
  const sale = shuffle(ids(), random);
  const draw = shuffle(ids(), random);
  const players = NAMES.map(name => ({ name, balance: 90, cards: [] }));
  for (let i = 0; i < 16; i++) players[i % NUM_BUYERS].cards.push(sale[i]);
  return {
    seed: initialSeed, random, history: [], sale, draw, freeSeat: 0,
    phase: 'auction', turn: 0, players, lotNumber: 1, bid: 0, leader: null, passed: [],
    pot: 40, eliminated: [], lastAward: null,
    prizes: Array.from({ length: 3 }, () => ({ amount: null, card: null, owner: null }))
  };
}

function lotOf(state) {
  const start = 16 + (state.lotNumber - 1) * 3;
  return state.sale.slice(start, start + 3);
}

// A pass lasts for the whole lot. The current leader never raises against themselves.
function continueAuction(state, from) {
  for (let offset = 1; offset <= NUM_BUYERS; offset++) {
    const seat = (from + offset) % NUM_BUYERS;
    if (seat !== state.leader && !state.passed.includes(seat)) {
      state.turn = seat;
      return;
    }
  }

  const cards = lotOf(state);
  const owners = [];
  if (state.leader !== null) {
    state.players[state.leader].balance -= state.bid;
    state.pot += state.bid;
  }
  for (const card of cards) {
    const owner = state.leader ?? state.freeSeat;
    owners.push(owner);
    state.players[owner].cards.push(card);
    if (state.leader === null) state.freeSeat = (state.freeSeat + 1) % NUM_BUYERS;
  }
  state.lastAward = { lotNumber: state.lotNumber, cards, owners, owner: state.leader, amount: state.bid };
  state.phase = 'award';
  state.turn = null;
}

function advance(state) {
  if (state.phase === 'award') {
    state.bid = 0;
    state.leader = null;
    state.passed = [];
    if (state.lotNumber < NUM_LOTS) {
      state.lotNumber++;
      state.phase = 'auction';
      state.turn = (state.lotNumber - 1) % NUM_BUYERS;
    } else {
      const first = Math.floor(state.pot / 5);
      const second = Math.floor(state.pot * 3 / 10);
      [first, second, state.pot - first - second].forEach((amount, index) => {
        state.prizes[index].amount = amount;
      });
      state.phase = 'elimination';
    }
    return;
  }
  if (state.phase === 'elimination') {
    // The final three cards of this independently shuffled deck were set aside at setup.
    state.eliminated.push(state.draw[state.eliminated.length]);
    if (state.eliminated.length === NUM_CARDS - state.prizes.length) state.phase = 'prizes';
    return;
  }
  if (state.phase === 'prizes') {
    const index = state.prizes.findIndex(prize => prize.card === null);
    const card = state.draw[NUM_CARDS - state.prizes.length + index];
    const owner = state.players.findIndex(player => player.cards.includes(card));
    const prize = state.prizes[index];
    prize.card = card;
    prize.owner = owner;
    state.pot -= prize.amount;
    state.players[owner].balance += prize.amount;
    if (index === state.prizes.length - 1) state.phase = 'finished';
    return;
  }
  throw new Error('Il banco non può avanzare in questa fase.');
}

function checkAction(state, action) {
  if (action?.type === 'next' && ['award','elimination','prizes'].includes(state.phase)) return { type: 'next' };
  if (state.phase !== 'auction' || action?.seat !== state.turn) throw new Error('Non è il turno di questo compratore.');
  if (action.type === 'pass') return { type: 'pass', seat: action.seat };
  if (action.type !== 'bid') throw new Error('Mossa non prevista.');
  if (!Number.isSafeInteger(action.amount) || action.amount <= state.bid || action.amount > state.players[state.turn].balance) {
    throw new Error('Offerta fuori dai limiti del lotto.');
  }
  return { type: 'bid', seat: action.seat, amount: action.amount };
}

function applyChecked(state, action) {
  if (action.type === 'next') advance(state);
  else {
    if (action.type === 'bid') {
      state.bid = action.amount;
      state.leader = action.seat;
    } else state.passed.push(action.seat);
    continueAuction(state, action.seat);
  }
  state.history.push(action);
}

export function act(state, action) {
  const clean = checkAction(state, action);
  const updated = structuredClone(state);
  applyChecked(updated, clean);
  return updated;
}

export function viewFor(state, seat) {
  // All purchases are public. The merchant and every buyer receive the same visible facts.
  const { phase, turn, players, lotNumber, bid, leader, passed, pot, eliminated, prizes, lastAward } = state;
  return structuredClone({
    phase, turn, players, lotNumber, totalLots: NUM_LOTS, freeSeat: state.freeSeat, bid, minBid: bid + 1, leader, passed, pot,
    lot: phase === 'auction' || phase === 'award' ? lotOf(state) : [],
    eliminated, prizes, lastAward, revision: state.history.length
  });
}

function sameData(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameData(a[key], b[key]));
}

export function isValidState(raw) {
  // Eight lots admit at most 90 integer raises and four passes each. Cap input before replay.
  if (!raw || !Number.isInteger(raw.seed) || !Array.isArray(raw.history) || raw.history.length > 800) return false;
  try {
    const canonical = newGame(raw.seed);
    for (const action of raw.history) applyChecked(canonical, checkAction(canonical, action));
    return sameData(canonical, raw);
  } catch {
    return false;
  }
}
