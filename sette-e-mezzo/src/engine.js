import { scoreHand } from './score.js';

const NAMES = ['Tu', 'Ada', 'Nino', 'Lia'];
const ROUND_LIMIT = 8;
const MAX_STAKE = 5;

function shuffledDeck(state) {
  const deck = Array.from({ length: 40 }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    state.rng = (state.rng + 0x6d2b79f5) >>> 0;
    let value = state.rng;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    const index = Math.floor(((value ^ (value >>> 14)) >>> 0) / 4294967296 * (i + 1));
    [deck[i], deck[index]] = [deck[index], deck[i]];
  }
  return deck;
}

function stakeLimit(state, seat) {
  const available = Math.floor(state.players[state.bank].balance / 2) - state.escrow;
  if (available < 1) return 0;
  const later = state.players.filter((p, index) => index > seat && p.status === 'waiting').length;
  return Math.min(MAX_STAKE, state.players[seat].balance, Math.max(1, available - later));
}

function nextBank(state) {
  for (let step = 1; step <= 3; step++) {
    const seat = 1 + (state.bank - 1 + step) % 3;
    if (state.players[seat].balance >= 2) return seat;
  }
  return null;
}

function beginRound(state) {
  state.round++;
  state.phase = 'bet';
  state.turn = 0;
  state.deck = shuffledDeck(state);
  state.dealt = 0;
  state.escrow = 0;
  state.payments = [];
  state.players.forEach((p, seat) => {
    p.bet = 0;
    p.cards = [];
    p.outcome = null;
    if (seat === state.bank) p.status = 'bank';
    else p.status = p.balance > 0 ? 'waiting' : 'skipped';
  });
}

export function newGame(seed = globalThis.crypto.getRandomValues(new Uint32Array(1))[0]) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Seme del mazzo non valido.');
  const state = {
    seed, rng: seed, history: [], bank: 3, round: 0,
    players: NAMES.map(name => ({ name, balance: 40 }))
  };
  beginRound(state);
  return state;
}

function completeRound(state) {
  state.turn = null;
  state.phase = state.round >= ROUND_LIMIT || state.players[0].balance < 1 || nextBank(state) === null
    ? 'finished' : 'result';
}

function beginPayments(state) {
  state.turn = null;
  if (state.escrow === 0) completeRound(state);
  else state.phase = 'pay';
}

function nextPlayer(state) {
  const next = state.players.findIndex(p => p.status === 'ready');
  if (next >= 0) {
    state.turn = next;
    state.players[next].status = 'playing';
  } else if (state.escrow === 0) {
    state.players[state.bank].status = 'stood';
    completeRound(state);
  } else {
    state.phase = 'bank';
    state.turn = state.bank;
    state.players[state.bank].status = 'playing';
  }
}

function placeBet(state, seat, amount) {
  const player = state.players[seat];
  player.bet = amount;
  player.balance -= amount;
  player.status = 'ready';
  state.escrow += amount;
  for (let index = seat + 1; index < state.players.length; index++) {
    const next = state.players[index];
    if (next.status !== 'waiting') continue;
    if (stakeLimit(state, index) > 0) { state.turn = index; return; }
    next.status = 'skipped';
  }
  for (const p of state.players) {
    if (p.status !== 'skipped') p.cards.push(state.deck[state.dealt++]);
  }
  state.phase = 'play';
  nextPlayer(state);
}

function settle(state, seat, reason) {
  const p = state.players[seat];
  const stake = p.bet;
  const gain = reason === 'royal' ? 2 * stake : ['win', 'bank-bust'].includes(reason) ? stake : -stake;
  // The stake is already in escrow. Return it together with the net result.
  state.escrow -= stake;
  p.balance += stake + gain;
  state.players[state.bank].balance -= gain;
  p.outcome = { seat, stake, delta: gain, reason };
  state.payments.push(p.outcome);
  p.status = reason === 'bust' ? 'bust' : 'paid';
}

function playCard(state, seat, hit) {
  const p = state.players[seat];
  if (hit) p.cards.push(state.deck[state.dealt++]);
  const { half, bust } = scoreHand(p.cards);
  if (hit && half < 15 && state.dealt < state.deck.length) return;
  p.status = bust ? 'bust' : 'stood';
  if (seat === state.bank) {
    beginPayments(state);
    return;
  }
  if (bust) settle(state, seat, 'bust');
  nextPlayer(state);
}

function payNext(state) {
  const seat = state.players.findIndex(p => p.bet > 0 && !p.outcome);
  const buyer = scoreHand(state.players[seat].cards);
  const bank = scoreHand(state.players[state.bank].cards);
  let reason;
  if (!bank.bust && buyer.half === bank.half) reason = 'tie';
  else if (!bank.bust && buyer.half < bank.half) reason = 'loss';
  else if (buyer.royal) reason = 'royal';
  else reason = bank.bust ? 'bank-bust' : 'win';
  settle(state, seat, reason);
  if (state.escrow === 0) completeRound(state);
}

function legalFor(state, seat) {
  const current = state.turn === seat;
  const bet = current && state.phase === 'bet';
  const playing = current && (state.phase === 'play' || state.phase === 'bank');
  return {
    bet, minBet: bet ? 1 : 0, maxBet: bet ? stakeLimit(state, seat) : 0,
    hit: playing && state.dealt < state.deck.length, stand: playing,
    next: seat === 0 && (state.phase === 'pay' || state.phase === 'result')
  };
}

export function act(state, input) {
  const type = input?.type;
  const seat = input?.seat ?? (type === 'next' ? 0 : null);
  if (!Number.isInteger(seat) || seat < 0 || seat >= 4) throw new Error('Posto non valido.');
  const legal = legalFor(state, seat);
  if (!['bet', 'hit', 'stand', 'next'].includes(type) || !legal[type]) throw new Error('Azione non disponibile.');
  const action = { type, seat };
  if (type === 'bet') {
    if (!Number.isSafeInteger(input.amount) || input.amount < legal.minBet || input.amount > legal.maxBet) {
      throw new Error('Posta fuori dai limiti del banco.');
    }
    action.amount = input.amount;
  }
  const next = structuredClone(state);
  next.history.push(action);
  if (type === 'bet') placeBet(next, seat, action.amount);
  else if (type === 'hit' || type === 'stand') playCard(next, seat, type === 'hit');
  else if (next.phase === 'pay') payNext(next);
  else {
    next.bank = nextBank(next);
    beginRound(next);
  }
  return next;
}

export function viewFor(state, seat = 0) {
  if (!Number.isInteger(seat) || seat < 0 || seat >= 4) throw new RangeError('Posto non valido.');
  const revealed = ['pay', 'result', 'finished'].includes(state.phase);
  const players = state.players.map((p, index) => {
    const known = index === seat || revealed || p.status === 'bust';
    const score = known && p.cards.length ? scoreHand(p.cards) : {};
    return {
      name: p.name, balance: p.balance, cards: p.cards.map((id, i) => known || i > 0 ? id : null),
      bet: p.bet, status: p.status, half: score.half ?? null, wildHalf: score.wildHalf ?? null,
      royal: score.royal ?? null, outcome: p.outcome ? { ...p.outcome } : null
    };
  });
  return {
    phase: state.phase, turn: state.turn, bank: state.bank, round: state.round, revision: state.history.length,
    players, legal: legalFor(state, seat), escrow: state.escrow, payments: state.payments.map(p => ({ ...p }))
  };
}
