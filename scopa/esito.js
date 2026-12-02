const traguardoScopa = 11;

function vincitoreScopa({ player, opponent }) {
  if (player === opponent || Math.max(player, opponent) < traguardoScopa) return null;
  return player > opponent ? 'player' : 'opponent';
}

(() => {
  const esempio = document.querySelector('#esempio');
  if (!esempio) return;
  const tu = document.querySelector('#tu');
  const npc = document.querySelector('#npc');
  const esito = document.querySelector('#esito');

  function esitoPartita(puntiTu, puntiNpc) {
    if (![puntiTu, puntiNpc].every(punti => Number.isSafeInteger(punti) && punti >= 0)) {
      return 'Inserisci due totali interi uguali o maggiori di zero.';
    }
    if (Math.max(puntiTu, puntiNpc) < traguardoScopa) {
      return 'Si continua. Il traguardo è a 11 punti.';
    }
    if (puntiTu === puntiNpc) {
      return 'Parità. Si gioca un’altra smazzata mantenendo i punti.';
    }
    return vincitoreScopa({ player: puntiTu, opponent: puntiNpc }) === 'player'
      ? 'Vinci la partita.' : 'L’avversario vince la partita.';
  }

  function aggiorna() {
    esito.value = esitoPartita(tu.valueAsNumber, npc.valueAsNumber);
  }

  esempio.addEventListener('input', aggiorna);
  aggiorna();
  esempio.hidden = false;
})();
