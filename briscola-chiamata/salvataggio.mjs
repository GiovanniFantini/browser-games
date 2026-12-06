import { apply, cards, newSession, suits } from './partita.mjs';

export const key = 'browser-games.briscola-chiamata';
export const backupKey = key + '.backup';
const schema = 'briscola-chiamata';
const version = 2;
const memoryMessage = 'Memoria locale indisponibile. Le mosse restano in questa scheda fino alla ricarica.';
const levels = ['facile', 'media', 'difficile'];
const fresh = (difficulty = 'media') => ({ version, difficulty, seed: crypto.getRandomValues(new Uint32Array(1))[0], commands: [] });
const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const encode = ({ seed, commands, difficulty, version: rules }) => JSON.stringify({ schema, version: rules, seed, commands, difficulty });

async function fingerprint(raw) {
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');
}

function command(seat, action) {
  if (!inRange(seat, 0, 4) || !action || typeof action !== 'object') return null;
  const { type } = action;
  let fields;
  switch (type) {
    case 'bid':
      if (!inRange(action.rank, 1, 10) || !inRange(action.target, 61, 120)) return null;
      fields = { type, rank: action.rank, target: action.target };
      break;
    case 'declare':
      if (!suits.includes(action.suit)) return null;
      fields = { type, suit: action.suit };
      if (inRange(action.rank, 1, 10)) fields.rank = action.rank;
      break;
    case 'play':
      if (typeof action.card !== 'string' || !Object.hasOwn(cards, action.card)) return null;
      fields = { type, card: action.card };
      break;
    case 'reveal':
    case 'next':
    case 'pass':
      fields = { type };
      break;
    default: return null;
  }
  if (Object.keys(action).length !== Object.keys(fields).length ||
      !Object.keys(fields).every(field => Object.hasOwn(action, field))) return null;
  return { seat, action: fields };
}

function decode(raw) {
  let data;
  try { data = JSON.parse(raw); } catch { return {}; }
  if (data?.schema !== schema || !Number.isInteger(data.version)) return {};
  if (data.version > version) return { future: true };
  if (![0, 1, version].includes(data.version) || !inRange(data.seed, 0, 0xffffffff) ||
      !Array.isArray(data.commands)) return {};
  const difficulty = data.difficulty === undefined ? 'media' : data.difficulty;
  if (!levels.includes(difficulty)) return {};
  const log = { version: Math.max(1, data.version), seed: data.seed, commands: [], difficulty };
  let state = newSession(log.seed, log.version);
  for (const entry of data.commands) {
    const item = command(entry?.seat, entry?.action);
    if (!item) return {};
    const next = apply(state, item.seat, item.action);
    if (state === next) return {};
    state = next;
    log.commands.push(item);
  }
  return { state, log, canonical: encode(log) };
}

