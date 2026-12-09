function creaSalvataggioScopa(catalogo) {
  const chiave = 'browser-games.scopa.v1';
  const riserva = chiave + '.riserva';
  const posti = ['player', 'opponent'];
  let osservato;

  function copie() {
    return [localStorage.getItem(chiave), localStorage.getItem(riserva)];
  }

  function uguali(a, b) {
    return a?.[0] === b?.[0] && a?.[1] === b?.[1];
  }

  function leggi(testo) {
    const dati = JSON.parse(testo, (_, valore) => catalogo.get(valore) ?? valore);
    const valide = carte => Array.isArray(carte) && carte.every(carta => catalogo.get(carta?.id) === carta && carta);
    const mazzoIntero = carte => carte.length === catalogo.size && new Set(carte).size === catalogo.size;
    const validePrese = ({ raccolte, scope }) => posti.every(posto =>
      valide(raccolte?.[posto]) && valide(scope?.[posto]) &&
      new Set(scope[posto]).size === scope[posto].length &&
      scope[posto].every(carta => raccolte[posto].includes(carta)));
    if (![1, 2, 3].includes(dati?.versione) || !posti.includes(dati.mazziere) || !Array.isArray(dati.storia)) return null;
    if (dati.livello === undefined) dati.livello = 'media';
    if (!['facile', 'media', 'difficile'].includes(dati.livello)) return null;
    if (dati.versione === 1) dati.generatore = migraStatoMazzo(testo);
    const generatore = dati.generatore;
    if (generatore?.versione !== 1 || !Number.isInteger(generatore.stato) ||
        generatore.stato < 0 || generatore.stato > 0xffffffff) return null;
    const totali = { player: 0, opponent: 0 };
    for (const mano of dati.storia) {
      if (!mano || vincitoreScopa(totali) || !validePrese(mano) ||
          !mazzoIntero([...mano.raccolte.player, ...mano.raccolte.opponent])) return null;
      if (dati.versione < 3) mano.conNapola = false;
      if (typeof mano.conNapola !== 'boolean') return null;
      const { totale } = contaSmazzata(mano.raccolte, mano.scope, mano.conNapola);
      for (const posto of posti) totali[posto] += totale[posto];
    }

    const { apertura } = dati;
    if (apertura === null) return vincitoreScopa(totali) ? null : dati;
    if (!apertura || !validePrese(apertura) || !valide(apertura.centro) || !valide(apertura.tallone) ||
        !posti.every(posto => valide(apertura.mani?.[posto]) && apertura.mani[posto].length <= 3) ||
        !mazzoIntero([...apertura.centro, ...apertura.tallone, ...apertura.mani.player,
          ...apertura.mani.opponent, ...apertura.raccolte.player, ...apertura.raccolte.opponent]) ||
        apertura.re < 0 || apertura.re > 4 || !Number.isInteger(apertura.re) ||
        apertura.tallone.length % 6 || (apertura.ultimoPostoConPresa !== undefined &&
          !posti.includes(apertura.ultimoPostoConPresa))) return null;
    if (apertura.turno === null) {
      if (posti.some(posto => apertura.mani[posto].length) ||
          (apertura.centro.length && !apertura.tallone.length && !apertura.ultimoPostoConPresa)) return null;
    } else if (!posti.includes(apertura.turno) || !apertura.mani[apertura.turno].length) return null;
    if (apertura.ultimaGiocata) {
      const { posto, carta, presa, scopa } = apertura.ultimaGiocata;
      if (!posti.includes(posto) || !valide([carta]) || typeof scopa !== 'boolean' ||
          (presa !== undefined && !valide(presa))) return null;
    }
    if (apertura.conteggio) {
      const ultima = dati.storia.at(-1);
      const stesseCarte = (a, b) => a.length === b.length && a.every((carta, indice) => carta === b[indice]);
      if (!ultima || apertura.turno !== null || apertura.tallone.length || apertura.centro.length ||
          !posti.every(posto => stesseCarte(apertura.raccolte[posto], ultima.raccolte[posto]) &&
            stesseCarte(apertura.scope[posto], ultima.scope[posto]))) return null;
      apertura.conteggio = contaSmazzata(apertura.raccolte, apertura.scope, ultima.conNapola);
    } else if (vincitoreScopa(totali)) return null;
    return dati;
  }

  return {
    riguarda(event) {
      return event.storageArea === localStorage &&
        (event.key === chiave || event.key === riserva || event.key === null);
    },
    cambiato() {
      try {
        return !uguali(copie(), osservato);
      } catch {
        return false;
      }
    },
    conBlocco(azione) {
      if (!navigator.locks) return azione();
      let iniziata = false;
      return navigator.locks.request(chiave, () => {
        iniziata = true;
        return azione();
      }).catch(errore => {
        if (iniziata) throw errore;
        return azione();
      });
    },
    carica() {
      try {
        osservato = copie();
        for (const [indice, testo] of osservato.entries()) {
          if (testo === null) continue;
          try {
            const dati = leggi(testo);
            if (dati) {
              return { dati, avviso: indice === 1 ? 'Partita ripresa dalla copia di riserva.' : '' };
            }
          } catch {
            // Una copia illeggibile non impedisce di provare l’altra.
          }
        }
        return { avviso: osservato.some(testo => testo !== null) ? 'Salvataggio illeggibile. Inizia una nuova partita.' : '' };
      } catch {
        return { avviso: 'Il browser non consente di riprendere la partita da questa pagina.' };
      }
    },
    salva(mazziere, apertura, storia, generatore, livello = 'media') {
      try {
        if (!uguali(copie(), osservato)) return 'conflitto';
        const stato = apertura && { ...apertura, conteggio: Boolean(apertura.conteggio) };
        const testo = JSON.stringify({ versione: 3, livello, mazziere, apertura: stato, storia, generatore },
          (_, valore) => catalogo.get(valore?.id) === valore && valore ? valore.id : valore);
        if (testo !== osservato[0]) {
          localStorage.setItem(chiave, testo);
          osservato[0] = testo;
        }
        try {
          if (testo !== osservato[1]) {
            localStorage.setItem(riserva, testo);
            osservato[1] = testo;
          }
        } catch {
          // La mossa è già confermata nella copia principale.
        }
        return 'salvato';
      } catch {
        return 'errore';
      }
    },
  };
}
