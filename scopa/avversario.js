function scegliMossaAvversario({ mano, centro, raccolte, scope, ultimoPostoConPresa,
  carteNelTallone, carteInManoAlGiocatore, mazziere, livello = 'media',
  totali = { player: 0, opponent: 0 } }) {
  const visibili = new Set([...mano, ...centro, ...raccolte.player, ...raccolte.opponent].map(carta => carta.id));
  const ignote = ScopaCards.cards.filter(carta => !visibili.has(carta.id));
  const ultima = carteNelTallone === 0 && mano.length === 1 && carteInManoAlGiocatore === 0;
  const carteAllaRisposta = carteInManoAlGiocatore || (carteNelTallone && mazziere === 'opponent' ? 3 : 0);
  const rispostaFinale = carteNelTallone === 0 && mano.length === 1 && carteAllaRisposta === 1;

  const prima = raccolte.opponent;
  const napolaPrima = puntiNapola(prima);
  const primieraPrima = calcolaPrimiera(prima);
  const indicePrima = indicePrimiera(primieraPrima);
  const denariPrima = prima.filter(carta => carta.suit === 'denari').length;
  const denariGiocatore = raccolte.player.filter(carta => carta.suit === 'denari').length;
  const denariContesi = denariPrima < 6 && denariGiocatore < 6;
  const carteContese = prima.length <= 20 && raccolte.player.length <= 20;

  if (livello === 'difficile' && !carteNelTallone &&
      (mano.length + ignote.length <= 4 || centro.length <= 7)) {
    const finale = cercaFinale({ mani: { opponent: mano, player: ignote }, turno: 'opponent',
      tallone: [], centro, raccolte, scope, ultimoPostoConPresa }, totali);
    if (finale) return finale;
  }

  let migliore;
  let massimo = -Infinity;
  for (const [indice, carta] of mano.entries()) {
    const prese = presePossibili(carta, centro);
    for (const bersagli of prese.length ? prese : [[]]) {
      const prende = bersagli.length > 0;
      const acquisite = prende ? [carta, ...bersagli] : [];
      const rimaste = prende ? centro.filter(scoperta => !bersagli.includes(scoperta)) : [...centro, carta];
      const nuovaRaccolta = prende ? [...prima, ...acquisite] : prima;
      let valore;
      if (ultima) {
        const finale = assegnaResidue({
          centro: rimaste, raccolte: { ...raccolte, opponent: nuovaRaccolta },
          ultimoPostoConPresa: prende ? 'opponent' : ultimoPostoConPresa,
        });
        const esito = contaSmazzata(finale.raccolte, scope);
        valore = esito.totale.opponent - esito.totale.player;
      } else if (livello === 'facile') {
        valore = .12 * acquisite.length + .22 * acquisite.filter(c => c.suit === 'denari').length +
          Number(acquisite.some(c => c.settebello)) + Number(prende && !rimaste.length);
      } else {
        const primieraDopo = prende ? calcolaPrimiera(nuovaRaccolta) : primieraPrima;
        const progressoPrimiera = indicePrimiera(primieraDopo) - indicePrima;
        const completaPrimiera = primieraPrima.totale === null && primieraDopo.totale !== null;
        const denariPresi = acquisite.filter(carta => carta.suit === 'denari').length;
        const rischio = rispostaFinale || livello === 'difficile' ? 0 : rischioScopa(rimaste, ignote, carteAllaRisposta);
        // Valori euristici sulla scala di un punto di smazzata.
        valore = (carteContese ? .07 * acquisite.length : 0) +
          (denariContesi ? .19 * Math.min(denariPresi, 6 - denariPrima) : 0) +
          Number(acquisite.some(carta => carta.settebello)) +
          .015 * progressoPrimiera + .20 * Number(completaPrimiera) +
          Number(prende && !rimaste.length) - rischio;
        // A parità di presa, conserva il settebello per poterlo incassare in seguito.
        if (!prende && carta.settebello) valore -= .65;
        if (prende) {
          valore += variaMaggioranza(prima.length, raccolte.player.length, acquisite.length, 40);
          valore += variaMaggioranza(denariPrima, denariGiocatore, denariPresi, 10);
        }
        if (livello === 'difficile' && carteAllaRisposta && !rispostaFinale) {
          valore -= .78 * costoRisposta(rimaste, ignote, carteAllaRisposta,
            raccolte.player, nuovaRaccolta);
        }
      }
      if (prende && !ultima) valore += puntiNapola(nuovaRaccolta) - napolaPrima;
      if (valore > massimo) {
        massimo = valore;
        migliore = { indice, carta, bersagli };
      }
    }
  }
  return migliore;
}

function indicePrimiera({ carte }) {
  return carte.reduce((totale, carta) => totale + (carta ? valoriPrimiera[carta.value] : 0), 0);
}

