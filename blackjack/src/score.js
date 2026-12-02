export function scoreHand(cards, { split = false } = {}) {
  let total = 0;
  let hasAce = false;

  for (const id of cards) {
    const rank = id % 13 + 2;
    if (rank === 14) {
      total += 1;
      hasAce = true;
    } else {
      total += Math.min(rank, 10);
    }
  }

  // Partendo da tutti gli assi a 1, al massimo uno può valere 11.
  const soft = hasAce && total + 10 <= 21;
  if (soft) total += 10;

  const bust = total > 21;
  const natural = !split && cards.length === 2 && total === 21;
  return { total, soft, bust, natural };
}
