// Sala da gioco in metri, asse Y verticale, Z positivo verso il giocatore.
const EYE = [0, 4.65, 1.50];
const TARGET = [0, 0.76, 0];
const SKY = 'linear-gradient(#142323,#0e181a)';
const FALLBACK = 'radial-gradient(ellipse 59% 71% at 50% 36%, #245956 10%, #164342 78%, #8e794e 79%, #323233 80%, #302627 86%, #1b2425 87%)';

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
    if (material < -0.5) {
      float weave = sin(vPosition.x * 540.0) * sin(vPosition.z * 540.0);
      surface *= 0.95 + 0.017 * weave + 0.10 * exp(-dot(vPosition.xz,vPosition.xz) * 0.8);
    } else if (material > 0.5) {
      float along = material > 1.5 ? vPosition.z : vPosition.x;
      float across = material > 1.5 ? vPosition.x : vPosition.z;
      float grain = sin(across * 94.0 + 1.6 * sin(along * 4.5 + across * 13.0));
      surface *= 0.97 + 0.045 * grain + 0.035 * sin(across * 27.0 + along * 2.0);
    }

    vec3 toLamp = vec3(-0.45, 2.8, -0.55) - vPosition;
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
  const scaleY = 3.14;
  const scaleX = 1.92 * Math.min(1.16, Math.max(0.90, 1.65 / aspect));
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
  const wood = [0.235, 0.131, 0.093];
  const brass = [0.69, 0.54, 0.32];
  const leather = [0.13, 0.16, 0.15];
  const felt = [0.046, 0.35, 0.245];
  function face(points, color, material = 0) {
    const [a, b, c] = points;
    const normal = unit(cross(subtract(b,a), subtract(c,a)));
    const triangles = points.length === 4 ? [a,b,c,a,c,points[3]] : points;
    for (const point of triangles) vertices.push(...point, ...normal, ...color, material);
  }
  function floorTile(x, z, width, length, color, material) {
    face([[x,0,z],[x,0,z+length],[x+width,0,z+length],[x+width,0,z]], color, material);
  }
  for (let i=-7;i<7;i++) {
    for(let j=-5;j<5;j++) {
      const vertical=(i+j)%2===0;
      for(let slat=0;slat<4;slat++) {
        const d=0.01*((Math.abs(17*i+31*j+13*slat))%6);
        const x=i*.76+(vertical?slat*.19:0), z=j*.76+(vertical?0:slat*.19);
        floorTile(x,z,vertical?.187:.757,vertical?.757:.187,[.21+d,.153+d*.8,.105+d*.5],vertical?2:1);
      }
    }
  }
  // Il lato del mazziere ha il bordo quasi rettilineo, quello degli avventori è ovale.
  const sides=96;
  function point(index, rx, rz, height, cx=0, cz=0) {
    const angle=index*2*Math.PI/sides;
    let x = Math.cos(angle), z = Math.sin(angle);
    if (cx === 0 && cz === 0 && z < 0) {
      x = Math.sign(x) * Math.pow(Math.abs(x), 0.55);
      z = -Math.min(0.84, Math.pow(-z, 0.43));
    }
    return [cx+rx*x,height,cz+rz*z];
  }
  function ring(from,to,color,material=0,cx=0,cz=0) {
    for(let i=0;i<sides;i++) {
      face([point(i,...from,cx,cz),point(i+1,...from,cx,cz),point(i+1,...to,cx,cz),point(i,...to,cx,cz)],color,material);
    }
  }
  function disk(rx,rz,height,color,material=0,cx=0,cz=0) {
    for(let i=0;i<sides;i++) face([[cx,height,cz],point(i+1,rx,rz,height,cx,cz),point(i,rx,rz,height,cx,cz)],color,material);
  }
  for(const [x,z,rx,rz] of [[0,-1.66,.43,.3],[-1.85,.99,.31,.25],[1.85,.99,.31,.25],[0,1.56,.43,.25]]) {
    ring([rx*.91,rz*.91,.42],[rx,rz,.54],wood,1,x,z);
    ring([rx,rz,.54],[rx*.9,rz*.9,.58],brass,0,x,z);
    disk(rx*.9,rz*.9,.58,[.22,.19,.15],0,x,z);
  }
  ring([2.30,1.41,.63],[2.40,1.48,.76],wood,1);
  ring([2.40,1.48,.76],[2.40,1.48,.777],brass);
  ring([2.40,1.48,.777],[2.335,1.43,.805],wood,1);
  ring([2.335,1.43,.805],[2.285,1.39,.833],leather);
  ring([2.285,1.39,.833],[2.205,1.322,.832],[.19,.201,.18]);
  ring([2.205,1.322,.832],[2.15,1.27,.787],leather);
  ring([2.15,1.27,.787],[2.133,1.258,.782],brass);
  disk(2.133,1.258,.78,felt,-1);
  ring([2.02,1.166,.782],[2.015,1.161,.782],[.36,.41,.30]);
  // L'arco della serigrafia segue il semicerchio dei tre posti.
  for (const [radius, ink] of [[1.84,[.72,.63,.40]], [1.87,[.40,.53,.36]]]) {
    const rz = radius * .55;
    for (let i=4; i<44; i++) {
      face([point(i,radius,rz,.784), point(i+1,radius,rz,.784),
        point(i+1,radius-.006,rz-.006,.784), point(i,radius-.006,rz-.006,.784)], ink);
    }
  }
  // Filetto d'ottone e gruppi di tre intarsi seguono la curvatura del poggiapolsi.
  for(let i=0;i<12;i++) {
    for (const offset of [-0.48,0,0.48]) {
      const marker=(i+.5)*sides/12+offset;
      const start = point(marker-.10,2.251,1.366,.835);
      const end = point(marker+.10,2.251,1.366,.835);
      const outerRadius = offset === 0 ? 2.288 : 2.277;
      face([start,end,point(marker+.10,outerRadius,1.389,.835),point(marker-.10,outerRadius,1.389,.835)],brass);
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
