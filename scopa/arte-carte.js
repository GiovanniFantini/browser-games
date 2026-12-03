'use strict';

(() => {
  const width = 160;
  const height = 250;
  const ink = '#292522';
  const paper = '#fff1d2';
  const specialInk = '#153657';
  const suits = [
    { id: 'denari', name: 'Denari', color: '#854015', shade: '#edb743' },
    { id: 'coppe', name: 'Coppe', color: '#8b2142', shade: '#d9747d' },
    { id: 'spade', name: 'Spade', color: '#244c76', shade: '#8ab9cc' },
    { id: 'bastoni', name: 'Bastoni', color: '#2a5b42', shade: '#98ae60' },
  ];
  const ranks = ['Asso', 'Due', 'Tre', 'Quattro', 'Cinque', 'Sei', 'Sette', 'Fante', 'Cavallo', 'Re'];
  const indices = ['A', '2', '3', '4', '5', '6', '7', 'F', 'C', 'R'];
  const layouts = [
    [[80, 125]],
    [[80, 86], [80, 164]],
    [[80, 66], [80, 125], [80, 184]],
    [[53, 78], [107, 78], [53, 172], [107, 172]],
    [[53, 69], [107, 69], [80, 125], [53, 181], [107, 181]],
    [[53, 64], [107, 64], [53, 125], [107, 125], [53, 186], [107, 186]],
    [[53, 61], [107, 61], [53, 110], [107, 110], [80, 151], [53, 193], [107, 193]],
  ];

  const cards = Object.freeze(suits.flatMap(suit => ranks.map((rank, index) => {
    const value = index + 1;
    const settebello = suit.id === 'denari' && value === 7;
    return Object.freeze({
      id: suit.id + '-' + value, suit: suit.id, value, settebello, index: indices[index],
      label: settebello ? 'Sette di denari (settebello)' : rank + ' di ' + suit.id,
    });
  })));

  function shape(ctx, outline, fill, stroke = ink, line = 2) {
    const path = new Path2D(outline);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(path);
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = line;
      ctx.stroke(path);
    }
  }

  function circle(ctx, x, y, radius, fill, stroke, line = 2) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = line;
      ctx.stroke();
    }
  }

  function star(ctx, fill, stroke = null) {
    shape(ctx, 'M0 -13 4 -4 13 0 4 4 0 13 -4 4 -13 0 -4 -4Z', fill, stroke);
  }

  function symbol(ctx, suit, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const { color, shade } = suit;
    switch (suit.id) {
      case 'denari':
        circle(ctx, 0, 0, 19, shade, color, 3);
        circle(ctx, 0, 0, 13.5, '#f9d880', color, 1.8);
        star(ctx, color);
        break;
      case 'coppe':
        shape(ctx, 'M-13 -10C-28 -18 -27 4 -9 3M13 -10C28 -18 27 4 9 3', null, color, 3);
        shape(ctx, 'M-15 -15H15C15 -3 10 5 3 6V12L12 16V19H-12V16L-3 12V6C-10 5 -15 -3 -15 -15Z', shade, color, 3);
        shape(ctx, 'M-12 -10H12M-8 17H8', null, color, 1.7);
        break;
      case 'spade':
        ctx.rotate(Math.PI / 5);
        shape(ctx, 'M0 -25 6 -14 3 8H-3L-6 -14Z', shade, color, 2.7);
        shape(ctx, 'M-3 11H3V22H-3ZM-10 7Q0 11 10 7V11H-10Z', color, color, 1.5);
        shape(ctx, 'M0 -18V4', null, color, 1.4);
        break;
      case 'bastoni':
        ctx.rotate(Math.PI / 5);
        shape(ctx, 'M-6 22 -6 -6 -10 -14Q-10 -25 1 -24Q10 -23 10 -14L5 -6 3 22Z', shade, color, 3);
        shape(ctx, 'M-4 -15 5 -17M-3 -8 3 -10M-5 12 3 10', null, color, 2.2);
        break;
    }
    ctx.restore();
  }

  function portrait(ctx, suit, value) {
    ctx.save();
    ctx.translate(80, 126);
    const { color, shade } = suit;
    const gold = '#e0ab53';
    const skin = '#edb386';
    const pale = '#f9dfa5';
    shape(ctx, 'M0 -79Q54 -59 54 -4V26Q54 59 0 81Q-54 59 -54 26V-4Q-54 -59 0 -79Z', '#f0d9a7', color, 2);
    shape(ctx, 'M-44 34Q0 15 44 34M-40 43Q0 30 40 43M-32 52Q0 43 32 52', null, color, 1);
    for (const x of [-36, 36]) {
      ctx.save();
      ctx.translate(x, -32);
      ctx.scale(.55, .55);
      star(ctx, color);
      ctx.restore();
    }

    if (value === 9) {
      // The rider and horse share one silhouette to keep the cavallo legible at a glance.
      shape(ctx, 'M-48 38Q-55 22 -30 16L3 15 19 -8 20 -29 30 -21 38 -26 39 -14 49 1 43 11 31 8 23 43Q-6 59 -35 42L-43 49Z', pale);
      shape(ctx, 'M20 -23 17 -8 4 12 16 24 28 3 28 -12Z', color);
      shape(ctx, 'M-37 18Q-13 9 8 18L4 34Q-15 42 -36 32Z', color);
      shape(ctx, 'M-34 25Q-14 19 6 24M34 -3 42 5M32 6 44 -1', null, gold, 2.5);
      circle(ctx, 34, -9, 2, ink);
      shape(ctx, 'M-40 21 -34 -13 -14 -22 5 -8 15 5 9 11 -7 2 -12 14 -6 24 -17 34 -30 26 -20 20 -27 7 -33 25Z', shade);
      shape(ctx, 'M-32 -11 -20 -10 -9 4 -15 6 -25 -3 -31 17 -39 21Z', color);
      shape(ctx, 'M-27 -30 -25 -42 -10 -47 -3 -37 2 -33 -4 -30 -5 -23 -16 -22 -21 -16 -29 -22Z', skin);
      shape(ctx, 'M-32 -32 -32 -42 -22 -53 -10 -54 -1 -43 3 -40 -17 -37 -21 -26 -27 -25 -27 -34Z', color);
      shape(ctx, 'M-29 -42Q-14 -36 -5 -44M-14 -52 -10 -62 -7 -54', null, gold, 3);
      circle(ctx, -8, -34, 1.5, ink);
      circle(ctx, 9, 7, 4, skin, ink);
    } else if (value === 8) {
      shape(ctx, 'M-41 47 -36 12Q-31 -6 -12 -11L10 -10Q23 -2 27 15L39 49Q0 73 -41 47Z', shade);
      shape(ctx, 'M-36 12 -23 1 -13 18 -15 41 -31 45 -41 32Z', color);
      shape(ctx, 'M-15 -10 -7 -21 9 -20 15 -7 1 5Z', pale);
      shape(ctx, 'M-20 -34 -9 -47 11 -46 18 -35 17 -27 24 -23 16 -19 13 -11 0 -10 -10 -18 -17 -16Z', skin);
      shape(ctx, 'M-23 -31 -27 -42 -15 -52 6 -57 20 -48 24 -40 8 -36 -4 -37 -10 -22 -19 -20Z', color);
      shape(ctx, 'M-24 -42Q-1 -48 20 -44M-12 -51 -22 -62 -9 -59 -1 -54', null, gold, 3);
      shape(ctx, 'M-28 37 25 15 31 24 -19 49Z', gold);
      circle(ctx, 11, -29, 1.7, ink);
      circle(ctx, 27, 21, 5, skin, ink);
    } else {
      shape(ctx, 'M-46 48 -38 7 -16 -9H16L38 7 46 48Q0 79 -46 48Z', color);
      shape(ctx, 'M-38 8 -14 4 0 18 14 4 38 8 29 30 15 21 0 27 -15 21 -29 30Z', pale);
      shape(ctx, 'M-23 42 0 32 23 42 19 54 0 62 -19 54Z', shade, gold);
      shape(ctx, 'M-22 -35Q0 -53 22 -35L19 -15 10 -2H-10L-19 -15Z', skin);
      shape(ctx, 'M-20 -23 -11 -15 -5 -21H5L11 -15 20 -23 18 -8 10 3 0 7 -10 3 -18 -8Z', color);
      shape(ctx, 'M-21 -35 -26 -55 -13 -49 -8 -63 0 -53 8 -63 13 -49 26 -55 21 -35Z', gold);
      shape(ctx, 'M-19 -40H19M-11 -29H-6M6 -29H11M-4 -10H4', null, ink, 2);
      circle(ctx, 0, -46, 3, color);
    }

    symbol(ctx, suit, value === 9 ? -33 : 35, value === 9 ? 55 : 36, .65);
    ctx.restore();
  }

  function corner(ctx, suit, index, settebello) {
    ctx.fillStyle = settebello ? paper : suit.color;
    ctx.font = 'bold 36px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(index, 23, settebello ? 31 : 35);
    if (settebello) {
      ctx.save();
      ctx.translate(45, 22);
      ctx.scale(.78, .78);
      star(ctx, '#ffd769');
      ctx.restore();
    } else {
      symbol(ctx, suit, 23, 52, .45);
    }
  }

  function drawFace(ctx, card) {
    const suit = suits.find(candidate => candidate.id === card.suit);
    const { value, settebello } = card;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const border = settebello ? specialInk : suit.color;
    shape(ctx, 'M13 1H147Q159 1 159 13V237Q159 249 147 249H13Q1 249 1 237V13Q1 1 13 1Z', paper, border, 2);
    shape(ctx, 'M36 17H143V215L124 233H17V36Z', null, border, 1.3);
    shape(ctx, 'M57 18 80 31 103 18M57 232 80 219 103 232', null, border, 1.4);
    if (settebello) {
      shape(ctx, 'M6 33V14Q6 6 14 6H146Q154 6 154 14V33L80 42Z', specialInk, specialInk, 1);
      shape(ctx, 'M6 217V236Q6 244 14 244H146Q154 244 154 236V217L80 208Z', specialInk, specialInk, 1);
    }

    if (value <= 7) {
      const positions = layouts[value - 1];
      if (value === 1) {
        shape(ctx, 'M80 55Q134 73 125 130Q121 169 80 195Q39 169 35 130Q26 73 80 55Z', '#f0d9a7', suit.color);
        shape(ctx, 'M80 67Q121 82 115 126Q112 160 80 181Q48 160 45 126Q39 82 80 67Z', null, suit.color, 1);
      }
      const scale = value === 1 ? 1.7 : value <= 3 ? 1.02 : .81;
      for (const [x, y] of positions) symbol(ctx, suit, x, y, scale);
    } else {
      portrait(ctx, suit, value);
    }
    corner(ctx, suit, indices[value - 1], settebello);
    ctx.translate(width, height);
    ctx.rotate(Math.PI);
    corner(ctx, suit, indices[value - 1], settebello);
    ctx.restore();
  }

  function cardImage(card, cssWidth) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = cssWidth;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', card.label);
    canvas.dataset.card = card.id;
    drawFace(canvas.getContext('2d'), card);
    return canvas;
  }

  window.ScopaCards = Object.freeze({ cards, width, height, drawFace });

  const gallery = document.querySelector('#mazzo-carte');
  if (!gallery) return;
  for (const suit of suits) {
    const row = document.createElement('section');
    const heading = document.createElement('h3');
    heading.textContent = suit.name;
    row.append(heading);
    const faces = document.createElement('div');
    faces.className = 'card-row';
    for (const card of cards.filter(card => card.suit === suit.id)) {
      faces.append(cardImage(card, '100%'));
    }
    row.append(faces);
    gallery.append(row);
  }

  const miniatures = document.querySelector('#miniature-carte');
  for (const card of cards.filter(card => card.value === 7)) {
    miniatures.append(cardImage(card, '36px'));
  }
  gallery.closest('.deck').hidden = false;
})();
