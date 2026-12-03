import { act, newGame, viewFor } from './engine.js';

export { chooseNpcAction } from './npc.js';

const SAVE_KEY = 'browser-games.texas-holdem.v1';
const BACKUP_KEY = SAVE_KEY + '.riserva';
const VERSION = 2;
const levels = ['facile', 'media', 'difficile'];
const UINT32_SIZE = 0x100000000;
const MEMORY_NOTICE = 'Partita in memoria: la ricarica perde i progressi.';
const RECOVERY_NOTICE = 'Partita ripresa dalla copia di riserva.';
const VERSION_NOTICE = 'Salvataggio creato con una versione più recente.';
const READ_NOTICE = 'Salvataggio locale non accessibile.';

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
  let value = advanceNpcState(state);
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return ((value ^ (value >>> 14)) >>> 0) / UINT32_SIZE;
}

function tableError(code, message) {
  return Object.assign(new Error(message), { code });
}

function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function isFuture(save) {
  return Number.isInteger(save?.version) && save.version > VERSION;
}

function restore(save, previous) {
  if (!save || (save.difficulty !== undefined && !levels.includes(save.difficulty))) return null;
  const { version, revision, seed, history, npcRngState } = save;
  if ((version !== 1 && version !== VERSION) ||
      !Number.isSafeInteger(revision) || !isUint32(seed) ||
      !Array.isArray(history) || revision < history.length ||
      (version === VERSION && !isUint32(npcRngState))) return null;

  try {
    const extendsPrevious = previous?.seed === seed && previous.history.length <= history.length &&
      previous.history.every((move, index) => {
        const input = history[index];
        return input?.type === move.type && (input.seat ?? (move.type === 'next' ? 0 : null)) === move.seat &&
          (move.type !== 'raise' || input.amount === move.amount);
      });
    const moves = extendsPrevious ? previous.history.slice() : [];
    let state = extendsPrevious ? previous : newGame(seed);
    for (let index = moves.length; index < history.length; index++) {
      // L'engine accoda una mossa a ogni act. Durante il replay teniamo lo storico a parte.
      state = act({ ...state, history: [] }, history[index]);
      moves.push(state.history[0]);
    }
    return { state: { ...state, history: moves, difficulty: save.difficulty ?? 'media' }, revision, version, npcRngState: version === 1 ? 0 : npcRngState };
  } catch {
    return null;
  }
}

