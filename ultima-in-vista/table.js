import { act, botMove, cards, figures, legal, places, start, viewFor } from './game.js';

const $ = id => document.getElementById(id);
const lobby = $('lobby');
const hand = $('hand');
const pile = $('pile');
const draw = $('draw');
const seats = $('seats');
const choices = $('choices');
const rules = $('rules');
const privacy = $('privacy');
const result = $('result');
const effects = $('effects');
const mediaMotion = matchMedia('(prefers-reduced-motion: reduce)');
const botNames = ['Volpe', 'Riccio', 'Luna', 'Fiore', 'Aquilone'];
const avatars = ['casa', 'volpe', 'riccio', 'luna', 'fiore', 'aquilone'];
const colors = ['#ffd66f', '#fff9cb', '#ef8662', '#8bddb3', '#8ed6e7'];

let game;
let mode = 'bots';
let players = 3;
let readyPlayer = null;
let busy = false;
let epoch = 0;
let timer;
let recap = '';
let animations = new Set();

function make(tag, className = '', label = '') {
  const node = document.createElement(tag);
  node.className = className;
  if (label) node.textContent = label;
  return node;
}

function art(figure) {
  const image = make('img');
  image.src = 'assets/' + figure + '.jpg';
  image.alt = '';
  image.width = 224;
  image.height = 224;
  image.draggable = false;
  return image;
}

function cardName(card) {
  if (card.kind === 'bivio') return 'Bivio, ' + card.choices.map(place => places[place].name).join(' o ');
  return figures[card.figure] + ' · ' + places[card.place].name;
}

function cardNode(id, { button = false, playable = false, selected = null } = {}) {
  const card = cards.get(id);
  const node = make(button ? 'button' : 'div', 'card');
  node.setAttribute('aria-label', cardName(card) + (selected ? ', scelto ' + places[selected].name : ''));
  if (button) {
    node.type = 'button';
    node.dataset.card = id;
    node.setAttribute('aria-disabled', String(!playable));
  } else {
    node.setAttribute('role', 'img');
  }
  if (card.place) node.dataset.place = card.place;
  const tag = card.place ? places[card.place].mark + ' ' + places[card.place].name : '◈ Jolly';
  node.append(make('span', 'tag', tag), art(card.figure));
  if (card.kind === 'bivio') {
    const options = make('span', 'figure bivio-places');
    for (const place of card.choices) {
      const option = make('span', place === selected ? 'chosen' : '', places[place].name);
      if (place === selected) option.prepend(make('span', 'marker'));
      options.append(option);
    }
    node.append(options);
  } else {
    node.append(make('span', 'figure', figures[card.figure]));
  }
  return node;
}

function faceDown() {
  const card = make('div', 'card back', '✦');
  card.setAttribute('aria-hidden', 'true');
  return card;
}

function name(player) {
  if (mode === 'local') return 'Giocatore ' + (player + 1);
  if (player === 0) return 'Tu';
  return botNames[player - 1];
}

function countLabel(count) {
  return count + (count === 1 ? ' carta' : ' carte');
}

function isBot() {
  return mode === 'bots' && game.turn !== 0;
}

function movesForHand(moves) {
  return new Map(moves.filter(move => ['play', 'extra', 'give'].includes(move.type))
    .map(move => [move.value, move]));
}

function turnHint(moves) {
  if (game.result) return 'Partita conclusa.';
  if (mode === 'local' && readyPlayer !== game.turn) return 'Tavolo in attesa.';
  if (isBot()) return 'Tocca a ' + name(game.turn) + '.';
  switch (game.phase) {
    case 'eco': return 'Eco! Gioca un’altra carta dello stesso luogo oppure passa.';
    case 'staffetta': return 'Staffetta! Scegli una carta da dare a ' + name((game.turn + 1) % players) + '.';
    case 'bivio': return 'Bivio! Scegli il luogo per la prossima giocata.';
    default: {
      if (moves[0]?.type !== 'draw') return 'Gioca una carta evidenziata.';
      if (game.deck.length || game.pile.length > 1) return 'Nessun abbinamento. Tocca il mazzo per pescare.';
      return 'Non puoi giocare né pescare. Passa il turno.';
    }
  }
}

