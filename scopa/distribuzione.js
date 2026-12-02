function creaStatoMazzo() {
  return { versione: 1, stato: crypto.getRandomValues(new Uint32Array(1))[0] };
}

function migraStatoMazzo(salvataggio) {
  // Lo schema precedente non conservava il generatore. La stessa copia
  // migra sempre allo stesso seme, anche quando viene aperta in due schede.
  let stato = 2166136261;
  for (let i = 0; i < salvataggio.length; i++) {
    stato = Math.imul(stato ^ salvataggio.charCodeAt(i), 16777619);
  }
  return { versione: 1, stato: stato >>> 0 };
}

function tiraMazzo(generatore) {
  // Mulberry32. Conserva l'ingresso del prossimo tiro, anziché l'uscita.
  generatore.stato = (generatore.stato + 0x6d2b79f5) >>> 0;
  let valore = generatore.stato;
  valore = Math.imul(valore ^ valore >>> 15, valore | 1);
  valore ^= valore + Math.imul(valore ^ valore >>> 7, valore | 61);
  return ((valore ^ valore >>> 14) >>> 0) / 4294967296;
}

function distribuisciApertura(mazziere, random = Math.random) {
  const mazzo = [...ScopaCards.cards];
  for (let i = mazzo.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [mazzo[i], mazzo[j]] = [mazzo[j], mazzo[i]];
  }

  const { mani, tallone } = distribuisciTre(mazzo, mazziere);
  const centro = tallone.slice(0, 4);
  const re = centro.filter(carta => carta.value === 10).length;
  return { mani, centro, tallone: tallone.slice(4), re };
}

function distribuisciTre(tallone, mazziere) {
  const primo = mazziere === 'player' ? 'opponent' : 'player';
  const mani = { player: [], opponent: [] };
  for (let i = 0; i < 6; i += 2) {
    mani[primo].push(tallone[i]);
    mani[mazziere].push(tallone[i + 1]);
  }
  return { mani, tallone: tallone.slice(6) };
}
