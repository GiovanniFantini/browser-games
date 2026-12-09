const semiPrimiera = ['denari', 'coppe', 'spade', 'bastoni'];
const valoriPrimiera = [0, 16, 12, 13, 14, 15, 18, 21, 10, 10, 10];

function calcolaPrimiera(raccolta) {
  const migliori = new Map();
  for (const carta of raccolta) {
    const migliore = migliori.get(carta.suit);
    if (!migliore || valoriPrimiera[carta.value] > valoriPrimiera[migliore.value]) {
      migliori.set(carta.suit, carta);
    }
  }
  const carte = semiPrimiera.map(seme => migliori.get(seme) ?? null);
  const totale = carte.every(Boolean)
    ? carte.reduce((somma, carta) => somma + valoriPrimiera[carta.value], 0)
    : null;
  return { carte, totale };
}

function puntiNapola(raccolta) {
  const denari = new Set(raccolta.filter(carta => carta.suit === 'denari').map(carta => carta.value));
  let lunghezza = 0;
  while (denari.has(lunghezza + 1)) lunghezza++;
  return lunghezza >= 3 ? lunghezza : 0;
}

function contaSmazzata(raccolte, scope, conNapola = true) {
  const posti = ['player', 'opponent'];
  const [tu, avversario] = posti.map(posto => ({
    carte: raccolte[posto].length,
    denari: raccolte[posto].filter(carta => carta.suit === 'denari').length,
    settebello: raccolte[posto].some(carta => carta.settebello),
    scope: scope[posto].length,
    napola: conNapola ? puntiNapola(raccolte[posto]) : 0,
    primiera: calcolaPrimiera(raccolte[posto]),
  }));
  const maggioranza = (a, b) => a === b ? null : a > b ? 'player' : 'opponent';
  const punti = {
    carte: maggioranza(tu.carte, avversario.carte),
    denari: maggioranza(tu.denari, avversario.denari),
    settebello: maggioranza(tu.settebello, avversario.settebello),
    primiera: maggioranza(tu.primiera.totale ?? 0, avversario.primiera.totale ?? 0),
  };
  const totale = posto => scope[posto].length + (posto === 'player' ? tu : avversario).napola + Object.values(punti).filter(vincitore => vincitore === posto).length;
  return {
    player: tu,
    opponent: avversario,
    punti,
    totale: { player: totale('player'), opponent: totale('opponent') },
  };
}
