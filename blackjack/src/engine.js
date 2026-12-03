import { scoreHand } from './score.js';

const ACTIONS = ['bet', 'hit', 'stand', 'split', 'double', 'next'];
const BANK = 3;

function shuffle(state) {
  const shoe = Array.from({ length: 312 }, (_, i) => i);
  for (let i = shoe.length - 1; i > 0; i--) {
    state.rng = (state.rng + 0x6d2b79f5) >>> 0;
    let value = state.rng;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    const j = Math.floor(((value ^ (value >>> 14)) >>> 0) / 4294967296 * (i + 1));
    [shoe[i], shoe[j]] = [shoe[j], shoe[i]];
  }
  state.shoe = shoe;
  state.discard = [];
  state.shuffleCount++;
}

function beginRound(state) {
  for (const player of state.players) {
    for (const hand of player.hands) state.discard.push(...hand.cards);
    player.hands = [];
  }
  state.discard.push(...state.dealer.cards);
  state.dealer.cards = [];
  state.dealer.revealed = false;
  if (state.shoe.length < 104) shuffle(state);
  state.phase = 'bet';
  state.round++;
  state.turn = 0;
  state.activeHand = null;
  state.payments = [];
}

export function newGame(seed = globalThis.crypto.getRandomValues(new Uint32Array(1))[0]) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Seme non valido.');
  const state = {
    seed, rng: seed, history: [], shoe: [], discard: [], shuffleCount: 0, round: 0, escrow: 0,
    players: ['Tu', 'Ada', 'Nino'].map(name => ({ name, balance: 60, hands: [] })),
    dealer: { name: 'Banco', balance: 2000, cards: [], revealed: false }
  };
  beginRound(state);
  return state;
}

function freshHand(stake, cards = [], split = false) {
  return { cards, stake, split, doubled: false, status: 'waiting', outcome: null };
}

function score(hand) {
  return scoreHand(hand.cards, { split: hand.split });
}

function settle(state, seat, index, reason) {
  const player = state.players[seat];
  const hand = player.hands[index];
  const stake = hand.stake;
  const delta = {
    blackjack: stake * 1.5, win: stake, 'dealer-bust': stake, push: 0,
    loss: -stake, bust: -stake, 'dealer-blackjack': -stake
  }[reason];
  state.escrow -= stake;
  player.balance += stake + delta;
  state.dealer.balance -= delta;
  hand.status = reason === 'bust' ? 'bust' : 'paid';
  hand.outcome = { seat, hand: index, stake, delta, reason };
  state.payments.push(hand.outcome);
}

function beginPayments(state) {
  state.turn = null;
  state.activeHand = null;
  if (state.escrow > 0) state.phase = 'pay';
  else state.phase = state.round >= 12 || state.players[0].balance < 2 ? 'finished' : 'result';
}

function nextHand(state) {
  for (const [seat, player] of state.players.entries()) {
    const index = player.hands.findIndex(hand => hand.status === 'waiting');
    if (index >= 0) {
      state.phase = 'play';
      state.turn = seat;
      state.activeHand = index;
      player.hands[index].status = 'playing';
      return;
    }
  }
  state.dealer.revealed = true;
  state.activeHand = null;
  if (state.escrow === 0) beginPayments(state);
  else {
    state.phase = 'bank';
    state.turn = BANK;
  }
}

function placeBet(state, seat, stake) {
  const player = state.players[seat];
  player.balance -= stake;
  state.escrow += stake;
  player.hands.push(freshHand(stake));
  const nextSeat = state.players.findIndex((entry, i) => i > seat && entry.balance >= 2);
  if (nextSeat >= 0) {
    state.turn = nextSeat;
    return;
  }
  for (let i = 0; i < 2; i++) {
    for (const entry of state.players) {
      if (entry.hands.length) entry.hands[0].cards.push(state.shoe.pop());
    }
    state.dealer.cards.push(state.shoe.pop());
  }
  if (scoreHand(state.dealer.cards).natural) {
    state.dealer.revealed = true;
    beginPayments(state);
    return;
  }
  state.players.forEach((entry, i) => {
    if (entry.hands.length && score(entry.hands[0]).natural) settle(state, i, 0, 'blackjack');
  });
  nextHand(state);
}

function play(state, seat, type) {
  const player = state.players[seat];
  const index = state.activeHand;
  const hand = player.hands[index];
  if (type === 'split' || type === 'double') {
    player.balance -= hand.stake;
    state.escrow += hand.stake;
  }
  if (type === 'split') {
    const aces = hand.cards[0] % 13 === 12;
    player.hands = hand.cards.map(card => freshHand(hand.stake, [card, state.shoe.pop()], true));
    for (const splitHand of player.hands) {
      if (aces || score(splitHand).total === 21) splitHand.status = 'stood';
    }
    nextHand(state);
    return;
  }
  if (type === 'double') {
    hand.stake *= 2;
    hand.doubled = true;
  }
  if (type !== 'stand') hand.cards.push(state.shoe.pop());
  const value = score(hand);
  if (value.bust) settle(state, seat, index, 'bust');
  else if (type === 'hit' && value.total < 21) return;
  else hand.status = 'stood';
  nextHand(state);
}

