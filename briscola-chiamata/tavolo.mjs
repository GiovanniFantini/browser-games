import { cards, suits, viewFor, legalActions } from './partita.mjs';
import { choose } from './avversario.mjs';
import { openTable } from './salvataggio.mjs';
import { createScene } from './scena.mjs';

const byId = id => document.getElementById(id);
const names = ['Tu', 'Ada', 'Bruno', 'Clara', 'Dario'];
const rankName = rank => cards['denari-' + rank].label.split(' di ')[0];
const indices = { 1:'A', 10:'R', 9:'C', 8:'F' };
const capitalize = text => text[0].toUpperCase() + text.slice(1);
const signed = value => value > 0 ? '+' + value : String(value);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const rules = byId('rules');
const lobby = byId('lobby');
let entered = false, lobbyState, requestedLobby = null;
const drop = byId('drop-zone');
const canvas = byId('table');
const seatNodes = [];
const artwork = new Map();
const actionMap = new WeakMap();
const suppressClick = new WeakSet();
const motionClones = new Set();
let table, stateRef, view, scene, audio, pending, grip, displayTrick, playedOrigin;
let busy = false, active = true, muted = false, accelerated = false, hold, holdPointer;
let lifecycle = 0, sceneMessage = '', actionMessage = '';
let lastTargetKey = '', chosenTarget = 0;
let showingResult = false, focusBookmark = null, dealGesture = null;
const uiKey = 'browser-games.briscola-chiamata.audio';
try { muted = localStorage.getItem(uiKey) === 'off'; } catch { /* Preferenza per questa visita. */ }

function node(tag, className = '', content = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== '') element.textContent = content;
  return element;
}

function asset(id, symbol = false) {
  const key = symbol ? 'seme-' + id : id;
  if (!artwork.has(key)) {
    const image = document.createElement('canvas');
    const art = globalThis.BriscolaArt;
    image.width = symbol ? 72 : art.width;
    image.height = symbol ? 72 : art.height;
    const ctx = image.getContext('2d');
    if (symbol) art.drawSuit(ctx, id, 36, 36, .86);
    else art.drawFace(ctx, cards[id]);
    artwork.set(key, image.toDataURL());
  }
  const image = document.createElement('img');
  image.src = artwork.get(key);
  image.alt = '';
  image.draggable = false;
  return image;
}

function object(className, action, label, enabled) {
  const button = node('button', className);
  button.type = 'button';
  button.disabled = !enabled;
  button.setAttribute('aria-label', label);
  button.title = label;
  bindAction(button, action);
  return button;
}

function bindAction(button, action) {
  button.dataset.action = action.type;
  for (const [field, value] of Object.entries(action)) {
    if (field !== 'type') button.dataset[field] = String(value);
  }
  actionMap.set(button, action);
}

function updateAudio() {
  const button = byId('audio');
  button.setAttribute('aria-pressed', String(muted));
  button.setAttribute('aria-label', muted ? 'Attiva audio' : 'Silenzia audio');
  button.title = button.getAttribute('aria-label');
}
function unlock() {
  if (!muted && globalThis.AudioContext) {
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
    } catch { /* Audio facoltativo. */ }
  }
}
function sound(type) {
  if (muted || audio?.state !== 'running') return;
  const oscillator = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(type === 'bid' ? 490 : 250, now);
  oscillator.frequency.exponentialRampToValueAtTime(82, now + .065);
  gain.gain.setValueAtTime(.052, now);
  gain.gain.exponentialRampToValueAtTime(.0001, now + .08);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(now);
  oscillator.stop(now + .08);
  oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
}
function notice() {
  byId('notice').textContent = [table?.message, sceneMessage, actionMessage].filter(Boolean).join(' ');
}
function paintScene() {
  if (!active || !view || sceneMessage) return;
  try {
    scene ??= createScene(canvas);
    scene.draw(view);
  } catch {
    scene?.dispose();
    scene = null;
    sceneMessage = 'Grafica WebGL indisponibile. Il tavolo usa la vista semplificata.';
    notice();
  }
}
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  scene?.dispose();
  scene = null;
  sceneMessage = 'Ripristino della grafica del tavolo in corso.';
  notice();
});
canvas.addEventListener('webglcontextrestored', () => { sceneMessage = ''; paintScene(); notice(); });
new ResizeObserver(paintScene).observe(canvas);

for (const [seat, name] of names.entries()) {
  const place = node('div', 'seat');
  place.dataset.seat = String(seat);
  const backs = node('div', 'backs');
  backs.setAttribute('aria-hidden', 'true');
  backs.hidden = seat === 0;
  const plaque = node('span', 'seat-plaque', name);
  const detail = node('span', 'seat-detail');
  const pennant = node('span', 'seat-pennant');
  pennant.hidden = true;
  const dealer = node('span', 'dealer-chip', 'Mazziere');
  place.append(backs, plaque, detail, pennant, dealer);
  byId('seats').append(place);
  seatNodes.push({ place, backs, detail, pennant, dealer });
}