export function openTable({ lobby = false } = {}) {
  let state;
  let npcRngState;
  let revision = 0;
  let observed;
  let primaryValid = false;
  let started = false;
  let futurePrimary = false;
  let futureBackup = false;
  let volatile = false;
  let newFromBrokenCopies = false;
  let migrationNotice = null;
  let notice = '';

  function view() {
    return { ...viewFor(state, 0), revision, volatile, difficulty: state.difficulty ?? 'media' };
  }

  function npcView() {
    const seat = state.turn;
    if (!Number.isInteger(seat) || seat < 1 || seat > 5) return null;
    return { ...viewFor(state, seat), revision, difficulty: state.difficulty ?? 'media', npcRoll: npcRoll(npcRngState) };
  }

  function startNewGame() {
    state = newGame(freshSeed());
    npcRngState = freshSeed();
  }

  function read() {
    const storage = globalThis.localStorage;
    return [storage.getItem(SAVE_KEY), storage.getItem(BACKUP_KEY)];
  }

  function applyCopies(copies) {
    const [main, backup] = copies;
    if (observed?.[0] === main && observed[1] === backup) return false;
    if (observed?.[0] === main && primaryValid) {
      futureBackup = isFuture(parse(backup));
      observed = copies;
      return false;
    }
    const primary = parse(main);
    const reserve = backup === main ? primary : parse(backup);
    const saved = restore(primary, state);
    const recovered = saved ?? restore(reserve, state);
    futurePrimary = isFuture(primary);
    futureBackup = isFuture(reserve);
    primaryValid = Boolean(saved);
    newFromBrokenCopies = !state && !recovered && !futurePrimary && !futureBackup &&
      (main !== null || backup !== null);
    observed = copies;
    migrationNotice = null;
    notice = '';

    if (recovered && (saved || !state || recovered.revision >= revision)) {
      const samePosition = state?.seed === recovered.state.seed &&
        state.history.length === recovered.state.history.length &&
        state.history.every((move, index) => move === recovered.state.history[index]) &&
        (state.difficulty ?? 'media') === recovered.state.difficulty && npcRngState === recovered.npcRngState;
      if (state && !samePosition && recovered.revision <= revision) {
        revision = Math.min(revision + 1, Number.MAX_SAFE_INTEGER);
      } else {
        revision = Math.max(revision, recovered.revision);
      }
      ({ state, npcRngState } = recovered);
      started = true;
      if (!saved) notice = RECOVERY_NOTICE;
      if (recovered.version === 1 && !futurePrimary) migrationNotice = notice;
    } else if (main !== null || backup !== null) {
      if (state) {
        notice = 'Salvataggio illeggibile. La partita aperta è ancora disponibile.';
      } else {
        startNewGame();
        revision = Date.now();
        notice = 'Salvataggio illeggibile. Inizia una nuova partita.';
      }
    } else {
      if (state) revision = Math.min(revision + 1, Number.MAX_SAFE_INTEGER);
      startNewGame();
    }
    if (futurePrimary || (!saved && futureBackup)) notice = VERSION_NOTICE;
    return true;
  }

  function checkCurrent(expectedRevision) {
    if (!volatile) {
      let copies;
      try {
        copies = read();
      } catch {
        throw tableError('storage', READ_NOTICE);
      }
      if (applyCopies(copies)) {
        throw tableError('stale', 'La partita è cambiata in un’altra scheda.');
      }
    }
    if (expectedRevision !== revision) throw tableError('stale', 'Il tavolo è già avanzato.');
  }

  function commit(next, nextNpcRngState, expectedRevision, increment = 1) {
    const nextRevision = expectedRevision + increment;
    if (!Number.isSafeInteger(nextRevision)) {
      throw tableError('storage', 'Impossibile aggiornare la revisione del salvataggio.');
    }
    if (!volatile) {
      const text = JSON.stringify({
        version: VERSION, revision: nextRevision, seed: next.seed, history: next.history,
        difficulty: next.difficulty ?? 'media', npcRngState: nextNpcRngState
      });
      checkCurrent(expectedRevision);
      if (futurePrimary || (!primaryValid && futureBackup)) throw tableError('storage', VERSION_NOTICE);
      try {
        globalThis.localStorage.setItem(SAVE_KEY, text);
      } catch {
        if (!newFromBrokenCopies && !(lobby && observed.every(copy => copy === null))) throw tableError('storage', 'Impossibile salvare la partita.');
        volatile = true;
      }
      if (!volatile) {
        observed[0] = text;
        primaryValid = true;
        newFromBrokenCopies = false;
        try {
          const storage = globalThis.localStorage;
          if (!futureBackup && storage.getItem(SAVE_KEY) === text &&
              storage.getItem(BACKUP_KEY) === observed[1]) {
            storage.setItem(BACKUP_KEY, text);
            observed[1] = text;
          }
        } catch {
          // La mossa è già confermata nella copia principale.
        }
      }
    }
    started = true;
    state = next;
    npcRngState = nextNpcRngState;
    revision = nextRevision;
    migrationNotice = null;
    notice = volatile ? MEMORY_NOTICE : '';
    return view();
  }

  function refresh() {
    if (volatile) return { changed: false, view: view(), notice };
    let copies;
    try {
      copies = read();
    } catch {
      if (!state) {
        startNewGame();
        volatile = true;
        notice = MEMORY_NOTICE;
      }
      return { changed: false, view: view(), notice: volatile ? notice : READ_NOTICE };
    }
    const changed = applyCopies(copies);
    if (migrationNotice !== null) {
      const recoveredNotice = migrationNotice;
      try {
        commit(state, npcRngState, revision, 0);
        notice = recoveredNotice;
      } catch (error) {
        if (error.code !== 'stale') notice = error.message;
      }
    }
    return { changed, view: view(), notice };
  }

  function perform(action, expectedRevision) {
    checkCurrent(expectedRevision);
    let next;
    try {
      const { type, seat, amount } = action ?? {};
      next = act(state, { type, seat, amount });
    } catch (error) {
      throw tableError('invalid', error.message);
    }
    const { seat } = next.history.at(-1);
    return commit(next, seat > 0 ? advanceNpcState(npcRngState) : npcRngState, expectedRevision);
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
    get saved() { return started; },
    get notice() { return notice; },
    view,
    npcView,
    act: (action, expectedRevision) => report(() => perform(action, expectedRevision)),
    restart: (expectedRevision, difficulty = state.difficulty ?? 'media') => report(() => {
      if (!levels.includes(difficulty)) throw tableError('invalid', 'Difficoltà non valida.');
      checkCurrent(expectedRevision);
      if (lobby && !started) return commit({ ...state, difficulty }, npcRngState, expectedRevision);
      return commit({ ...newGame(freshSeed()), difficulty }, freshSeed(), expectedRevision);
    }),
    refresh
  };
}
