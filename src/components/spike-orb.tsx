"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { useMediaQuery } from "@/lib/use-origin";

// ReedArk's orb: a dark metal ball covered in small rounded studs, its
// surface rippling, drawn live (WebGL, no library), so it's a few KB and
// sharp at any size. The studs sit on a sunflower-seed sphere and ride a sum
// of sines that comes back to where it began, so the motion never jumps, and
// the ball turns as it goes. It ripples faster and further while it's `lively`.
//
// It's drawn only while `play` is on and it's on screen. A browser that can't
// draw it (or only slowly, without a graphics card) gets the same thing as a
// moving picture, and anyone who prefers no motion a still one. Both pictures
// are in /brand, which the console keeps for when the internet drops (sw.js).

const VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec2 a; // round the stud, and up it
layout(location=1) in vec3 d; // which way the stud points from the middle
uniform float T, tall, wide, lobe;
uniform mat3 turn;
out vec3 vN, vS, vP;
out float vH;
float lift(vec3 p) {
  p *= 2.5;
  return lobe * .5 * (sin(dot(p, vec3(2.1, .7, -1.3)) + T)
    + sin(dot(p, vec3(-1.2, 2.3, .8)) - T + 1.7)
    + .8 * sin(dot(p, vec3(.6, -1.9, 2.2)) + T + 4.1)
    + .6 * sin(dot(p, vec3(3.1, 1.4, 2.)) - T * 2. + .6)
    + .5 * sin(dot(p, vec3(-2.6, 2.2, -2.4)) + T * 2. + 2.9));
}
void main() {
  // The far side is never seen.
  if ((turn * d).z < -.45) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 u = normalize(abs(d.y) < .9 ? cross(d, vec3(0, 1, 0)) : cross(d, vec3(1, 0, 0))), w = cross(d, u);
  float r = lift(d), e = .03, h = a.y;
  vec3 slope = u * (lift(normalize(d + u * e)) - r) / e + w * (lift(normalize(d + w * e)) - r) / e;
  vec3 n = normalize(d * (1. + r) - slope), up = normalize(mix(d, n, .85));
  vec3 t = normalize(cross(up, abs(up.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0)));
  vec3 out_ = t * cos(a.x) + cross(up, t) * sin(a.x);
  vec3 p = turn * (d * (1. + r) + up * h * tall + out_ * wide * sqrt(max(0., 1. - pow(h, 1.7))));
  vN = turn * (h > .98 ? up : normalize(out_ + up * (wide / tall) * (.35 + 2.2 * h * h * h)));
  vS = turn * n;
  vP = p;
  vH = h;
  gl_Position = vec4(p.xy * 3.9, -p.z * .2 * (5.2 - p.z), 5.2 - p.z);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vN, vS, vP;
in float vH;
uniform float lit; // 0 for the black core behind the studs
out vec4 colour;
float lamp(vec3 r, vec3 at, float w) { return smoothstep(w, 1., dot(r, normalize(at))); }
void main() {
  vec3 N = normalize(vN), V = normalize(vec3(0, 0, 5.2) - vP), R = reflect(-V, N);
  // A dark studio: the light only reaches the edge and the slopes.
  float edge = 1. - max(dot(normalize(vS), V), 0.);
  float studio = lamp(R, vec3(-.8, -.55, .25), .25) + .95 * lamp(R, vec3(.55, .8, .35), .45) + .6 * lamp(R, vec3(1., -.1, -.1), .4) + .7 * lamp(R, vec3(-.4, .7, -.6), .3);
  float s = studio * 3.2 * (.05 + 1.15 * pow(edge, 1.6)) + .4 * pow(max(dot(N, V), 0.), 6.) * smoothstep(.55, 1., vH) + .75 * pow(edge, 3.);
  float glint = 1.76 * pow(max(dot(R, normalize(vec3(.42, .5, .76))), 0.), 26.) * smoothstep(.4, 1., vH);
  vec3 c = (vec3(.2, .225, .26) * s + vec3(.8, .85, .95) * glint) * mix(.04, 1., smoothstep(.1, .9, vH)) * lit;
  colour = vec4(pow(c / (1. + c * .35), vec3(1. / 2.2)), 1.);
}`;

/** Sets the ball up on a canvas; null where it can't be drawn (well). */
function drawer(canvas: HTMLCanvasElement, studs: number) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, failIfMajorPerformanceCaveat: true, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  // One stud: rings of points from its foot to its tip.
  const ROUND = 7;
  const RINGS = [0, 0.35, 0.65, 0.85, 1];
  const points = RINGS.flatMap((h) => Array.from({ length: ROUND }, (_, k) => [(k / ROUND) * Math.PI * 2, h]).flat());
  const faces: number[] = [];
  for (let i = 0; i < RINGS.length - 1; i++)
    for (let k = 0; k < ROUND; k++) {
      const [p, q] = [i * ROUND + k, i * ROUND + ((k + 1) % ROUND)];
      faces.push(p, q, q + ROUND, p, q + ROUND, p + ROUND);
    }
  // Where each one stands.
  const ways = new Float32Array(studs * 3);
  for (let i = 0; i < studs; i++) {
    const y = 1 - (2 * (i + 0.5)) / studs;
    const r = Math.sqrt(1 - y * y);
    ways.set([r * Math.cos(i * 2.399963), r * Math.sin(i * 2.399963), y], i * 3);
  }
  for (const [data, size, at] of [
    [new Float32Array(points), 2, 0],
    [ways, 3, 1],
  ] as const) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(at, at);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(faces), gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);

  const at = (name: string) => gl.getUniformLocation(program, name);
  const [T, tall, wide, lobe, lit] = ["T", "tall", "wide", "lobe", "lit"].map(at);
  const turn = at("turn");
  const [ca, sa] = [Math.cos(0.35), Math.sin(0.35)];
  const apart = 1 / Math.sqrt(studs);

  return {
    gl,
    /** `phase` and `facing` in radians; `ripple`, how far the surface moves. */
    draw(phase: number, facing: number, ripple: number) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(T, phase);
      gl.uniform1f(lobe, ripple);
      const [cb, sb] = [Math.cos(facing), Math.sin(facing)];
      gl.uniformMatrix3fv(turn, false, [cb, sa * sb, -ca * sb, 0, ca, sa, sb, -sa * cb, ca * cb]);
      // The black core first, so the page never shows between the studs.
      for (const [height, width, light] of [
        [0.004, apart * 3.2, 0],
        [Math.min(0.1, apart * 5.6), apart * 1.44, 1],
      ]) {
        gl.uniform1f(tall, height);
        gl.uniform1f(wide, width);
        gl.uniform1f(lit, light);
        gl.drawElementsInstanced(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0, studs);
      }
    },
  };
}

const STILL = "/brand/orb.webp";
const MOVING = "/brand/orb-moving.webp";

/** Drawing it was too slow, so no orb on this visit tries again. */
let tooSlow = false;

/** `level`, 0 to 1, in place of `lively`: how much sound there is at each moment. At 0 the orb is still. */
export function SpikeOrb({ play, lively = false, level, className = "" }: { play: boolean; lively?: boolean; level?: RefObject<number>; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)", false);
  const [drawn, setDrawn] = useState(false);
  /** It can't be drawn here: the moving picture instead. */
  const [film, setFilm] = useState(false);
  const pace = useRef(lively);
  useEffect(() => {
    pace.current = lively;
  }, [lively]);

  // Made once, the first time it's to move, and kept while it's paused.
  const made = useRef<ReturnType<typeof drawer> | undefined>(undefined);
  const state = useRef({ phase: 0.6, facing: -0.5, stir: 0 });
  const moving = play && !reduced && !film;
  useEffect(() => {
    const el = canvas.current;
    if (!moving || !el) return;
    let frame = 0;
    let last = 0;
    let seen = false;
    /** Up one for each late picture, down one for each on time. */
    let late = 0;
    let still = false;
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      // Up to 60 pictures a second when it's small, and 30 when there's more to draw, or a console to run.
      if (now - last < (el.clientWidth < 120 && !level ? 14 : 30)) return;
      const gap = last ? now - last : 0;
      const dt = Math.min(0.1, gap / 1000);
      last = now;
      late = gap > 70 ? late + 1 : Math.max(0, late - 1);
      if (made.current === undefined && !tooSlow) {
        // Fewer studs when it's small, so each can still be made out.
        const size = el.clientWidth;
        made.current = drawer(el, Math.round(Math.min(5000, Math.max(1800, size * 27))));
        if (made.current) {
          const sharp = size < 120 ? 3 : 2;
          el.width = el.height = Math.round(size * sharp);
        }
      }
      const orb = made.current;
      // Six late in a row or so: it's too much for this computer, and would slow the whole page.
      if (late >= 6) tooSlow = true;
      if (!orb || tooSlow || orb.gl.isContextLost()) {
        cancelAnimationFrame(frame);
        setDrawn(false);
        setFilm(true);
        orb?.gl.getExtension("WEBGL_lose_context")?.loseContext();
        return;
      }
      const s = state.current;
      if (level) {
        const was = s.stir;
        s.stir += (level.current - s.stir) * Math.min(1, dt * 12);
        if (level.current === 0 && s.stir < 0.01) s.stir = 0;
        // Still, and already drawn that way.
        if (s.stir === 0 && was === 0 && still) return;
        s.phase = (s.phase + dt * 6 * s.stir) % (Math.PI * 2);
        s.facing = (s.facing + dt * 1.2 * s.stir) % (Math.PI * 2);
        orb.draw(s.phase, s.facing, 0.04 + 0.035 * s.stir);
        still = s.stir === 0;
      } else {
        s.stir += ((pace.current ? 1 : 0) - s.stir) * Math.min(1, dt * 4);
        s.phase = (s.phase + dt * (2.2 + 2.2 * s.stir)) % (Math.PI * 2);
        s.facing = (s.facing + dt * (0.35 + 0.5 * s.stir)) % (Math.PI * 2);
        orb.draw(s.phase, s.facing, 0.05 + 0.02 * s.stir);
      }
      setDrawn(true);
    };
    const io = new IntersectionObserver((changes) => {
      // The latest: on a busy page several come at once.
      const now = changes[changes.length - 1].isIntersecting;
      if (now === seen) return;
      seen = now;
      cancelAnimationFrame(frame);
      last = 0;
      still = false;
      if (seen) frame = requestAnimationFrame(step);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [moving, level]);

  // Its share of the graphics card is given back when it goes.
  useEffect(
    () => () => {
      made.current?.gl.getExtension("WEBGL_lose_context")?.loseContext();
      made.current = undefined;
    },
    [],
  );

  const live = drawn && !reduced;
  const filmed = film && !reduced;
  return (
    <span aria-hidden className={`pointer-events-none block ${className}`}>
      <span className="relative block size-full">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small WebP, already sized */}
        <img src={filmed && !level ? MOVING : STILL} alt="" decoding="async" className={`absolute inset-0 size-full ${live ? "invisible" : ""} ${filmed && level ? "opacity-[calc(1-var(--orb-moving,0))] transition-opacity duration-300" : ""}`} />
        {/* Going by the sound: the moving picture comes in over the still one with it (listening-orb.tsx). */}
        {filmed && level && (
          // eslint-disable-next-line @next/next/no-img-element -- a WebP, already sized
          <img src={MOVING} alt="" decoding="async" className="absolute inset-0 size-full opacity-[var(--orb-moving,0)] transition-opacity duration-300" />
        )}
        <canvas ref={canvas} className={`absolute inset-0 size-full ${live ? "" : "invisible"}`} />
      </span>
    </span>
  );
}
