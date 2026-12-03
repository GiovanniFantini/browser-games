// Sala da gioco in metri, asse Y verticale, Z positivo verso il giocatore.
const EYE = [0, 4.8, 1.10];
const TARGET = [0, 0.76, 0];
const SKY = 'linear-gradient(#192633,#101820)';
const FALLBACK = 'radial-gradient(ellipse 52% 54% at 50% 50%, #264e7b 12%, #142744 80%, #a28a62 81%, #293440 84%, #232d37 91%, #18212a 92%)';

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
      float weave = sin(vPosition.x * 510.0 + vPosition.z * 65.0) * sin(vPosition.z * 440.0);
      surface *= 0.74 + 0.045 * weave + 0.38 * exp(-dot(vPosition.xz,vPosition.xz) * 0.75);
      vec2 spot = (vPosition.xz - vec2(-0.45, -0.25)) * vec2(0.75, 1.15);
      surface += vec3(0.018, 0.042, 0.070) * exp(-2.2 * dot(spot, spot));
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
    vec3 lit = surface * (vec3(fill) + warmLight * vec3(0.68, 0.46, 0.24));
    float haze = smoothstep(1.0, 9.0, -vPosition.z);
    gl_FragColor = vec4(mix(lit, vec3(0.10, 0.15, 0.21), haze), 1.0);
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
  const scaleY = 2.55;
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
  const wood = [0.22, 0.17, 0.14];
  const brass = [0.76, 0.67, 0.46];
  const leather = [0.15, 0.20, 0.26];
  const felt = [0.14, 0.29, 0.49];
  function face(points, color, material = 0) {
    const [a, b, c] = points;
    const normal = unit(cross(subtract(b,a), subtract(c,a)));
    const triangles = points.length === 4 ? [a,b,c,a,c,points[3]] : points;
    for (const point of triangles) vertices.push(...point, ...normal, ...color, material);
  }
  function floorTile(x, z, width, length, color, y = 0) {
    face([[x,y,z],[x,y,z+length],[x+width,y,z+length],[x+width,y,z]], color);
  }
  floorTile(-8, -8, 16, 16, [.085, .11, .14], -0.01);
  for (let i = -7; i < 7; i++) {
    for (let j = -5; j < 5; j++) {
      const shade = ((i + j + 12) % 2) * 0.014;
      floorTile(i * 0.76, j * 0.76, 0.759, 0.759, [0.054 + shade * .2, 0.071 + shade * .2, 0.106 + shade * .2]);
    }
  }
  // Loft ellittici: bordo in noce, modanatura in ottone, bracciolo in pelle e panno.
  const sides=128;
  function point(index, rx, rz, height, cx=0, cz=0) {
    const angle=index*2*Math.PI/sides;
    return [cx+rx*Math.cos(angle),height,cz+rz*Math.sin(angle)];
  }
  function ring(from,to,color,material=0,cx=0,cz=0) {
    for(let i=0;i<sides;i++) {
      face([point(i,...from,cx,cz),point(i+1,...from,cx,cz),point(i+1,...to,cx,cz),point(i,...to,cx,cz)],color,material);
    }
  }
  function disk(rx,rz,height,color,material=0,cx=0,cz=0) {
    for(let i=0;i<sides;i++) face([[cx,height,cz],point(i+1,rx,rz,height,cx,cz),point(i,rx,rz,height,cx,cz)],color,material);
  }
  const chairs = [[0, -1.60], [2.05, -0.91], [2.05, 0.91], [0, 1.60], [-2.05, 0.91], [-2.05, -0.91]];
  for (const [x, z] of chairs) {
    const rx = 0.39, rz = 0.30;
    ring([rx*.91,rz*.91,.42],[rx,rz,.54],wood,1,x,z);
    ring([rx,rz,.54],[rx*.9,rz*.9,.58],brass,0,x,z);
    ring([rx*.9,rz*.9,.58],[rx*.82,rz*.82,.59],[.12,.15,.19],0,x,z);
    disk(rx*.82,rz*.82,.59,[.09,.12,.16],0,x,z);
  }
  ring([2.30,1.41,.63],[2.40,1.48,.76],wood,1);
  ring([2.40,1.48,.76],[2.40,1.48,.777],brass);
  ring([2.40,1.48,.777],[2.335,1.43,.805],wood,1);
  ring([2.335,1.43,.805],[2.285,1.39,.833],leather);
  ring([2.285,1.39,.833],[2.205,1.322,.832],[.22,.27,.32]);
  ring([2.205,1.322,.832],[2.15,1.27,.787],leather);
  ring([2.15,1.27,.787],[2.133,1.258,.782],brass);
  disk(2.133,1.258,.78,felt,-1);
  ring([1.98,1.127,.782],[1.971,1.118,.782],[.47,.53,.62]);
  ring([2.31,1.403,.836],[2.30,1.397,.836],[.40,.56,.77]);
  // Cucitura in due file nei tratti liberi del bracciolo in pelle.
  for(let i=0;i<256;i++) {
    const angle=i*Math.PI/128;
    for(const radius of [2.242,2.26]) {
      const depth=radius-0.914;
      const stitch=(a,r,h)=>[Math.cos(a)*r,.835,Math.sin(a)*h];
      face([stitch(angle,radius,depth),stitch(angle+.014,radius,depth),
        stitch(angle+.014,radius+.003,depth+.003),stitch(angle,radius+.003,depth+.003)],[.44,.44,.43]);
    }
  }
  // Intarsi romboidali sul bordo del tavolo.
  for(let i=0;i<16;i++) {
    const angle=(i+.5)*Math.PI/8, x=2.27*Math.cos(angle), z=1.38*Math.sin(angle);
    const dx=Math.cos(angle)*.013, dz=Math.sin(angle)*.013;
    face([[x+dx,.835,z+dz],[x-dz*2,.835,z+dx*2],[x-dx,.835,z-dz],[x+dz*2,.835,z-dx*2]],brass);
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
