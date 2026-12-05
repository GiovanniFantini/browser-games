'use strict';

(() => {
  const { atlas, sprites, cards } = window.scalaTableArt;
  const canvas = document.querySelector('#table');
  const status = document.querySelector('.status');
  const options = new URLSearchParams(location.search);
  const view = options.get('vista');
  const example = ['esempio', 'mani', 'vuoto'].includes(view);
  const requestedSeed = options.get('seme');
  const validSeed = seed => Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff;
  const explicitSeed = /^\d{1,10}$/.test(requestedSeed) && validSeed(Number(requestedSeed))
    ? Number(requestedSeed) : null;
  const saveKey = 'scala-40:leggio:' + (explicitSeed ?? 'corrente');
  const backupKey = saveKey + ':copia';
  const saved = example ? null : readRack();
  const hasSave = Boolean(saved?.round || saved?.order);
  let entered = example;
  let difficulty = ['facile','media','difficile'].includes(saved?.difficulty) ? saved.difficulty : 'media';
  const lobby = document.querySelector('#lobby');
  const selectLevel = document.querySelector('#configura-partita');
  const resumePanel = document.querySelector('#partita-salvata');
  const cancel = document.querySelector('#annulla-partita');
  const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
  let seed = example ? null : explicitSeed ?? saved?.seed ?? randomSeed();
  let round = example ? null : saved?.round ?? ScalaDeal.begin(seed);
  let hand = round?.hands[0];
  const opening = [];
  let rackCards = hand;
  const selected = new Set();
  const rack = { left: 166, right: 1200, top: 506, bottom: 658, y: 519, pitch: 69, w: 72, h: 103 };
  const stockArea = { x: 259, y: 335, w: 57, h: 84 };
  const discardArea = { x: 341, y: 333, w: 57, h: 82 };
  const lift = 12;
  const settleMs = 140;
  const hint = document.querySelector('.hand-hint');
  const turnHint = document.querySelector('.turn-hint');
  const meldCheck = document.querySelector('.meld-check');
  const meldCaption = meldCheck.querySelector('.meld-caption');
  const meldChoices = meldCheck.querySelector('.meld-choices');
  const meldJokers = document.querySelector('.meld-jokers');
  const attachmentTargets = document.querySelector('.attachment-targets');
  const openingZone = document.querySelector('.opening-zone');
  const openingGames = openingZone.querySelector('.opening-games');
  const openingSeal = openingZone.querySelector('.opening-seal');
  const openingTotal = openingZone.querySelector('.opening-total');
  const feedback = document.querySelector('#hand-feedback');
  const sceneLabels = [...document.querySelectorAll('.sample, .seat, .pile')];
  const seatLabels = [...document.querySelectorAll('.seat')];
  const seatNames = ['Sud', ...seatLabels.map(label => label.textContent)];
  const sceneTitle = document.querySelector('#scene-title');
  const matchScore = document.querySelector('.match-score');
  const scoreBook = matchScore.closest('details');
  const rackLabel = document.querySelector('.rack');
  const scorecard = document.querySelector('.scorecard');
  const scoreTitle = document.querySelector('#score-title');
  const sound = document.querySelector('.table-sound');
  const nextDeal = scorecard.querySelector('[data-action="next"]');
  const rematch = scorecard.querySelector('[data-action="rematch"]');
  const suitNames = { '♣': 'fiori', '♦': 'quadri', '♥': 'cuori', '♠': 'picche' };
  const name = card => card.suit ? card.rank + ' di ' + suitNames[card.suit] : 'jolly';
  let pointer;
  let settling;
  let transfer;
  let pendingCollection;
  let pendingDeclaration;
  let preview;
  let replacement;
  let handTargets = [];
  const reuseHint = 'Riusa il jolly in un altro gioco oppure selezionalo con almeno due carte per calarne uno nuovo. Puoi cliccare Annulla scelta.';
  const showHands = view !== 'vuoto';
  const measuring = options.get('misura') === '1';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const seats = [
    { x: 291, y: 170, angle: .19 },
    { x: 683, y: 133, angle: 0 },
    { x: 1075, y: 170, angle: -.19 },
  ];
  const width = 1366;
  const height = 690;
  const vertices = new Float32Array(160 * 6 * 4);
  const triangles = [0, 1, 2, 0, 2, 3];
  let written = 0;
  let gl;
  let resources;
  let animation = 0;
  let opponentTimer;
  let opponentTurn;
  let opponentAction;
  let opponentPress;
  let sample;
  let audio;
  let muted = false;
  const meldLayouts = new Map();

  if (!example) {
    sound.hidden = false;
    try { muted = sessionStorage.getItem('scala-40:audio') === 'off'; } catch {}
    updateSound();
    sound.addEventListener('click', event => {
      event.preventDefault();
      muted = !muted;
      try { sessionStorage.setItem('scala-40:audio', muted ? 'off' : 'on'); } catch {}
      updateSound();
      if (!muted) enableAudio();
    });
    document.addEventListener('pointerdown', enableAudio);
  }

  function updateSound() {
    sound.textContent = muted ? 'Audio spento' : 'Audio acceso';
    sound.setAttribute('aria-label', muted ? 'Riattiva l’audio del tavolo' : 'Silenzia il tavolo');
  }

  function enableAudio() {
    if (muted || !window.AudioContext) return;
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  }

  function cardSound() {
    if (muted || audio?.state !== 'running') return;
    const now = audio.currentTime;
    const tap = audio.createOscillator();
    const volume = audio.createGain();
    tap.type = 'triangle';
    tap.frequency.setValueAtTime(190, now);
    tap.frequency.exponentialRampToValueAtTime(65, now + .045);
    volume.gain.setValueAtTime(.055, now);
    volume.gain.exponentialRampToValueAtTime(.001, now + .06);
    tap.connect(volume).connect(audio.destination);
    tap.onended = () => { tap.disconnect(); volume.disconnect(); };
    tap.start(now);
    tap.stop(now + .06);
  }

  function readRack() {
    let unreadable = false;
    for (const key of [saveKey, backupKey]) {
      try {
        const raw = sessionStorage.getItem(key);
        if (raw === null) continue;
        const state = JSON.parse(raw);
        if (validSeed(state?.seed) && (explicitSeed === null || state.seed === explicitSeed)) {
          const notice = key === backupKey ? 'Ripristinata la copia del turno.' : undefined;
          if (state.version === 1 && Array.isArray(state.order)) return { ...state, notice };
          if (state.version === 2 || state.version === 3) {
            const round = ScalaDeal.restore(state);
            if (round) return { seed: state.seed, round, notice, difficulty: state.difficulty };
          }
        }
      } catch {
        // Continue with the recovery copy if a save cannot be read.
      }
      unreadable = true;
    }
    return unreadable ? { notice: 'Salvataggio illeggibile. Distribuzione ripristinata.' } : null;
  }

  function restoreRack() {
    if (!saved?.order) return;
    const cardsById = new Map(hand.map(card => [card.id, card]));
    if (saved.order.length === hand.length && new Set(saved.order).size === hand.length &&
        saved.order.every(id => cardsById.has(id))) {
      hand.splice(0, hand.length, ...saved.order.map(id => cardsById.get(id)));
    }
  }

  function writeRack(full = false) {
    try {
      const state = full || round.match || saved?.round || round.phase !== 'draw' || round.completed.length ? ScalaDeal.save(round, seed)
        : { version: 1, seed, order: hand.map(card => card.id) };
      const json = JSON.stringify({ ...state, difficulty });
      if (state.version >= 2) sessionStorage.setItem(backupKey, json);
      sessionStorage.setItem(saveKey, json);
      return true;
    } catch {
      return false;
    }
  }

  function describeHand() {
    const top = round.discard.at(-1);
    const rackDescription = round.active.includes(0)
      ? 'Sul tuo leggio: ' + (rackCards.map(name).join(', ') || 'nessuna carta') + '.'
      : 'Segui la partita come spettatore.';
    document.querySelector('#scene-description').textContent =
      `Tallone: ${round.stock.length} carte. Pozzo: ${top ? name(top) : 'vuoto'}. ` +
      rackDescription + visibleMelds().filter((meld, i) => meld.joker && i !== replacement?.meld)
        .map(meld => ` Jolly sul panno: ${name(meld.joker)}.`).join('');
  }

  function updateScorecard() {
    if (round.phase !== 'closed' || opponentAction || transfer) {
      scoreBook.hidden = false;
      scorecard.hidden = true;
      return;
    }
    if (!scorecard.hidden) return;
    const result = ScalaDeal.result(round);
    const place = result.places[0];
    scoreTitle.textContent = result.winner === null ? (place > 1 ? `Sei fuori gara · ${place}° posto` : `${seatNames[round.seat]} ha chiuso la smazzata`)
      : result.winner === 0 ? 'Hai vinto la partita' : `Hai perso la partita · Vince ${seatNames[result.winner]}`;
    const placement = place > 1 ? ` Ti sei piazzato al ${place}° posto.` : '';
    scorecard.querySelector('.score-summary').textContent =
      (result.winner !== null && result.winner !== round.seat
        ? `${seatNames[round.seat]} ha chiuso la smazzata. ` : '') +
      (result.penalties[0] == null ? '' : `In questa smazzata prendi ${result.penalties[0]} punti. `) +
      `Il tuo totale è ${result.scores[0]}. Si esce a ${ScalaDeal.eliminationLimit} punti.` + placement;
    const table = scorecard.querySelector('tbody');
    table.replaceChildren();
    for (const [seat, label] of seatNames.entries()) {
      const row = table.insertRow();
      const player = document.createElement('th');
      player.scope = 'row';
      player.textContent = seat === 0 ? 'Sud (tu)' : label;
      row.append(player);
      const residue = row.insertCell();
      if (round.hands[seat].length) {
        const cards = document.createElement('div');
        cards.className = 'score-cards';
        for (const card of round.hands[seat]) {
          const chip = document.createElement('span');
          chip.className = 'score-card';
          chip.textContent = card.suit ? card.rank + card.suit : 'Jolly';
          chip.title = `${name(card)}, ${ScalaDeal.penalty(card)} punti`;
          chip.toggleAttribute('data-red', card.suit === '♥' || card.suit === '♦');
          cards.append(chip);
        }
        residue.append(cards);
      } else {
        residue.textContent = round.active.includes(seat) ? 'Nessuna' : '–';
      }
      row.insertCell().textContent = result.penalties[seat] ?? '–';
      row.insertCell().textContent = result.scores[seat] ?? '–';
      row.insertCell().textContent = result.places[seat] ? `${result.places[seat]}° posto`
        : result.active.includes(seat) ? 'In gioco' : 'Fuori';
    }
    nextDeal.hidden = result.winner !== null;
    nextDeal.textContent = result.active.includes(0) ? 'Distribuisci' : 'Segui il finale';
    rematch.hidden = result.winner === null && result.active.includes(0);
    scoreBook.open = false;
    scoreBook.hidden = true;
    scorecard.hidden = false;
    scoreTitle.focus({ preventScroll: true });
  }

  function changeDeal(continuing) {
    if (!continuing) seed = explicitSeed ?? randomSeed();
    const next = continuing ? ScalaDeal.nextRound(round) : ScalaDeal.begin(seed);
    if (!next) return;
    clearTimeout(opponentTimer);
    opponentTimer = opponentTurn = opponentAction = undefined;
    round = next;
    hand = round.hands[0];
    opponentPress = undefined;
    opening.length = 0;
    meldLayouts.clear();
    refreshRackCards();
    const notice = writeRack(true) ? undefined : 'Il browser non può salvare la distribuzione.';
    describeHand();
    showMeldJokers();
    updateOpening();
    updateTurn(notice);
    updateHand();
    sceneTitle.focus({ preventScroll: true });
    scheduleOpponent();
  }

  nextDeal.addEventListener('click', event => {
    event.preventDefault();
    if (!scorecard.hidden && !nextDeal.hidden) changeDeal(true);
  });
  rematch.addEventListener('click', event => {
    event.preventDefault();
    if (!scorecard.hidden && !rematch.hidden) showLobby(false);
  });

  function cardX(index) {
    return (width - rack.w - rack.pitch * (rackCards.length - 1)) / 2 + rack.pitch * index;
  }

  function slots(held) {
    const centers = rackCards.flatMap((card, index) => held.has(card.id) ? [] : [cardX(index) + rack.w / 2]);
    if (!centers.length) return [width / 2];
    return [centers[0] - rack.pitch / 2, ...centers.slice(1).map((center, i) => (centers[i] + center) / 2),
      centers.at(-1) + rack.pitch / 2];
  }

  function nearestSlot(positions, x) {
    return positions.reduce((best, position, index) =>
      Math.abs(position - x) < Math.abs(positions[best] - x) ? index : best, 0);
  }

  function dropIndex(point, positions) {
    if (point.x < rack.left || point.x > rack.right || point.y < rack.top || point.y > rack.bottom) return -1;
    return nearestSlot(positions, point.x);
  }

  function moveCards(held, index) {
    preview = undefined;
    const moving = rackCards.filter(card => held.has(card.id));
    const order = rackCards.filter(card => !held.has(card.id));
    order.splice(index, 0, ...moving);
    selected.clear();
    const changed = order.some((card, i) => card !== rackCards[i]);
    const visible = new Set(rackCards);
    let next = 0;
    hand.splice(0, hand.length, ...hand.map(card => visible.has(card) ? order[next++] : card));
    refreshRackCards();
    if (!motion.matches) settling = { held, start: performance.now() };
    let message = changed ? (moving.length === 1 ? 'Carta spostata.' : `${moving.length} carte spostate insieme.`)
      : 'Ordine del leggio invariato.';
    if (changed) {
      describeHand();
      if (!writeRack()) {
        message += ' Il browser non può conservare il leggio alla ricarica.';
      }
    }
    updateHand(message);
  }

  function updateHand(message) {
    hint.hidden = round.seat !== 0 || round.phase === 'closed' || (!selected.size && !replacement);
    updateCancel();
    updateOpening();
    showHandAttachments();
    hint.textContent = handTargets.length ? 'Clicca il gioco o trascinaci la carta. Se ci sono più posizioni, scegli un segno dorato.'
      : replacement ? 'Seleziona le carte per riusare il jolly. Clicca Annulla scelta per riprendere le carte.'
      : selected.size
      ? `${selected.size === 1 ? '1 carta scelta' : selected.size + ' carte scelte'}. Trascina la presa o clicca un segno dorato per inserirla.`
      : '';
    if (message) feedback.textContent = message;
    updateMeldCheck();
    redraw();
  }

  function updateCancel() {
    document.querySelector('#annulla-scelta').hidden = round.seat !== 0 || round.phase === 'closed' ||
      !(selected.size || pendingCollection || pendingDeclaration || preview || opening.length || replacement);
  }

  function updateTurn(message) {
    updateCancel();
    const { number, scores } = ScalaDeal.standings(round);
    sceneTitle.textContent = `Smazzata ${number} · Mazziere ${seatNames[round.dealer]}`;
    matchScore.textContent = scores.flatMap((score, seat) => score === null ? [] : [`${seatNames[seat]} ${score}`]).join(' · ');
    rackLabel.textContent = round.active.includes(0) ? 'Il tuo leggio' : 'Segui la partita';
    const count = document.querySelector('.pile-count');
    count.textContent = round.stock.length === 1 ? '1 carta' : `${round.stock.length} carte`;
    count.hidden = false;
    hint.hidden = round.seat !== 0 || round.phase === 'closed' || (!selected.size && !replacement);
    seatLabels.forEach((label, index) => {
      label.toggleAttribute('data-turn', (opponentAction || round.phase !== 'closed') && round.seat === index + 1);
      label.toggleAttribute('data-out', !round.active.includes(index + 1));
    });
    rackLabel.toggleAttribute('data-active',round.seat===0 && round.phase!=='closed' && !opponentAction);
    updateScorecard();
    const top = round.discard.at(-1);
    const declarer = round.phase === 'draw'
      ? round.active[(round.active.indexOf(round.seat) + round.active.length - 1) % round.active.length] : round.seat;
    const declared = round.declaration && top ? ` ${declarer === 0 ? 'Hai dichiarato' : seatNames[declarer] + ' ha dichiarato'} l’altra copia di ${name(top)}.` : '';
    if (opponentAction) {
      turnHint.textContent = message + declared + ' Tieni premuto sul tavolo per accelerare.';
      return;
    }
    if (round.seat !== 0 && round.phase !== 'closed') {
      const seat = seatLabels[round.seat - 1].textContent;
      const empty = !round.stock.length ? ' Il tallone è vuoto.' : '';
      turnHint.textContent = `${message ? message + ' ' : ''}Tocca a ${seat}.${empty}${declared}`;
      return;
    }
    turnHint.textContent = message || (replacement && reuseHint) || {
      draw: !round.stock.length
        ? (round.opened[0] && top ? 'Il tallone è vuoto. Puoi usare la carta del pozzo in un gioco sul panno.'
          : 'Il tallone è vuoto. Non ci sono carte da pescare.')
        : round.opened[0]
        ? 'Pesca dal tallone o usa la carta del pozzo in un gioco sul panno.'
        : 'Tocca a te. Pesca dal tallone.',
      discard: round.opened[0] ? 'Tocca a te · Attacca una carta o scegli lo scarto e clicca il pozzo.'
        : 'Tocca a te · Prepara l’apertura da 40 oppure scegli una carta e clicca il pozzo per scartare.',
      done: 'Turno concluso.' + declared,
      closed: 'Smazzata chiusa.' + declared,
    }[round.phase];
  }

  function confirmed(card, sprite, from, to, destination, message) {
    finishMove([{ card, sprite, from, to }], destination, message);
  }

  function finishMove(cards, destination, message) {
    selected.clear();
    settling = pendingCollection = pendingDeclaration = preview = replacement = undefined;
    if (!motion.matches) transfer = { cards, destination, start: performance.now() };
    else cardSound();
    refreshRackCards();
    if (!writeRack()) message += ' Il browser non può salvare il turno.';
    describeHand();
    showMeldJokers();
    updateOpening();
    updateTurn(message);
    updateHand();
    scheduleOpponent();
  }

  function scheduleOpponent(delay = 450) {
    if (!resources || !round || opponentTimer !== undefined || round.seat === 0 || round.phase === 'closed') return;
    opponentTimer = setTimeout(playOpponent, delay);
  }

  function playOpponent() {
    opponentTimer = undefined;
    if (!resources || gl.isContextLost()) return;
    opponentTurn ??= ScalaOpponents.turn(round, difficulty);
    const seat = round.seat;
    const label = seatLabels[seat - 1].textContent;
    const handBefore = round.hands[seat].slice();
    const meldsBefore = round.melds.map(meld => ({ ...meld, cards: meld.cards.slice() }));
    const step = opponentTurn.next();
    if (step.done) {
      opponentTurn = undefined;
      if (step.value?.blocked) updateTurn(`${label} non ha mosse legali.`);
      return;
    }
    const action = step.value;
    const saved = writeRack();
    const notice = saved ? '' : ' Il browser non può salvare il turno.';
    const fromHand = card => opponentCardArea(seat, handBefore.indexOf(card), handBefore.length);
    const back = card => 'back' + card.pack;
    if (action.type === 'draw') {
      const { card } = action;
      const count = round.hands[seat].length;
      presentOpponent(`${label} ha pescato dal tallone.${notice}`, 530, 360, [
        { card, from: stockCardArea, to: opponentCardArea(seat, count - 1, count), sprite: back(card) },
      ], { handBefore });
    } else if (action.type === 'collect') {
      const { card } = action;
      const { x, y } = seats[seat - 1];
      const pickup = { x: x - 24, y: y + 49, w: 48, h: 69 };
      const cards = [card, ...handBefore.filter(entry => !round.hands[seat].includes(entry))];
      const lay = () => {
        const moves = opponentMeldMoves(cards, entry => entry === card ? pickup : fromHand(entry), card);
        presentOpponent(`${label} ha raccolto dal pozzo e ha calato la carta sul panno.${notice}`, 640, 420, moves,
          { meldsBefore, handBefore });
      };
      presentOpponent(`${label} raccoglie dal pozzo.${notice}`, 510, 340, [
        { card, from: { ...discardCardArea, angle: -.05 }, to: pickup, sprite: face(card) },
      ], { meldsBefore, handBefore, next: lay, keepCard: true });
    } else if (action.type === 'replace') {
      const prior = layoutMelds(meldsBefore);
      const oldJoker = meldCardArea(action.source, action.index, prior);
      const origin = card => card === action.joker ? oldJoker : fromHand(card);
      const moves = opponentMeldMoves([...action.cards, action.joker], origin, action.joker);
      presentOpponent(`${label} sostituisce e riusa il jolly.${notice}`, 640, 420, moves, { meldsBefore, handBefore });
    } else if (action.type === 'discard') {
      const { card } = action;
      const message = `${label} ha scartato ${name(card)}.`;
      presentOpponent(`${label} scarta nel pozzo.${notice}`, 620, 380, [
        { card, from: fromHand(card), to: { ...discardCardArea, angle: -.05 }, sprite: back(card), reveal: true },
      ], { handBefore, next: () => finishOpponent(message + notice) });
    } else {
      const message = action.points ? `${label} ha aperto con ${action.points} punti.`
        : action.type === 'attach' ? `${label} attacca una carta a un gioco.` : `${label} cala un gioco sul panno.`;
      presentOpponent(message + notice, 640, 420, opponentMeldMoves(action.cards, fromHand), { meldsBefore, handBefore });
    }
  }

  function opponentMeldMoves(cards, origin, exposed) {
    const moving = new Set(cards);
    const layout = layoutMelds(round.melds);
    return round.melds.flatMap((meld, i) => meld.cards.flatMap((card, j) => moving.has(card) ? [{
      card, from: origin(card), to: meldCardArea(i, j, layout),
      sprite: card === exposed ? face(card) : 'back' + card.pack, reveal: card !== exposed,
    }] : []));
  }

  function presentOpponent(message, duration, travel, moves, extra = {}) {
    opponentAction = { elapsed: 0, previous: performance.now(), duration, travel, moves, ...extra };
    if (motion.matches) cardSound();
    describeHand();
    showMeldJokers();
    updateTurn(message);
    redraw();
  }

  function finishOpponent(message) {
    opponentTurn = undefined;
    if (ScalaDeal.advanceTurn(round) && !writeRack()) message += ' Il browser non può salvare il turno.';
    if (round.phase === 'closed') message += ' Smazzata chiusa.';
    else if (round.seat === 0) message += ' Tocca a te.';
    describeHand();
    showMeldJokers();
    updateOpening();
    updateTurn(message);
    updateHand();
    scheduleOpponent();
  }

  const inside = (point, { x, y, w, h }) =>
    point.x >= x && point.x <= x + w && point.y >= y && point.y <= y + h;
  const handArea = index => ({ x: cardX(index), y: rack.y, w: rack.w, h: rack.h });
  const discardCardArea = { x: 343, y: 335, w: 53, h: 78 };
  const stockCardArea = { x: 263, y: 335, w: 53, h: 78 };

  const visibleMelds = () => opponentAction?.meldsBefore && (opponentInFlight() || opponentAction.keepCard)
    ? opponentAction.meldsBefore : round.melds;

  function layoutMelds(melds = visibleMelds()) {
    const lengths = melds.map(meld => meld.cards.length);
    const bottom = round.opened[0] ? 429 : 300;
    const key = bottom + ':' + lengths.join(',');
    const cached = meldLayouts.get(key);
    if (cached) return cached;

    let scale = 1;
    for (;;) {
      let x = 435;
      let y = 216;
      const rows = lengths.map(length => {
        // Leave room for the East nameplate on the first row.
        const right = y === 216 ? 1030 : 1165;
        if (x + (49 * (length - 1) + 47) * scale > right) {
          x = 435;
          y += 75 * scale;
        }
        const origin = { x, y };
        x += 49 * length * scale + 28;
        return origin;
      });
      if (y + 67 * scale <= bottom) {
        const layout = { rows, scale };
        if (meldLayouts.size === 2) meldLayouts.delete(meldLayouts.keys().next().value);
        meldLayouts.set(key, layout);
        return layout;
      }
      scale *= 0.9;
    }
  }

  function meldCardArea(meld, index, { rows, scale } = layoutMelds()) {
    const { x, y } = rows[meld];
    return { x: x + 49 * index * scale, y, w: 47 * scale, h: 67 * scale };
  }

  function showMeldJokers() {
    const melds = visibleMelds();
    const layout = layoutMelds(melds);
    meldJokers.replaceChildren(...melds.flatMap((meld, index) => {
      if (!meld.joker || index === replacement?.meld) return [];
      const jokerIndex = meld.cards.findIndex(card => card.rank === 'JOKER');
      if (isFlying(meld.cards[jokerIndex])) return [];
      const area = meldCardArea(index, jokerIndex, layout);
      const label = document.createElement('span');
      label.textContent = meld.joker.rank + meld.joker.suit;
      const { scale } = layout;
      label.style.fontSize = `clamp(${.5 * scale}rem, ${.87 * scale}cqw, ${.95 * scale}rem)`;
      label.style.left = `${100 * (area.x + area.w / 2) / width}%`;
      label.style.top = `${100 * (area.y + area.h - 10) / height}%`;
      return [label];
    }));
  }

  function canCheck(count) {
    if (replacement) return count >= 3;
    return round.phase === 'discard' && count >= 3 || !ScalaDeal.collectionIssue(round) && count >= 2;
  }

  const canPrepareOpening = () => round.seat === 0 && round.phase === 'discard' && !round.opened[0];
  const draftPitch = 43;
  const draftArea = (game, index = 0) => {
    const x = opening.slice(0, game).reduce((left, { ids }) => left + draftPitch * ids.length + 17, 443);
    return { x: x + draftPitch * index, y: 339, w: 40, h: 60 };
  };
  const openingLeft = x => `${100 * (x / width - .315) / .56}%`;
  const opponentInFlight = () => opponentAction && opponentAction.elapsed < opponentAction.travel && !motion.matches;
  const isFlying = card => transfer?.cards.some(move => move.card === card) ||
    (opponentInFlight() && opponentAction.moves.some(move => move.card === card));

  function refreshRackCards() {
    if (replacement) {
      rackCards = hand.map(card => card === replacement.card ? replacement.joker : card);
      return;
    }
    const reserved = new Set(opening.flatMap(game => game.ids));
    rackCards = reserved.size ? hand.filter(card => !reserved.has(card.id)) : hand;
  }

  function updateOpening() {
    openingZone.hidden = !canPrepareOpening() || (!opening.length && selected.size < 3);
    if (openingZone.hidden) return;
    const total = ScalaDeal.openingPoints(opening.map(game => game.meld));
    const minimum = ScalaDeal.openingMinimum;
    openingSeal.dataset.ready = String(total >= minimum);
    openingTotal.textContent = total >= minimum
      ? `${total} / ${minimum} punti · Clicca «Apri»`
      : `${total} / ${minimum} punti · ${total === minimum - 1 ? 'Manca 1 punto' : `Mancano ${minimum - total}`}`;
    openingGames.replaceChildren(...opening.map(({ meld }, i) => {
      const area = draftArea(i);
      const label = document.createElement('span');
      label.className = 'opening-game';
      label.style.left = openingLeft(area.x + (draftPitch * (meld.cards.length - 1) + area.w) / 2);
      label.textContent = `${ScalaDeal.meldPoints(meld)} punti`;
      if (meld.joker) {
        const joker = document.createElement('span');
        const spot = draftArea(i, meld.cards.findIndex(card => card.rank === 'JOKER'));
        joker.className = 'opening-joker';
        joker.style.left = openingLeft(spot.x + spot.w / 2);
        joker.textContent = meld.joker.rank + meld.joker.suit;
        return [label, joker];
      }
      return [label];
    }).flat());
  }

  function prepareOpening() {
    if (!canPrepareOpening()) return;
    const reserve = ScalaDeal.openingReserve(round);
    if (rackCards.length - preview.ids.length < reserve) {
      updateTurn(reserve === 2 ? 'Nel primo giro conserva almeno due carte per poter scartare.'
        : 'Conserva almeno una carta per lo scarto.');
      return;
    }
    preview.prepared = true;
    opening.push(preview);
    selected.clear();
    refreshRackCards();
    describeHand();
    updateOpening();
    updateTurn('Clicca un gioco per riprenderlo. Premi Esc per riprenderli tutti.');
  }

  function takeBack(game) {
    opening.splice(game, 1);
    preview = undefined;
    selected.clear();
    refreshRackCards();
    describeHand();
    updateOpening();
    updateTurn('Combinazione riportata sul leggio.');
    updateHand();
  }

  function confirmOpening() {
    const total = ScalaDeal.openingPoints(opening.map(game => game.meld));
    const first = round.melds.length;
    if (!ScalaDeal.open(round, opening)) {
      updateTurn(`Per aprire servono almeno ${ScalaDeal.openingMinimum} punti.`);
      return;
    }
    const moves = round.melds.slice(first).flatMap((meld, i) => meld.cards.map((card, index) => {
      const from = draftArea(i, opening[i].meld.cards.indexOf(card));
      return { card, sprite: face(card), from, to: meldCardArea(first + i, index) };
    }));
    opening.length = 0;
    finishMove(moves, 'meld', `Hai aperto con ${total} punti. Puoi attaccare ai giochi o scartare.`);
  }

  function draftGameAt(point) {
    return opening.findIndex(({ meld }, index) => {
      const area = draftArea(index);
      return inside(point, { ...area, w: area.w + draftPitch * (meld.cards.length - 1), h: area.h + 22 });
    });
  }

  function inMeldCheck(point) {
    return !meldCheck.hidden && insideElement(point, meldCheck);
  }

  function insideElement(point, element) {
    const table = canvas.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return inside(point, { x: (rect.left - table.left) * width / table.width,
      y: (rect.top - table.top) * height / table.height, w: rect.width * width / table.width,
      h: rect.height * height / table.height });
  }

  function updateMeldCheck() {
    meldCheck.hidden = !preview && !canCheck((pointer?.held ?? selected).size);
    meldChoices.replaceChildren();
    if (meldCheck.hidden) return;
    if (!preview) {
      meldCaption.textContent = round.phase === 'draw'
        ? 'Trascina qui le carte da unire alla cima del pozzo, oppure clicca qui dopo averle selezionate.'
        : replacement ? 'Porta qui il jolly recuperato con almeno due carte, oppure selezionali e clicca qui.'
          : canPrepareOpening() ? 'Trascina qui le carte scelte oppure clicca sul panno per preparare un gioco.'
          : 'Trascina qui le carte per calare un gioco, oppure clicca qui dopo averle selezionate.';
      return;
    }
    const { meld, options, top, joker } = preview;
    if (!options.length) {
      meldCaption.textContent = 'Combinazione non valida. Cambia le carte scelte o clicca Annulla scelta.';
      return;
    }
    if (meld) {
      meldCaption.textContent = `${meld.kind === 'run' ? 'Scala valida' : 'Gruppo valido'} · ${ScalaDeal.meldPoints(meld)} punti` +
        (meld.joker ? ` · Jolly: ${name(meld.joker)}` : '') + (top ? ' · Porta qui la carta del pozzo.'
          : preview.prepared ? ' · Sul panno.' : ' · Esc per chiudere.');
      addMeldOrder(meld);
      return;
    }
    meldCaption.textContent = options[0].kind === 'group'
      ? 'Deposita il jolly sul simbolo del seme che rappresenta nel gruppo.'
      : `Deposita il jolly nella posizione che deve occupare nella scala di ${suitNames[options[0].joker.suit]}.`;
    if (joker === top) meldCaption.textContent += ' Prendilo dal pozzo.';
    else meldCaption.textContent += ' Prendilo dal leggio.';
    options.forEach((option, index) => addMeldOrder(option, index));
  }

  function addMeldOrder(meld, choice) {
    const order = document.createElement('span');
    order.className = 'meld-order';
    meld.cards.forEach(card => {
      const joker = card.rank === 'JOKER';
      // The group uses suit symbols as its drop targets.
      if (choice !== undefined && meld.kind === 'group' && !joker) return;
      const token = document.createElement('span');
      const face = joker ? meld.joker : card;
      if (choice !== undefined && meld.kind === 'group') token.textContent = face.suit;
      else if (choice !== undefined && !joker) token.textContent = face.rank;
      else token.textContent = face.rank + face.suit;
      if (joker && choice !== undefined) {
        token.className = 'meld-target';
        token.dataset.choice = choice;
        token.setAttribute('aria-label', name(face));
      }
      order.append(token);
    });
    meldChoices.append(order);
  }

  function checkMeld(ids) {
    if (!canCheck(ids.size)) return;
    const top = round.phase === 'draw' ? round.discard.at(-1) : null;
    const cards = rackCards.filter(card => ids.has(card.id));
    if (replacement && !cards.includes(replacement.joker)) {
      preview = undefined;
      updateTurn('Il nuovo gioco deve includere il jolly recuperato.');
      updateHand();
      return;
    }
    if (top) cards.unshift(top);
    const options = ScalaDeal.meldOptions(cards);
    const joker = cards.find(card => card.rank === 'JOKER');
    preview = { ids: cards.filter(card => card !== top).map(card => card.id),
      top, options, joker, meld: joker ? undefined : options[0] };
    pendingCollection = pendingDeclaration = undefined;
    updateTurn(top ? 'La raccolta si conferma solo con una combinazione valida.'
      : 'Verifica sul leggio. Clicca Annulla scelta.');
    if (preview.meld && !top) placeCheckedMeld();
    updateHand();
  }

  function releaseMeldJoker(card, point, from) {
    if (card !== preview?.joker || !card || preview.meld) return false;
    const target = [...meldChoices.querySelectorAll('.meld-target')].find(token => insideElement(point, token));
    if (!target) {
      updateTurn('Rilascia il jolly su uno dei simboli evidenziati.');
      return true;
    }
    const choice = preview.options[Number(target.dataset.choice)];
    preview.placement = choice.kind === 'group' ? { suit: choice.joker.suit }
      : { index: choice.cards.indexOf(card) };
    preview.meld = choice;
    preview.armed = undefined;
    if (card === preview.top) collectNew(from);
    else if (replacement) reuseInNewMeld(from);
    else placeCheckedMeld();
    updateHand();
    return true;
  }

  function placeCheckedMeld() {
    if (replacement) return;
    if (canPrepareOpening()) {
      prepareOpening();
      return;
    }
    const sources = new Map(preview.meld.cards.map(card => [
      card, { ...handArea(rackCards.indexOf(card)), y: handY(card) },
    ]));
    const index = round.melds.length;
    if (!ScalaDeal.lay(round, [preview])) {
      preview = undefined;
      updateTurn(ScalaDeal.openingReserve(round) === 2 ? 'Nel primo giro conserva almeno due carte per poter scartare.'
        : 'Conserva almeno una carta per lo scarto.');
      return;
    }
    const moves = round.melds[index].cards.map((card, i) => ({
      card, sprite: face(card), from: sources.get(card),
      to: meldCardArea(index, i),
    }));
    finishMove(moves, 'meld', 'Gioco calato. Puoi calare ancora, attaccare ai giochi o scartare.');
  }

  function collectNew(from) {
    const { top, ids, placement } = preview;
    const index = round.melds.length;
    if (ScalaDeal.collect(round, top.id, { type: 'new', handIds: ids, placement })) {
      const meld = round.melds[index];
      confirmed(top, face(top), from, meldCardArea(index, meld.cards.indexOf(top)), 'meld',
        `${name(top)} è in gioco. Ora puoi scartare dal leggio.`);
    } else {
      const reserve = ScalaDeal.openingReserve(round);
      preview = undefined;
      updateTurn(hand.length - ids.length >= reserve ? 'Raccolta non disponibile.'
        : reserve === 2 ? 'Nel primo giro conserva almeno due carte per poter scartare.'
          : 'Conserva almeno una carta per lo scarto.');
      updateHand();
    }
  }

  function reuseInNewMeld(from) {
    const { card, meld: source, joker } = replacement;
    const { ids, placement } = preview;
    const index = round.melds.length;
    if (!ScalaDeal.replaceJoker(round, card.id, source, {
      type: 'new', handIds: ids.filter(id => id !== joker.id), placement,
    })) {
      preview = undefined;
      updateTurn('Conserva le carte necessarie per lo scarto o annulla lo scambio.');
      updateHand();
      return;
    }
    const moves = round.melds[index].cards.map((entry, i) => ({
      card: entry, sprite: face(entry),
      from: entry === joker && from ? from : handArea(rackCards.indexOf(entry)),
      to: meldCardArea(index, i),
    }));
    finishMove(moves, 'meld', 'Jolly riusato in un nuovo gioco. Ora puoi scartare.');
  }

  function collectionTargets() {
    if (ScalaDeal.collectionIssue(round)) return [];
    const top = round.discard.at(-1);
    const layout = layoutMelds();
    const { scale } = layout;
    return round.melds.flatMap((meld, index) => ScalaDeal.attachments(meld, top).map(move => {
      const first = meldCardArea(index, 0, layout);
      const last = meldCardArea(index, meld.cards.length - 1, layout);
      const area = move.index === 0 ? { ...first, x: first.x - 22 * scale, w: 46 * scale }
        : { ...last, x: last.x + 23 * scale, w: 46 * scale };
      return { type: 'attach', meld: index, ...move, area };
    }));
  }

  function showHandAttachments() {
    if (pointer?.held && pointer.card === preview?.joker && preview?.options.length && !preview.meld) {
      handTargets = [];
      attachmentTargets.replaceChildren();
      return;
    }
    const selection = pointer?.held ?? selected;
    const id = selection.size === 1 ? selection.values().next().value : null;
    const card = replacement ? (id === replacement.joker.id && replacement.joker)
      : ScalaDeal.handAttachmentCard(round, id);
    handTargets = card ? round.melds.flatMap((meld, index) => {
      if (index === replacement?.meld) return [];
      const targets = ScalaDeal.attachments(meld, card).map(move => {
        const before = move.index === 0;
        const edge = meldCardArea(index, before ? 0 : meld.cards.length - 1);
        const x = edge.x + (before ? -2 : edge.w + 2);
        const area = { x: x - 12, y: edge.y, w: 24, h: edge.h };
        const marker = document.createElement('span');
        marker.className = 'attachment-target';
        marker.toggleAttribute('data-before', before);
        marker.style.left = `${100 * x / width}%`;
        marker.style.top = `${100 * (area.y + 2) / height}%`;
        marker.style.height = `${100 * (area.h - 4) / height}%`;
        const label = document.createElement('span');
        label.textContent = move.represented.rank + move.represented.suit;
        marker.append(label);
        return { type: 'attach', ...move, card, meld: index, area, marker };
      });
      const swap = !replacement && ScalaDeal.jokerReplacement(meld, card);
      if (swap) {
        const area = meldCardArea(index, swap.index);
        const marker = document.createElement('span');
        marker.className = 'attachment-target';
        marker.setAttribute('data-replace', '');
        marker.style.left = `${100 * (area.x + area.w / 2) / width}%`;
        marker.style.top = `${100 * area.y / height}%`;
        marker.style.width = `${100 * area.w / width}%`;
        marker.style.height = `${100 * area.h / height}%`;
        const label = document.createElement('span');
        label.textContent = `Sostituisci ${meld.joker.rank}${meld.joker.suit}`;
        marker.append(label);
        targets.push({ type: 'replace', ...swap, card, meld: index, area, marker });
      }
      return targets;
    }) : [];
    attachmentTargets.replaceChildren(...handTargets.map(target => target.marker));
  }

  function targetOnMeld(point, targets, includeLabels = false) {
    if (!targets.length) return undefined;
    const marked = targets.find(target => inside(point, target.area)) ||
      (includeLabels && targets.find(target => target.type === 'replace' &&
        insideElement(point, target.marker.firstChild)));
    if (marked) return marked;
    const meld = meldAt(point);
    if (meld < 0) return undefined;
    const moves = targets.filter(target => target.meld === meld);
    return moves.length === 1 ? moves[0] : undefined;
  }

  const attachmentAt = point => targetOnMeld(point, handTargets, true);

  function meldAt(point) {
    return round.melds.findIndex((meld, index) => {
      const first = meldCardArea(index, 0);
      const last = meldCardArea(index, meld.cards.length - 1);
      return inside(point, { ...first, w: last.x + last.w - first.x });
    });
  }

  function attachTo(target, from) {
    const { card, meld, index, represented, type } = target;
    if (type === 'replace') {
      stageReplacement(target, from);
      return;
    }
    if (replacement) {
      if (!ScalaDeal.replaceJoker(round, replacement.card.id, replacement.meld, target)) return;
      confirmed(card, face(card), from, meldCardArea(meld, index), 'meld',
        `Jolly riusato come ${name(represented)}. Ora puoi scartare.`);
      return;
    }
    if (!ScalaDeal.attach(round, card.id, target)) return;
    const label = card.suit ? name(card) : `Jolly come ${name(represented)}`;
    confirmed(card, face(card), from, meldCardArea(meld, index), 'meld',
      `${label} sul panno. Puoi attaccare ancora o scartare.`);
  }

  function stageReplacement({ card, meld, index, cards, joker }, from) {
    const leggio = handArea(hand.indexOf(card));
    const source = meldCardArea(meld, index);
    replacement = { card, meld, cards, joker };
    preview = pendingDeclaration = settling = undefined;
    selected.clear();
    selected.add(joker.id);
    if (!motion.matches) transfer = { destination: 'meld', start: performance.now(), cards: [
      { card, sprite: face(card), from, to: source },
      { card: joker, sprite: face(joker), from: source, to: { ...leggio, y: leggio.y - lift } },
    ] };
    refreshRackCards();
    describeHand();
    showMeldJokers();
    updateTurn();
    updateHand();
  }

  function pickStock(from = stockCardArea) {
    const card = round.stock.at(-1);
    if (!ScalaDeal.draw(round)) {
      updateTurn(round.phase === 'draw' ? 'Il tallone è vuoto.' : 'La pesca è consentita una volta a turno.');
      return;
    }
    confirmed(card, 'back' + card.pack, from, handArea(hand.length - 1), 'hand',
      round.opened[0] ? 'Hai pescato. Scegli una carta da attaccare al panno o da scartare nel pozzo.'
        : 'Hai pescato. Scegli almeno tre carte per preparare un gioco sul panno.');
  }

  function collectTo(point, from = discardCardArea) {
    const move = targetOnMeld(point, collectionTargets());
    const card = round.discard.at(-1);
    if (move && ScalaDeal.collect(round, card.id, move)) {
      confirmed(card, face(card), from, meldCardArea(move.meld, move.index), 'meld',
        `${name(card)} è in gioco. Ora puoi scartare dal leggio.`);
      return;
    }
    updateTurn('Raccolta annullata. Lo scarto può entrare solo in un gioco compatibile.');
  }

  function chooseCollection() {
    const issue = ScalaDeal.collectionIssue(round);
    if (issue === 'unopened') return updateTurn('Prima di aprire puoi pescare solo dal tallone.');
    if (issue === 'empty') return updateTurn('Il pozzo è vuoto.');
    if (issue) return updateTurn('Puoi raccogliere solo all’inizio del turno.');
    if (!collectionTargets().length) return updateTurn('Sul panno non c’è un gioco compatibile con lo scarto.');
    pendingCollection = round.discard.at(-1).id;
    updateTurn('Clicca il gioco per raccogliere. Se ci sono più posizioni, scegli un segno dorato.');
    redraw();
  }

  function putDiscard(card, from, declared = false) {
    if (replacement) {
      updateTurn('Prima di scartare riusa il jolly o annulla lo scambio.');
      return;
    }
    if (opening.length) {
      updateTurn('Conferma l’apertura o clicca Annulla scelta per riprendere i giochi prima di scartare.');
      return;
    }
    const issue = ScalaDeal.discardIssue(round, card.id, declared);
    if (issue === 'declare') {
      pendingDeclaration = { card, from };
      updateTurn(`Hai un’altra copia di ${name(card)}. Clicca ancora il pozzo per dichiararla e scartarla, oppure clicca Annulla scelta.`);
      return;
    }
    if (issue) {
      updateTurn({
        phase: round.phase === 'draw' ? 'Prima di scartare devi pescare.' : 'Il turno è già terminato.',
        missing: 'Scegli una carta del leggio.',
        attachment: 'Questa carta entra in un gioco sul panno. Puoi scartarla soltanto in chiusura.',
        unopened: 'Devi aprire prima di poter chiudere.',
        'first-round': 'La chiusura è disponibile dopo che tutti hanno concluso un turno.',
      }[issue]);
      return;
    }
    ScalaDeal.discard(round, card.id, declared);
    const stockBefore = round.stock.length;
    ScalaDeal.advanceTurn(round);
    const outcome = round.phase === 'closed' ? 'Smazzata chiusa.' : 'Turno concluso.';
    const recycled = round.stock.length > stockBefore ? ' Gli scarti sotto la cima formano il nuovo tallone.' : '';
    const declaration = round.phase === 'closed' && round.declaration ? ` Hai dichiarato l’altra copia di ${name(card)}.` : '';
    confirmed(card, face(card), from, discardCardArea, 'discard', `${outcome}${recycled}${declaration}`);
  }

  function scenePoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * width / rect.width,
      y: (event.clientY - rect.top) * height / rect.height };
  }

  function labelBounds() {
    const canvasRect = canvas.getBoundingClientRect();
    return sceneLabels.map(label => {
      const rect = label.getBoundingClientRect();
      const count = label.querySelector('.pile-count')?.getBoundingClientRect();
      return { label, x: (rect.left - canvasRect.left) * width / canvasRect.width,
        y: (rect.top - canvasRect.top) * height / canvasRect.height,
        right: (rect.right - canvasRect.left) * width / canvasRect.width,
        bottom: (Math.max(rect.bottom, count?.bottom ?? rect.bottom) - canvasRect.top) * height / canvasRect.height };
    });
  }

  function positionSpread(point) {
    const pitch = 54;
    const w = rack.w + pitch * (pointer.cards.length - 1);
    const x = Math.max(12, Math.min(width - w - 12, point.x - pointer.anchor * pitch - rack.w / 2));
    const y = Math.max(12, Math.min(rack.top - rack.h - 10, point.y - rack.h / 2));
    return { x, y, w, pitch };
  }

  function handY(card) {
    if (selected.has(card.id)) return rack.y - lift;
    if (!settling?.held.has(card.id) || motion.matches) return rack.y;
    return rack.y - lift * (1 - Math.min(1, (performance.now() - settling.start) / settleMs));
  }

  function cardAt(point) {
    return rackCards.find((card, i) => {
      const x = cardX(i);
      const y = handY(card);
      return point.x >= x && point.x <= x + rack.w && point.y >= y && point.y <= y + rack.h;
    });
  }

  function slotAt(point) {
    if (replacement || !selected.size || point.y < rack.top - 3 || point.y > rack.top + 10) return -1;
    const positions = slots(selected);
    const index = nearestSlot(positions, point.x);
    return Math.abs(positions[index] - point.x) <= 12 ? index : -1;
  }

  function setCursor(point) {
    const target = pendingCollection && targetOnMeld(point, collectionTargets());
    const attachment = attachmentAt(point);
    for (const { marker } of handTargets) marker.toggleAttribute('data-active', marker === attachment?.marker);
    const pile = inside(point, stockArea) || inside(point, discardArea);
    canvas.dataset.hand = round.seat !== 0 || transfer ? '' : pointer?.held || pointer?.pile && pointer.moved ? 'grabbing'
      : slotAt(point) >= 0 || target || attachment || pile || inMeldCheck(point) || inOpeningZone(point) ? 'insert'
        : cardAt(point) ? 'grab' : '';
  }

  const inOpeningZone = point => !openingZone.hidden && insideElement(point, openingZone);

  function releasePointer() {
    const id = pointer?.id;
    pointer = undefined;
    if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    canvas.dataset.hand = '';
    hint.removeAttribute('data-dragging');
    turnHint.removeAttribute('data-dragging');
    sceneLabels.forEach(label => label.removeAttribute('data-covered'));
    showHandAttachments();
  }

  if (!example) {
    canvas.addEventListener('pointerdown', event => {
      if (!resources || event.button !== 0 || !event.isPrimary) return;
      if ((round.seat !== 0 && round.phase !== 'closed') || opponentAction) {
        opponentPress = { id: event.pointerId, fastAt: performance.now() + 260 };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      if (round.seat !== 0 || round.phase === 'closed' || transfer || pointer) return;
      const point = scenePoint(event);
      const slot = slotAt(point);
      const card = slot < 0 ? cardAt(point) : undefined;
      const pile = inside(point, stockArea) ? 'stock' : inside(point, discardArea) ? 'discard' : null;
      const target = pendingCollection && targetOnMeld(point, collectionTargets());
      const attachment = attachmentAt(point);
      const check = inMeldCheck(point);
      const onOpening = inOpeningZone(point);
      if (!card && slot < 0 && !pile && !pendingCollection && !attachment && !check && !onOpening) return;
      if (!pile && pendingDeclaration) {
        pendingDeclaration = undefined;
        updateTurn();
      }
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      pointer = { id: event.pointerId, start: point, card, slot, pile, target, attachment, check, onOpening };
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      addEventListener(type, event => {
        if (opponentPress?.id === event.pointerId) opponentPress = undefined;
      });
    }
    canvas.addEventListener('pointermove', event => {
      const point = scenePoint(event);
      if (pointer?.id === event.pointerId) {
        const distance = Math.hypot(point.x - pointer.start.x, point.y - pointer.start.y);
        pointer.moved ||= distance >= 6;
        if (pointer.pile && pointer.moved) {
          pointer.point = point;
          redraw();
        }
        if (pointer.card && pointer.moved) {
          if (!pointer.held) {
            const placingJoker = pointer.card === preview?.joker && preview.options.length && !preview.meld;
            pointer.held = !placingJoker && selected.has(pointer.card.id) ? new Set(selected) : new Set([pointer.card.id]);
            pointer.slots = slots(pointer.held);
            pointer.cards = rackCards.filter(card => pointer.held.has(card.id));
            pointer.anchor = pointer.cards.indexOf(pointer.card);
            pointer.labels = labelBounds();
            hint.setAttribute('data-dragging', '');
            turnHint.setAttribute('data-dragging', '');
            updateMeldCheck();
            showHandAttachments();
          }
          pointer.point = point;
          const spread = pointer.spread = positionSpread(point);
          pointer.labels.forEach(({ label, x, y, right, bottom }) => {
            label.toggleAttribute('data-covered', spread.x < right && spread.x + spread.w > x &&
              spread.y < bottom && spread.y + rack.h > y);
          });
          redraw();
        }
      }
      setCursor(point);
    });
    canvas.addEventListener('pointerup', event => {
      if (pointer?.id !== event.pointerId) return;
      const point = scenePoint(event);
      const { held, slots: destinations, moved, card, slot, pile, target, attachment, check, onOpening, start } = pointer;
      const insert = attachmentAt(point);
      releasePointer();
      const index = held ? dropIndex(point, destinations) : slotAt(point);
      if (pile === 'stock') {
        pendingCollection = pendingDeclaration = preview = undefined;
        if ((!moved && inside(point, stockArea)) || (moved && dropIndex(point, [width / 2]) >= 0)) {
          pickStock(moved ? ghostArea(point) : stockCardArea);
        } else updateTurn('Pesca annullata.');
        updateHand();
      } else if (pile === 'discard') {
        if (moved) {
          pendingCollection = pendingDeclaration = undefined;
          if (preview?.top && inMeldCheck(point)) {
            if (preview.meld) collectNew(ghostArea(point));
            else if (!releaseMeldJoker(preview.top, point, ghostArea(point))) updateTurn('Completa prima la combinazione.');
          } else if (ScalaDeal.collectionIssue(round)) {
            if (round.phase === 'draw') chooseCollection();
            else updateTurn('Puoi raccogliere solo all’inizio del turno.');
          } else collectTo(point, ghostArea(point));
        } else if (inside(point, discardArea)) {
          if (replacement) {
            updateTurn('Prima di scartare riusa il jolly o annulla lo scambio.');
          } else if (preview?.top && preview.options.length && (preview.meld || preview.joker === preview.top)) {
            preview.armed = preview.armed ? undefined : preview.top;
            updateTurn(preview.armed ? 'Clicca la destinazione evidenziata sul panno.' : 'Scelta annullata.');
          } else if (pendingCollection) {
            pendingCollection = undefined;
            updateTurn('Raccolta annullata.');
          } else if (round.phase === 'draw' && round.opened[0]) {
            chooseCollection();
          } else if (pendingDeclaration) {
            putDiscard(pendingDeclaration.card, pendingDeclaration.from, true);
          } else if (selected.size === 1) {
            const i = rackCards.findIndex(entry => selected.has(entry.id));
            putDiscard(rackCards[i], handArea(i));
          } else if (selected.size > 1) {
            updateTurn('Per scartare scegli una carta sola.');
          } else if (round.phase === 'discard') {
            updateTurn('Scegli una carta del leggio da scartare.');
          } else chooseCollection();
        }
        redraw();
      } else if (pendingCollection) {
        pendingCollection = undefined;
        const end = targetOnMeld(point, collectionTargets());
        if (!moved && target && end && end.meld === target.meld && end.index === target.index) collectTo(point);
        else updateTurn('Raccolta annullata.');
        redraw();
      } else if (insert && (held?.size === 1 || (!moved && attachment === insert))) {
        const from = held ? ghostArea(point) : { ...handArea(rackCards.indexOf(insert.card)), y: handY(insert.card) };
        attachTo(insert, from);
      } else if (held && inside(point, discardArea)) {
        if (held.size === 1) putDiscard(card, ghostArea(point));
        else updateTurn('Nel pozzo si scarta una carta sola.');
        redraw();
      } else if (inMeldCheck(point) && (held || (!moved && check))) {
        if (!moved && preview?.armed) {
          if (preview.armed === preview.top && preview.meld) collectNew(discardCardArea);
          else releaseMeldJoker(preview.armed, point, preview.armed === preview.top ? discardCardArea : undefined);
        } else if (!(held?.size === 1 && releaseMeldJoker(card, point)) &&
            (held || !preview || preview.prepared)) {
          checkMeld(held ?? selected);
        }
        updateHand();
      } else if (inOpeningZone(point) && (held || (!moved && onOpening))) {
        const game = draftGameAt(point);
        if (!moved && insideElement(point, openingSeal) && insideElement(start, openingSeal)) {
          confirmOpening();
        } else if (!moved && game >= 0 && game === draftGameAt(start)) {
          takeBack(game);
        } else if (!insideElement(point, openingSeal)) {
          checkMeld(held ?? selected);
        }
      } else if (held && index >= 0 && !replacement) {
        moveCards(held, index);
      } else if (!moved && slot >= 0 && index === slot) {
        moveCards(new Set(selected), index);
      } else if (!moved && card && cardAt(point) === card) {
        if (card === preview?.joker && preview.options.length && !preview.meld) {
          preview.armed = preview.armed ? undefined : card;
          updateTurn(preview.armed ? 'Clicca il simbolo o la posizione che deve occupare il jolly.' : 'Scelta annullata.');
        } else {
          preview = undefined;
          if (selected.has(card.id)) selected.delete(card.id);
          else selected.add(card.id);
        }
        updateHand(selected.size ? hintSelection() : 'Selezione annullata.');
      } else {
        if (held?.size === 1 && meldAt(point) >= 0) {
          updateTurn(round.phase !== 'discard' ? 'Puoi attaccare dopo la pesca e prima dello scarto.'
            : !round.opened[0] ? 'Puoi attaccare dopo aver aperto.'
              : hand.length <= ScalaDeal.openingReserve(round) ? 'Conserva le carte necessarie per lo scarto.'
                : 'Rilascia la carta su una posizione dorata compatibile.');
        }
        updateHand(held ? 'Presa annullata.' : '');
      }
      setCursor(point);
    });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, event => {
        if (pointer?.id !== event.pointerId) return;
        releasePointer();
        updateHand('Presa annullata.');
      });
    }
    canvas.addEventListener('pointerleave', () => {
      if (!pointer) {
        canvas.dataset.hand = '';
        for (const { marker } of handTargets) marker.removeAttribute('data-active');
      }
    });
    addEventListener('blur', () => {
      opponentPress = undefined;
      if (!pointer) return;
      releasePointer();
      updateHand('Presa annullata.');
    });
    document.querySelector('#annulla-scelta').addEventListener('click', cancelSelection);
    addEventListener('keydown', event => { if (event.key === 'Escape') cancelSelection(); });
    function cancelSelection() {
      if ((!pointer && !selected.size && !pendingCollection && !pendingDeclaration && !preview && !opening.length && !replacement)) return;
      if (replacement) {
        replacement = transfer = undefined;
        refreshRackCards();
        describeHand();
        showMeldJokers();
        updateTurn('Sostituzione annullata.');
      } else if (opening.length) {
        opening.length = 0;
        refreshRackCards();
        describeHand();
        updateOpening();
        updateTurn('Combinazioni riportate sul leggio.');
      } else if (pendingCollection || pendingDeclaration || preview || pointer?.pile) updateTurn('Scelta annullata.');
      pendingCollection = pendingDeclaration = preview = undefined;
      releasePointer();
      selected.clear();
      updateHand('Selezione annullata.');
    }
  }

  function hintSelection() {
    return rackCards.filter(card => selected.has(card.id)).map(name).join(', ') + '.';
  }

  function face(card) {
    return 'face-' + card.rank + (card.suit ?? '');
  }

  function ghostArea(point) {
    return { x: point.x - 26.5, y: point.y - 39, w: 53, h: 78 };
  }

  function quad(sprite, x, y, w, h, angle = 0, mirror = false) {
    const [u0, v0, u1, v1] = sprites[sprite];
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const corner of triangles) {
      const right = corner === 1 || corner === 2;
      const bottom = corner >= 2;
      const dx = (right ? .5 : -.5) * w;
      const dy = (bottom ? .5 : -.5) * h;
      vertices[written++] = x + w / 2 + dx * cos - dy * sin;
      vertices[written++] = y + h / 2 + dx * sin + dy * cos;
      vertices[written++] = right === mirror ? u0 : u1;
      vertices[written++] = bottom ? v1 : v0;
    }
  }

  function row(faces, x, y, pitch, w, h) {
    faces.forEach((face, i) => quad(face, x + pitch * i, y, w, h));
  }

  function drawHand() {
    const held = pointer?.held;
    const landing = held && !replacement ? dropIndex(pointer.point, pointer.slots) : -1;
    canvas.toggleAttribute('data-reordering', landing >= 0);
    let remaining = 0;
    rackCards.forEach((card, index) => {
      if (held?.has(card.id) || isFlying(card)) return;
      const place = landing < 0 ? index : remaining + (remaining >= landing ? held.size : 0);
      remaining++;
      const x = cardX(place);
      const y = held ? rack.y : handY(card);
      if (!held && selected.has(card.id)) quad('brass', x - 2, y - 2, rack.w + 4, rack.h + 4);
      quad(face(card), x, y, rack.w, rack.h);
    });
    if (!held) {
      if (selected.size && !replacement) {
        slots(selected).forEach(x => quad('brass', x - 5, rack.top + 1, 10, 4));
      }
      return;
    }

    if (landing >= 0) {
      const start = cardX(landing);
      const span = rack.w + rack.pitch * (held.size - 1);
      quad('brass', start, rack.y + rack.h, span, 3);
      quad('brass', start, rack.y + rack.h - 8, 3, 10);
      quad('brass', start + span - 3, rack.y + rack.h - 8, 3, 10);
    }
    // Expose the top-left index and the central JOLLY label on every held card.
    const { x, y, pitch } = pointer.spread;
    pointer.cards.forEach((card, i) => quad(face(card), x + pitch * i, y, rack.w, rack.h));
  }

  function drawArea(sprite, area, angle = 0) {
    quad(sprite, area.x, area.y, area.w, area.h, angle);
  }

  function drawPiles() {
    const stock = round.stock.slice(-3);
    stock.forEach((card, i) => {
      const depth = stock.length - i - 1;
      quad('back' + card.pack, 263 - 2 * depth, 335 + 3 * depth, 53, 78);
    });
    const top = round.discard.at(transfer?.destination === 'discard' || isFlying(round.discard.at(-1)) ? -2 : -1);
    if (top) drawArea(face(top), discardCardArea, -.05);
    const melds = visibleMelds();
    const layout = layoutMelds(melds);
    melds.forEach((meld, index) => (index === replacement?.meld ? replacement.cards : meld.cards).forEach((card, i) => {
      if (!isFlying(card)) drawArea(face(card), meldCardArea(index, i, layout));
    }));
    opening.forEach(({ meld }, game) => meld.cards.forEach((card, i) => drawArea(face(card), draftArea(game, i))));
    const carryingDiscard = pointer?.pile === 'discard' && pointer.moved;
    if (pendingCollection || carryingDiscard) {
      for (const { area } of collectionTargets()) {
        quad('brass', area.x, area.y + area.h + 2, area.w, 4);
      }
    }
  }

  function opponentCardArea(seat, index, count) {
    const { x, y, angle } = seats[seat - 1];
    const offset = index - (count - 1) / 2;
    return { x: x - 21 + offset * 8, y: y - 35 + Math.abs(offset),
      w: 42, h: 59, angle: angle + offset * .035 };
  }

  function drawOpponentAction() {
    const { elapsed, travel, moves, keepCard } = opponentAction;
    const progress = motion.matches ? 1 : Math.min(1, elapsed / travel);
    if (progress === 1 && !keepCard) return;
    const eased = progress * progress * (3 - 2 * progress);
    for (const { card, from, to, sprite, reveal } of moves) {
      const mix = (a, b) => a + (b - a) * eased;
      const wide = mix(from.w, to.w);
      const w = reveal ? wide * Math.max(.07, Math.abs(Math.cos(Math.PI * progress))) : wide;
      const y = mix(from.y, to.y) - Math.sin(Math.PI * progress) * 24;
      quad(reveal && progress >= .5 ? face(card) : sprite, mix(from.x, to.x) + (wide - w) / 2,
        y, w, mix(from.h, to.h), mix(from.angle ?? 0, to.angle ?? 0));
    }
  }

  function drawTransfer() {
    if (transfer) {
      const progress = Math.min(1, (performance.now() - transfer.start) / 220);
      const eased = 1 - (1 - progress) ** 2;
      for (const { card, sprite, from, to } of transfer.cards) {
        const area = Object.fromEntries(Object.keys(from).map(key => [key, from[key] + (to[key] - from[key]) * eased]));
        drawArea(progress < .5 ? sprite : face(card), area);
      }
    } else if (pointer?.pile && pointer.moved) {
      const card = pointer.pile === 'stock' ? round.phase === 'draw' && round.stock.at(-1)
        : !ScalaDeal.collectionIssue(round) && round.discard.at(-1);
      if (card) drawArea(pointer.pile === 'stock' ? 'back' + card.pack : face(card), ghostArea(pointer.point));
    }
  }

  function compose(time) {
    written = 0;
    if (showHands) {
      seats.forEach(({x, y, angle}, i) => {
        if (example || round.active.includes(i + 1)) quad('chair', x - 102, y - 79, 204, 98, angle / 2);
      });
    }
    quad('board', 93, 147, 1180, 468);
    if (showHands) {
      seats.forEach(({ x, y, angle }, i) => {
        if (!example && !round.active.includes(i + 1)) return;
        if (example) {
          for (let j = -2; j <= 2; j++) {
            quad('back', x - 21 + j * 13, y - 35 + Math.abs(j) * 2, 42, 59, angle + j * .09);
          }
        } else {
          const showingPreviousHand = round.seat === i + 1 && (opponentInFlight() || opponentAction?.keepCard);
          const cards = (showingPreviousHand ? opponentAction.handBefore : null) ?? round.hands[i + 1];
          cards.forEach((card, j) => {
            if (isFlying(card)) return;
            const area = opponentCardArea(i + 1, j, cards.length);
            drawArea('back' + card.pack, area, area.angle);
          });
        }
        // A slow reach and return; each place has its own phase.
        const reach = (1 - Math.cos(time / 680 + i * 1.8)) / 2;
        quad('arm' + i, x - 90 + 5 * reach, y - 47 + 3 * reach, 83, 77, angle + .07 * reach);
        quad('arm' + i, x + 8 - 3 * reach, y - 47 + 2 * reach, 83, 77, angle - .05 * reach, true);
      });
    }
    if (example) {
      quad('back', 259, 341, 53, 78);
      quad('back', 261, 338, 53, 78);
      quad('back', 263, 335, 53, 78);
      quad(cards.discard, 343, 335, 53, 78, -.05);
      row(cards.scarletRun, 414, 242, 48, 61, 88);
      row(cards.blackRun, 414, 350, 48, 61, 88);
      row(cards.group, 798, 350, 48, 61, 88);
    } else {
      drawPiles();
    }
    quad('rack', 166, 506, 1034, 152);
    if (example) row(cards.hand, 201, 530, 69, 64, 92);
    else {
      drawHand();
      drawTransfer();
      if (opponentAction) drawOpponentAction();
    }
  }

  function shader(type, source) {
    const result = gl.createShader(type);
    gl.shaderSource(result, source);
    gl.compileShader(result);
    if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(result);
      gl.deleteShader(result);
      throw new Error(message);
    }
    return result;
  }

  function setup() {
    const program = gl.createProgram();
    const next = { program };
    let vertex;
    let fragment;
    try {
      vertex = shader(gl.VERTEX_SHADER, `
        attribute vec2 position;
        attribute vec2 uv;
        varying vec2 texel;
        void main() {
          texel = uv;
          gl_Position = vec4(position.x / 683.0 - 1.0, 1.0 - position.y / 345.0, 0.0, 1.0);
        }`);
      fragment = shader(gl.FRAGMENT_SHADER, `
        precision mediump float;
        varying vec2 texel;
        uniform sampler2D art;
        void main() { gl_FragColor = texture2D(art, texel); }`);
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      next.buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, next.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
      for (const [attribute, offset] of [['position', 0], ['uv', 8]]) {
        const location = gl.getAttribLocation(program, attribute);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 16, offset);
      }
      next.texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, next.texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      return next;
    } catch (error) {
      release(next);
      throw error;
    } finally {
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
    }
  }

  function release(assets) {
    if (!assets || gl.isContextLost()) return;
    if (assets.texture) gl.deleteTexture(assets.texture);
    if (assets.buffer) gl.deleteBuffer(assets.buffer);
    gl.useProgram(null);
    gl.deleteProgram(assets.program);
  }

  function fit() {
    const ratio = Math.min(1.5, devicePixelRatio);
    const w = Math.round(canvas.clientWidth * ratio);
    const h = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
  }

  function draw(time) {
    compose(time);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices.subarray(0, written));
    gl.drawArrays(gl.TRIANGLES, 0, written / 4);
  }

  function frame(time) {
    animation = 0;
    if (!resources || gl.isContextLost()) return;
    const start = sample ? performance.now() : 0;
    if (transfer && (motion.matches || time - transfer.start >= 220)) {
      transfer = undefined;
      cardSound();
      showMeldJokers();
      updateScorecard();
    }
    if (opponentAction) {
      const { elapsed, previous, travel, duration, next, meldsBefore, keepCard } = opponentAction;
      const now = Math.max(time, previous);
      const fast = opponentPress ? Math.max(0, now - Math.max(previous, opponentPress.fastAt)) : 0;
      opponentAction.previous = now;
      opponentAction.elapsed += now - previous + 2 * fast;
      if (!motion.matches && elapsed < travel && opponentAction.elapsed >= travel) cardSound();
      if (meldsBefore && !keepCard && elapsed < travel && opponentAction.elapsed >= travel) {
        describeHand();
        showMeldJokers();
      }
      if (opponentAction.elapsed >= duration) {
        opponentAction = undefined;
        if (next) next();
        else scheduleOpponent(0);
      }
    }
    draw(motion.matches ? 0 : time);
    if (sample) {
      sample.cpu.push(performance.now() - start);
      if (sample.previous !== undefined) {
        const interval = time - sample.previous;
        sample.frames.push(interval);
        if (transfer || opponentAction) sample.transferIntervals.push(interval);
      }
      sample.previous = time;
      if (sample.cpu.length >= sample.count) {
        sample.resolve({ cpu: sample.cpu, frames: sample.frames, transferIntervals: sample.transferIntervals });
        sample = undefined;
      }
    }
    if (settling && (motion.matches || time - settling.start >= settleMs)) settling = undefined;
    if (!animation && ((!motion.matches && showHands) || sample || settling || transfer || opponentAction)) {
      animation = requestAnimationFrame(frame);
    }
  }

  function redraw() {
    if (!resources || gl.isContextLost()) return;
    fit();
    if (!animation) animation = requestAnimationFrame(frame);
  }

  function start() {
    if (!entered) return;
    try {
      gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false });
      if (!gl) {
        canvas.dataset.webgl = 'unavailable';
        status.textContent = 'Per mostrare il tavolo serve WebGL. Il libretto delle regole è disponibile.';
        status.hidden = false;
        return;
      }
      resources = setup();
      redraw();
      status.hidden = true;
      canvas.dataset.webgl = 'ready';
      if (round && ScalaDeal.advanceTurn(round)) {
        describeHand();
        updateOpening();
        updateTurn(writeRack() ? undefined : 'Il browser non può salvare il turno.');
      }
      scheduleOpponent();
    } catch (error) {
      canvas.dataset.webgl = 'failed';
      console.error(error);
      status.textContent = 'La scena non si è caricata. Ricarica la pagina per riprovare.';
      status.hidden = false;
    }
  }

  function stop() {
    clearTimeout(opponentTimer);
    opponentTimer = undefined;
    if (opponentPress && canvas.hasPointerCapture(opponentPress.id)) {
      canvas.releasePointerCapture(opponentPress.id);
    }
    opponentTurn = opponentAction = opponentPress = undefined;
    if (pointer) releasePointer();
    settling = transfer = pendingCollection = pendingDeclaration = undefined;
    if (round) {
      describeHand();
      showMeldJokers();
      updateTurn();
    }
    cancelAnimationFrame(animation);
    animation = 0;
    release(resources);
    resources = undefined;
    if (sample) {
      sample.reject(new Error('Rendering interrotto.'));
      sample = undefined;
    }
  }

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    stop();
    canvas.dataset.webgl = 'lost';
    status.textContent = 'Ripristino del tavolo in corso.';
    status.hidden = false;
  });
  canvas.addEventListener('webglcontextrestored', start);
  new ResizeObserver(redraw).observe(canvas);
  motion.addEventListener('change', () => {
    if (round) {
      describeHand();
      showMeldJokers();
    }
    redraw();
  });
  addEventListener('pagehide', () => {
    stop();
    audio?.close().catch(() => {});
    audio = undefined;
  });
  addEventListener('pageshow', event => {
    if (event.persisted) start();
  });

  if (measuring) {
    window.scalaTableDiagnostics = {
      describe() {
        const debug = gl.getExtension('WEBGL_debug_renderer_info');
        const opponents = example ? seats.length : round.active.filter(seat => seat !== 0).length;
        return {
          renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
          viewport: [gl.drawingBufferWidth, gl.drawingBufferHeight],
          npcs: showHands ? opponents : 0,
          torsos: 0,
          quads: written / 24,
          drawCalls: 1,
          atlasBytes: atlas.width * atlas.height * 4,
          bufferBytes: vertices.byteLength,
          resources: {
            programs: Number(gl.isProgram(resources.program)),
            buffers: Number(gl.isBuffer(resources.buffer)),
            textures: Number(gl.isTexture(resources.texture)),
          },
          error: gl.getError(),
        };
      },
      frames(count) {
        return new Promise((resolve, reject) => {
          sample = { count, resolve, reject, cpu: [], frames: [], transferIntervals: [] };
          redraw();
        });
      },
      pixels(points, time = 0) {
        draw(time);
        const pixel = new Uint8Array(4);
        return points.map(([x, y]) => {
          gl.readPixels(Math.floor(x * canvas.width / width),
            canvas.height - 1 - Math.floor(y * canvas.height / height), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          return [...pixel];
        });
      },
    };
  }
  function showLobby(resume) {
    resumePanel.hidden = !resume;
    selectLevel.hidden = resume;
    cancel.hidden = !hasSave && !entered;
    selectLevel.elements.difficulty.value = difficulty;
    document.querySelector('#stato-salvato').textContent = 'Partita salvata · ' + difficulty[0].toUpperCase() + difficulty.slice(1);
    if (!lobby.open) lobby.showModal();
  }
  document.querySelector('#nuova').addEventListener('click', () => showLobby(false));
  document.querySelector('#riprendi').addEventListener('click', () => {
    entered = true;
    lobby.close();
    initialize(true);
  });
  cancel.addEventListener('click', () => entered ? lobby.close() : showLobby(true));
  // Repeated native dismissals may produce a non-cancelable cancel event.
  lobby.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    const dialog = event.currentTarget;
    if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
  });
  lobby.addEventListener('cancel', event => {
    if (!entered) { event.preventDefault(); if (hasSave) showLobby(true); }
  });
  selectLevel.addEventListener('submit', event => {
    event.preventDefault();
    difficulty = selectLevel.elements.difficulty.value;
    lobby.close();
    if (entered) { changeDeal(false); return; }
    entered = true;
    seed = explicitSeed ?? randomSeed();
    round = ScalaDeal.begin(seed);
    hand = round.hands[0];
    refreshRackCards();
    initialize(false);
  });
  function initialize(resume) {
    if (resume) restoreRack();
    ScalaDeal.advanceTurn(round);
    const notice = !writeRack() ? 'Il browser non può salvare il turno.' : resume ? saved?.notice : undefined;
    describeHand();
    showMeldJokers();
    turnHint.hidden = false;
    canvas.dataset.hand = '';
    updateTurn(notice);
    updateOpening();
    start();
  }
  if (example) {
    document.querySelector('#scene-title').textContent = 'Anteprima del tavolo';
    document.querySelector('#scene-description').textContent =
      'Tre avversari con carte coperte, tre combinazioni sul panno e quattordici carte di esempio sul leggio.';
    start();
  } else {
    showLobby(hasSave);
  }
})();