function render() {
  if (!game) return;
  const here = !lobby.hidden;
  const human = !game.result && !isBot() && (mode === 'bots' || readyPlayer === game.turn);
  const moves = human && !busy && !here ? legal(game) : [];
  const cardMoves = movesForHand(moves);
  const visible = mode === 'bots' ? 0 : readyPlayer;
  const top = cards.get(game.pile.at(-1));

  seats.replaceChildren(...game.hands.map((cardsInHand, i) => {
    const seat = make('div', 'seat' + (i === game.turn && !game.result ? ' current' : ''));
    seat.dataset.seat = i;
    if (i === game.turn && !game.result) seat.setAttribute('aria-current', 'true');
    const info = make('div');
    info.append(make('span', 'seat-name', name(i)), make('small', '', countLabel(cardsInHand.length)));
    const shown = cards.get(game.publicCards[i]);
    if (shown) info.append(make('small', 'visible-card', '✦ ' + cardName(shown)));
    seat.append(art(avatars[i]), info);
    return seat;
  }));
  pile.replaceChildren(cardNode(top.id, { selected: game.place }));
  $('pile-caption').textContent = game.place ? 'Bivio · ' + places[game.place].name : 'Pila di gioco';
  const empty = !game.deck.length && game.pile.length === 1;
  $('deck-count').textContent = game.deck.length ? 'Pesca · ' + game.deck.length : empty ? 'Mazzo vuoto' : 'Da rimescolare';
  draw.disabled = moves[0]?.type !== 'draw' || empty;
  $('rack').hidden = here;
  $('hand-title').textContent = mode === 'bots' ? 'La tua mano' :
    visible === null ? 'Mano coperta' : 'Mano di ' + name(visible);
  const hint = turnHint(moves);
  const status = (recap ? recap + ' ' : '') + hint;
  if ($('status').textContent !== status) $('status').textContent = status;

  const left = hand.scrollLeft;
  hand.replaceChildren(...(!here && visible !== null ? game.hands[visible].map(id => {
    const move = cardMoves.get(id);
    const card = cardNode(id, { button: true, playable: Boolean(move) });
    if (move) card.addEventListener('click', () => perform(move, card));
    return card;
  }) : []));
  hand.scrollLeft = left;

  choices.replaceChildren();
  for (const move of moves) {
    let label;
    if (move.type === 'place') label = places[move.value].mark + ' ' + places[move.value].name;
    if (move.type === 'skip') label = 'Salta Eco';
    if (empty && move.type === 'draw') label = 'Passa';
    if (!label) continue;
    const button = make('button', 'choice', label);
    button.type = 'button';
    if (move.type === 'place') button.dataset.place = move.value;
    button.addEventListener('click', () => perform(move, button));
    choices.append(button);
  }
  if (!game.result && !here && mode === 'local' && readyPlayer === null && !busy && !rules.open) {
    $('privacy-title').textContent = 'Tocca a ' + name(game.turn);
    if (!privacy.open) privacy.showModal();
  }
}

function reduced() {
  return mediaMotion.matches || $('less-motion').checked;
}

function point(node) {
  if (!node) return null;
  const rect = node.getBoundingClientRect();
  return rect.width && rect.height ? rect : null;
}

