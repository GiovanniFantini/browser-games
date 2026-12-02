// Coordinate in metri, Y verso l'alto, Z positivo verso chi guarda il banco.
const EYE = [0.24, 1.77, 4.65];
const TARGET = [0, 1.43, 0];
const SKY = 'radial-gradient(ellipse at 50% 40%, #4b3b40, #232631 76%)';
const FALLBACK = [
  'radial-gradient(ellipse at 50% 21%, #ffcf861c, transparent 48%)',
  'linear-gradient(180deg, transparent 15%, #342423 20%, #28252a 62%, #644631 63%, #33251f 100%)',
  'repeating-linear-gradient(90deg, #713b3b 0 42px, #b4916c 42px 84px)',
].join(', ');

const VERTEX_SHADER = `
  attribute vec3 aPosition;
  attribute vec3 aNormal;
  attribute vec4 aMaterial;
  uniform mat4 uCamera;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec4 vMaterial;

  void main() {
    gl_Position = uCamera * vec4(aPosition, 1.0);
    vPosition = aPosition;
    vNormal = aNormal;
    vMaterial = aMaterial;
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec4 vMaterial;

  void main() {
    vec3 surface = vMaterial.rgb;
    float material = vMaterial.a;
    if (material > 2.5) {
      gl_FragColor = vec4(surface, 1.0);
      return;
    }

    vec3 normal = normalize(vNormal);
    if (!gl_FrontFacing) normal = -normal;
    if (material > 0.5) {
      float along = material > 1.5 ? vPosition.y : vPosition.x;
      float across = material > 1.5 ? vPosition.x + vPosition.z : vPosition.y + vPosition.z;
      float grain = sin(across * 94.0 + 1.6 * sin(along * 4.5 + across * 13.0));
      surface *= 0.97 + 0.045 * grain + 0.035 * sin(across * 27.0 + along * 2.0);
    }

    vec3 toLamp = vec3(0.0, 2.34, 1.17) - vPosition;
    toLamp.x += clamp(floor(vPosition.x / 0.88 + 0.5), -2.0, 2.0) * 0.88;
    float warmLight = max(dot(normal, normalize(toLamp)), 0.0)
      / (1.0 + 3.2 * dot(toLamp, toLamp));
    float fill = 0.68 + 0.31 * max(dot(normal, vec3(-0.31, 0.78, 0.54)), 0.0);
    vec3 lit = surface * (vec3(fill) + warmLight * vec3(0.57, 0.34, 0.15));
    float haze = smoothstep(1.0, 9.0, -vPosition.z);
    gl_FragColor = vec4(mix(lit, vec3(0.17, 0.15, 0.18), haze), 1.0);
  }
`;

function subtract(a, b) {
  return a.map((value, index) => value - b[index]);
}

