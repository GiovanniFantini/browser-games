(() => {
  const canvas = document.querySelector('#table');
  const backdrop = document.querySelector('.scene > img');
  const status = document.querySelector('#table-status');
  const guidance = document.querySelector('#game-guidance');
  const victory = document.querySelector('#game-victory');
  const stall = document.querySelector('#game-stall');
  const instruction = document.querySelector('#game-instruction');
  const audioControl = document.querySelector('#bar-audio');
  const audio = createTableAudio();
  const resizeObserver = new ResizeObserver(scheduleRender);
  let gl;
  let renderer;
  let frame = 0;
  let heldPointer = null;
  let committing = false;
  let pressedAt = null;
  let dragged = false;
  let pressedChoice = null;
  let stockPressed = false;
  let hover = null;
  let lifted = null;
  let pending = null;
  let transfer = null;
  const { reserve } = TableScene;
  let reserveDeck = reserve?.shelf;
  let reserveGrip = null;
  let reserveMotion = null;
  let stalled = SolitaireDeal.isStalled(initialDeal);
  let saveMessage = restoredGame.message;
  let savedSnapshot = restoredGame.raw;
  let storageReadable = true;

  function showStatus(message = '') {
    status.textContent = message;
    status.hidden = !message;
  }

  function saveDeal(deal, message = '') {
    const written = storageReadable && SolitaireSave.write(deal, savedSnapshot);
    if (written) savedSnapshot = written;
    saveMessage = [message, written ? '' : SolitaireSave.unavailable].filter(Boolean).join(' ');
    showStatus(saveMessage);
  }

  function applyDeal(next) {
    Object.assign(initialDeal, next);
    stalled = SolitaireDeal.isStalled(initialDeal);
    TableScene.syncPiles(initialDeal);
  }

  function refreshDeal() {
    let saved;
    try {
      saved = SolitaireSave.read();
      storageReadable = true;
    } catch {
      storageReadable = false;
      return false;
    }
    if (saved.raw === savedSnapshot) return false;

    pending = null;
    transfer = null;
    reserveMotion = null;
    reserveDeck = reserve?.shelf;
    release();
    savedSnapshot = saved.raw;
    saveMessage = saved.message;
    applyDeal(saved.deal ?? SolitaireDeal.create());
    TableScene.syncBoard();
    if (renderer) showStatus(saveMessage);
    updateCursor();
    scheduleRender();
    return true;
  }

  function scheduleRender() {
    if (!renderer || frame) return;
    frame = requestAnimationFrame(time => {
      frame = 0;
      let landing;
      const { width, height } = canvas.getBoundingClientRect();
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const pixelsWide = Math.max(1, Math.round(width * scale));
      const pixelsHigh = Math.max(1, Math.round(height * scale));
      if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
      if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
      if (transfer) {
        transfer.start ??= time;
        transfer.progress = (time - transfer.start) / transfer.duration;
        if (transfer.progress >= 1) {
          landing = transfer.contact;
          transfer = transfer.after ?? null;
          if (transfer) {
            transfer.start = time;
            transfer.progress = 0;
          }
          updateCursor();
        }
      }
      if (reserveMotion) {
        reserveMotion.start ??= time;
        reserveMotion.progress = (time - reserveMotion.start) / reserveMotion.duration;
        if (reserveMotion.progress >= 1) {
          landing = reserveMotion.contact;
          finishReserveMotion();
          updateCursor();
        }
      }
      const offset = pending?.offset ?? (lifted && TableScene.dragOffset(lifted, ...pointerAt(hover)));
      const holdingReserve = reserveGrip && {
        from: reserveDeck, to: reserveDeck,
        offset: TableScene.dragOffset(reserveGrip, ...pointerAt(hover)), progress: 0,
      };
      renderer.render(pending?.items ?? lifted?.items, transfer, offset, reserveDeck,
        reserveMotion ?? holdingReserve, pending?.choices ?? lifted?.choices);
      updateGuidance();
      // Start the sound only after drawing the contact frame.
      if (landing) audio.contact(landing);
      if (canvas.dataset.webgl !== 'ready') canvas.dataset.webgl = 'ready';
      if (transfer || reserveMotion) scheduleRender();
    });
  }

  function start() {
    if (renderer) return;
    if (!backdrop.naturalWidth) {
      canvas.dataset.webgl = 'failed';
      showStatus('Impossibile caricare il fondale del tavolo.');
      return;
    }
    try {
      gl = canvas.getContext('webgl', { alpha: true, antialias: true, depth: true });
      if (!gl) {
        canvas.dataset.webgl = 'unavailable';
        showStatus('WebGL non è disponibile in questo browser.');
        return;
      }
      if (gl.isContextLost()) return;
      renderer = createTableRenderer(gl, backdrop, TableScene);
      resizeObserver.observe(canvas);
      showStatus(saveMessage);
      scheduleRender();
    } catch (error) {
      canvas.dataset.webgl = 'failed';
      showStatus('Impossibile inizializzare il tavolo WebGL.');
      console.error(error);
    }
  }

  function pointerAt(event) {
    const bounds = canvas.getBoundingClientRect();
    return [(event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height];
  }

  function pickAt(point) {
    const [u, v] = point;
    return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? TableScene.pick(u, v) : null;
  }

  function updateGuidance() {
    if (!reserve) return;
    const won = !transfer && SolitaireDeal.isWon(initialDeal);
    const showStall = stalled && !transfer && !reserveMotion && !reserveGrip && reserveDeck === reserve.shelf;
    let message = '';
    if (reserveMotion?.kind === 'cut') message = 'Taglio del mazzo…';
    else if (reserveDeck === reserve.felt && !reserveMotion && !reserveGrip) {
      message = 'Clicca sul mazzo per tagliarlo. Riportalo sul ripiano per annullare.';
    } else if (reserveGrip && reserveDeck === reserve.felt) {
      message = 'Riporta il mazzo sul ripiano per annullare.';
    } else if (reserveGrip || (!won && hover && TableScene.contains(reserve.shelf, ...pointerAt(hover)))) {
      message = 'Porta il mazzo di riserva sul panno.';
    } else if (won) {
      message = 'Porta il mazzo di riserva dal ripiano al panno per ricominciare.';
    }
    const result = won ? 'Hai vinto! Tutte le 52 carte sono nelle basi.' : '';
    const stallMessage = showStall ? 'Nessun trasferimento disponibile in questa posizione.' : '';
    if (victory.textContent !== result) victory.textContent = result;
    if (stall.textContent !== stallMessage) stall.textContent = stallMessage;
    if (instruction.textContent !== message) instruction.textContent = message;
    guidance.hidden = !won && !showStall && !message;
  }

  function updateCursor() {
    let cursor = '';
    if (lifted || reserveGrip) cursor = 'grabbing';
    else if (pending && hover) {
      const action = pendingAction(pointerAt(hover));
      if (action) cursor = action === 'return' ? 'grab' : 'pointer';
    } else if (renderer && hover && !transfer && !reserveMotion) {
      const point = pointerAt(hover);
      const item = pickAt(point);
      if (reserveDeck && TableScene.contains(reserveDeck, ...point)) cursor = 'grab';
      else if (!reserve || reserveDeck !== reserve.felt) {
        if (TableScene.stockAt(...point, item)) cursor = 'pointer';
        else if (TableScene.grabbable(item)) cursor = 'grab';
      }
    }
    canvas.style.cursor = cursor;
    if (renderer) updateGuidance();
  }

  function placeReserve(to, offset) {
    reserveMotion = {
      kind: 'place', from: reserveDeck, to, offset, duration: 300,
      contact: { count: 52, onPaper: false },
    };
  }

  function finishReserveMotion() {
    if (reserveMotion.kind === 'cut') {
      applyDeal(reserveMotion.nextDeal);
      TableScene.syncBoard();
    }
    reserveDeck = reserveMotion.to;
    reserveMotion = null;
  }

  function releaseReserve(point) {
    const offset = TableScene.dragOffset(reserveGrip, ...point);
    if (reserveDeck === reserve.shelf) {
      const onFelt = TableScene.onFelt(...point);
      const clicked = !dragged && TableScene.contains(reserve.shelf, ...point);
      placeReserve(onFelt || clicked ? reserve.felt : reserve.shelf, offset);
    } else if (!dragged && TableScene.contains(reserve.felt, ...point)) {
      const nextDeal = SolitaireDeal.create();
      saveDeal(nextDeal);
      reserveMotion = {
        kind: 'cut', to: reserve.shelf, duration: 690, nextDeal,
        contact: { count: 52, onPaper: false },
      };
    } else {
      const returned = TableScene.contains(reserve.shelf, ...point);
      placeReserve(returned ? reserve.shelf : reserve.felt, offset);
    }
  }

  function useStock() {
    const next = SolitaireDeal.stockAction(initialDeal);
    if (!next) return;
    const { piles } = TableScene;
    const recycling = !initialDeal.stock.length;
    const source = recycling ? piles.waste : [piles.stock.at(-1)];
    applyDeal(next);
    saveDeal(initialDeal);
    const targets = recycling ? piles.stock.toReversed() : [piles.waste.at(-1)];
    transfer = {
      kind: 'stock',
      pairs: source.map((item, index) => [item, targets[index]]),
      targets: new Set(targets),
      rising: recycling ? 0.046 : 0.038,
      duration: recycling ? 480 : 290,
      contact: { count: targets.length, onPaper: !recycling && targets[0].bottom > 0 },
    };
    scheduleRender();
  }

  function moveFor(items, { column, foundation }) {
    const [first] = items;
    return foundation === undefined
      ? SolitaireDeal.tableauMove(initialDeal, first.column, items.size, column)
      : SolitaireDeal.foundationMove(initialDeal, first.column, items.size, foundation);
  }

  function pendingAction(point) {
    const [u, v] = point;
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    if (TableScene.liftedAt(pending.items, pending.offset, u, v)) return 'return';
    const target = TableScene.dropTarget(u, v, pickAt(point));
    return target && pending.choices.find(choice =>
      choice.column === target.column && choice.foundation === target.foundation);
  }

  function moveCards(items, target, next, origin) {
    const [first] = items;
    const exposed = first.column === null ? null : TableScene.cards.findLast(item =>
      item.column === first.column && item.bottom < first.bottom);
    applyDeal(next);
    saveDeal(initialDeal);
    TableScene.syncBoard();
    let reveal = null;
    if (exposed && !exposed.faceUp) {
      const face = TableScene.cards.find(item => item.id === exposed.id);
      reveal = {
        kind: 'reveal',
        pairs: [[{ ...face, faceUp: false }, face]],
        targets: new Set([face]),
        rising: TableScene.card.width / 2 + 0.004,
        duration: 320,
        contact: { count: 1, onPaper: face.bottom > 0 },
      };
    }
    const destination = TableScene.cards.filter(item => target.foundation === undefined
      ? item.column === target.column : item.foundation === target.foundation).slice(-items.size);
    transfer = {
      kind: 'move',
      pairs: Array.from(items, (item, index) => [item, destination[index]]),
      targets: new Set(destination),
      origin,
      concealed: reveal?.pairs[0][1],
      duration: 300,
      contact: { count: items.size, onPaper: destination[0].bottom > 0 },
      after: reveal,
    };
  }

  function returnCards(items, origin) {
    const [first] = items;
    transfer = {
      kind: 'return',
      pairs: Array.from(items, item => [item, item]),
      targets: items,
      origin,
      duration: 240,
      contact: { count: items.size, onPaper: first.bottom > 0 },
    };
  }

  function legalTargets(items) {
    return [
      ...initialDeal.tableau.map((_, column) => ({ column })),
      ...initialDeal.foundations.map((_, foundation) => ({ foundation })),
    ].filter(target => moveFor(items, target));
  }

  function clickCards(items, origin) {
    const choices = lifted.choices;
    if (choices.length === 1) {
      const [target] = choices;
      moveCards(items, target, moveFor(items, target), origin);
    } else if (choices.length) {
      pending = { items, offset: origin, choices };
    } else {
      returnCards(items, origin);
    }
  }

  function release() {
    if (heldPointer === null) return;
    const pointer = heldPointer;
    const wasLifted = lifted !== null || reserveGrip !== null;
    heldPointer = null;
    committing = false;
    pressedAt = null;
    dragged = false;
    pressedChoice = null;
    stockPressed = false;
    lifted = null;
    reserveGrip = null;
    if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    updateCursor();
    if (wasLifted || transfer || reserveMotion) scheduleRender();
  }

  function cancelDrag() {
    if (lifted) {
      returnCards(lifted.items, TableScene.dragOffset(lifted, ...pointerAt(hover)));
    }
    if (reserveGrip) {
      placeReserve(reserveDeck, TableScene.dragOffset(reserveGrip, ...pointerAt(hover)));
    }
    release();
  }

  function stop() {
    release();
    hover = null;
    pending = null;
    transfer = null;
    if (reserveMotion?.kind === 'cut') finishReserveMotion();
    reserveMotion = null;
    reserveDeck = reserve?.shelf;
    if (guidance) guidance.hidden = true;
    canvas.style.cursor = '';
    cancelAnimationFrame(frame);
    frame = 0;
    renderer?.dispose();
    renderer = null;
    resizeObserver.disconnect();
  }

  function trackMovement(event) {
    if (Math.hypot(event.clientX - pressedAt.clientX, event.clientY - pressedAt.clientY) >= 5) dragged = true;
  }

  canvas.addEventListener('pointermove', event => {
    if (committing) return;
    if (heldPointer !== null && event.pointerId !== heldPointer) return;
    if (heldPointer !== null && !(event.buttons & 1)) cancelDrag();
    if (heldPointer !== null) trackMovement(event);
    hover = event;
    updateCursor();
    if (lifted || reserveGrip) scheduleRender();
  });
  canvas.addEventListener('pointerleave', () => {
    if (heldPointer !== null) return;
    hover = null;
    updateCursor();
  });
  canvas.addEventListener('pointerdown', event => {
    if (event.isTrusted && event.isPrimary && event.button === 0) audio.start();
    if (!renderer || transfer || reserveMotion || heldPointer !== null || event.button !== 0 || !event.isPrimary) return;
    const point = pointerAt(event);
    const item = pickAt(point);
    if (pending) {
      pressedChoice = pendingAction(point);
      if (!pressedChoice) return;
    } else if (reserveDeck && TableScene.contains(reserveDeck, ...point)) {
      reserveGrip = TableScene.grasp([reserveDeck], ...point);
    } else {
      if (reserve && reserveDeck !== reserve.shelf) return;
      const items = TableScene.grabbable(item);
      stockPressed = Boolean(TableScene.stockAt(...point, item));
      if (!stockPressed && !items) return;
      if (items) {
        lifted = TableScene.grasp(items, ...point);
        lifted.choices = legalTargets(lifted.items);
      }
    }
    hover = event;
    pressedAt = event;
    heldPointer = event.pointerId;
    canvas.setPointerCapture(heldPointer);
    updateCursor();
    if (lifted || reserveGrip) scheduleRender();
  });
  function finishGesture(event) {
    hover = event;
    const point = pointerAt(event);
    const target = pickAt(point);
    trackMovement(event);
    if (reserveGrip) releaseReserve(point);
    if (stockPressed && TableScene.stockAt(...point, target)) useStock();
    if (pending && !dragged && pressedChoice === pendingAction(point)) {
      const { items, offset } = pending;
      pending = null;
      if (pressedChoice === 'return') returnCards(items, offset);
      else moveCards(items, pressedChoice, moveFor(items, pressedChoice), offset);
    }
    if (lifted) {
      const origin = TableScene.dragOffset(lifted, ...point);
      if (!dragged && point.every(value => value >= 0 && value <= 1)) {
        clickCards(lifted.items, origin);
      } else {
        const destination = TableScene.dropTarget(...point, target);
        const next = destination && moveFor(lifted.items, destination);
        if (next) moveCards(lifted.items, destination, next, origin);
        else returnCards(lifted.items, origin);
      }
    }
    release();
  }

  canvas.addEventListener('pointerup', event => {
    if (committing || event.pointerId !== heldPointer || event.button !== 0) return;
    committing = true;
    const gesture = pressedAt;
    // Hold the lock from the fresh read through the primary and backup writes.
    SolitaireSave.withLock(() => {
      if (pressedAt !== gesture || refreshDeal()) return;
      finishGesture(event);
    });
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => {
      if (!committing && event.pointerId === heldPointer) cancelDrag();
    });
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    stop();
    canvas.dataset.webgl = 'lost';
    showStatus('Ripristino del tavolo WebGL in corso.');
  });
  canvas.addEventListener('webglcontextrestored', start);
  window.addEventListener('blur', () => {
    if (committing) return;
    if (pending) {
      returnCards(pending.items, pending.offset);
      pending = null;
      updateCursor();
      scheduleRender();
    }
    cancelDrag();
  });
  audioControl.addEventListener('click', event => {
    if (!event.isTrusted) return;
    const muted = audio.toggle();
    audioControl.setAttribute('aria-pressed', muted);
    audioControl.title = muted ? 'Riattiva audio' : 'Silenzia audio';
  });
  window.addEventListener('pagehide', () => {
    stop();
    audio.dispose();
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    refreshDeal();
    start();
  });
  window.addEventListener('storage', event => {
    if (SolitaireSave.isChange(event)) refreshDeal();
  });
  function startWhenLoaded() {
    if (backdrop.complete) start();
    else {
      backdrop.addEventListener('load', start, { once: true });
      backdrop.addEventListener('error', start, { once: true });
    }
  }
  if (savedSnapshot === null) {
    SolitaireSave.withLock(() => {
      if (!refreshDeal() && storageReadable && savedSnapshot === null) saveDeal(initialDeal, saveMessage);
      startWhenLoaded();
    });
  } else startWhenLoaded();
})();