function renderSeats(newCard) {
  for (const [seat, { place, backs, detail, pennant, dealer }] of seatNodes.entries()) {
    const count = view.counts[seat];
    place.dataset.count = String(count);
    place.classList.toggle('active', !displayTrick && !view.result && !['redeal','reveal'].includes(view.phase) && seat === view.turn);
    const descriptions = [];
    if (seat !== 0) descriptions.push(count + (count === 1 ? ' carta' : ' carte'));
    if (seat === view.dealer) descriptions.push('mazziere');
    if (seat === view.caller) descriptions.push(view.revealed === seat ? 'solista' : 'chiamante');
    else if (seat === view.revealed) descriptions.push('socio');
    else if (view.phase === 'auction' && view.passed.includes(seat)) descriptions.push('passo');
    dealer.hidden = seat !== view.dealer;
    const team = seat === view.caller || seat === view.revealed;
    const leader = (view.phase === 'auction' || view.phase === 'declare') && view.bid?.seat === seat;
    pennant.hidden = !team && !leader;
    pennant.textContent = team ? (view.caller === view.revealed ? 'Solista' : seat === view.caller ? 'Chiamante' : 'Socio')
      : leader ? rankName(view.bid.rank) + ' · ' + view.bid.target : '';
    pennant.classList.toggle('team', team);
    if (team && newCard && newCard === view.calledCard && !reduced.matches) {
      pennant.animate([{opacity:0},{opacity:1}],{delay:240,duration:160,fill:'backwards'});
    }
    detail.textContent = descriptions.filter(item => item !== 'mazziere' && (!team || !['solista','socio','chiamante'].includes(item))).join(' · ');
    place.setAttribute('aria-label', [names[seat], ...descriptions].join(', '));
    if (seat !== 0 && backs.childElementCount !== count) {
      backs.replaceChildren(...Array.from({ length: count }, (_, index) => {
        const back = node('i', 'back-card');
        back.style.transform = 'rotate(' + ((index - (count - 1) / 2) * 3) + 'deg)';
        return back;
      }));
    }
  }
}

