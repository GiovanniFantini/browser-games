const HAND_NAMES = [
  'Carta alta',
  'Coppia',
  'Doppia coppia',
  'Tris',
  'Scala',
  'Colore',
  'Full',
  'Poker',
  'Scala colore',
];

function scoreHand(cards) {
  if (!Array.isArray(cards)) throw new TypeError('La mano deve essere un array di carte');
  if (cards.length !== 5) throw new RangeError('La mano deve contenere cinque carte');

  const counts = Array(15).fill(0);
  let firstSuit;
  let flush = true;

  for (let index = 0; index < cards.length; index += 1) {
    const id = cards[index];
    if (!Number.isInteger(id) || id < 0 || id >= 52) {
      throw new RangeError('Gli ID delle carte devono essere interi da 0 a 51');
    }
    if (cards.indexOf(id) !== index) throw new RangeError('La mano contiene una carta duplicata');

    counts[id % 13 + 2] += 1;
    const suit = Math.floor(id / 13);
    if (index === 0) firstSuit = suit;
    else if (suit !== firstSuit) flush = false;
  }

  const singles = [];
  const pairs = [];
  let trips = 0;
  let quads = 0;

  for (let rank = 14; rank >= 2; rank -= 1) {
    switch (counts[rank]) {
      case 1: singles.push(rank); break;
      case 2: pairs.push(rank); break;
      case 3: trips = rank; break;
      case 4: quads = rank; break;
    }
  }

  let straightHigh = 0;
  if (singles.length === 5) {
    if (singles[0] - singles[4] === 4) straightHigh = singles[0];
    else if (singles[0] === 14 && singles[1] === 5 && singles[4] === 2) straightHigh = 5;
  }

  if (flush && straightHigh) return [8, straightHigh];
  if (quads) return [7, quads, singles[0]];
  if (trips && pairs.length) return [6, trips, pairs[0]];
  if (flush) return [5, ...singles];
  if (straightHigh) return [4, straightHigh];
  if (trips) return [3, trips, ...singles];
  if (pairs.length === 2) return [2, ...pairs, singles[0]];
  if (pairs.length === 1) return [1, pairs[0], ...singles];
  return [0, ...singles];
}

export function evaluateHand(cards) {
  const score = scoreHand(cards);
  return { name: HAND_NAMES[score[0]], score };
}

export function compareHands(a, b) {
  const left = scoreHand(a);
  const right = scoreHand(b);

  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return Math.sign(left[index] - right[index]);
  }
  return 0;
}