export async function openTable(onChange = () => {}, { lobby = false } = {}) {
  let state, log, canonical, observed;
  let message = '';
  let detached = false;
  let saved = false;
  let locks;
  let receipts, lastReceipt;
  const receiptURL = new URL('/.briscola-chiamata-revisione', location.href).href;
  try { locks = navigator.locks; } catch { /* Il browser può negare l'accesso. */ }

  function detach(reason) {
    detached = true;
    message = reason;
  }

  function install(record) {
    if (record.canonical !== canonical) {
      ({ state, log, canonical } = record);
    }
  }

  function start(difficulty) {
    const initial = fresh(difficulty);
    install({ log: initial, state: newSession(initial.seed), canonical: encode(initial) });
  }

  function write() {
    if (detached) return;
    const backup = observed.good ?? canonical;
    try {
      if (backup !== observed.backup) localStorage.setItem(backupKey, backup);
      if (canonical !== observed.main) localStorage.setItem(key, canonical);
      observed = { main: canonical, backup, good: canonical };
    } catch { detach(memoryMessage); }
  }

  function sync() {
    if (detached) return;
    let main, backup;
    try {
      main = localStorage.getItem(key);
      backup = localStorage.getItem(backupKey);
    } catch {
      if (!state) start();
      detach(memoryMessage);
      return;
    }
    if (observed && main === observed.main && backup === observed.backup) return;
    const latest = decode(main);
    const spare = decode(backup);
    const valid = latest.state ? latest : spare;
    const cleared = observed && main === null && backup === null;
    observed = { main, backup, good: valid.canonical };
    saved = Boolean(valid.state);
    if (valid.state) install(valid);
    else if (!state || !(latest.future || spare.future)) start();

    if (latest.future || spare.future) {
      detach('Salvataggio di una versione più recente. Le mosse restano in questa scheda fino alla ricarica.');
      return;
    }
    if (!locks) {
      detach('Coordinamento tra schede indisponibile. Le mosse restano in questa scheda fino alla ricarica.');
      return;
    }
    message = '';
    if (cleared) message = lobby ? 'Memoria svuotata. Scegli come iniziare.' : 'Memoria svuotata. È iniziata una nuova sessione.';
    else if (!latest.state && spare.state) message = 'Sessione ripristinata dalla copia di riserva.';
    else if (!valid.state && (main !== null || backup !== null)) message = lobby ? 'Salvataggio illeggibile. Scegli come iniziare.' : 'Salvataggio illeggibile. È iniziata una nuova sessione.';
    if ((valid.state || !lobby) && (main !== canonical || !spare.state)) write();
  }

  async function transaction(task, notify = true) {
    let changed = false;
    function run() {
      const before = state;
      const previousMessage = message;
      sync();
      const value = task?.();
      changed = before !== state || previousMessage !== message;
      return value;
    }
    let value;
    if (detached || !locks) value = run();
    else {
      let entered = false;
      try {
        value = await locks.request(key, async () => {
          entered = true;
          // Il lock serializza i chiamanti. La ricevuta, letta nel processo di
          // storage, rileva anche una cache localStorage ancora indietro di un turno.
          let receipt;
          try {
            receipts ??= await caches.open(key + '.sync');
            receipt = await (await receipts.match(receiptURL))?.text();
          } catch {
            locks = null;
            observed = undefined;
            return run();
          }
          if (observed && receipt !== lastReceipt && receipt !== undefined) {
            let raw;
            try { raw = localStorage.getItem(key); } catch { /* sync gestisce la memoria negata. */ }
            if (raw != null && await fingerprint(raw) !== receipt) {
              // Anche più mosse possono precedere la consegna dell'evento storage.
              // Una copia intermedia non autorizza una mossa sulla revisione superata.
              return false;
            }
          }
          const previous = observed?.main;
          const result = run();
          lastReceipt = receipt;
          if (!detached && observed.main != null && previous !== observed.main) {
            try {
              const digest = await fingerprint(observed.main);
              if (digest !== receipt) await receipts.put(receiptURL, new Response(digest));
              lastReceipt = digest;
            } catch {
              detach(memoryMessage);
              changed = true;
            }
          }
          return result;
        });
      } catch (error) {
        if (entered) throw error;
        locks = null;
        observed = undefined;
        value = run();
      }
    }
    if (notify && changed) onChange();
    return value;
  }

  const refresh = () => transaction();
  await transaction(undefined, false);
  addEventListener('storage', event => {
    if (event.key === null || event.key === key || event.key === backupKey) void refresh();
  });
  addEventListener('pageshow', event => { if (event.persisted) void refresh(); });
  return {
    get state() { return state; },
    get difficulty() { return log.difficulty; },
    get saved() { return saved; },
    restart(difficulty, expectedState) {
      return transaction(() => {
        if (state !== expectedState || !levels.includes(difficulty)) return false;
        start(difficulty);
        saved = true;
        write();
        return true;
      });
    },
    get message() { return message; },
    refresh,
    act(seat, action, expectedState) {
      const item = command(seat, action);
      return transaction(() => {
        if (!item || expectedState !== state) return false;
        const next = apply(state, seat, item.action);
        if (next === state) return false;
        // Il next finale del motore v1 usa lo stato corrente del generatore come nuovo seed.
        log = state.phase === 'finished' ? { version, seed: state.rng, commands: [], difficulty: log.difficulty }
          : { ...log, commands: [...log.commands, item] };
        canonical = encode(log);
        state = next;
        if (seat === 0 && !detached) message = '';
        write();
        return true;
      });
    },
  };
}