const pilePositions = [
  [50,79,1,0,45], [26,54,-7,-45,10], [39,19,-4,-22,-40],
  [61,19,4,22,-40], [74,54,7,45,10],
];
function renderCenter(newCard) {
  const plays = displayTrick?.plays ?? view.trick;
  const center = byId('center');
  center.replaceChildren();
  if (!plays.length) {
    let title, subtitle, mark;
    if (view.phase === 'auction' || view.phase === 'declare') {
      title = view.bid ? rankName(view.bid.rank) + ' a ' + view.bid.target : 'Asta al rango';
      subtitle = view.bid ? (view.bid.seat === 0 ? 'La tua offerta' : 'Offerta di ' + names[view.bid.seat]) : 'Obiettivo iniziale · 61 punti';
      mark = view.bid ? node('span', 'bid-rank', indices[view.bid.rank] || String(view.bid.rank)) : node('span', 'center-mark');
    } else if (view.phase === 'play') {
      title = 'Presa ' + (view.history.length + 1);
      subtitle = view.turn === 0 ? 'Apri tu' : 'Apre ' + names[view.turn];
    } else if (view.phase === 'redeal') {
      title = 'Tutti hanno passato';
      subtitle = 'La mano si ridistribuisce';
    } else if (view.phase === 'finished') {
      const [,outcome] = instruction();
      title = outcome;
      subtitle = 'Cinque mani concluse · '+signed(view.scores[0])+' punti in classifica';
    } else {
      title = view.result.delta[0] > 0 ? 'Hai vinto la mano' : 'Hai perso la mano';
      subtitle = contractSummary();
    }
    if (mark) center.append(mark);
    center.append(node('p','center-title',title),node('p','center-detail',subtitle));
    if (view.result) {
      const {partner, won, points, target, delta} = view.result;
      const team = [names[view.caller], ...(partner === null ? [] : [names[partner]])].join(' e ');
      const heading = view.phase === 'finished' ? 'Classifica finale' : 'Mano ' + view.handNumber + ' di 5 conclusa';
      const outcome = (won ? 'Contratto vinto' : 'Vince la difesa') + ' · ' + team + ' · ' + points + ' su ' + target;
      center.replaceChildren(node('p','center-title',heading), node('p','center-detail',outcome));
      if (view.phase === 'finished') {
        const highest = Math.max(...view.scores);
        center.append(node('p','center-detail','Primo posto · ' + names.filter((_,seat) => view.scores[seat] === highest).join(' e ')));
      }
      const ranking = node('table','standings');
      ranking.setAttribute('aria-label','Classifica dopo ' + view.handNumber + ' mani');
      const header = ranking.createTHead().insertRow();
      for (const label of ['Posto','Giocatore','Ruolo','Mano','Totale']) header.append(node('th','',label));
      const body = ranking.createTBody();
      for (const seat of standings()) {
        const row = body.insertRow();
        if (seat === 0) row.className = 'my-score';
        const place = 1 + view.scores.filter(score => score > view.scores[seat]).length;
        const role = seat === view.caller ? (partner === null ? 'Solista' : 'Chiamante') : seat === partner ? 'Socio' : 'Difesa';
        for (const value of [place + '°',names[seat],role,signed(delta[seat]),signed(view.scores[seat])]) row.insertCell().textContent = value;
      }
      center.append(ranking);
    }
  }
  const figures = plays.map(({seat, card}, index) => {
    const figure = node('figure', 'played' + (card === newCard && !reduced.matches ? ' enter' : ''));
    const [left, top, angle, dx, dy] = pilePositions[seat];
    if (card) figure.dataset.card = card;
    if (card && !view.blind && card === view.calledCard) figure.classList.add('called-card');
    figure.dataset.seatPlay = String(seat);
    figure.setAttribute('aria-label', (index + 1) + '. ' + names[seat] + ', ' + (card ? cards[card].label : 'carta coperta'));
    figure.style.left = left + '%';
    figure.style.top = top + '%';
    figure.style.setProperty('--angle', angle + 'deg');
    figure.style.setProperty('--from-x', dx + 'px');
    figure.style.setProperty('--from-y', dy + 'px');
    figure.append(card ? asset(card) : node('span','covered-card'), node('figcaption','', (index + 1) + ' · ' + names[seat]));
    return figure;
  });
  byId('trick').replaceChildren(...figures);
  if (newCard && playedOrigin?.card === newCard && !reduced.matches) {
    const figure = figures.find(item => item.dataset.card === newCard);
    if (figure) {
      // Il centro finale dipende dal posto. La carta visibile è anche quella animata.
      const box = drop.getBoundingClientRect();
      const [x,y] = pilePositions[0];
      const source = playedOrigin.box;
      figure.style.setProperty('--from-x',(source.left + source.width/2 - box.left - box.width*x/100) + 'px');
      figure.style.setProperty('--from-y',(source.top + source.height/2 - box.top - box.height*y/100) + 'px');
    }
  }
  byId('exposure').hidden = !displayTrick;
  if (displayTrick) {
    const winner = displayTrick.winner === 0 ? 'Presa tua' : 'Presa di ' + names[displayTrick.winner];
    const firstReveal = view.rules === 2 && view.history.length === 1;
    const message = firstReveal ? ['Briscola a ' + view.trump] : [];
    if (displayTrick.plays.some(play => play.card === view.calledCard)) {
      message.push(view.revealed === view.caller ? names[view.caller] + ' in solitaria' : 'Socio: ' + names[view.revealed]);
    }
    message.push(winner + ' · ' + displayTrick.points + ' punti');
    byId('exposure').textContent = message.join(' · ');
  }
}

const roleText = { caller:'Sei il chiamante', partner:'Sei il socio', defender:'Sei in difesa', solo:'Giochi in solitaria' };
function renderHand(canAct) {
  byId('hand-count').textContent = view.hand.length + (view.hand.length === 1 ? ' carta' : ' carte');
  byId('role').textContent = view.role === 'partner' ? 'Sei il socio di ' + names[view.caller] : view.role ? roleText[view.role] : '';
  if (view.blind && view.caller === 0) byId('role').textContent += ' · ' + cards[view.calledCard].label;
  const ordered = [...view.hand].sort((a,b) => suits.indexOf(cards[a].suit) - suits.indexOf(cards[b].suit) || cards[b].strength - cards[a].strength);
  const hand = ordered.map((id, index) => {
    const button = object('hand-card', {type:'play', card:id}, cards[id].label, canAct && view.phase === 'play');
    const offset = index - (ordered.length - 1) / 2;
    button.style.setProperty('--angle', (offset * .9) + 'deg');
    button.style.setProperty('--lift', (Math.abs(offset) * .75) + 'px');
    button.append(asset(id));
    return button;
  });
  byId('hand').replaceChildren(...(hand.length ? hand : [node('p','empty-hand','Hai giocato tutte le carte.')]));
}

function contractSummary() {
  const { won, points, target, delta, partner } = view.result;
  const role = view.caller === 0 ? (partner === null ? 'Solista' : 'Chiamante') : partner === 0 ? 'Socio' : 'Difesa';
  return (won ? 'Contratto mantenuto' : 'Contratto mancato') + ' · ' + points + ' su ' + target +
    ' richiesti. ' + role + ' · ' + signed(delta[0]) + ' in classifica.';
}

