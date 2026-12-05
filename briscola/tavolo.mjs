import { cards, newMatch, play, rankOrder, rematch, scores } from './partita.mjs';
import { choose, vistaNpc } from './avversario.mjs';
import { openSave } from './salvataggio.mjs';
import {
  dealDuration, dealFrame, dealtCount, dropArea, handPlace, hitBox,
  openScene, pointerPlace, stockPlace, tableLabels, trickLabelPlace,
} from './scena.mjs';

const byId = id => document.getElementById(id);
const stage = byId('stage');
const canvas = byId('table');
const targets = byId('targets');
const rules = byId('rules');
const sound = byId('audio');
const lobby = byId('lobby');
let entered = false;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const trickDuration = 1500;
const drawDuration = 300;
let scene, drag, motion, drawing, distribution, animation, timer, trickTimer, audio;
let counting, countFrame;
let npcPresentation = false, hold, timeBonus = 0, exposure;
let busy = false;
let muted = false;
let active = true;
let generation = 0;
let pageVisit = 0;
let gl = canvas.getContext('webgl', { alpha: true, antialias: true });
let sceneFailed = false;

const rankRows = byId('rank-rows');
for (const { name, points } of rankOrder) {
  const row = rankRows.insertRow();
  const heading = document.createElement('th');
  heading.scope = 'row';
  heading.textContent = name;
  row.append(heading);
  row.insertCell().textContent = points;
}

for (const [id, [left, top]] of Object.entries(tableLabels)) {
  byId(id).style.left = left + '%';
  byId(id).style.top = top + '%';
}

const save = await openSave(() => {
  cancelPresentation();
  if (!entered || lobby.open || !save.started) openLobby(save.started);
  else render();
});

