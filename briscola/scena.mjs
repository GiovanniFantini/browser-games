import { cards } from './partita.mjs';
import { briscolaCamera, createBriscolaRenderer } from './renderer.mjs';

const cardSize = [.116, .18125];
export const stockPlace = [.46, .018, -.008];
const trumpPlace = [.412, .004, .099];
const markerPlace = [.43, .002, .229];
const rivalSeat = [0, -.025, -.655];
const playPlaces = [[-.096, .006, .034], [.096, .006, -.045]];
export const handPlace = (seat, index, count) => [(index - (count - 1) / 2) * .137, .016, seat === 0 ? .348 : -.43];
export const dropArea = (x, y) => x >= 33 && x <= 63 && y >= 33 && y <= 63;

const dealStep = 140;
const revealTime = 320;
export const dealDuration = 6 * dealStep + revealTime;

export function dealFrame(elapsed) {
  const landed = Math.min(6, Math.floor(elapsed / dealStep));
  return {
    landed,
    progress: (elapsed % dealStep) / dealStep,
    reveal: Math.max(0, Math.min(1, (elapsed - 6 * dealStep) / revealTime)),
  };
}

export function dealtCount(frame, seat, dealer) {
  return Math.floor((frame.landed + Number(seat !== dealer)) / 2);
}

export const tableLabels = {
  'player-pile': briscolaCamera.project(-.36, .005, .14),
  'rival-pile': briscolaCamera.project(-.36, .005, -.31),
  'stock-count': briscolaCamera.project(stockPlace[0], stockPlace[1], stockPlace[2] - .125),
  trump: briscolaCamera.project(markerPlace[0] + .056, markerPlace[1], markerPlace[2]),
};

export function trickLabelPlace(seat) {
  const [x, y, z] = playPlaces[seat];
  return briscolaCamera.project(x, y, z - cardSize[1] / 2 - .008);
}

export function hitBox([x, y, z]) {
  const [width, length] = cardSize;
  const corners = [-1, 1].flatMap(a => [-1, 1].map(b =>
    briscolaCamera.project(x + a * width / 2, y, z + b * length / 2)));
  const xs = corners.map(point => point[0]);
  const ys = corners.map(point => point[1]);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}

export const pointerPlace = (x, y) => briscolaCamera.unproject(x, y, .016);

function raster(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  return canvas;
}

function rounded(ctx, x, y, width, height, radius, color) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = color;
  ctx.fill();
}

