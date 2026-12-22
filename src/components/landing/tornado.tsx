"use client";

import { useEffect, useRef } from "react";

// The home page hero's tornado: Originkit's Tornado, Variant 2 (copied through
// the owner's Originkit account), redrawn so the graphics chip does the work.
//
// Originkit's version laid out 100,000 points in JavaScript for every frame and
// needed three.js (133 KB) to draw them, which kept a phone busy for seconds.
// Here a point's place, sway and flicker are worked out by the chip from the
// time alone. JavaScript only moves the ten comets and the dots they strike.
// The shape, the colours and the timing are Originkit's, number for number.
//
// Nothing is drawn while the hero is out of view or the page is being
// scrolled, and at most 30 frames a second.

/* ------------------------------------------------------------ the numbers */

const TAU = Math.PI * 2;

// The form, in world units: ten high, pinched in the middle.
const HEIGHT = 10;
const FLOOR = 1150 / 60;
const WAIST = 53 / 60;
const CROWN = 380 / 60;
const TURN = 3 * TAU;
const FLOW_SPEED = 0.1;
// How far a strand sways off its path, as a share of the radius there.
const WOBBLE = 0.008;

const STRANDS = 240;
const STRAND_POINTS = 400;
const DOT_SIZE = 0.02;

// The camera: framed for the form's height at BASE_FOV, then opened to FOV.
const BASE_FOV = 67;
const FOV = 59;
const EYE = [3.4, -0.6, 10];

const COMETS = 10;
const COMET_COLOR = "#F9731A";
const COMET_SPEED = 0.09;
const COMET_GLOW = 0.6;
const COMET_TAIL = 19;
const COMET_DELAY = 8;
const COMET_HEAD = 0.35;
// The stretch of a strand a comet runs, and how much of either end it fades over.
const RUN_LOW = 0.03;
const RUN_HIGH = 0.95;
const RUN_FADE = 0.1;

// A comet striking a dot: how close counts, the shove the comet gets back, how
// brightly the dot flashes, and how long it stays gone.
const HIT_FORCE = 0.6;
const HIT_RADIUS = 0.8;
const HIT_BOOST = 1.6;
const HIT_BOOST_TIME = 0.4;
const HIT_FLASH = 6;
const HIT_FADE = 0.6;
const HIT_POP = 1.3;
const HIT_RESPAWN = 8;

// The ripple from a strike: every dot near it is pushed, then sprung back.
const RIPPLE_RADIUS = 2;
const RIPPLE_STRENGTH = 0.5;
const RIPPLE_SPRING = 50;
const RIPPLE_DAMPING = 9;
const SCALE_SPRING = 65;
const SCALE_DAMPING = 11;
const SCALE_PEAK = 1.8;

// The ring that runs out from a strike and moves the strands.
const MAX_WAVES = 16;
const WAVE_LIFE = 2.5;

const FRAME_MS = 1000 / 31;
const SCROLL_REST_MS = 120;

/* ------------------------------------------------------------ the shape */

const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b);

/** Fades each layer in: quick off the mark, long tail. */
function ramp(now: number, from: number, to: number) {
  const t = clamp((now - from) / (to - from), 0, 1);
  return 1 - (1 - t) ** 3;
}

/**
 * A smooth curve through a set of points that never overshoots (monotone
 * cubic, Fritsch-Carlson): an ordinary one bulges either side of the waist,
 * and the strands cross each other there.
 */
