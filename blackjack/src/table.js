import { act, newGame, viewFor } from './engine.js';

export { chooseNpcAction } from './npc.js';

const SAVE_KEY = 'browser-games.blackjack.v1';
const BACKUP_KEY = SAVE_KEY + '.riserva';
const VERSION = 2;
// Limite per l'intera sessione di dodici giri, incluso il replay delle pescate.
const MAX_ACTIONS = 2_000;
const MAX_SAVE_LENGTH = 128 * 1024;
const LEGACY_NPC_STATE = 0;
const UINT32_SIZE = 0x100000000;
const MEMORY_NOTICE = 'Partita in memoria: la ricarica perde i progressi.';

function freshSeed() {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}

function isUint32(value) {
  return Number.isInteger(value) && value >= 0 && value < UINT32_SIZE;
}

function advanceNpcState(state) {
  return (state + 0x6d2b79f5) >>> 0;
}

function npcRoll(state) {
  // Mulberry32. Le letture ripetono lo stesso tiro fino alla conferma.
  let value = advanceNpcState(state);
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return ((value ^ (value >>> 14)) >>> 0) / UINT32_SIZE;
}

function tableError(code, message) {
  return Object.assign(new Error(message), { code });
}

function decode(text) {
  if (typeof text !== 'string' || text.length > MAX_SAVE_LENGTH) return null;
  try {
    const { version, revision, seed, history, npcRngState, difficulty = 'media' } = JSON.parse(text);
    if (!['facile','media','difficile'].includes(difficulty) || (version !== 1 && version !== VERSION) ||
        !Number.isSafeInteger(revision) || !isUint32(seed) ||
        !Array.isArray(history) || history.length > MAX_ACTIONS || revision < history.length ||
        (version === VERSION && !isUint32(npcRngState))) return null;

    return {
      version,
      revision,
      state: { ...history.reduce(act, newGame(seed)), difficulty },
      // Valore stabile per le partite prive di un flusso NPC salvato.
      npcRngState: version === 1 ? LEGACY_NPC_STATE : npcRngState
    };
  } catch {
    return null;
  }
}

