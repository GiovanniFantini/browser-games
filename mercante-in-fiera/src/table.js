import { newGame, act, viewFor } from './engine.js';

const SAVE_KEY = 'browser-games.mercante-in-fiera.v1';
const BACKUP_KEY = SAVE_KEY + '.riserva';
const VERSION = 2;
const levels = ['facile', 'media', 'difficile'];
const MAX_ACTIONS = 800;
const LEGACY_NPC_STATE = 0;
// Associa lo stato alla vista emessa dal tavolo senza inserirlo nei dati pubblici.
const npcStatesByView = new WeakMap();

function freshNpcState() {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}

function advanceNpcState(state) {
  return (state + 0x6d2b79f5) >>> 0;
}

function extraBid(state) {
  // Mulberry32: usa il prossimo valore senza consumarlo durante la scelta.
  let value = advanceNpcState(state);
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return (value ^ (value >>> 14)) >>> 31;
}

function tableError(code, message, cause) {
  return Object.assign(new Error(message, { cause }), { code });
}

function decode(text) {
  if (text === null) return null;
  try {
    const { version, revision, seed, history, npcRngState, difficulty = 'media' } = JSON.parse(text);
    if (!levels.includes(difficulty) || (version !== 1 && version !== VERSION) ||
        !Number.isSafeInteger(revision) || revision >= Number.MAX_SAFE_INTEGER ||
        !Number.isInteger(seed) || !Array.isArray(history) ||
        history.length > MAX_ACTIONS || revision < history.length) return null;
    if (version === VERSION &&
        (!Number.isInteger(npcRngState) || npcRngState < 0 || npcRngState > 0xffffffff)) return null;
    return {
      version, revision, difficulty, state: history.reduce(act, newGame(seed)),
      // Il v1 non ha un flusso NPC. La partenza resta stabile anche se la migrazione
      // non può essere scritta al primo tentativo, senza usare il seed del mazzo.
      npcRngState: version === 1 ? LEGACY_NPC_STATE : npcRngState
    };
  } catch {
    return null;
  }
}