function cross([ax, ay, az], [bx, by, bz]) {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function unit(vector) {
  const length = Math.hypot(...vector);
  return vector.map(value => value / length);
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cameraMatrix(aspect) {
  const back = unit(subtract(EYE, TARGET));
  const right = unit(cross([0, 1, 0], back));
  const up = cross(back, right);
  const scaleY = 1 / Math.tan(20 * Math.PI / 180) * Math.min(1, aspect / 0.95);
  const scaleX = scaleY / aspect;
  const near = 0.1;
  const far = 30;
  const depth = (far + near) / (near - far);
  const offset = (2 * far * near) / (near - far);
  // Matrice prospettiva × vista, in ordine per colonne.
  return new Float32Array([
    right[0] * scaleX, up[0] * scaleY, back[0] * depth, -back[0],
    right[1] * scaleX, up[1] * scaleY, back[1] * depth, -back[1],
    right[2] * scaleX, up[2] * scaleY, back[2] * depth, -back[2],
    -dot(right, EYE) * scaleX, -dot(up, EYE) * scaleY,
    -dot(back, EYE) * depth + offset, dot(back, EYE),
  ]);
}

function buildStall() {
  const vertices = [];
  const wood = [0.43, 0.27, 0.17];
  const trim = [0.30, 0.17, 0.11];
  const cloth = [[0.52, 0.24, 0.24], [0.71, 0.58, 0.43]];
  const metal = [0.22, 0.17, 0.13];
  const lamp = [1, 0.78, 0.48];

  function face(points, color, material = 0) {
    const [a, b, c] = points;
    const normal = unit(cross(subtract(b, a), subtract(c, a)));
    const triangles = points.length === 4 ? [a, b, c, a, c, points[3]] : points;
    for (const point of triangles) vertices.push(...point, ...normal, ...color, material);
  }

  function box([x0, y0, z0], [x1, y1, z1], color, material = 0) {
    const a = [x0, y0, z0], b = [x1, y0, z0], c = [x1, y1, z0], d = [x0, y1, z0];
    const e = [x0, y0, z1], f = [x1, y0, z1], g = [x1, y1, z1], h = [x0, y1, z1];
    face([e, f, g, h], color, material);
    face([b, a, d, c], color, material);
    face([a, e, h, d], color, material);
    face([f, b, c, g], color, material);
    face([h, g, c, d], color, material);
    face([a, b, f, e], color, material);
  }

  face([[-15, 0, 5], [15, 0, 5], [15, 0, -13], [-15, 0, -13]], [0.22, 0.19, 0.19]);
  // Parete arretrata opaca e quinte laterali, con pochi dettagli dietro l'asta.
  box([-2.36, 0, -1.32], [2.36, 2.45, -1.26], [0.30, 0.24, 0.24]);
  box([-2.35, 0.12, -1.26], [2.35, 0.76, -1.20], trim, 1);
  box([-2.38, 0.75, -1.22], [2.38, 0.80, -1.12], wood, 1);
  for (const side of [-1, 1]) {
    const x = side * 2.29;
    box([x - 0.065, 0, 0.87], [x + 0.065, 2.62, 1.00], trim, 2);
    box([x - 0.067, 2.44, 0.867], [x + 0.067, 2.50, 1.003], metal);
    box([x - 0.055, 0, -1.25], [x + 0.055, 2.49, -1.14], wood, 2);
    for (let fold = 0; fold < 8; fold += 1) {
      const z = -1.17 + fold * 0.17;
      const x0 = x - side * (fold % 2) * 0.055;
      const x1 = x - side * ((fold + 1) % 2) * 0.055;
      face([[x0, 0.36, z], [x1, 0.39, z + 0.17],
        [x1, 2.47, z + 0.17], [x0, 2.47, z]], cloth[fold % 2]);
    }
  }

  box([-2.14, 0, 0.39], [2.14, 0.93, 1.06], trim, 2);
  for (let plank = 0; plank < 16; plank += 1) {
    const x = -2.11 + plank * 0.264;
    const shade = 0.87 + (plank * 7 % 13) * 0.018;
    box([x, 0.08, 1.055], [x + 0.259, 0.88, 1.074], wood.map(channel => channel * shade), 2);
  }
  box([-2.22, 0.87, 0.32], [2.22, 0.94, 1.14], trim, 1);
  for (let plank = 0; plank < 5; plank += 1) {
    const z = 0.325 + plank * 0.163;
    const shade = 1.04 + (plank * 3 % 5) * 0.032;
    box([-2.21, 0.94, z], [2.21, 0.97, z + 0.161], wood.map(channel => channel * shade), 1);
  }

  box([-2.38, 2.48, 0.91], [2.38, 2.56, 1.01], trim, 1);
  const stripeWidth = 5 / 18;
  for (let stripe = 0; stripe < 18; stripe += 1) {
    const left = -2.5 + stripe * stripeWidth;
    const right = left + stripeWidth;
    const tone = cloth[stripe % 2];
    face([[left, 2.52, -1.42], [right, 2.52, -1.42],
      [right, 2.83, -0.08], [left, 2.83, -0.08]], tone);
    face([[left, 2.83, -0.08], [right, 2.83, -0.08],
      [right, 2.62, 1.18], [left, 2.62, 1.18]], tone);
    for (let segment = 0; segment < 6; segment += 1) {
      const start = segment / 6;
      const end = (segment + 1) / 6;
      const x0 = left + stripeWidth * start;
      const x1 = left + stripeWidth * end;
      const y0 = 2.52 - Math.sin(Math.PI * start) * 0.058;
      const y1 = 2.52 - Math.sin(Math.PI * end) * 0.058;
      face([[x0, y0, 1.18], [x1, y1, 1.18], [x1, 2.62, 1.18], [x0, 2.62, 1.18]], tone);
    }
  }
  for (let index = -2; index <= 2; index += 1) {
    const x = index * 0.88;
    box([x - 0.009, 2.385, 1.16], [x + 0.009, 2.56, 1.18], metal);
    box([x - 0.024, 2.37, 1.147], [x + 0.024, 2.40, 1.193], metal);
    const top = [x, 2.379, 1.17];
    const bottom = [x, 2.297, 1.17];
    const rim = Array.from({ length: 8 }, (_, segment) => {
      const angle = segment * Math.PI / 4;
      return [x + Math.cos(angle) * 0.037, 2.335, 1.17 + Math.sin(angle) * 0.037];
    });
    for (let segment = 0; segment < rim.length; segment += 1) {
      const next = rim[(segment + 1) % rim.length];
      face([top, next, rim[segment]], lamp, 3);
      face([bottom, rim[segment], next], lamp, 3);
    }
  }
  return new Float32Array(vertices);
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Shader WebGL non disponibile');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  const message = gl.getShaderInfoLog(shader);
  gl.deleteShader(shader);
  throw new Error(message || 'Compilazione WebGL fallita');
}

function createRenderer(gl) {
  let vertexShader;
  let fragmentShader;
  let program;
  let buffer;
  try {
    vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    program = gl.createProgram();
    if (!program) throw new Error('Programma WebGL non disponibile');
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'Collegamento WebGL fallito');
    }
    gl.detachShader(program, vertexShader);
    gl.detachShader(program, fragmentShader);

    buffer = gl.createBuffer();
    if (!buffer) throw new Error('Buffer WebGL non disponibile');
    const vertices = buildStall();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    if (gl.getError() !== gl.NO_ERROR) throw new Error('Caricamento geometria WebGL fallito');
    return {
      program,
      buffer,
      count: vertices.length / 10,
      camera: gl.getUniformLocation(program, 'uCamera'),
      attributes: [
        [gl.getAttribLocation(program, 'aPosition'), 3, 0],
        [gl.getAttribLocation(program, 'aNormal'), 3, 12],
        [gl.getAttribLocation(program, 'aMaterial'), 4, 24],
      ],
    };
  } catch (error) {
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    if (buffer) gl.deleteBuffer(buffer);
    if (program) gl.deleteProgram(program);
    throw error;
  } finally {
    if (vertexShader) gl.deleteShader(vertexShader);
    if (fragmentShader) gl.deleteShader(fragmentShader);
  }
}