function payNext(state) {
  const bank = scoreHand(state.dealer.cards);
  for (const [seat, player] of state.players.entries()) {
    const index = player.hands.findIndex(hand => !hand.outcome);
    if (index < 0) continue;
    const value = score(player.hands[index]);
    let reason;
    if (bank.natural) reason = value.natural ? 'push' : 'dealer-blackjack';
    else if (bank.bust) reason = 'dealer-bust';
    else if (value.total === bank.total) reason = 'push';
    else reason = value.total > bank.total ? 'win' : 'loss';
    settle(state, seat, index, reason);
    beginPayments(state);
    return;
  }
}

function legalFor(state, seat) {
  const current = state.turn === seat;
  const bet = current && state.phase === 'bet';
  const playing = current && state.phase === 'play';
  const bank = current && state.phase === 'bank';
  const hand = playing ? state.players[seat].hands[state.activeHand] : null;
  const two = hand?.cards.length === 2 && state.players[seat].balance >= hand.stake;
  return {
    bet, minBet: bet ? 2 : 0, maxBet: bet ? Math.min(10, 2 * Math.floor(state.players[seat].balance / 2)) : 0,
    hit: playing || (bank && scoreHand(state.dealer.cards).total < 17),
    stand: playing || (bank && scoreHand(state.dealer.cards).total >= 17),
    split: two && !hand.split && hand.cards[0] % 13 === hand.cards[1] % 13,
    double: two, next: seat === 0 && ['pay', 'result'].includes(state.phase)
  };
}

function checkSeat(seat) {
  if (!Number.isInteger(seat) || seat < 0 || seat > BANK) throw new RangeError('Posto non valido.');
}

export function act(state, input) {
  const type = input?.type;
  const seat = input?.seat ?? (type === 'next' ? 0 : null);
  checkSeat(seat);
  const legal = legalFor(state, seat);
  if (!ACTIONS.includes(type) || !legal[type]) throw new Error('Azione non disponibile.');
  const action = { type, seat };
  if (type === 'bet') {
    const amount = input.amount;
    if (!Number.isInteger(amount) || amount % 2 !== 0 || amount < legal.minBet || amount > legal.maxBet) {
      throw new RangeError('Posta non valida.');
    }
    action.amount = amount;
  }
  const next = structuredClone(state);
  next.history.push(action);
  if (type === 'bet') placeBet(next, seat, action.amount);
  else if (type === 'next') {
    if (next.phase === 'pay') payNext(next);
    else beginRound(next);
  } else if (seat !== BANK) play(next, seat, type);
  else if (type === 'stand') beginPayments(next);
  else {
    next.dealer.cards.push(next.shoe.pop());
    if (scoreHand(next.dealer.cards).bust) beginPayments(next);
  }
  return next;
}

export function viewFor(state, seat = 0) {
  checkSeat(seat);
  const { revealed, balance, name } = state.dealer;
  const cards = state.dealer.cards.map((card, i) => i === 1 && !revealed ? null : card);
  const bank = scoreHand(cards.filter(card => card !== null));
  // Every discarded hand was shown when the previous round ended.
  const unseenByValue = [0,24,24,24,24,24,24,24,24,24,96];
  for (const id of [...state.discard, ...cards, ...state.players.flatMap(p => p.hands.flatMap(h => h.cards))]) {
    if (id !== null) {
      const rank = id % 13 + 2;
      unseenByValue[rank === 14 ? 1 : Math.min(rank, 10)]--;
    }
  }
  return {
    phase: state.phase, turn: state.turn, activeHand: state.activeHand, revision: state.history.length,
    difficulty: state.difficulty ?? 'media', unseenByValue, round: state.round, legal: legalFor(state, seat), escrow: state.escrow,
    players: state.players.map(player => ({
      name: player.name, balance: player.balance,
      hands: player.hands.map(hand => ({
        ...hand, cards: [...hand.cards], ...score(hand), outcome: hand.outcome && { ...hand.outcome }
      }))
    })),
    dealer: { cards, revealed, name, balance, total: bank.total, soft: bank.soft, natural: revealed ? bank.natural : null },
    shoeCount: state.shoe.length, discardCount: state.discard.length, shuffleCount: state.shuffleCount,
    payments: state.payments.map(payment => ({ ...payment }))
  };
}
