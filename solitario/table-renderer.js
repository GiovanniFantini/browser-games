function createTableRenderer(gl, backdrop, scene) {
  const { card } = scene;
  const shaders = [
    [gl.VERTEX_SHADER, `
      attribute vec3 position;
      uniform vec3 origin;
      uniform vec3 modelScale;
      uniform vec4 camera;
      uniform vec3 turn;
      uniform vec4 tilt;
      uniform float artDirection;
      varying vec2 local;

      void main() {
        vec3 scaled = position * modelScale;
        float y = scaled.y - turn.z;
        vec3 p = vec3(turn.x * scaled.x - turn.y * y,
          turn.y * scaled.x + turn.x * y + turn.z, scaled.z);
        vec2 hinge = p.yz - tilt.zw;
        p.yz = vec2(tilt.x * hinge.x - tilt.y * hinge.y,
          tilt.y * hinge.x + tilt.x * hinge.y) + tilt.zw;
        p += origin;
        float height = camera.x - p.y;
        float depth = height * camera.y - p.z * camera.z;
        float vertical = -height * camera.z - p.z * camera.y;
        // Near 0.02 m, far 2 m.
        gl_Position = vec4(camera.w * p.x / ${scene.aspect}, camera.w * vertical,
          (2.02 * depth - 0.08) / 1.98, depth);
        local = vec2(artDirection * position.x, position.z);
      }
    `],
    [gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform sampler2D image;
      uniform vec2 viewport;
      uniform int material;
      uniform vec2 paper;
      uniform float radius;
      uniform float softness;
      uniform float shadowOpacity;
      uniform vec2 shadowSize;
      uniform vec2 shadowCenter;
      varying vec2 local;

      float segment(vec2 point, vec2 start, vec2 end) {
        vec2 axis = end - start;
        return length(point - start - axis * clamp(dot(point - start, axis) / dot(axis, axis), 0.0, 1.0));
      }

      void main() {
        if (material == 0) {
          vec2 uv = gl_FragCoord.xy / viewport;
          vec3 felt = texture2D(image, vec2(uv.x, 1.0 - uv.y)).rgb;
          float light = 1.0 + 0.045 * sin(uv.x * 3.14159) * sin(uv.y * 3.14159);
          gl_FragColor = vec4(felt * light, 1.0);
        } else if (material == 1 || material == 7) {
          gl_FragColor = texture2D(image, vec2(local.x / paper.x + 0.5, local.y / paper.y));
        } else if (material == 2) {
          gl_FragColor = vec4(0.67, 0.59, 0.46, 1.0);
        } else if (material == 3) {
          vec2 edge = abs(local - shadowCenter) - shadowSize / 2.0 + radius;
          float distance = length(max(edge, 0.0)) + min(max(edge.x, edge.y), 0.0) - radius;
          float alpha = (1.0 - smoothstep(-softness * 0.25, softness, distance)) * shadowOpacity;
          gl_FragColor = vec4(0.03, 0.025, 0.015, alpha);
        } else if (material == 4) {
          vec2 uv = gl_FragCoord.xy / viewport;
          float light = sin(uv.x * 3.14159) * sin(uv.y * 3.14159);
          gl_FragColor = vec4(0.14, 0.24, 0.12, 0.10 * light);
        } else if (material == 5 || material == 8) {
          vec2 edge = abs(local - vec2(0.0, paper.y / 2.0)) - paper / 2.0 + radius;
          float distance = length(max(edge, 0.0)) + min(max(edge.x, edge.y), 0.0) - radius;
          float alpha = 1.0 - smoothstep(0.0004, 0.0011, abs(distance));
          if (material == 8) {
            float band = 1.0 - smoothstep(0.0007, 0.0014, abs(distance + 0.0016));
            gl_FragColor = vec4(1.0, 0.78, 0.28, 0.96 * band);
          } else {
            gl_FragColor = vec4(0.77, 0.67, 0.44, 0.62 * alpha);
          }
        } else {
          vec2 point = (local - vec2(0.0, paper.y / 2.0)) / 0.013;
          float arc = abs(length(point) - 0.8);
          if (point.x > 0.0 && point.y < -0.02) arc = 1.0;
          vec2 tip = vec2(0.8, 0.02);
          float arrow = min(segment(point, tip, vec2(0.4, -0.28)),
            segment(point, tip, vec2(1.09, -0.26)));
          float alpha = 1.0 - smoothstep(0.07, 0.13, min(arc, arrow));
          gl_FragColor = vec4(0.77, 0.67, 0.44, 0.76 * alpha);
        }
      }
    `],
  ];
  const program = gl.createProgram();
  const buffers = [];
  const textures = [];

  function dispose() {
    gl.useProgram(null);
    for (const texture of textures) gl.deleteTexture(texture);
    for (const buffer of buffers) gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
  }

  function mesh(mode, points) {
    const buffer = gl.createBuffer();
    buffers.push(buffer);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points.flat()), gl.STATIC_DRAW);
    return { buffer, mode, count: points.length };
  }

  function texture(source) {
    const image = gl.createTexture();
    textures.push(image);
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    return image;
  }

  try {
    for (const [type, source] of shaders) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      const compiled = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
      if (compiled) gl.attachShader(program, shader);
      const error = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      if (!compiled) throw new Error(error);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    for (const shader of gl.getAttachedShaders(program)) gl.detachShader(program, shader);
    gl.useProgram(program);
    const position = gl.getAttribLocation(program, 'position');
    const uniforms = Object.fromEntries(
      ['origin', 'modelScale', 'camera', 'turn', 'tilt', 'artDirection', 'image', 'viewport', 'material', 'paper',
        'radius', 'softness', 'shadowOpacity', 'shadowSize', 'shadowCenter']
        .map(name => [name, gl.getUniformLocation(program, name)]),
    );
    const { height, angle, focal } = scene.camera;
    gl.uniform4f(uniforms.camera, height, Math.sin(angle), Math.cos(angle), focal);
    gl.uniform3f(uniforms.modelScale, 1, 1, 1);
    gl.uniform3f(uniforms.turn, 1, 0, 0);
    gl.uniform4f(uniforms.tilt, 1, 0, 0, 0);
    gl.uniform1f(uniforms.artDirection, 1);
    gl.uniform2f(uniforms.paper, card.width, card.length);
    gl.uniform1f(uniforms.radius, card.radius);
    gl.uniform1i(uniforms.image, 0);
    gl.enableVertexAttribArray(position);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    const felt = mesh(gl.TRIANGLE_FAN, scene.felt);
    // Local file origins cannot upload another file as a WebGL texture.
    const feltTexture = location.protocol === 'file:' ? null : texture(backdrop);
    const outline = [];
    for (let corner = 0; corner < 4; corner++) {
      const x = (corner === 0 || corner === 3 ? 1 : -1) * (card.width / 2 - card.radius);
      const z = corner < 2 ? card.length - card.radius : card.radius;
      for (let step = 0; step <= 6; step++) {
        const theta = (corner + step / 6) * Math.PI / 2;
        outline.push([x + Math.cos(theta) * card.radius, card.thickness, z + Math.sin(theta) * card.radius]);
      }
    }
    const rim = [ ...outline, outline[0] ];
    const face = mesh(gl.TRIANGLE_FAN, [[0, card.thickness, card.length / 2], ...rim]);
    const underside = mesh(gl.TRIANGLE_FAN, [[0, 0, card.length / 2], ...rim.map(([x, , z]) => [x, 0, z])]);
    const edge = mesh(gl.TRIANGLE_STRIP, rim.flatMap(([x, y, z]) => [[x, y, z], [x, 0, z]]));
    const margin = 0.0016;
    const left = -card.width / 2 - margin;
    const right = -left;
    const shadow = mesh(gl.TRIANGLE_STRIP, [
      [left, 0, -margin], [right, 0, -margin],
      [left, 0, card.length + margin], [right, 0, card.length + margin],
    ]);

    const faces = new Map([['', texture(CardArt.make())]]);
    function artwork({ rank, suit }, faceUp) {
      if (!faceUp) return faces.get('');
      const key = rank + suit;
      if (!faces.has(key)) faces.set(key, texture(CardArt.make(rank, suit)));
      return faces.get(key);
    }

    function draw(shape, material, x, y, z, image = null) {
      gl.uniform3f(uniforms.origin, x, y, z);
      gl.uniform1i(uniforms.material, material);
      gl.bindTexture(gl.TEXTURE_2D, image ?? faces.get(''));
      gl.bindBuffer(gl.ARRAY_BUFFER, shape.buffer);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(shape.mode, 0, shape.count);
    }

    function drawContactShadow(item) {
      gl.uniform1f(uniforms.softness, margin);
      gl.uniform1f(uniforms.shadowOpacity, 0.34);
      gl.uniform2f(uniforms.shadowSize, card.width, card.length);
      gl.uniform2f(uniforms.shadowCenter, 0, card.length / 2);
      draw(shadow, 3, item.x - 0.0006, item.bottom + 0.00002, item.z + 0.0007);
    }

    function drawMovingShadow(poses, excluded, height, paperWidth = card.width) {
      if (height <= 0) return;
      const first = poses[0];
      const last = poses.at(-1);
      const width = paperWidth + Math.abs(last.x - first.x);
      const length = card.length + Math.abs(last.z - first.z);
      const centerX = (first.x + last.x) / 2 - height / 3;
      const centerZ = (first.z + last.z + card.length) / 2 + height * 0.45;
      const softness = margin + Math.min(height * 0.44, 0.014);
      gl.uniform1f(uniforms.softness, softness);
      gl.uniform1f(uniforms.shadowOpacity, 0.36 * Math.min(height / 0.004, 1) / (1 + height * 20));
      gl.uniform2f(uniforms.shadowSize, width, length);
      gl.uniform2f(uniforms.shadowCenter, centerX, centerZ);
      draw(felt, 3, 0, 0, 0);
      for (const item of scene.cards) {
        const x = centerX - item.x;
        const z = centerZ - item.z;
        if (excluded.has(item) || Math.abs(x) > (width + card.width) / 2 + softness ||
            Math.abs(z - card.length / 2) > (length + card.length) / 2 + softness) continue;
        gl.uniform2f(uniforms.shadowCenter, x, z);
        draw(face, 3, item.x, item.bottom, item.z);
      }
    }

    function drawCard(item, x = item.x, y = item.bottom, z = item.z) {
      draw(edge, 2, x, y, z);
      draw(face, 1, x, y, z, artwork(item, item.faceUp));
    }

    const smooth = progress => progress * progress * (3 - 2 * progress);

    const mix = (from, to, time) => from + (to - from) * time;

    function drawReserve({ x, z, bottom, scale, top }, grip) {
      if (grip) {
        gl.uniform4f(uniforms.tilt, Math.cos(grip.tilt), Math.sin(grip.tilt),
          grip.pivotY - bottom, grip.pivotZ - z);
      }
      gl.uniform3f(uniforms.modelScale, scale, (top - bottom) / card.thickness, scale);
      draw(edge, 2, x, bottom, z);
      draw(face, 7, x, bottom, z);
      gl.uniform3f(uniforms.modelScale, 1, 1, 1);
      gl.uniform4f(uniforms.tilt, 1, 0, 0, 0);
    }

    function renderReserve(deck, motion) {
      if (!deck) return;
      if (!motion) {
        drawReserve(deck);
      } else if (motion.kind === 'cut') {
        const half = deck.top / 2;
        const time = motion.progress;
        const apart = smooth(Math.min(time * 3, 1, (1 - time) * 3));
        const swap = smooth(Math.max(0, Math.min(1, time * 3 - 1)));
        const opening = 0.036 * apart;
        const lift = 0.035 * apart;
        const lower = (half + lift) * swap;
        const upper = (half + lift) * (1 - swap);
        drawReserve({ ...deck, x: deck.x - opening, bottom: lower, top: lower + half });
        drawReserve({ ...deck, x: deck.x + opening, bottom: upper, top: upper + half });
      } else {
        const time = smooth(motion.progress);
        const { from, to, offset } = motion;
        const bottom = mix(scene.lift, 0, time);
        drawReserve({
          x: mix(from.x + offset.x, to.x, time),
          z: mix(from.z + offset.z, to.z, time),
          bottom,
          top: bottom + mix(from.top, to.top, time),
          scale: mix(from.scale, to.scale, time),
        }, {
          tilt: offset.tilt * (1 - time),
          pivotY: mix(offset.pivotY, to.top, time),
          pivotZ: mix(offset.pivotZ, offset.pivotZ + to.z - from.z - offset.z, time),
        });
      }
    }

    function drawGripped(poses, tilt, pivotY, pivotZ) {
      const cos = Math.cos(tilt);
      const sin = Math.sin(tilt);
      for (const { item, x, y, z } of poses) {
        gl.uniform4f(uniforms.tilt, cos, sin, pivotY - y, pivotZ - z);
        drawCard(item, x, y, z);
      }
      gl.uniform4f(uniforms.tilt, 1, 0, 0, 0);
    }

    function drawTransfer(pairs, poses, angle) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      // Rotate the card or pile around the middle of its thickness.
      const pivot = pairs.length * card.thickness / 2;
      const sourceBase = pairs[0][0].bottom;
      for (const { item: [source, target], x, y, z } of poses) {
        // Include the layer in the pivot transform so the stack turns over as a unit.
        gl.uniform3f(uniforms.turn, cos, sin, pivot - (source.bottom - sourceBase));
        draw(edge, 2, x, y, z);
        draw(face, 1, x, y, z, artwork(source, source.faceUp));
        gl.uniform1f(uniforms.artDirection, -1);
        draw(underside, 1, x, y, z, artwork(target, target.faceUp));
        gl.uniform1f(uniforms.artDirection, 1);
      }
      gl.uniform3f(uniforms.turn, 1, 0, 0);
    }

    function render(lifted, transfer, offset, reserve, reserveMotion, choices = []) {
      const time = transfer ? smooth(transfer.progress) : 0;
      const excluded = lifted ?? transfer?.targets;
      let poses, grip, angle, elevation, paperWidth;
      if (lifted) {
        poses = Array.from(lifted, item => ({
          item, x: item.x + offset.x, y: item.bottom + scene.lift, z: item.z + offset.z,
        }));
        grip = offset;
        elevation = scene.lift;
      } else if (transfer?.origin) {
        const { pairs, origin } = transfer;
        const [[source, target]] = pairs;
        poses = pairs.map(([from, to]) => ({
          item: to,
          x: mix(from.x + origin.x, to.x, time),
          y: mix(from.bottom + scene.lift, to.bottom, time),
          z: mix(from.z + origin.z, to.z, time),
        }));
        grip = {
          tilt: origin.tilt * (1 - time),
          pivotY: mix(origin.pivotY, target.top, time),
          pivotZ: mix(origin.pivotZ, origin.pivotZ + target.z - source.z - origin.z, time),
        };
        elevation = scene.lift * (1 - time);
      } else if (transfer) {
        const { pairs, rising } = transfer;
        angle = time * Math.PI;
        elevation = rising * Math.sin(angle);
        paperWidth = Math.max(card.thickness * pairs.length, card.width * Math.abs(Math.cos(angle)));
        const sourceBase = pairs[0][0].bottom;
        const y = mix(sourceBase, pairs.at(-1)[1].bottom, time) + elevation;
        poses = pairs.map(([source, target]) => ({
          item: [source, target],
          x: mix(source.x, target.x, time), y: y + (source.bottom - sourceBase),
          z: mix(source.z, target.z, time),
        }));
      }
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(uniforms.viewport, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (!feltTexture) gl.enable(gl.BLEND);
      draw(felt, feltTexture ? 0 : 4, 0, 0, 0, feltTexture);
      gl.disable(gl.BLEND);
      if (scene.foundationSlots.length || scene.slots.stock) {
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        for (const { x, z } of scene.foundationSlots) draw(shadow, 5, x, 0.00003, z);
        for (const { x, z } of scene.emptyTableau()) draw(shadow, 5, x, 0.00003, z);
        for (const name of ['stock', 'waste']) {
          const slot = scene.slots[name];
          if (slot && !scene.piles[name].length) draw(shadow, 5, slot.x, 0.00003, slot.z);
        }
        if (scene.slots.stock && !scene.piles.stock.length && scene.piles.waste.length && transfer?.kind !== 'stock') {
          draw(shadow, 6, scene.slots.stock.x, 0.00004, scene.slots.stock.z);
        }
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      renderReserve(reserve, reserveMotion);
      for (const item of scene.cards) {
        if (excluded?.has(item)) continue;
        if (item.bottom === 0 || item.column !== null) {
          gl.enable(gl.BLEND);
          gl.depthMask(false);
          drawContactShadow(item);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }
        drawCard(item === transfer?.concealed ? { ...item, faceUp: false } : item);
      }
      if (choices.length) {
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        for (const { column, foundation } of choices) {
          const target = column !== undefined
            ? scene.cards.findLast(item => item.column === column) ?? scene.tableauSlots[column]
            : scene.cards.findLast(item => item.pile === 'foundation' && item.foundation === foundation) ?? scene.foundationSlots[foundation];
          draw(shadow, 8, target.x, target.top + 0.00010, target.z);
        }
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      if (poses) {
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        // Draw only on the already visible felt and card faces, with no depth writes.
        gl.depthFunc(gl.EQUAL);
        drawMovingShadow(poses, excluded, elevation, paperWidth);
        gl.depthFunc(gl.LESS);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        if (grip) drawGripped(poses, grip.tilt, grip.pivotY, grip.pivotZ);
        else drawTransfer(transfer.pairs, poses, angle);
      }
    }

    return { render, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