function instruction() {
  if (displayTrick) return ['Presa completa', displayTrick.winner === 0 ? 'Prendi tu' : 'Prende ' + names[displayTrick.winner], displayTrick.points + ' punti nella presa.'];
  const mine = view.turn === 0, who = names[view.turn];
  if (view.phase === 'auction') return [
    view.bid?.rank === 2 ? 'Asta ai punti' : 'Asta al rango',
    mine ? (view.bid?.rank===2?'Tocca a te · Offri punti o passa':'Tocca a te · Chiama un rango o passa') : 'Offre ' + who,
    mine ? (view.bid?.rank === 2 ? 'Scegli il totale da chiamare, oppure passa.' : 'Clicca la carta del rango che vuoi chiamare oppure passa.') : 'È il turno di ' + who + '.',
  ];
  if (view.phase === 'declare') return ['Asta aggiudicata',mine ? 'Tocca a te · Scegli il seme' : 'Dichiara ' + who, mine ? 'Clicca il seme della carta chiamata.' : 'Il chiamante sceglie il seme.'];
  if (view.phase === 'reveal') return ['Prima presa', 'Si rivela il seme', 'Le cinque carte sono sul panno.'];
  if (view.phase === 'play') return ['Presa ' + (view.history.length + 1) + ' di 8',(view.blind ? 'Al buio · ' : '') + (mine ? 'Tocca a te · Clicca una carta' : 'Gioca ' + who), mine ? 'Clicca una carta della tua mano.' : 'Tieni premuto il panno per accelerare.'];
  if (view.phase === 'redeal') return ['Asta chiusa','Nuova distribuzione','I cinque passi lasciano invariata la classifica.'];
  if (view.phase === 'finished') {
    const maximum = Math.max(...view.scores);
    const winners = names.filter((_,seat) => view.scores[seat] === maximum);
    const place = 1 + view.scores.filter(score => score > view.scores[0]).length;
    const shared = view.scores.filter(score => score === view.scores[0]).length > 1;
    const outcome = place === 1 ? (shared ? 'Hai vinto a pari merito' : 'Hai vinto la sessione')
      : 'Hai perso · ' + place + '° posto' + (shared ? ' a pari merito' : '');
    return ['Quinta mano conclusa', outcome, contractSummary() + ' Primo posto a ' + winners.join(' e ') + '.'];
  }
  return ['Mano conclusa','Mano ' + view.handNumber + ' conclusa',contractSummary()];
}

function pointControls(parent, enabled) {
  const minimum = view.bid.target + 1;
  const targetKey = [view.handNumber, view.auction.length,minimum].join('/');
  if (lastTargetKey !== targetKey) {
    chosenTarget = minimum;
    lastTargetKey = targetKey;
  }
  const stake = node('div','stake');
  const chip = object('token', {type:'bid',rank:2,target:chosenTarget}, 'Offri ' + chosenTarget + ' punti', enabled);
  function adjust(by) {
    chosenTarget = Math.min(120, Math.max(minimum, chosenTarget + by));
    bindAction(chip, {type:'bid',rank:2,target:chosenTarget});
    chip.textContent = 'Offri ' + chosenTarget;
    chip.setAttribute('aria-label','Offri ' + chosenTarget + ' punti');
    chip.title = chip.getAttribute('aria-label');
    for (const [change, button] of increments) {
      const atLimit = change < 0 ? chosenTarget === minimum : chosenTarget === 120;
      if (atLimit && button === document.activeElement) chip.focus({ preventScroll:true });
      button.disabled = !enabled || atLimit;
    }
  }
  function changeButton(change) {
    const unit = node('button','increment',(change > 0 ? '+' : '') + change);
    unit.type = 'button';
    unit.title = change < 0 ? 'Riduci di un punto' : 'Aumenta di ' + change + (change === 1 ? ' punto' : ' punti');
    unit.setAttribute('aria-label', unit.title);
    unit.addEventListener('click',() => adjust(change));
    return unit;
  }
  chip.addEventListener('wheel', event => { if (!enabled) return; event.preventDefault(); adjust(event.deltaY < 0 ? 1 : -1); }, { passive:false });
  const increments = new Map([-1,1,5,10].map(change => [change,changeButton(change)]));
  adjust(0);
  stake.append(increments.get(-1),chip,increments.get(1),increments.get(5),increments.get(10));
  parent.append(stake);
}

