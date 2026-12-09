function createScopaArt() {
  function raster(width, height, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    paint(canvas.getContext('2d'));
    return canvas;
  }

  function noise(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function shape(ctx, path, color) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  }

  const wood = raster(1120, 720, ctx => {
    ctx.beginPath();
    ctx.roundRect(1, 1, 1118, 718, 79);
    ctx.clip();
    const finish = ctx.createLinearGradient(0, 0, 90, 720);
    finish.addColorStop(0, '#ab7752');
    finish.addColorStop(.52, '#d4ab78');
    finish.addColorStop(1, '#b5865c');
    ctx.fillStyle = finish;
    ctx.fillRect(0, 0, 1120, 720);
    const random = noise(21);
    for (let i = 0; i < 1000; i++) {
      const y = random() * 720;
      ctx.strokeStyle = i % 2 ? '#f8bf721c' : '#2c180e29';
      ctx.lineWidth = .4 + random() * 1.8;
      ctx.beginPath();
      ctx.moveTo(-20, y);
      ctx.bezierCurveTo(320, y - 25 * random(), 760, y + 22 * random(), 1140, y - 8);
      ctx.stroke();
    }
    for (const [inset, stroke, weight] of [[4, '#321e14', 8], [14, '#e1a46899', 3], [24, '#4e2d20', 3]]) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = weight;
      ctx.beginPath();
      ctx.roundRect(inset, inset, 1120 - 2 * inset, 720 - 2 * inset, 79 - inset);
      ctx.stroke();
    }
  });

  const felt = raster(1100, 700, ctx => {
    ctx.beginPath();
    ctx.roundRect(1, 1, 1098, 698, 55);
    ctx.clip();
    const light = ctx.createRadialGradient(530, 240, 40, 550, 350, 650);
    light.addColorStop(0, '#729077');
    light.addColorStop(.55, '#567860');
    light.addColorStop(1, '#3e5b49');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 1100, 700);
    const random = noise(33);
    for (let i = 0; i < 37000; i++) {
      ctx.fillStyle = i % 2 ? '#f5efc015' : '#0c211d2b';
      ctx.fillRect(random() * 1100, random() * 700, 1 + random() * 2, 1);
    }
    ctx.strokeStyle = '#334f40';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = '#f1e4bb9e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(17, 17, 1066, 666, 43);
    ctx.stroke();

    ctx.strokeStyle = '#efe7c866';
    ctx.lineWidth = 2;
    // Motivo a spiga ricamato negli angoli, lontano dalle carte.
    for (const [x, y, dx, dy] of [[37, 36, 1, 1], [1063, 36, -1, 1], [37, 664, 1, -1], [1063, 664, -1, -1]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(dx, dy);
      ctx.stroke(new Path2D('M0 72 Q2 5 87 0 M4 42 Q15 36 20 26 Q8 28 4 42 M14 23 Q24 22 33 12 Q22 13 14 23 M35 10 Q51 15 61 5 Q46 4 35 10'));
      ctx.restore();
    }
  });

  const back = raster(160, 250, ctx => {
    ctx.beginPath();
    ctx.roundRect(1, 1, 158, 248, 13);
    ctx.fillStyle = '#ecdbb7';
    ctx.fill();
    ctx.clip();
    ctx.beginPath();
    ctx.roundRect(5, 5, 150, 240, 10);
    ctx.fillStyle = '#74362c';
    ctx.fill();
    ctx.clip();
    for (let x = -230; x < 390; x += 12) {
      ctx.strokeStyle = '#e2a57746';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 250, 250);
      ctx.moveTo(x + 250, 0);
      ctx.lineTo(x, 250);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ebc38a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(12, 12, 136, 226, 9);
    ctx.stroke();
    shape(ctx, 'M80 80 114 125 80 170 46 125Z', '#ebc38a');
    shape(ctx, 'M80 87 108 125 80 163 52 125Z', '#74362c');
    shape(ctx, 'M80 102Q85 120 96 125Q85 130 80 148Q75 130 64 125Q75 120 80 102Z', '#ebc38a');
  });

  const opponent = raster(400, 310, ctx => {
    const jacket = ctx.createLinearGradient(0, 60, 360, 310);
    jacket.addColorStop(0, '#565047');
    jacket.addColorStop(.48, '#3d3b33');
    jacket.addColorStop(1, '#242922');
    shape(ctx, 'M24 296 38 187Q44 145 77 136L158 108H240L323 138Q355 152 363 191L378 296Z', jacket);
    shape(ctx, 'M151 115 131 149 161 164 152 186 195 242 178 148Z M245 115 269 149 237 165 247 186 205 242 223 149Z', '#716551');
    shape(ctx, 'M169 112 231 111 220 202 201 254 178 207Z', '#c5ad84');
    shape(ctx, 'M178 83H222V121Q209 142 201 139Q188 136 178 121Z', '#987052');
    shape(ctx, 'M178 119 201 139 184 154 168 131Z M222 119 201 139 217 154 233 131Z', '#e4ccb0');
    const skin = ctx.createLinearGradient(160, 29, 240, 100);
    skin.addColorStop(0, '#d6a77a');
    skin.addColorStop(1, '#a77656');
    shape(ctx, 'M163 49Q156 45 158 57L169 77Q177 101 200 112Q224 104 232 78L242 58Q244 47 236 49L232 30 217 11H178L163 30Z', skin);
    shape(ctx, 'M165 58Q154 38 163 23Q166 8 182 6Q211 -5 233 13Q247 26 236 56L231 57 225 33Q191 43 178 28L170 59Z', '#342b25');
    ctx.strokeStyle = '#553d30';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke(new Path2D('M175 58Q183 55 190 58 M211 58Q220 55 226 58 M201 61 197 77 203 77 M191 89Q200 93 210 88'));
    shape(ctx, 'M36 197Q60 173 86 191L125 252 94 280 55 268Z M364 197Q340 173 314 191L275 252 306 280 345 268Z', jacket);
    shape(ctx, 'M88 240 110 232 133 254 113 280 92 266Z M312 240 290 232 267 254 287 280 308 266Z', '#dec7a4');
    shape(ctx, 'M114 247Q131 242 148 248L171 270Q173 280 161 279L146 270Q153 285 144 285L126 278 107 264Z M286 247Q269 242 252 248L229 270Q227 280 239 279L254 270Q247 285 256 285L274 278 293 264Z', skin);
  });

  const shade = raster(128, 128, ctx => {
    const fade = ctx.createRadialGradient(64, 64, 22, 64, 64, 63);
    fade.addColorStop(0, '#0f100cdb');
    fade.addColorStop(1, '#0f100c00');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 128, 128);
  });

  function cardMark(color, inset) {
    return raster(96, 144, ctx => {
      ctx.beginPath();
      ctx.roundRect(inset, inset, 96 - 2 * inset, 144 - 2 * inset, 9);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#202923';
      ctx.stroke();
    });
  }

  return {
    wood, felt, back, opponent, shade,
    check: raster(64, 64, ctx => {
      ctx.fillStyle = '#204a42';
      ctx.strokeStyle = '#fff6db';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(32, 32, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.stroke(new Path2D('M17 33 27 43 47 21'));
    }),
    hover: cardMark('#ffdb28', 1),
    captureCue: raster(64, 64, ctx => {
      ctx.fillStyle = '#182a22';
      ctx.strokeStyle = '#ffdb28';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(32, 32, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      shape(ctx, 'M19 23H45L32 42Z', '#ffdb28');
    }),
    target: cardMark('#f3c76d', 3),
    selected: cardMark('#8cdff9', 1),
    calata: cardMark('#e7c5ff', 1),
    face(card) {
      return raster(ScopaCards.width, ScopaCards.height, ctx => ScopaCards.drawFace(ctx, card));
    },
  };
}
