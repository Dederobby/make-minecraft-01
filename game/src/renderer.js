// The renderer: WebGL2 with no library. One atlas-textured pass for the block chunks with baked
// ambient occlusion, a full-screen sky pass with a moving sun, moon and stars, instanced cubes for
// creatures and shard particles, and a line box around the block under the crosshair.

const SkyRenderer = (function () {
  // ---- small column-major matrix helpers -------------------------------------------

  function perspective(out, fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2);
    out[0] = f / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = (far + near) / (near - far); out[11] = -1;
    out[12] = 0; out[13] = 0; out[14] = (2 * far * near) / (near - far); out[15] = 0;
    return out;
  }

  function lookAt(out, eye, center, up) {
    let z0 = eye[0] - center[0];
    let z1 = eye[1] - center[1];
    let z2 = eye[2] - center[2];
    let len = Math.hypot(z0, z1, z2) || 1;
    z0 /= len; z1 /= len; z2 /= len;
    let x0 = up[1] * z2 - up[2] * z1;
    let x1 = up[2] * z0 - up[0] * z2;
    let x2 = up[0] * z1 - up[1] * z0;
    len = Math.hypot(x0, x1, x2) || 1;
    x0 /= len; x1 /= len; x2 /= len;
    const y0 = z1 * x2 - z2 * x1;
    const y1 = z2 * x0 - z0 * x2;
    const y2 = z0 * x1 - z1 * x0;
    out[0] = x0; out[1] = y0; out[2] = z0; out[3] = 0;
    out[4] = x1; out[5] = y1; out[6] = z1; out[7] = 0;
    out[8] = x2; out[9] = y2; out[10] = z2; out[11] = 0;
    out[12] = -(x0 * eye[0] + x1 * eye[1] + x2 * eye[2]);
    out[13] = -(y0 * eye[0] + y1 * eye[1] + y2 * eye[2]);
    out[14] = -(z0 * eye[0] + z1 * eye[1] + z2 * eye[2]);
    out[15] = 1;
    return out;
  }

  function multiply(out, a, b) {
    for (let c = 0; c < 4; c += 1) {
      for (let r = 0; r < 4; r += 1) {
        out[c * 4 + r] =
          a[r] * b[c * 4] +
          a[4 + r] * b[c * 4 + 1] +
          a[8 + r] * b[c * 4 + 2] +
          a[12 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  function invert(out, a) {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return out;
    det = 1 / det;
    out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return out;
  }

  // ---- shaders --------------------------------------------------------------------

  const TERRAIN_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUV;
layout(location = 2) in float aLight;
layout(location = 3) in float aEmissive;
uniform mat4 uVP;
uniform vec3 uCam;
uniform float uFogNear;
uniform float uFogFar;
out vec2 vUV;
out float vLight;
out float vEmissive;
out float vFog;
void main() {
  vUV = aUV;
  vLight = aLight;
  vEmissive = aEmissive;
  vFog = smoothstep(uFogNear, uFogFar, length(aPos - uCam));
  gl_Position = uVP * vec4(aPos, 1.0);
}`;

  const TERRAIN_FS = `#version 300 es
precision highp float;
in vec2 vUV;
in float vLight;
in float vEmissive;
in float vFog;
uniform sampler2D uTex;
uniform float uAmbient;
uniform vec3 uTint;
uniform vec3 uFogColor;
out vec4 outColor;
void main() {
  vec4 texel = texture(uTex, vUV);
  if (texel.a < 0.5) discard;
  vec3 lit = texel.rgb * (vLight * uAmbient * uTint) + texel.rgb * vEmissive;
  outColor = vec4(mix(lit, uFogColor, clamp(vFog, 0.0, 1.0)), 1.0);
}`;

  const SKY_VS = `#version 300 es
out vec2 vNdc;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vNdc = p * 2.0 - 1.0;
  gl_Position = vec4(vNdc, 1.0, 1.0);
}`;

  const SKY_FS = `#version 300 es
precision highp float;
in vec2 vNdc;
uniform mat4 uInvVP;
uniform vec3 uCam;
uniform vec3 uSun;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform float uNight;
uniform float uTime;
out vec4 outColor;

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.23, 0.37));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  vec4 far = uInvVP * vec4(vNdc, 1.0, 1.0);
  vec3 dir = normalize(far.xyz / far.w - uCam);
  float t = smoothstep(-0.18, 0.55, dir.y);
  vec3 col = mix(uHorizon, uZenith, t);
  col = mix(col, uHorizon * 0.72, smoothstep(0.02, -0.4, dir.y));

  float sunDot = dot(dir, uSun);
  float disc = smoothstep(0.9990, 0.99955, sunDot);
  float glow = pow(max(sunDot, 0.0), 26.0);
  col += vec3(1.0, 0.92, 0.74) * disc * 1.5;
  col += vec3(1.0, 0.62, 0.34) * glow * 0.32;

  float moonDot = dot(dir, -uSun);
  float moon = smoothstep(0.9991, 0.9996, moonDot);
  col += vec3(0.86, 0.92, 1.0) * moon * uNight * 0.9;
  col += vec3(0.35, 0.45, 0.75) * pow(max(moonDot, 0.0), 40.0) * uNight * 0.35;

  if (uNight > 0.01) {
    vec3 scaled = dir * 320.0;
    vec3 cell = floor(scaled);
    float h = hash3(cell);
    if (h > 0.9962) {
      vec3 f = fract(scaled) - 0.5;
      float d = length(f);
      float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + h * 90.0);
      col += vec3(0.86, 0.92, 1.0) * (1.0 - smoothstep(0.0, 0.28, d)) * uNight * twinkle * smoothstep(0.0, 0.2, dir.y);
    }
  }
  outColor = vec4(col, 1.0);
}`;

  const CUBE_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aOffset;
layout(location = 3) in vec3 aScale;
layout(location = 4) in vec3 aColor;
layout(location = 5) in float aEmissive;
uniform mat4 uVP;
uniform vec3 uCam;
uniform vec3 uSun;
uniform float uAmbient;
out vec3 vColor;
out float vFog;
void main() {
  vec3 world = aOffset + aPos * aScale;
  float ndl = max(dot(normalize(aNormal), uSun), 0.0);
  vec3 shaded = aColor * (uAmbient * (0.55 + 0.5 * ndl));
  vColor = mix(shaded, aColor, clamp(aEmissive, 0.0, 1.0));
  vFog = smoothstep(40.0, 120.0, length(world - uCam));
  gl_Position = uVP * vec4(world, 1.0);
}`;

  const CUBE_FS = `#version 300 es
precision highp float;
in vec3 vColor;
in float vFog;
uniform vec3 uFogColor;
out vec4 outColor;
void main() {
  outColor = vec4(mix(vColor, uFogColor, vFog), 1.0);
}`;

  const LINE_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
