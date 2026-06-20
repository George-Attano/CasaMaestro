(() => {
  const canvas = document.getElementById("pointcloud-canvas");
  const select = document.getElementById("cloud-select");
  const pointSizeInput = document.getElementById("point-size");
  const autoRotateInput = document.getElementById("auto-rotate");
  const resetButton = document.getElementById("reset-view");
  const status = document.getElementById("viewer-status");
  const metaPoints = document.getElementById("meta-points");
  const metaSource = document.getElementById("meta-source");
  const metaSize = document.getElementById("meta-size");

  if (!canvas) {
    return;
  }

  const gl = canvas.getContext("webgl", { antialias: true, alpha: false });
  if (!gl) {
    status.textContent = "WebGL is unavailable in this browser.";
    return;
  }

  const instancing = gl.getExtension("ANGLE_instanced_arrays");
  if (!instancing) {
    status.textContent = "This browser does not support instanced WebGL mesh rendering.";
    return;
  }

  const vertexSource = `
    attribute vec2 aCorner;
    attribute vec3 aCenter;
    attribute vec4 aColor;
    attribute float aRadius;
    uniform mat4 uProjection;
    uniform mat4 uView;
    uniform vec3 uCenter;
    uniform vec3 uCameraRight;
    uniform vec3 uCameraUp;
    uniform float uScale;
    uniform float uSurfelScale;
    varying vec4 vColor;
    varying vec2 vCorner;

    void main() {
      vec3 p = (aCenter - uCenter) * uScale;
      p += (uCameraRight * aCorner.x + uCameraUp * aCorner.y) * aRadius * uScale * uSurfelScale;
      gl_Position = uProjection * uView * vec4(p, 1.0);
      vColor = aColor;
      vCorner = aCorner;
    }
  `;

  const fragmentSource = `
    precision mediump float;
    varying vec4 vColor;
    varying vec2 vCorner;

    void main() {
      float d = dot(vCorner, vCorner);
      if (d > 1.0) {
        discard;
      }
      gl_FragColor = vec4(vColor.rgb, 1.0);
    }
  `;

  const program = createProgram(gl, vertexSource, fragmentSource);
  const locations = {
    corner: gl.getAttribLocation(program, "aCorner"),
    center: gl.getAttribLocation(program, "aCenter"),
    color: gl.getAttribLocation(program, "aColor"),
    radius: gl.getAttribLocation(program, "aRadius"),
    projection: gl.getUniformLocation(program, "uProjection"),
    view: gl.getUniformLocation(program, "uView"),
    modelCenter: gl.getUniformLocation(program, "uCenter"),
    cameraRight: gl.getUniformLocation(program, "uCameraRight"),
    cameraUp: gl.getUniformLocation(program, "uCameraUp"),
    scale: gl.getUniformLocation(program, "uScale"),
    surfelScale: gl.getUniformLocation(program, "uSurfelScale"),
  };

  const state = {
    clouds: [],
    currentCloud: null,
    surfelBuffer: gl.createBuffer(),
    cornerBuffer: gl.createBuffer(),
    surfelCount: 0,
    yaw: -0.72,
    pitch: 0.82,
    distance: 3.1,
    dragging: false,
    lastX: 0,
    lastY: 0,
    dpr: 1,
  };

  const corners = new Float32Array([
    -1, -1,
    1, -1,
    -1, 1,
    1, 1,
  ]);

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, state.cornerBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.disable(gl.BLEND);
  gl.clearColor(0.055, 0.082, 0.075, 1);

  init();

  async function init() {
    try {
      const response = await fetch("static/data/pointclouds.json");
      if (!response.ok) {
        throw new Error(`metadata request failed: ${response.status}`);
      }
      const metadata = await response.json();
      state.clouds = metadata.clouds || [];
      buildSceneOptions(state.clouds);
      bindEvents();
      if (state.clouds.length) {
        await loadCloud(state.clouds[0]);
      }
      requestAnimationFrame(draw);
    } catch (error) {
      status.textContent = "Could not load point-cloud metadata.";
      console.error(error);
    }
  }

  function buildSceneOptions(clouds) {
    select.innerHTML = "";
    for (const cloud of clouds) {
      const option = document.createElement("option");
      option.value = cloud.id;
      option.textContent = `${cloud.name} (${formatCount(cloud.surfels)} surfels)`;
      select.appendChild(option);
    }
  }

  function bindEvents() {
    select.addEventListener("change", async () => {
      const next = state.clouds.find((cloud) => cloud.id === select.value);
      if (next) {
        await loadCloud(next);
      }
    });

    resetButton.addEventListener("click", () => {
      resetView();
    });

    canvas.addEventListener("pointerdown", (event) => {
      state.dragging = true;
      state.lastX = event.clientX;
      state.lastY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
    });

    canvas.addEventListener("pointermove", (event) => {
      if (!state.dragging) {
        return;
      }
      const dx = event.clientX - state.lastX;
      const dy = event.clientY - state.lastY;
      state.lastX = event.clientX;
      state.lastY = event.clientY;
      state.yaw += dx * 0.008;
      state.pitch = clamp(state.pitch + dy * 0.006, -1.3, 1.3);
    });

    canvas.addEventListener("pointerup", (event) => {
      state.dragging = false;
      canvas.releasePointerCapture(event.pointerId);
    });

    canvas.addEventListener("pointercancel", () => {
      state.dragging = false;
    });

    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      const nextDistance = state.distance * Math.exp(event.deltaY * 0.001);
      state.distance = clamp(nextDistance, 1.3, 8.0);
    }, { passive: false });

    window.addEventListener("resize", resizeCanvas);
  }

  async function loadCloud(cloud) {
    state.currentCloud = cloud;
    status.textContent = `Loading ${cloud.name}...`;
    select.value = cloud.id;
    try {
      const response = await fetch(cloud.file);
      if (!response.ok) {
        throw new Error(`cloud request failed: ${response.status}`);
      }
      const buffer = await response.arrayBuffer();
      const count = new DataView(buffer).getUint32(0, true);
      gl.bindBuffer(gl.ARRAY_BUFFER, state.surfelBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buffer, 4), gl.STATIC_DRAW);
      state.surfelCount = count;
      updateMeta(cloud);
      resetView(false);
      status.textContent = `${cloud.name}: downsampled surfel mesh loaded. Drag to orbit, scroll to zoom.`;
    } catch (error) {
      status.textContent = `Could not load ${cloud.name}.`;
      console.error(error);
    }
  }

  function updateMeta(cloud) {
    const extent = cloud.bounds.extent;
    metaPoints.textContent = formatCount(cloud.surfels);
    metaSource.textContent = formatCount(cloud.sourcePoints);
    metaSize.textContent = `${extent[0].toFixed(1)} x ${extent[1].toFixed(1)} x ${extent[2].toFixed(1)} m`;
  }

  function resetView(announce = true) {
    state.yaw = -0.72;
    state.pitch = 0.82;
    state.distance = 3.1;
    if (announce && state.currentCloud) {
      status.textContent = `${state.currentCloud.name}: view reset.`;
    }
  }

  function draw(time) {
    resizeCanvas();
    if (autoRotateInput.checked && !state.dragging) {
      state.yaw += 0.00018 * Math.min(32, time ? 16.7 : 0);
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    if (state.currentCloud && state.surfelCount > 0) {
      const aspect = canvas.width / Math.max(1, canvas.height);
      const projection = perspective(Math.PI / 4.3, aspect, 0.01, 100);
      const eye = orbitEye(state.yaw, state.pitch, state.distance);
      const cameraAxes = cameraBasis(eye);
      const view = lookAt(eye, [0, 0, 0], [0, 1, 0]);
      const extent = state.currentCloud.bounds.extent;
      const maxExtent = Math.max(extent[0], extent[1], extent[2], 1);
      const scale = 1.78 / maxExtent;

      gl.useProgram(program);
      gl.uniformMatrix4fv(locations.projection, false, projection);
      gl.uniformMatrix4fv(locations.view, false, view);
      gl.uniform3fv(locations.modelCenter, state.currentCloud.bounds.center);
      gl.uniform3fv(locations.cameraRight, cameraAxes.right);
      gl.uniform3fv(locations.cameraUp, cameraAxes.up);
      gl.uniform1f(locations.scale, scale);
      gl.uniform1f(locations.surfelScale, Number(pointSizeInput.value));

      gl.bindBuffer(gl.ARRAY_BUFFER, state.cornerBuffer);
      gl.enableVertexAttribArray(locations.corner);
      gl.vertexAttribPointer(locations.corner, 2, gl.FLOAT, false, 0, 0);
      instancing.vertexAttribDivisorANGLE(locations.corner, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, state.surfelBuffer);
      gl.enableVertexAttribArray(locations.center);
      gl.vertexAttribPointer(locations.center, 3, gl.FLOAT, false, 20, 0);
      instancing.vertexAttribDivisorANGLE(locations.center, 1);
      gl.enableVertexAttribArray(locations.color);
      gl.vertexAttribPointer(locations.color, 4, gl.UNSIGNED_BYTE, true, 20, 12);
      instancing.vertexAttribDivisorANGLE(locations.color, 1);
      gl.enableVertexAttribArray(locations.radius);
      gl.vertexAttribPointer(locations.radius, 1, gl.FLOAT, false, 20, 16);
      instancing.vertexAttribDivisorANGLE(locations.radius, 1);

      instancing.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, state.surfelCount);
    }

    requestAnimationFrame(draw);
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * state.dpr));
    const height = Math.max(1, Math.round(rect.height * state.dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  function createProgram(context, vertex, fragment) {
    const vertexShader = createShader(context, context.VERTEX_SHADER, vertex);
    const fragmentShader = createShader(context, context.FRAGMENT_SHADER, fragment);
    const shaderProgram = context.createProgram();
    context.attachShader(shaderProgram, vertexShader);
    context.attachShader(shaderProgram, fragmentShader);
    context.linkProgram(shaderProgram);
    if (!context.getProgramParameter(shaderProgram, context.LINK_STATUS)) {
      throw new Error(context.getProgramInfoLog(shaderProgram));
    }
    return shaderProgram;
  }

  function createShader(context, type, source) {
    const shader = context.createShader(type);
    context.shaderSource(shader, source);
    context.compileShader(shader);
    if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) {
      throw new Error(context.getShaderInfoLog(shader));
    }
    return shader;
  }

  function perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, (2 * far * near) * nf, 0,
    ]);
  }

  function lookAt(eye, center, up) {
    const z = normalize(subtract(eye, center));
    const x = normalize(cross(up, z));
    const y = cross(z, x);

    return new Float32Array([
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
    ]);
  }

  function orbitEye(yaw, pitch, distance) {
    const cp = Math.cos(pitch);
    return [
      distance * Math.sin(yaw) * cp,
      distance * Math.sin(pitch),
      distance * Math.cos(yaw) * cp,
    ];
  }

  function cameraBasis(eye) {
    const z = normalize(subtract(eye, [0, 0, 0]));
    const right = normalize(cross([0, 1, 0], z));
    const up = cross(z, right);
    return { right, up };
  }

  function subtract(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }

  function cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function normalize(vector) {
    const length = Math.hypot(vector[0], vector[1], vector[2]) || 1;
    return [vector[0] / length, vector[1] / length, vector[2] / length];
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function formatCount(value) {
    return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
  }
})();