function unlockAudio() {
  if (muted || !globalThis.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume().catch(() => {});
}

function contact(frequency) {
  if (muted || audio?.state !== 'running') return;
  const oscillator = audio.createOscillator();
  const volume = audio.createGain();
  const start = audio.currentTime;
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(frequency, start);
  oscillator.frequency.exponentialRampToValueAtTime(82, start + .07);
  volume.gain.setValueAtTime(.055, start);
  volume.gain.exponentialRampToValueAtTime(.0001, start + .075);
  oscillator.connect(volume).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(start + .08);
  oscillator.onended = () => { oscillator.disconnect(); volume.disconnect(); };
}

function disposeScene() {
  scene?.renderer.dispose();
  scene = null;
}

function paint() {
  if (!active || !gl || gl.isContextLost()) return;
  const state = motion?.before ?? drawing?.table ?? save.state;
  try {
    if (scene?.seed !== state.dealSeed) {
      disposeScene();
      scene = { seed: state.dealSeed, renderer: openScene(gl, state.briscola.seme) };
    }
    scene.renderer.paint(canvas, state, motion, drag, distribution, drawing, counting);
  } catch (error) {
    if (gl.isContextLost()) return;
    console.error('Inizializzazione o disegno del tavolo WebGL non riusciti.', error);
    disposeScene();
    gl = null;
    sceneFailed = true;
    delete canvas.dataset.webgl;
    render();
  }
}

function cancelDrag() {
  if (drag && stage.hasPointerCapture(drag.pointer)) stage.releasePointerCapture(drag.pointer);
  drag = null;
  stage.classList.remove('dragging', 'over-play-zone');
}

function cancelPresentation() {
  generation++;
  exposure = null;
  endNpcPresentation();
  clearTimeout(timer);
  clearTimeout(trickTimer);
  cancelAnimationFrame(animation);
  stopCounting();
  cancelDrag();
  motion = null;
  drawing = null;
  distribution = null;
  busy = false;
}

function target(label, position) {
  const element = document.createElement('button');
  element.type = 'button';
  element.setAttribute('aria-label', label);
  element.disabled = busy || !active || !gl || gl.isContextLost();
  for (const [property, value] of Object.entries(hitBox(position))) element.style[property] = value + '%';
  targets.append(element);
  return element;
}

function render() {
  byId('level-label').textContent = 'Difficoltà ' + save.difficulty;
  const state = motion?.before ?? drawing?.table ?? save.state;
  const trick = motion?.trick;
  const { phase, turn, dealer, hands, stock, history } = state;
  const result = byId('result');
  const previous = history.at(-1);
  const lastDraw = previous?.draws.at(-1);
  const opening = history.length === 0;
  const winningCard = trick?.played[trick.taker === trick.leader ? 0 : 1];
  for (const [seat, prefix] of ['player', 'rival'].entries()) {
    const count = distribution ? dealtCount(distribution, seat, dealer) :
      hands[seat].length - (trick && seat === turn ? 1 : 0);
    byId(prefix + '-count').textContent = '· ' + count + (count === 1 ? ' carta' : ' carte');
    byId(prefix + '-role').textContent = opening ? (dealer === seat ? ' · Mazziere' : ' · Primo di mano') : '';
  }
  const deckCount = stock.length + (distribution ? 6 - distribution.landed : 0);
  stage.setAttribute('aria-busy', String(busy));
  byId('stock-count').textContent = deckCount ? 'Tallone · ' + deckCount : 'Tallone esaurito';
  byId('trump').hidden = Boolean(distribution);
  byId('trump').textContent = distribution ? '' : 'Briscola · ' + state.briscola.seme;
  byId('notice').textContent = save.message;
  for (const [id, label, seat] of [['trick-lead', 'Uscita', 1 - turn], ['trick-reply', 'Risposta', turn]]) {
    const badge = byId(id);
    badge.hidden = !trick;
    if (!trick) continue;
    const won = seat === trick.taker;
    const [left, top] = trickLabelPlace(seat);
    badge.style.left = left + '%';
    badge.style.top = top + '%';
    badge.toggleAttribute('data-winner', won);
    badge.textContent = label + (won ? (seat === 0 ? ' · Prendi tu' : ' · Prende l’avversario') : '');
  }
  const rematchTarget = phase === 'finita' && targets.querySelector('.rematch');
  if (!rematchTarget) targets.replaceChildren();
  renderPileCounts(state);
  result.hidden = phase !== 'finita' || Boolean(counting);
  byId('finale').hidden = result.hidden;
  if (phase === 'finita') {
    const [you, rival] = scores(state);
    result.textContent = (you === rival ? 'Pareggio' : you > rival ? 'Hai vinto' : 'Hai perso') + '\n' + you + ' a ' + rival;
    byId('stock-count').textContent = 'Gioca ancora';
    if (rematchTarget) rematchTarget.disabled = busy || !active || !gl || gl.isContextLost();
    else {
      const deck = target('Mazzo per la rivincita', stockPlace);
      deck.className = 'rematch';
      deck.addEventListener('click', () => openLobby(false));
    }
  } else if (turn === 0 && !distribution && !drawing) {
    hands[0].forEach((id, index) => {
      const position = handPlace(0, index, hands[0].length);
      const element = target(cards[id].label, position);
      element.addEventListener('pointerdown', event => beginDrag(event, id, position));
      element.addEventListener('click', event => { if (!event.detail) void playCard(0, id, position); });
    });
  }
  const status = sceneFailed ? 'Impossibile disegnare il tavolo. Ricarica la pagina per riprovare.' :
    !gl ? 'WebGL non è disponibile in questo browser.' :
    gl.isContextLost() ? 'Tavolo sospeso. Attendo il ripristino di WebGL.' :
    distribution ? 'Distribuzione delle carte…' :
    trick ? 'Presa ' + (history.length + 1) + ' di 20. Uscita: ' + cards[trick.played[0]].label +
      '. Risposta: ' + cards[trick.played[1]].label + '. Vince ' + cards[winningCard].label +
      (trick.taker === 0 ? ' (tu).' : ' (avversario).') :
    drawing ? (drawing.fromTrump
      ? (drawing.seat === 0 ? 'Peschi la briscola scoperta.' : 'L’avversario pesca la briscola scoperta.')
      : (drawing.seat === 0 ? 'Peschi tu' : 'Pesca l’avversario') +
        (drawing.index === 0 ? ' per primo.' : ' per secondo.')) :
    counting ? 'Conteggio dei mazzetti. Puoi già scegliere il mazzo per la rivincita.' :
    phase === 'finita' ? result.textContent.replace('\n', ', ') + '. Fai clic sul mazzo per la rivincita.' :
    'Presa ' + (history.length + 1) + ' di 20. ' +
      (state.lead ? 'Uscita: ' + cards[state.lead].label + '. ' : '') +
      (turn === 0 ? 'Tocca a te.' : 'Tocca all’avversario.') +
      (turn === 0 && phase === 'risposta' ? ' Puoi rispondere con qualunque carta.' : '') +
      (opening && !state.lead ? ' Briscola scoperta: ' + cards[state.briscola.carta].label + '.' : '') +
      (!state.lead && previous ? (turn === 0 ? ' Hai preso. Apri la presa.' : ' Ha preso l’avversario. Apre la presa.') : '') +
      (lastDraw?.card === state.briscola.carta
        ? (lastDraw.seat === 0 ? ' Hai pescato la briscola scoperta.' : ' L’avversario ha pescato la briscola scoperta.')
        : '');
  if (byId('status').textContent !== status) byId('status').textContent = status;
  byId('deal-summary').textContent = status;
  const unavailable = sceneFailed || !gl || gl.isContextLost();
  byId('status').classList.toggle('announced', !unavailable);
  const myTurn = !unavailable && entered && !busy && phase !== 'finita' && turn === 0;
  const rivalTurn = !unavailable && entered && !busy && phase !== 'finita' && turn === 1;
  const rivalLabel = stage.querySelector('.seat.rival');
  rivalLabel.toggleAttribute('data-active', rivalTurn);
  rivalLabel.textContent = rivalTurn ? 'Gioca l’avversario' : 'Avversario';
  const lastTrump = !state.lead && lastDraw?.card === state.briscola.carta;
  byId('turn-cue').toggleAttribute('data-active',myTurn);
  byId('turn-cue').textContent = myTurn ? (phase==='risposta'?'Tocca a te · Clicca la risposta':'Tocca a te · Gioca la prima carta') : 'Tu';
  if (trick) {
    const [lead, reply] = trick.played.map(id => cards[id]);
    const reason = lead.suit === reply.suit ? 'Carta più forte dello stesso seme'
      : cards[winningCard].suit === state.briscola.seme ? 'La briscola prende' : 'Vale il seme di uscita';
    byId('turn-cue').textContent = (trick.taker === 0 ? 'Prendi tu' : 'Prende l’avversario') + ' · ' + reason;
  } else if (lastTrump) byId('turn-cue').textContent += lastDraw.seat === 0
    ? ' · Hai pescato la briscola scoperta' : ' · Briscola scoperta all’avversario';
  paint();
  clearTimeout(timer);
  if (entered && !lobby.open && !busy && active && gl && !gl.isContextLost() && !rules.open && turn === 1) {
    timer = setTimeout(() => {
      const id = choose(vistaNpc(state), save.difficulty);
      void playCard(1, id, handPlace(1, hands[1].indexOf(id), hands[1].length));
    }, reducedMotion.matches ? 35 : 350);
  }
}

function renderPileCounts(state) {
  const finished = state.phase === 'finita';
  const piles = counting ? state.piles.map(pile => pile.slice(0, counting.counted * 2)) : state.piles;
  const totals = finished ? scores({ piles }) : [];
  for (const [seat, id] of ['player-pile', 'rival-pile'].entries()) {
    const label = byId(id);
    label.hidden = !finished;
    if (!finished) continue;
    const count = counting ? piles[seat].length + ' di ' : '';
    label.textContent = (seat === 0 ? 'Tu' : 'Avversario') + ' · ' + totals[seat] + ' punti\n' +
      count + state.piles[seat].length + ' carte';
  }
}

function stopCounting() {
  cancelAnimationFrame(countFrame);
  counting = null;
}

function presentCount() {
  const pairCount = Math.max(...save.state.piles.map(pile => pile.length / 2));
  counting = { pair: 0, progress: 0, counted: 0 };
  let start = performance.now();
  render();
  function frame(now) {
    const elapsed = Math.max(0, now - start);
    counting.progress = Math.min(1, elapsed / 210);
    if (counting.progress === 1 && counting.counted === counting.pair) {
      counting.counted++;
      render();
    } else paint();
    if (elapsed >= 420) {
      counting.pair++;
      if (counting.pair === pairCount) {
        stopCounting();
        render();
        return;
      }
      start = now;
    }
    countFrame = requestAnimationFrame(frame);
  }
  countFrame = requestAnimationFrame(frame);
}

function presentDraws(before, draws, finish) {
  // La presentazione parte dalle mani dopo la raccolta, prima delle due pescate già salvate.
  const hands = save.state.hands.map((hand, seat) =>
    hand.slice(0, hand.length - draws.filter(draw => draw.seat === seat).length));
  let table = { ...save.state, hands, stock: before.stock };

  function startDraw(index) {
    const { seat, card } = draws[index];
    const fromTrump = card === before.briscola.carta;
    table = { ...table, stock: table.stock.slice(1) };
    drawing = { table, index, seat, card, fromTrump, progress: 0 };
    render();
    const start = presentationTime();
    function frame(now) {
      drawing.progress = Math.max(0, Math.min(1, (presentationTime(now) - start) / drawDuration));
      if (drawing.progress < 1) {
        paint();
        animation = requestAnimationFrame(frame);
        return;
      }
      contact(164);
      if (index + 1 === draws.length) {
        drawing = null;
        finish();
      } else {
        table = { ...table, hands: table.hands.map((hand, recipient) => recipient === seat ? [...hand, card] : hand) };
        startDraw(index + 1);
      }
    }
    animation = requestAnimationFrame(frame);
  }
  startDraw(0);
}

function presentDeal() {
  if (!active || !gl || gl.isContextLost() || reducedMotion.matches) {
    busy = false;
    render();
    return;
  }
  busy = true;
  distribution = dealFrame(0);
  render();
  const start = performance.now();
  function frame(now) {
    const elapsed = Math.max(0, now - start);
    if (elapsed >= dealDuration) {
      distribution = null;
      busy = false;
      render();
      return;
    }
    const previous = distribution.landed;
    distribution = dealFrame(elapsed);
    if (previous !== distribution.landed) render();
    else paint();
    animation = requestAnimationFrame(frame);
  }
  animation = requestAnimationFrame(frame);
}

function pointer(event) {
  const rect = stage.getBoundingClientRect();
  return [(event.clientX - rect.left) * 100 / rect.width, (event.clientY - rect.top) * 100 / rect.height];
}

// Come in Scopa: dopo 200 ms un secondo reale vale tre secondi di presentazione.
// La parte già accelerata resta acquisita anche se si rilascia prima della raccolta.
function presentationTime(now = performance.now()) {
  return now + timeBonus + (hold ? 2 * Math.max(0, now - hold.fastFrom) : 0);
}

function scheduleCollection() {
  if (!exposure) return;
  clearTimeout(trickTimer);
  const now = performance.now();
  const remaining = Math.max(0, exposure.end - presentationTime(now));
  const normal = hold ? Math.min(remaining, Math.max(0, hold.fastFrom - now)) : remaining;
  trickTimer = setTimeout(exposure.collect, normal + (remaining - normal) / 3);
}

function releaseHold() {
  if (!hold) return;
  const pointer = hold.pointer;
  timeBonus += 2 * Math.max(0, performance.now() - hold.fastFrom);
  hold = null;
  if (stage.hasPointerCapture(pointer)) stage.releasePointerCapture(pointer);
  scheduleCollection();
}

function endNpcPresentation() {
  releaseHold();
  npcPresentation = false;
  timeBonus = 0;
}

stage.addEventListener('pointerdown', event => {
  if (!npcPresentation || hold || rules.open || reducedMotion.matches || event.target !== canvas ||
      event.button !== 0 || !event.isPrimary || !dropArea(...pointer(event))) return;
  event.preventDefault();
  hold = { pointer: event.pointerId, fastFrom: performance.now() + 200 };
  stage.setPointerCapture(event.pointerId);
  scheduleCollection();
});

function beginDrag(event, id, position) {
  if (event.button !== 0 || busy || drag) return;
  event.preventDefault();
  const [x, z] = pointerPlace(...pointer(event));
  drag = {
    id, pointer: event.pointerId, x: event.clientX, y: event.clientY,
    moving: false, position, place: position, offset: [position[0] - x, position[2] - z],
  };
  stage.setPointerCapture(event.pointerId);
}

stage.addEventListener('pointermove', event => {
  if (drag?.pointer !== event.pointerId) return;
  drag.moving ||= Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 5;
  if (!drag.moving) return;
  stage.classList.add('dragging');
  stage.classList.toggle('over-play-zone', dropArea(...pointer(event)));
  const [x, z] = pointerPlace(...pointer(event));
  drag.place = [x + drag.offset[0], .022, z + drag.offset[1]];
  paint();
});

stage.addEventListener('pointerup', event => {
  if (hold?.pointer === event.pointerId) { releaseHold(); return; }
  if (drag?.pointer !== event.pointerId) return;
  const { id, moving, position, place } = drag;
  cancelDrag();
  if (!moving || dropArea(...pointer(event))) void playCard(0, id, moving ? place : position);
  else paint();
});

for (const name of ['pointercancel', 'lostpointercapture']) {
  stage.addEventListener(name, event => {
    if (hold?.pointer === event.pointerId) releaseHold();
    if (drag?.pointer === event.pointerId) { cancelDrag(); paint(); }
  });
}

async function playCard(seat, id, from) {
  if (!entered || lobby.open || busy || !active || !gl || gl.isContextLost() || rules.open) return;
  const before = save.state;
  const token = generation;
  busy = true;
  const committed = await save.change(state => play(state, seat, id));
  if (token !== generation) return;
  const trick = committed && before.phase === 'risposta' ? save.state.history.at(-1) : null;
  if (!committed || (reducedMotion.matches && !trick)) {
    busy = false;
    if (committed) contact(164);
    render();
    return;
  }
  motion = { before, id, seat, from, progress: 0 };
  npcPresentation = seat === 1;

  function land() {
    motion.progress = 1;
    contact(164);
    if (trick) {
      motion.trick = trick;
      render();
      function collect() {
        exposure = null;
        function landedInPile() {
          motion = null;
          if (trick.draws.length && !reducedMotion.matches) presentDraws(before, trick.draws, finish);
          else finish();
        }
        if (reducedMotion.matches) return landedInPile();
        byId('trick-lead').hidden = byId('trick-reply').hidden = true;
        const start = presentationTime();
        function gather(now) {
          motion.collect = Math.min(1, (presentationTime(now) - start) / 240);
          paint();
          if (motion.collect < 1) animation = requestAnimationFrame(gather);
          else landedInPile();
        }
        animation = requestAnimationFrame(gather);
      }
      exposure = { end: presentationTime() + trickDuration, collect };
      scheduleCollection();
    } else finish();
  }

  function finish() {
    endNpcPresentation();
    motion = null;
    busy = false;
    if (save.state.phase === 'finita' && !reducedMotion.matches) presentCount();
    else render();
  }

  if (reducedMotion.matches) {
    land();
    return;
  }
  render();
  const start = presentationTime();
  function frame(now) {
    motion.progress = Math.max(0, Math.min(1, (presentationTime(now) - start) / 225));
    if (motion.progress < 1) {
      paint();
      animation = requestAnimationFrame(frame);
    } else {
      land();
    }
  }
  animation = requestAnimationFrame(frame);
}

function openLobby(resume) {
  cancelPresentation();
  byId('saved-menu').hidden = !resume;
  byId('levels').hidden = resume;
  byId('saved-level').textContent = 'Smazzata salvata · Difficoltà ' + save.difficulty;
  byId('replace-warning').hidden = !save.started;
  byId('cancel-start').hidden = !save.started;
  byId('levels').elements.difficulty.value = save.difficulty;
  if (!lobby.open) lobby.showModal();
}
function enter() {
  entered = true;
  lobby.close();
  byId('level-label').textContent = 'Difficoltà ' + save.difficulty;
}
byId('new-game').addEventListener('click', () => openLobby(false));
byId('rematch-now').addEventListener('click', () => openLobby(false));
byId('replace').addEventListener('click', () => openLobby(false));
byId('resume').addEventListener('click', async () => {
  const token = generation;
  const resumed = await save.resume();
  if (token !== generation) return;
  if (!resumed) { openLobby(false); return; }
  enter();
  render();
});
function cancelStart() {
  if (entered && save.started) { enter(); render(); }
  else if (save.started) openLobby(true);
}
byId('cancel-start').addEventListener('click', cancelStart);
// Repeated native dismissals may produce a non-cancelable cancel event.
lobby.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  const dialog = event.currentTarget;
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
});
lobby.addEventListener('cancel', event => { event.preventDefault(); cancelStart(); });
byId('levels').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  busy = true;
  const token = generation;
  const level = byId('levels').elements.difficulty.value;
  const committed = await save.change(state => state.phase === 'finita'
    ? rematch(state) : newMatch(crypto.getRandomValues(new Uint32Array(1))[0]), level);
  if (token !== generation) return;
  busy = false;
  if (!committed) return;
  enter();
  disposeScene();
  presentDeal();
});

reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) releaseHold();
  if (reducedMotion.matches && counting) {
    stopCounting();
    render();
  }
});
document.addEventListener('pointerdown', unlockAudio);
document.addEventListener('keydown', unlockAudio);
sound.addEventListener('click', () => {
  muted = !muted;
  sound.setAttribute('aria-pressed', String(muted));
  if (!muted) unlockAudio();
});
byId('book').addEventListener('click', () => {
  clearTimeout(timer);
  rules.showModal();
});
rules.addEventListener('close', render);
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  delete canvas.dataset.webgl;
  cancelPresentation();
  scene = null;
  render();
});
canvas.addEventListener('webglcontextrestored', () => {
  gl = canvas.getContext('webgl');
  sceneFailed = false;
  render();
});
addEventListener('pagehide', () => {
  pageVisit++;
  active = false;
  cancelPresentation();
  disposeScene();
});
addEventListener('pageshow', async event => {
  if (!event.persisted) return;
  const resumedVisit = pageVisit;
  await save.refresh();
  if (resumedVisit !== pageVisit) return;
  active = true;
  render();
});
new ResizeObserver(paint).observe(canvas);
openLobby(save.started);
