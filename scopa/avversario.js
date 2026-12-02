function scegliMossaAvversario({ mano, centro, raccolte, scope, ultimoPostoConPresa,
  carteNelTallone, carteInManoAlGiocatore, mazziere }) {
  const visibili = new Set([...mano, ...centro, ...raccolte.player, ...raccolte.opponent].map(carta => carta.id));
  const ignote = ScopaCards.cards.filter(carta => !visibili.has(carta.id));
  const ultima = carteNelTallone === 0 && mano.length === 1 && carteInManoAlGiocatore === 0;
  const carteAllaRisposta = carteInManoAlGiocatore || (carteNelTallone && mazziere === 'opponent' ? 3 : 0);
  const rispostaFinale = carteNelTallone === 0 && mano.length === 1 && carteAllaRisposta === 1;

  const prima = raccolte.opponent;
  const primieraPrima = calcolaPrimiera(prima);
  const indicePrima = indicePrimiera(primieraPrima);
  const denariPrima = prima.filter(carta => carta.suit === 'denari').length;
  const denariGiocatore = raccolte.player.filter(carta => carta.suit === 'denari').length;
  const denariContesi = denariPrima < 6 && denariGiocatore < 6;
  const carteContese = prima.length <= 20 && raccolte.player.length <= 20;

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
      } else {
        const primieraDopo = prende ? calcolaPrimiera(nuovaRaccolta) : primieraPrima;
        const progressoPrimiera = indicePrimiera(primieraDopo) - indicePrima;
        const completaPrimiera = primieraPrima.totale === null && primieraDopo.totale !== null;
        const denariPresi = acquisite.filter(carta => carta.suit === 'denari').length;
        const rischio = rispostaFinale ? 0 : rischioScopa(rimaste, ignote, carteAllaRisposta);
        // Valori euristici sulla scala di un punto di smazzata.
        valore = (carteContese ? .07 * acquisite.length : 0) +
          (denariContesi ? .19 * Math.min(denariPresi, 6 - denariPrima) : 0) +
          Number(acquisite.some(carta => carta.settebello)) +
          .015 * progressoPrimiera + .20 * Number(completaPrimiera) +
          Number(prende && !rimaste.length) - rischio;
      }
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
