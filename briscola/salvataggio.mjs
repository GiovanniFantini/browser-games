import { newMatch, restore } from './partita.mjs';

const key = 'browser-games.briscola';
const backupKey = key + '.backup';
const schema = 'briscola';
const version = 2;
const levels = ['facile', 'media', 'difficile'];
const resetMessage = 'La memoria del gioco è stata svuotata in un’altra scheda.';
const fresh = () => newMatch(crypto.getRandomValues(new Uint32Array(1))[0]);
const encode = (state, difficulty) => JSON.stringify({ schema, version, difficulty, state });

function decode(raw) {
  try {
    const data = JSON.parse(raw);
    if (data?.schema !== schema) return {};
    if (Number.isInteger(data.version) && data.version > version) return { future: true };
    if (data.version === 1) return { state: restore(data.state), difficulty: 'media', legacy: true };
    if (data.version === version && levels.includes(data.difficulty)) return { state: restore(data.state), difficulty: data.difficulty };
    return {};
  } catch {
    return {};
  }
}

export async function openSave(onChange) {
  let state;
  let difficulty = 'media';
  let started = false;
  let message = '';
  let observed;
  let volatile = false;
  const lock = task => navigator.locks ? navigator.locks.request(key, task) : Promise.resolve().then(task);

  function synchronize() {
    if (volatile) return false;
    try {
      const main = localStorage.getItem(key);
      const backup = localStorage.getItem(backupKey);
      if (observed?.main === main && observed.backup === backup) return false;
      const cleared = observed && main === null && backup === null;
      const latest = decode(main);
      const spare = decode(backup);
      observed = { main, backup, latest, spare };
      message = '';
      if (latest.future || spare.future) {
        message = 'Salvataggio di una versione più recente. ';
        if (!latest.state && spare.state) message += 'Partita ripristinata dalla copia di riserva. ';
        message += 'Le prossime mosse verranno conservate solo in questa scheda fino alla chiusura o alla ricarica.';
      } else if (!latest.state && spare.state) {
        message = 'Partita ripristinata dalla copia di riserva.';
      } else if (!latest.state && (main !== null || backup !== null)) {
        message = 'Salvataggio illeggibile. È iniziata una nuova smazzata.';
      }
      started = Boolean(latest.state || spare.state);
      difficulty = (latest.state ? latest : spare).difficulty ?? 'media';
      state = latest.state ?? spare.state ?? fresh();
      if (cleared) message = resetMessage;
    } catch {
      volatile = true;
      state ??= fresh();
      message = 'Memoria locale indisponibile. La partita è giocabile in questa scheda.';
    }
    return true;
  }

  function write(next) {
    if (volatile || observed.latest.future || observed.spare.future) return;
    const main = encode(next, difficulty);
    const backup = observed.latest.state ? observed.main : observed.spare.state ? observed.backup : main;
    try {
      localStorage.setItem(backupKey, backup);
      localStorage.setItem(key, main);
      observed = { main, backup, latest: { state: next, difficulty }, spare: decode(backup) };
    } catch {
      volatile = true;
      message = 'Memoria locale indisponibile. La partita è giocabile in questa scheda.';
    }
  }

  await lock(synchronize);

  addEventListener('storage', event => {
    if (event.storageArea && event.storageArea !== localStorage) return;
    if (event.key === null || event.key === key || event.key === backupKey) {
      void lock(() => {
        const changed = synchronize();
        if (event.key === null && !volatile && observed.latest.state && !observed.spare.future) {
          // Un’altra scheda può aver già salvato la nuova distribuzione sotto lo stesso lock.
          message = resetMessage;
          onChange();
        } else if (changed) onChange();
      });
    }
  });

  return {
    resume() {
      return lock(() => {
        synchronize();
        if (!started) return false;
        if ((observed?.latest.state ? observed.latest : observed?.spare)?.legacy) write(state);
        return true;
      });
    },
    get difficulty() { return difficulty; },
    get started() { return started; },
    get state() { return state; },
    get message() { return message; },
    refresh() { return lock(synchronize); },
    change(move, nextLevel) {
      return lock(() => {
        if (synchronize()) {
          onChange();
          return false;
        }
        const next = move(state);
        if (next === state) return false;
        if (nextLevel !== undefined) {
          if (!levels.includes(nextLevel)) return false;
          difficulty = nextLevel;
        }
        started = true;
        write(next);
        state = next;
        return true;
      });
    },
  };
}
