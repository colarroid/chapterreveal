"use client";

import { memo, useEffect, useRef, useState } from "react";

// Ember's smoke (Design → Song Lyrics → Theme → Ember), after a lyric video:
// dark blue smoke (red in the video; blue chosen 2026-12-11) streaming on a steady wind, curling as it goes, smoke rings
// forming, twisting and breaking up as they rise, a brighter blue low on the
// screen. Drawn by the graphics card (WebGL) from layered noise, at a small
// size and scaled up: smoke is soft, so nothing is lost, and a church
// projector computer draws it easily (24 frames a second, paused when
// the window is hidden). Drawn on the projector only (SlideView `projector`).
// `front`: a thin layer of wisps, not used now (it doubled the cost). Without WebGL it
// draws nothing and the CSS smoke stands in (onFail).

const VERT = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `
precision mediump float;
uniform float t;
uniform vec2 res;
uniform float front;
uniform vec3 tint;
uniform vec3 glow;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / res;
  float aspect = res.x / res.y;
  // Large, soft smoke: few big curls, not a fine marble.
  vec2 p = uv * vec2(aspect, 1.0) * 1.35;
  // The wind: the smoke streams left to right, rising a little, gusting.
  float gust = 0.6 + 0.4 * sin(t * 0.13);
  vec2 wind = vec2(t * 0.11 * gust, -t * 0.03);
  // Smoke curls: the noise warped by itself, twice, moving with the wind.
  vec2 q = vec2(fbm(p - wind), fbm(p + vec2(5.2, 1.3) - wind * 0.7));
  vec2 r = vec2(fbm(p + 3.0 * q + vec2(1.7, 9.2) - wind * 1.4), fbm(p + 3.0 * q + vec2(8.3, 2.8)));
  float f = fbm(p + 3.2 * r);
  // Thickest in a band that wanders across the screen, and low down.
  float band = smoothstep(0.0, 0.7, 1.0 - abs(uv.y - 0.32 - 0.22 * sin(t * 0.05 + uv.x * 1.6)) * 1.5);
  float density = smoothstep(0.42, 1.0, f) * (0.35 + 0.65 * band);

  if (front > 0.5) {
    // Only the brightest wisps, thin, over the words.
    float a = smoothstep(0.62, 1.0, f) * band * 0.32;
    gl_FragColor = vec4(tint * a, a);
    return;
  }

  // Smoke rings, rising and widening, their edges torn by the same noise.
  float rings = 0.0;
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float life = fract(t * 0.04 + fk * 0.33);
    vec2 c = vec2(0.18 + 0.32 * fk + 0.06 * sin(t * 0.2 + fk * 2.0) + life * 0.12, -0.15 + life * 1.3);
    vec2 d = (uv - c) * vec2(aspect, 1.0);
    // Torn by single noise lookups, not the full smoke (it's most of the cost otherwise).
    d += (vec2(noise(uv * 9.0 + t * 0.4 + fk), noise(uv * 9.0 - t * 0.4 - fk)) - 0.5) * (0.06 + 0.12 * life);
    float rad = 0.07 + 0.13 * life;
    float edge = exp(-pow((length(d) - rad) / (0.016 + 0.035 * life), 2.0));
    rings += edge * smoothstep(0.0, 0.12, life) * (1.0 - life) * (0.45 + 0.55 * noise(d * 14.0 + t * 0.5));
  }

  // Laid over the church's background, whatever it is: light only, see-through,
  // in the theme's colour (from the background): a glowing haze low and in the
  // middle, a slow sweep, the smoke and its rings.
  vec2 h = (uv - vec2(0.5 + 0.08 * sin(t * 0.07), 0.18)) * vec2(aspect * 0.55, 1.0);
  float haze = exp(-dot(h, h) * 2.2);
  float sweep = exp(-pow((uv.x - uv.y * 0.45 - (fract(t * 0.035) * 2.2 - 0.6)) * 3.2, 2.0));
  vec3 light = glow * haze * 0.3 + tint * (sweep * 0.12 * (0.4 + 0.6 * band) + density * (0.15 + 0.24 * haze) + rings * 0.36);
  float a = clamp(max(light.r, max(light.g, light.b)), 0.0, 1.0);
  gl_FragColor = vec4(light, a);
}`;

/** Its size: small, and scaled up to the screen. The wisps over the words smaller still. */
const SIZE = { back: [384, 216], front: [256, 144] } as const;
/** 24 a second: smoke drifts slowly, and the projector often shares a computer with the console. */
const FRAME_MS = 1000 / 24;

/** The smoke's colour and its glow's, 0 to 1 (emberColors). */
export type Rgb = [number, number, number];

export const EmberSmokeGL = memo(function EmberSmokeGL({ front = false, tint, glow, onFail }: { front?: boolean; tint: Rgb; glow: Rgb; onFail?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { alpha: true, antialias: false, depth: false, powerPreference: "low-power" });
    const fail = () => {
      setFailed(true);
      onFail?.();
    };
    if (!canvas || !gl) return fail();
    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = shader(gl.VERTEX_SHADER, VERT);
    const fs = shader(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) return fail();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return fail();
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const uT = gl.getUniformLocation(prog, "t");
    gl.uniform2f(gl.getUniformLocation(prog, "res"), canvas.width, canvas.height);
    gl.uniform1f(gl.getUniformLocation(prog, "front"), front ? 1 : 0);
    gl.uniform3f(gl.getUniformLocation(prog, "tint"), tint[0], tint[1], tint[2]);
    gl.uniform3f(gl.getUniformLocation(prog, "glow"), glow[0], glow[1], glow[2]);
    gl.viewport(0, 0, canvas.width, canvas.height);
    // A different start each time, so two screens don't move as one.
    const start = performance.now() - Math.random() * 60_000;
    let raf = 0;
    let last = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (document.hidden || now - last < FRAME_MS) return;
      last = now;
      gl.uniform1f(uT, (now - start) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    };
    // (The colours are read once: a new background mounts a new smoke, keyed by its colours.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [front, onFail]);
  if (failed) return null;
  const [w, h] = front ? SIZE.front : SIZE.back;
  return <canvas ref={ref} width={w} height={h} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full mix-blend-screen" />;
});
