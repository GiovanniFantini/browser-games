import { newMatch, restore } from './partita.mjs';

const key = 'browser-games.briscola';
const backupKey = key + '.backup';
const schema = 'briscola';
const version = 1;
const resetMessage = 'La memoria del gioco è stata svuotata in un’altra scheda. È iniziata una nuova smazzata.';
const fresh = () => newMatch(crypto.getRandomValues(new Uint32Array(1))[0]);
const encode = state => JSON.stringify({ schema, version, state });

function decode(raw) {
  try {
    const data = JSON.parse(raw);
    if (data?.schema !== schema) return {};
    if (Number.isInteger(data.version) && data.version > version) return { future: true };
    return { state: data.version === version ? restore(data.state) : null };
  } catch {
    return {};
  }
}

export async function openSave(onChange) {
  let state;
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
      state = latest.state ?? spare.state ?? fresh();
      if (cleared) {
        message = resetMessage;
        write(state);
      }
    } catch {
      volatile = true;
      state ??= fresh();
      message = 'Memoria locale indisponibile. La partita è giocabile in questa scheda.';
    }
    return true;
  }

  function write(next) {
    if (volatile || observed.latest.future || observed.spare.future) return;
    const main = encode(next);
    const backup = observed.latest.state ? observed.main : observed.spare.state ? observed.backup : main;
    try {
      localStorage.setItem(backupKey, backup);
      localStorage.setItem(key, main);
      observed = { main, backup, latest: { state: next }, spare: decode(backup) };
    } catch {
      volatile = true;
      message = 'Memoria locale indisponibile. La partita è giocabile in questa scheda.';
    }
  }

  const initialDeal = await lock(() => {
    synchronize();
    const isNew = !observed?.latest.state && !observed?.spare.state;
    if (isNew) write(state);
    return isNew;
  });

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
    initialDeal,
    get state() { return state; },
    get message() { return message; },
    refresh() { return lock(synchronize); },
    change(move) {
      return lock(() => {
        if (synchronize()) {
          onChange();
          return false;
        }
        const next = move(state);
        if (next === state) return false;
        write(next);
        state = next;
        return true;
      });
    },
  };
}
