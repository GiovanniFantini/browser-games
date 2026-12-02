function presePossibili(carta, centro) {
  const pari = centro.filter(bersaglio => bersaglio.value === carta.value);
  if (pari.length) return pari.map(bersaglio => [bersaglio]);

  const somme = [];
  function cerca(inizio, residuo, gruppo) {
    if (residuo === 0) {
      somme.push(gruppo);
      return;
    }
    for (let indice = inizio; indice < centro.length; indice++) {
      const bersaglio = centro[indice];
      if (bersaglio.value <= residuo) {
        cerca(indice + 1, residuo - bersaglio.value, [...gruppo, bersaglio]);
      }
    }
  }
  cerca(0, carta.value, []);
  return somme;
}

function risolviGiocata(tavolo, posto, cartaId, bersagli) {
  if (tavolo.turno !== posto) return null;
  const carta = tavolo.mani[posto].find(candidata => candidata.id === cartaId);
  if (!carta) return null;

  const opzioni = presePossibili(carta, tavolo.centro);
  const scelti = new Set(bersagli);
  const presa = opzioni.find(gruppo =>
    gruppo.length === bersagli.length && gruppo.every(bersaglio => scelti.has(bersaglio.id)));
  if (!presa && (opzioni.length || bersagli.length)) return null;

  const mani = { ...tavolo.mani, [posto]: tavolo.mani[posto].filter(inMano => inMano.id !== cartaId) };
  const altro = posto === 'player' ? 'opponent' : 'player';
  const ultima = tavolo.tallone?.length === 0 && !mani[posto].length && !mani[altro].length;
  const scopa = Boolean(presa && presa.length === tavolo.centro.length && !ultima);
  const scope = tavolo.scope ?? { player: [], opponent: [] };
  return {
    ...tavolo,
    mani,
    centro: presa ? tavolo.centro.filter(scoperta => !scelti.has(scoperta.id)) : [...tavolo.centro, carta],
    raccolte: presa ? { ...tavolo.raccolte, [posto]: [...tavolo.raccolte[posto], carta, ...presa] } : tavolo.raccolte,
    turno: mani[altro].length ? altro : null,
    scope: scopa ? { ...scope, [posto]: [...scope[posto], carta] } : scope,
    ultimoPostoConPresa: presa ? posto : tavolo.ultimoPostoConPresa,
    ultimaGiocata: { posto, carta, presa, scopa },
  };
}

function assegnaResidue(tavolo) {
  const { centro, raccolte, ultimoPostoConPresa: posto } = tavolo;
  if (!centro.length) return tavolo;
  return {
    ...tavolo,
    centro: [],
    raccolte: { ...raccolte, [posto]: [...raccolte[posto], ...centro] },
    residueAssegnate: centro.length,
  };
}