function middle(rect) {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function moving(node, frames, options, animateEpoch) {
  if (epoch !== animateEpoch || reduced() || lobby.hidden === false || !node.animate) return Promise.resolve();
  effects.append(node);
  const animation = node.animate(frames, options);
  animations.add(animation);
  return animation.finished.catch(() => {}).finally(() => {
    animations.delete(animation);
    node.remove();
  });
}

function haltMotion() {
  for (const animation of animations) animation.cancel();
  animations.clear();
  effects.replaceChildren();
}

function flight(id, from, to, epoch, type) {
  if (!from || !to) return Promise.resolve();
  const a = middle(from);
  const b = middle(to);
  const card = id ? cardNode(id) : faceDown();
  const width = Math.min(115, pile.clientWidth - 3);
  const height = width * 1.4;
  const left = x => Math.round(x - width / 2);
  const top = y => Math.round(y - height / 2);
  const translate = (x, y) => 'translate(' + left(x) + 'px,' + top(y) + 'px)';
  card.style.setProperty('--card-width', width + 'px');
  card.style.margin = '0';
  const travel = type === 'give' ? -70 : -42;
  return moving(card, [
    { transform: translate(a.x, a.y) + ' rotate(-12deg) scale(.71)', opacity: .8 },
    { transform: translate((a.x + b.x) / 2, (a.y + b.y) / 2 + travel) + ' rotate(9deg) scale(1.05)', opacity: 1, offset: .56 },
    { transform: translate(b.x, b.y) + ' rotate(0) scale(.99)', opacity: 1 },
  ], { duration: type === 'draw' ? 235 : 390, easing: 'cubic-bezier(.27,.64,.31,1)' }, epoch);
}

function burst(where, amount, job, wide = false) {
  if (!where || reduced()) return;
  const { x, y } = middle(where);
  const ring = make('span', 'ripple');
  ring.style.left = x - 40 + 'px';
  ring.style.top = y - 40 + 'px';
  void moving(ring, [{ transform: 'scale(.35)', opacity: 1 }, { transform: 'scale(2.3)', opacity: 0 }],
    { duration: 450, easing: 'ease-out' }, job);
  for (let i = 0; i < amount; i++) {
    const angle = 2 * Math.PI * i / amount + .12;
    const distance = (wide ? 155 : 54) + (i % 5) * (wide ? 24 : 9);
    const spark = make('span', 'spark');
    spark.style.left = x + 'px';
    spark.style.top = y + 'px';
    spark.style.background = colors[i % colors.length];
    const end = 'translate(' + Math.cos(angle) * distance + 'px,' + Math.sin(angle) * distance + 'px) rotate(170deg) scale(.4)';
    void moving(spark, [{ transform: 'translate(0,0)', opacity: 1 }, { transform: end, opacity: 0 }],
      { duration: (wide ? 650 : 390) + (i % 4) * 55, easing: 'cubic-bezier(.14,.55,.37,1)' }, job);
  }
}

function seatPoint(player) {
  return point(seats.querySelector('[data-seat="' + player + '"]'));
}

function words(event) {
  const you = mode === 'bots' && event.player === 0;
  const who = name(event.player);
  switch (event.type) {
    case 'play': return (you ? 'Hai giocato ' : who + ' gioca ') + cardName(cards.get(event.card)) + '.';
    case 'draw': return you ? 'Hai pescato.' : who + ' pesca.';
    case 'give': return you ? 'Hai passato una carta.' : who + ' passa una carta a ' + (mode === 'bots' && event.next === 0 ? 'te' : name(event.next)) + '.';
    case 'place': return 'Bivio verso ' + places[event.place].name + '.';
    case 'pass': return you ? 'Hai passato.' : who + ' passa.';
    case 'last': return you ? 'Ultima carta in vista!' : 'Ultima carta in vista per ' + who + '!';
    default: return '';
  }
}

async function perform(move, source) {
  if (busy || !game || !lobby.hidden || rules.open || game.result) return;
  if (mode === 'local' && readyPlayer !== game.turn) return;
  const userAction = Boolean(source);
  const origin = point(source);
  const oldTurn = game.turn;
  const events = act(game, move);
  if (!events) return;
  clearTimeout(timer);
  busy = true;
  draw.disabled = true;
  const job = epoch;
  let fromDraw;
  const messages = [];
  for (const event of events) {
    if (job !== epoch) return;
    if (event.type === 'draw') {
      fromDraw = (mode === 'bots' && event.player !== 0 ? seatPoint(event.player) : point(hand)) || seatPoint(event.player);
      await flight(null, point(draw), fromDraw, job, 'draw');
    }
    if (job !== epoch) return;
    if (event.type === 'play') {
      await flight(event.card, fromDraw || origin || seatPoint(event.player), point(pile), job, 'play');
      if (job !== epoch) return;
      pile.replaceChildren(cardNode(event.card));
      if (!reduced() && lobby.hidden) {
        pile.classList.remove('arrival');
        void pile.offsetWidth;
        pile.classList.add('arrival');
      }
      burst(point(pile), cards.get(event.card).kind === 'picture' && !event.extra ? 9 : 19, job);
    }
    if (event.type === 'place') burst(point(pile), 14, job);
    if (event.type === 'give') {
      await flight(null, origin || seatPoint(event.player), seatPoint(event.next), job, 'give');
    }
    if (job !== epoch) return;
    if (event.type === 'last') burst(seatPoint(event.player), 14, job);
    if (event.type === 'end') burst(point(pile), 32, job, true);
    const label = words(event);
    if (label) messages.push(label);
  }
  recap = messages.join(' ');
  if (mode === 'local' && game.turn !== oldTurn) readyPlayer = null;
  busy = false;
  render();
  if (game.result) {
    showResult();
  } else if (lobby.hidden && !rules.open && !privacy.open) {
    const title = $('hand-title');
    if (userAction || (!isBot() && document.activeElement === title)) {
      const action = choices.querySelector('button') || hand.querySelector('[aria-disabled="false"]');
      const target = isBot() ? title : action || (!draw.disabled ? draw : title);
      target.focus({ preventScroll: true });
    }
  }
  planBot();
}

function planBot() {
  clearTimeout(timer);
  if (!game || game.result || busy || !lobby.hidden || rules.open || !isBot()) return;
  const job = epoch;
  timer = setTimeout(() => {
    if (job === epoch) void perform(botMove(viewFor(game, game.turn)));
  }, reduced() ? 130 : 480);
}

function showResult() {
  if (!game?.result || !lobby.hidden || rules.open || result.open) return;
  const { winners, reason } = game.result;
  const you = mode === 'bots' && winners.length === 1 && winners[0] === 0;
  $('result-title').textContent = winners.length > 1 ? 'Vittoria condivisa!' : you ? 'Hai vinto!' : 'Vince ' + name(winners[0]) + '!';
  $('result-detail').textContent = reason === 'stallo' ?
    'Il tavolo è bloccato. Meno carte in mano per ' + winners.map(i => name(i)).join(', ') + '.' :
    you ? 'Hai svuotato la tua mano.' : name(winners[0]) + ' ha svuotato la mano.';
  result.showModal();
}

function openLobby() {
  clearTimeout(timer);
  haltMotion();
  if (result.open) result.close();
  lobby.hidden = false;
  if (mode === 'local') readyPlayer = null;
  if (privacy.open) privacy.close();
  $('resume').hidden = !game;
  hand.replaceChildren();
  $('rack').hidden = true;
  $('mode').focus();
}

async function newGame() {
  clearTimeout(timer);
  haltMotion();
  const job = ++epoch;
  if (privacy.open) privacy.close();
  if (result.open) result.close();
  players = Number($('count').value);
  mode = $('mode').value;
  game = start(players);
  readyPlayer = null;
  recap = '';
  busy = true;
  lobby.hidden = true;
  render();
  if (!reduced()) {
    hand.replaceChildren();
    await Promise.all(game.hands.map((_, player) => flight(null, point(draw), seatPoint(player), job, 'draw')));
  }
  if (job !== epoch) return;
  busy = false;
  render();
  if (lobby.hidden && mode === 'bots') $('hand-title').focus({ preventScroll: true });
}

$('setup').addEventListener('submit', event => {
  event.preventDefault();
  void newGame();
});
$('setup-button').addEventListener('click', openLobby);
$('finish-setup').addEventListener('click', openLobby);
$('rematch').addEventListener('click', () => {
  $('count').value = String(players);
  $('mode').value = mode;
  void newGame();
});
$('resume').addEventListener('click', () => {
  lobby.hidden = true;
  render();
  showResult();
  planBot();
  if (!privacy.open && !result.open) $('hand-title').focus({ preventScroll: true });
});
$('rules-button').addEventListener('click', () => {
  clearTimeout(timer);
  rules.showModal();
});
rules.addEventListener('close', () => {
  if (game && mode === 'local' && readyPlayer === null && !busy) render();
  showResult();
  planBot();
});
privacy.addEventListener('cancel', event => event.preventDefault());
privacy.addEventListener('close', () => {
  if (game && !game.result && lobby.hidden && mode === 'local' && readyPlayer === null && !busy) render();
});
$('reveal').addEventListener('click', () => {
  readyPlayer = game.turn;
  privacy.close();
  render();
  $('hand-title').focus({ preventScroll: true });
});
result.addEventListener('cancel', event => {
  event.preventDefault();
  openLobby();
});
draw.addEventListener('click', () => void perform({ type: 'draw' }, draw));

try {
  $('less-motion').checked = localStorage.getItem('ultima-motion') === 'reduce';
} catch {}
document.documentElement.classList.toggle('reduce-motion', $('less-motion').checked);
$('less-motion').addEventListener('change', () => {
  document.documentElement.classList.toggle('reduce-motion', $('less-motion').checked);
  if (reduced()) haltMotion();
  try {
    localStorage.setItem('ultima-motion', $('less-motion').checked ? 'reduce' : 'auto');
  } catch {}
});
mediaMotion.addEventListener('change', () => { if (reduced()) haltMotion(); });

$('sample').append(cardNode('casa-borgo-1'), cardNode('albero-bosco-1'), cardNode('volpe-riva-1'));
