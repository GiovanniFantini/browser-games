(() => {
  const table = document.querySelector('.table');
  const canvas = table.querySelector('canvas');
  const status = table.querySelector('.status');
  const pannelloPrese = document.querySelector('#scelta-combinazione');
  const azioniCarte = document.querySelector('.azioni-carte');
  const dealStatus = document.querySelector('.deal-status');
  const turnoSulPanno = table.querySelector('.turno-tavolo');
  const dettaglio = document.querySelector('#mostra-dettaglio');
  dettaglio.addEventListener('click', () => {
    dettaglio.setAttribute('aria-expanded', String(dettaglio.getAttribute('aria-expanded') !== 'true'));
  });
  const playStatus = document.querySelector('.play-status');
  const esitoPartita = document.querySelector('#esito-partita');
  const segnapunti = document.querySelector('.segnapunti');
  const totaleTu = segnapunti.querySelector('[data-totale="player"]');
  const totaleAvversario = segnapunti.querySelector('[data-totale="opponent"]');
  const mazzoSuccessivo = table.querySelector('.mazzo-successivo');
  const conteggio = document.querySelector('#fine-smazzata');
  const continua = conteggio.querySelector('#continua-smazzata');
  const riapriConto = document.querySelector('#riapri-conto');
  riapriConto.addEventListener('click', () => conteggio.showModal());
  conteggio.querySelector('#rivedi-tavolo').addEventListener('click', () => conteggio.close());
  const registro = document.querySelector('.registro');
  const elencoSmazzate = registro.querySelector('.smazzate');
  const rivincita = registro.querySelector('.rivincita');
  const statoSalvataggio = document.querySelector('.stato-salvataggio');
  const campanello = table.querySelector('.campanello');
  const audio = creaAudioScopa();
  const comandiPartita = [mazzoSuccessivo, rivincita, continua];
  const revisioniComandi = new WeakMap();
  const deckLabel = table.querySelector('[data-position="deck"]');
  const tallonePos = { x: -.531, z: -.129, rotation: -.12 };
  const pileLabels = { player: table.querySelector('[data-position="left"]'),
    opponent: table.querySelector('[data-position="right"]') };
  const select = document.querySelector('#layout');
  const description = document.querySelector('#layout-description');
  const preview = new URLSearchParams(location.search).get('prova') === '1';
  const positions = {
    opponent: [0, .032, -.443],
    player: [0, 0, .421],
    left: [-.510, 0, .224],
    right: [.630, 0, -.024],
    deck: [-.531, 0, -.227],
  };
  const piles = {
    player: { x: -.531, z: .119, rotation: -.15, direction: -1 },
    opponent: { x: .531, z: -.129, rotation: .12, direction: 1 },
  };
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // Posizioni campione fisse per la modalità di prova degli ingombri.
  const sample = [
    'coppe-1', 'spade-5', 'denari-7', 'bastoni-10', 'coppe-8', 'bastoni-3', 'denari-2', 'spade-9',
    'spade-4', 'bastoni-1', 'coppe-7', 'denari-6', 'spade-2', 'coppe-9', 'bastoni-6', 'denari-8',
    'bastoni-7', 'coppe-4', 'spade-8', 'denari-1', 'bastoni-4', 'denari-9', 'spade-7', 'coppe-3',
  ];
  const catalog = new Map(ScopaCards.cards.map(card => [card.id, card]));
  const salvataggio = creaSalvataggioScopa(catalog);
  const dialogo = document.querySelector('#scelta-partita');
  const configura = document.querySelector('#configura-partita');
  const riprendi = document.querySelector('#riprendi');
  const cambia = document.querySelector('#cambia-partita');
  const nuova = document.querySelector('#nuova-partita');
  let livello = 'media';
  const storia = [];
  const sampleHand = ['coppe-6', 'spade-1', 'denari-10'].map(id => catalog.get(id));
  const gl = canvas.getContext('webgl', { alpha: true });
  const art = gl && createScopaArt();
  let renderer;
  let frame = null;
  let running = false;
  let cardCount = 12;
  let mazziere;
  let apertura;
  let generatore;
  let migrazionePendente = false;
  let azioneInAttesa = null;
  let archivioLetto = false;
  let revisioneVista = 0;
  const totali = { player: 0, opponent: 0 };
  let vincitore = null;
  let timer = null;
  let anteprima = null;
  let gesto = null;
  let scelta = null;
  let mossaAvversario = null;
  let raccoltaInCorso = null;
  let pressione = null;
  const cardWidth = .092;
  const cardLength = cardWidth / .64;
  const markPadding = .006;
  const cardY = .001;
  const flightTime = 420;
  const markerSlideTime = 180;
  const settleTime = 140;
  const revealTime = 400;
  const displayTime = 240;
  const holdTime = 200;
  const observer = new ResizeObserver(schedule);

  for (const label of table.querySelectorAll('[data-position]')) {
    const [left, top] = scopaCamera.project(...positions[label.dataset.position]);
    label.style.left = left + '%';
    label.style.top = top + '%';
  }
  const cimaTallone = stackLayer(tallonePos, 4);
  const [mazzoLeft, mazzoTop] = scopaCamera.project(cimaTallone.x, cimaTallone.y, cimaTallone.z);
  mazzoSuccessivo.style.left = mazzoLeft + '%';
  mazzoSuccessivo.style.top = mazzoTop + '%';
  const [campanelloLeft, campanelloTop] = scopaCamera.project(.690, .021, .257);
  campanello.style.left = campanelloLeft + '%';
  campanello.style.top = campanelloTop + '%';

  function attivaAudio(event) {
    if (event.isTrusted && !campanello.hidden && !campanello.contains(event.target)) audio.attiva();
  }
  document.addEventListener('pointerdown', attivaAudio);
  document.addEventListener('keydown', attivaAudio);
  campanello.addEventListener('click', event => {
    if (!event.isTrusted) return;
    const muto = campanello.getAttribute('aria-pressed') === 'false';
    const nome = muto ? 'Riattiva audio' : 'Silenzia audio';
    campanello.setAttribute('aria-pressed', String(muto));
    campanello.title = nome;
    audio.impostaMuto(muto);
    if (!muto) audio.contatto();
  });

  function paint(time) {
    let mossaElapsed = 0;
    if (mossaAvversario) {
      mossaElapsed = tempoAnimazione(mossaAvversario, time, true);
      if (mossaElapsed >= revealTime / 2 && !mossaAvversario.scoperta) {
        // Dopo una pausa del browser, mostra comunque il giro prima della raccolta.
        if (mossaElapsed >= revealTime) {
          mossaAvversario.elapsed = mossaElapsed = revealTime / 2;
        }
        mossaAvversario.scoperta = true;
        showOpening();
      }
      if (mossaElapsed >= revealTime + displayTime) {
        raccoltaInCorso = mossaAvversario.raccolta;
        mossaAvversario = null;
        if (!raccoltaInCorso) {
          audio.contatto();
          terminaMovimento();
        }
        else showOpening();
      }
    }
    let elapsed = 0;
    if (raccoltaInCorso) {
      elapsed = tempoAnimazione(raccoltaInCorso, time, raccoltaInCorso.accelerabile);
      const appenaArrivata = elapsed >= raccoltaInCorso.arrival && !raccoltaInCorso.landed;
      if (appenaArrivata) {
        raccoltaInCorso.landed = true;
        audio.contatto(raccoltaInCorso.cards.length);
      }
      if (elapsed >= raccoltaInCorso.duration) {
        raccoltaInCorso = null;
        terminaMovimento();
        elapsed = 0;
      } else if (appenaArrivata) {
        showOpening();
      }
    }
    const { width, height } = canvas.getBoundingClientRect();
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const pixelsWide = Math.max(1, Math.round(width * density));
    const pixelsHigh = Math.max(1, Math.round(height * density));
    if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
    if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
    renderer.begin(canvas.width, canvas.height);
    const { draw } = renderer;

    draw('shade', 0, -.065, .075, 1.74, 1.16);
    const opponentHeight = .22;
    const opponentWidth = opponentHeight * art.opponent.width / art.opponent.height;
    draw('opponent', 0, -.007, -.524, opponentWidth, opponentHeight, { upright: true });
    for (const y of [-.027, -.022, -.016, -.010]) {
      draw('wood', 0, y, 0, 1.48, .95, { brightness: .48 + (y + .027) * 10 });
    }
    draw('wood', 0, -.005, 0, 1.48, .95);
    draw('felt', 0, 0, 0, 1.33, .84);

    const inVolo = raccoltaInCorso && elapsed < raccoltaInCorso.arrival;
    const flying = inVolo ? collectionLayout(elapsed) : [];
    const giocata = mossaAvversario && posizioneMossaAvversario(mossaElapsed);
    // Le ombre cadono sul panno. Le carte in volo passano sopra le pile.
    for (const { x, z, rotation } of flying) drawCardShadow(x, z, rotation);
    if (giocata) {
      drawCardShadow(giocata.x, giocata.z, giocata.rotation);
      const progress = mossaAvversario.raccolta ? 0 : ease((mossaElapsed - revealTime / 2) / (revealTime / 2));
      for (const { face, from, to } of mossaAvversario.remaining) {
        const { x, y, z, rotation } = interpolate(from, to, progress);
        const mark = mossaAvversario.scoperta && apertura.ultimaGiocata.presa?.includes(face) ? 'target' : null;
        placeCard(face, x, z, rotation, y, mark);
      }
    } else if (raccoltaInCorso) {
      // Solo le carte della presa si muovono prima dell'arrivo alla pila.
      const progress = ease((elapsed - raccoltaInCorso.arrival) / settleTime);
      for (const { face, from, to } of raccoltaInCorso.remaining) {
        const { x, y, z, rotation } = interpolate(from, to, progress);
        placeCard(face, x, z, rotation, y);
      }
    } else {
      const crowded = preview && cardCount === 24;
      const cards = preview ? sample.slice(0, cardCount).map(id => catalog.get(id)) : apertura?.centro ?? [];
      for (const { card, x, z, y } of centerLayout(cards, crowded)) {
        const mark = scelta?.bersagli.has(card) ? 'selected' : scelta?.disponibili.has(card) ? 'target'
          : anteprima?.presa.includes(card) ? 'hover' : !scelta && ultimaCalata(card) ? 'calata' : null;
        const brightness = anteprima?.presa.length && mark !== 'hover' ? .64 : 1;
        placeCard(card, x, z, 0, y, mark, brightness);
        if (mark === 'hover') {
          renderer.draw('captureCue', x, y + .001, z - cardLength * .45, .035, .035);
        }
      }
      const hand = preview ? sampleHand : apertura?.mani.player ?? [];
      const oppositeCount = preview ? sampleHand.length : apertura?.mani.opponent.length ?? 0;
      for (const { x, z, rotation, y } of oppositeLayout(oppositeCount)) placeCard('back', x, z, rotation, y);
      for (const { card, x, z, rotation, y } of handLayout(hand)) {
        if (gesto?.card !== card || scelta) {
          placeCard(card, x, z, rotation, y, anteprima?.carta === card ? 'hover' : null);
        }
      }
    }
    if (preview) {
      stack(-.531, .119, -.15);
      stack(.531, -.129, .12);
    } else {
      if (!apertura || apertura.tallone.length || !mazzoSuccessivo.hidden) {
        const pronto = !mazzoSuccessivo.hidden;
        stack(tallonePos.x, tallonePos.z, tallonePos.rotation, pronto ? 5 : apertura?.tallone.length, pronto);
      }
      for (const posto of ['player', 'opponent']) {
        const collecting = inVolo && raccoltaInCorso.posto === posto;
        const visible = mossaAvversario?.prima ?? (collecting ? raccoltaInCorso.prima : apertura);
        if (visible?.raccolte[posto].length) {
          const markerCount = (mossaAvversario ? visible : apertura).scope[posto].length;
          drawCapturePile(piles[posto], visible, posto, markerCount, ease(elapsed / markerSlideTime));
        }
      }
      if (mazziere && !dialogo.open && timer === null && !azioneInAttesa && !mossaAvversario && !raccoltaInCorso) {
        if (migrazionePendente || apertura?.turno === null && !apertura.conteggio) {
          esegui(consolidaPosizione);
        } else if (apertura === null) pianifica(nuovaApertura, 400);
        else if (apertura.re >= 3) pianifica(ritiraCarte, 1800);
        else if (apertura.turno === 'opponent') pianifica(giocaAvversario, 1200);
      }
    }
    if (gesto && !scelta) {
      placeCard(gesto.card, gesto.x, gesto.z, gesto.rotation, gesto.moved ? .025 : .015);
    }
    if (giocata) {
      drawMovingCard(giocata);
      schedule();
    } else if (raccoltaInCorso) {
      for (const carta of flying) drawMovingCard(carta);
      schedule();
    }
  }

  function ultimaCalata(card) {
    const ultima = apertura?.ultimaGiocata;
    return ultima?.carta === card && !ultima.presa;
  }

  function tempoAnimazione(animazione, time, accelerabile) {
    const previous = animazione.lastFrame ?? time;
    const extra = accelerabile && pressione
      ? 2 * Math.max(0, time - Math.max(previous, pressione.start + holdTime)) : 0;
    animazione.lastFrame = time;
    animazione.elapsed = (animazione.elapsed ?? 0) + time - previous + extra;
    return animazione.elapsed;
  }

  function terminaMovimento() {
    rilasciaPressione();
    if (apertura.turno === null && !apertura.conteggio) esegui(() => consolidaPosizione(true));
    showOpening();
  }

  function pianifica(azione, ritardo) {
    timer = setTimeout(() => {
      timer = null;
      esegui(azione);
    }, ritardo);
  }

  function centerLayout(cards, crowded = false) {
    const columns = preview ? (crowded ? 8 : 6) : Math.min(Math.max(cards.length, 1), cards.length > 12 ? 8 : 6);
    const rows = Math.ceil(cards.length / columns);
    return cards.map((card, index) => {
      const row = Math.floor(index / columns);
      const count = Math.min(columns, cards.length - row * columns);
      const x = (index % columns - (count - 1) / 2) * (columns === 8 ? .105 : .120);
      const selected = scelta?.bersagli.has(card);
      const z = (row - (rows - 1) / 2) * .155 - (selected ? .012 : 0);
      return { card, x, z, rotation: 0, y: selected ? .008 : cardY };
    });
  }

  function handLayout(hand) {
    return hand.map((card, index) => {
      const offset = index - (hand.length - 1) / 2;
      return { card, x: offset * .110, z: .339, rotation: offset * .07, y: scelta?.carta === card ? .025 : cardY };
    });
  }

  function oppositeLayout(count) {
    return Array.from({ length: count }, (_, index) => {
      const offset = index - (count - 1) / 2;
      return { x: offset * .105, z: -.328, rotation: -offset * .07, y: cardY };
    });
  }

  function placeCard(face, x, z, rotation = 0, y = cardY, mark = null, brightness = 1) {
    drawCardShadow(x, z, rotation);
    drawMovingCard({ face, x, y, z, rotation, mark, brightness });
  }

  function drawMovingCard({ face, x, y, z, rotation, roll, mark, brightness = 1 }) {
    if (mark) {
      const bordo = mark === 'hover' ? .012 : markPadding;
      renderer.draw(mark, x, y, z, cardWidth + 2 * bordo, cardLength + 2 * bordo, { rotation, roll });
    }
    renderer.draw(face, x, y, z, cardWidth, cardLength, { rotation, roll, brightness });
    if (mark === 'selected') {
      renderer.draw('check', x + cardWidth * .4, y + .001, z - cardLength * .41, .034, .034);
    }
  }

  function drawCardShadow(x, z, rotation) {
    renderer.draw('shade', x + .004, .0003, z + .008, cardWidth * 1.45, cardLength * 1.32, { rotation });
  }

  function stack(x, z, rotation, count = 5, pronto = false) {
    renderer.draw('shade', x + .006, .0003, z + .008, .124, .148, { rotation });
    for (let layer = 0; layer < Math.min(count, 5); layer++) {
      const position = stackLayer({ x, z, rotation }, layer);
      if (pronto && layer === 4) drawMovingCard({ face: 'back', ...position, mark: 'target' });
      else renderer.draw('back', position.x, position.y, position.z, cardWidth, cardLength,
        { rotation, brightness: .68 + layer * .08 });
    }
  }

  function stackLayer({ x, z, rotation }, layer) {
    return { x: x + layer * .002, y: cardY + layer * .00034, z: z - layer * .0013, rotation };
  }

  function crosswise(pile, distance, count) {
    // Con tre o più carte allarga il ventaglio entro lo spazio a lato del panno.
    const spacing = count <= 2 ? .054 : Math.min(.066, .23 / (count - 1));
    return { x: pile.x, y: .004, z: pile.z + pile.direction * distance * spacing,
      rotation: pile.rotation + Math.PI / 2 };
  }

  function drawCapturePile(pile, state, posto, markerCount, progress) {
    const markers = state.scope[posto];
    // I marcatori precedenti fanno spazio al nuovo prima che arrivi sulla pila.
    const positions = markers.map((card, index) => {
      const from = crosswise(pile, markers.length - 1 - index, markers.length);
      const to = crosswise(pile, markerCount - 1 - index, markerCount);
      return { card, ...interpolate(from, to, progress) };
    });
    for (const { x, z, rotation } of positions) drawCardShadow(x, z, rotation);
    stack(pile.x, pile.z, pile.rotation, state.raccolte[posto].length - markers.length);
    for (const { card, x, y, z, rotation } of positions) {
      renderer.draw(card, x, y, z, cardWidth, cardLength, { rotation });
    }
  }

  function ease(ratio) {
    const t = Math.max(0, Math.min(1, ratio));
    return t * t * (3 - 2 * t);
  }

  function interpolate(from, to, progress) {
    if (progress === 0) return from;
    if (progress === 1) return to;
    const axis = key => from[key] + (to[key] - from[key]) * progress;
    return { x: axis('x'), y: axis('y'), z: axis('z'), rotation: axis('rotation') };
  }

  function remainingLayout(prima, prossima) {
    function match(before, after, faceOf) {
      const positions = new Map(before.map(position => [position.card, position]));
      return after.filter(to => positions.has(to.card))
        .map(to => ({ face: faceOf(to.card), from: positions.get(to.card), to }));
    }
    function covered(state) {
      return oppositeLayout(state.mani.opponent.length)
        .map((position, index) => ({ ...position, card: state.mani.opponent[index] }));
    }
    return [
      ...match(centerLayout(prima.centro), centerLayout(prossima.centro), card => card),
      ...match(covered(prima), covered(prossima), () => 'back'),
      ...match(handLayout(prima.mani.player), handLayout(prossima.mani.player), card => card),
    ];
  }

  function prepareCollection(prima, prossima, posto, sources, scopaCard = null) {
    const pile = piles[posto];
    const previousBacks = prima.raccolte[posto].length - prima.scope[posto].length;
    const cards = sources.map((from, index) => {
      const marker = from.card === scopaCard;
      const to = marker ? crosswise(pile, 0, prossima.scope[posto].length)
        : stackLayer(pile, Math.min(4, previousBacks + index));
      return { from, to, marker, delay: index * 36 };
    });
    const remaining = remainingLayout(prima, prossima);
    const arrival = flightTime + cards.at(-1).delay;
    const settles = remaining.some(({ from, to }) => from.x !== to.x || from.z !== to.z);
    return { posto, prima, cards, remaining, arrival, duration: arrival + (settles ? settleTime : 0) };
  }

  function preparaMossaAvversario(prima, prossima, from, raccolta) {
    const { carta, presa } = prossima.ultimaGiocata;
    const to = presa ? { x: 0, y: .026, z: -.217, rotation: 0 }
      : centerLayout(prossima.centro).find(({ card }) => card === carta);
    if (raccolta) {
      raccolta.cards.find(({ from }) => from.card === carta).from = { ...to, card: carta };
      raccolta.accelerabile = true;
    }
    // Durante la presentazione le carte bersaglio restano nelle posizioni originali.
    const posa = presa ? { ...prossima, centro: prima.centro } : prossima;
    return { prima, from, to, remaining: remainingLayout(prima, posa), raccolta, scoperta: false };
  }

  function posizioneMossaAvversario(elapsed) {
    const { from, to, scoperta } = mossaAvversario;
    const { carta, presa } = apertura.ultimaGiocata;
    const t = Math.min(1, elapsed / revealTime);
    const { x, y, z, rotation } = interpolate(from, to, ease(t));
    const roll = Math.PI / 2 * (1 - Math.abs(2 * t - 1));
    return { face: scoperta ? carta : 'back', x, z, rotation, roll,
      y: y + Math.sin(Math.PI * t) * .065, mark: !presa && t === 1 ? 'calata' : null };
  }

  function collectionLayout(elapsed) {
    const bersagli = raccoltaInCorso.accelerabile ? apertura.ultimaGiocata.presa : null;
    return raccoltaInCorso.cards.map(({ from, to, marker, delay }, index) => {
      const t = Math.max(0, Math.min(1, (elapsed - delay) / flightTime));
      let pose;
      if (raccoltaInCorso.rendezvous) {
        const meeting = { ...raccoltaInCorso.rendezvous, x: raccoltaInCorso.rendezvous.x + index * .008,
          y: .012 + index * .001, rotation: index * .035 };
        pose = t < .44 ? interpolate(from, meeting, ease(t / .44))
          : interpolate(meeting, to, ease((t - .44) / .56));
      } else {
        pose = interpolate(from, to, ease(t));
      }
      const { x, y, z, rotation } = pose;
      const mark = t === 1 ? null : bersagli?.includes(from.card) ? 'target' : ultimaCalata(from.card) ? 'calata' : null;
      return { face: t >= .84 && !marker ? 'back' : from.card, x, z, rotation, mark, y: y + Math.sin(Math.PI * t) * .056 };
    });
  }

  function schedule() {
    if (!renderer || frame !== null) return;
    frame = requestAnimationFrame(time => {
      frame = null;
      if (renderer) paint(time);
    });
  }

  function showLayout() {
    description.textContent = `${cardCount} carte scoperte al centro. Tre carte coperte davanti all’avversario e tre nella tua mano. Le tue prese sono a sinistra, quelle dell’avversario a destra.`;
    schedule();
  }

  function showOpening() {
    segnapunti.hidden = false;
    const ruolo = document.querySelector('#mazziere-attivo');
    ruolo.textContent = mazziere ? (mazziere === 'player' ? 'Mazziere: tu · Apre l’avversario' : 'Mazziere: avversario · Apri tu') : '';
    if (mossaAvversario) {
      const dorsi = descriviManoCoperta(apertura.mani.opponent.length);
      const giocata = mossaAvversario.scoperta ? `L’avversario scopre ${apertura.ultimaGiocata.carta.label}.`
        : 'L’avversario sta giocando.';
      description.textContent = `${giocata} ${dorsi} davanti all’avversario.`;
      showPlay();
      schedule();
      return;
    }
    dealStatus.hidden = apertura === undefined || Boolean(apertura?.conteggio);
    deckLabel.hidden = apertura?.tallone.length === 0;
    const dealer = mazziere === 'player' ? 'Distribuisci tu.' : 'Distribuisce l’avversario.';
    if (apertura === null) {
      dealStatus.textContent = 'Carte ritirate. Il mazziere rimescola.';
      description.textContent = 'Il centro e le due mani sono vuoti.';
    } else if (apertura === undefined) {
      description.textContent = 'Preparazione del tavolo.';
    } else {
      const { centro, mani, re, tallone, raccolte, scope } = apertura;
      dealStatus.textContent = re >= 3
        ? `${re} re al centro. Si ritirano le carte.`
        : `${dealer} ${tallone.length} carte nel mazzo.`;
      const dorsi = descriviManoCoperta(mani.opponent.length);
      const prese = raccolte.player.length || raccolte.opponent.length
        ? `Carte raccolte: tu ${raccolte.player.length}, avversario ${raccolte.opponent.length}.`
        : 'Le prese sono vuote.';
      const tus = scope.player.length;
      const avv = scope.opponent.length;
      const totaleScope = tus || avv ? ` Scope: tu ${tus}, avversario ${avv}.` : '';
      const visibleScope = raccoltaInCorso && !raccoltaInCorso.landed ? raccoltaInCorso.prima.scope : scope;
      for (const [posto, label] of Object.entries(pileLabels)) {
        const count = visibleScope[posto].length;
        const title = posto === 'player' ? 'Prese tue' : 'Prese avversario';
        const last = apertura.ultimaGiocata;
        const took = last?.posto === posto && last.presa?.length && (!raccoltaInCorso || raccoltaInCorso.landed);
        label.toggleAttribute('data-presa', Boolean(took));
        label.toggleAttribute('data-scopa', Boolean(took && last.scopa));
        const esitoPresa = took ? (last.scopa ? 'Scopa! ' : '') + (posto === 'player' ? 'Hai preso' : 'Prende l’avversario') : title;
        label.textContent = esitoPresa + (count ? ` · ${count} ${count === 1 ? 'scopa' : 'scope'}` : '');
      }
      description.textContent = `Al centro: ${centro.map(card => card.label).join(', ') || 'nessuna carta'}. ` +
        `Nella tua mano: ${mani.player.map(card => card.label).join(', ') || 'nessuna carta'}. ${dorsi} davanti all’avversario. ${prese}${totaleScope}`;
    }
    showPlay();
    mostraConteggio();
    schedule();
  }

  function descriviManoCoperta(count) {
    return ['Nessuna carta', 'Una carta coperta', 'Due carte coperte', 'Tre carte coperte'][count];
  }

  function mostraConteggio() {
    const esito = apertura?.conteggio;
    const finale = table.querySelector('.finale-scopa');
    finale.hidden = !esito || vincitore === null;
    riapriConto.hidden = !esito;
    if (!esito && conteggio.open) conteggio.close();
    esitoPartita.hidden = !esito;
    mazzoSuccessivo.hidden = !esito || vincitore !== null;
    deckLabel.textContent = !mazzoSuccessivo.hidden
      ? (totali.player === totali.opponent && totali.player >= traguardoScopa ? 'Distribuisci lo spareggio' : 'Distribuisci') : 'Mazzo';
    if (!mazzoSuccessivo.hidden) deckLabel.hidden = false;
    if (!esito) return;

    esitoPartita.textContent = vincitore === 'player' ? 'Hai vinto la partita · '+totali.player+' a '+totali.opponent
      : vincitore === 'opponent' ? 'Hai perso la partita · '+totali.player+' a '+totali.opponent
        : totali.player === totali.opponent && totali.player >= traguardoScopa
          ? totali.player+' pari · Si va allo spareggio.'
          : 'Smazzata '+storia.length+' conclusa';
    if (!finale.hidden) finale.querySelector('strong').textContent = esitoPartita.textContent;
    conteggio.querySelector('h2').textContent = esitoPartita.textContent;
    continua.textContent = vincitore ? 'Nuova partita' : totali.player === totali.opponent && totali.player >= traguardoScopa
      ? 'Inizia lo spareggio' : 'Inizia la smazzata successiva';
    const { player, opponent, punti, totale } = esito;
    const sequenza = Array.from({ length: Math.max(player.napola, opponent.napola) },
      (_, i) => ['Asso', '2', '3', '4', '5', '6', '7', 'Fante', 'Cavallo', 'Re'][i]).join(', ');
    const assegnazione = { player: '1 punto a te', opponent: '1 punto all’avversario' };
    const valori = {
      carte: [player.carte, opponent.carte, assegnazione[punti.carte] ?? 'Parità, 0 punti'],
      denari: [player.denari, opponent.denari, assegnazione[punti.denari] ?? 'Parità, 0 punti'],
      settebello: [player.settebello ? 'Sì' : 'No', opponent.settebello ? 'Sì' : 'No', assegnazione[punti.settebello]],
      partita: [totali.player, totali.opponent],
      napola: [player.napola, opponent.napola, sequenza ? sequenza+' di denari' : storia.at(-1)?.conNapola === false ? 'Regole precedenti' : 'Nessuna sequenza'],
      scope: [player.scope, opponent.scope],
      totale: [totale.player, totale.opponent],
    };
    for (const [voce, celle] of Object.entries(valori)) {
      const elementi = conteggio.querySelectorAll(`[data-voce="${voce}"] td`);
      celle.forEach((valore, indice) => { elementi[indice].textContent = valore; });
    }

    const [tu, avversario, esitoPrimiera] = conteggio.querySelectorAll('[data-voce="primiera"] td');
    mostraCartePrimiera(tu, player.primiera);
    mostraCartePrimiera(avversario, opponent.primiera);
    esitoPrimiera.textContent = assegnazione[punti.primiera] ??
      (player.primiera.totale === null ? 'Due incomplete, 0 punti' : 'Parità, 0 punti');
    if (!dialogo.open && !conteggio.open) conteggio.showModal();
  }

  function mostraCartePrimiera(cella, primiera) {
    cella.querySelector('span').textContent = primiera.totale ?? 'Incompleta';
    const miniature = primiera.carte.map((carta, indice) => {
      if (!carta) {
        const vuoto = document.createElement('div');
        vuoto.className = 'seme-mancante';
        vuoto.setAttribute('role', 'img');
        vuoto.setAttribute('aria-label', 'Nessuna carta di ' + semiPrimiera[indice]);
        vuoto.textContent = '–';
        return vuoto;
      }
      const miniatura = document.createElement('canvas');
      miniatura.width = ScopaCards.width;
      miniatura.height = ScopaCards.height;
      miniatura.dataset.card = carta.id;
      miniatura.setAttribute('role', 'img');
      miniatura.setAttribute('aria-label', carta.label);
      ScopaCards.drawFace(miniatura.getContext('2d'), carta);
      const indiceVisibile = document.createElement('span');
      indiceVisibile.className = 'indice-primiera';
      indiceVisibile.setAttribute('aria-hidden', 'true');
      indiceVisibile.textContent = carta.index;
      const cartaConIndice = document.createElement('div');
      cartaConIndice.append(miniatura, indiceVisibile);
      return cartaConIndice;
    });
    cella.querySelector('.carte-primiera').replaceChildren(...miniature);
  }

  function registraSmazzata({ raccolte, scope }, numero, { totale }) {
    const scheda = document.createElement('details');
    const titolo = document.createElement('summary');
    titolo.textContent = `Smazzata ${numero} · Tu ${totale.player}, avversario ${totale.opponent}`;
    const gruppi = document.createElement('div');
    gruppi.className = 'raccolte';
    for (const [posto, nome] of [['player', 'Tu'], ['opponent', 'Avversario']]) {
      const gruppo = document.createElement('section');
      gruppo.dataset.posto = posto;
      const intestazione = document.createElement('h3');
      intestazione.textContent = nome;
      const semi = document.createElement('dl');
      for (const seme of semiPrimiera) {
        const nomeSeme = document.createElement('dt');
        nomeSeme.textContent = seme[0].toUpperCase() + seme.slice(1);
        const lista = document.createElement('dd');
        const carte = raccolte[posto].filter(carta => carta.suit === seme).sort((a, b) => a.value - b.value);
        if (!carte.length) lista.textContent = 'Nessuna carta';
        for (const [indice, carta] of carte.entries()) {
          if (indice) lista.append(', ');
          const voce = document.createElement('span');
          voce.dataset.card = carta.id;
          voce.textContent = carta.label;
          if (scope[posto].includes(carta)) {
            voce.dataset.scopa = '';
            voce.append(' (scopa)');
          }
          lista.append(voce);
        }
        semi.append(nomeSeme, lista);
      }
      gruppo.append(intestazione, semi);
      gruppi.append(gruppo);
    }
    scheda.append(titolo, gruppi);
    elencoSmazzate.prepend(scheda);
  }

  function aggiungiTotale({ totale }) {
    totali.player += totale.player;
    totali.opponent += totale.opponent;
    aggiornaSegnapunti();
  }

  function aggiornaSegnapunti() {
    vincitore = vincitoreScopa(totali);
    totaleTu.textContent = totali.player;
    totaleAvversario.textContent = totali.opponent;
    registro.hidden = storia.length === 0;
    rivincita.hidden = vincitore === null;
  }

  function avvisaSalvataggio(messaggio) {
    statoSalvataggio.textContent = messaggio;
    statoSalvataggio.hidden = !messaggio;
  }

  function salvaPartita() {
    const erroreScrittura = 'Salvataggio non disponibile in questo browser.';
    revisioneVista++;
    migrazionePendente = false;
    const esito = salvataggio.salva(mazziere, apertura, storia, generatore, livello);
    if (esito === 'conflitto') ripristina(true);
    else if (esito === 'errore') {
      avvisaSalvataggio(erroreScrittura);
    } else if (esito === 'salvato' && statoSalvataggio.textContent === erroreScrittura) {
      avvisaSalvataggio('');
    }
  }

  function esegui(azione) {
    if (azioneInAttesa || !running || !renderer) return;
    const richiesta = azioneInAttesa = {};
    salvataggio.conBlocco(() => {
      if (azioneInAttesa !== richiesta) return;
      try {
        if (!aggiornaDaArchivio()) azione();
      } finally {
        azioneInAttesa = null;
        schedule();
      }
    });
  }

  function consolidaPosizione(animata = false) {
    if (apertura?.turno === null && !apertura.conteggio) avanzaSmazzata(animata);
    salvaPartita();
    showOpening();
  }

  function aggiornaAzioniCarte() {
    azioniCarte.hidden = !apertura || apertura.turno !== 'player' || apertura.re >= 3 || !!mossaAvversario || !!raccoltaInCorso;
    if (azioniCarte.hidden) return;
    azioniCarte.setAttribute('aria-label', scelta ? 'Carte da prendere' : 'Le tue carte');
    const carte = scelta ? apertura.centro.filter(carta => scelta.disponibili.has(carta) || scelta.bersagli.has(carta)) : apertura.mani.player;
    const pulsanti = carte.map(carta => {
      const pulsante = [...azioniCarte.children].find(el => el.dataset.carta === carta.id) ?? document.createElement('button');
      pulsante.type = 'button';
      pulsante.dataset.carta = carta.id;
      pulsante.textContent = carta.label;
      pulsante.setAttribute('aria-pressed', String(scelta ? scelta.bersagli.has(carta) : anteprima?.carta === carta));
      return pulsante;
    });
    if (pulsanti.length !== azioniCarte.children.length || pulsanti.some((el, i) => el !== azioniCarte.children[i])) {
      azioniCarte.replaceChildren(...pulsanti);
    }
  }

  azioniCarte.addEventListener('click', event => {
    const carta = catalog.get(event.target.dataset.carta);
    if (!carta || azioneInAttesa || aggiornaDaArchivio() || apertura?.turno !== 'player' || mossaAvversario || raccoltaInCorso) return;
    if (scelta) {
      if (scelta.disponibili.has(carta) || scelta.bersagli.has(carta)) scegliCarta(carta);
    } else if (apertura.mani.player.includes(carta)) {
      if (anteprima?.carta !== carta || !anteprima.touch) mostraAnteprima(carta, true);
      else {
        mostraAnteprima(null);
        proponiGiocata(carta, handLayout(apertura.mani.player).find(({ card }) => card === carta));
      }
    }
  });

  function showPlay() {
    pannelloPrese.hidden = !scelta;
    aggiornaAzioniCarte();
    playStatus.hidden = !apertura || apertura.re >= 3;
    dettaglio.hidden = dealStatus.hidden && playStatus.hidden;
    turnoSulPanno.hidden = playStatus.hidden || !apertura?.turno || !!apertura.conteggio || !!mossaAvversario || !!raccoltaInCorso;
    turnoSulPanno.textContent = scelta ? 'Scegli le carte da prendere'
      : apertura?.turno === 'player' ? 'Tocca a te · Scegli una carta' : 'Gioca l’avversario';
    document.querySelector('#annulla-presa').hidden = !scelta || turnoSulPanno.hidden;
    if (playStatus.hidden) return;
    if (anteprima && !scelta) {
      const { carta, presa, numero, touch } = anteprima;
      const valore = presa.map(c => c.index).join('+');
      const descrizione = numero > 1 ? 'Una delle '+numero+' prese: '+valore : numero ? 'Presa: '+valore : 'Calata senza presa';
      turnoSulPanno.textContent = descrizione + (touch ? (numero > 1 ? ' · Ritocca per scegliere' : ' · Ritocca per giocare') :
        numero > 1 ? ' · Clicca per scegliere' : '');
      playStatus.textContent = carta.label + '. ' + descrizione + (presa.length ? '. '+presa.map(c => c.label).join(', ') : '');
      return;
    }
    if (mossaAvversario && !mossaAvversario.scoperta) {
      playStatus.textContent = 'L’avversario gioca una carta.';
      return;
    }
    if (scelta) {
      const { carta, bersagli } = scelta;
      const somma = [...bersagli].reduce((totale, carta) => totale + carta.value, 0);
      turnoSulPanno.textContent = somma ? 'Scelto '+somma+' · Aggiungi '+(carta.value-somma) : 'Scegli una presa sopra il tavolo';
      const selezione = [...bersagli].map(card => card.label).join(', ');
      playStatus.textContent = `${carta.label}. ${selezione ? 'Scelte: ' + selezione + '. ' : ''}Clicca le carte con il bordo dorato. ` +
        'Clicca una carta scelta per toglierla o usa Annulla scelta.';
      return;
    }
    const { turno, ultimaGiocata } = apertura;
    let mossa = '';
    if (ultimaGiocata) {
      const { posto, carta, presa, scopa } = ultimaGiocata;
      const utente = posto === 'player';
      if (presa) {
        const bersagli = presa.map(card => card.label).join(', ');
        const azione = utente ? 'prendi' : 'l’avversario prende';
        mossa = `Con ${carta.label} ${azione} ${bersagli}. `;
        if (scopa) mossa += 'Scopa! ';
      } else {
        mossa = `${utente ? 'Lasci' : 'L’avversario lascia'} ${carta.label} in tavola. `;
        mossa += 'Calata senza presa. ';
      }
    }
    const { residueAssegnate, ultimoPostoConPresa } = apertura;
    const residui = residueAssegnate
      ? (ultimoPostoConPresa === 'player' ? 'Raccogli le carte rimaste. ' : 'L’avversario raccoglie le carte rimaste. ')
      : '';
    const indicazione = mossaAvversario ? '' : raccoltaInCorso ? (residui || 'Raccolta in corso.') : turno === 'player'
      ? 'Tocca a te. Clicca una carta o trascinala sul panno.'
      : turno === 'opponent' ? 'Tocca all’avversario.' : `${residui}Smazzata conclusa.`;
    playStatus.textContent = (mossa + indicazione).trim();
  }

  function ritiraCarte() {
    apertura = null;
    salvaPartita();
    showOpening();
  }

  function nuovaApertura() {
    apertura = {
      ...distribuisciApertura(mazziere, prossimoTiro),
      raccolte: { player: [], opponent: [] },
      scope: { player: [], opponent: [] },
      turno: mazziere === 'player' ? 'opponent' : 'player',
    };
    salvaPartita();
    suonaDistribuzione();
    showOpening();
  }

  function suonaDistribuzione() {
    for (let i = 0; i < 3; i++) audio.contatto(2, i * .045);
  }

  function avanzaSmazzata(animata = !reducedMotion.matches) {
    if (apertura.turno !== null || apertura.conteggio) return;
    if (apertura.tallone.length) {
      apertura = {
        ...apertura,
        ...distribuisciTre(apertura.tallone, mazziere),
        turno: mazziere === 'player' ? 'opponent' : 'player',
      };
      if (animata) suonaDistribuzione();
      return;
    }
    if (apertura.centro.length) {
      const prossima = assegnaResidue(apertura);
      if (animata) {
        raccoltaInCorso = prepareCollection(apertura, prossima, apertura.ultimoPostoConPresa,
          centerLayout(apertura.centro));
      }
      apertura = prossima;
      if (raccoltaInCorso) return;
    }
    apertura.conteggio = contaSmazzata(apertura.raccolte, apertura.scope);
    const mano = { conNapola: true, raccolte: apertura.raccolte, scope: apertura.scope };
    storia.push(mano);
    registraSmazzata(mano, storia.length, apertura.conteggio);
    aggiungiTotale(apertura.conteggio);
  }

  function iniziaPartita() {
    generatore = creaStatoMazzo();
    mazziere = prossimoTiro() < .5 ? 'player' : 'opponent';
    nuovaApertura();
  }

  function nomeLivello() {
    return livello.charAt(0).toUpperCase() + livello.slice(1);
  }

  function apriMenu(scegli) {
    mostraAnteprima(null);
    clearTimeout(timer);
    timer = null;
    if (conteggio.open) conteggio.close();
    configura.hidden = !scegli;
    configura.elements.livello.value = livello;
    riprendi.hidden = !mazziere;
    cambia.hidden = scegli;
    const stato = document.querySelector('#partita-salvata');
    stato.hidden = !mazziere;
    stato.textContent = scegli ? 'Inizia partita sostituirà la partita salvata.' :
      'Partita salvata · ' + nomeLivello();
    if (!dialogo.open) dialogo.showModal();
  }

  nuova.addEventListener('click', () => apriMenu(true));
  cambia.addEventListener('click', () => apriMenu(true));
  riprendi.addEventListener('click', () => {
    dialogo.close();
    if (apertura?.conteggio) mostraConteggio();
    schedule();
  });
  // Repeated native dismissals may produce a non-cancelable cancel event.
  dialogo.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    const dialog = event.currentTarget;
    if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
  });
  dialogo.addEventListener('cancel', event => {
    event.preventDefault();
    if (mazziere) riprendi.click();
  });
  configura.addEventListener('submit', event => {
    event.preventDefault();
    esegui(() => {
      livello = configura.elements.livello.value;
      document.querySelector('#livello-attivo').textContent = nomeLivello();
      dialogo.close();
      scartaTransitori();
      azzeraRegistro();
      if (mazziere && renderer) ricreaRenderer();
      iniziaPartita();
    });
  });

  function prossimoTiro() {
    return tiraMazzo(generatore);
  }

  for (const comando of comandiPartita) {
    function preparaComando() {
      revisioniComandi.set(comando, aggiornaDaArchivio() ? null : revisioneVista);
    }
    comando.addEventListener('pointerdown', preparaComando);
    comando.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') preparaComando();
    });
  }

  function comandoCorrente(event) {
    const comando = event.currentTarget;
    const revisione = revisioniComandi.get(comando);
    revisioniComandi.delete(comando);
    if (aggiornaDaArchivio()) return false;
    return revisione === undefined ? event.detail === 0 : revisione === revisioneVista;
  }

  table.querySelector('.finale-scopa button').addEventListener('click', () => rivincita.click());
  rivincita.addEventListener('click', event => {
    event.preventDefault();
    if (!comandoCorrente(event) || !renderer || vincitore === null) return;
    apriMenu(true);
  });

  continua.addEventListener('click', event => {
    if (!comandoCorrente(event) || !apertura?.conteggio) return;
    if (vincitore) apriMenu(true);
    else prossimaSmazzata();
  });

  function prossimaSmazzata() {
    esegui(() => {
      mazziere = mazziere === 'player' ? 'opponent' : 'player';
      nuovaApertura();
    });
  }

  mazzoSuccessivo.addEventListener('click', event => {
    if (!comandoCorrente(event) || !renderer || !apertura?.conteggio || vincitore !== null) return;
    prossimaSmazzata();
  });

  function gioca(posto, carta, bersagli, origine) {
    const prossima = risolviGiocata(apertura, posto, carta.id, Array.from(bersagli, bersaglio => bersaglio.id));
    if (!prossima) return;
    const { presa, scopa } = prossima.ultimaGiocata;
    let raccolta = null;
    if (presa && !reducedMotion.matches) {
      const sources = centerLayout(apertura.centro).filter(({ card }) => presa.includes(card));
      const rendezvous = { x: sources.reduce((sum, item) => sum + item.x, 0) / sources.length,
        z: sources.reduce((sum, item) => sum + item.z, 0) / sources.length };
      const played = { ...origine, card: carta };
      // In una scopa la carta giocata arriva per ultima e resta di traverso sopra le altre.
      if (scopa) sources.push(played);
      else sources.unshift(played);
      raccolta = prepareCollection(apertura, prossima, posto, sources, scopa ? carta : null);
      raccolta.rendezvous = rendezvous;
    }
    if (posto === 'opponent' && !reducedMotion.matches) {
      mossaAvversario = preparaMossaAvversario(apertura, prossima, origine, raccolta);
    } else {
      raccoltaInCorso = raccolta;
    }
    delete canvas.dataset.gesture;
    scelta = null;
    apertura = prossima;
    if (!mossaAvversario && !raccoltaInCorso) avanzaSmazzata();
    salvaPartita();
    if (!mossaAvversario && !raccolta) audio.contatto(1 + (presa?.length ?? 0));
    showOpening();
  }

  function proponiGiocata(carta, origine) {
    const opzioni = presePossibili(carta, apertura.centro);
    if (opzioni.length <= 1) {
      esegui(() => gioca('player', carta, opzioni[0] ?? [], origine));
      return;
    }
    scelta = { carta, opzioni, bersagli: new Set() };
    aggiornaScelta();
    pannelloPrese.scrollIntoView({ block: 'nearest' });
  }

  function aggiornaScelta() {
    const { opzioni, bersagli } = scelta;
    const selezionati = [...bersagli];
    const compatibili = opzioni.filter(gruppo => selezionati.every(card => gruppo.includes(card)));
    pannelloPrese.querySelector('h2').textContent = 'Con '+scelta.carta.label.toLowerCase()+', quale presa vuoi fare?';
    const corrente = scelta;
    const pulsanti = compatibili.map(gruppo => {
      const pulsante = document.createElement('button');
      pulsante.type = 'button';
      pulsante.textContent = 'Prendi '+gruppo.map(card => card.label.toLowerCase()).join(' + ');
      pulsante.addEventListener('click', () => esegui(() => {
        if (scelta !== corrente) return;
        const origine = handLayout(apertura.mani.player).find(({ card }) => card === corrente.carta);
        gioca('player', corrente.carta, gruppo, origine);
      }));
      return pulsante;
    });
    pannelloPrese.querySelector('div').replaceChildren(...pulsanti);
    scelta.pronta = compatibili.some(gruppo => gruppo.length === bersagli.size);
    scelta.disponibili = new Set(compatibili.flat().filter(card => !bersagli.has(card)));
    showPlay();
    schedule();
  }

  function scegliCarta(carta) {
    if (!scelta.bersagli.delete(carta)) scelta.bersagli.add(carta);
    aggiornaScelta();
    if (scelta.pronta) {
      const { carta: giocata, bersagli } = scelta;
      const origine = handLayout(apertura.mani.player).find(({ card }) => card === giocata);
      esegui(() => gioca('player', giocata, bersagli, origine));
    }
  }

  function giocaAvversario() {
    const { mani, centro, raccolte, scope, tallone, ultimoPostoConPresa } = apertura;
    const { indice, carta, bersagli } = scegliMossaAvversario({
      mano: mani.opponent, centro, raccolte, scope, ultimoPostoConPresa, mazziere,
      livello, totali, carteNelTallone: tallone.length, carteInManoAlGiocatore: mani.player.length,
    });
    gioca('opponent', carta, bersagli, oppositeLayout(mani.opponent.length)[indice]);
  }

  function puntoSulTavolo(event, y) {
    const rect = canvas.getBoundingClientRect();
    return scopaCamera.unproject((event.clientX - rect.left) * 100 / rect.width,
      (event.clientY - rect.top) * 100 / rect.height, y);
  }

  function cartaSottoIlPuntatore(event) {
    if (!renderer || preview || mossaAvversario || raccoltaInCorso ||
      apertura?.re >= 3 || apertura?.turno !== 'player') return;
    const mano = handLayout(apertura.mani.player).reverse();
    const carte = scelta
      ? centerLayout(apertura.centro).filter(({ card }) => scelta.disponibili.has(card) || scelta.bersagli.has(card))
      : mano;
    const margine = scelta ? markPadding : 0;
    return carte.find(carta => {
      const [x, z] = puntoSulTavolo(event, carta.y);
      const dx = x - carta.x;
      const dz = z - carta.z;
      const cos = Math.cos(carta.rotation);
      const sin = Math.sin(carta.rotation);
      return Math.abs(dx * cos + dz * sin) <= cardWidth / 2 + margine &&
        Math.abs(-dx * sin + dz * cos) <= cardLength / 2 + margine;
    });
  }

  function mostraAnteprima(carta, touch = false) {
    if ((anteprima?.carta ?? null) === carta && (!carta || anteprima.touch === touch)) return;
    const opzioni = carta ? presePossibili(carta, apertura.centro) : [];
    anteprima = carta ? { carta, presa: opzioni[0] ?? [], numero: opzioni.length, touch } : null;
    showPlay();
    schedule();
  }

  canvas.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'touch' && !gesto) mostraAnteprima(null);
  });

  function annullaGesto() {
    if (!gesto) return;
    const { pointerId } = gesto;
    gesto = null;
    delete canvas.dataset.gesture;
    if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
    schedule();
  }

  function rilasciaPressione(pointerId = pressione?.pointerId) {
    if (!pressione || pressione.pointerId !== pointerId) return;
    pressione = null;
    if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || gesto || azioneInAttesa || aggiornaDaArchivio()) return;
    if (mossaAvversario || raccoltaInCorso?.accelerabile) {
      if (!pressione) {
        pressione = { pointerId: event.pointerId, start: performance.now() };
        canvas.setPointerCapture(event.pointerId);
      }
      return;
    }
    const carta = cartaSottoIlPuntatore(event);
    if (!carta) { mostraAnteprima(null); return; }
    const [x, z] = puntoSulTavolo(event, .025);
    gesto = {
      ...carta, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      offsetX: carta.x - x, offsetZ: carta.z - z, moved: false,
    };
    canvas.setPointerCapture(event.pointerId);
    canvas.dataset.gesture = scelta ? 'target' : 'drag';
    schedule();
  });
  function spostaGesto(event) {
    if (!gesto.moved && Math.hypot(event.clientX - gesto.startX, event.clientY - gesto.startY) <= 5) return;
    gesto.moved = true;
    if (scelta) return;
    const [x, z] = puntoSulTavolo(event, .025);
    gesto.x = x + gesto.offsetX;
    gesto.z = z + gesto.offsetZ;
  }

  canvas.addEventListener('pointermove', event => {
    if (!gesto) {
      const sotto = cartaSottoIlPuntatore(event);
      if (event.pointerType !== 'touch') mostraAnteprima(!scelta && sotto ? sotto.card : null);
      if (sotto) canvas.dataset.gesture = scelta ? 'target' : 'ready';
      else delete canvas.dataset.gesture;
      return;
    }
    if (gesto.pointerId !== event.pointerId) return;
    spostaGesto(event);
    if (!scelta) schedule();
  });
  canvas.addEventListener('pointerup', event => {
    rilasciaPressione(event.pointerId);
    if (gesto?.pointerId !== event.pointerId || aggiornaDaArchivio()) return;
    spostaGesto(event);
    const { card, moved } = gesto;
    if (scelta) {
      const clic = !moved && cartaSottoIlPuntatore(event)?.card === card;
      annullaGesto();
      if (clic) scegliCarta(card);
      return;
    }
    const [x, z] = puntoSulTavolo(event);
    // I quattro angoli disegnati sul panno delimitano questo rettangolo.
    const valido = moved ? Math.abs(x) <= .432 && Math.abs(z) <= .214
      : cartaSottoIlPuntatore(event)?.card === card;
    const origine = { x: gesto.x, z: gesto.z, rotation: gesto.rotation, y: moved ? .025 : .015 };
    annullaGesto();
    if (valido && !moved && event.pointerType === 'touch' && !(anteprima?.touch && anteprima.carta === card)) {
      mostraAnteprima(card, true);
      return;
    }
    mostraAnteprima(null);
    if (valido) proponiGiocata(card, origine);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => {
      rilasciaPressione(event.pointerId);
      if (gesto?.pointerId === event.pointerId) annullaGesto();
    });
  }
  document.querySelector('#annulla-presa').addEventListener('click', annullaScelta);
  function annullaScelta() {
    annullaGesto();
    if (!scelta) return;
    scelta = null;
    delete canvas.dataset.gesture;
    showPlay();
    schedule();
  }

  canvas.addEventListener('contextmenu', event => {
    if (!scelta) return;
    event.preventDefault();
    annullaScelta();
  });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') { mostraAnteprima(null); annullaScelta(); }
  });

  function unavailable(message) {
    pannelloPrese.hidden = true;
    table.classList.remove('ready');
    status.textContent = message;
    status.hidden = false;
    turnoSulPanno.hidden = true;
    document.querySelector('#annulla-presa').hidden = true;
    table.querySelector('.finale-scopa').hidden = true;
    dettaglio.hidden = true;
    dealStatus.hidden = true;
    playStatus.hidden = true;
    if (conteggio.open) conteggio.close();
    riapriConto.hidden = true;
    azioniCarte.hidden = true;
    segnapunti.hidden = true;
    esitoPartita.hidden = true;
    mazzoSuccessivo.hidden = true;
    campanello.hidden = true;
    select.disabled = true;
  }

  function azzeraRegistro() {
    storia.length = 0;
    totali.player = totali.opponent = 0;
    elencoSmazzate.replaceChildren();
    aggiornaSegnapunti();
  }

  function scartaTransitori() {
    anteprima = null;
    revisioneVista++;
    azioneInAttesa = null;
    annullaGesto();
    rilasciaPressione();
    scelta = mossaAvversario = raccoltaInCorso = null;
    delete canvas.dataset.gesture;
    clearTimeout(timer);
    timer = null;
  }

  function ripristina(esterno = false) {
    const { dati, avviso } = salvataggio.carica();
    archivioLetto = true;
    scartaTransitori();
    azzeraRegistro();
    livello = dati?.livello ?? 'media';
    document.querySelector('#livello-attivo').textContent = nomeLivello();
    mazziere = dati?.mazziere;
    apertura = dati?.apertura;
    generatore = dati?.generatore;
    migrazionePendente = dati?.versione === 1;
    avvisaSalvataggio(avviso || (esterno && dati ? 'Partita aggiornata da un’altra scheda o pagina.' : ''));
    for (const mano of dati?.storia ?? []) {
      const conteggioMano = contaSmazzata(mano.raccolte, mano.scope, mano.conNapola);
      storia.push(mano);
      registraSmazzata(mano, storia.length, conteggioMano);
      aggiungiTotale(conteggioMano);
    }
    showOpening();
    if (esterno && (!mazziere || dialogo.open)) apriMenu(!mazziere);
  }

  function aggiornaDaArchivio() {
    if (preview || !renderer || !salvataggio.cambiato()) return false;
    ripristina(true);
    return true;
  }

  function ricreaRenderer() {
    renderer?.dispose();
    renderer = null;
    try {
      renderer = createScopaRenderer(gl, art);
    } catch (error) {
      console.error(error);
      unavailable('Il tavolo richiede WebGL.');
    }
  }

  function start() {
    if (!gl || renderer) return;
    ricreaRenderer();
    if (!renderer) return;
    observer.observe(canvas);
    table.classList.add('ready');
    status.hidden = true;
    if (preview) {
      select.parentElement.hidden = false;
      select.disabled = false;
      showLayout();
    } else {
      campanello.hidden = false;
      nuova.hidden = false;
      if (!archivioLetto) {
        ripristina();
        apriMenu(!mazziere);
      } else if (!aggiornaDaArchivio()) showOpening();
    }
  }

  function stop() {
    observer.disconnect();
    scartaTransitori();
    cancelAnimationFrame(frame);
    frame = null;
    renderer?.dispose();
    renderer = null;
  }

  if (preview) {
    select.addEventListener('change', () => {
      cardCount = Number(select.value);
      showLayout();
    });
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    stop();
    unavailable('Il tavolo è in attesa del ripristino di WebGL.');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    if (running) start();
  });
  window.addEventListener('pagehide', () => {
    running = false;
    stop();
    audio.chiudi();
  });
  window.addEventListener('pageshow', () => {
    running = true;
    if (gl && !gl.isContextLost()) start();
  });
  window.addEventListener('storage', event => {
    if (!preview && salvataggio.riguarda(event)) aggiornaDaArchivio();
  });

  if (!gl) unavailable('Il tavolo richiede WebGL.');
  running = true;
  start();
})();
