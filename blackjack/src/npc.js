const BANK = 3;
const ACE_RANK = 14;

function shouldSplit(rank, upcard) {
  switch (rank) {
    case ACE_RANK:
    case 8:
      return true;
    case 9:
      return upcard <= 6 || upcard === 8 || upcard === 9;
    case 2:
    case 3:
    case 7:
      return upcard <= 7;
    case 6:
      return upcard <= 6;
    case 4:
      return upcard === 5 || upcard === 6;
    default:
      return false;
  }
}

function playHand(hand, upcard, legal) {
  if (legal.split && shouldSplit(hand.cards[0] % 13 + 2, upcard)) return 'split';

  const { total, soft } = hand;
  if (soft) {
    if (legal.double && total >= 13 && total <= 18) {
      // Soft 13–14 against 5–6, soft 15–16 against 4–6, soft 17–18 against 3–6.
      const minimum = 5 - Math.floor((total - 13) / 2);
      if (upcard >= minimum && upcard <= 6) return 'double';
    }
    return total >= 19 || (total === 18 && upcard <= 8) ? 'stand' : 'hit';
  }

  if (legal.double && (
    (total === 9 && upcard >= 3 && upcard <= 6)
    || (total === 10 && upcard <= 9)
    || (total === 11 && upcard <= 10)
  )) return 'double';

  return total >= 17 || (total >= 13 && upcard <= 6)
    || (total === 12 && upcard >= 4 && upcard <= 6) ? 'stand' : 'hit';
}

export function chooseNpcAction(view) {
  const { phase, turn: seat, legal } = view;
  if (seat === BANK) {
    // The engine exposes exactly the move permitted by S17 during the bank phase.
    if (phase !== 'bank') return null;
    if (legal.stand) return { type: 'stand', seat };
    return legal.hit ? { type: 'hit', seat } : null;
  }
  if (seat !== 1 && seat !== 2) return null;

  if (phase === 'bet' && legal.bet) {
    const amount = 2 * Math.ceil(legal.minBet / 2);
    const balance = view.players[seat].balance;
    return amount <= Math.min(balance, legal.maxBet) ? { type: 'bet', seat, amount } : null;
  }
  if (phase !== 'play' || (!legal.hit && !legal.stand)) return null;
  if (!legal.hit) return { type: 'stand', seat };
  if (!legal.stand) return { type: 'hit', seat };

  const upcardId = view.dealer.cards[0];
  if (upcardId == null) return null;
  const rank = upcardId % 13 + 2;
  const upcard = rank === ACE_RANK ? 11 : Math.min(rank, 10);
  return { type: playHand(view.players[seat].hands[view.activeHand], upcard, legal), seat };
}
