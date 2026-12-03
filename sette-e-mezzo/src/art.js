// Adattamento vettoriale autonomo della tavola Scopa, revisione SHA-256
// 30473c132a722cad061cf3eb02b4bc1b66352dbdc41639acc7fad830833240e0.
export { mountScene } from './scene.js';

const ink = '#292522';
const paper = '#fff1d2';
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


function path(d, fill, stroke = ink, width = 2) {
  return `<path d="${d}" fill="${fill ?? 'none'}" stroke="${stroke ?? 'none'}" stroke-width="${width}"/>`;
}
function circle(x,y,r,fill,stroke,width=2) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke ?? 'none'}" stroke-width="${width}"/>`;
}
function star(fill) {
  return path('M0 -13 4 -4 13 0 4 4 0 13 -4 4 -13 0 -4 -4Z', fill, null);
}
function suitMark(suit) {
  const {color,shade} = suit;
  const shapes = [];
  switch (suit.id) {
    case 'denari':
      shapes.push(circle(0, 0, 19, shade, color, 3));
      shapes.push(circle(0, 0, 13.5, '#f9d880', color, 1.8));
      shapes.push(star(color));
      break;
    case 'coppe':
      shapes.push(path('M-13 -10C-28 -18 -27 4 -9 3M13 -10C28 -18 27 4 9 3', null, color, 3));
      shapes.push(path('M-15 -15H15C15 -3 10 5 3 6V12L12 16V19H-12V16L-3 12V6C-10 5 -15 -3 -15 -15Z', shade, color, 3));
      shapes.push(path('M-12 -10H12M-8 17H8', null, color, 1.7));
      break;
    case 'spade':
    
      shapes.push(path('M0 -25 6 -14 3 8H-3L-6 -14Z', shade, color, 2.7));
      shapes.push(path('M-3 11H3V22H-3ZM-10 7Q0 11 10 7V11H-10Z', color, color, 1.5));
      shapes.push(path('M0 -18V4', null, color, 1.4));
      break;
    case 'bastoni':
    
      shapes.push(path('M-6 22 -6 -6 -10 -14Q-10 -25 1 -24Q10 -23 10 -14L5 -6 3 22Z', shade, color, 3));
      shapes.push(path('M-4 -15 5 -17M-3 -8 3 -10M-5 12 3 10', null, color, 2.2));
      break;
  }

  const angle = suit.id === 'spade' || suit.id === 'bastoni' ? 36 : 0;
  return `<g id="seed" transform="rotate(${angle})">${shapes.join('')}</g>`;
}
function mark(x, y, scale) {
  return `<use href="#seed" transform="translate(${x} ${y}) scale(${scale})"/>`;
}
function portrait(suit,value) {
  const shapes = [];
  const { color, shade } = suit;
  const gold = '#e0ab53';
  const skin = '#edb386';
  const pale = '#f9dfa5';
  shapes.push(path('M0 -79Q54 -59 54 -4V26Q54 59 0 81Q-54 59 -54 26V-4Q-54 -59 0 -79Z', '#f0d9a7', color, 2));
  shapes.push(path('M-44 34Q0 15 44 34M-40 43Q0 30 40 43M-32 52Q0 43 32 52', null, color, 1));
  for (const x of [-36, 36]) {
    shapes.push(`<g transform="translate(${x} -32) scale(.55)">${star(color)}</g>`);
  }

  if (value === 9) {
    // The rider and horse share one silhouette to keep the cavallo legible at a glance.
    shapes.push(path('M-48 38Q-55 22 -30 16L3 15 19 -8 20 -29 30 -21 38 -26 39 -14 49 1 43 11 31 8 23 43Q-6 59 -35 42L-43 49Z', pale));
    shapes.push(path('M20 -23 17 -8 4 12 16 24 28 3 28 -12Z', color));
    shapes.push(path('M-37 18Q-13 9 8 18L4 34Q-15 42 -36 32Z', color));
    shapes.push(path('M-34 25Q-14 19 6 24M34 -3 42 5M32 6 44 -1', null, gold, 2.5));
    shapes.push(circle(34, -9, 2, ink));
    shapes.push(path('M-40 21 -34 -13 -14 -22 5 -8 15 5 9 11 -7 2 -12 14 -6 24 -17 34 -30 26 -20 20 -27 7 -33 25Z', shade));
    shapes.push(path('M-32 -11 -20 -10 -9 4 -15 6 -25 -3 -31 17 -39 21Z', color));
    shapes.push(path('M-27 -30 -25 -42 -10 -47 -3 -37 2 -33 -4 -30 -5 -23 -16 -22 -21 -16 -29 -22Z', skin));
    shapes.push(path('M-32 -32 -32 -42 -22 -53 -10 -54 -1 -43 3 -40 -17 -37 -21 -26 -27 -25 -27 -34Z', color));
    shapes.push(path('M-29 -42Q-14 -36 -5 -44M-14 -52 -10 -62 -7 -54', null, gold, 3));
    shapes.push(circle(-8, -34, 1.5, ink));
    shapes.push(circle(9, 7, 4, skin, ink));
  } else if (value === 8) {
    shapes.push(path('M-41 47 -36 12Q-31 -6 -12 -11L10 -10Q23 -2 27 15L39 49Q0 73 -41 47Z', shade));
    shapes.push(path('M-36 12 -23 1 -13 18 -15 41 -31 45 -41 32Z', color));
    shapes.push(path('M-15 -10 -7 -21 9 -20 15 -7 1 5Z', pale));
    shapes.push(path('M-20 -34 -9 -47 11 -46 18 -35 17 -27 24 -23 16 -19 13 -11 0 -10 -10 -18 -17 -16Z', skin));
    shapes.push(path('M-23 -31 -27 -42 -15 -52 6 -57 20 -48 24 -40 8 -36 -4 -37 -10 -22 -19 -20Z', color));
    shapes.push(path('M-24 -42Q-1 -48 20 -44M-12 -51 -22 -62 -9 -59 -1 -54', null, gold, 3));
    shapes.push(path('M-28 37 25 15 31 24 -19 49Z', gold));
    shapes.push(circle(11, -29, 1.7, ink));
    shapes.push(circle(27, 21, 5, skin, ink));
  } else {
    shapes.push(path('M-46 48 -38 7 -16 -9H16L38 7 46 48Q0 79 -46 48Z', color));
    shapes.push(path('M-38 8 -14 4 0 18 14 4 38 8 29 30 15 21 0 27 -15 21 -29 30Z', pale));
    shapes.push(path('M-23 42 0 32 23 42 19 54 0 62 -19 54Z', shade, gold));
    shapes.push(path('M-22 -35Q0 -53 22 -35L19 -15 10 -2H-10L-19 -15Z', skin));
    shapes.push(path('M-20 -23 -11 -15 -5 -21H5L11 -15 20 -23 18 -8 10 3 0 7 -10 3 -18 -8Z', color));
    shapes.push(path('M-21 -35 -26 -55 -13 -49 -8 -63 0 -53 8 -63 13 -49 26 -55 21 -35Z', gold));
    shapes.push(path('M-19 -40H19M-11 -29H-6M6 -29H11M-4 -10H4', null, ink, 2));
    shapes.push(circle(0, -46, 3, color));
  }


  shapes.push(mark(value === 9 ? -33 : 35, value === 9 ? 55 : 36,.65));
  return `<g transform="translate(80 126)">${shapes.join('')}</g>`;
}
function frame(color) {
  return path('M13 1H147Q159 1 159 13V237Q159 249 147 249H13Q1 249 1 237V13Q1 1 13 1Z',paper,color,2)
    +path('M36 17H143V215L124 233H17V36Z',null,color,1.3)
    +path('M57 18 80 31 103 18M57 232 80 219 103 232',null,color,1.4);
}
function indexCorner(rank,suit,wild) {
  const index = `<text x="23" y="${wild ? 32 : 35}" font-size="31" fill="${wild ? paper : suit.color}">${indices[rank-1]}</text>`;
  if (!wild) return index + mark(23,50,.39);
  return path('M6 38V14Q6 6 14 6H146Q154 6 154 14V38L80 43Z','#732c39','#ac8340',1.8)
    +index+`<text x="91" y="31" font-size="23" letter-spacing="2" fill="#fff3c8">MATTA</text>`;
}
function svgUrl(title,drawing) {
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="250" viewBox="0 0 160 250" stroke-linejoin="round" stroke-linecap="round" font-family="Georgia,serif" text-anchor="middle" font-weight="bold"><title>${title}</title>${drawing}</svg>`);
}
function face(id) {
  const suit=suits[Math.floor(id/10)], rank=id%10+1, wild=id===9;
  const corner=indexCorner(rank,suit,wild);
  let subject;
  if (rank>7) {
    subject=portrait(suit,rank);
    if (wild) {
      const rays = Array.from({length:24},(_,i)=>
        `<path d="M0 -51V-62" transform="rotate(${i*15})" stroke="#ad7335" stroke-width="1.7"/>`).join('');
      subject = `<g transform="translate(80 125) scale(1 1.24)">${circle(0,0,65,'#efca74','#a77935',2)}${rays}</g>` + subject;
    }
  }
  else {
    const shield=rank===1?path('M80 55Q134 73 125 130Q121 169 80 195Q39 169 35 130Q26 73 80 55Z','#f0d9a7',suit.color)
      +path('M80 67Q121 82 115 126Q112 160 80 181Q48 160 45 126Q39 82 80 67Z',null,suit.color,1):'';
    const scale=rank===1?1.7:rank<=3?1.02:.81;
    subject=shield+layouts[rank-1].map(([x,y])=>mark(x,y,scale)).join('');
  }
  return svgUrl(cardName(id),`<defs>${suitMark(suit)}</defs>${frame(wild?'#732c39':suit.color)}${subject}${corner}<g transform="rotate(180 80 125)">${corner}</g>`);
}
export function cardName(id) {
  if(!Number.isInteger(id)||id<0||id>=40)throw new RangeError('Carta fuori mazzo.');
  return ranks[id%10]+' di '+suits[Math.floor(id/10)].id+(id===9?' (matta)':'');
}
const faces=Array.from({length:40},(_,id)=>face(id));
export function cardImage(id) {
  if(!Number.isInteger(id)||id<0||id>=faces.length)throw new RangeError('Carta fuori mazzo.');
  return faces[id];
}
const wine='#772c39', cream='#f7e3b1', gold='#c7985d';
const rosette=Array.from({length:8},(_,i)=>
  `<path transform="rotate(${i*45})" d="M0 -5Q-10 -16 0 -30Q10 -16 0 -5Z" fill="${gold}" stroke="${cream}" stroke-width="1"/>`).join('');
const pattern='<defs><pattern id="vine" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 11Q11 3 22 11Q11 19 0 11ZM11 0Q3 11 11 22Q19 11 11 0Z" fill="none" stroke="#d4a675" stroke-width=".8"/></pattern></defs>';
const back=svgUrl('Dorso del Sette e mezzo',pattern +frame(wine)
  +'<rect x="5" y="5" width="150" height="240" rx="9" fill="#772c39"/><rect x="11" y="11" width="138" height="228" rx="6" fill="url(#vine)" stroke="#dbae75" stroke-width="2"/>'
  +`<g transform="translate(80 125)">${path('M0 -53 42 0 0 53 -42 0Z',wine,cream,2)}${rosette}${circle(0,0,5,cream,gold,2)}</g>`);
export function backImage() { return back; }
