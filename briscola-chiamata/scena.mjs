// Y verticale, metri. Il giocatore guarda da +Z verso il centro del tavolo.
const vertexSource = `
attribute vec3 aPosition;
attribute vec2 aUv;
attribute vec2 aFinish;
varying vec3 world;
varying vec2 uv;
varying vec2 finish;
void main() {
  world = aPosition;
  uv = aUv;
  finish = aFinish;
  vec3 p = aPosition - vec3(0., .76, .007);
  vec3 up = vec3(0., .4067, -.9135);
  float depth = 2.85 - dot(p, vec3(0., .9135, .4067));
  gl_Position = vec4(p.x * 2.85 / 1.22, dot(p, up) * 2.85 / .82,
                     depth * 1.04 - .45, depth);
}`;

const fragmentSource = `
precision highp float;
uniform sampler2D grain;
varying vec3 world;
varying vec2 uv;
varying vec2 finish;
float noiseAt(vec2 p) { return texture2D(grain, p).r - .5; }
vec3 walnut(vec2 p) {
  float bend = noiseAt(p * vec2(.09,.14)) * .014 + .005 * sin(18. * p.x);
  float g = noiseAt(vec2(p.x * .12, (p.y + bend) * 2.8));
  float pores = noiseAt(vec2(p.x * 1.3, p.y * 16.));
  float bands = sin((p.y + bend) * 250. + 2. * sin(p.x * 9.));
  return vec3(.38, .215, .126) + vec3(.115, .085, .055) * (1.7*g + .4*pores + .23*bands);
}
void main() {
  vec2 p = world.xz;
  vec3 c;
  if (finish.x < .5) {
    // Parquet a quadrotte, cinque listelli per quadrotto.
    vec2 grid = mat2(.87, -.5, .5, .87) * p * 2.7;
    vec2 tile = floor(grid);
    vec2 local = fract(grid);
    if (mod(tile.x + tile.y, 2.) > .5) local = local.yx;
    float slat = floor(local.y * 5.);
    vec2 plank = vec2(local.x, fract(local.y * 5.));
    float seed = fract(sin(dot(tile, vec2(81.4, 33.2)) + slat * 17.) * 3021.);
    float joint = min(min(plank.x, 1.-plank.x) * .37, min(plank.y, 1.-plank.y) * .074);
    c = walnut(vec2(local.x*.37 + seed, local.y*.37 + seed * 1.4));
    c *= (.75 + seed * .34) * mix(.65, 1., smoothstep(0., .002, joint));
    float shade = length((p - vec2(.04, .13)) / vec2(1.33,.81));
    c *= mix(.30, .84, smoothstep(.72, 1.48, shade));
  } else if (finish.x < 1.5) {
    c = walnut(uv);
  } else if (finish.x < 2.5) {
    float fiber = noiseAt(p * vec2(2.8, 7.3)) + .4*noiseAt(p*vec2(8.7,2.4));
    float nap = noiseAt(p * .052) + .4*noiseAt(p*.28);
    // Velluto petrolio con un filetto in ottone opaco intorno alle prese.
    float ring = length(p / vec2(.63,.39));
    float stamp = 1. - smoothstep(.001,.006,abs(ring-1.));
    c = vec3(.067,.262,.248) + (.036*nap + .032*fiber) * vec3(.74,1.,.92);
    c = mix(c,vec3(.62,.54,.35),stamp*.32);
  } else if (finish.x < 3.5) {
    float shine = .62 + .38 * (.5+.5*cos(p.x*3.1 + p.y*4.6));
    c = vec3(.84,.65,.36)*shine + noiseAt(uv*vec2(.4,8.))*.045;
  } else if (finish.x < 4.5) {
    c = vec3(.81,.72,.52);
  } else {
    vec2 cane = uv * 100.;
    vec2 weave = abs(fract(cane) - .5);
    float reed = smoothstep(.21,.41, max(weave.x, weave.y));
    float diagonal = smoothstep(.27,.44,abs(fract((cane.x+cane.y)*.5)-.5));
    c = mix(vec3(.16,.095,.057),vec3(.53,.37,.22), max(reed,diagonal*.78));
  }
  float lamp = exp(-dot((p+vec2(.32,.23))*vec2(.82,1.12),
                         (p+vec2(.32,.23))*vec2(.82,1.12)));
  float light = .78 + .31*lamp;
  gl_FragColor = vec4(c * light * finish.y * vec3(1.02,1.,.97),1.);
}`;