export function openTable({ deferStart = false } = {}) {
  let difficulty = 'media';
  let savedGame = false;
  let state;
  let npcRngState;
  let revision = 0;
  let observed;
  let primaryValid = false;
  let notice = '';

  function view() {
    const visible = { ...viewFor(state, 0), difficulty, revision };
    npcStatesByView.set(visible, npcRngState);
    return visible;
  }

  function startNewGame() {
    difficulty = 'media';
    savedGame = false;
    state = newGame();
    npcRngState = freshNpcState();
  }

  function read() {
    const storage = globalThis.localStorage;
    return [storage.getItem(SAVE_KEY), storage.getItem(BACKUP_KEY)];
  }

  function unchanged(copies) {
    return observed?.[0] === copies[0] && (primaryValid || observed[1] === copies[1]);
  }

  function refresh() {
    let copies;
    try {
      copies = read();
    } catch {
      if (!state) startNewGame();
      notice = 'Salvataggio locale non accessibile.';
      return { changed: false, view: view(), notice };
    }
    if (unchanged(copies)) return { changed: false, view: view(), notice };

    const [main, backup] = copies;
    const saved = decode(main);
    const recovered = saved ?? decode(backup);
    primaryValid = Boolean(saved);
    notice = '';
    const canRecover = recovered && (saved || recovered.revision >= revision);
    if (canRecover) {
      ({ state, revision, npcRngState, difficulty } = recovered);
      savedGame = true;
      if (!saved) notice = 'Partita ripresa dalla copia di riserva.';
    } else if (main !== null || backup !== null) {
      if (state) {
        notice = 'Salvataggio illeggibile. La partita aperta è ancora disponibile.';
      } else {
        startNewGame();
        revision = Date.now();
        notice = 'Salvataggio illeggibile. Inizia una nuova partita.';
      }
    } else {
      if (state) revision++;
      startNewGame();
    }
    observed = copies;
    if (canRecover && recovered.version === 1) {
      const recoveryNotice = notice;
      try {
        commit(state, revision, 0);
        notice = recoveryNotice;
      } catch (error) {
        if (error.code !== 'stale') notice = error.message;
      }
    }
    return { changed: true, view: view(), notice };
  }

  function commit(next, expectedRevision, increment = 1, nextNpcRngState = npcRngState, nextDifficulty = difficulty) {
    if (!levels.includes(nextDifficulty)) throw tableError('invalid', 'Difficoltà sconosciuta.');
    checkCurrent(expectedRevision);
    const nextRevision = revision + increment;
    const text = JSON.stringify({
      version: VERSION, revision: nextRevision, seed: next.seed, history: next.history,
      npcRngState: nextNpcRngState, difficulty: nextDifficulty
    });
    const storage = globalThis.localStorage;
    try {
      storage.setItem(SAVE_KEY, text);
    } catch (error) {
      throw tableError('storage', 'Impossibile salvare la partita.', error);
    }
    observed[0] = text;
    primaryValid = true;
    state = next;
    difficulty = nextDifficulty;
    savedGame = true;
    npcRngState = nextNpcRngState;
    revision = nextRevision;
    notice = '';
    try {
      storage.setItem(BACKUP_KEY, text);
      observed[1] = text;
    } catch {
      // La mossa è già confermata nella copia principale.
    }
    return view();
  }

  function checkCurrent(expectedRevision) {
    let copies;
    try {
      copies = read();
    } catch (error) {
      throw tableError('storage', 'Salvataggio locale non accessibile.', error);
    }
    if (!unchanged(copies)) {
      refresh();
      throw tableError('stale', 'La partita è cambiata in un’altra scheda.');
    }
    if (expectedRevision !== revision) {
      throw tableError('stale', 'Il tavolo è già avanzato.');
    }
  }

  function perform(action, expectedRevision) {
    checkCurrent(expectedRevision);
    let next;
    try {
      next = act(state, action);
    } catch (error) {
      throw tableError('invalid', error.message, error);
    }
    const nextNpcRngState = next.history.at(-1).seat > 0 ? advanceNpcState(npcRngState) : npcRngState;
    return commit(next, expectedRevision, 1, nextNpcRngState);
  }

  function report(write) {
    try {
      return { ok: true, view: write() };
    } catch (error) {
      return { ok: false, reason: error.code, message: error.message, view: view() };
    }
  }

  refresh();
  if (!deferStart && observed?.every(copy => copy === null)) {
    try {
      commit(state, revision, 0);
    } catch (error) {
      notice = error.message;
    }
  }
  return {
    view, hasSavedGame: () => savedGame,
    act: (action, expectedRevision) => report(() => perform(action, expectedRevision)),
    restart: (expectedRevision = revision, level = difficulty) => report(() => commit(newGame(), expectedRevision, 1, freshNpcState(), level)),
    refresh
  };
}

// Probabilità del primo posto con le tre buste in ordine. La terna di
// proprietari è campionata senza reinserimento. Gli ultimi lotti ancora
// invenduti sono proiettati in parti uguali: al lotto finale il calcolo è esatto.
function firstPlaceIfBought(view, seat, buyer, price, futurePrice) {
  const remaining = view.totalLots - view.lotNumber;
  const counts = view.players.map(p => p.cards.length + remaining * view.lot.length / view.players.length);
  for (let i = 0; i < view.lot.length; i++) {
    const owner = buyer ?? (view.freeSeat + i) % counts.length;
    counts[owner]++;
  }
  const balances = view.players.map((p,i) => p.balance - (i === buyer ? price : 0));
  const pot = view.pot + price + remaining * futurePrice;
  const prizes = [Math.floor(pot / 5), Math.floor(pot * 3 / 10)];
  prizes.push(pot - prizes[0] - prizes[1]);
  let probability = 0;
  function reveal(index, weight) {
    if (index === 3) {
      const highest = Math.max(...balances);
      if (balances[seat] === highest) probability += weight / balances.filter(b => b === highest).length;
      return;
    }
    for (let owner = 0; owner < 4; owner++) {
      const chance = counts[owner] / (40 - index);
      counts[owner]--; balances[owner] += prizes[index];
      reveal(index + 1, weight * chance);
      counts[owner]++; balances[owner] -= prizes[index];
    }
  }
  reveal(0, 1);
  return probability;
}

