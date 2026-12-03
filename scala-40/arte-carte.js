// Original Solitario deck, adapted locally for the Scala 40 table.
const ScalaCardArt = (() => {
  const width = 252;
  const height = 352;
  const ivory = '#fff3d9';
  const brass = '#bd8d4e';
  const navy = '#193347';
  const suits = {
    '♣': { ink: '#152b35', accent: '#367a75', shape: 'M0-12C5-12 8-7 6-3C13-5 15 4 10 7C7 9 4 8 2 6L5 12H-5L-2 6C-4 8-7 9-10 7C-15 4-13-5-6-3C-8-7-5-12 0-12Z' },
    '♦': { ink: '#a11c2d', accent: '#bc633b', shape: 'M0-13 12 0 0 13-12 0Z' },
    '♥': { ink: '#a11c2d', accent: '#9e4359', shape: 'M0 12C-5 7-13 2-13-4C-13-12-5-14 0-8C5-14 13-12 13-4C13 2 5 7 0 12Z' },
    '♠': { ink: '#152b35', accent: '#475d8d', shape: 'M0-13C4-8 13-3 13 3C13 9 6 11 2 7L5 12H-5L-2 7C-6 11-13 9-13 3C-13-3-4-8 0-13Z' },
  };
  const glyphs = {
    A: 'M1 17 7 1H9L15 17M3.5 11H12.5',
    2: 'M1 4Q2 1 7 1H9Q15 1 15 6Q15 9 11 11L2 16V17H15',
    3: 'M2 1H14L9 8H10Q15 8 15 12Q15 17 9 17H6Q2 17 1 14',
    4: 'M11 17V1H9L1 11V12H15',
    5: 'M14 1H3L2 8H9Q15 8 15 12Q15 17 9 17H6Q2 17 1 14',
    6: 'M13 2Q11 1 8 1Q1 1 1 11Q1 17 8 17Q15 17 15 12Q15 8 9 8Q3 8 1 11',
    7: 'M1 1H15L7 17',
    8: 'M8 8Q2 8 2 4Q2 1 8 1Q14 1 14 4Q14 8 8 8Q1 8 1 13Q1 17 8 17Q15 17 15 13Q15 8 8 8Z',
    9: 'M3 16Q5 17 8 17Q15 17 15 7Q15 1 8 1Q1 1 1 6Q1 10 7 10Q13 10 15 7',
    1: 'M3 4 8 1V17M3 17H13',
    0: 'M8 1Q1 1 1 9Q1 17 8 17Q15 17 15 9Q15 1 8 1Z',
    J: 'M4 1H14V12Q14 17 8 17H6Q1 17 1 13',
    Q: 'M8 1Q1 1 1 9Q1 17 8 17Q15 17 15 9Q15 1 8 1ZM10 12 15 17',
    K: 'M2 1V17M14 1 2 11M7 7 15 17',
    O: 'M8 1Q1 1 1 9Q1 17 8 17Q15 17 15 9Q15 1 8 1Z',
    L: 'M2 1V17H15',
    Y: 'M1 1 8 9 15 1M8 9V17',
  };
  // One representative of each pair. A central pip has a fixed upright orientation.
  const corners = [[-51, -105], [51, -105]];
  const six = [...corners, [-51, 0]];
  const nine = [...corners, [-51, -35], [51, -35]];
  const centre = [0, 0];
  const layouts = {
    A: [centre],
    2: [[0, -105]],
    3: [[0, -105], centre],
    4: corners,
    5: [...corners, centre],
    6: six,
    7: [...six, centre],
    8: [...six, [0, -52]],
    9: [...nine, centre],
    10: [...nine, [0, -70]],
  };
  const courts = {
    J: {
      hair: 'M50 106V88L61 70 95 64 115 79 119 95 99 84 78 87 70 105 60 113Z',
      headpiece: 'M46 89 58 67 92 64 117 74 132 85 105 82 75 84Z',
      emblem: 'M163 98 144 128H159L151 151 180 119H164L174 98Z',
    },
    Q: {
      hair: 'M48 143V96Q48 67 85 65Q117 66 117 95L110 113 101 93 75 86 66 115 70 139 60 151Z',
      headpiece: 'M53 82 52 62 70 73 83 56 96 72 114 61 112 82Z',
      emblem: 'M159 146 132 111Q158 86 185 111L159 146ZM159 146 145 104M159 146V99M159 146 173 104',
    },
    K: {
      hair: 'M50 105V88L67 70 104 70 115 84 115 99 102 87H79L72 106 64 118Z',
      beard: 'M105 113 116 118 114 147 100 158 77 145 74 119 86 129 104 126Z',
      headpiece: 'M49 85 47 60 64 71 81 53 98 71 117 60 115 85Z',
      emblem: 'M159 99A11 11 0 1 0 159 121A11 11 0 1 0 159 99ZM159 121V148H170M159 137H167',
    },
  };

  function fill(ctx, colour, shape) {
    ctx.fillStyle = colour;
    ctx.fill(new Path2D(shape));
  }

  function stroke(ctx, colour, lineWidth, shape) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = lineWidth;
    ctx.stroke(new Path2D(shape));
  }

  function pair(ctx, draw) {
    draw();
    ctx.save();
    ctx.translate(width, height);
    ctx.scale(-1, -1);
    draw();
    ctx.restore();
  }

  function pip(ctx, suit, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    fill(ctx, suit.ink, suit.shape);
    ctx.restore();
  }

  function index(ctx, rank, suit) {
    ctx.save();
    ctx.translate(11, 10);
    ctx.scale(rank === '10' ? 1.7 : 2.25, 2.25);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const digit of rank) {
      stroke(ctx, suit.ink, 3.2, glyphs[digit]);
      ctx.translate(19, 0);
    }
    ctx.restore();
    pip(ctx, suit, 28, 72, 1.26);
  }

  function portrait(ctx, design, suit) {
    fill(ctx, suit.accent, 'M37 176V62L58 43H194L215 62V176Z');
    stroke(ctx, ivory, 1.5, 'M44 168V65L61 50H191L208 65V168M122 171 201 92M136 171 201 106M150 171 201 120');
    fill(ctx, navy, 'M40 176 50 156 82 141 111 145 136 153 170 176Z');
    fill(ctx, '#e8b47e', 'M62 105 69 84 100 80 110 93 110 106 118 115 109 118 108 135 98 141H91L91 151 77 154 73 130 65 124Z');
    fill(ctx, navy, design.hair);
    if (design.beard) fill(ctx, navy, design.beard);
    fill(ctx, brass, design.headpiece);
    stroke(ctx, navy, 2.5, 'M94 101H103');
    fill(ctx, brass, 'M57 154 69 148 88 164 112 147 124 152 98 176H77Z');
    stroke(ctx, ivory, 3, design.emblem);
    fill(ctx, ivory, 'M183 61H188L197 70V78L188 87H180L171 78V70L180 61Z');
    pip(ctx, suit, 184, 74, 0.7);
  }

  function face(ctx, rank, suit) {
    ctx.fillStyle = ivory;
    ctx.fillRect(0, 0, width, height);
    index(ctx, rank, suit);
    ctx.save();
    ctx.translate(width, height);
    ctx.scale(-1, -1);
    // Sample the original index so both corners share the same antialiasing.
    ctx.drawImage(ctx.canvas, 0, 0, 82, 91, 0, 0, 82, 91);
    ctx.restore();
    if (courts[rank]) {
      pair(ctx, () => portrait(ctx, courts[rank], suit));
      stroke(ctx, brass, 2, 'M37 176H215');
      return;
    }
    for (const [x, y] of layouts[rank]) {
      const draw = () => pip(ctx, suit, width / 2 + x, height / 2 + y, rank === 'A' ? 2.65 : 1.24);
      if (x === 0 && y === 0) draw();
      else pair(ctx, draw);
    }
    if (rank === 'A') {
      stroke(ctx, brass, 2, 'M126 117 185 176 126 235 67 176Z');
      pair(ctx, () => stroke(ctx, brass, 2, 'M126 105 103 128M126 105 149 128'));
    }
  }

  function joker(ctx) {
    ctx.fillStyle = ivory;
    ctx.fillRect(0, 0, width, height);
    pair(ctx, () => {
      ctx.save();
      ctx.translate(29, 34);
      ctx.scale(1.65, 1.65);
      stroke(ctx, navy, 2.5, 'M0-12 3-4 12 0 3 4 0 12-3 4-12 0-3-4Z');
      ctx.restore();
      fill(ctx, navy, 'M126 89 195 176H57Z');
      fill(ctx, '#a11c2d', 'M72 166 57 113 126 145 195 113 180 166Z');
      fill(ctx, brass, 'M48 113 57 104 66 113 57 122ZM186 113 195 104 204 113 195 122Z');
    });
    ctx.fillStyle = ivory;
    ctx.fillRect(56, 160, 140, 32);
    ctx.save();
    ctx.translate(71, 165);
    ctx.scale(1.2, 1.2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const letter of 'JOLLY') {
      stroke(ctx, navy, 2.8, glyphs[letter]);
      ctx.translate(19, 0);
    }
    ctx.restore();
  }

  function back(ctx, pack) {
    const field = pack === 0 ? navy : '#752f36';
    ctx.fillStyle = ivory;
    ctx.fillRect(0, 0, width, height);
    fill(ctx, field, 'M17 7H235L245 17V335L235 345H17L7 335V17Z');
    stroke(ctx, brass, 2, 'M23 15H229L237 23V329L229 337H23L15 329V23Z');
    pair(ctx, () => {
      stroke(ctx, pack === 0 ? '#65858a' : '#c48370', 2, 'M25 151V34L34 25H218L227 34V151M30 147 111 66 126 51 142 67 222 147M30 126 126 30 222 126M30 105 95 40M157 40 222 105');
      stroke(ctx, brass, 2, 'M27 89 76 40M176 40 225 89M25 160 91 94M161 94 227 160');
    });
    fill(ctx, pack === 0 ? '#2c5b62' : '#943f46', 'M126 117 185 176 126 235 67 176Z');
    stroke(ctx, brass, 2, 'M126 117 185 176 126 235 67 176Z');
    pair(ctx, () => {
      stroke(ctx, ivory, 2, 'M89 176 126 139 163 176M109 176Q126 153 143 176');
      fill(ctx, brass, 'M126 121 131 126 126 131 121 126Z');
    });
  }

  function make(rank = '', symbol = '', pack = 0) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.beginPath();
    ctx.roundRect(2, 2, width - 4, height - 4, 13);
    ctx.clip();
    if (rank === 'JOKER') joker(ctx);
    else if (rank) face(ctx, rank, suits[symbol]);
    else back(ctx, pack);
    ctx.strokeStyle = '#957a55';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(3.5, 3.5, width - 7, height - 7, 11.5);
    ctx.stroke();
    return canvas;
  }

  return { make };
})();
