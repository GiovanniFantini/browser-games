import { newGame, act, viewFor } from './engine.js';

const SAVE_KEY = 'browser-games.mercante-in-fiera.v1';
const BACKUP_KEY = SAVE_KEY + '.riserva';
const VERSION = 2;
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
    const { version, revision, seed, history, npcRngState } = JSON.parse(text);
    if ((version !== 1 && version !== VERSION) ||
        !Number.isSafeInteger(revision) || revision >= Number.MAX_SAFE_INTEGER ||
        !Number.isInteger(seed) || !Array.isArray(history) ||
        history.length > MAX_ACTIONS || revision < history.length) return null;
    if (version === VERSION &&
        (!Number.isInteger(npcRngState) || npcRngState < 0 || npcRngState > 0xffffffff)) return null;
    return {
      version, revision, state: history.reduce(act, newGame(seed)),
      // Il v1 non ha un flusso NPC. La partenza resta stabile anche se la migrazione
      // non può essere scritta al primo tentativo, senza usare il seed del mazzo.
      npcRngState: version === 1 ? LEGACY_NPC_STATE : npcRngState
    };
  } catch {
    return null;
  }
}

export function openTable() {
  let state;
  let npcRngState;
  let revision = 0;
  let observed;
  let primaryValid = false;
  let notice = '';

  function view() {
    const visible = { ...viewFor(state, 0), revision };
    npcStatesByView.set(visible, npcRngState);
    return visible;
  }

  function startNewGame() {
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
      ({ state, revision, npcRngState } = recovered);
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

  function commit(next, expectedRevision, increment = 1, nextNpcRngState = npcRngState) {
    checkCurrent(expectedRevision);
    const nextRevision = revision + increment;
    const text = JSON.stringify({
      version: VERSION, revision: nextRevision, seed: next.seed, history: next.history,
      npcRngState: nextNpcRngState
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
  if (observed?.every(copy => copy === null)) {
    try {
      commit(state, revision, 0);
    } catch (error) {
      notice = error.message;
    }
  }
  return {
    view,
    act: (action, expectedRevision) => report(() => perform(action, expectedRevision)),
    restart: (expectedRevision = revision) => report(() => commit(newGame(), expectedRevision, 1, freshNpcState())),
    refresh
  };
}

function bidLimit(view, seat) {
  const { balance, cards } = view.players[seat];
  const lotsLeft = view.totalLots - view.lotNumber + 1;
  const averageCards = view.players.reduce((total, player) => total + player.cards.length, 0) / view.players.length;
  // Ada risparmia, Nino rilancia più volentieri, Lia cerca di recuperare quando ha poche figure.
  const willingness = [0, 0.85, 1.2, 1][seat];
  const catchUp = seat === 3 ? 0.16 : 0.1;
  const collectionValue = Math.max(0.5, Math.min(1.6, 1 + (averageCards - cards.length) * catchUp));
  const estimatedValue = view.pot * view.lot.length / 40;
  return Math.floor(Math.min(balance, balance / (lotsLeft + 1), estimatedValue * willingness * collectionValue));
}

export function chooseNpcAction(view) {
  const { turn: seat, minBid } = view;
  if (view.phase !== 'auction' || !Number.isInteger(seat) || seat < 1 || seat > 3) return null;
  const limit = bidLimit(view, seat);
  if (minBid <= limit) {
    const npcRngState = npcStatesByView.get(view);
    const extra = minBid + 1 <= limit && npcRngState !== undefined ? extraBid(npcRngState) : 0;
    return { type: 'bid', seat, amount: minBid + extra };
  }
  return { type: 'pass', seat };
}