function renderPanel(canAct) {
  const [phaseLabel,title,status] = instruction();
  byId('phase-label').textContent = phaseLabel;
  byId('panel-title').textContent = title;
  byId('status').textContent = status;
  const actions = byId('actions');
  actions.replaceChildren();
  if (displayTrick || !canAct) return;
  const legal = canAct ? legalActions(view) : [];
  if (view.phase === 'auction') {
    if (view.bid?.rank === 2) pointControls(actions,canAct);
    else {
      const samples = node('div','samples');
      for (const {rank} of legal.filter(action => action.type === 'bid')) {
        const sample = object('sample',{type:'bid',rank,target:61}, 'Chiama ' + rankName(rank), legal.some(a => a.rank === rank));
        sample.append(node('b','',indices[rank] ?? String(rank)),node('small','',rankName(rank)));
        samples.append(sample);
      }
      actions.append(samples);
    }
    const pass = object('token pass',{type:'pass'},'Passa per questa asta',canAct);
    pass.textContent = 'Passo';
    actions.append(pass);
  } else if (view.phase === 'declare' && canAct) {
    const choices = node('div','suits');
    for (const action of legal) {
      const { suit, rank } = action;
      const solo = view.hand.includes(suit + '-' + view.bid.rank);
      const label = rank ? rankName(rank) + ' di ' + suit + ' · obbligato'
        : solo ? suit + ' · gioca da solo' : suit;
      const button = object('suit', action, 'Chiama ' + label, true);
      button.append(asset(suit,true),node('span','',label));
      choices.append(button);
    }
    actions.append(choices);
  } else if (legal.some(action => action.type === 'next')) {
    const button = object('new-deal',{type:'next'},'Distribuisci',true);
    button.textContent = view.phase === 'finished' ? 'Rivincita' : view.phase === 'redeal' ? 'Ridistribuisci' : 'Mano successiva';
    button.setAttribute('aria-label',button.textContent);
    actions.append(button);
  }
}

function standings() {
  return names.map((_,seat) => seat).sort((a,b) => view.scores[b] - view.scores[a]);
}
function renderRecord() {
  const contract = byId('contract');
  const ticket = byId('contract-ticket');
  ticket.hidden = !view.calledCard && !view.blind;
  ticket.replaceChildren();
  contract.replaceChildren();
  if (view.blind) {
    const label = rankName(view.calledRank) + (view.calledRank !== view.bid.rank ? ' obbligato' : '');
    const summary = names[view.caller] + ' · ' + label + ' a ' + view.bid.target + ' · Prima presa al buio';
    ticket.textContent = contract.textContent = summary;
  } else if (view.calledCard) {
    const title = node('div', 'ticket-caption');
    title.append(node('small','','Chiama ' + names[view.caller]),node('strong','',cards[view.calledCard].label));
    ticket.append(asset(view.trump,true),title,node('span','ticket-points',view.bid.target + ' pt'));
    const icon = asset(view.trump,true);
    icon.className = 'seal-img';
    contract.append(icon, document.createTextNode(cards[view.calledCard].label + ' · ' + view.bid.target + ' punti'));
  } else {
    contract.textContent = view.bid ? rankName(view.bid.rank) + ' a ' + view.bid.target + ' · ' + names[view.bid.seat] : 'Ancora da assegnare';
  }
  byId('partners').textContent = view.caller === null ? '' :
    (view.caller === 0 ? 'Chiami tu' : 'Chiama ' + names[view.caller]) + ' · ' + (view.revealed === null ? 'socio ancora nascosto' :
      view.revealed === view.caller ? 'in solitaria' : view.revealed === 0 ? 'il socio sei tu' : 'socio ' + names[view.revealed]);
  const log = byId('auction-log');
  let rows;
  if (view.phase === 'auction' || view.phase === 'declare' || view.phase === 'redeal') {
    byId('log-title').textContent = 'Verbale d’asta';
    rows = [...view.auction].reverse().map(action => [names[action.seat],action.type === 'pass' ? 'Passo' : rankName(action.rank) + ' a ' + action.target]);
  } else {
    byId('log-title').textContent = 'Prese raccolte';
    rows = view.history.map((trick,index) => [(index + 1) + '. ' + names[trick.winner], trick.points + ' punti']).reverse();
  }
  log.replaceChildren(...rows.map(([left,right]) => {
    const row = node('div','log-line');
    row.append(node('span','',left),node('span','',right));
    return row;
  }));
  if (!rows.length) log.textContent = (view.blind || view.calledCard) ? 'In corso la prima presa.' : 'In attesa della prima offerta.';
  const showDelta = view.result && !displayTrick;
  byId('scores').replaceChildren(...standings().map(seat => {
      const name = names[seat], score = view.scores[seat];
      const line = node('li');
      line.append(node('span','',name),node('span','',signed(score) + (showDelta ? ' (' + signed(view.result.delta[seat]) + ')' : '')));
      return line;
    }));
  if (showDelta && !showingResult) byId('scorebook').open = true;
  showingResult = Boolean(showDelta);
}

function inputKey(control) {
  const action = actionMap.get(control);
  if (action) return [action.type, action.card, action.rank, action.suit].join('/');
  return control.id || control.title;
}

