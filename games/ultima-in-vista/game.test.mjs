import test from 'node:test';
import assert from 'node:assert/strict';
import { act, botMove, cards, legal, matches, places, start, viewFor } from './game.js';
import { animals, deal, fits, goal, shapes } from './coppie.js';

function randomFrom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function fixture({ hands, top = 'casa-borgo-1', deck = [], below = [], place = null }) {
  return { hands, deck, pile: [...below, top], place, publicCards: hands.map(() => null),
    turn: 0, passes: 0, phase: 'move', result: null };
}

const play = (state, value) => act(state, { type: 'play', value });

test('Piccoli, una sola risposta coerente con la richiesta della volpe per ogni carta', () => {
  const random = randomFrom(425);
  for (const figure of animals) {
    for (const place of Object.keys(shapes)) {
      let previous = { kind: 'picture', figure, place };
      for (let score = 0; score < goal; score++) {
        const { target, choices, sameAnimal } = deal(previous, score, random);
        assert.deepEqual(target, previous);
        assert.equal(choices.length, 3);
        assert.equal(new Set(choices.map(card => card.figure)).size, 3);
        assert.equal(new Set(choices.map(card => card.place)).size, 3);
        const valid = choices.filter(card => fits(card, target));
        assert.equal(valid.length, 1);
        assert.equal(valid[0].figure === target.figure, sameAnimal);
        assert.equal(valid[0].place === target.place, !sameAnimal);
        previous = valid[0];
      }
    }
  }
});

test('Mazzo da 76 carte e apertura illustrata con 6 carte a testa', () => {
  assert.equal(cards.size, 76);
  for (const [kind, count] of [['picture', 64], ['eco', 4], ['staffetta', 4], ['bivio', 4]]) {
    assert.equal([...cards.values()].filter(card => card.kind === kind).length, count);
  }
  for (const place of Object.keys(places)) {
    assert.equal([...cards.values()].filter(card => card.choices?.includes(place)).length, 2);
    const group = [...cards.values()].filter(card => card.kind === 'picture' && card.place === place);
    const figures = new Set(group.map(card => card.figure));
    assert.equal(figures.size, 8);
    for (const figure of figures) assert.equal(group.filter(card => card.figure === figure).length, 2);
  }
  for (let count = 2; count <= 6; count++) {
    for (let seed = 0; seed < 80; seed++) {
      const game = start(count, randomFrom(seed));
      assert.ok(game.hands.every(hand => hand.length === 6));
      assert.equal(cards.get(game.pile[0]).kind, 'picture');
      assert.equal(game.deck.length, 75 - 6 * count);
    }
  }
  assert.throws(() => start(7), RangeError);
});

test('Le illustrazioni abbinano il luogo o la figura, le azioni soltanto il luogo', () => {
  assert.ok(matches(cards.get('casa-riva-1'), cards.get('casa-borgo-1'), null));
  assert.ok(matches(cards.get('fiore-borgo-1'), cards.get('casa-borgo-1'), null));
  assert.ok(!matches(cards.get('eco-riva'), cards.get('eco-borgo'), null));
  assert.ok(!matches(cards.get('volpe-riva-1'), cards.get('fiore-bosco-1'), null));
  assert.ok(matches(cards.get('bivio-collina'), cards.get('eco-borgo'), null));
});

test('La pescata compatibile viene giocata subito e lascia la scelta al giocatore', () => {
  const state = fixture({ hands: [['fiore-riva-1'], ['fiore-collina-1']], deck: ['bivio-borgo'] });
  assert.deepEqual(legal(state), [{ type: 'draw' }]);
  assert.deepEqual(act(state, { type: 'draw' }).map(event => event.type), ['draw', 'play']);
  assert.equal(state.phase, 'bivio');
  assert.equal(state.turn, 0);
  assert.equal(act(state, { type: 'place', value: 'riva' }), null);
  act(state, { type: 'place', value: 'bosco' });
  assert.equal(state.place, 'bosco');
  assert.deepEqual(state.publicCards, ['fiore-riva-1', null]);
  assert.ok(!matches(cards.get('fiore-riva-1'), cards.get(state.pile.at(-1)), state.place));
  assert.ok(matches(cards.get('eco-bosco'), cards.get(state.pile.at(-1)), state.place));
});

test('Eco consente solo una seconda carta illustrata dello stesso luogo', () => {
  const state = fixture({ hands: [['eco-borgo', 'volpe-borgo-1', 'staffetta-borgo', 'casa-riva-1'], ['eco-riva']] });
  play(state, 'eco-borgo');
  assert.deepEqual(legal(state), [{ type: 'extra', value: 'volpe-borgo-1' }, { type: 'skip' }]);
  assert.equal(act(state, { type: 'extra', value: 'staffetta-borgo' }), null);
  act(state, { type: 'extra', value: 'volpe-borgo-1' });
  assert.equal(state.turn, 1);
  assert.equal(state.pile.at(-1), 'volpe-borgo-1');

  const skipping = fixture({ hands: [['eco-borgo', 'volpe-borgo-1'], ['eco-riva']] });
  play(skipping, 'eco-borgo');
  act(skipping, { type: 'skip' });
  assert.equal(skipping.pile.at(-1), 'eco-borgo');
  assert.equal(skipping.publicCards[0], 'volpe-borgo-1');
});