function makeArt(suit) {
  const { width, height, drawFace, drawSuit } = globalThis.BriscolaArt;
  const chair = raster(384, 128, ctx => {
    const rail = ctx.createLinearGradient(0, 0, 0, 128);
    rail.addColorStop(0, '#d39e67');
    rail.addColorStop(.24, '#8a513b');
    rail.addColorStop(1, '#3f2825');
    rounded(ctx, 1, 1, 382, 127, 51, rail);
    rounded(ctx, 10, 10, 364, 117, 41, '#402531');
    const leather = ctx.createLinearGradient(0, 12, 0, 118);
    leather.addColorStop(0, '#784554');
    leather.addColorStop(1, '#422a36');
    rounded(ctx, 15, 15, 354, 112, 36, leather);
    ctx.beginPath();
    ctx.roundRect(23, 23, 338, 102, 29);
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = '#d7a47e';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  const wood = raster(512, 512, ctx => {
    const gradient = ctx.createLinearGradient(0, 0, 512, 512);
    gradient.addColorStop(0, '#ac7651');
    gradient.addColorStop(.58, '#58362c');
    gradient.addColorStop(1, '#83543c');
    rounded(ctx, 1, 1, 510, 510, 52, gradient);
    ctx.save();
    ctx.clip();
    for (let y = 0; y < 512; y += 3) {
      ctx.strokeStyle = y % 7 ? '#ffffff12' : '#1c100e45';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(170, y + 9 * Math.sin(y), 330, y + 13, 512, y - 4);
      ctx.stroke();
    }
    ctx.restore();
  });
  const felt = raster(512, 512, ctx => {
    const gradient = ctx.createRadialGradient(252, 240, 30, 252, 240, 374);
    gradient.addColorStop(0, '#245c80');
    gradient.addColorStop(1, '#102c46');
    rounded(ctx, 1, 1, 510, 510, 43, gradient);
    ctx.save();
    ctx.clip();
    let noise = 43;
    for (let i = 0; i < 17000; i++) {
      noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0;
      ctx.fillStyle = i % 2 ? '#f5f4e012' : '#07162223';
      ctx.fillRect(noise >>> 23, (noise >>> 12) & 511, 1, 1);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.roundRect(6, 6, 500, 500, 40);
    ctx.strokeStyle = '#d1ac6c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(11, 11, 490, 490, 35);
    ctx.strokeStyle = '#d1ac6c72';
    ctx.setLineDash([2, 4]);
    ctx.stroke();
  });
  const back = raster(width, height, ctx => {
    rounded(ctx, 1, 1, 158, 248, 12, '#ffe4b2');
    rounded(ctx, 5, 5, 150, 240, 9, '#542b3d');
    for (let y = 19; y < 235; y += 14) {
      for (let x = 20; x < 145; x += 15) {
        ctx.beginPath();
        ctx.moveTo(x, y - 4);
        ctx.lineTo(x + 5, y);
        ctx.lineTo(x, y + 4);
        ctx.lineTo(x - 5, y);
        ctx.closePath();
        ctx.fillStyle = '#b98167';
        ctx.fill();
      }
    }
    rounded(ctx, 41, 86, 78, 78, 39, '#e5bc78');
    rounded(ctx, 46, 91, 68, 68, 34, '#653649');
    rounded(ctx, 64, 109, 32, 32, 16, '#e5bc78');
  });
  const marker = raster(128, 128, ctx => {
    rounded(ctx, 2, 2, 124, 124, 62, '#c69856');
    rounded(ctx, 8, 8, 112, 112, 56, '#f2ce86');
    rounded(ctx, 15, 15, 98, 98, 49, '#fff0bd');
    drawSuit(ctx, suit, 64, 64, 1.65);
  });
  const shadow = raster(64, 64, ctx => rounded(ctx, 1, 1, 62, 62, 9, '#0b111a75'));
  const edges = raster(width, height, ctx => rounded(ctx, 1, 1, width - 2, height - 2, 11, '#c6b59b'));
  const winner = raster(128, 192, ctx => rounded(ctx, 2, 2, 124, 188, 15, '#ffdb8c'));
  const line = raster(128, 64, ctx => {
    ctx.beginPath();
    ctx.roundRect(3, 3, 122, 58, 12);
    ctx.strokeStyle = '#ffdf9f';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  return { chair, wood, felt, back, edges, marker, shadow, line, winner, face: card => raster(width, height, ctx => drawFace(ctx, card)) };
}

export function openScene(gl, suit) {
  const renderer = createBriscolaRenderer(gl, makeArt(suit));
  function drawCard(id, xyz, rotation = 0, roll = 0) {
    const [x, y, z] = xyz;
    renderer.draw('shadow', x + .004, y - .001, z + .006, ...cardSize, { rotation });
    renderer.draw(id ? cards[id] : 'back', ...xyz, ...cardSize, { rotation, roll });
  }

  function dealCard(from, to, progress, lift) {
    const eased = 1 - (1 - progress) ** 2;
    const position = from.map((axis, i) => axis + (to[i] - axis) * eased);
    position[1] += lift * Math.sin(Math.PI * progress);
    return position;
  }

  return {
    paint(canvas, state, motion, drag, distribution, drawing, counting) {
      const { width, height } = canvas.getBoundingClientRect();
      const scale = Math.min(devicePixelRatio, 2);
      const pixels = [Math.round(width * scale), Math.round(height * scale)];
      if (canvas.width !== pixels[0]) canvas.width = pixels[0];
      if (canvas.height !== pixels[1]) canvas.height = pixels[1];
      renderer.begin(...pixels);
      renderer.draw('chair', ...rivalSeat, .56, .145, { upright: true });
      renderer.draw('wood', 0, -.019, -.080, 1.64, 1.19);
      renderer.draw('felt', 0, 0, -.080, 1.55, 1.12);
      if (!distribution) renderer.draw('marker', ...markerPlace, .082, .082);
      if (drag?.moving) renderer.draw('line', -.028, .002, 0, .56, .36);
      if (!distribution && state.stock.length) drawCard(state.briscola.carta, trumpPlace, -Math.PI / 2);
      if (state.stock.length > 1 || state.phase === 'finita') {
        const layers = Math.ceil(Math.max(1, state.stock.length - 1) / 5);
        for (let layer = layers; layer > 0; layer--) {
          renderer.draw('edges', stockPlace[0] + layer * .0007, stockPlace[1] - layer * .001,
            stockPlace[2] + layer * .002, ...cardSize);
        }
        drawCard(null, stockPlace);
      }
      state.piles.forEach((pile, seat) => {
        if (!pile.length) return;
        const z = seat === 0 ? .22 : -.23;
        if (state.phase !== 'finita') {
          drawCard(null, [-.43, .005, z], .12);
          return;
        }
        const pair = Math.min(counting?.pair ?? Infinity, pile.length / 2 - 1);
        const progress = counting?.pair === pair ? counting.progress : 1;
        const from = [-.44, .005, z];
        if ((pair + 1) * 2 < pile.length || progress < 1) drawCard(null, from, .12);
        for (let i = 0; i < 2; i++) {
          const to = [-.405 + .122 * i, .008, z];
          const roll = Math.PI * Math.min(progress, 1 - progress);
          drawCard(progress < .5 ? null : pile[pair * 2 + i], dealCard(from, to, progress, .02), 0, roll);
        }
      });
      state.hands.forEach((hand, seat) => hand.forEach((id, index) => {
        if (distribution && index >= dealtCount(distribution, seat, state.dealer)) return;
        if ((seat === 0 && drag?.id === id && drag.moving) || (motion?.id === id && motion.seat === seat)) return;
        drawCard(seat === 0 ? id : null, handPlace(seat, index, hand.length));
      }));
      if (distribution) {
        const { landed, progress, reveal } = distribution;
        if (landed < 6) {
          const seat = landed % 2 === 0 ? state.turn : state.dealer;
          const destination = handPlace(seat, Math.floor(landed / 2), 3);
          drawCard(null, dealCard(stockPlace, destination, progress, .028));
        } else {
          const position = dealCard(stockPlace, trumpPlace, reveal, .031);
          const roll = Math.PI * Math.min(reveal, 1 - reveal);
          drawCard(reveal > .5 ? state.briscola.carta : null, position, -Math.PI / 2 * reveal, roll);
        }
      }
      if (motion?.trick && motion.collect === undefined) {
        const [x, y, z] = playPlaces[motion.trick.taker];
        renderer.draw('winner', x, y - .001, z, cardSize[0] + .009, cardSize[1] + .012);
      }
      const collectionEnd = motion?.collect === undefined ? null : [-.43, .008, motion.trick.taker === 0 ? .22 : -.23];
      if (state.lead) {
        const source = playPlaces[1 - state.turn];
        drawCard(state.lead, collectionEnd ? dealCard(source, collectionEnd, motion.collect, .018) : source);
      }
      if (motion) {
        const { id, seat, from, progress } = motion;
        const ease = 1 - (1 - progress) ** 2;
        const position = from.map((axis, i) => axis + (playPlaces[seat][i] - axis) * ease);
        position[1] += .023 * Math.sin(progress * Math.PI);
        drawCard(seat === 0 || progress > .46 ? id : null,
          collectionEnd ? dealCard(position, collectionEnd, motion.collect, .026) : position);
      }
      if (drawing) {
        const { seat, card, fromTrump, progress } = drawing;
        const count = state.hands[seat].length;
        const destination = handPlace(seat, count, count + 1);
        const from = fromTrump ? trumpPlace : stockPlace;
        drawCard(fromTrump ? card : null, dealCard(from, destination, progress, .028),
          fromTrump ? -Math.PI / 2 * (1 - progress) : 0);
      }
      if (drag?.moving) drawCard(drag.id, drag.place);
      canvas.dataset.webgl = String(gl.getError() === gl.NO_ERROR);
    },
    dispose: renderer.dispose,
  };
}