function rischioScopa(centro, ignote, carteInMano) {
  if (!centro.length || !carteInMano) return 0;
  // Per svuotare il centro serve esattamente il valore di tutte le carte rimaste.
  // Con più carte la somma supera ogni singolo valore, quindi nessuna pari la blocca.
  const valore = centro.reduce((totale, carta) => totale + carta.value, 0);
  if (valore > 10) return 0;
  const favorevoli = ignote.filter(carta => carta.value === valore).length;
  let nessuna = 1;
  for (let i = 0; i < carteInMano; i++) {
    nessuna *= Math.max(0, ignote.length - favorevoli - i) / (ignote.length - i);
  }
  return 1 - nessuna;
}

// Differenza attesa del punto se ogni carta ancora contesa va ai due posti con pari probabilità.
const atteseMaggioranza = new Map();
function attesaMaggioranza(mie, altre, totale) {
  const chiave = (totale * 41 + mie) * 41 + altre;
  if (atteseMaggioranza.has(chiave)) return atteseMaggioranza.get(chiave);
  const mancanti = totale - mie - altre;
  let massa = 2 ** -mancanti;
  let attesa = 0;
  for (let vinte = 0; vinte <= mancanti; vinte++) {
    attesa += massa * Math.sign(mie + vinte - altre - mancanti + vinte);
    massa *= (mancanti - vinte) / (vinte + 1);
  }
  atteseMaggioranza.set(chiave, attesa);
  return attesa;
}

function variaMaggioranza(mie, altre, prese, totale) {
  return attesaMaggioranza(mie + prese, altre, totale) - attesaMaggioranza(mie, altre, totale);
}

// Per ciascuna carta invisibile stima la miglior presa della risposta. Le mani
// possibili sono equiprobabili: pesiamo la migliore delle loro carte senza reinserimento.
function costoRisposta(centro, ignote, numero, raccolteRivale, raccolteBot) {
  if (!centro.length) return 0;
  const denari = carte => carte.filter(c => c.suit === 'denari').length;
  const contesi = denari(raccolteRivale) < 6 && denari(raccolteBot) < 6;
  const primiera = calcolaPrimiera(raccolteRivale);
  const migliorePerSeme = new Map(primiera.carte.filter(Boolean).map(c => [c.suit, valoriPrimiera[c.value]]));
  const perValore = new Map();
  const rischi = ignote.map(carta => {
    if (!perValore.has(carta.value)) perValore.set(carta.value, presePossibili(carta, centro));
    let rischio = 0;
    for (const presa of perValore.get(carta.value)) {
      const miglioramenti = new Map();
      for (const presaRivale of [carta, ...presa]) {
        const guadagno = valoriPrimiera[presaRivale.value] - (migliorePerSeme.get(presaRivale.suit) || 0);
        if (guadagno > (miglioramenti.get(presaRivale.suit) || 0)) miglioramenti.set(presaRivale.suit, guadagno);
      }
      const primieraGuadagnata = Array.from(miglioramenti.values()).reduce((a,b) => a+b, 0);
      const punti = (presa.length + 1) * .075 + Number(presa.length === centro.length) +
        Number(carta.settebello || presa.some(c => c.settebello)) +
        (contesi ? .24 * (Number(carta.suit === 'denari') + denari(presa)) : 0) +
        .015 * primieraGuadagnata;
      rischio = Math.max(rischio, punti);
    }
    return rischio;
  }).sort((a,b) => b - a);
  let attesa = 0, residua = 1;
  for (let i = 0; i <= rischi.length - numero; i++) {
    const probabilita = numero / (rischi.length - i);
    attesa += residua * probabilita * rischi[i];
    residua *= 1 - probabilita;
  }
  return attesa;
}

function cercaFinale(tavolo, totali) {
  let scelta, nodi = 0;
  // Un centro molto affollato può avere molte combinazioni. Il limite mantiene
  // ripetibile la scelta: se esaurito si passa alla valutazione ordinaria.
  function cerca(stato, alfa, beta, radice) {
    if (++nodi > 1500) return 0;
    if (!stato.turno) {
      const finale = assegnaResidue(stato);
      const punti = contaSmazzata(finale.raccolte, finale.scope).totale;
      const a = punti.opponent + totali.opponent, b = punti.player + totali.player;
      return punti.opponent - punti.player + (Math.max(a,b) >= 11 ? 50 * Math.sign(a-b) : 0);
    }
    const massimizza = stato.turno === 'opponent';
    let migliore = massimizza ? -Infinity : Infinity;
    for (const [indice, carta] of stato.mani[stato.turno].entries()) {
      const prese = presePossibili(carta, stato.centro);
      for (const bersagli of prese.length ? prese : [[]]) {
        const dopo = risolviGiocata(stato, stato.turno, carta.id, bersagli.map(c => c.id));
        const risultato = cerca(dopo, alfa, beta, false);
        if (nodi > 1500) return 0;
        if (massimizza ? risultato > migliore : risultato < migliore) {
          migliore = risultato;
          if (radice) scelta = { indice, carta, bersagli };
        }
        if (massimizza) alfa = Math.max(alfa, migliore);
        else beta = Math.min(beta, migliore);
        if (alfa >= beta) return migliore;
      }
    }
    return migliore;
  }
  cerca(tavolo, -Infinity, Infinity, true);
  return nodi <= 1500 ? scelta : null;
}
