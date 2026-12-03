'use strict';

const ScalaDeal = (() => {
  const ranks = Object.freeze(['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);
  const suits = Object.freeze(['♣', '♦', '♥', '♠']);
  const seatCount = 4;
  const handSize = 13;
  const eliminationLimit = 101;
  const allSeats = Object.freeze([0, 1, 2, 3]);
  const shuffleStep = 0x6d2b79f5;

  function makeDeck() {
    const cards = [];
    for (const pack of [0, 1]) {
      for (const suit of suits) {
        for (const rank of ranks) cards.push({ id: `${pack}:${rank}${suit}`, pack, rank, suit });
      }
      for (const joker of [0, 1]) {
        cards.push({ id: `${pack}:joker:${joker}`, pack, rank: 'JOKER', suit: null });
      }
    }
    return cards;
  }

  // Mulberry32 is reserved for the deck. Keep its state between shuffles.
  function shuffle(cards, randomState) {
    for (let i = cards.length - 1; i > 0; i--) {
      randomState = (randomState + shuffleStep) >>> 0;
      let bits = Math.imul(randomState ^ randomState >>> 15, randomState | 1);
      bits ^= bits + Math.imul(bits ^ bits >>> 7, bits | 61);
      const j = Math.floor(((bits ^ bits >>> 14) >>> 0) / 2 ** 32 * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return randomState;
  }

  function nextSeat(seat, active) {
    do seat = (seat + 1) % seatCount;
    while (!active.includes(seat));
    return seat;
  }

  function deal(seed, dealer = 0, active = allSeats) {
    const deck = makeDeck();
    const deckRandomState = shuffle(deck, seed >>> 0);

    // Seats in clockwise order from the player: south, west, north, east.
    const hands = Array.from({ length: seatCount }, () => []);
    for (let round = 0; round < handSize; round++) {
      let seat = dealer;
      for (let offset = 0; offset < active.length; offset++) {
        seat = nextSeat(seat, active);
        hands[seat].push(deck.pop());
      }
    }
    const discard = [deck.pop()];
    return { hands, stock: deck, discard, dealer, deckRandomState };
  }

  function begin(seed, dealer = 0, active = allSeats, first = dealer) {
    return { ...deal(seed, dealer, active), seat: first, active: [...active], opened: [false, false, false, false],
      completed: [], melds: [], phase: 'draw', collected: null, declaration: null };
  }

  function draw(round) {
    if (round.phase !== 'draw' || !round.stock.length) return false;
    round.hands[round.seat].push(round.stock.pop());
    round.declaration = null;
    round.phase = 'discard';
    return true;
  }

  const isJoker = card => card.rank === 'JOKER';
  const penalty = card => isJoker(card) ? 25 : card.rank === 'A' ? 11 : Number(card.rank) || 10;
  const sameFace = (a, b) => a.rank === b.rank && a.suit === b.suit;
  const sequence = [...ranks, 'A'];

  function meldOptions(cards) {
    if (cards.length < 3 || cards.length > sequence.length || new Set(cards).size !== cards.length) return [];
    const jokers = cards.filter(isJoker);
    if (jokers.length > 1) return [];
    const [joker] = jokers;
    const natural = cards.filter(card => !isJoker(card));
    if (natural.some(card => !ranks.includes(card.rank) || !suits.includes(card.suit))) return [];
    const { rank, suit } = natural[0];
    if (cards.length <= 4 && natural.every(card => card.rank === rank) &&
        new Set(natural.map(card => card.suit)).size === natural.length) {
      if (!joker) return [{ kind: 'group', cards }];
      return suits.filter(seme => natural.every(card => card.suit !== seme)).map(seme => ({
        kind: 'group', cards: [...natural, joker], joker: { rank, suit: seme },
      }));
    }
    if (natural.some(card => card.suit !== suit)) return [];
    const byRank = new Map(natural.map(card => [card.rank, card]));
    if (byRank.size !== natural.length) return [];

    const options = [];
    for (let start = 0; start + cards.length <= sequence.length; start++) {
      const window = sequence.slice(start, start + cards.length);
      if (natural.some(card => !window.includes(card.rank))) continue;
      const openings = window.flatMap((entry, index) => {
        // FISCA art. 3.2 allows at most 13 natural cards. In a 14-card run the joker stands for either ace.
        if (cards.length === sequence.length) return entry === 'A' ? [index] : [];
        return byRank.has(entry) ? [] : [index];
      });
      if (!joker) {
        if (!openings.length) options.push({ kind: 'run', cards: window.map(entry => byRank.get(entry)) });
        continue;
      }
      if (cards.length === sequence.length && byRank.size !== ranks.length) continue;
      for (const index of openings) {
        options.push({ kind: 'run', cards: window.map((entry, i) => i === index ? joker : byRank.get(entry)),
          joker: { rank: window[index], suit } });
      }
    }
    return options;
  }

  function validateMeld(cards, placement) {
    return meldOptions(cards).find(meld => {
      if (!meld.joker) return !placement;
      if (meld.kind === 'group') return placement?.suit === meld.joker.suit;
      return placement?.index === meld.cards.findIndex(isJoker);
    }) ?? null;
  }

  function meldPoints(meld) {
    return meld.cards.reduce((total, card, index) => {
      const { rank } = isJoker(card) ? meld.joker : card;
      if (rank === 'A') return total + (meld.kind === 'run' && index === 0 ? 1 : 11);
      return total + (Number(rank) || 10);
    }, 0);
  }

  const openingMinimum = 40;
  const openingPoints = melds => melds.reduce((total, meld) => total + meldPoints(meld), 0);
  const firstRoundComplete = round => round.active.every(seat => round.completed.includes(seat));
  const openingReserve = round => firstRoundComplete(round) ? 1 : 2;

  function handMelds(round, games) {
    const hand = round.hands[round.seat];
    const byId = new Map(hand.map(card => [card.id, card]));
    const used = new Set();
    const melds = [];
    for (const { ids, placement } of games) {
      const cards = [];
      for (const id of ids) {
        if (!byId.has(id) || used.has(id)) return null;
        used.add(id);
        cards.push(byId.get(id));
      }
      const meld = validateMeld(cards, placement);
      if (!meld) return null;
      melds.push(meld);
    }
    return hand.length - used.size < openingReserve(round) ? null : { used, melds };
  }

  function placeHandMelds(round, { used, melds }) {
    const hand = round.hands[round.seat];
    hand.splice(0, hand.length, ...hand.filter(card => !used.has(card.id)));
    round.melds.push(...melds);
  }

  function open(round, games) {
    if (round.phase !== 'discard' || round.opened[round.seat] || round.collected) return false;
    const selection = handMelds(round, games);
    if (!selection || openingPoints(selection.melds) < openingMinimum) return false;
    placeHandMelds(round, selection);
    round.opened[round.seat] = true;
    return true;
  }

  function lay(round, games) {
    if (round.phase !== 'discard' || !round.opened[round.seat] || !games.length) return false;
    const selection = handMelds(round, games);
    if (!selection) return false;
    placeHandMelds(round, selection);
    return true;
  }

  function matchesMeld(candidate, meld) {
    return candidate.kind === meld.kind &&
      (candidate.kind === 'group' || candidate.cards.every((card, i) => card === meld.cards[i])) &&
      (candidate.joker ? meld.joker && sameFace(candidate.joker, meld.joker) : !meld.joker);
  }

  function attachments(meld, card) {
    const end = meld.cards.length;
    const options = meldOptions([...meld.cards, card]);
    return (meld.kind === 'group' ? [end] : [0, end]).flatMap(index => {
      const cards = [...meld.cards];
      cards.splice(index, 0, card);
      return options.filter(candidate => matchesMeld(candidate, {
        kind: meld.kind, cards, joker: isJoker(card) ? candidate.joker : meld.joker,
      })).map(candidate => ({ index, represented: isJoker(card) ? candidate.joker : { rank: card.rank, suit: card.suit } }));
    });
  }

  function jokerReplacement(meld, card) {
    if (!meld?.joker || isJoker(card) || !sameFace(card, meld.joker)) return null;
    const index = meld.cards.findIndex(isJoker);
    if (index < 0) return null;
    const cards = [...meld.cards];
    const [joker] = cards.splice(index, 1, card);
    if (!meldOptions(cards).some(candidate => matchesMeld(candidate, { kind: meld.kind, cards }))) return null;
    return { index, cards, joker };
  }

  function collectionIssue(round) {
    if (round.phase !== 'draw') return 'phase';
    if (!round.opened[round.seat]) return 'unopened';
    if (!round.discard.length) return 'empty';
    return null;
  }

  function resolveAttachment(round, card, destination) {
    if (!Number.isInteger(destination?.meld) || !destination.represented) return null;
    const meld = round.melds[destination.meld];
    const move = meld && attachments(meld, card).find(candidate =>
      candidate.index === destination.index && sameFace(candidate.represented, destination.represented));
    return move ? { meld, move } : null;
  }

  function applyAttachment(round, card, destination) {
    const attachment = resolveAttachment(round, card, destination);
    if (!attachment) return false;
    const { meld, move } = attachment;
    meld.cards.splice(move.index, 0, card);
    if (isJoker(card)) meld.joker = move.represented;
    return true;
  }

  function handAttachmentCard(round, id) {
    if (round.phase !== 'discard' || !round.opened[round.seat]) return null;
    const hand = round.hands[round.seat];
    return hand.length > openingReserve(round) ? hand.find(card => card.id === id) ?? null : null;
  }

  function attach(round, id, destination) {
    const card = handAttachmentCard(round, id);
    if (!card || !applyAttachment(round, card, destination)) return false;
    const hand = round.hands[round.seat];
    hand.splice(hand.indexOf(card), 1);
    return true;
  }

  function replaceJoker(round, id, source, reuse) {
    const card = handAttachmentCard(round, id);
    if (!card || !Number.isInteger(source)) return false;
    const original = round.melds[source];
    const replacement = jokerReplacement(original, card);
    if (!replacement) return false;
    const { cards, joker } = replacement;
    const hand = round.hands[round.seat];
    const used = new Set([id]);
    let newMeld;
    let attachment;
    if (reuse?.type === 'attach' && reuse.meld !== source) {
      attachment = resolveAttachment(round, joker, reuse);
      if (!attachment) return false;
    } else if (reuse?.type === 'new' && Array.isArray(reuse.handIds)) {
      const companions = new Set(reuse.handIds);
      const natural = hand.filter(entry => companions.has(entry.id));
      if (companions.has(id) || natural.length !== reuse.handIds.length) return false;
      newMeld = validateMeld([...natural, joker], reuse.placement);
      if (!newMeld) return false;
      for (const entry of natural) used.add(entry.id);
    } else {
      return false;
    }
    if (hand.length - used.size < openingReserve(round)) return false;

    round.melds[source] = { kind: original.kind, cards };
    if (attachment) {
      const { meld, move } = attachment;
      meld.cards.splice(move.index, 0, joker);
      meld.joker = move.represented;
    } else {
      round.melds.push(newMeld);
    }
    hand.splice(0, hand.length, ...hand.filter(entry => !used.has(entry.id)));
    return true;
  }

  function collect(round, topId, destination) {
    if (collectionIssue(round)) return false;
    const card = round.discard.at(-1);
    if (card.id !== topId) return false;
    const hand = round.hands[round.seat];
    if (destination.type === 'attach') {
      if (!applyAttachment(round, card, destination)) return false;
    } else if (destination.type === 'new') {
      const ids = new Set(destination.handIds);
      const used = hand.filter(entry => ids.has(entry.id));
      if (used.length !== ids.size || used.length < 2 || hand.length - used.length < openingReserve(round)) return false;
      const meld = validateMeld([card, ...used], destination.placement);
      if (!meld) return false;
      round.melds.push(meld);
      hand.splice(0, hand.length, ...hand.filter(entry => !ids.has(entry.id)));
    } else {
      return false;
    }
    round.collected = round.discard.pop();
    round.lastPickups ??= [null, null, null, null];
    round.lastPickups[round.seat] = card.id;
    round.declaration = null;
    round.phase = 'discard';
    return true;
  }

  function discardIssue(round, id, declared = false) {
    if (round.phase !== 'discard') return 'phase';
    const hand = round.hands[round.seat];
    const card = hand.find(entry => entry.id === id);
    if (!card || card === round.collected) return 'missing';
    if (hand.length === 1) {
      if (!round.opened[round.seat]) return 'unopened';
      if (!firstRoundComplete(round)) return 'first-round';
    } else if (round.active.length !== 2 && handAttachmentCard(round, id) &&
        round.melds.some(meld => attachments(meld, card).length)) {
      return 'attachment';
    }
    if (round.collected && sameFace(card, round.collected) && !declared) return 'declare';
    return null;
  }

  function discard(round, id, declared = false) {
    if (discardIssue(round, id, declared)) return false;
    const hand = round.hands[round.seat];
    const [card] = hand.splice(hand.findIndex(entry => entry.id === id), 1);
    round.discard.push(card);
    if (declared && round.collected && sameFace(card, round.collected)) {
      round.declaration = { discarded: card.id, collected: round.collected.id };
    }
    if (!round.completed.includes(round.seat)) round.completed.push(round.seat);
    round.phase = hand.length ? 'done' : 'closed';
    return true;
  }

  function advanceTurn(round) {
    if (round.phase !== 'done') return false;
    if (!round.stock.length && round.discard.length > 1) {
      const top = round.discard.pop();
      round.stock = round.discard;
      round.deckRandomState = shuffle(round.stock, round.deckRandomState);
      round.discard = [top];
    }
    round.seat = nextSeat(round.seat, round.active);
    round.phase = 'draw';
    round.collected = null;
    return true;
  }

  function standings(round) {
    return round.match ?? { number: 1, scores: allSeats.map(seat => round.active.includes(seat) ? 0 : null),
      places: allSeats.map(() => null) };
  }

  function result(round) {
    if (round.phase !== 'closed') return null;
    const previous = standings(round);
    const penalties = allSeats.map(seat => round.active.includes(seat)
      ? round.hands[seat].reduce((total, card) => total + penalty(card), 0) : null);
    const scores = previous.scores.map((score, seat) => penalties[seat] === null ? score : score + penalties[seat]);
    const active = round.active.filter(seat => scores[seat] < eliminationLimit);
    const winner = active.length === 1 ? active[0] : null;
    const places = previous.places.slice();
    for (const seat of round.active) {
      if (!active.includes(seat)) places[seat] = active.length + 1;
    }
    if (winner !== null) places[winner] = 1;
    return { penalties, scores, active, places, winner };
  }

  function nextRound(round) {
    const settled = result(round);
    if (!settled || settled.winner !== null) return null;
    const { active, scores, places } = settled;
    const dealer = nextSeat(round.dealer, active);
    const next = begin(round.deckRandomState, dealer, active, nextSeat(dealer, active));
    next.match = { number: standings(round).number + 1, scores, places };
    return next;
  }

  function save(round, seed) {
    return { version: round.match ? 3 : 2, seed, ...round };
  }

  function restore(state) {
    const canonical = new Map(makeDeck().map(card => [card.id, card]));
    const card = entry => canonical.get(entry?.id);
    const hand = entries => entries.map(card);
    try {
      const { phase, dealer, seat, active, opened, completed, declaration } = state;
      const { match } = state;
      const deckRandomState = Object.hasOwn(state, 'deckRandomState') ? state.deckRandomState
        : (state.seed + Math.imul(canonical.size - 1, shuffleStep)) >>> 0;
      if (!['draw', 'discard', 'done', 'closed'].includes(phase) ||
          !Number.isInteger(deckRandomState) || deckRandomState < 0 || deckRandomState > 0xffffffff ||
          !Number.isInteger(dealer) || dealer < 0 || dealer >= seatCount ||
          active.length < 2 || new Set(active).size !== active.length ||
          active.some(index => !Number.isInteger(index) || index < 0 || index >= seatCount) ||
          !active.includes(seat) || opened.length !== seatCount || opened.some(value => typeof value !== 'boolean') ||
          new Set(completed).size !== completed.length || completed.some(index => !active.includes(index))) return null;
      const hands = state.hands.map(hand);
      const stock = hand(state.stock);
      const discard = hand(state.discard);
      const melds = state.melds.map(({ kind, cards, joker }) => ({
        kind, cards: hand(cards), ...(joker ? { joker } : {}),
      }));
      const all = [...hands.flat(), ...stock, ...discard, ...melds.flatMap(meld => meld.cards)];
      const collected = state.collected === null ? null : card(state.collected);
      if (hands.length !== seatCount || hands.some((cards, index) => !active.includes(index) && cards.length) ||
          all.includes(undefined) || new Set(all).size !== canonical.size ||
          all.length !== canonical.size || (phase === 'closed') !== (hands[seat].length === 0) ||
          (phase === 'closed' && (!discard.length || !opened[seat] || !active.every(index => completed.includes(index)))) ||
          (phase === 'draw' && collected !== null) ||
          (state.collected !== null && !melds.some(meld => meld.cards.includes(collected)))) return null;
      if (declaration !== null) {
        const declaredCard = canonical.get(declaration.collected);
        const top = discard.at(-1);
        if (phase === 'discard' || !declaredCard || !top || declaredCard === top ||
            declaration.discarded !== top.id || !sameFace(declaredCard, top) ||
            (phase === 'draw' ? !melds.some(meld => meld.cards.includes(declaredCard)) : declaredCard !== collected)) return null;
      }
      if (melds.some(meld => !meldOptions(meld.cards).some(candidate => matchesMeld(candidate, meld)))) return null;
      if (state.version === 3) {
        if (!active.includes(dealer) || !Number.isSafeInteger(match?.number) || match.number < 2 ||
            !Array.isArray(match.scores) || match.scores.length !== seatCount ||
            !Array.isArray(match.places) || match.places.length !== seatCount ||
            !allSeats.every(index => {
              const score = match.scores[index];
              const place = match.places[index];
              return active.includes(index)
                ? Number.isSafeInteger(score) && score >= 0 && score < eliminationLimit && place === null
                : score === null && place === null || Number.isSafeInteger(score) && score >= eliminationLimit &&
                  Number.isInteger(place) && place > active.length && place <= seatCount;
            })) return null;
      } else if (match !== undefined) return null;
      return { hands, stock, discard, melds, collected, declaration, phase, dealer, seat, active, opened, completed,
        deckRandomState, ...(match ? { match } : {}),
        ...(Array.isArray(state.lastPickups) && state.lastPickups.length === seatCount &&
          state.lastPickups.every(id => id === null || canonical.has(id)) ? { lastPickups: state.lastPickups.slice() } : {}) };
    } catch {
      return null;
    }
  }

  return { ranks, suits, makeDeck, deal, begin, draw, meldOptions, validateMeld, meldPoints, attachments,
    openingMinimum, openingPoints, openingReserve, open, lay, handAttachmentCard, attach, jokerReplacement, replaceJoker,
    collectionIssue, collect, discardIssue, discard, advanceTurn, eliminationLimit, penalty, standings, result,
    nextRound, save, restore };
})();

if (typeof module !== 'undefined') module.exports = ScalaDeal;