const tau = Math.PI * 2;
const segmentCount = 128;
const wood = 1,
  cloth = 2,
  brass = 3,
  ivory = 4,
  cane = 5;

function makeFurniture() {
  const vertices = [];
  function vertex(p, uv, material, light) {
    vertices.push(...p, ...uv, material, light);
  }
  function quad(a, b, c, d, material, light = 1, u = 0, v = 0, width = 1, height = 1) {
    for (const [pos, s, t] of [
      [a, 0, 0],
      [b, 1, 0],
      [c, 1, 1],
      [a, 0, 0],
      [c, 1, 1],
      [d, 0, 1],
    ]) {
      vertex(pos, [u + s * width, v + t * height], material, light);
    }
  }
  quad([-5, 0, -5], [5, 0, -5], [5, 0, 5], [-5, 0, 5], 0);

  // Schienale in faggio curvato e paglia intrecciata. L'asse locale +Z guarda fuori dal tavolo.
  function chair(x, z, direction) {
    const sin = Math.sin(direction),
      cos = Math.cos(direction);
    function point(h, y, d) {
      return [x + h * cos + d * sin, y, z - h * sin + d * cos];
    }
    function section(t, y, thickness = 0) {
      return point(0.23 * Math.cos(t), y, 0.06 + 0.125 * Math.sin(t) + thickness);
    }
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 32,
        b = ((i + 1) * Math.PI) / 32;
      const rise = (t) => 0.77 + 0.062 * Math.sin(t);
      quad(
        section(a, 0.5),
        section(b, 0.5),
        section(b, rise(b)),
        section(a, rise(a)),
        cane,
        0.85,
        a * 0.2,
        0,
        (b - a) * 0.2,
        0.3,
      );
      for (const [y, thick] of [
        [0.51, 0.028],
        [0.76, 0.033],
      ]) {
        const ya = y + 0.06 * Math.sin(a),
          yb = y + 0.06 * Math.sin(b);
        quad(
          section(a, ya, -0.005),
          section(b, yb, -0.005),
          section(b, yb + thick, -0.005),
          section(a, ya + thick, -0.005),
          wood,
          1.08,
          a * 0.2,
          0,
          (b - a) * 0.2,
          thick,
        );
        quad(
          section(a, ya + thick, -0.005),
          section(b, yb + thick, -0.005),
          section(b, yb + thick, 0.016),
          section(a, ya + thick, 0.016),
          wood,
          1.35,
          a * 0.2,
          thick,
          (b - a) * 0.2,
          0.021,
        );
      }
    }
    for (const sign of [-1, 1]) {
      quad(
        point(sign * 0.196, 0.19, -0.02),
        point(sign * 0.22, 0.19, -0.02),
        point(sign * 0.244, 0.79, 0.06),
        point(sign * 0.21, 0.79, 0.06),
        wood,
        0.94,
        0,
        0,
        0.61,
        0.03,
      );
    }
  }
  chair(-0.55, -0.84, Math.PI + 0.24);
  chair(0.55, -0.84, Math.PI - 0.24);
  chair(-1.22, 0.13, -Math.PI * 0.48);
  chair(1.22, 0.13, Math.PI * 0.48);
  chair(0, 0.92, 0);

  // Ovale leggermente squadrato, con fascia in rilievo e filetti in ottone.
  function edge(angle, r, y) {
    const x = Math.cos(angle),
      z = Math.sin(angle);
    const curve = (n) => Math.sign(n) * Math.abs(n) ** 0.83;
    return [1.18 * r * curve(x), y, 0.772 * r * curve(z)];
  }
  function molding(r1, y1, r2, y2, material, light) {
    let length = 0;
    for (let i = 0; i < segmentCount; i++) {
      const a = (i * tau) / segmentCount,
        b = ((i + 1) * tau) / segmentCount;
      const pa = edge(a, r1, y1),
        pb = edge(b, r1, y1);
      const step = Math.hypot(pb[0] - pa[0], pb[2] - pa[2]);
      quad(
        pa,
        pb,
        edge(b, r2, y2),
        edge(a, r2, y2),
        material,
        light,
        length,
        r1,
        step,
        Math.hypot(r2 - r1, y2 - y1),
      );
      length += step;
    }
  }
  molding(0.964, 0.645, 0.977, 0.656, wood, 0.55);
  molding(0.977, 0.656, 0.977, 0.712, wood, 0.71);
  molding(0.977, 0.712, 0.993, 0.721, wood, 1);
  molding(0.993, 0.721, 1, 0.738, wood, 0.67);
  molding(1, 0.738, 1, 0.75, wood, 0.91);
  molding(1, 0.75, 0.995, 0.758, wood, 1.27);
  molding(0.995, 0.758, 0.989, 0.762, wood, 1.09);
  molding(0.989, 0.762, 0.986, 0.762, brass, 0.92);
  molding(0.986, 0.762, 0.933, 0.762, wood, 1.19);
  molding(0.933, 0.762, 0.93, 0.762, brass, 1);
  molding(0.93, 0.762, 0.922, 0.753, wood, 0.64);
  molding(0.922, 0.753, 0.918, 0.751, wood, 0.48);
  molding(0.918, 0.751, 0.91, 0.754, cloth, 0.9);
  molding(0.91, 0.754, 0, 0.754, cloth, 1);
  // Losanghe a intarsio nelle sezioni in noce e due cuciture sottili sul bordo del panno.
  for (let i = 0; i < 32; i++) {
    const angle = ((i + 0.5) * tau) / 32;
    quad(
      edge(angle - 0.011, 0.958, 0.7625),
      edge(angle, 0.966, 0.7625),
      edge(angle + 0.011, 0.958, 0.7625),
      edge(angle, 0.95, 0.7625),
      ivory,
      0.95,
    );
  }
  molding(0.887, 0.7545, 0.885, 0.7545, cloth, 1.27);
  molding(0.881, 0.7545, 0.88, 0.7545, cloth, 0.79);
  return new Float32Array(vertices);
}