test('Le due giocate di Eco possono chiudere una partita', () => {
  const state = fixture({ hands: [['eco-borgo', 'volpe-borgo-1'], ['eco-riva']] });
  play(state, 'eco-borgo');
  act(state, { type: 'extra', value: 'volpe-borgo-1' });
  assert.deepEqual(state.result, { winners: [0], reason: 'mano' });
});

test('Vittoria immediata prima degli effetti, anche con una carta azione', () => {
  for (const id of ['eco-borgo', 'staffetta-borgo', 'bivio-collina']) {
    const state = fixture({ hands: [[id], ['luna-riva-1']] });
    assert.deepEqual(play(state, id).map(event => event.type), ['play', 'end']);
    assert.equal(state.phase, 'end');
    assert.deepEqual(legal(state), []);
  }
});

test('Staffetta copre la mano del destinatario e può far vincere chi dona', () => {
  const state = fixture({ hands: [['staffetta-borgo', 'volpe-bosco-1'], ['fiore-riva-1']] });
  state.publicCards[1] = 'fiore-riva-1';
  play(state, 'staffetta-borgo');
  assert.equal(state.phase, 'staffetta');
  const events = act(state, { type: 'give', value: 'volpe-bosco-1' });
  assert.deepEqual(events, [{ type: 'give', player: 0, next: 1 }, { type: 'end', winners: [0] }]);
  assert.deepEqual(state.hands, [[], ['fiore-riva-1', 'volpe-bosco-1']]);
  assert.equal(state.publicCards[1], null);
});

test('La pesca senza giocata copre la precedente ultima e passa', () => {
  const state = fixture({ hands: [['fiore-bosco-1'], ['barca-riva-1']], deck: ['luna-riva-1'] });
  state.publicCards[0] = 'fiore-bosco-1';
  assert.deepEqual(act(state, { type: 'draw' }), [{ type: 'draw', player: 0 }]);
  assert.equal(state.turn, 1);
  assert.equal(state.publicCards[0], null);
});

test('Il riciclo mantiene in cima un Bivio e il luogo scelto', () => {
  const state = fixture({ hands: [['luna-riva-1'], ['volpe-riva-1']], top: 'bivio-collina',
    place: 'collina', below: ['fiore-bosco-1'] });
  assert.deepEqual(act(state, { type: 'draw' }).map(event => event.type), ['recycle', 'draw']);
  assert.deepEqual(state.pile, ['bivio-collina']);
  assert.equal(state.place, 'collina');
});

test('Un giro senza giocate o pescate assegna la vittoria a chi ha meno carte', () => {
  const state = fixture({ hands: [['luna-riva-1'], ['fiore-bosco-1'], ['luna-riva-2', 'volpe-riva-1']] });
  for (let i = 0; i < 2; i++) {
    act(state, { type: 'draw' });
    assert.equal(state.result, null);
  }
  act(state, { type: 'draw' });
  assert.deepEqual(state.result, { winners: [0, 1], reason: 'stallo' });
});

test('I bot ricevono solo le informazioni pubbliche e la mano del loro posto', () => {
  const state = fixture({ hands: [['casa-bosco-1'], ['fiore-bosco-1', 'fiore-collina-1']], deck: ['luna-borgo-1'] });
  const view = JSON.stringify(viewFor(state, 0));
  for (const secret of ['fiore-bosco-1', 'fiore-collina-1', 'luna-borgo-1']) assert.ok(!view.includes(secret));
});

test('400 partite deterministiche concluse con 76 carte sempre conservate', () => {
  for (let count = 2; count <= 6; count++) {
    for (let seed = 1; seed <= 80; seed++) {
      const random = randomFrom(count * 10000 + seed);
      const state = start(count, random);
      let steps = 0;
      while (!state.result && steps++ < 2500) {
        const view = viewFor(state, state.turn);
        const move = botMove(view, random);
        assert.ok(act(state, move, random));
        const active = [...state.hands.flat(), ...state.deck, ...state.pile];
        assert.equal(active.length, 76);
        assert.equal(new Set(active).size, 76);
        assert.ok(active.every(id => cards.has(id)));
        assert.ok(state.publicCards.every((id, i) => !id ||
          (state.hands[i].length === 1 && state.hands[i][0] === id)));
      }
      assert.ok(state.result, `${count} giocatori, seme ${seed}`);
      assert.ok(state.result.winners.length);
    }
  }
});
