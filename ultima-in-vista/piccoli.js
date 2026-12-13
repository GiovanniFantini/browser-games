import { deal, fits, goal, shapes } from './coppie.js';

const byId = id => document.getElementById(id);
const hand = byId('choices');
const target = byId('target');
const stars = byId('stars');
const guide = byId('guide');
const speaker = byId('sound');
const rules = byId('rules');
const finish = byId('finish');
const motion = byId('motion');
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const articles = {
  coniglio: 'il coniglio', leone: 'il leone', rana: 'la rana', panda: 'il panda',
  elefante: 'l’elefante', papera: 'la papera', gatto: 'il gatto', maialino: 'il maialino',
};
const songs = [[523, 659], [587, 740], [659, 784], [784, 988], [523, 659, 784, 1047]];
let score = 0;
let round;
let busy = false;
let hintTimer;
let audio;
let audible = false;

function reduced() {
  return motion.checked || systemMotion.matches;
}

function rememberMotion() {
  try {
    localStorage.setItem('ultima-motion', motion.checked ? 'reduce' : 'auto');
  } catch {}
}
try {
  motion.checked = localStorage.getItem('ultima-motion') === 'reduce';
} catch {}
motion.addEventListener('change', rememberMotion);

function speak(text) {
  if (!audible || !window.speechSynthesis) return;
  const speech = window.speechSynthesis;
  speech.cancel();
  const voice = speech.getVoices().find(item => item.lang.startsWith('it') && item.localService);
  if (!voice) return;
  const sentence = new SpeechSynthesisUtterance(text);
  sentence.voice = voice;
  sentence.lang = 'it-IT';
  sentence.rate = .9;
  speech.speak(sentence);
}

// Alcuni browser inizializzano le voci solo alla prima richiesta.
window.speechSynthesis?.getVoices();

function chime(notes) {
  if (!audible || !audio) return;
  notes.forEach((frequency, index) => {
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    const time = audio.currentTime + index * .12;
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(.09, time + .018);
    gain.gain.exponentialRampToValueAtTime(.0001, time + .36);
    tone.connect(gain).connect(audio.destination);
    tone.start(time);
    tone.stop(time + .37);
  });
}

function star() {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 50 50');
  icon.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(icon.namespaceURI, 'use');
  use.setAttribute('href', '#star');
  icon.append(use);
  return icon;
}

function describe(card) {
  return card.figure + ', ' + card.place + ', ' + shapes[card.place];
}

function face(card) {
  const node = document.createElement('span');
  node.className = 'card';
  node.dataset.color = card.place;
  const portrait = document.createElement('span');
  portrait.className = 'portrait';
  const picture = new Image(320, 320);
  picture.src = 'assets/' + card.figure + '.jpg';
  picture.alt = '';
  picture.draggable = false;
  portrait.append(picture);
  const mark = document.createElement('span');
  mark.className = 'shape';
  node.append(mark, portrait, mark.cloneNode());
  return node;
}

function instruction() {
  return round.sameAnimal ? 'Trova ' + articles[round.target.figure] + '!' :
    'Trova il ' + round.target.place + '!';
}

function hint() {
  clearTimeout(hintTimer);
  if (busy || rules.open || finish.open) return;
  const index = round.choices.findIndex(card => fits(card, round.target));
  for (const [i, button] of [...hand.children].entries()) {
    button.classList.add(i === index ? 'hint' : 'dim');
  }
  byId('message').textContent = 'Tocca la carta ' + ['a sinistra', 'al centro', 'a destra'][index] + '.';
}

function offerHint() {
  clearTimeout(hintTimer);
  hintTimer = setTimeout(hint, 6500);
}

function display(previous, focus = false) {
  round = deal(previous, score);
  target.replaceChildren(face(round.target));
  target.setAttribute('aria-label', 'Carta della volpe, ' + describe(round.target));
  const clue = byId('clue');
  if (round.sameAnimal) {
    delete clue.dataset.color;
    clue.replaceChildren(target.querySelector('img').cloneNode());
  } else {
    clue.dataset.color = round.target.place;
    clue.replaceChildren(target.querySelector('.shape').cloneNode());
  }
  byId('prompt').textContent = instruction();
  guide.setAttribute('aria-label', instruction() + ' Mostra un aiuto');
  hand.replaceChildren(...round.choices.map(card => {
    const button = document.createElement('button');
    button.setAttribute('aria-label', describe(card));
    button.append(face(card));
    button.addEventListener('click', () => choose(card, button));
    return button;
  }));
  byId('message').textContent = stars.getAttribute('aria-label') + '. ' + instruction();
  if (focus) hand.firstElementChild.focus({ preventScroll: true });
  offerHint();
  speak(instruction());
}