function monotone(points: [number, number][]) {
  const n = points.length;
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) slope[i] = (points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]);
  const m: number[] = [slope[0]];
  for (let i = 1; i < n - 1; i++) m[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  m[n - 1] = slope[n - 2];
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slope[i]) < 1e-12) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / slope[i];
    const b = m[i + 1] / slope[i];
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      m[i] = k * a * slope[i];
      m[i + 1] = k * b * slope[i];
    }
  }
  return (x: number) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (i < n - 2 && points[i + 1][0] < x) i++;
    const h = points[i + 1][0] - points[i][0];
    const t = (x - points[i][0]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * points[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * points[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

// How far out a strand is, how high and how far round, against the distance
// along it (0 at the floor, 1 at the crown).
const radiusAt = monotone([
  [0, FLOOR],
  [0.12, FLOOR * 0.667],
  [0.25, FLOOR * 0.3],
  [0.38, FLOOR * 0.08],
  [0.5, WAIST],
  [0.65, CROWN * 0.2],
  [0.8, CROWN * 0.44],
  [1, CROWN],
]);
const heightAt = monotone([
  [0, 0],
  [0.1, 0.2],
  [0.2, 0.8],
  [0.35, 2],
  [0.5, HEIGHT * 0.38],
  [0.75, HEIGHT * 0.7],
  [1, HEIGHT],
]);
const angleAt = monotone([
  [0, 0],
  [0.15, 0.15 * TURN],
  [0.25, 0.25 * TURN],
  [0.45, 0.55 * TURN],
  [0.6, 0.7 * TURN],
  [0.8, 0.88 * TURN],
  [1, TURN],
]);

/* ------------------------------------------------------------ the shaders */

// Where a point is: the same sum as `place` below, for the strands and the dots.
const PLACE = `
uniform mat4 uView;
uniform float uFlow, uTime;
vec3 place(vec4 curve, float lane, float speed, float phase) {
  float a = curve.z + lane + uFlow * speed;
  float r = curve.x * (1.0 + sin(curve.w * 25.0 + phase + uTime * 0.3) * ${WOBBLE});
  return vec3(cos(a) * r, curve.y, sin(a) * r);
}`;

const STRAND_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec4 aCurve;
layout(location=1) in vec4 aStrand;
uniform vec3 uColor;
uniform float uFade;
uniform int uWaves;
uniform vec4 uWave[${MAX_WAVES}];
uniform float uWaveAge[${MAX_WAVES}];
out vec4 vColor;
${PLACE}
void main() {
  vec3 p = place(aCurve, aStrand.x, aStrand.y, aStrand.w);
  vec3 push = vec3(0.0);
  for (int i = 0; i < uWaves; i++) {
    vec3 away = p - uWave[i].xyz;
    float d = length(away);
    float front = abs(d - 5.0 * uWaveAge[i]) / 1.2;
    if (d < 0.001 || d > 3.0 || front > 1.0) continue;
    push += away / d * (${RIPPLE_STRENGTH * 0.04} * uWave[i].w * cos(front * ${Math.PI / 2}) * exp(-uWaveAge[i] / 0.8) / max(d, 0.3));
  }
  float s = aCurve.w;
  float edge = clamp(min(s, 1.0 - s) / 0.15, 0.0, 1.0);
  float tip = clamp((uFade - s) / 0.15, 0.0, 1.0);
  float alpha = 0.25 * (0.9 + 0.1 * sin(uTime * 0.18 + aStrand.z)) * min(uFade * 3.0, 1.0);
  vColor = vec4(uColor * edge * edge * 0.9 * tip * tip * alpha, 0.5);
  gl_Position = uView * vec4(p + push, 1.0);
}`;

const DOT_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec4 aCurve;
layout(location=1) in vec3 aStrand;
layout(location=2) in vec3 aLight;
layout(location=3) in vec4 aPushed;
layout(location=4) in float aFlash;
uniform float uFade;
out vec4 vColor;
${PLACE}
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) - 0.5;
  // Mostly dim with short bright moments, so it twinkles rather than throbs.
  float beat = 0.08 + 0.92 * pow(max(0.0, sin(uTime * aLight.y + aLight.x)), 2.5);
  vColor = vec4(vec3(aLight.z * beat * 4.2 * uFade * aFlash), 0.9 * uFade);
  vec3 p = place(aCurve, aStrand.x, aStrand.y, aStrand.z) + aPushed.xyz;
  gl_Position = uView * vec4(p + vec3(corner * ${DOT_SIZE} * aPushed.w, 0.0), 1.0);
}`;

const TAIL_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aColor;
uniform mat4 uView;
out vec4 vColor;
void main() {
  vColor = vec4(aColor, 0.9);
  gl_Position = uView * vec4(aPosition, 1.0);
}`;

const HEAD_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec4 aHead;
layout(location=1) in float aOpacity;
uniform mat4 uView;
uniform vec2 uLens;
uniform vec3 uColor;
out vec4 vColor;
out vec2 vAt;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vAt = corner;
  vColor = vec4(uColor * 1.2, aOpacity);
  gl_Position = uView * vec4(aHead.xyz, 1.0);
  gl_Position.xy += (corner - 0.5) * aHead.w * uLens;
}`;

const FRAGMENT = (glow: boolean) => `#version 300 es
precision highp float;
in vec4 vColor;
${glow ? "in vec2 vAt; uniform sampler2D uGlow;" : ""}
out vec4 color;
void main() {
  vec4 c = vColor${glow ? " * texture(uGlow, vAt)" : ""};
  vec3 t = c.rgb * 1.25;
  t = clamp(t / (1.0 + t), 0.0, 1.0);
  color = vec4(mix(pow(t, vec3(0.41666)) * 1.055 - 0.055, t * 12.92, vec3(lessThanEqual(t, vec3(0.0031308)))), c.a);
}`;

/* ------------------------------------------------------------ drawing */

type RGB = [number, number, number];
/** "#rrggbb" to 0..1, as written. */
const hex = (c: string): RGB => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as RGB;
/** The same as light, which is what the shaders add up. */
const linear = (c: string): RGB => hex(c).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as RGB;

/** The camera, as one matrix (columns first), with the lens's two scales. */
function camera(aspect: number) {
  const unit = (v: number[]) => v.map((x) => x / Math.hypot(...v));
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = unit(EYE);
  const x = unit(cross([0, 1, 0], z));
  const y = cross(z, x);
  const far = HEIGHT / 2 / Math.tan((BASE_FOV * Math.PI) / 360);
  const eye = [z[0] * far, HEIGHT / 2 + z[1] * far, z[2] * far];
  const fy = 1 / Math.tan((FOV * Math.PI) / 360);
  const fx = fy / aspect;
  const [n, f] = [0.1, 500];
  const a = (f + n) / (n - f);
  const b = (2 * f * n) / (n - f);
  const view = new Float32Array(16);
  for (let i = 0; i < 3; i++) view.set([fx * x[i], fy * y[i], a * z[i], -z[i]], i * 4);
  view.set([-fx * dot(x, eye), -fy * dot(y, eye), -a * dot(z, eye) + b, dot(z, eye)], 12);
  return { view, lens: [fx, fy] as const };
}

type Comet = {
  strand: number;
  speed: number;
  base: number;
  boost: number;
  boostMul: number;
  bright: number;
  racing: boolean;
  s: number;
  idle: number;
  idleFor: number;
};

function createTornado(canvas: HTMLCanvasElement, box: HTMLElement, background: string, lineColor: string, dotTotal: number) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, depth: false, powerPreference: "high-performance" });
  if (!gl) return null;

  /* ---------------------------------- what there is */
  // lane, speed, pulse, sway phase
  const strands = new Float32Array(STRANDS * 4);
  for (let i = 0; i < STRANDS; i++) strands.set([(i / STRANDS) * TAU, 0.95 + Math.random() * 0.1, Math.random() * TAU, Math.random() * TAU], i * 4);

  const strandCurve = new Float32Array(STRAND_POINTS * 4);
  for (let i = 0; i < STRAND_POINTS; i++) {
    const s = i / (STRAND_POINTS - 1);
    strandCurve.set([radiusAt(s), heightAt(s), angleAt(s), s], i * 4);
  }

  // Half the dots crowd the middle, the rest spread over nearly all of it.
  // From the floor up, so the ones near a strike are found without a search of all.
  const along = Array.from({ length: dotTotal }, () => (Math.random() < 0.5 ? 0.2 + Math.random() * 0.4 : 0.05 + Math.random() * 0.9)).sort((a, b) => a - b);
  const DOT = 10; // radius, height, angle, s | lane, speed, phase | pulse, flicker, bright
  const dots = new Float32Array(dotTotal * DOT);
  along.forEach((s, i) => {
    const on = Math.floor(Math.random() * STRANDS) * 4;
    dots.set(
      [radiusAt(s), heightAt(s), angleAt(s), s, strands[on], strands[on + 1], strands[on + 3], Math.random() * TAU, 0.15 + Math.random() * 4.5, 0.04 + Math.random() ** 1.5 * 0.96],
      i * DOT,
    );
  });

  // What a strike changes, for the dots it has touched: pushed x y z, size, light.
  const PUSH = 5;
  const pushed = new Float32Array(dotTotal * PUSH);
  for (let i = 0; i < dotTotal; i++) pushed.set([0, 0, 0, 1, 1], i * PUSH);
  const shift = new Float32Array(dotTotal * 3);
  const speed = new Float32Array(dotTotal * 3);
  const scale = new Float32Array(dotTotal).fill(1);
  const scaleSpeed = new Float32Array(dotTotal);
  const hitAt = new Float32Array(dotTotal);
  const awake = new Uint8Array(dotTotal);
  let moving: number[] = [];
  const wake = (i: number) => {
    if (awake[i]) return;
    awake[i] = 1;
    moving.push(i);
  };
  // Where a dot is, worked out at most once a frame, and only for those near a comet.
  const home = new Float32Array(dotTotal * 3);
  const homeFrame = new Uint32Array(dotTotal);
  let frameNo = 0;

  const waves: { x: number; y: number; z: number; at: number }[] = [];
  const waveData = new Float32Array(MAX_WAVES * 4);
  const waveAges = new Float32Array(MAX_WAVES);

  const comets: Comet[] = Array.from({ length: COMETS }, (_, i) => ({
    strand: 0,
    speed: 0,
    base: 0,
    boost: 0,
    boostMul: 1,
    bright: 0.7 + Math.random() * 0.3,
    racing: false,
    s: 0,
    idle: 0,
    idleFor: 0.4 + (i / COMETS) * COMET_DELAY,
  }));
  const tails = new Float32Array(COMETS * COMET_TAIL * 6); // x y z, r g b
  const heads = new Float32Array(COMETS * 5); // x y z, size, opacity
  const cometLight = linear(COMET_COLOR);

  /* ---------------------------------- on the graphics chip */
  let draw: ((t: number, flow: number) => void) | null = null;
  let resize = () => {};

  function setUp(gl: WebGL2RenderingContext) {
    const program = (vertex: string, fragment: string) => {
      const p = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(p, shader);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? "tornado shader");
      const at = (name: string) => gl.getUniformLocation(p, name);
      return { p, at };
    };
    /** A buffer whose numbers feed the attributes `parts` (location, size), once per point or per `each`. */
    const buffer = (data: Float32Array, parts: [number, number][], each = 0, usage: number = gl.STATIC_DRAW) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      const stride = parts.reduce((n, [, size]) => n + size, 0) * 4;
      let offset = 0;
      for (const [location, size] of parts) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
        gl.vertexAttribDivisor(location, each);
        offset += size * 4;
      }
      return b;
    };
    const layout = <T,>(fill: () => T) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      return { vao, buffers: fill() };
    };

    const plain = FRAGMENT(false);
    const strandArt = program(STRAND_VERTEX, plain);
    const dotArt = program(DOT_VERTEX, plain);
    const tailArt = program(TAIL_VERTEX, plain);
    const headArt = program(HEAD_VERTEX, FRAGMENT(true));

    const strandSet = layout(() => [buffer(strandCurve, [[0, 4]]), buffer(strands, [[1, 4]], 1)]);
    const dotSet = layout(() => [buffer(dots, [[0, 4], [1, 3], [2, 3]], 1), buffer(pushed, [[3, 4], [4, 1]], 1, gl.DYNAMIC_DRAW)]);
    const tailSet = layout(() => [buffer(tails, [[0, 3], [1, 3]], 0, gl.DYNAMIC_DRAW)]);
    const headSet = layout(() => [buffer(heads, [[0, 4], [1, 1]], 1, gl.DYNAMIC_DRAW)]);
    gl.bindVertexArray(null);
    const refill = (b: WebGLBuffer | null, data: Float32Array) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    };

    // A comet's head: a soft round glow.
    const art = document.createElement("canvas");
    art.width = art.height = 32;
    const pen = art.getContext("2d");
    if (pen) {
      const g = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, "rgba(255,255,255,0.9)");
      g.addColorStop(0.3, "rgba(255,120,255,0.4)");
      g.addColorStop(0.7, "rgba(200,50,200,0.08)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      pen.fillStyle = g;
      pen.fillRect(0, 0, 32, 32);
    }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Everything is light added onto the background.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    const [r, g, b] = hex(background);
    gl.clearColor(r, g, b, 1);

    gl.useProgram(strandArt.p);
    gl.uniform3fv(strandArt.at("uColor"), linear(lineColor));
    gl.useProgram(headArt.p);
    gl.uniform3fv(headArt.at("uColor"), cometLight);

    resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = box.clientWidth || 1;
      const h = box.clientHeight || 1;
      canvas.width = Math.floor(w * ratio);
      canvas.height = Math.floor(h * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const { view, lens } = camera(w / h);
      for (const a of [strandArt, dotArt, tailArt, headArt]) {
        gl.useProgram(a.p);
        gl.uniformMatrix4fv(a.at("uView"), false, view);
      }
      gl.uniform2f(headArt.at("uLens"), lens[0], lens[1]);
    };
    resize();

    const s = { flow: strandArt.at("uFlow"), time: strandArt.at("uTime"), fade: strandArt.at("uFade"), waves: strandArt.at("uWaves"), wave: strandArt.at("uWave"), age: strandArt.at("uWaveAge") };
    const d = { flow: dotArt.at("uFlow"), time: dotArt.at("uTime"), fade: dotArt.at("uFade") };
    let hadMoving = false;

    draw = (t, flow) => {
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(strandArt.p);
      gl.uniform1f(s.flow, flow);
      gl.uniform1f(s.time, t);
      gl.uniform1f(s.fade, ramp(t, 0, 2));
      waves.forEach((w, i) => {
        waveData.set([w.x, w.y, w.z, HIT_FORCE], i * 4);
        waveAges[i] = t - w.at;
      });
      gl.uniform1i(s.waves, waves.length);
      gl.uniform4fv(s.wave, waveData);
      gl.uniform1fv(s.age, waveAges);
      gl.bindVertexArray(strandSet.vao);
      gl.drawArraysInstanced(gl.LINE_STRIP, 0, STRAND_POINTS, STRANDS);

      const dotFade = ramp(t, 1.2, 3);
      if (dotFade > 0) {
        gl.useProgram(dotArt.p);
        gl.uniform1f(d.flow, flow);
        gl.uniform1f(d.time, t);
        gl.uniform1f(d.fade, dotFade);
        gl.bindVertexArray(dotSet.vao);
        // Once more after the last has settled, so it's put back exactly.
        if (moving.length || hadMoving) refill(dotSet.buffers[1], pushed);
        hadMoving = moving.length > 0;
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, dotTotal);
      }

      if (comets.some((c) => c.racing)) {
        gl.useProgram(tailArt.p);
        gl.bindVertexArray(tailSet.vao);
        refill(tailSet.buffers[0], tails);
        comets.forEach((c, i) => c.racing && gl.drawArrays(gl.LINE_STRIP, i * COMET_TAIL, COMET_TAIL));
        gl.useProgram(headArt.p);
        gl.bindVertexArray(headSet.vao);
        refill(headSet.buffers[0], heads);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, COMETS);
      }
    };
  }

  /* ---------------------------------- the comets, and what they strike */
  let flow = 0;

  /** Where a point is: the same sum as PLACE, for a comet and the dots near it. */
  function place(out: Float32Array, at: number, radius: number, height: number, angle: number, s: number, lane: number, pace: number, phase: number, t: number) {
    const a = angle + lane + flow * pace;
    const r = radius * (1 + Math.sin(s * 25 + phase + t * 0.3) * WOBBLE);
    out[at] = Math.cos(a) * r;
    out[at + 1] = height;
    out[at + 2] = Math.sin(a) * r;
  }

  function drive(c: Comet, i: number, dt: number, t: number) {
    const fade = ramp(t, 3, 5);
    if (!c.racing) {
      if (fade < 0.3) return;
      c.idle += dt;
      if (c.idle <= c.idleFor) return;
      Object.assign(c, { racing: true, s: RUN_LOW, base: COMET_SPEED * (0.7 + Math.random() * 0.6), boost: 0, boostMul: 1, strand: Math.floor(Math.random() * STRANDS) * 4 });
      c.speed = c.base;
      return;
    }
    if (c.boost > 0) {
      c.boost = Math.max(0, c.boost - dt);
      c.boostMul = 1 + (HIT_BOOST - 1) * (c.boost / HIT_BOOST_TIME);
      c.speed = c.base * c.boostMul;
    }
    c.s += dt * c.speed;
    if (c.s > RUN_HIGH) {
      c.racing = false;
      c.idle = 0;
      c.idleFor = COMET_DELAY * (0.6 + Math.random() * 0.8);
      tails.fill(0, i * COMET_TAIL * 6, (i + 1) * COMET_TAIL * 6);
      heads[i * 5 + 4] = 0;
      return;
    }
    const ends = clamp((c.s - RUN_LOW) / RUN_FADE, 0, 1) * clamp((RUN_HIGH - c.s) / RUN_FADE, 0, 1);
    for (let k = 0; k < COMET_TAIL; k++) {
      const s = clamp(c.s - k * 0.005, 0.005, 0.995);
      const at = (i * COMET_TAIL + k) * 6;
      place(tails, at, radiusAt(s), heightAt(s), angleAt(s), s, strands[c.strand], strands[c.strand + 1], strands[c.strand + 3], t);
      // The first few run hotter, which gives the head its core.
      const v = c.bright * COMET_GLOW * (1 - k / COMET_TAIL) ** 2 * ends * fade * (k < 3 ? 1.3 : 1);
      tails[at + 3] = cometLight[0] * v;
      tails[at + 4] = cometLight[1] * v;
      tails[at + 5] = cometLight[2] * v;
    }
    const swell = c.boost > 0 ? 1 + (c.boostMul - 1) * 0.8 : 1;
    const at = i * COMET_TAIL * 6;
    heads.set([tails[at], tails[at + 1], tails[at + 2], COMET_HEAD * swell, ends * 0.35 * fade * swell], i * 5);
  }

  /** Calls `found` for the dots within `reach` of a point, every `step`th. */
  function near(x: number, y: number, z: number, reach: number, step: number, t: number, found: (i: number, dx: number, dy: number, dz: number, sq: number) => void) {
    // The first dot high enough (they're in order from the floor up).
    let low = 0;
    let high = dotTotal;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (dots[mid * DOT + 1] < y - reach) low = mid + 1;
      else high = mid;
    }
    const out = Math.hypot(x, z);
    for (let i = Math.ceil(low / step) * step; i < dotTotal; i += step) {
      const at = i * DOT;
      if (dots[at + 1] > y + reach) break;
      // Too far in or out to be near, whichever way round it is (and a little for its sway).
      if (Math.abs(dots[at] - out) > reach + dots[at] * WOBBLE) continue;
      if (homeFrame[i] !== frameNo) {
        homeFrame[i] = frameNo;
        place(home, i * 3, dots[at], dots[at + 1], dots[at + 2], dots[at + 3], dots[at + 4], dots[at + 5], dots[at + 6], t);
      }
      const dx = home[i * 3] - x;
      const dy = home[i * 3 + 1] - y;
      const dz = home[i * 3 + 2] - z;
      const sq = dx * dx + dy * dy + dz * dz;
      if (sq < reach * reach) found(i, dx, dy, dz, sq);
    }
  }

  /** A dot is struck: it flashes and goes, a ring runs out, and the dots around it are pushed. */
  function strike(i: number, t: number) {
    hitAt[i] = 0.001;
    scale[i] = 1 + (HIT_POP - 1) * HIT_FORCE;
    wake(i);
    const [x, y, z] = [home[i * 3], home[i * 3 + 1], home[i * 3 + 2]];
    if (waves.length === MAX_WAVES) waves.shift();
    waves.push({ x, y, z, at: t });
    near(x, y, z, RIPPLE_RADIUS, 1, t, (j, dx, dy, dz, sq) => {
      if (sq < 1e-4) return;
      const d = Math.sqrt(sq);
      const f = 1 - d / RIPPLE_RADIUS;
      const push = (RIPPLE_STRENGTH * HIT_FORCE * f * f) / Math.max(d, 0.1);
      speed[j * 3] += dx * push;
      speed[j * 3 + 1] += dy * push;
      speed[j * 3 + 2] += dz * push;
      const swell = 1 + (SCALE_PEAK - 1) * HIT_FORCE * f * f;
      if (swell > scale[j]) {
        scale[j] = swell;
        scaleSpeed[j] = 0;
      }
      wake(j);
    });
  }

  /** The dots a strike has touched: each on its own spring, back to its place. */
  function settle(dt: number) {
    moving = moving.filter((i) => {
      let far = 0;
      for (let k = i * 3; k < i * 3 + 3; k++) {
        speed[k] += (-RIPPLE_SPRING * shift[k] - RIPPLE_DAMPING * speed[k]) * dt;
        shift[k] += speed[k] * dt;
        far = Math.max(far, Math.abs(shift[k]), Math.abs(speed[k]));
      }
      scaleSpeed[i] += (-SCALE_SPRING * (scale[i] - 1) - SCALE_DAMPING * scaleSpeed[i]) * dt;
      scale[i] += scaleSpeed[i] * dt;
      far = Math.max(far, Math.abs(scale[i] - 1), Math.abs(scaleSpeed[i]));

      let alive = 1;
      let flash = 0;
      if (hitAt[i] > 0) {
        hitAt[i] += dt;
        const k = hitAt[i] / HIT_FADE;
        alive = k < 1 ? (1 + (HIT_POP - 1) * (1 - k)) * (1 - k * k) : 0;
        flash = k < 1 ? HIT_FLASH * (1 - k * k) ** 2 : 0;
        if (hitAt[i] > HIT_RESPAWN) {
          hitAt[i] = 0;
          alive = 1;
        }
      }
      const still = far < 1e-3 && hitAt[i] === 0;
      if (still) {
        shift.fill(0, i * 3, i * 3 + 3);
        speed.fill(0, i * 3, i * 3 + 3);
        scale[i] = 1;
        scaleSpeed[i] = 0;
        awake[i] = 0;
      }
      const at = i * PUSH;
      pushed[at] = shift[i * 3];
      pushed[at + 1] = shift[i * 3 + 1];
      pushed[at + 2] = shift[i * 3 + 2];
      pushed[at + 3] = scale[i] * alive;
      pushed[at + 4] = (scale[i] > 1.02 ? 1 + (scale[i] - 1) * 0.5 : 1) * (1 + flash) * alive;
      return !still;
    });
  }

  /* ---------------------------------- the loop */
  let frame = 0;
  let last = 0;
  let time = 0; // seconds of it actually seen: the entrance plays when it first is
  let scrolledAt = -Infinity;

  function step(now: number) {
    frame = requestAnimationFrame(step);
    // While the page is being scrolled, the scroll has the whole processor.
    if (now - scrolledAt < SCROLL_REST_MS) {
      last = now;
      return;
    }
    if (now - last < FRAME_MS) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += dt;
    flow += dt * FLOW_SPEED;
    frameNo++;
    while (waves.length && time - waves[0].at > WAVE_LIFE) waves.shift();
    if (moving.length) settle(dt);
    comets.forEach((c, i) => drive(c, i, dt, time));
    draw?.(time, flow);
    comets.forEach((c, i) => {
      if (!c.racing) return;
      const at = i * COMET_TAIL * 6;
      if (!tails[at] && !tails[at + 1] && !tails[at + 2]) return;
      // Every third dot: the dots are a cloud, not a wall.
      near(tails[at], tails[at + 1], tails[at + 2], HIT_RADIUS, 3, time, (dot) => {
        if (hitAt[dot]) return;
        strike(dot, time);
        c.boost = HIT_BOOST_TIME;
        c.boostMul = 1 + (HIT_BOOST - 1) * HIT_FORCE;
        c.speed = c.base * c.boostMul;
      });
    });
  }

  let onScreen = false;
  const run = () => {
    cancelAnimationFrame(frame);
    if (!onScreen || !draw) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };

  setUp(gl);
  const sizes = new ResizeObserver(() => resize());
  sizes.observe(box);
  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    run();
  });
  visibility.observe(box);
  const onScroll = () => {
    scrolledAt = performance.now();
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  // A phone can take the graphics chip back while the page is in the background.
  const onLost = (e: Event) => {
    e.preventDefault();
    draw = null;
    resize = () => {};
    cancelAnimationFrame(frame);
  };
  const onRestored = () => {
    setUp(gl);
    run();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    visibility.disconnect();
    window.removeEventListener("scroll", onScroll);
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    // Freed at once: browsers cap how many can be open.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
}

/** Fills its parent. With reduced motion, or where the graphics chip can't be used, only the background shows. */
export default function Tornado({ background, lineColor, dots }: { background: string; lineColor: string; dots: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop: (() => void) | null = null;
    const start = () => {
      stop?.();
      stop = null;
      el.replaceChildren();
      if (reduced.matches) return;
      // A canvas of its own each time: one that has been freed can't be used again.
      const canvas = document.createElement("canvas");
      canvas.style.cssText = "display:block;width:100%;height:100%";
      el.append(canvas);
      try {
        stop = createTornado(canvas, el, background, lineColor, dots);
      } catch (err) {
        console.warn("The hero's tornado couldn't start:", err);
      }
      if (!stop) canvas.remove();
    };
    start();
    reduced.addEventListener("change", start);
    return () => {
      reduced.removeEventListener("change", start);
      stop?.();
      el.replaceChildren();
    };
  }, [background, lineColor, dots]);
  return <div ref={box} className="relative h-full w-full overflow-hidden" style={{ background }} />;
}
