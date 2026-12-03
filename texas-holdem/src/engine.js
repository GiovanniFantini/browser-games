import { bestFive } from './evaluate.js';
import { buildPots, potLayers } from './pots.js';

const NAMES = ['Tu', 'Ada', 'Nino', 'Lia', 'Elio', 'Mira'];
const STREETS = ['preflop', 'flop', 'turn', 'river'];

function nextSeat(from, seats, direction = 1) {
  for (let distance = 1; distance <= NAMES.length; distance++) {
    const seat = (from + direction * distance + NAMES.length) % NAMES.length;
    if (seats.includes(seat)) return seat;
  }
  return null;
}

function shuffle(state) {
  const deck = Array.from({ length: 52 }, (_, id) => id);
  for (let i = deck.length - 1; i > 0; i--) {
    state.rng = (state.rng + 0x6d2b79f5) >>> 0;
    let value = state.rng;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    const j = Math.floor(((value ^ (value >>> 14)) >>> 0) * (i + 1) / 4294967296);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function contribute(state, player, amount) {
  player.balance -= amount;
  player.streetBet += amount;
  player.contribution += amount;
  player.allIn = player.balance === 0;
  state.pot += amount;
}

function startRound(state) {
  const active = state.players.filter(p => p.balance > 0).map(p => p.seat);
  state.round++;
  state.bigBlindSeat = nextSeat(state.bigBlindSeat, active);
  state.smallBlindSeat = nextSeat(state.bigBlindSeat, active, -1);
  state.dealer = active.length === 2 ? state.smallBlindSeat : nextSeat(state.smallBlindSeat, active, -1);
  state.smallBlind = 2 ** Math.min(6, Math.floor((state.round - 1) / 4));
  state.bigBlind = state.smallBlind * 2;
  state.street = 'preflop';
  state.phase = 'play';
  state.currentBet = state.lastRaise = state.bigBlind;
  state.deck = shuffle(state);
  state.board = [];
  state.bettingLine = [];
  state.burns = [];
  state.payments = [];
  state.pots = [];
  state.showdown = false;
  state.pot = 0;
  for (const p of state.players) {
    Object.assign(p, { startBalance: p.balance, cards: [], folded: !p.balance, allIn: false,
      streetBet: 0, contribution: 0, actedAt: null, best: null });
  }
  let seat = state.dealer;
  for (let i = 0; i < active.length * 2; i++) {
    seat = nextSeat(seat, active);
    state.players[seat].cards.push(state.deck.pop());
  }
  for (const [index, stake] of [[state.smallBlindSeat, state.smallBlind], [state.bigBlindSeat, state.bigBlind]]) {
    const player = state.players[index];
    contribute(state, player, Math.min(stake, player.balance));
  }
  advance(state, state.bigBlindSeat);
}

function dealStreet(state) {
  state.street = STREETS[STREETS.indexOf(state.street) + 1];
  state.burns.push(state.deck.pop());
  const count = state.street === 'flop' ? 3 : 1;
  for (let i = 0; i < count; i++) state.board.push(state.deck.pop());
  state.currentBet = 0;
  state.lastRaise = state.bigBlind;
  for (const player of state.players) {
    player.streetBet = 0;
    player.actedAt = null;
  }
}

function finishBetting(state, showdown) {
  state.phase = 'pay';
  state.turn = null;
  state.showdown = showdown;
  if (showdown) {
    for (const player of state.players.filter(p => !p.folded)) {
      player.best = bestFive([...state.board, ...player.cards]);
    }
  }
  state.pots = buildPots(state.players, state.dealer, state.board);
}

function advance(state, from) {
  const live = state.players.filter(p => !p.folded);
  if (live.length === 1) return finishBetting(state, false);
  const betting = live.filter(p => !p.allIn);
  if (betting.length === 1) {
    // When everyone else is all-in a player can match only chips actually posted.
    const facing = Math.max(...live.filter(p => p !== betting[0]).map(p => p.streetBet));
    state.currentBet = Math.max(betting[0].streetBet, facing);
  }
  const pending = betting.filter(p => p.streetBet < state.currentBet || (betting.length > 1 && p.actedAt === null));
  if (pending.length) {
    state.turn = nextSeat(from, pending.map(p => p.seat));
    return;
  }
  if (betting.length <= 1) {
    while (state.street !== 'river') dealStreet(state);
  }
  if (state.street === 'river') return finishBetting(state, true);
  dealStreet(state);
  advance(state, state.dealer);
}

function legalFor(state, seat) {
  const player = state.players[seat];
  const playing = state.phase === 'play' && state.turn === seat;
  const toCall = Math.max(0, state.currentBet - player.streetBet);
  const maxRaiseTo = player.balance + player.streetBet;
  const opponentCanAct = state.players.some(p => p.seat !== seat && !p.folded && !p.allIn);
  const raise = playing && opponentCanAct && maxRaiseTo > state.currentBet &&
    (player.actedAt === null || state.currentBet - player.actedAt >= state.lastRaise);
  return {
    fold: playing, check: playing && toCall === 0, call: playing && toCall > 0, raise,
    next: seat === 0 && (state.phase === 'pay' || state.phase === 'result'),
    callAmount: playing ? Math.min(player.balance, toCall) : 0,
    minRaiseTo: raise ? Math.min(maxRaiseTo, state.currentBet + state.lastRaise) : 0,
    maxRaiseTo: raise ? maxRaiseTo : 0
  };
}

function pay(state) {
  const pot = state.pots[state.payments.length];
  for (const award of pot.awards) state.players[award.seat].balance += award.amount;
  state.payments.push(pot);
  state.pot -= pot.amount;
  if (state.payments.length < state.pots.length) return;
  const active = state.players.filter(p => p.balance > 0);
  const busted = state.players.filter(p => p.startBalance > 0 && !p.balance);
  // Equal starting stacks eliminated together share their finishing place.
  for (const p of busted) {
    p.place = 1 + active.length + busted.filter(other => other.startBalance > p.startBalance).length;
  }
  if (active.length === 1) {
    active[0].place = 1;
    state.winners = [active[0].seat];
    state.phase = 'finished';
  } else state.phase = 'result';
}

export function newGame(seed = globalThis.crypto.getRandomValues(new Uint32Array(1))[0]) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Seme non valido.');
  const state = {
    seed, rng: seed, history: [], round: 0, bigBlindSeat: 1, winners: [],
    players: NAMES.map((name, seat) => ({ name, seat, balance: 100, place: null }))
  };
  startRound(state);
  return state;
}

export function act(state, input) {
  const seat = input?.seat ?? (input?.type === 'next' ? 0 : null);
  const type = input?.type;
  if (!Number.isInteger(seat) || seat < 0 || seat >= NAMES.length) throw new RangeError('Posto non valido.');
  const legal = legalFor(state, seat);
  if (!['fold','check','call','raise','next'].includes(type) || !legal[type]) throw new Error('Mossa non disponibile.');
  if (type === 'raise' && (!Number.isInteger(input.amount) || input.amount < legal.minRaiseTo || input.amount > legal.maxRaiseTo)) {
    throw new RangeError('Importo del rilancio non valido.');
  }
  // Old history entries are immutable. Avoid copying an entire tournament at every move.
  const next = structuredClone({ ...state, history: undefined });
  next.history = [...state.history, type === 'raise' ? { type, seat, amount: input.amount } : { type, seat }];
  if (type === 'next') {
    if (next.phase === 'pay') pay(next);
    else startRound(next);
    return next;
  }
  const player = next.players[seat];
  next.bettingLine.push({ seat, type, street: state.street, amount: type === 'raise' ? input.amount : legal.callAmount });
  if (type === 'fold') player.folded = true;
  if (type === 'call') contribute(next, player, legal.callAmount);
  if (type === 'raise') {
    const increment = input.amount - next.currentBet;
    if (increment >= next.lastRaise) next.lastRaise = increment;
    next.currentBet = input.amount;
    contribute(next, player, input.amount - player.streetBet);
  }
  player.actedAt = next.currentBet;
  advance(next, seat);
  return next;
}

export function viewFor(state, seat = 0) {
  if (!Number.isInteger(seat) || !state.players[seat]) throw new RangeError('Posto non valido.');
  const { phase, street, turn, round, dealer, smallBlindSeat, bigBlindSeat, smallBlind, bigBlind,
    currentBet, lastRaise, pot, showdown } = state;
  return structuredClone({
    phase, street, turn, round, dealer, smallBlindSeat, bigBlindSeat, smallBlind, bigBlind,
    bettingLine: state.bettingLine, currentBet, lastRaise, pot, showdown, board: state.board, pots: phase === 'play' ? potLayers(state.players) : state.pots,
    payments: state.payments, winners: state.winners, revision: state.history.length,
    legal: legalFor(state, seat),
    players: state.players.map(p => ({
      seat: p.seat, name: p.name, balance: p.balance, cards: p.seat === seat || (showdown && !p.folded) ? p.cards : p.cards.map(() => null),
      folded: p.folded, allIn: p.allIn, streetBet: p.streetBet, contribution: p.contribution, place: p.place, best: p.best
    }))
  });
}