uniform mat4 uVP;
uniform vec3 uMin;
uniform vec3 uSize;
void main() {
  gl_Position = uVP * vec4(uMin + aPos * uSize, 1.0);
}`;

  const LINE_FS = `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 outColor;
void main() {
  outColor = uColor;
}`;

  // ---- geometry --------------------------------------------------------------------

  function cubeGeometry() {
    const faces = [
      { n: [1, 0, 0], v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
      { n: [-1, 0, 0], v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
      { n: [0, 1, 0], v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
      { n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
      { n: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
      { n: [0, 0, -1], v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
    ];
    const verts = [];
    const indices = [];
    let base = 0;
    for (const face of faces) {
      for (const p of face.v) verts.push(p[0], p[1], p[2], face.n[0], face.n[1], face.n[2]);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      base += 4;
    }
    return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
  }

  function lineCubeGeometry() {
    const points = [];
    const corners = [
      [0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1],
      [0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1],
    ];
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    for (const [a, b] of edges) {
      points.push(corners[a][0], corners[a][1], corners[a][2]);
      points.push(corners[b][0], corners[b][1], corners[b][2]);
    }
    return new Float32Array(points);
  }

  // ---- sky colours ----------------------------------------------------------------

  function smoothstep(edge0, edge1, x) {
    const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  // Time of day is 0..1: 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight.
  function skyAt(timeOfDay) {
    const angle = timeOfDay * Math.PI * 2;
    const sunY = Math.sin(angle);
    const sunX = Math.cos(angle) * 0.92;
    const sunZ = 0.38;
    const length = Math.hypot(sunX, sunY, sunZ);
    const sun = [sunX / length, sunY / length, sunZ / length];
    const day = smoothstep(-0.12, 0.26, sunY);
    const dusk = Math.min(1, Math.max(0, 1 - Math.abs(sunY) / 0.32)) * (sunY > -0.3 ? 1 : 0);

    const zenith = mix([0.012, 0.024, 0.062], [0.15, 0.34, 0.64], day);
    let horizon = mix([0.04, 0.065, 0.14], [0.54, 0.73, 0.91], day);
    horizon = mix(horizon, [0.95, 0.48, 0.3], dusk * 0.55);

    const fog = mix(horizon, zenith, 0.25);
    const ambient = 0.36 + 0.64 * day;
    const tint = mix([0.8, 0.87, 1.0], [1.0, 0.97, 0.94], day);
    const night = 1 - day;

    return { sun, zenith, horizon, fog, ambient, tint, night, day, dusk, sunY };
  }

  // ---- creation -------------------------------------------------------------------

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error('Shader error: ' + log);
    }
    return shader;
  }

  function program(gl, vsSource, fsSource, uniforms) {
    const vs = compile(gl, gl.VERTEX_SHADER, vsSource);
    const fs = compile(gl, gl.FRAGMENT_SHADER, fsSource);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('Program error: ' + gl.getProgramInfoLog(prog));
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    const locations = {};
    for (const name of uniforms) locations[name] = gl.getUniformLocation(prog, name);
    return { prog, u: locations };
  }

  function create(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');

    const terrainProgram = program(gl, TERRAIN_VS, TERRAIN_FS, [
      'uVP', 'uCam', 'uTex', 'uAmbient', 'uTint', 'uFogColor', 'uFogNear', 'uFogFar',
    ]);
    const skyProgram = program(gl, SKY_VS, SKY_FS, [
      'uInvVP', 'uCam', 'uSun', 'uZenith', 'uHorizon', 'uNight', 'uTime',
    ]);
    const cubeProgram = program(gl, CUBE_VS, CUBE_FS, ['uVP', 'uCam', 'uSun', 'uAmbient', 'uFogColor']);
    const lineProgram = program(gl, LINE_VS, LINE_FS, ['uVP', 'uMin', 'uSize', 'uColor']);

    const terrain = {
      program: terrainProgram,
      vao: gl.createVertexArray(),
      buffer: gl.createBuffer(),
      indexBuffer: gl.createBuffer(),
      stride: 7 * 4,
    };
    gl.bindVertexArray(terrain.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, terrain.buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, terrain.stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, terrain.stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, terrain.stride, 20);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, terrain.stride, 24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, terrain.indexBuffer);
    gl.bindVertexArray(null);

    const sky = { program: skyProgram, vao: gl.createVertexArray() };

    const cube = cubeGeometry();
    const cubeMesh = { verts: cube.verts, indices: cube.indices };
    const cubeVao = gl.createVertexArray();
    const cubePosBuffer = gl.createBuffer();
    const cubeIndexBuffer = gl.createBuffer();
    const instanceBuffer = gl.createBuffer();
    gl.bindVertexArray(cubeVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, cubePosBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, cubeMesh.verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, cubeIndexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cubeMesh.indices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
    const stride = 10 * 4;
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 0);
    gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, stride, 12);
    gl.vertexAttribDivisor(3, 1);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 3, gl.FLOAT, false, stride, 24);
    gl.vertexAttribDivisor(4, 1);
    gl.enableVertexAttribArray(5);
    gl.vertexAttribPointer(5, 1, gl.FLOAT, false, stride, 36);
    gl.vertexAttribDivisor(5, 1);
    gl.bindVertexArray(null);

    const lineVao = gl.createVertexArray();
    const lineBuffer = gl.createBuffer();
    gl.bindVertexArray(lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, lineCubeGeometry(), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.bindVertexArray(null);

    const atlasTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, atlasTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, SkyBlocks.makeAtlas());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const chunks = new Map();
    const proj = new Float32Array(16);
    const view = new Float32Array(16);
    const vp = new Float32Array(16);
    const invVP = new Float32Array(16);
    const time = { seconds: 0 };

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    }

    function setChunk(cx, cy, cz, mesh) {
      const key = cx + ',' + cy + ',' + cz;
      const existing = chunks.get(key);
      if (!mesh) {
        if (existing) {
          gl.deleteVertexArray(existing.vao);
          gl.deleteBuffer(existing.vbo);
          gl.deleteBuffer(existing.ibo);
          chunks.delete(key);
        }
        return;
      }
      if (existing) {
        gl.bindBuffer(gl.ARRAY_BUFFER, existing.vbo);
        gl.bufferData(gl.ARRAY_BUFFER, mesh.verts, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, existing.ibo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
        existing.count = mesh.indices.length;
        return;
      }
      const vao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      const ibo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.verts, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, terrain.stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, terrain.stride, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, terrain.stride, 20);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 1, gl.FLOAT, false, terrain.stride, 24);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      chunks.set(key, { vao, vbo, ibo, count: mesh.indices.length });
    }

    function clearChunks() {
      for (const chunk of chunks.values()) {
        gl.deleteVertexArray(chunk.vao);
        gl.deleteBuffer(chunk.vbo);
        gl.deleteBuffer(chunk.ibo);
      }
      chunks.clear();
    }

    function cameraVectors(camera) {
      const cp = Math.cos(camera.pitch);
      return {
        dir: [
          -Math.sin(camera.yaw) * cp,
          Math.sin(camera.pitch),
          -Math.cos(camera.yaw) * cp,
        ],
      };
    }

    function render(state) {
      resize();
      const camera = state.camera;
      const skyState = skyAt(state.timeOfDay);
      const aspect = canvas.width / Math.max(1, canvas.height);
      perspective(proj, (camera.fov || 72) * Math.PI / 180, aspect, 0.08, 420);
      const eye = [camera.x, camera.y, camera.z];
      const dir = cameraVectors(camera).dir;
      lookAt(view, eye, [eye[0] + dir[0], eye[1] + dir[1], eye[2] + dir[2]], [0, 1, 0]);
      multiply(vp, proj, view);
      invert(invVP, vp);
      time.seconds += 1 / 60;

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(skyState.fog[0], skyState.fog[1], skyState.fog[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // Sky: a full-screen triangle, no depth.
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.useProgram(sky.program.prog);
      gl.uniformMatrix4fv(sky.program.u.uInvVP, false, invVP);
      gl.uniform3fv(sky.program.u.uCam, eye);
      gl.uniform3fv(sky.program.u.uSun, skyState.sun);
      gl.uniform3fv(sky.program.u.uZenith, skyState.zenith);
      gl.uniform3fv(sky.program.u.uHorizon, skyState.horizon);
      gl.uniform1f(sky.program.u.uNight, skyState.night);
      gl.uniform1f(sky.program.u.uTime, time.seconds);
      gl.bindVertexArray(sky.vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Blocks.
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.useProgram(terrain.program.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, atlasTexture);
      gl.uniform1i(terrain.program.u.uTex, 0);
      gl.uniformMatrix4fv(terrain.program.u.uVP, false, vp);
      gl.uniform3fv(terrain.program.u.uCam, eye);
      gl.uniform1f(terrain.program.u.uAmbient, skyState.ambient);
      gl.uniform3fv(terrain.program.u.uTint, skyState.tint);
      gl.uniform3fv(terrain.program.u.uFogColor, skyState.fog);
      gl.uniform1f(terrain.program.u.uFogNear, SkyConfig.fogNear);
      gl.uniform1f(terrain.program.u.uFogFar, SkyConfig.fogFar);
      for (const chunk of chunks.values()) {
        gl.bindVertexArray(chunk.vao);
        gl.drawElements(gl.TRIANGLES, chunk.count, gl.UNSIGNED_INT, 0);
      }

      // Creatures and particles: instanced cubes.
      const instances = state.instances || [];
      if (instances.length > 0) {
        gl.useProgram(cubeProgram.prog);
        gl.uniformMatrix4fv(cubeProgram.u.uVP, false, vp);
        gl.uniform3fv(cubeProgram.u.uCam, eye);
        gl.uniform3fv(cubeProgram.u.uSun, skyState.sun);
        gl.uniform1f(cubeProgram.u.uAmbient, skyState.ambient);
        gl.uniform3fv(cubeProgram.u.uFogColor, skyState.fog);
        gl.bindVertexArray(cubeVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(instances), gl.DYNAMIC_DRAW);
        gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, instances.length / 10);
      }

      // The block in reach.
      if (state.highlight) {
        const h = state.highlight;
        gl.disable(gl.CULL_FACE);
        gl.useProgram(lineProgram.prog);
        gl.uniformMatrix4fv(lineProgram.u.uVP, false, vp);
        gl.uniform3f(lineProgram.u.uMin, h.x - 0.004, h.y - 0.004, h.z - 0.004);
        gl.uniform3f(lineProgram.u.uSize, 1.008, 1.008, 1.008);
        gl.uniform4fv(lineProgram.u.uColor, h.color || [1, 1, 1, 0.8]);
        gl.bindVertexArray(lineVao);
        gl.drawArrays(gl.LINES, 0, 24);
      }
      gl.bindVertexArray(null);
      gl.enable(gl.CULL_FACE);
      gl.depthMask(true);
    }

    return { render, setChunk, clearChunks, resize, skyAt, gl };
  }

  return { create, skyAt };
})();
