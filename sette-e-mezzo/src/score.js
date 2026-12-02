const WILD_ID = 9;
const LIMIT = 15;
const WILD_VALUES = [14, 12, 10, 8, 6, 4, 2, 1];

export function scoreHand(cards) {
  if (!Array.isArray(cards)) throw new TypeError('La mano deve essere un array di carte');

  const seen = new Set();
  let naturalHalf = 0;
  for (const id of cards) {
    if (!Number.isInteger(id) || id < 0 || id >= 40) {
      throw new RangeError('Gli ID delle carte devono essere interi da 0 a 39');
    }
    if (seen.has(id)) throw new RangeError('La mano contiene una carta duplicata');
    seen.add(id);

    if (id !== WILD_ID) {
      const rank = id % 10 + 1;
      naturalHalf += rank <= 7 ? rank * 2 : 1;
    }
  }

  let wildHalf = null;
  if (seen.has(WILD_ID)) {
    wildHalf = cards.length === 1
      ? 1
      : WILD_VALUES.find(value => naturalHalf + value <= LIMIT) ?? 1;
  }

  const half = naturalHalf + (wildHalf ?? 0);
  // Due carte naturali fanno 15 mezzi punti solo con un sette e una figura.
  const royal = cards.length === 2 && wildHalf === null && half === LIMIT
    && Math.floor(cards[0] / 10) === Math.floor(cards[1] / 10);

  return { half, wildHalf, royal, bust: half > LIMIT };
}
