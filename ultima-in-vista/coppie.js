import { matches } from './game.js';

export const animals = ['coniglio', 'leone', 'rana', 'panda', 'elefante', 'papera', 'gatto', 'maialino'];
export const shapes = { rosso: 'cuore', blu: 'cerchio', giallo: 'triangolo', viola: 'rombo' };
export const goal = 5;

function pick(list, random) {
  return list[Math.floor(random() * list.length)];
}

// Il colore occupa il posto del luogo nel confronto del gioco classico.
function picture(figure, place) {
  return { kind: 'picture', figure, place };
}

export function deal(previous, score, random = Math.random) {
  const colors = Object.keys(shapes);
  const target = previous ?? picture(pick(animals, random), pick(colors, random));
  const otherAnimals = animals.filter(animal => animal !== target.figure);
  const otherColors = colors.filter(color => color !== target.place);
  const sameAnimal = score % 2 === 0;
  const answer = sameAnimal
    ? picture(target.figure, pick(otherColors, random))
    : picture(pick(otherAnimals, random), target.place);
  const choices = [answer];
  for (let i = 0; i < 2; i++) {
    const figure = pick(otherAnimals.filter(animal => !choices.some(card => card.figure === animal)), random);
    const color = pick(otherColors.filter(color => !choices.some(card => card.place === color)), random);
    choices.push(picture(figure, color));
  }
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return { target, choices, sameAnimal };
}

export function fits(card, target) {
  return matches(card, target, null);
}
