import { compareHands, evaluateHand } from './rank.js';

const NAMES = ['Tu', 'Ada', 'Nino', 'Lia'];
const ANTE = 2;
const HAND_LIMIT = 8;
const seats = [0, 1, 2, 3];
const clockwise = after => [1, 2, 3, 4].map(step => (after + step) % 4);
const isBetting = phase => phase === 'bet1' || phase === 'bet2';
const inHand = p => !p.folded && p.cards.length > 0;
const potOf = state => state.players.reduce((sum, p) => sum + p.contribution, 0);

function shuffle(state) {
  const deck = Array.from({ length: 52 }, (_, id) => id);
  for (let i = deck.length - 1; i > 0; i--) {
    state.rng = (state.rng + 0x6d2b79f5) >>> 0;
    let x = state.rng;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    const j = Math.floor(((x ^ (x >>> 14)) >>> 0) / 4294967296 * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function beginHand(state) {
  state.handNumber++;
  state.phase = 'bet1';
  state.deck = shuffle(state);
  state.dealt = 0;
  state.result = null;
  state.actions = [];
  state.refunds = [];
  state.currentBet = 0;
  state.lastRaise = ANTE;
  for (const p of state.players) {
    p.folded = p.balance === 0;
    p.cards = [];
    p.drawCount = null;
    p.roundBet = 0;
    p.actedAt = null;
    p.contribution = Math.min(ANTE, p.balance);
    p.balance -= p.contribution;
  }
  const order = clockwise(state.dealer).filter(i => !state.players[i].folded);
  for (let n = 0; n < 5; n++) {
    for (const i of order) state.players[i].cards.push(state.deck[state.dealt++]);
  }
  advanceBets(state, state.dealer);
}

export function newGame(seed = globalThis.crypto.getRandomValues(new Uint32Array(1))[0]) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Seme del mazzo non valido.');
  const state = {
    seed, rng: seed, history: [], dealer: 3, handNumber: 0,
    players: NAMES.map(name => ({ name, balance: 40 }))
  };
  beginHand(state);
  return state;
}

function contenders(state) {
  return seats.filter(i => inHand(state.players[i]));
}

function refundUncalled(state) {
  // At a street boundary the unmatched part was never at risk, even in an all-in.
  const sorted = seats.toSorted((a, b) => state.players[b].roundBet - state.players[a].roundBet);
  const seat = sorted[0];
  const p = state.players[seat];
  const amount = p.roundBet - state.players[sorted[1]].roundBet;
  if (amount <= 0) return;
  p.roundBet -= amount;
  p.contribution -= amount;
  p.balance += amount;
  state.refunds.push({ seat, amount });
}

function settle(state, showdown) {
  const active = contenders(state);
  const order = clockwise(state.dealer).filter(i => active.includes(i));
  const result = {
    showdown, total: potOf(state), pots: [], awards: [0, 0, 0, 0],
    refunds: [...state.refunds], revealOrder: showdown ? order : [], hands: []
  };
  if (showdown) {
    result.hands = order.map(seat => {
      const cards = state.players[seat].cards.slice();
      return { seat, cards, ...evaluateHand(cards) };
    });
  }
  // Folded money funds the pot, but only a change in eligible seats creates a side pot.
  const levels = [...new Set(state.players.map(p => p.contribution).filter(n => n > 0))].sort((a,b) => a - b);
  let previousLevel = 0;
  for (const level of levels) {
    const contributors = seats.filter(i => state.players[i].contribution >= level);
    const amount = (level - previousLevel) * contributors.length;
    previousLevel = level;
    const eligible = order.filter(i => contributors.includes(i));
    if (contributors.length === 1) {
      // A partial ante can leave a single contributor above the other stacks.
      const seat = contributors[0];
      state.players[seat].balance += amount;
      result.refunds.push({ seat, amount });
      continue;
    }
    // Dead chips with no live contributor in this band belong to the preceding live pot.
    const previousPot = result.pots.at(-1);
    // Eligible seats only disappear as the level rises, so equal counts mean equal sets.
    if (!eligible.length || previousPot?.eligible.length === eligible.length) {
      previousPot.amount += amount;
      continue;
    }
    result.pots.push({ amount, eligible });
  }
  for (const pot of result.pots) {
    const { amount, eligible } = pot;
    const best = eligible.reduce((winner, i) => compareHands(state.players[i].cards, state.players[winner].cards) > 0 ? i : winner);
    const winners = eligible.filter(i => i === best || compareHands(state.players[i].cards, state.players[best].cards) === 0);
    const even = Math.floor(amount / winners.length);
    const shares = winners.map((seat, index) => ({ seat, amount: even + Number(index < amount % winners.length) }));
    for (const share of shares) result.awards[share.seat] += share.amount;
    Object.assign(pot, { winners, shares });
  }
  state.players.forEach((p, i) => { p.balance += result.awards[i]; });
  state.result = result;
  state.turn = null;
  state.phase = state.players[0].balance === 0 || state.players.filter(p => p.balance > 0).length === 1 || state.handNumber === HAND_LIMIT ? 'finished' : 'result';
}

function beginSecondRound(state) {
  state.phase = 'bet2';
  state.currentBet = 0;
  state.lastRaise = ANTE;
  for (const p of state.players) { p.roundBet = 0; p.actedAt = null; }
  advanceBets(state, state.dealer);
}

function advanceBets(state, after) {
  const active = contenders(state);
  if (active.length > 1) {
    const solvent = active.filter(i => state.players[i].balance > 0);
    const next = clockwise(after).find(i => {
      if (!solvent.includes(i)) return false;
      const p = state.players[i];
      return p.roundBet < state.currentBet || (solvent.length > 1 && p.actedAt === null);
    });
    if (next !== undefined) { state.turn = next; return; }
  }
  refundUncalled(state);
  if (active.length === 1 || state.phase === 'bet2') {
    settle(state, active.length > 1);
  } else {
    state.phase = 'draw';
    state.turn = clockwise(state.dealer).find(i => active.includes(i));
  }
}

function legalFor(state, seat) {
  const p = state.players[seat];
  const acting = state.turn === seat;
  const betting = acting && isBetting(state.phase);
  const toCall = betting ? Math.max(0, state.currentBet - p.roundBet) : 0;
  const maxBet = p.roundBet + p.balance;
  const minBet = Math.min(maxBet, state.currentBet + state.lastRaise);
  const reopened = p.actedAt === null || state.currentBet - p.actedAt >= state.lastRaise;
  return {
    check: betting && toCall === 0, fold: betting, call: betting && toCall > 0,
    bet: betting && reopened && maxBet > state.currentBet && state.players.some((op, i) => i !== seat && inHand(op) && op.balance > 0),
    draw: acting && state.phase === 'draw', next: state.phase === 'result' && seat === 0,
    minBet, maxBet, toCall, callAmount: Math.min(toCall, p.balance)
  };
}

function checkAction(state, input) {
  const seat = input?.type === 'next' ? input.seat ?? 0 : input?.seat;
  if (!Number.isInteger(seat) || seat < 0 || seat >= 4) throw new Error('Posto non valido.');
  const legal = legalFor(state, seat);
  const type = input.type;
  if (!['check','fold','call','bet','draw','next'].includes(type) || !legal[type]) throw new Error('Azione non disponibile.');
  if (type === 'draw') {
    if (!Array.isArray(input.cards) || input.cards.length > 5 || new Set(input.cards).size !== input.cards.length ||
        !input.cards.every(id => state.players[seat].cards.includes(id))) throw new Error('Seleziona le carte della tua mano una sola volta.');
    return { type, seat, cards: input.cards.slice() };
  }
  if (type === 'bet') {
    if (!Number.isSafeInteger(input.amount) || input.amount < legal.minBet || input.amount > legal.maxBet) throw new Error('Importo fuori dai limiti.');
    return { type, seat, amount: input.amount };
  }
  return { type, seat };
}

function apply(state, action) {
  const { type, seat } = action;
  if (type === 'next') {
    state.dealer = clockwise(state.dealer).find(i => state.players[i].balance > 0);
    beginHand(state);
    return;
  }
  const p = state.players[seat];
  if (type === 'draw') {
    const discards = new Set(action.cards);
    p.cards = p.cards.map(id => discards.has(id) ? state.deck[state.dealt++] : id);
    p.drawCount = discards.size;
    state.actions.push({ phase: state.phase, type, seat, count: discards.size });
    const next = clockwise(seat).find(i => inHand(state.players[i]) && state.players[i].drawCount === null);
    if (next === undefined) beginSecondRound(state);
    else state.turn = next;
    return;
  }
  let paid = 0;
  if (type === 'fold') p.folded = true;
  if (type === 'call' || type === 'bet') {
    paid = type === 'bet' ? action.amount - p.roundBet : Math.min(p.balance, state.currentBet - p.roundBet);
    p.roundBet += paid;
    p.contribution += paid;
    p.balance -= paid;
    if (type === 'bet') {
      const increase = p.roundBet - state.currentBet;
      state.lastRaise = Math.max(state.lastRaise, increase);
      state.currentBet = p.roundBet;
    }
  }
  p.actedAt = state.currentBet;
  state.actions.push({ phase: state.phase, type, seat, amount: p.roundBet, paid });
  advanceBets(state, seat);
}

export function act(state, input) {
  const action = checkAction(state, input);
  const next = structuredClone(state);
  next.history.push(action);
  apply(next, action);
  return next;
}

export function viewFor(state, seat = 0) {
  if (!seats.includes(seat)) throw new Error('Posto non valido.');
  const standings = state.players.map((p, i) => ({ seat: i, name: p.name, balance: p.balance,
    place: 1 + state.players.filter(other => other.balance > p.balance).length }));
  const shown = state.result?.revealOrder ?? [];
  const players = state.players.map((p, i) => ({
    name: p.name, balance: p.balance, folded: p.folded, roundBet: p.roundBet, contribution: p.contribution, drawCount: p.drawCount,
    cards: i === seat || shown.includes(i) ? [...p.cards] : Array(p.cards.length).fill(null)
  }));
  return structuredClone({
    phase: state.phase, turn: state.turn, dealer: state.dealer, handNumber: state.handNumber,
    pot: state.result ? 0 : potOf(state), players, currentBet: state.currentBet, lastRaise: state.lastRaise,
    legal: legalFor(state, seat), result: state.result, actions: state.actions, standings, revision: state.history.length
  });
}
