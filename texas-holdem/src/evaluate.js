const NAMES = [
  'Carta alta', 'Coppia', 'Doppia coppia', 'Tris', 'Scala',
  'Colore', 'Full', 'Poker', 'Scala colore'
];

// Una cifra per kicker, in ordine di importanza. Il seme non rompe mai una parità.
function encode(category, ranks) {
  let score = category;
  for (let i = 0; i < 5; i++) score = score * 15 + (ranks[i] ?? 0);
  return score;
}

// Derivato dalla valutazione a cinque carte del Poker della raccolta.
function scoreFive(cards) {
  const count = Array(15).fill(0);
  const suit = Math.floor(cards[0] / 13);
  let flush = true;
  for (const card of cards) {
    count[card % 13 + 2]++;
    if (Math.floor(card / 13) !== suit) flush = false;
  }
  const singles = [];
  const pairs = [];
  let trips = 0;
  let quads = 0;
  for (let rank = 14; rank >= 2; rank--) {
    switch (count[rank]) {
      case 1: singles.push(rank); break;
      case 2: pairs.push(rank); break;
      case 3: trips = rank; break;
      case 4: quads = rank; break;
    }
  }

  let straight = 0;
  if (singles.length === 5) {
    if (singles[0] - singles[4] === 4) straight = singles[0];
    else if (singles[0] === 14 && singles[1] === 5 && singles[4] === 2) straight = 5;
  }
  if (flush && straight) return encode(8, [straight]);
  if (quads) return encode(7, [quads, singles[0]]);
  if (trips && pairs.length) return encode(6, [trips, pairs[0]]);
  if (flush) return encode(5, singles);
  if (straight) return encode(4, [straight]);
  if (trips) return encode(3, [trips, ...singles]);
  if (pairs.length === 2) return encode(2, [...pairs, singles[0]]);
  if (pairs.length === 1) return encode(1, [...pairs, ...singles]);
  return encode(0, singles);
}

export function bestFive(cards) {
  if (!Array.isArray(cards) || cards.length < 5 || cards.length > 7 ||
      cards.some(card => !Number.isInteger(card) || card < 0 || card >= 52) ||
      new Set(cards).size !== cards.length) throw new RangeError('Servono da cinque a sette carte distinte.');
  let best = -1;
  let winningCards;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const five = [cards[a], cards[b], cards[c], cards[d], cards[e]];
            const score = scoreFive(five);
            if (score > best) {
              best = score;
              winningCards = five;
            }
          }
        }
      }
    }
  }
  return { score: best, name: NAMES[Math.floor(best / 15 ** 5)], cards: winningCards };
}
