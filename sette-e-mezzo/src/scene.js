// Osteria del Sette e mezzo in metri, asse Y verticale, Z positivo verso il giocatore.
const EYE = [0, 4.65, 1.50];
const TARGET = [0, 0.76, 0];
const SKY = 'linear-gradient(#422f25,#382723)';
const FALLBACK = 'radial-gradient(ellipse at 42% 34%,#58613f,#424e33 61%,#3b412d 83%,#8c6841 84%,#69432d 89%,#472d22 92%,#74503b 93%)';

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
    if (material < -1.5) {
      vec2 threads = step(vec2(0.5), fract(vPosition.xz * 7.0));
      surface = mix(vec3(0.83,0.68,0.48),vec3(0.45,0.16,0.13),(threads.x+threads.y)*0.46);
    } else if (material < -0.5) {
      float weave = sin(vPosition.x * 540.0) * sin(vPosition.z * 540.0);
      surface *= 0.95 + 0.045 * weave + 0.10 * exp(-dot(vPosition.xz,vPosition.xz) * 0.8);
    } else if (material > 0.5) {
      float along = material > 1.5 ? vPosition.z : vPosition.x;
      float across = material > 1.5 ? vPosition.x : vPosition.z;
      float grain = sin(across * 94.0 + 1.6 * sin(along * 4.5 + across * 13.0));
      surface *= 0.97 + 0.11 * grain + 0.035 * sin(across * 27.0 + along * 2.0);
    }

    vec3 toLamp = vec3(-0.45, 2.8, -0.55) - vPosition;
    toLamp.x += clamp(floor(vPosition.x / 0.88 + 0.5), -2.0, 2.0) * 0.88;
    float warmLight = max(dot(normal, normalize(toLamp)), 0.0)
      / (1.0 + 3.2 * dot(toLamp, toLamp));
    float fill = 0.68 + 0.31 * max(dot(normal, vec3(-0.31, 0.78, 0.54)), 0.0);
    vec3 lit = surface * (vec3(fill) + warmLight * vec3(0.57, 0.34, 0.15));
    vec2 offset = (vPosition.xz - vec2(-0.74,0.13)) * vec2(.52,.84);
    float lamp = exp(-dot(offset,offset));
    lit *= mix(vec3(.71,.70,.65),vec3(1.38,1.24,1.05),lamp);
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
  const scaleY = 2.82;
  const scaleX = 1.70 * Math.min(1.16, Math.max(0.90, 1.65 / aspect));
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

function buildRoom() {
  const vertices = [];
  const wood = [.40,.245,.14], lip = [.52,.349,.195];
  const linen = [.73,.65,.46];
  const felt = [.32,.36,.19], stitch = [.55,.52,.33];
  const sides = 80;
  function face(points, color, material = 0) {
    const [a,b,c] = points;
    const normal = unit(cross(subtract(b,a), subtract(c,a)));
    const triangles = points.length === 4 ? [a,b,c,a,c,points[3]] : points;
    for (const point of triangles) vertices.push(...point,...normal,...color,material);
  }
  // Sotto il tavolo affiorano le giunture in malta tra le pianelle in cotto.
  face([[-5,-.01,-4],[-5,-.01,4],[5,-.01,4],[5,-.01,-4]],[.36,.28,.22]);
  for (let row=-7;row<7;row++) {
    for(let col=-8;col<8;col++) {
      const x=(col+(Math.abs(row)%2)/2)*.73, z=row*.48, t=.014*((row*row+col*col)%5);
      const tint=[.39+t,.225+t*.75,.157+t*.64];
      face([[x,0,z],[x,0,z+.461],[x+.71,0,z+.461],[x+.71,0,z]],tint);
    }
  }
  // Profilo del tavolo da cucina, rettangolare e stondato ai quattro angoli.
  function point(index, width, length, y) {
    const a=2*Math.PI*index/sides, x=Math.cos(a), z=Math.sin(a);
    return [width*Math.sign(x)*Math.pow(Math.abs(x),.55), y, length*Math.sign(z)*Math.pow(Math.abs(z),.55)];
  }
  function band(outer,inner,color,material=0) {
    for(let i=0;i<sides;i++) {
      const shade=typeof color==='function'?color(i):color;
      face([point(i,...outer),point(i+1,...outer),point(i+1,...inner),point(i,...inner)],shade,material);
    }
  }
  function top(extent,color,material) {
    for(let i=0;i<sides;i++)face([[0,extent[2],0],point(i+1,...extent),point(i,...extent)],color,material);
  }
  band([2.31,1.37,.64],[2.37,1.42,.72],wood,1);
  band([2.37,1.42,.72],[2.37,1.42,.757],lip,1);
  band([2.37,1.42,.757],[2.32,1.37,.78],wood,1);
  band([2.32,1.37,.78],[2.24,1.29,.784],lip,1);
  band([2.24,1.29,.784],[2.23,1.28,.792],linen);
  band([2.23,1.28,.792],[2.20,1.25,.792],linen,-2);
  band([2.20,1.25,.792],[2.185,1.235,.792],linen);
  top([2.185,1.235,.788],felt,-1);
  band([2.125,1.175,.790],[2.12,1.17,.790],stitch);

  // Ricamo a rametti sui quattro angoli della tovaglia. Una sola mesh per la sala.
  function sprig(sx,sz) {
    function leafPoint(x,z) { return [sx*(1.71+x),.794,sz*(.90+z)]; }
    face([leafPoint(-.11,.018),leafPoint(.13,-.023),leafPoint(.126,-.030),leafPoint(-.113,.011)],stitch);
    for(let i=0;i<5;i++){
      const x=(i-2)*.044,z=-x*.17;
      for(const sign of [-1,1]) {
        face([leafPoint(x,z),leafPoint(x+.008,z+sign*.026),leafPoint(x+.040,z+sign*.040),leafPoint(x+.029,z+sign*.011)],stitch);
      }
    }
  }
  for(const x of [-1,1])for(const z of [-1,1])sprig(x,z);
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
    const vertices = buildRoom();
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
