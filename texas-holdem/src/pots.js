import { bestFive } from './evaluate.js';

export function potLayers(players) {
  const levels = [...new Set(players.map(player => player.contribution))].filter(n => n > 0).sort((a,b) => a - b);
  const pots = [];
  let previous = 0;
  for (const level of levels) {
    const contributors = players.flatMap((player, seat) => player.contribution >= level ? [seat] : []);
    const amount = (level - previous) * contributors.length;
    previous = level;
    if (contributors.length === 1) {
      pots.push({ amount, eligible: contributors, refund: true });
      continue;
    }
    const eligible = contributors.filter(seat => !players[seat].folded);
    const last = pots.at(-1);
    // Un fold cambia il denaro disponibile, ma non crea un nuovo piatto se
    // il gruppo che può vincere resta identico. Il denaro morto segue il piatto conteso.
    if (last && (!eligible.length || (last.eligible.length === eligible.length &&
        eligible.every((seat,i) => seat === last.eligible[i])))) {
      last.amount += amount;
    } else {
      const remaining = eligible.length ? eligible : players.flatMap((p,i) => p.folded ? [] : [i]);
      pots.push({ amount, eligible: remaining, refund: false });
    }
  }
  return pots;
}

export function buildPots(players, dealer, board) {
  const scores = new Map();
  function handScore(seat) {
    if (!scores.has(seat)) scores.set(seat, bestFive([...board, ...players[seat].cards]).score);
    return scores.get(seat);
  }
  return potLayers(players).map(pot => {
    let winners = pot.eligible.slice();
    if (winners.length > 1) {
      const high = Math.max(...winners.map(handScore));
      winners = winners.filter(seat => handScore(seat) === high);
    }
    if (!winners.length) throw new Error('Piatto senza un posto a cui assegnarlo.');
    const n = players.length;
    const distance = seat => (seat - dealer - 1 + n) % n;
    winners.sort((a,b) => distance(a) - distance(b));
    const share = Math.floor(pot.amount / winners.length);
    const extra = pot.amount % winners.length;
    const awards = winners.map((seat,i) => ({ seat, amount: share + Number(i < extra) }));
    return { ...pot, winners, awards };
  });
}
