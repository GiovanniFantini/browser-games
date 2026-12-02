const SolitaireDeal = (() => {
  const suits = ['♣', '♦', '♥', '♠'];
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  function create(seed = crypto.getRandomValues(new Uint32Array(1))[0]) {
    let state = seed;
    // Mulberry32 gives a repeatable stream for each unsigned 32-bit seed.
    function random() {
      state = (state + 0x6d2b79f5) >>> 0;
      let value = Math.imul(state ^ (state >>> 15), state | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 0x100000000;
    }

    const deck = suits.flatMap(suit => ranks.map(rank => ({ rank, suit })));
    for (let index = deck.length - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      [deck[index], deck[other]] = [deck[other], deck[index]];
    }

    const tableau = Array.from({ length: 7 }, () => []);
    let dealt = 0;
    for (let row = 0; row < tableau.length; row++) {
      for (let column = row; column < tableau.length; column++) {
        tableau[column].push({ ...deck[dealt++], faceUp: column === row });
      }
    }
    const foundations = Array.from({ length: 4 }, () => []);
    // Store piles from bottom to top, with the next card at the end.
    const stock = deck.slice(dealt).reverse().map(card => ({ ...card, faceUp: false }));
    return { seed, tableau, foundations, stock, waste: [] };
  }

  function stockAction({ stock, waste }) {
    if (stock.length) {
      return {
        stock: stock.slice(0, -1),
        waste: [...waste, { ...stock.at(-1), faceUp: true }],
      };
    }
    if (!waste.length) return null;
    return { stock: waste.toReversed().map(card => ({ ...card, faceUp: false })), waste: [] };
  }

  function isWon({ foundations }) {
    return foundations.length === suits.length && foundations.every(pile => pile.length === ranks.length);
  }

  const isRed = suit => suit === '♦' || suit === '♥';

  function canBuild(card, onto) {
    return card.faceUp && onto?.faceUp && isRed(card.suit) !== isRed(onto.suit) &&
      ranks.indexOf(card.rank) + 1 === ranks.indexOf(onto.rank);
  }

  function isRun(cards) {
    return cards.length > 0 && cards.every((card, index) =>
      card.faceUp && (index === 0 || canBuild(card, cards[index - 1])));
  }

  function removeMovedCards(source, column, count) {
    const remaining = source.slice(0, -count);
    const exposed = remaining.at(-1);
    if (column !== null && exposed && !exposed.faceUp) {
      remaining[remaining.length - 1] = { ...exposed, faceUp: true };
    }
    return remaining;
  }

  function tableauMove({ tableau, waste }, column, count, destination) {
    if (column === destination || count < 1 || (column === null && count !== 1)) return null;
    const source = column === null ? waste : tableau[column];
    const target = tableau[destination];
    if (!source || count > source.length || !target) return null;
    const moving = source.slice(-count);
    if (!isRun(moving)) return null;
    if (target.length ? !canBuild(moving[0], target.at(-1)) : moving[0].rank !== 'K') return null;

    const next = tableau.slice();
    next[destination] = [...target, ...moving];
    const remaining = removeMovedCards(source, column, count);
    if (column !== null) next[column] = remaining;
    return { tableau: next, waste: column === null ? remaining : waste };
  }

  function foundationMove({ tableau, waste, foundations }, column, count, destination) {
    if (count !== 1) return null;
    const source = column === null ? waste : tableau[column];
    const moving = source?.at(-1);
    const target = foundations[destination];
    if (!moving?.faceUp || !target) return null;
    const top = target.at(-1);
    if (top ? moving.suit !== top.suit || ranks.indexOf(moving.rank) !== ranks.indexOf(top.rank) + 1
      : moving.rank !== 'A' || foundations.some(pile => pile[0]?.suit === moving.suit)) return null;

    const nextFoundations = foundations.slice();
    nextFoundations[destination] = [...target, moving];
    const remaining = removeMovedCards(source, column, count);
    const nextTableau = tableau.slice();
    if (column !== null) nextTableau[column] = remaining;
    return { foundations: nextFoundations, tableau: nextTableau, waste: column === null ? remaining : waste };
  }

  function hasCardMove(deal, column, size) {
    return deal.foundations.some((_, index) => foundationMove(deal, column, 1, index)) ||
      Array.from({ length: size }, (_, index) => index + 1).some(count =>
        deal.tableau.some((_, index) => tableauMove(deal, column, count, index)));
  }

  function isStalled(deal) {
    if (deal.stock.length || isWon(deal)) return false;
    if (deal.tableau.some((pile, column) => hasCardMove(deal, column, pile.filter(card => card.faceUp).length))) {
      return false;
    }
    // At the end of the stock, each remaining waste card can become the top on the next pass.
    return deal.waste.every(card => !hasCardMove({ ...deal, waste: [card] }, null, 1));
  }

  function isValid(deal) {
    if (!deal || !Number.isInteger(deal.seed) || deal.seed < 0 || deal.seed > 0xffffffff) return false;
    const { tableau, foundations, stock, waste } = deal;
    if (!Array.isArray(tableau) || tableau.length !== 7 ||
      !Array.isArray(foundations) || foundations.length !== suits.length) return false;
    const piles = [...tableau, ...foundations, stock, waste];
    if (!piles.every(Array.isArray) || piles.reduce((count, pile) => count + pile.length, 0) !== 52) return false;
    const cards = piles.flat();
    if (!cards.every(card => card && suits.includes(card.suit) && ranks.includes(card.rank) &&
      typeof card.faceUp === 'boolean')) return false;
    if (new Set(cards.map(card => card.suit + card.rank)).size !== 52) return false;
    if (!stock.every(card => !card.faceUp) || !waste.every(card => card.faceUp)) return false;
    if (!tableau.every(pile => !pile.length || isRun(pile.slice(pile.findIndex(card => card.faceUp))))) return false;
    return foundations.every(pile => pile.every((card, index) =>
      card.faceUp && card.rank === ranks[index] && card.suit === pile[0].suit));
  }

  return { create, stockAction, isRun, tableauMove, foundationMove, isWon, isStalled, isValid };
})();

const SolitaireSave = (() => {
  const key = 'browser-games:solitario';
  const backupKey = key + ':backup';
  const version = 1;
  const unavailable = 'Salvataggio locale non disponibile. La partita resta giocabile.';

  function decode(raw) {
    try {
      const saved = JSON.parse(raw);
      return saved?.version === version && SolitaireDeal.isValid(saved.deal) ? saved.deal : null;
    } catch {
      return null;
    }
  }

  function read() {
    const primary = localStorage.getItem(key);
    const deal = decode(primary);
    if (deal) return { raw: primary, deal };

    const backup = localStorage.getItem(backupKey);
    const recovered = decode(backup);
    if (recovered) {
      return { raw: backup, deal: recovered, message: 'Partita ripristinata dalla copia precedente.' };
    }

    const message = primary !== null || backup !== null
      ? 'Salvataggio illeggibile. È stata aperta una nuova partita.' : '';
    return { raw: null, message };
  }

  function load() {
    try {
      const saved = read();
      return { ...saved, deal: saved.deal ?? SolitaireDeal.create() };
    } catch {
      return { raw: null, deal: SolitaireDeal.create(), message: unavailable };
    }
  }

  function write(deal, previous) {
    const snapshot = JSON.stringify({ version, deal });
    try {
      localStorage.setItem(key, snapshot);
    } catch {
      return null;
    }
    if (previous !== null && previous !== snapshot) {
      // The confirmed state has already been saved. A full quota on the backup must not undo it.
      try {
        localStorage.setItem(backupKey, previous);
      } catch {
        // The last available copy, if present, stays intact.
      }
    }
    return snapshot;
  }

  function withLock(action) {
    if (!navigator.locks) return action();
    let started = false;
    return navigator.locks.request(key, () => {
      started = true;
      return action();
    }).catch(error => {
      if (started) throw error;
      return action();
    });
  }

  function isChange(event) {
    return event.storageArea === localStorage &&
      (event.key === key || event.key === backupKey || event.key === null);
  }

  return { load, read, write, withLock, isChange, unavailable };
})();
