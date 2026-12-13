export const places = {
  borgo: { name: 'Borgo', mark: '▦' },
  bosco: { name: 'Bosco', mark: '▲' },
  riva: { name: 'Riva', mark: '≈' },
  collina: { name: 'Collina', mark: '●' },
};

export const figures = {
  casa: 'Casa', albero: 'Albero', volpe: 'Volpe', barca: 'Barca',
  lanterna: 'Lanterna', fiore: 'Fiore', luna: 'Luna', aquilone: 'Aquilone',
  eco: 'Eco', staffetta: 'Staffetta', bivio: 'Bivio',
};

const placeIds = Object.keys(places);
const pictures = Object.keys(figures).slice(0, 8);

export const cards = new Map([
  ...placeIds.flatMap(place => [
    ...pictures.flatMap(figure => [1, 2].map(copy => ({
      id: `${figure}-${place}-${copy}`, kind: 'picture', figure, place,
    }))),
    ...['eco', 'staffetta'].map(kind => ({
      id: `${kind}-${place}`, kind, figure: kind, place,
    })),
  ]),
  ...placeIds.map((place, i) => ({
    id: `bivio-${place}`, kind: 'bivio', figure: 'bivio',
    choices: [place, placeIds[(i + 1) % placeIds.length]],
  })),
].map(card => [card.id, card]));

