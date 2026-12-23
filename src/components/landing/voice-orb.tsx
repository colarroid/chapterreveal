"use client";

import { useEffect, useRef } from "react";
import { drawWhileSeen } from "@/lib/while-seen";

// A glass ball of moving light, for the home page: coloured petals turning
// through each other to a white middle, opening wide while someone is heard
// and folding in between. Drawn by the graphics card in one small shader, 30
// times a second and only while it's on screen. Nothing behind it: past the
// ball's edge there's only its glow. Where that can't be drawn, a still one.

const VERTEX = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
const FRAGMENT = `
precision highp float;
uniform float size, t, level;
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 tint(int i) {
  if (i == 0) return vec3(.07, .95, .42);
  if (i == 1) return vec3(.05, .72, 1.);
  if (i == 2) return vec3(.62, 1., .25);
  if (i == 3) return vec3(.04, .52, .95);
  return vec3(.05, 1., .80);
}
void main() {
  // The ball's edge is at 1; the rest of the square is room for the glow.
  vec2 p = (gl_FragCoord.xy * 2. / size - 1.) * 1.42;
  p /= 1. + .045 * level;
  float r = length(p);
  float z = sqrt(max(0., 1. - r * r));
  // Bent towards the rim, as through glass.
  vec2 q = p * mix(1.12, .82, z);
  vec3 light = vec3(0.);
  float middle = 0.;
  for (int i = 0; i < 5; i++) {
    float k = float(i);
    float way = mod(k, 2.) < .5 ? 1. : -1.;
    vec2 u = turn(k * 1.2566 + way * t * (.34 + .07 * k) + .5 * sin(t * .5 + k)) * q;
    // A petal from rim to rim, fatter on one side, breathing in its own time.
    float open = (.17 + .13 * sin(t * (1.1 + .23 * k) + k * 2.1)) + level * (.24 + .12 * sin(t * 3.1 + k * 1.7));
    float across = u.y - .16 * sin(u.x * 2.4 + t * 1.3 + k) * (1. - u.x * u.x);
    float edge = max(.05, open) * (1. - u.x * u.x * .92) * (across > 0. ? 1. : .55);
    float d = abs(across) / max(edge, .02);
    float petal = smoothstep(1.15, .15, d);
    float line = exp(-pow((d - .92) * 4.2, 2.));
    light += tint(i) * (petal * .50 + line * .30) * smoothstep(1.08, .55, abs(u.x));
    middle += petal;
  }
  // Where they all cross, white.
  light += vec3(.85, 1., .95) * smoothstep(2.6, 5., middle) * (.35 + .55 * level) * smoothstep(.75, 0., r);
  vec3 body = mix(vec3(.0, .10, .10), vec3(.0, .02, .05), z) + light;
  // Glass: a lit rim, and the window's shine near the top.
  vec3 rim = mix(vec3(.10, .95, .55), vec3(.10, .60, 1.), .5 + .5 * sin(atan(p.y, p.x) + t * .6));
  body += rim * pow(r, 7.) * .75;
  body += vec3(1.) * .16 * smoothstep(.5, 0., length((p - vec2(-.2, .66)) * vec2(1., 2.4)));
  body = 1. - exp(-body * 1.35);
  body = clamp(mix(vec3(dot(body, vec3(.3, .6, .1))), body, 1.35), 0., 1.);
  float px = 2.84 / size;
  float ball = smoothstep(1. + px, 1. - px, r);
  float glow = (1. - ball) * smoothstep(1.40, 1., r) * exp(-(r - 1.) * 7.) * (.22 + .34 * level);
  gl_FragColor = vec4(body * ball + rim * glow, ball + glow);
}`;

function program(gl: WebGLRenderingContext) {
  const made = gl.createProgram();
  if (!made) return null;
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return null;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  return gl.getProgramParameter(made, gl.LINK_STATUS) ? made : null;
}

/** `heard`: someone is speaking or singing. `className` sizes it; the ball is 70% of that, the rest its glow. */
export function VoiceOrb({ heard, className = "" }: { heard: boolean; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const voice = useRef(heard);
  useEffect(() => {
    voice.current = heard;
  }, [heard]);

  useEffect(() => {
    const el = canvas.current;
    const gl = el?.getContext("webgl", { alpha: true, antialias: false, depth: false, powerPreference: "low-power" });
    if (!el || !gl) return;
    const made = program(gl);
    if (!made) return;
    const size = Math.round(el.clientWidth * Math.min(2, window.devicePixelRatio || 1));
    el.width = el.height = size;
    gl.viewport(0, 0, size, size);
    gl.useProgram(made);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(made, "a");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const [sizeAt, timeAt, levelAt] = ["size", "t", "level"].map((name) => gl.getUniformLocation(made, name));
    gl.uniform1f(sizeAt, size);

    let level = 0;
    let t = 4;
    let last = 0;
    const paint = () => {
      gl.uniform1f(timeAt, t);
      gl.uniform1f(levelAt, level);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      el.style.opacity = "1";
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      level = 0.5;
      paint();
      return;
    }
    const stop = drawWhileSeen(el, (now) => {
      const passed = Math.min(0.1, (now - last) / 1000);
      last = now;
      // Its card is waiting behind another one.
      if (el.closest("[inert]")) return;
      // Rising and falling as syllables do, quick to open and slower to fold.
      const said = voice.current ? 0.55 + 0.3 * Math.sin(now / 130) * Math.sin(now / 310) + 0.15 * Math.sin(now / 71) : 0;
      level += (said - level) * (said > level ? 0.3 : 0.1);
      // Faster while heard, without a jump when it changes.
      t += passed * (0.7 + 1.5 * level);
      paint();
    });
    return () => {
      stop();
      // A browser keeps only so many of these: given back once the card is gone.
      setTimeout(() => !el.isConnected && gl.getExtension("WEBGL_lose_context")?.loseContext());
    };
  }, []);

  return (
    <span aria-hidden className={`pointer-events-none grid ${className}`}>
      <span className="m-[15%] rounded-full bg-[radial-gradient(circle_at_50%_50%,#e9fff5_0%,#3df08d_24%,#12a8d8_52%,#05353f_82%,#1ed760_100%)] [grid-area:1/1]" />
      <canvas ref={canvas} className="size-full opacity-0 [grid-area:1/1]" />
    </span>
  );
}
