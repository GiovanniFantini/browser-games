// Un mazzo a doppia testa. I profili dei semi riprendono il disegno originale del Solitario.
export { mountScene } from './scene.js';

const suits = [
  ['cuori', '#ac3540', '#983344', 'M0 12C-5 7-13 2-13-4C-13-12-5-14 0-8C5-14 13-12 13-4C13 2 5 7 0 12Z'],
  ['quadri', '#ac3540', '#aa6540', 'M0-13 11 0 0 13-11 0Z'],
  ['fiori', '#172e2a', '#346357', 'M0-12C5-12 8-7 6-3C13-5 15 4 10 7C7 9 4 8 2 6L5 12H-5L-2 6C-4 8-7 9-10 7C-15 4-13-5-6-3C-8-7-5-12 0-12Z'],
  ['picche', '#172e2a', '#455977', 'M0-13C4-8 13-3 13 3C13 9 6 11 2 7L5 12H-5L-2 7C-6 11-13 9-13 3C-13-3-4-8 0-13Z']
];
const rankLabels = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const rankNames = ['Due','Tre','Quattro','Cinque','Sei','Sette','Otto','Nove','Dieci','Fante','Donna','Re','Asso'];
const ivory = '#fcf2d9', ink = '#20342f', gold = '#c49a57';
const path = (d,fill) => '<path d="'+d+'" fill="'+fill+'"/>';
const line = (d,color,width=1) => '<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+width+'" stroke-linecap="round" stroke-linejoin="round"/>';
const group = (transform,shapes) => '<g transform="'+transform+'">'+shapes+'</g>';
const pair = shapes => shapes+group('translate(120 168) rotate(180)',shapes);
function url(contents) {
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="168" viewBox="0 0 120 168">'+contents+'</svg>');
}
function pip(suit,x,y,size,angle=0) {
  return group('translate('+x+' '+y+') rotate('+angle+') scale('+size+')',path(suit[3],suit[1]));
}
const corners=[[-20,-42],[20,-42]];
const six=[...corners,[-20,0]], nine=[...corners,[-20,-14],[20,-14]];
const pairs={2:[[0,-39]],3:[[0,-39]],4:corners,5:corners,6:six,7:six,8:[...six,[0,-21]],9:nine,10:[...nine,[0,-29]]};

function portrait(rank,suit) {
  const panel=suit[2];
  const face='#ecc394', shadow='#c49972';
  const regalia={
    J:path('M39 54Q40 44 51 41L60 43 66 40 63 48 73 50 70 53 49 51Z',ink)+path('M42 47Q35 40 39 28Q45 30 49 41Z',gold),
    Q:path('M37 68Q30 46 43 40Q60 33 67 47L63 59 59 48 45 49 45 65 39 73Z',ink)+path('M40 46 37 34 46 39 50 30 55 38 62 32 61 43Z',gold),
    K:path('M44 60L53 64 62 60 64 65 60 72 52 75 44 68Z',ink)+path('M39 46 34 28 44 33 48 23 54 34 63 27 62 44Z',gold)
  };
  const staffs={
    J:line('M75 79 90 43',gold,2)+path('M84 55 87 40 92 34 91 45Z',ivory)+line('M82 54 89 58',gold,1.8),
    Q:line('M76 78Q83 68 84 54',gold,1.8)+path('M84 57Q74 53 77 48Q80 47 83 51Q81 42 86 43Q89 46 86 51Q92 46 94 49Q95 53 84 57Z',ivory),
    K:line('M79 79 84 45',gold,2)+path('M77 46 79 38 85 34 91 40 90 48 84 51Z',gold)+path('M80 44 85 38 88 43 84 47Z',panel)
  };
  const half=path('M24 84V38L36 24H85L96 37V84Z',panel)+
    line('M27 81V40L37 28H82L92 39V80M69 30 86 48M73 30 89 46M76 30 91 44',gold,.8)+
    path('M25 84Q31 75 44 71L49 66 58 66 60 71Q70 72 81 84Z',ink)+
    path('M44 49Q45 41 54 42Q61 42 63 48L63 54 67 58 63 59 62 65 57 68 57 73 50 75 48 69 44 65Z',face)+
    path('M44 53 48 56 50 65 55 69 51 72 46 65Z',shadow)+
    (rank==='J'?path('M40 51Q44 43 54 45L61 49 52 50 48 54 49 62 45 65 40 60Z',ink):'')+
    line('M56 52 61 51M58 54H60M61 61H63',ink,1)+regalia[rank]+
    path('M37 75 43 71 52 78 59 71 66 74 53 84H48Z',gold)+
    line('M30 82 35 78 43 84M59 83 68 77 73 80',ivory,1)+staffs[rank];
  return pair(half)+line('M24 84H96',gold,1.3);
}
function face(index) {
  const suit=suits[Math.floor(index/13)], rank=rankLabels[index%13];
  const corner='<text x="12" y="21" fill="'+suit[1]+'" text-anchor="middle" font-family="Georgia,serif" font-size="'+(rank==='10'?16:20)+'" font-weight="bold">'+rank+'</text>'+pip(suit,12,31,.38);
  let body;
  if(rank==='A'){
    body=pair(line('M32 77 60 47 88 77M36 76 60 53 84 76',gold,1.15))+pip(suit,60,84,1.65);
  }else if(pairs[rank]){
    const mirrored=pairs[rank].map(([x,y])=>pip(suit,60+x,84+y,.55)).join('');
    body=pair(mirrored)+(Number(rank)%2?pip(suit,60,84,.55):'');
  }else body=portrait(rank,suit);
  return url('<rect x=".6" y=".6" width="118.8" height="166.8" rx="6" fill="'+ivory+'" stroke="#bfa984" stroke-width="1.2"/>'+pair(corner)+body);
}

function back() {
  const lattice = '<defs><pattern id="felt" width="12" height="12" patternUnits="userSpaceOnUse">' +
    line('M0 6 6 0 12 6 6 12Z', '#53808c', 0.65) + '</pattern></defs>';
  const frame = '<rect x="8" y="8" width="104" height="152" rx="8" fill="url(#felt)" stroke="#d7bb82"/>' +
    '<rect x="13" y="13" width="94" height="142" rx="7" fill="none" stroke="#71949b"/>';
  const emblem = '<circle cx="60" cy="84" r="31" fill="#172e43" stroke="#d7bb82" stroke-width="1.5"/>' +
    '<circle cx="60" cy="84" r="26" fill="none" stroke="#71949b" stroke-dasharray="2 3"/>' +
    pair(line('M45 75 54 68 75 89 66 98ZM50 73 69 92', '#ecd8aa', 1.25));
  return url(lattice + '<rect x=".6" y=".6" width="118.8" height="166.8" rx="6" fill="' + ivory + '" stroke="#a9a995"/>' +
    '<rect x="4" y="4" width="112" height="160" rx="4" fill="#182d40"/>' + frame + emblem);
}
const faces=Array.from({length:52},(_,i)=>face(i));
const cardBack=back();
function assertId(id) {
  if(!Number.isInteger(id)||id<0||id>=52)throw new RangeError('Carta fuori dal mazzo');
}
export function cardName(id){assertId(id);return rankNames[id%13]+' di '+suits[Math.floor(id/13)][0];}
export function cardImage(id){assertId(id);return faces[id];}
export function backImage(){return cardBack;}