function mix(ids, random) {
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

export function start(count, random = Math.random) {
  if (!Number.isInteger(count) || count < 2 || count > 6) throw new RangeError('Servono da 2 a 6 giocatori.');
  const deck = mix([...cards.keys()], random);
  const hands = Array.from({ length: count }, () => []);
  for (let round = 0; round < 6; round++) {
    for (const hand of hands) hand.push(deck.pop());
  }
  const skipped = [];
  while (cards.get(deck.at(-1)).kind !== 'picture') skipped.push(deck.pop());
  const pile = [deck.pop()];
  if (skipped.length) {
    deck.push(...skipped);
    mix(deck, random);
  }
  return { hands, deck, pile, place: null, publicCards: hands.map(() => null),
    turn: 0, passes: 0, phase: 'move', result: null };
}

export function matches(card, top, place) {
  if (card.kind === 'bivio') return true;
  if (top.kind === 'bivio') return card.place === place;
  return card.place === top.place ||
    (card.kind === 'picture' && top.kind === 'picture' && card.figure === top.figure);
}

export function legal(state) {
  const hand = state.hands[state.turn];
  const top = cards.get(state.pile.at(-1));
  switch (state.phase) {
    case 'move': {
      const playable = hand.filter(id => matches(cards.get(id), top, state.place));
      return playable.length ? playable.map(id => ({ type: 'play', value: id })) : [{ type: 'draw' }];
    }
    case 'bivio': return top.choices.map(value => ({ type: 'place', value }));
    case 'eco': return [...hand.filter(id => {
      const card = cards.get(id);
      return card.kind === 'picture' && card.place === top.place;
    }).map(value => ({ type: 'extra', value })), { type: 'skip' }];
    case 'staffetta': return hand.map(value => ({ type: 'give', value }));
    default: return [];
  }
}

function finish(state, winners, reason, events) {
  state.result = { winners, reason };
  state.phase = 'end';
  events.push({ type: 'end', winners });
}

function endTurn(state, events) {
  if (state.passes === state.hands.length) {
    const counts = state.hands.map(hand => hand.length);
    const fewest = Math.min(...counts);
    finish(state, counts.flatMap((count, i) => count === fewest ? [i] : []), 'stallo', events);
    return;
  }
  const last = state.hands[state.turn].length === 1 ? state.hands[state.turn][0] : null;
  if (last && last !== state.publicCards[state.turn]) {
    events.push({ type: 'last', player: state.turn });
  }
  state.publicCards[state.turn] = last;
  state.turn = (state.turn + 1) % state.hands.length;
  state.phase = 'move';
}

function play(state, id, events, extra = false) {
  const { turn } = state;
  const hand = state.hands[turn];
  hand.splice(hand.indexOf(id), 1);
  state.publicCards[turn] = null;
  state.pile.push(id);
  state.place = null;
  state.passes = 0;
  const card = cards.get(id);
  events.push({ type: 'play', card: id, player: turn, extra });
  if (!hand.length) {
    finish(state, [turn], 'mano', events);
  } else if (card.kind === 'bivio' || card.kind === 'staffetta') {
    state.phase = card.kind;
  } else if (card.kind === 'eco' && hand.some(id => {
    const candidate = cards.get(id);
    return candidate.kind === 'picture' && candidate.place === card.place;
  })) {
    state.phase = 'eco';
  } else {
    endTurn(state, events);
  }
}

export function act(state, action, random = Math.random) {
  if (!legal(state).some(move => move.type === action.type && move.value === action.value)) return null;
  const events = [];
  const { turn } = state;
  const hand = state.hands[turn];
  const value = action.value;
  switch (action.type) {
    case 'play': play(state, value, events); break;
    case 'extra': play(state, value, events, true); break;
    case 'skip': endTurn(state, events); break;
    case 'place':
      state.place = value;
      events.push({ type: 'place', place: value, player: turn });
      endTurn(state, events);
      break;
    case 'give': {
      const next = (turn + 1) % state.hands.length;
      hand.splice(hand.indexOf(value), 1);
      state.hands[next].push(value);
      state.publicCards[next] = null;
      events.push({ type: 'give', player: turn, next });
      if (!hand.length) finish(state, [turn], 'mano', events);
      else endTurn(state, events);
      break;
    }
    case 'draw': {
      if (!state.deck.length && state.pile.length > 1) {
        state.deck = mix(state.pile.splice(0, state.pile.length - 1), random);
        events.push({ type: 'recycle' });
      }
      if (!state.deck.length) {
        state.passes++;
        events.push({ type: 'pass', player: turn });
        endTurn(state, events);
        break;
      }
      const drawn = state.deck.pop();
      hand.push(drawn);
      state.publicCards[turn] = null;
      state.passes = 0;
      events.push({ type: 'draw', player: turn });
      if (matches(cards.get(drawn), cards.get(state.pile.at(-1)), state.place)) play(state, drawn, events);
      else endTurn(state, events);
      break;
    }
  }
  return events;
}

export function viewFor(state, player) {
  return {
    hand: [...state.hands[player]],
    counts: state.hands.map(hand => hand.length),
    publicCards: [...state.publicCards],
    turn: state.turn, phase: state.phase, place: state.place,
    top: state.pile.at(-1), deckCount: state.deck.length,
    canRecycle: state.pile.length > 1,
    moves: player === state.turn ? legal(state) : [],
  };
}

export function botMove(view, random = Math.random) {
  const next = (view.turn + 1) % view.counts.length;
  const exposed = cards.get(view.publicCards[next]);
  const hand = view.hand.map(id => cards.get(id));
  const score = move => {
    const card = cards.get(move.value);
    const place = move.type === 'place' ? move.value : card?.place;
    const blocks = exposed && place && !matches(exposed, { kind: 'bivio' }, place);
    const group = hand.filter(other => other !== card && other.place === place).length;
    if (move.type === 'place') return group + (blocks ? 4 : 0);
    if (move.type === 'give') return (card.kind === 'picture' ? 4 : 0) - group;
    if (move.type === 'extra') return 10 + group;
    if (move.type !== 'play') return 0;
    if (card.kind === 'staffetta') return 8;
    if (card.kind === 'eco' && hand.some(other => other.kind === 'picture' && other.place === place)) return 8;
    if (card.kind === 'bivio') return hand.length <= 2 ? 5 : -1;
    return group + (exposed && !matches(exposed, card, null) ? 5 : 0);
  };
  return view.moves.map(move => ({ move, weight: score(move) + random() }))
    .sort((a, b) => b.weight - a.weight)[0]?.move;
}