function rememberFocus() {
  const focused = document.activeElement;
  if (focused === byId('panel-title')) return;
  const group = focused?.closest('#actions, #hand');
  if (!group) { focusBookmark = null; return; }
  const controls = [...group.querySelectorAll('button,input')];
  focusBookmark = { key:inputKey(focused), index:controls.indexOf(focused), group:group.id };
}

function restoreFocus() {
  if (!focusBookmark) return;
  const { group, key, index } = focusBookmark;
  const enabled = selector => [...byId(selector).querySelectorAll('button:enabled,input:enabled')];
  const controls = enabled(group);
  const next = controls.find(control => inputKey(control) === key)
    ?? controls[Math.max(0, Math.min(index, controls.length - 1))]
    ?? enabled(group === 'hand' ? 'actions' : 'hand')[0]
    ?? byId('panel-title');
  next.focus({ preventScroll:true });
}

function render(newCard) {
  if (!view || !active) return;
  rememberFocus();
  const stage = byId('stage');
  stage.dataset.phase = view.phase;
  stage.dataset.turn = String(view.turn);
  const canAct = view.turn === 0 && !busy && !displayTrick;
  byId('hand-number').textContent = 'Mano ' + view.handNumber + ' di 5';
  byId('level-label').textContent = capitalize(table.difficulty);
  byId('folio').textContent = String(view.handNumber).padStart(2,'0') + ' / 05';
  renderSeats(newCard);
  renderCenter(newCard);
  renderHand(canAct);
  renderPanel(canAct);
  renderRecord();
  restoreFocus();
  paintScene();
  notice();
}

function clearTimer() {
  if (pending) clearTimeout(pending.id);
  pending = null;
}
function arm(delay, callback) {
  clearTimer();
  const speed = accelerated ? 4 : 1;
  const ticket = { delay, speed, start:performance.now(), callback };
  ticket.id = setTimeout(() => {
    if (pending !== ticket) return;
    pending = null;
    callback();
  }, delay / speed);
  pending = ticket;
}
function accelerate(fast) {
  if (accelerated === fast) return;
  accelerated = fast;
  if (pending) {
    const remaining = Math.max(0, pending.delay - (performance.now() - pending.start) * pending.speed);
    arm(remaining,pending.callback);
  }
}
function stopHold() {
  clearTimeout(hold);
  holdPointer = null;
  accelerate(false);
}
function advance() {
  if (!entered || lobby.open || !active || busy || pending || !view || document.hidden || rules.open || byId('ledger').open) return;
  if (displayTrick) {
    arm(reduced.matches ? 750 : 1500, () => {
      displayTrick = null;
      render();
      advance();
    });
  } else if (view.phase === 'reveal') {
    const expected = stateRef;
    arm(1100, () => { void commit(expected.turn, {type:'reveal'}, expected); });
  } else if (view.turn !== 0 && ['auction','declare','play'].includes(view.phase)) {
    const expected = stateRef, seat = view.turn;
    const decision = choose(viewFor(expected,seat),table.difficulty);
    arm(reduced.matches ? 125 : 840, () => { void commit(seat,decision,expected); });
  }
}
function sameDeal(a,b) {
  return a && a.handNumber === b.handNumber && a.dealer === b.dealer;
}
function synchronize() {
  if (!table || !active || busy) return;
  if (!table.saved && (entered || (lobby.open && lobbyState !== table.state))) {
    entered = false;
    requestedLobby = null;
    showLobby(false);
  } else if (requestedLobby !== null) {
    const resume = requestedLobby;
    requestedLobby = null;
    showLobby(resume);
  } else if (lobby.open && !byId('saved-game').hidden && lobbyState !== table.state) {
    showLobby(true);
  }
  let newest;
  if (stateRef !== table.state) {
    clearTimer();
    cancelGrip(false);
    const before = view;
    stateRef = table.state;
    view = viewFor(stateRef,0);
    displayTrick = null;
    if (sameDeal(before,view)) {
      if (view.history.length === before.history.length + 1 && !view.trick.length) {
        displayTrick = view.history.at(-1);
        newest = displayTrick.plays.at(-1).card;
      } else if (view.trick.length === before.trick.length + 1) newest = view.trick.at(-1).card;
    } else {
      lastTargetKey = '';
    }
    render(newest);
  } else {
    paintScene();
    notice();
  }
  advance();
}
async function commit(seat,action,expected) {
  if (busy || lobby.open || !entered || !active || stateRef !== expected || !action || table.state !== expected) return;
  if (expected.phase === 'finished' && action.type === 'next') { showLobby(false); return; }
  busy = true;
  clearTimer();
  actionMessage = '';
  try {
    if (await table.act(seat,action,expected) && active) sound(action.type);
  } catch {
    actionMessage = 'La mossa non è stata completata. Riprova.';
  } finally {
    busy = false;
    if (active) synchronize();
    playedOrigin = null;
  }
}
async function refresh() {
  if (!table || !active) return;
  const visit = lifecycle;
  try { await table.refresh(); }
  catch { actionMessage = 'Impossibile rileggere il salvataggio locale.'; }
  if (visit === lifecycle && active) synchronize();
}

