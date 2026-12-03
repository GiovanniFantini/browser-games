// Origine: renderer Scopa, albero di lavoro su 0c8a0599dfd3a15de8d53ec4afc714db588959a6.
// SHA-256: f53476a6253e2117fdbe926f3a2a9b3aca8688e32e63a07f8882b5361c0758b0.
// Esportazioni locali per la scena Briscola.
// Y sale, X punta a destra, Z verso il giocatore. Le misure sono in metri.
export const briscolaCamera = (() => {
  const y = 1.39;
  const z = 1.07;
  const distance = Math.hypot(y, z);
  const sin = y / distance;
  const cos = z / distance;
  return {
    uniforms: [distance, sin, cos],
    project(x, y, z) {
      const depth = distance - y * sin - z * cos;
      return [50 + x * 1120 / depth / 12, 50 - (y * cos - z * sin) * 1120 / depth / 6.1];
    },
    unproject(left, top, y = 0) {
      const vertical = (top - 50) * 6.1 / 1120;
      const z = (vertical * (distance - y * sin) + y * cos) / (sin + vertical * cos);
      const depth = distance - y * sin - z * cos;
      return [(left - 50) * 12 * depth / 1120, z];
    },
  };
})();

export function createBriscolaRenderer(gl, art) {
  const program = gl.createProgram();
  const mesh = gl.createBuffer();
  const textures = new Map();

  function dispose() {
    gl.useProgram(null);
    for (const { texture } of textures.values()) gl.deleteTexture(texture);
    textures.clear();
    gl.deleteBuffer(mesh);
    gl.deleteProgram(program);
  }

  function attach(type, code) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    const compiled = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
    const error = gl.getShaderInfoLog(shader);
    if (compiled) gl.attachShader(program, shader);
    gl.deleteShader(shader);
    if (!compiled) throw new Error(error);
  }

  try {
    attach(gl.VERTEX_SHADER, `
      attribute vec2 corner;
      uniform vec3 center, across, down, camera;
      uniform vec2 imageScale;
      varying vec2 uv;
      void main() {
        vec3 p = center + across * (corner.x - 0.5) + down * (corner.y - 0.5);
        float depth = camera.x - p.y * camera.y - p.z * camera.z;
        float vertical = p.y * camera.z - p.z * camera.y;
        gl_Position = vec4(p.x * (1120.0 / 600.0), vertical * (1120.0 / 305.0), 0.0, depth);
        uv = corner * imageScale;
      }`);
    attach(gl.FRAGMENT_SHADER, `
      precision mediump float;
      varying vec2 uv;
      uniform sampler2D image;
      uniform float light;
      void main() {
        vec4 color = texture2D(image, uv);
        gl_FragColor = vec4(color.rgb * light, color.a);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    for (const shader of gl.getAttachedShaders(program)) gl.detachShader(program, shader);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(gl.getUniformLocation(program, 'camera'), briscolaCamera.uniforms);
    gl.uniform1i(gl.getUniformLocation(program, 'image'), 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  } catch (error) {
    dispose();
    throw error;
  }

  const center = gl.getUniformLocation(program, 'center');
  const across = gl.getUniformLocation(program, 'across');
  const down = gl.getUniformLocation(program, 'down');
  const light = gl.getUniformLocation(program, 'light');
  const imageScale = gl.getUniformLocation(program, 'imageScale');

  function upload(key) {
    const card = typeof key !== 'string';
    const mipmaps = card || key === 'back';
    let source = card ? art.face(key) : art[key];
    let scale = [1, 1];
    if (mipmaps) {
      // I mipmap WebGL 1 richiedono potenze di due. Mantieni i 160 × 250 pixel
      // originali e prolunga i bordi nella parte esclusa dal campionamento UV.
      const { width, height } = source;
      const padded = document.createElement('canvas');
      padded.width = padded.height = 256;
      const ctx = padded.getContext('2d');
      const right = padded.width - width;
      const bottom = padded.height - height;
      ctx.drawImage(source, 0, 0);
      ctx.drawImage(source, width - 1, 0, 1, height, width, 0, right, height);
      ctx.drawImage(source, 0, height - 1, width, 1, 0, height, width, bottom);
      ctx.drawImage(source, width - 1, height - 1, 1, 1, width, height, right, bottom);
      scale = [width / padded.width, height / padded.height];
      source = padded;
    }

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mipmaps) gl.generateMipmap(gl.TEXTURE_2D);
    const image = { texture, scale };
    textures.set(key, image);
    return image;
  }

  function draw(key, x, y, z, width, length, { upright = false, rotation = 0, brightness = 1, roll = 0 } = {}) {
    const { texture, scale } = textures.get(key) ?? upload(key);
    gl.bindTexture(gl.TEXTURE_2D, texture);

    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    gl.uniform3f(center, x, y, z);
    const flatWidth = width * Math.cos(roll);
    gl.uniform3f(across, flatWidth * cos, width * Math.sin(roll), flatWidth * sin);
    if (upright) {
      gl.uniform3f(down, 0, -length, 0);
    } else {
      gl.uniform3f(down, -length * sin, 0, length * cos);
    }
    gl.uniform1f(light, brightness);
    gl.uniform2f(imageScale, ...scale);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  return {
    draw,
    begin(width, height) {
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    dispose,
  };
}