function center(element) {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

function animate(node, frames, options) {
  if (reduced() || !node.animate) return Promise.resolve();
  return node.animate(frames, options).finished.catch(() => {});
}

function scatter(parent, origin, amount) {
  if (reduced()) return;
  const colors = ['#fff', '#ffdf2d', '#ff3661', '#27c7ff', '#a764ff'];
  for (let i = 0; i < amount; i++) {
    const bit = document.createElement('span');
    bit.className = 'sparkle';
    bit.style.left = origin.x + 'px';
    bit.style.top = origin.y + 'px';
    bit.style.background = colors[i % colors.length];
    const distance = 55 + i % 4 * 19;
    const angle = 2 * Math.PI * i / amount;
    parent.append(bit);
    animate(bit, [
      { transform: 'scale(.5)', opacity: 1 },
      { transform: `translate(${Math.cos(angle)*distance}px,${Math.sin(angle)*distance}px) rotate(130deg)`, opacity: 0 },
    ], { duration: 490, easing: 'ease-out' }).finally(() => bit.remove());
  }
}

async function celebrate(button, slot, answer) {
  if (reduced()) return;
  const from = center(button);
  const to = center(target);
  const card = button.firstElementChild.cloneNode(true);
  card.setAttribute('aria-hidden', 'true');
  Object.assign(card.style, { position: 'fixed', pointerEvents: 'none', left: from.x + 'px', top: from.y + 'px', zIndex: 3 });
  document.body.append(card);
  button.style.visibility = 'hidden';
  const offset = `translate(${to.x-from.x}px,${to.y-from.y}px)`;
  await animate(card, [
    { transform: 'translate(-50%, -50%)' },
    { transform: 'translate(-50%, -50%) ' + offset + ' rotate(7deg)' },
  ], { duration: 350, easing: 'ease-in-out' });
  card.remove();
  target.replaceChildren(face(answer));
  scatter(document.body, to, 16);
  const token = star();
  token.classList.add('reward');
  token.style.left = to.x + 'px';
  token.style.top = to.y + 'px';
  document.body.append(token);
  const end = center(slot);
  await animate(token, [
    { transform: 'translate(-50%,-50%) scale(1.3)' },
    { transform: `translate(-50%,-50%) translate(${end.x-to.x}px,${end.y-to.y}px) rotate(144deg) scale(.5)` },
  ], { duration: 360, easing: 'ease-in' });
  token.remove();
}

async function choose(card, button) {
  if (busy || finish.open || rules.open || !hand.contains(button)) return;
  if (!fits(card, round.target)) {
    hint();
    speak(instruction());
    return;
  }
  busy = true;
  clearTimeout(hintTimer);
  const keyboard = button.matches(':focus-visible');
  hand.inert = true;
  guide.disabled = true;
  byId('info').disabled = true;
  if (audible) window.speechSynthesis?.cancel();
  chime(songs[score]);
  const slot = stars.children[score];
  await celebrate(button, slot, card);
  slot.classList.add('won');
  score++;
  stars.setAttribute('aria-label', score + (score === 1 ? ' stella su ' : ' stelle su ') + goal);
  hand.inert = false;
  guide.disabled = false;
  byId('info').disabled = false;
  if (score === goal) {
    finish.showModal();
    scatter(finish, center(finish.querySelector('img')), 22);
    speak('Cinque stelle! Evviva!');
  } else {
    display(card, keyboard);
  }
  busy = false;
}

function restart() {
  score = 0;
  stars.replaceChildren(...Array.from({ length: goal }, star));
  stars.setAttribute('aria-label', '0 stelle su ' + goal);
  display(null, true);
}

guide.addEventListener('click', () => {
  hint();
  speak(instruction());
});
speaker.addEventListener('click', () => {
  audible = !audible;
  speaker.setAttribute('aria-pressed', String(audible));
  if (audible) {
    if (!audio && window.AudioContext) audio = new AudioContext();
    audio?.resume().catch(() => {});
    chime([659, 784]);
    speak(instruction());
  } else {
    window.speechSynthesis?.cancel();
    audio?.suspend().catch(() => {});
  }
});
byId('info').addEventListener('click', () => {
  clearTimeout(hintTimer);
  rules.showModal();
});
rules.addEventListener('close', offerHint);
finish.addEventListener('close', restart);
byId('again').addEventListener('click', () => finish.close());
finish.querySelector('.trophy').append(...Array.from({ length: goal }, star));
stars.append(...Array.from({ length: goal }, star));
display(null);