function grainTexture(gl, texture) {
  // Il rumore periodico rimane identico fra mani, ricariche e contesti.
  const size = 128,
    pixels = new Uint8Array(size * size);
  let state = 0x9dab37;
  for (let i = 0; i < pixels.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    pixels[i] = state >>> 24;
  }
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, size, size, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, pixels);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
}

export function createScene(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: true, depth: true, stencil: false });
  if (!gl || gl.isContextLost()) throw new Error('Il contesto WebGL del tavolo non è disponibile.');
  const program = gl.createProgram(),
    buffer = gl.createBuffer(),
    texture = gl.createTexture();
  const shaders = [];
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    gl.useProgram(null);
    gl.deleteBuffer(buffer);
    gl.deleteTexture(texture);
    gl.deleteProgram(program);
    for (const shader of shaders) gl.deleteShader(shader);
  }
  try {
    if (!program || !buffer || !texture) throw new Error('Risorse WebGL del tavolo esaurite.');
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertexSource],
      [gl.FRAGMENT_SHADER, fragmentSource],
    ]) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('Shader WebGL del tavolo non disponibile.');
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const mesh = makeFurniture();
    const count = mesh.length / 7;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    for (const [name, size, offset] of [
      ['aPosition', 3, 0],
      ['aUv', 2, 3],
      ['aFinish', 2, 5],
    ]) {
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 28, offset * 4);
    }
    gl.activeTexture(gl.TEXTURE0);
    grainTexture(gl, texture);
    gl.uniform1i(gl.getUniformLocation(program, 'grain'), 0);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.09, 0.065, 0.044, 1);
    let lastWidth = 0,
      lastHeight = 0;
    function draw() {
      if (disposed || gl.isContextLost()) return;
      const ratio = Math.min(globalThis.devicePixelRatio || 1, 1.5);
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (lastWidth === width && lastHeight === height && canvas.width === width && canvas.height === height)
        return;
      lastWidth = width;
      lastHeight = height;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, count);
    }
    return { draw, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