function restoreInlineStyle(element, property) {
  const value = element.style.getPropertyValue(property);
  const priority = element.style.getPropertyPriority(property);
  return () => element.style.setProperty(property, value, priority);
}

/**
 * Monta lo sfondo su un canvas che ricopre il contenitore della UI via CSS.
 * La scena condivide il contesto WebGL soltanto con eventuali montaggi successivi.
 */
export function mountScene(canvas) {
  const view = canvas.ownerDocument.defaultView;
  const restoreBackground = restoreInlineStyle(canvas, 'background-image');
  const originalWidth = canvas.getAttribute('width');
  const originalHeight = canvas.getAttribute('height');
  canvas.style.setProperty('background-image', FALLBACK);

  let gl;
  let renderer;
  let observer;
  let resolution;
  let clearLossBackdrop;
  let frame = null;
  let drawnWidth = 0;
  let drawnHeight = 0;
  let resized = false;
  let disposed = false;
  try {
    gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch {
    // Il gradiente CSS resta disponibile anche se il browser blocca WebGL.
  }

  function draw() {
    frame = null;
    if (!renderer || gl.isContextLost()) return;

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    // Fino a 1,5 pixel per pixel CSS e circa 1,8 milioni di pixel totali.
    const scale = Math.min(view.devicePixelRatio || 1, 1.5, 1920 / Math.max(width, height),
      Math.sqrt(1800000 / (width * height)));
    const pixelWidth = Math.max(1, Math.round(width * scale));
    const pixelHeight = Math.max(1, Math.round(height * scale));
    if (drawnWidth === pixelWidth && drawnHeight === pixelHeight
      && canvas.width === pixelWidth && canvas.height === pixelHeight) return;

    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      resized = true;
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    }
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(renderer.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, renderer.buffer);
    for (const [index, size, offset] of renderer.attributes) {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, size, gl.FLOAT, false, 40, offset);
    }
    gl.uniformMatrix4fv(renderer.camera, false, cameraMatrix(width / height));
    gl.drawArrays(gl.TRIANGLES, 0, renderer.count);
    drawnWidth = pixelWidth;
    drawnHeight = pixelHeight;
    canvas.style.setProperty('background-image', SKY);
    clearLossBackdrop?.();
    clearLossBackdrop = null;
  }

  function schedule() {
    if (!disposed && renderer && frame === null) frame = view.requestAnimationFrame(draw);
  }

  function cancelFrame() {
    if (frame !== null) view.cancelAnimationFrame(frame);
    frame = null;
  }

  function watchResolution() {
    resolution?.removeEventListener('change', watchResolution);
    resolution = view.matchMedia?.(`(resolution: ${view.devicePixelRatio}dppx)`);
    resolution?.addEventListener('change', watchResolution);
    schedule();
  }

  function restore() {
    if (disposed || renderer || gl.isContextLost()) return;
    try {
      renderer = createRenderer(gl);
      schedule();
    } catch {
      canvas.style.setProperty('background-image', FALLBACK);
    }
  }

  function releaseRenderer() {
    if (renderer && !gl.isContextLost()) {
      for (const [index] of renderer.attributes) gl.disableVertexAttribArray(index);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.useProgram(null);
      gl.deleteBuffer(renderer.buffer);
      gl.deleteProgram(renderer.program);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    }
    renderer = null;
  }

  function showLossBackdrop() {
    canvas.style.setProperty('background-image', FALLBACK);
    const container = canvas.parentElement;
    if (!container || clearLossBackdrop) return;
    // Alcuni browser coprono l'intero canvas con un segnaposto quando perdono WebGL.
    const restoreContainer = restoreInlineStyle(container, 'background-image');
    const restoreVisibility = restoreInlineStyle(canvas, 'visibility');
    container.style.setProperty('background-image', FALLBACK);
    canvas.style.setProperty('visibility', 'hidden');
    clearLossBackdrop = () => {
      restoreContainer();
      restoreVisibility();
    };
  }

  function lose(event) {
    event.preventDefault();
    cancelFrame();
    // Il browser ha già invalidato gli oggetti GPU del vecchio contesto.
    releaseRenderer();
    drawnWidth = 0;
    drawnHeight = 0;
    showLossBackdrop();
  }

  if (gl) {
    canvas.addEventListener('webglcontextlost', lose);
    canvas.addEventListener('webglcontextrestored', restore);
    if (view.ResizeObserver) {
      observer = new view.ResizeObserver(schedule);
      observer.observe(canvas);
    }
    view.addEventListener('resize', schedule);
    watchResolution();
    if (gl.isContextLost()) showLossBackdrop();
    else restore();
  }

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelFrame();
      observer?.disconnect();
      resolution?.removeEventListener('change', watchResolution);
      if (gl) {
        canvas.removeEventListener('webglcontextlost', lose);
        canvas.removeEventListener('webglcontextrestored', restore);
        view.removeEventListener('resize', schedule);
      }
      releaseRenderer();
      if (resized) {
        for (const [name, value] of [['width', originalWidth], ['height', originalHeight]]) {
          if (value === null) canvas.removeAttribute(name);
          else canvas.setAttribute(name, value);
        }
      }
      clearLossBackdrop?.();
      clearLossBackdrop = null;
      restoreBackground();
    },
  };
}