function inside(x,y) {
  const box = drop.getBoundingClientRect();
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}
function cloneObject(source, box) {
  const clone = source.cloneNode(true);
  clone.removeAttribute('id');
  const action = actionMap.get(source);
  if (view.blind && action?.type === 'play' && cards[action.card].value === view.calledRank) {
    clone.replaceChildren(node('span','covered-card'));
    clone.removeAttribute('title');
    clone.removeAttribute('aria-label');
  }
  for (const key of Object.keys(clone.dataset)) delete clone.dataset[key];
  clone.classList.remove('drag-source');
  clone.classList.add('drag-ghost');
  clone.disabled = true;
  clone.tabIndex = -1;
  clone.setAttribute('aria-hidden','true');
  Object.assign(clone.style,{ left:box.left+'px', top:box.top+'px', width:box.width+'px', height:box.height+'px', maxWidth:'none' });
  document.body.append(clone);
  motionClones.add(clone);
  return clone;
}
function discard(clone) {
  if (!clone) return;
  clone.remove();
  motionClones.delete(clone);
}
function glide(clone,box,toX,toY) {
  if (!clone) return;
  if (reduced.matches || !clone.animate) { discard(clone); return; }
  const animation = clone.animate([
    {left:box.left+'px',top:box.top+'px',opacity:.88},
    {left:toX+'px',top:toY+'px',opacity:.03},
  ],{duration:210,easing:'ease-out'});
  animation.onfinish = animation.oncancel = () => discard(clone);
}
function fly(source) {
  if (reduced.matches) return;
  const start = source.getBoundingClientRect(), end = drop.getBoundingClientRect();
  const clone = cloneObject(source,start);
  glide(clone,start,end.left+(end.width-start.width)/2,end.top+(end.height-start.height)/2);
}
function cancelGrip(animateBack) {
  if (!grip) return;
  const { source, clone, box, pointer, moved } = grip;
  grip = null;
  if (moved || animateBack) suppressClick.add(source);
  source.classList.remove('drag-source');
  drop.classList.remove('targeted');
  if (source.hasPointerCapture(pointer)) source.releasePointerCapture(pointer);
  if (animateBack && clone) glide(clone,clone.getBoundingClientRect(),box.left,box.top);
  else discard(clone);
}
// Due pressioni ravvicinate nello stesso punto possono colpire due oggetti diversi
// quando il mazzo viene sostituito dalle carte campione della nuova mano.
function markDealGesture(action,x,y) {
  if (action.type === 'next') dealGesture = {x,y,until:performance.now() + 500};
}
function repeatedDealGesture(event) {
  return view?.phase === 'auction' && dealGesture && performance.now() <= dealGesture.until
    && Math.hypot(event.clientX - dealGesture.x,event.clientY - dealGesture.y) <= 10;
}
document.addEventListener('pointerdown',event => {
  if (lobby.open) return;
  unlock();
  if (!event.isPrimary || event.button !== 0 || !active) return;
  const source = event.target.closest('button[data-action]');
  if (source && !source.disabled && !grip && !busy && !displayTrick) {
    if (repeatedDealGesture(event)) {
      suppressClick.add(source);
      event.preventDefault();
      return;
    }
    suppressClick.delete(source);
    grip = {source, pointer:event.pointerId, x:event.clientX, y:event.clientY,
      box:source.getBoundingClientRect(), expected:stateRef, action:actionMap.get(source), moved:false};
    source.setPointerCapture(event.pointerId);
  } else if (drop.contains(event.target) && (pending || displayTrick)) {
    holdPointer = event.pointerId;
    drop.setPointerCapture(event.pointerId);
    hold = setTimeout(() => accelerate(true),270);
  }
});
document.addEventListener('pointermove',event => {
  if (!grip || grip.pointer !== event.pointerId) return;
  const dx = event.clientX-grip.x, dy = event.clientY-grip.y;
  if (!grip.moved && Math.hypot(dx,dy) < 6) return;
  if (!grip.moved) {
    grip.moved = true;
    grip.clone = cloneObject(grip.source,grip.box);
    grip.source.classList.add('drag-source');
  }
  grip.clone.style.left = (grip.box.left + dx) + 'px';
  grip.clone.style.top = (grip.box.top + dy) + 'px';
  drop.classList.toggle('targeted',inside(event.clientX,event.clientY));
});
document.addEventListener('pointerup',event => {
  if (holdPointer === event.pointerId) stopHold();
  if (!grip || grip.pointer !== event.pointerId) return;
  const { action, expected, moved, x, y } = grip;
  const accepted = moved && inside(event.clientX,event.clientY);
  if (accepted) markDealGesture(action,x,y);
  if (accepted && action.type === 'play') playedOrigin = { card:action.card, box:grip.clone.getBoundingClientRect() };
  cancelGrip(moved && !accepted);
  if (accepted) void commit(0,action,expected);
});
document.addEventListener('pointercancel',() => { stopHold(); cancelGrip(true); });
document.addEventListener('lostpointercapture',event => {
  if (grip?.pointer === event.pointerId) cancelGrip(true);
  if (holdPointer === event.pointerId) stopHold();
});
document.addEventListener('click', event => {
  const source = event.target.closest('button[data-action]');
  if (!source || source.disabled || (event.detail && (suppressClick.has(source) || repeatedDealGesture(event))) || busy || displayTrick) return;
  const action = actionMap.get(source);
  if (!action) return;
  if (event.detail) markDealGesture(action,event.clientX,event.clientY);
  unlock();
  if (action.type === 'play') playedOrigin = { card:action.card, box:source.getBoundingClientRect() };
  else fly(source);
  void commit(0,action,stateRef);
});
document.addEventListener('keydown',event => {
  if (event.key === 'Escape' && grip) { cancelGrip(true); event.preventDefault(); }
  if (event.repeat && event.key === 'Enter' && event.target.closest('button[data-action]')) event.preventDefault();
  if (!lobby.open && (event.key === 'Enter' || event.key === ' ')) unlock();
});
byId('show-ledger').addEventListener('click',() => { clearTimer(); stopHold(); cancelGrip(false); byId('ledger').showModal(); });
byId('ledger').addEventListener('close',advance);
byId('book').addEventListener('click',() => { clearTimer(); stopHold(); cancelGrip(false); rules.showModal(); });
rules.addEventListener('close',advance);
byId('audio').addEventListener('click',() => {
  muted = !muted;
  try { localStorage.setItem(uiKey,muted ? 'off' : 'on'); } catch { /* Preferenza per questa visita. */ }
  updateAudio();
  unlock();
});
function suspend() {
  clearTimer();
  stopHold();
  cancelGrip(false);
  for (const clone of motionClones) discard(clone);
}
addEventListener('blur',() => { stopHold(); cancelGrip(false); });
document.addEventListener('visibilitychange',() => {
  if (document.hidden) suspend();
  else void refresh();
});
addEventListener('pagehide',() => {
  active = false;
  lifecycle++;
  suspend();
  scene?.dispose();
  scene = null;
  if (audio) void audio.suspend().catch(() => {});
});
addEventListener('pageshow',event => {
  if (!event.persisted) return;
  active = true;
  lifecycle++;
  sceneMessage = '';
  void refresh();
});

