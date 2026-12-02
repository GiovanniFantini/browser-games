'use strict';

window.scalaTableArt = (() => {
  const width = 2048;
  const height = 1024;
  const atlas = document.createElement('canvas');
  atlas.width = width;
  atlas.height = height;
  const ctx = atlas.getContext('2d');
  const sprites = {};

  function sprite(id, x, y, w, h, draw) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    draw();
    ctx.restore();
    // Inset by half a texel to keep adjacent atlas pixels out of the filter.
    sprites[id] = [(x + .5) / width, (y + .5) / height, (x + w - .5) / width, (y + h - .5) / height];
  }

  function gradient(y0, y1, stops) {
    const paint = ctx.createLinearGradient(0, y0, 0, y1);
    stops.forEach(([at, color]) => paint.addColorStop(at, color));
    return paint;
  }

  function fill(shape, paint) {
    ctx.fillStyle = paint;
    ctx.fill(new Path2D(shape));
  }

  function line(shape, paint, width = 1) {
    ctx.strokeStyle = paint;
    ctx.lineWidth = width;
    ctx.stroke(new Path2D(shape));
  }

  function rounded(x, y, w, h, r, color) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function grain(light, dark) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 96;
    const brush = tile.getContext('2d');
    let seed = 12017;
    for (let i = 0; i < 1600; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      brush.fillStyle = i % 2 ? light : dark;
      brush.fillRect(seed % 96, (seed >>> 13) % 96, 1 + (seed >>> 22) % 3, 1);
    }
    return ctx.createPattern(tile, 'repeat');
  }

  function board() {
    const rim = 'M 244 13 Q 579 -10 914 13 Q 999 19 1039 61 L 1155 255 Q 1185 323 1134 364 Q 1088 408 932 414 L 246 414 Q 92 408 46 364 Q -5 323 25 255 L 140 61 Q 177 19 244 13 Z';
    const felt = 'M 245 26 Q 580 4 914 26 Q 988 28 1026 69 L 1129 250 Q 1159 310 1115 344 Q 1069 379 931 385 L 247 385 Q 110 379 65 344 Q 22 310 51 250 L 153 69 Q 189 28 245 26 Z';
    ctx.save();
    ctx.shadowColor = '#080706dc';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 12;
    ctx.translate(0, 18);
    fill(rim, '#3c251a');
    ctx.restore();
    fill(rim, gradient(5, 420, [[0, '#a17a4f'], [.11, '#6d4930'], [.56, '#6f4730'], [.83, '#ab7b4e'], [.95, '#68442c'], [1, '#3b221a']]));
    ctx.save();
    ctx.clip(new Path2D(rim));
    for (let i = 0; i < 110; i++) {
      const y = 12 + i * 4;
      line('M-25 ' + y + ' Q 430 ' + (y - (i % 7) * 2) + ' 1200 ' + (y + i % 5), '#2c1b1629');
    }
    ctx.restore();
    const light = ctx.createRadialGradient(590, 143, 20, 590, 168, 540);
    light.addColorStop(0, '#376c55');
    light.addColorStop(.64, '#244c3c');
    light.addColorStop(1, '#182c25');
    fill(felt, light);
    fill(felt, grain('#eadc9e16', '#091c1930'));
    line(felt, '#c2a277', 2);
    ctx.save();
    ctx.translate(23.6, 8);
    ctx.scale(.96, .93);
    line(felt, '#c2aa786b');
    ctx.restore();
  }

  function rack() {
    const side = 'M 21 18 Q 26 9 44 9 H 980 Q 999 9 1006 18 L 1027 118 Q 1028 134 1006 136 H 25 Q 4 134 6 118 Z';
    ctx.save();
    ctx.shadowColor = '#090603d6';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 6;
    fill(side, '#301c13');
    ctx.restore();
    fill(side, gradient(8, 136, [[0, '#9a7048'], [.15, '#63442f'], [.7, '#39261c'], [.82, '#a16b41'], [.9, '#644029'], [1, '#302018']]));
    line(side, '#ad8157', 1.5);
    rounded(29, 22, 976, 91, 4, '#211914');
    line('M22 117 H1011 M28 124 H1004', '#d2a87272');
    line('M428 128 H462 M570 128 H604', '#dfb78080');
  }

  const people = [
    { fabric: '#584741', seam: '#947c6a', dark: '#282626', skin: '#bd8a68', shade: '#6f4636', shirt: '#c4ae88' },
    { fabric: '#414f58', seam: '#7c8d94', dark: '#222b32', skin: '#a77251', shade: '#633f31', shirt: '#98998a' },
    { fabric: '#66654c', seam: '#a8a27a', dark: '#302f26', skin: '#d3a789', shade: '#8b6551', shirt: '#d9c5a5' },
  ];

  function torso(person) {
    const jacket = 'M 9 174 Q 10 126 28 90 Q 46 61 95 50 L 109 40 H 151 L 164 50 Q 212 59 232 90 Q 250 128 252 174 Z';
    const neckLight = ctx.createRadialGradient(130, 53, 5, 130, 48, 34);
    neckLight.addColorStop(0, person.skin);
    neckLight.addColorStop(.63, person.shade);
    neckLight.addColorStop(1, '#2b211b00');
    fill('M110 13 Q130 5 150 13 Q145 41 157 55 L130 83 L103 55 Q115 41 110 13 Z', neckLight);
    fill(jacket, gradient(43, 176, [[0, person.fabric], [.38, person.fabric], [1, person.dark]]));
    fill(jacket, grain('#cbb39616', '#17151130'));
    fill('M103 49 L130 81 L157 49 L147 126 L130 158 L112 125 Z', gradient(44, 153, [[0, person.shirt], [1, person.dark]]));
    fill('M104 50 L131 95 L116 153 L91 91 L100 82 L88 71 Z M156 50 L130 95 L142 153 L168 91 L159 82 L172 71 Z', person.fabric);
    line('M104 52 L131 95 L116 153 M156 52 L130 95 L143 153 M58 77 Q74 110 67 166 M201 77 Q186 110 193 166 M186 120 H204', person.seam, 1.5);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = gradient(116, 174, [[0, '#fff'], [1, '#fff0']]);
    ctx.fillRect(0, 0, 260, 182);
  }

  function arm(person) {
    const cuff = 'M0 10 Q22 7 37 25 L55 49 L40 68 Q21 60 7 47 L0 40 Z';
    fill(cuff, gradient(8, 70, [[0, person.dark], [.4, person.fabric], [1, person.dark]]));
    fill(cuff, grain('#ccb09726', '#120d0938'));
    fill('M40 43 L54 49 L64 59 L54 73 L36 63 Z', person.shirt);
    const hand = 'M49 53 Q56 50 65 56 L74 55 Q83 56 85 60 Q83 63 77 63 L72 62 L89 69 Q95 73 91 76 L81 74 Q89 78 85 81 L76 78 Q81 83 77 85 L65 79 Q61 83 55 78 L43 69 Z';
    ctx.save();
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.shadowColor = '#170d0a99';
    fill(hand, gradient(51, 84, [[0, person.skin], [.63, person.skin], [1, person.shade]]));
    ctx.restore();
    line('M70 69 L80 74 M66 73 L76 78 M64 76 L69 79 M59 59 Q61 62 61 65', person.shade);
  }

  function card(rank, suit) {
    rounded(2, 4, 60, 86, 5, '#1414118a');
    rounded(2, 2, 59, 85, 5, '#c8b18b');
    rounded(3, 3, 57, 82, 4, gradient(3, 85, [[0, '#fff3d4'], [1, '#e1cda8']]));
    const red = suit === '♥' || suit === '♦';
    ctx.fillStyle = red ? '#882c29' : '#203029';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(rank, 16, 23);
    ctx.font = '19px "Segoe UI Symbol", serif';
    ctx.fillText(suit, 15, 41);
    ctx.font = '30px "Segoe UI Symbol", serif';
    ctx.fillText(suit, 35, 67);
    line('M 28 27 H 51 M 11 75 H 51', '#9c826075');
  }

  function back() {
    rounded(2, 4, 60, 86, 5, '#150f0b9a');
    rounded(2, 2, 59, 85, 5, '#ebd5ac');
    rounded(5, 5, 53, 79, 3, gradient(5, 84, [[0, '#8e5446'], [1, '#512f28']]));
    ctx.save();
    ctx.clip(new Path2D('M8 8 H55 V81 H8 Z'));
    for (let x = -76; x < 56; x += 8) {
      line('M' + x + ' 8 l76 76 m0 -76 l-76 76', '#f7d39043');
    }
    ctx.restore();
    fill('M31.5 26 L46 44 L31.5 62 L17 44 Z', '#5a3129');
    line('M31.5 27 L45 44 L31.5 61 L18 44 Z M31.5 37 L37 44 L31.5 51 L26 44 Z', '#e3b476');
  }

  sprite('board', 0, 0, 1180, 468, board);
  sprite('rack', 0, 480, 1034, 152, rack);
  sprite('brass', 1040, 480, 4, 4, () => {
    ctx.fillStyle = '#f1cd83';
    ctx.fillRect(0, 0, 4, 4);
  });
  people.forEach((person, i) => {
    sprite('torso' + i, 1190, i * 186, 260, 182, () => torso(person));
    sprite('arm' + i, 1460, i * 96, 98, 91, () => arm(person));
  });

  // Example ranks for the layout study. No deck or dealing state is created.
  const cards = {
    scarletRun: ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
      .map(rank => rank + '♥').concat('J★'),
    blackRun: ['4♣', '5♣', '6♣', '7♣', '8♣', '9♣', '10♣'],
    group: ['Q♣', 'Q♦', 'Q♥', 'Q♠'],
    hand: ['2♦', '3♦', '4♦', '6♥', '7♥', '8♥', '9♠', '10♠', 'J♠', 'K♣', 'K♦', 'K♥', 'A♣', 'A♦'],
    discard: '8♦',
  };
  sprite('back', 0, 644, 64, 92, back);
  const faces = [...new Set([...cards.scarletRun, ...cards.blackRun, ...cards.group, ...cards.hand, cards.discard])];
  faces.forEach((face, i) => {
    sprite(face, 66 * (1 + i % 29), 644 + Math.floor(i / 29) * 94, 64, 92,
      () => card(face.slice(0, -1), face.at(-1)));
  });

  const deckArt = ScalaDeal.suits.flatMap(suit =>
    ScalaDeal.ranks.map(rank => ['face-' + rank + suit, rank, suit]));
  deckArt.push(['face-JOKER', 'JOKER'], ['back0', '', '', 0], ['back1', '', '', 1]);
  deckArt.forEach(([id, rank, suit, pack], i) => {
    sprite(id, 66 * (i % 31), 832 + Math.floor(i / 31) * 94, 64, 92,
      () => ctx.drawImage(ScalaCardArt.make(rank, suit, pack), 0, 0, 64, 92));
  });
  return { atlas, sprites, cards };
})();
