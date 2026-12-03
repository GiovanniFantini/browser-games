'use strict';

const ScalaOpponents = (rules => {
  const isJoker = card => card.suit === null;
  const { penalty } = rules;
  const face = (rank, suit) => rank + suit;
  const cardFace = card => face(card.rank, card.suit);
  const deck = rules.makeDeck();
  const runs = [...rules.ranks, 'A'];
  const shapes = [];
  for (const rank of rules.ranks) {
    const group = rules.suits.map(suit => face(rank, suit));
    for (const suit of group) shapes.push({ kind: 'group', faces: group.filter(entry => entry !== suit) });
    shapes.push({ kind: 'group', faces: group });
  }
  for (const suit of rules.suits) {
    for (let start = 0; start < runs.length - 2; start++) {
      for (let length = 3; length <= 13 && start + length <= runs.length; length++) {
        shapes.push({ kind: 'run', faces: runs.slice(start, start + length).map(rank => face(rank, suit)) });
      }
    }
  }

  function observe(round) {
    const { seat, active, opened, completed, phase, collected } = round;
    return { seat, active, opened, completed, phase, collected, hand: round.hands[seat],
      counts: round.hands.map(cards => cards.length), scores: rules.standings(round).scores,
      lastPickups: round.lastPickups ?? [], stockCount: round.stock.length, discards: round.discard, melds: round.melds };
  }

  function unknownCards({ hand, discards, melds }) {
    const seen = new Set([...hand, ...discards, ...melds.flatMap(meld => meld.cards)].map(card => card.id));
    return deck.filter(card => !seen.has(card.id));
  }

  function byFace(cards) {
    const faces = new Map();
    for (const card of cards) {
      const key = cardFace(card);
      if (!faces.has(key)) faces.set(key, []);
      faces.get(key).push(card);
    }
    return faces;
  }

  const jokerFace = face('JOKER', null);

  // Count each physical out only once per category, even if it completes several shapes.
  function completionChances(hand, unknown) {
    const held = byFace(hand);
    const available = byFace(unknown);
    const outs = { group: new Set(), run: new Set() };
    const add = (kind, key) => available.get(key)?.forEach(card => outs[kind].add(card.id));
    for (const { kind, faces } of shapes) {
      const missing = faces.filter(key => !held.has(key));
      if (missing.length === 1) {
        add(kind, missing[0]);
        if (!held.has(jokerFace)) add(kind, jokerFace);
      } else if (missing.length === 2 && held.has(jokerFace)) {
        for (const key of missing) add(kind, key);
      }
    }
    const total = unknown.length || 1;
    return { group: outs.group.size / total, run: outs.run.size / total,
      either: new Set([...outs.group, ...outs.run]).size / total };
  }

  function meldCandidates(hand, limit, required) {
    const faces = byFace(hand);
    const bits = new Map(hand.map((card, index) => [card, 1n << BigInt(index)]));
    const candidates = new Map();
    for (const { kind, faces: keys } of shapes) {
      if (keys.length > limit) continue;
      const pools = keys.map(key => faces.get(key));
      const missing = pools.flatMap((pool, index) => pool ? [] : [index]);
      if (missing.length > 1) continue;

      function record(picks, placement, index = 0, cards = [], mask = 0n) {
        if (index < picks.length) {
          for (const card of picks[index]) record(picks, placement, index + 1, [...cards, card], mask | bits.get(card));
          return;
        }
        if (required && !cards.includes(required)) return;
        const meld = rules.validateMeld(cards, placement);
        if (!meld) return;
        const points = rules.meldPoints(meld);
        if ((candidates.get(mask)?.points ?? 0) >= points) return;
        candidates.set(mask, { mask, points, count: cards.length, ids: cards.map(card => card.id), placement });
      }

      if (!missing.length) record(pools, undefined);
      const jokers = faces.get(jokerFace);
      if (!jokers) continue;
      for (const index of missing.length ? missing : keys.keys()) {
        const picks = pools.slice();
        picks[index] = jokers;
        record(picks, kind === 'group' ? { suit: keys[index].at(-1) } : { index });
      }
    }
    return [...candidates.values()];
  }

  // Pack compatible melds with no repeated card. Cache by remaining cards and opening deficit.
  function bestMelds(hand, candidates, limit, minimum) {
    const bits = hand.map((_, index) => 1n << BigInt(index));
    const available = (1n << BigInt(hand.length)) - 1n;
    const byFirst = new Map(bits.map(bit => [bit, candidates.filter(({ mask }) => (mask & -mask) === bit)]));
    const memo = new Map();
    const empty = { games: [], points: 0, count: 0 };
    function search(remaining, capacity, needed) {
      if (!remaining || capacity < 3) return needed ? null : empty;
      const key = `${remaining}:${capacity}:${needed}`;
      if (memo.has(key)) return memo.get(key);
      const first = remaining & -remaining;
      let best = search(remaining ^ first, capacity, needed);
      for (const candidate of byFirst.get(first)) {
        const { mask, points, count } = candidate;
        if (count > capacity || (mask & remaining) !== mask) continue;
        const rest = search(remaining ^ mask, capacity - count, Math.max(0, needed - points));
        if (!rest) continue;
        const used = rest.count + count;
        const total = rest.points + points;
        if (!best || used > best.count || used === best.count && total > best.points) {
          best = { games: [candidate, ...rest.games], points: total, count: used };
        }
      }
      memo.set(key, best);
      return best;
    }
    return search(available, limit, minimum);
  }

  function attachmentMoves(melds, card) {
    return melds.flatMap((meld, index) => rules.attachments(meld, card).map(move => ({
      type: 'attach', meld: index, ...move,
    })));
  }

  function chooseDraw(view, level = 'media') {
    if (view.phase !== 'draw') return null;
    const { seat, hand, discards, melds, opened, stockCount } = view;
    const top = discards.at(-1);
    if (opened[seat] && top) {
      const limit = hand.length + 1 - rules.openingReserve(view);
      const options = meldCandidates([...hand, top], limit, top);
      // The top card has to be played immediately. Compare the resulting
      // hands, including the legal discard, before committing to a meld.
      const maxCount = options.reduce((n, game) => Math.max(n, game.count), 0);
      const largest = options.filter(game => game.count === maxCount);
      if (largest.length > 1 && level !== 'facile') {
        for (const candidate of largest) {
          const used = new Set(candidate.ids);
          const cards = [...hand, top].filter(card => used.has(card.id));
          const kept = hand.filter(card => !used.has(card.id));
          const table = melds.map(meld => ({ ...meld, cards: [...meld.cards] }));
          table.push(rules.validateMeld(cards, candidate.placement));
          const trial = { ...view, phase: 'discard', hands: { [seat]: kept }, melds: table, collected: top };
          for (const _ of applyTableMoves(trial)) { /* apply legal attachments before the discard */ }
          const relief = Math.max(0, ...kept.filter(card => !rules.discardIssue(trial, card.id, true)).map(penalty));
          candidate.remainingCost = kept.reduce((sum, card) => sum + penalty(card), 0) - relief;
        }
      }
      largest.sort((a, b) => (a.remainingCost ?? 0) - (b.remainingCost ?? 0) || b.points - a.points);
      const game = largest[0];
      if (game) return { type: 'collect', id: top.id,
        destination: { type: 'new', handIds: game.ids.filter(id => id !== top.id), placement: game.placement } };

      const [destination] = attachmentMoves(melds, top);
      if (destination && (level === 'difficile' || !stockCount || completionChances(hand, unknownCards(view)).either < 0.25)) {
        return { type: 'collect', id: top.id, destination };
      }
    }
    return stockCount ? { type: 'draw' } : null;
  }

  function chooseMelds(view, level = 'media') {
    if (view.phase !== 'discard') return null;
    const { hand, seat, opened } = view;
    const limit = hand.length - rules.openingReserve(view);
    const minimum = opened[seat] ? 0 : rules.openingMinimum;
    const candidates = meldCandidates(hand, limit);
    if (level === 'facile') {
      const games = [];
      let used = 0n, count = 0, points = 0;
      for (const candidate of candidates.sort((a, b) => b.points - a.points || b.count - a.count)) {
        if ((used & candidate.mask) || count + candidate.count > limit) continue;
        games.push(candidate);
        used |= candidate.mask;
        count += candidate.count;
        points += candidate.points;
      }
      return count && points >= minimum ? { games, count, points } : null;
    }
    const best = bestMelds(hand, candidates, limit, minimum);
    if (!best?.count) return null;
    return best;
  }

  function chooseDiscard(view, legal, level = 'media') {
    if (legal.length < 2) return legal[0];
    const { hand, seat, opened, active, melds } = view;
    let following = (seat + 1) % opened.length;
    while (!active.includes(following)) following = (following + 1) % opened.length;
    const unknown = unknownCards(view);
    const rivals = active.filter(index => index !== seat);
    const imminent = rivals.some(index => opened[index] && view.counts[index] <= 3);
    const nearLimit = (view.scores[seat] ?? 0) >= 75;
    const urgent = level === 'difficile' && imminent;
    if (urgent) {
      const exposure = view.scores[seat] + hand.reduce((sum, card) => sum + penalty(card), 0);
      const safe = legal.filter(card => exposure - penalty(card) < rules.eliminationLimit);
      if (safe.length) legal = safe;
    }
    const pickup = deck.find(card => card.id === view.lastPickups[following]);
    // Generate the legal melds once. Discarding a card removes exactly the
    // candidates containing its bit, without changing the others' scores.
    const candidates = opened[seat] ? [] : meldCandidates(hand, hand.length - 1);
    let best;
    let bestScore = -Infinity;
    for (const card of legal) {
      const kept = hand.filter(entry => entry !== card);
      const chance = completionChances(kept, unknown);
      const bit = 1n << BigInt(hand.indexOf(card));
      const ready = opened[seat] ? 0 : bestMelds(hand, candidates.filter(move => !(move.mask & bit)), kept.length, 0).points;
      const feedsTable = opened[following] && attachmentMoves(melds, card).length > 0;
      const supportsPickup = pickup && !isJoker(card) && (card.rank === pickup.rank ||
        card.suit === pickup.suit && Math.abs(rules.ranks.indexOf(card.rank) - rules.ranks.indexOf(pickup.rank)) <= 2);
      let score = ready + 24 * chance.either + 12 * (chance.group + chance.run) +
        penalty(card) * 0.25 - (feedsTable ? 6 : 0) - (isJoker(card) ? 12 : 0);
      if (level === 'facile') {
        const partner = kept.some(other => other.rank === card.rank && other.suit !== card.suit ||
          other.suit === card.suit && Math.abs(rules.ranks.indexOf(other.rank) - rules.ranks.indexOf(card.rank)) === 1);
        score = ready + penalty(card) * .34 - (partner ? 2 : 0) - (isJoker(card) ? 18 : 0);
      } else {
        if (supportsPickup && opened[following]) score -= level === 'difficile' ? 3 : 1;
        if (imminent) score += penalty(card) * (level === 'difficile' ? .85 : .2);
        if (level === 'difficile') {
          if (urgent && nearLimit) score += penalty(card) * 1.4;
          if (feedsTable && view.counts[following] <= 2) score -= 15;
        }
      }
      if (score > bestScore) {
        best = card;
        bestScore = score;
      }
    }
    return best;
  }

  function* applyTableMoves(round) {
    const hand = round.hands[round.seat];
    const reserve = rules.openingReserve(round);
    // Each successful action consumes at least one of the NPC's cards.
    while (hand.length > reserve) {
      const move = hand.toSorted((a, b) => penalty(b) - penalty(a)).find(card =>
        attachmentMoves(round.melds, card).some(destination => rules.attach(round, card.id, destination)));
      if (!move) break;
      yield { type: 'attach', cards: [move] };
    }
  }

  function recoverJoker(round) {
    const hand = round.hands[round.seat];
    for (const [source, meld] of round.melds.entries()) {
      if (!meld.joker) continue;
      for (const card of hand) {
        const swap = rules.jokerReplacement(meld, card);
        if (!swap) continue;
        const rest = hand.filter(entry => entry !== card);
        const limit = rest.length + 1 - rules.openingReserve(round);
        const plans = meldCandidates([...rest, swap.joker], limit, swap.joker)
          .sort((a, b) => b.count - a.count || b.points - a.points);
        const plan = plans[0];
        const reuse = plan ? { type: 'new', handIds: plan.ids.filter(id => id !== swap.joker.id), placement: plan.placement }
          : attachmentMoves(round.melds, swap.joker).find(move => move.meld !== source);
        if (!reuse || !rules.replaceJoker(round, card.id, source, reuse)) continue;
        return { type: 'replace', cards: [card, ...rest.filter(entry => !hand.includes(entry))],
          joker: swap.joker, source, index: swap.index };
      }
    }
    return null;
  }

  function* turn(round, level = 'media') {
    if (!['draw', 'discard'].includes(round.phase)) return null;
    const result = { source: null, opened: 0, placed: 0, discarded: null, blocked: false };
    if (round.phase === 'draw') {
      const choice = chooseDraw(observe(round), level);
      const drawn = choice?.type === 'collect' ? rules.collect(round, choice.id, choice.destination)
        : choice?.type === 'draw' && rules.draw(round);
      if (!drawn) return { ...result, blocked: true };
      result.source = choice.type;
      if (choice.type === 'collect') {
        yield { type: 'collect', card: round.collected };
      } else {
        yield { type: 'draw', card: round.hands[round.seat].at(-1) };
      }
    }
    const wasOpen = round.opened[round.seat];
    const plan = chooseMelds(observe(round), level);
    const firstMeld = round.melds.length;
    if (plan && (wasOpen ? rules.lay(round, plan.games) : rules.open(round, plan.games))) {
      if (!wasOpen) result.opened = plan.points;
      result.placed += plan.count;
      yield { type: 'lay', cards: round.melds.slice(firstMeld).flatMap(meld => meld.cards), points: result.opened };
    }
    if (round.opened[round.seat]) {
      if (level === 'difficile') {
        let replacement;
        while ((replacement = recoverJoker(round))) {
          result.placed += replacement.cards.length;
          yield replacement;
        }
      }
      for (const action of applyTableMoves(round)) {
        result.placed++;
        yield action;
      }
    }
    const view = observe(round);
    const legal = view.hand.filter(card => !rules.discardIssue(round, card.id, true));
    const discard = chooseDiscard(view, legal, level);
    if (!discard || !rules.discard(round, discard.id, true)) return { ...result, blocked: true };
    result.discarded = discard;
    yield { type: 'discard', card: discard };
    return result;
  }

  function play(round, level = 'media') {
    const actions = turn(round, level);
    let step = actions.next();
    while (!step.done) step = actions.next();
    if (step.value?.discarded) rules.advanceTurn(round);
    return step.value;
  }

  return { observe, unknownCards, completionChances, chooseDraw, chooseMelds, chooseDiscard, turn, play };
})(typeof module === 'undefined' ? ScalaDeal : require('./smazzata.js'));

if (typeof module !== 'undefined') module.exports = ScalaOpponents;