function showLobby(resume) {
  if (busy) { requestedLobby = resume; return; }
  clearTimer();
  stopHold();
  cancelGrip(false);
  lobbyState = table.state;
  byId('lobby-notice').textContent = table.message;
  const choosing = !resume || !table.saved;
  byId('saved-game').hidden = choosing;
  byId('levels').hidden = !choosing;
  byId('replace-note').hidden = !table.saved;
  byId('cancel-start').hidden = !entered && !table.saved;
  byId('saved-level').textContent = 'Partita salvata · ' + capitalize(table.difficulty);
  byId('levels').elements.difficulty.value = table.difficulty;
  if (!lobby.open) lobby.showModal();
}
function enterTable() {
  entered = true;
  lobby.close();
  synchronize();
}
byId('new-session').onclick = () => showLobby(false);
byId('replace').onclick = () => showLobby(false);
byId('resume').onclick = enterTable;
byId('cancel-start').onclick = () => entered ? enterTable() : showLobby(true);
// Repeated native dismissals may produce a non-cancelable cancel event.
lobby.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  const dialog = event.currentTarget;
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
});
lobby.addEventListener('cancel', e => { if (!entered) e.preventDefault(); });
lobby.addEventListener('close',advance);
byId('levels').onsubmit = async e => {
  e.preventDefault();
  const button = byId('levels').querySelector('[type=submit]');
  if (button.disabled) return;
  button.disabled = true;
  try {
    if (await table.restart(byId('levels').elements.difficulty.value,lobbyState)) enterTable();
    else {
      showLobby(true);
      byId('lobby-notice').textContent = 'Partita aggiornata. Controlla la sessione prima di continuare.';
    }
  } catch {
    byId('lobby-notice').textContent = 'Impossibile iniziare la partita. Riprova.';
  } finally { button.disabled = false; }
};

updateAudio();
try {
  table = await openTable(synchronize, { lobby:true });
  showLobby(true);
  synchronize();
} catch (error) {
  byId('status').textContent = 'Impossibile aprire il tavolo. Ricarica la pagina per riprovare.';
  console.error('Apertura del tavolo non riuscita.',error);
}