export function openTable({ lobby = false } = {}) {
  let hasSaved = false;
  let state;
  let npcRngState;
  let revision = 0;
  let observed;
  let primaryValid = false;
  let volatile = false;
  let newFromBrokenCopies = false;
  let notice = '';

  function view() {
    return { ...viewFor(state, 0), revision, volatile };
  }

  function npcView() {
    const seat = state.turn;
    if (!Number.isInteger(seat) || seat < 1 || seat > 3) return null;
    return { ...viewFor(state, seat), revision, npcRoll: npcRoll(npcRngState) };
  }

  function startNewGame() {
    state = newGame(freshSeed());
    npcRngState = freshSeed();
  }

  function read() {
    const storage = globalThis.localStorage;
    return [storage.getItem(SAVE_KEY), storage.getItem(BACKUP_KEY)];
  }

  function unchanged(copies) {
    return observed?.[0] === copies[0] && (primaryValid || observed[1] === copies[1]);
  }

  function applyCopies(copies) {
    if (unchanged(copies)) return { changed: false, view: view(), notice };

    const [main, backup] = copies;
    const saved = decode(main);
    const recovered = saved ?? decode(backup);
    newFromBrokenCopies = !state && !recovered && (main !== null || backup !== null);
    primaryValid = Boolean(saved);
    notice = '';
    const canRecover = recovered && (saved || recovered.revision >= revision);
    if (canRecover) {
      hasSaved = true;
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
      hasSaved = false;
      startNewGame();
    }
    observed = copies;

    if (canRecover && recovered.version === 1) {
      const recoveryNotice = notice;
      try {
        commit(state, npcRngState, revision, 0);
        notice = recoveryNotice;
      } catch (error) {
        if (error.code !== 'stale') notice = error.message;
      }
    }
    return { changed: true, view: view(), notice };
  }

  function refresh() {
    if (volatile) return { changed: false, view: view(), notice };
    let copies;
    try {
      copies = read();
    } catch {
      const readNotice = 'Salvataggio locale non accessibile.';
      if (!state) {
        startNewGame();
        volatile = true;
        notice = MEMORY_NOTICE;
      }
      return { changed: false, view: view(), notice: volatile ? MEMORY_NOTICE : readNotice };
    }
    return applyCopies(copies);
  }

  function checkCurrent(expectedRevision) {
    if (!volatile) checkStorage();
    if (expectedRevision !== revision) {
      throw tableError('stale', 'Il tavolo è già avanzato.');
    }
  }

  function checkStorage() {
    let copies;
    try {
      copies = read();
    } catch {
      throw tableError('storage', 'Salvataggio locale non accessibile.');
    }
    if (!unchanged(copies)) {
      applyCopies(copies);
      throw tableError('stale', 'La partita è cambiata in un’altra scheda.');
    }
  }

  function commit(next, nextNpcRngState, expectedRevision, increment = 1) {
    checkCurrent(expectedRevision);
    const nextRevision = revision + increment;
    if (!Number.isSafeInteger(nextRevision)) {
      throw tableError('storage', 'Impossibile aggiornare la revisione del salvataggio.');
    }
    const text = JSON.stringify({
      version: VERSION, revision: nextRevision, seed: next.seed, history: next.history,
      difficulty: next.difficulty ?? 'media', npcRngState: nextNpcRngState
    });
    if (next.history.length > MAX_ACTIONS || text.length > MAX_SAVE_LENGTH) {
      throw tableError('storage', 'Il salvataggio supera il limite della sessione.');
    }
    if (!volatile) {
      try {
        globalThis.localStorage.setItem(SAVE_KEY, text);
      } catch {
        if (!newFromBrokenCopies && !(lobby && !hasSaved && observed?.every(copy => copy === null))) throw tableError('storage', 'Impossibile salvare la partita.');
        volatile = true;
      }
    }
    if (!volatile) {
      observed[0] = text;
      primaryValid = true;
      newFromBrokenCopies = false;
      try {
        globalThis.localStorage.setItem(BACKUP_KEY, text);
        observed[1] = text;
      } catch {
        // La copia principale contiene già tutta la mossa confermata.
      }
    }
    hasSaved = true;
    state = next;
    npcRngState = nextNpcRngState;
    revision = nextRevision;
    notice = volatile ? MEMORY_NOTICE : '';
    return view();
  }

  function perform(action, expectedRevision) {
    checkCurrent(expectedRevision);
    if (lobby && !hasSaved) throw tableError('invalid', 'Scegli la difficoltà prima di giocare.');
    let next;
    try {
      next = act(state, action);
    } catch (error) {
      throw tableError('invalid', error.message);
    }
    const { seat } = next.history.at(-1);
    const nextNpcRngState = seat > 0 ? advanceNpcState(npcRngState) : npcRngState;
    return commit(next, nextNpcRngState, expectedRevision);
  }

  function report(write) {
    try {
      return { ok: true, view: write() };
    } catch (error) {
      return { ok: false, view: view(), reason: error.code, message: error.message };
    }
  }

  refresh();
  if (!lobby && observed?.every(copy => copy === null)) {
    try {
      commit(state, npcRngState, revision, 0);
    } catch (error) {
      if (error.code === 'storage') volatile = true;
      notice = volatile ? MEMORY_NOTICE : error.message;
    }
  }

  return {
    get saved() { return hasSaved; },
    get notice() { return notice; },
    view,
    npcView,
    act: (action, expectedRevision) => report(() => perform(action, expectedRevision)),
    restart: (expectedRevision, difficulty = state.difficulty ?? 'media') => report(() => {
      if (!['facile','media','difficile'].includes(difficulty)) throw tableError('invalid', 'Difficoltà sconosciuta.');
      checkCurrent(expectedRevision);
      const next = hasSaved || !lobby ? newGame(freshSeed()) : state;
      return commit({ ...next, difficulty }, hasSaved || !lobby ? freshSeed() : npcRngState, expectedRevision, hasSaved || !lobby ? 1 : 0);
    }),
    refresh
  };
}