// Il soggetto delle figure e l'ordine del mazzo di estrazione sono irrilevanti.
function auctionPlan(view, seat, difficulty) {
  const { balance, cards } = view.players[seat];
  const remaining = view.totalLots - view.lotNumber;
  const fraction = view.lot.length / 40;
  const style = [1, 0.9, 1.08, 1][seat];
  const rivals = view.players.filter((_, index) => index !== seat && !view.passed.includes(index));
  const richest = Math.max(0, ...rivals.map(player => player.balance));
  const historyPrice = (view.pot - 40 + 10) / view.lotNumber;
  const liquid = Math.min(historyPrice, Math.max(...view.players.map(player => player.balance)));
  if (difficulty === 'facile') {
    // Conserva una piccola riserva per ogni banco successivo.
    return { limit: Math.min(balance - remaining, Math.round(7 * style)), pressure: 0 };
  }

  // Il montepremi finale includerà gli acquisti dei lotti ancora da vendere.
  const projectedPot = view.pot + remaining * liquid;
  const fairPrice = fraction * projectedPot;
  if (difficulty === 'media') {
    const reserve = remaining * Math.min(4, liquid * 0.35);
    const averageOwned = (40 - (remaining + 1) * view.lot.length) / 4;
    // Una collezione corta ha meno possibilità di pescare un premio.
    // L'ultimo lotto è l'ultima opportunità di recuperare.
    const collectionFactor = cards.length < averageOwned ? (remaining ? 1.3 : 1.75) : 1;
    return { limit: Math.floor(Math.min(balance - reserve, fairPrice * style * collectionFactor)), pressure: 0 };
  }

  // Confronta acquisto e rinuncia: una parte del prezzo torna al compratore
  // attraverso tutte le sue figure; se compra un rivale, cresce anche il banco.
  const existingShare = cards.length / 40;
  const rivalPrice = view.leader !== null ? view.bid : Math.min(richest, liquid);
  const winningShare = existingShare + fraction;
  const breakEven = (fairPrice - existingShare * rivalPrice) / (1 - winningShare);
  const reserve = remaining ? Math.min(balance * 0.55, remaining * Math.min(4, liquid / 3)) : 0;
  let limit = Math.floor(Math.min(balance - reserve, breakEven));
  if (remaining <= 2 && view.minBid <= balance - reserve) {
    // Con tutti gli altri fuori, il passo distribuisce gratis secondo il turno
    // pubblico. Un leader esistente paga invece l'offerta già impegnata.
    const likelyBuyer = view.players.findIndex((p,i) =>
      i !== seat && !view.passed.includes(i) && p.balance === richest && richest > 0);
    const buyer = view.leader ?? (likelyBuyer >= 0 ? likelyBuyer : null);
    const passChance = firstPlaceIfBought(view, seat, buyer, rivalPrice, liquid);
    const bidChance = firstPlaceIfBought(view, seat, seat, view.minBid, liquid);
    const tolerance = remaining ? 0.005 : 1e-10;
    if (bidChance > passChance + tolerance) limit = Math.max(limit, view.minBid);
    else if (passChance > bidChance + tolerance) limit = Math.min(limit, view.minBid - 1);
    // Negli ultimi lotti il confronto riguarda proprio questo prezzo.
    // Un salto arbitrario può far perdere il primo posto a parità di figure.
    return { limit: Math.min(limit, view.minBid), pressure: 0 };
  }
  // Un salto vale il costo solo se esclude un compratore ancora attivo a
  // meno del prezzo verosimile di aggiudicazione; la parità del saldo basta.
  const pressure = Math.max(0, ...rivals.map(player => player.balance)
    .filter(amount => amount >= view.minBid && amount <= Math.min(limit, liquid)));
  return { limit, pressure };
}

export function chooseNpcAction(view) {
  const { turn: seat, minBid, difficulty = 'media' } = view;
  if (view.phase !== 'auction' || !Number.isInteger(seat) || seat < 1 || seat > 3) return null;
  const { limit, pressure } = auctionPlan(view, seat, difficulty);
  if (minBid > limit) return { type: 'pass', seat };
  const rng = npcStatesByView.get(view);
  const extra = rng !== undefined && minBid < limit ? extraBid(rng) : 0;
  return { type: 'bid', seat, amount: Math.max(minBid + extra, pressure) };
}
