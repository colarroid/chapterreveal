"use client";

import { createContext, memo, useContext, useSyncExternalStore, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cleanHtml } from "@/lib/slides/clean-html";
import { loadWebFonts } from "@/lib/slides/web-fonts";
import { thumbUrl } from "@/lib/media-urls";
import { FONTS } from "@/lib/display/theme";
import { BUILD_MS, CANVAS_H, CANVAS_W, FIT_MIN, pageFill, paragraphsOf, paragraphStep, shownAt, styledRuns, type CanvasDoc, type ChartLayer, type CountdownLayer, type DeckFont, type Fit, type HtmlLayer, type Layer, type LayerBuild, type MarkStyle, type QrLayer, type TextLayer, type VideoLayer } from "@/lib/slides/canvas";
import { useDeviceVideo } from "@/lib/slides/device-video";
import { drawChart } from "@/lib/slides/chart";
import { qrDrawing, type QrStyle } from "@/lib/slides/qr";
import { startsHidden, type Fx, type FxFrame } from "@/lib/slides/fx";
import { formatRemaining, timerUntil } from "@/lib/slides/timer";
import { forgetVideo, playWithSound } from "@/lib/live/sound-blocked";

// Draws a canvas slide (lib/slides/canvas.ts), the same everywhere: the
// projector and the vMix and OBS outputs, the console's preview and slide
// list, and the editor. The 1920 × 1080 page is fitted inside whatever holds
// it (letterboxed in the background colour on a screen of another shape), and
// every position and size is a share of the page, so nothing drifts between
// a small preview and a large screen.

/** A share of the page's width or height, as CSS. */
const across = (v: number) => `${((v / CANVAS_W) * 100).toFixed(4)}%`;
const down = (v: number) => `${((v / CANVAS_H) * 100).toFixed(4)}%`;
/** A length that scales with the page (text size, corners, borders): the page is a size container. */
const scaled = (v: number) => `${((v / CANVAS_W) * 100).toFixed(4)}cqw`;

export function layerStyle(l: Layer): CSSProperties {
  return {
    position: "absolute",
    left: across(l.x),
    top: down(l.y),
    width: across(l.w),
    height: down(l.h),
    transform: l.rotation ? `rotate(${l.rotation}deg)` : undefined,
    opacity: l.opacity,
  };
}

/** How a text layer's words look (a countdown's digits too). */
export function wordsStyle(l: TextLayer | CountdownLayer): CSSProperties {
  const font = FONTS.find((f) => f.key === l.font) ?? FONTS[0];
  return {
    justifyContent: l.valign === "top" ? "flex-start" : l.valign === "bottom" ? "flex-end" : "center",
    textAlign: l.align,
    color: l.color,
    fontFamily: font.family,
    fontWeight: l.weight,
    fontStyle: l.italic ? "italic" : undefined,
    textTransform: l.uppercase ? "uppercase" : undefined,
    fontSize: scaled(l.size),
    lineHeight: l.lineHeight,
    letterSpacing: l.letterSpacing ? `${l.letterSpacing}em` : undefined,
    textShadow: l.shadow ? "0 0.04em 0.18em rgba(0,0,0,0.65)" : undefined,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
  };
}

/**
 * A page drawn small (a thumbnail in a list, a presentation's cover): it
 * stands still (a countdown shows a time, without ticking: lists of them
 * mustn't redraw every second, in a console that may be out of sight during
 * a service) and its pictures load small, and only when they come into view.
 */
const Still = createContext(false);

/**
 * Which click of the page's builds is showing (lib/slides/canvas.ts), and
 * the one just reached going forward, whose layers come in moving. No step:
 * everything shows (the editor, a thumbnail).
 */
const Steps = createContext<{ step?: number; entering?: number | null }>({});

/** A preview (the console's): videos show their first frame and stay silent, the screens play them. */
const Silent = createContext(false);

/** How a layer (or a paragraph of one) moves in. "Appear": it's just there. */
export function buildAnimation(b: LayerBuild): CSSProperties | undefined {
  if (b.effect === "appear") return undefined;
  const name = b.effect === "fly" ? `build-fly-${b.from ?? "bottom"}` : `build-${b.effect}`;
  return { animation: `${name} ${BUILD_MS}ms cubic-bezier(0.2, 0.7, 0.2, 1) both` };
}

/** A layer coming in by itself as the page goes up (canvas.ts LayerIntro): its effect, after its wait. */
function introAnimation(i: NonNullable<Layer["intro"]>): CSSProperties {
  const name = i.effect === "appear" ? "build-appear" : i.effect === "fly" ? `build-fly-${i.from ?? "bottom"}` : `build-${i.effect}`;
  return { animation: `${name} ${Math.max(1, i.ms)}ms cubic-bezier(0.2, 0.7, 0.2, 1) ${i.delay}ms both` };
}

/**
 * A layer moving the whole time its page is up (canvas.ts LayerLoop): a
 * glide there and back (its distance as a share of the layer's own size, so
 * it's the same on every screen), and a turn about its centre inside it.
 */
function Moving({ layer: l, children }: { layer: Layer; children: React.ReactNode }) {
  const { spin, glide } = l.loop ?? {};
  let out = children;
  if (spin)
    out = (
      <div className="h-full w-full" style={{ animation: `loop-spin ${spin.seconds}s linear infinite${spin.dir < 0 ? " reverse" : ""}` }}>
        {out}
      </div>
    );
  if (glide)
    out = (
      <div
        className="h-full w-full"
        style={{
          ["--glide-x" as string]: `${(glide.dx / l.w) * 100}%`,
          ["--glide-y" as string]: `${(glide.dy / l.h) * 100}%`,
          animation: `loop-glide ${glide.seconds}s ease-in-out infinite${glide.back ? " alternate" : ""}`,
        }}
      >
        {out}
      </div>
    );
  return <>{out}</>;
}

/**
 * A frame as CSS: its offset and size as a transform (in page units, as a
 * share of the page's width, so the same on every screen; or, inside an
 * imported drawing, in its own units), its turn, and what it shows.
 */
function keyframe(f: FxFrame, unit: (v: number) => string): Keyframe {
  const k: Keyframe = { offset: f.t };
  const parts: string[] = [];
  if (f.x !== undefined || f.y !== undefined) parts.push(`translate(${unit(f.x ?? 0)}, ${unit(f.y ?? 0)})`);
  if (f.r !== undefined) parts.push(`rotate(${f.r}deg)`);
  if (f.sx !== undefined || f.sy !== undefined) parts.push(`scale(${f.sx ?? 1}, ${f.sy ?? 1})`);
  if (parts.length) k.transform = parts.join(" ");
  if (f.o !== undefined) k.opacity = String(f.o);
  if (f.b !== undefined) k.filter = `brightness(${f.b})`;
  if (f.clip) k.clipPath = f.clip;
  if (f.show !== undefined) k.visibility = f.show ? "visible" : "hidden";
  return k;
}

const EASING = { in: "ease-in", out: "ease-out", inOut: "ease-in-out" } as const;

/**
 * An element's words (or letters), each in a piece of its own to animate
 * apart (PowerPoint's "by word", "by letter"): split once, the spaces left
 * between them. Inline blocks, so a piece can move.
 */
function piecesOf(el: HTMLElement, unit: "word" | "letter"): HTMLElement[] {
  const attr = unit === "word" ? "data-w" : "data-l";
  if (!el.querySelector(`[${attr}]`)) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent?.trim()) texts.push(n as Text);
    for (const t of texts) {
      const parts = unit === "word" ? t.textContent!.split(/(\s+)/) : [...t.textContent!].map((c) => c);
      const frag = document.createDocumentFragment();
      for (const part of parts) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          frag.append(part);
          continue;
        }
        const piece = document.createElement("span");
        piece.setAttribute(attr, "");
        piece.style.display = "inline-block";
        piece.textContent = part;
        frag.append(piece);
      }
      t.replaceWith(frag);
    }
  }
  return [...el.querySelectorAll<HTMLElement>(`[${attr}]`)];
}

/**
 * Plays a layer's animations (lib/slides/fx.ts) on `el` (the layer, or its
 * paragraphs) as the clicks go by: those of the click just reached (and,
 * as the page goes up, those of its opening) from the start, after their
 * wait; earlier ones as they ended (jumping in, or going back); later ones
 * not at all. One that repeats until the next slide keeps going across
 * clicks rather than starting over.
 */
function useFx(box: React.RefObject<HTMLDivElement | null>, l: Layer, step: number | undefined, entering: number | null, playing: boolean) {
  const running = useRef(new Map<number, Animation[]>());
  const opened = useRef(false);
  /** Bumped when an imported drawing's paragraphs have come, to play their animations. */
  const [tick, setTick] = useState(0);
  useLayoutEffect(() => {
    const root = box.current;
    const fx = l.fx;
    if (!root || !fx || !playing || step === undefined || typeof root.animate !== "function") return;
    // An imported drawing's paragraphs (and words) come a moment after the layer (once it's measured): wait for them.
    const waiting = () => (fx.some((e) => e.p) && !root.querySelector("[data-p]")) || (fx.some((e) => e.by) && !root.textContent?.trim());
    if (waiting()) {
      const watch = new MutationObserver(() => {
        if (waiting()) return;
        watch.disconnect();
        setTick((n) => n + 1);
      });
      watch.observe(root, { childList: true, subtree: true });
      return () => watch.disconnect();
    }
    // Paragraphs of an imported drawing are in its own units, scaled to the layer.
    const native = l.type === "html" ? l.nw / l.w : 1;
    const pageUnit = (v: number) => `${((v / CANVAS_W) * 100).toFixed(4)}cqw`;
    const ownUnit = (v: number) => `${(v * native).toFixed(2)}px`;
    const whole = (e: Fx): HTMLElement[] =>
      e.p ? [...root.querySelectorAll<HTMLElement>("[data-p]")].filter((el) => Number(el.dataset.p) >= e.p![0] && Number(el.dataset.p) <= e.p![1]) : [root];
    // By word or letter: each piece of them, in turn.
    const targets = (e: Fx): HTMLElement[] => (e.by ? whole(e).flatMap((el) => piecesOf(el, e.by!.unit)) : whole(e));
    // Before their entrance, hidden (the layer, or those paragraphs).
    root.style.setProperty("visibility", startsHidden(fx) ? "hidden" : "");
    for (const range of new Set(fx.filter((e) => e.p).map((e) => e.p!.join("-")))) {
      const p = range.split("-").map(Number) as [number, number];
      for (const el of whole({ p } as Fx)) el.style.setProperty("visibility", startsHidden(fx, p) ? "hidden" : "");
    }
    const first = !opened.current;
    opened.current = true;
    fx.forEach((e, i) => {
      const have = running.current.get(i);
      if (e.click > step) {
        // Not reached (or gone back past it): as before it.
        have?.forEach((a) => a.cancel());
        running.current.delete(i);
        return;
      }
      if (have) return;
      const fresh = e.click === entering || (e.click === 0 && first);
      const timing: KeyframeAnimationOptions = {
        duration: e.dur,
        delay: fresh ? e.at : 0,
        iterations: e.repeat === 0 ? Infinity : e.back ? e.repeat * 2 : e.repeat,
        direction: e.back ? "alternate" : "normal",
        easing: e.ease ? EASING[e.ease] : "linear",
        // Nothing while it waits (a hide at the end of an exit mustn't hide it from the start: before an entrance,
        // the layer's already hidden); afterwards, as it ended if it holds.
        fill: e.hold ? "forwards" : "none",
      };
      const unit = e.p ? ownUnit : pageUnit;
      const frames = e.frames.map((f) => keyframe(f, unit));
      // Movement adds to whatever else moves it; what shows is the latest said.
      const moves = frames.map((k) => ({ offset: k.offset, ...(k.transform !== undefined && { transform: k.transform }) }));
      const looks = frames.map((k) => {
        const look = { ...k };
        delete look.transform;
        return look;
      });
      const made: Animation[] = [];
      targets(e).forEach((el, n) => {
        // By word or letter: each its gap after the one before.
        const own = e.by ? { ...timing, delay: (timing.delay as number) + n * e.by.gap } : timing;
        if (moves.some((k) => "transform" in k)) made.push(el.animate(moves, { ...own, composite: "add" }));
        if (looks.some((k) => Object.keys(k).length > 1)) made.push(el.animate(looks, own));
      });
      // Jumped in or gone back: as it ended (one that repeats for good just runs).
      if (!fresh && e.repeat !== 0) made.forEach((a) => a.finish());
      running.current.set(i, made);
    });
  }, [box, l, step, entering, playing, tick]);
  // A new page (or its animations changed): start again.
  useLayoutEffect(() => {
    const map = running.current;
    return () => {
      map.forEach((list) => list.forEach((a) => a.cancel()));
      map.clear();
      opened.current = false;
    };
  }, [l.fx]);
}

/** A layer with PowerPoint's animations (canvas.ts fx), played while its page is shown. */
function FxLayer({ layer: l, step, entering, playing, children }: { layer: Layer; step?: number; entering: number | null; playing: boolean; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useFx(box, l, step, entering, playing);
  return (
    <div ref={box} className="h-full w-full">
      {children}
    </div>
  );
}

/** A run of words styled apart from the rest of their layer (its marks). */
const markStyle = (s: MarkStyle): CSSProperties | undefined =>
  Object.keys(s).length
    ? {
        ...(s.bold !== undefined && { fontWeight: s.bold ? 700 : 400 }),
        ...(s.italic !== undefined && { fontStyle: s.italic ? "italic" : "normal" }),
        ...(s.underline !== undefined && { textDecoration: s.underline ? "underline" : "none" }),
        ...(s.color && { color: s.color }),
        ...(s.size && { fontSize: scaled(s.size) }),
      }
    : undefined;

/** Some of a layer's words, each run in its own style. */
export function StyledWords({ layer: l, from = 0, to = l.text.length }: { layer: TextLayer; from?: number; to?: number }) {
  if (!l.marks?.length) return <>{l.text.slice(from, to)}</>;
  return (
    <>
      {styledRuns(l.text, l.marks, from, to).map((r, i) => (
        <span key={i} style={markStyle(r.style)}>
          {r.text}
        </span>
      ))}
    </>
  );
}

/** The time left, ticking on the second (so every screen's digits change together). */
function CountdownBody({ layer: l }: { layer: CountdownLayer }) {
  const still = useContext(Still);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (still) return;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      t = setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    tick();
    return () => clearTimeout(t);
  }, [still]);
  // On a screen: the moment the console set. In the editor: from the settings, as of now.
  const left = (l.until ?? timerUntil({ mode: l.mode, time: l.time, minutes: l.minutes, message: "", after: "" }, now)) - now;
  const done = left <= 0 && l.until !== undefined;
  return (
    <div className="flex h-full w-full flex-col tabular-nums" style={wordsStyle(l)}>
      {done ? l.after || "0:00" : formatRemaining(left)}
    </div>
  );
}

/**
 * A chart (lib/slides/chart.ts), drawn in the layer's own page units: the
 * SVG scales with the page, so it's sharp on every screen.
 */
function ChartBody({ layer: l }: { layer: ChartLayer }) {
  const family = (FONTS.find((f) => f.key === l.font) ?? FONTS[0]).family;
  const shapes = drawChart({ ...l, family }, l.w, l.h);
  return (
    <svg viewBox={`0 0 ${l.w} ${l.h}`} width="100%" height="100%" className="block overflow-visible" role="img" aria-label={l.title || "Chart"} style={{ fontFamily: family }}>
      {shapes.map((c, i) =>
        c.k === "rect" ? (
          <rect key={i} x={c.x} y={c.y} width={Math.max(0, c.w)} height={Math.max(0, c.h)} rx={c.r} fill={c.fill} opacity={c.opacity} />
        ) : c.k === "path" ? (
          <path key={i} d={c.d} fill={c.fill ?? "none"} stroke={c.stroke} strokeWidth={c.sw} strokeLinejoin="round" strokeLinecap="round" />
        ) : c.k === "circle" ? (
          <circle key={i} cx={c.cx} cy={c.cy} r={c.r} fill={c.fill} />
        ) : c.k === "line" ? (
          <line key={i} x1={c.x1} y1={c.y1} x2={c.x2} y2={c.y2} stroke={c.stroke} strokeWidth={c.sw} opacity={c.opacity} />
        ) : (
          <text key={i} x={c.x} y={c.y} fontSize={c.size} textAnchor={c.anchor} fill={c.color} fontWeight={c.weight} opacity={c.opacity}>
            {c.text}
          </text>
        ),
      )}
    </svg>
  );
}

/**
 * An imported element (canvas.ts HtmlLayer): its drawing, cleaned, at the
 * size it was drawn and scaled to the layer's box. Drawn in the browser
 * only (the cleaning needs it).
 */
const noSubscribe = () => () => {};
const inBrowser = () => true;
const onServer = () => false;

export function HtmlBody({ layer: l, editable }: { layer: HtmlLayer; editable?: React.Ref<HTMLDivElement> }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // The cleaning needs the browser: none on the server, and none in the first
  // pass over server-drawn HTML; a slide arriving later (on a screen) is
  // cleaned and drawn in its first pass, with no extra round.
  const mounted = useSyncExternalStore(noSubscribe, inBrowser, onServer);
  const html = useMemo(() => (mounted ? cleanHtml(l.html) : ""), [mounted, l.html]);
  // A paragraph at a time (PowerPoint's "by paragraph"): one not in yet keeps its place, unseen.
  const { step, entering } = useContext(Steps);
  const lines = l.build?.paragraphs ? l.build.lines : undefined;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !lines || !l.build) return;
    for (const p of el.querySelectorAll<HTMLElement>("[data-p]")) {
      const at = paragraphStep(l, Number(p.dataset.p));
      p.style.visibility = step !== undefined && step < at ? "hidden" : "";
      p.style.animation = step !== undefined && entering === at ? String(buildAnimation(l.build)?.animation ?? "") : "";
    }
  }, [html, size, step, entering, lines, l]);
  // Words in a font no screen can be sure to have: the picture the importing computer drew (canvas.ts HtmlLayer.picture).
  if (l.picture && !editable) {
    // eslint-disable-next-line @next/next/no-img-element -- drawn at the layer's own size, from this app's storage
    return <img src={l.picture.src} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none" />;
  }
  return (
    <div ref={box} className="relative h-full w-full">
      {size && (
        <div
          ref={editable}
          className="absolute top-0 left-0"
          style={{ width: l.nw, height: l.nh, transformOrigin: "0 0", transform: `scale(${size.w / l.nw}, ${size.h / l.nh})`, pointerEvents: editable ? undefined : "none" }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )}
    </div>
  );
}

// The fonts imported presentations bring (canvas.ts DeckFont): each loaded once per page load.
const loaded = new Set<string>();
function useDeckFonts(fonts: DeckFont[] | undefined) {
  const key = (fonts ?? []).map((f) => `${f.family}|${f.weight}|${f.style}|${f.src}`).join(";");
  useEffect(() => {
    if (!key || typeof FontFace === "undefined") return;
    for (const f of fonts ?? []) {
      const id = `${f.family}|${f.weight}|${f.style}|${f.src}`;
      if (loaded.has(id)) continue;
      loaded.add(id);
      const face = new FontFace(f.family, `url(${JSON.stringify(f.src)})`, { weight: String(f.weight), style: f.style });
      void face.load().then(
        (ok) => document.fonts.add(ok),
        () => loaded.delete(id),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by what they are, not the array
  }, [key]);
}

// The fonts imported drawings name but the deck didn't bring: from Google Fonts, on every screen and in the editor (lib/slides/web-fonts.ts).
function useWebFonts(doc: CanvasDoc) {
  const htmls = doc.layers.flatMap((l) => (l.type === "html" ? [l.html] : []));
  const own = (doc.fonts ?? []).map((f) => f.family).join("|");
  const key = `${own}#${htmls.length}#${htmls.reduce((n, h) => n + h.length, 0)}`;
  useEffect(() => {
    if (htmls.length) loadWebFonts(htmls, new Set(own.split("|")));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by what they are, not the array
  }, [key]);
}

/**
 * A text box's words in their column. Shrink to fit on (TextLayer.fit): the
 * largest size, down to FIT_MIN of theirs, at which they stay inside the box,
 * worked out again as the words, the box or the screen change and once the
 * fonts have loaded. Off, the words are as set, as before.
 */
function FitWords({ layer: l, children }: { layer: TextLayer; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const base = scaled(l.size);
  useLayoutEffect(() => {
    const el = box.current;
    const inner = words.current;
    if (!l.fit || !el || !inner) return;
    const fits = () => inner.offsetHeight <= el.clientHeight + 1 && inner.scrollWidth <= inner.clientWidth + 1;
    const fit = () => {
      el.style.fontSize = base;
      if (fits()) return;
      // Halving the gap seven times: within 1% of the largest size that fits.
      let lo = FIT_MIN;
      let hi = 1;
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2;
        el.style.fontSize = `calc(${base} * ${mid})`;
        if (fits()) lo = mid;
        else hi = mid;
      }
      el.style.fontSize = `calc(${base} * ${lo})`;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    void document.fonts?.ready.then(fit);
    return () => watch.disconnect();
  }, [l.fit, base, l.text, l.marks, l.font, l.weight, l.lineHeight, l.letterSpacing, l.uppercase, l.italic, l.w, l.h]);
  if (!l.fit)
    return (
      <div className="flex h-full w-full flex-col" style={wordsStyle(l)}>
        {children}
      </div>
    );
  return (
    <div ref={box} className="flex h-full w-full flex-col" style={wordsStyle(l)}>
      <div ref={words}>{children}</div>
    </div>
  );
}

/** One layer, as it shows. */
export function LayerBody({ layer: l }: { layer: Layer }) {
  const { step, entering } = useContext(Steps);
  if (l.type === "countdown") return <CountdownBody layer={l} />;
  if (l.type === "chart") return <ChartBody layer={l} />;
  if (l.type === "html") return <HtmlBody layer={l} />;
  if (l.type === "video") return <VideoBody layer={l} />;
  if (l.type === "qr") return <QrBody layer={l} />;
  if (l.type === "text") {
    // An imported text box's words as designed (its own font): a picture until they're edited.
    // (Just imported, its see-through picture not worked out yet: drawn as text meanwhile.)
    if (l.picture && !l.picture.dark) {
      const p = l.picture;
      return (
        <div className="relative h-full w-full">
          {/* eslint-disable-next-line @next/next/no-img-element -- the church's own import, cut from its slide */}
          <img
            src={p.src}
            alt={l.text}
            draggable={false}
            className="absolute max-w-none select-none"
            style={{ left: `${p.dx * 100}%`, top: `${p.dy * 100}%`, width: `${p.dw * 100}%`, height: `${p.dh * 100}%`, objectFit: "contain" }}
          />
        </div>
      );
    }
    // A paragraph at a time: one not in yet keeps its place, unseen (as in PowerPoint).
    if (step !== undefined && l.build?.paragraphs) {
      return (
        <FitWords layer={l}>
          {paragraphsOf(l.text).map((p, i, all) => {
            const at = paragraphStep(l, i);
            // Where this line starts in the layer's words (each line before it, and its line break).
            const from = all.slice(0, i).reduce((n, x) => n + x.length + 1, 0);
            return (
              <span key={i} className="block" style={{ visibility: step < at ? "hidden" : undefined, ...(entering === at && l.build ? buildAnimation(l.build) : undefined) }}>
                {p ? <StyledWords layer={l} from={from} to={from + p.length} /> : "\u00a0"}
              </span>
            );
          })}
        </FitWords>
      );
    }
    return (
      <FitWords layer={l}>
        {/* A wrapper, so styled runs flow as one paragraph in the column. */}
        {l.marks?.length ? (
          <span>
            <StyledWords layer={l} />
          </span>
        ) : (
          l.text
        )}
      </FitWords>
    );
  }
  if (l.type === "image") {
    return (
      <div className="relative h-full w-full overflow-hidden" style={{ borderRadius: scaled(l.radius) }}>
        <Picture src={l.src} fit={l.fit} />
      </div>
    );
  }
  return (
    <div
      className="h-full w-full"
      style={{
        background: l.fill,
        borderRadius: l.shape === "ellipse" ? "50%" : scaled(l.radius),
        boxShadow: l.stroke !== "transparent" && l.strokeWidth > 0 ? `inset 0 0 0 ${scaled(l.strokeWidth)} ${l.stroke}` : undefined,
      }}
    />
  );
}

/** A QR code, whole in its box whatever the box's shape. */
function QrBody({ layer: l }: { layer: QrLayer }) {
  return (
    <div className="h-full w-full overflow-hidden" style={{ background: l.background, borderRadius: scaled(l.radius) }}>
      <QrArt url={l.url} style={l.style} color={l.color} logo={l.logo?.src} />
    </div>
  );
}

/** The code itself, filling what it's in: on a slide, in the popup that adds one, and on its style buttons. */
export function QrArt({ url, style, color, logo }: { url: string; style: QrStyle; color: string; logo?: string }) {
  const d = useMemo(() => qrDrawing(url, style, !!logo), [url, style, logo]);
  return (
    <svg viewBox={`0 0 ${d.size} ${d.size}`} role="img" aria-label={`QR code for ${url}`} className="block h-full w-full" shapeRendering={style === "square" ? "crispEdges" : undefined}>
      <path d={d.path} fill={color} fillRule="evenodd" />
      {logo && d.logo && <image href={logo} x={d.logo.at} y={d.logo.at} width={d.logo.size} height={d.logo.size} preserveAspectRatio="xMidYMid meet" />}
    </svg>
  );
}

/**
 * A video on the page: on a screen, played on its click, after its wait,
 * from this computer's copy (lib/slides/device-video.ts: never from the
 * internet). On a computer without it, and elsewhere (the editor, thumbnails,
 * the console's preview), its first frame.
 */
function VideoBody({ layer: l }: { layer: VideoLayer }) {
  const { step, entering } = useContext(Steps);
  const still = useContext(Still);
  const silent = useContext(Silent);
  const shown = step !== undefined && !still && !silent;
  const src = useDeviceVideo(shown ? l.key : null);
  const due = shown && (step ?? 0) >= l.play;
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || !src) return;
    if (!due) {
      v.pause();
      v.currentTime = 0;
      forgetVideo(v);
      return;
    }
    // Its wait, when its click was just reached (or the page just went up); jumped to, at once.
    const wait = entering === l.play || (l.play === 0 && entering === null) ? l.at : 0;
    const t = setTimeout(() => {
      // With sound; silent (and said, sound at the window's first click) when the browser won't yet.
      if (l.muted) {
        v.muted = true;
        void v.play().catch(() => {});
      } else playWithSound(v);
    }, wait);
    return () => {
      clearTimeout(t);
      forgetVideo(v);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by when it's due (and found), not every click
  }, [due, src]);
  if (!shown || !src) return l.poster ? <Picture src={l.poster} fit="contain" /> : <div className="h-full w-full bg-black" />;
  return <video ref={ref} src={src} poster={l.poster} playsInline preload="auto" loop={l.loops} muted={l.muted} className="h-full w-full object-contain" />;
}

/** Pictures' own sizes, once known (for tile and actual size, which draw a picture at its pixels). */
const natural = new Map<string, { w: number; h: number }>();

/**
 * A picture in its box, as `fit` says (lib/slides/canvas.ts FITS). Tile and
 * actual size draw it at its own pixels as page units, so it looks the same
 * on every screen; until its size is known it is drawn to cover.
 */
function Picture({ src, fit, scale = 1, blur = 0 }: { src: string; fit: Fit; scale?: number; blur?: number }) {
  const still = useContext(Still);
  const own = fit === "tile" || fit === "actual";
  const [size, setSize] = useState(() => natural.get(src) ?? null);
  useEffect(() => {
    if (!own || natural.has(src)) return;
    let live = true;
    const img = new Image();
    img.onload = () => {
      natural.set(src, { w: img.naturalWidth, h: img.naturalHeight });
      if (live) setSize(natural.get(src)!);
    };
    img.src = src;
    return () => {
      live = false;
    };
  }, [own, src]);
  const known = own ? (natural.get(src) ?? size) : null;
  const effects: CSSProperties = {
    ...(scale !== 1 && { transform: `scale(${scale})` }),
    ...(blur > 0 && { filter: `blur(${scaled(blur)})` }),
  };
  if (known) {
    // Thumbnails draw the full picture here: its pixels are what size it is.
    return (
      <div
        className="absolute inset-0"
        style={{ backgroundImage: `url("${src}")`, backgroundSize: `${scaled(known.w)} ${scaled(known.h)}`, backgroundRepeat: fit === "tile" ? "repeat" : "no-repeat", backgroundPosition: "center", ...effects }}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the church's own upload, drawn at whatever size the page is
    <img
      src={still ? thumbUrl(src) : src}
      loading={still ? "lazy" : undefined}
      alt=""
      draggable={false}
      className="absolute inset-0 h-full w-full select-none"
      style={{ objectFit: fit === "stretch" ? "fill" : fit === "contain" ? "contain" : "cover", ...effects }}
    />
  );
}

/** The page's background: its colour, a picture with its fit and effects, and a colour laid over it. */
function Background({ doc }: { doc: CanvasDoc }) {
  const { image, dim, fit = "cover", scale, blur, overlay = "#000000" } = doc.background;
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: pageFill(doc.background) }}>
      {image && <Picture src={image} fit={fit} scale={scale} blur={blur} />}
      {image && dim > 0 && <div className="absolute inset-0" style={{ background: overlay, opacity: dim }} />}
    </div>
  );
}

/** One layer in its place: drawn again only when it (or the click on screen) changes, so moving one layer redraws just that one. */
const PageLayer = memo(function PageLayer({ layer: l, step, entering }: { layer: Layer; step?: number; entering: number | null }) {
  const still = useContext(Still);
  if (l.hidden) return null;
  // Shown on a screen (or the console's preview), not edited or drawn small: what moves by itself moves.
  const playing = step !== undefined && !still;
  // Not in yet (or gone): drawn unseen, so a picture is loaded the moment it's needed.
  const unseen = step !== undefined && !shownAt(l, step);
  const byLine = !!l.build?.paragraphs && (l.type === "text" || !!l.build.lines);
  const moving = step !== undefined && !unseen && !byLine && l.build && entering === l.build.step ? buildAnimation(l.build) : undefined;
  let body = <LayerBody layer={l} />;
  if (moving)
    body = (
      <div className="h-full w-full" style={moving}>
        {body}
      </div>
    );
  if (playing && l.loop) body = <Moving layer={l}>{body}</Moving>;
  if (playing && l.fx)
    body = (
      <FxLayer layer={l} step={step} entering={entering} playing={playing}>
        {body}
      </FxLayer>
    );
  if (playing && l.intro)
    body = (
      <div className="h-full w-full" style={introAnimation(l.intro)}>
        {body}
      </div>
    );
  return (
    <div data-layer={l.id} style={unseen ? { ...layerStyle(l), visibility: "hidden" } : layerStyle(l)}>
      {body}
    </div>
  );
});

/**
 * The page's layers. Drawn again only when they, or the click on screen,
 * change: not when only what's drawn over them does (the editor's selection).
 */
const PageLayers = memo(function PageLayers({ layers, step, entering }: { layers: Layer[]; step?: number; entering: number | null }) {
  return (
    <>
      {layers.map((l) => (
        <PageLayer key={l.id} layer={l} step={step} entering={entering} />
      ))}
    </>
  );
});

/**
 * The page, fitted inside its parent (which must have a size). `children`
 * draw over the layers, in page coordinates: the editor's selection.
 */
export function CanvasView({
  doc,
  children,
  pageRef,
  pageClassName = "",
  letterbox = true,
  still = false,
  silent = false,
  step,
  entering = null,
}: {
  doc: CanvasDoc;
  children?: React.ReactNode;
  pageRef?: React.Ref<HTMLDivElement>;
  /** On the page itself (the editor's shadow and edge). */
  pageClassName?: string;
  /** Fill around the page in its colour (a screen); off, the page sits on whatever is behind (the editor). */
  letterbox?: boolean;
  /** Drawn small and still: a thumbnail (see Still). */
  still?: boolean;
  /** A preview: its videos show their first frame, silent (see Silent). */
  silent?: boolean;
  /** The click of the page's builds to show; none: everything (the editor, thumbnails). */
  step?: number;
  /** The click just reached going forward: what it brings in moves in. */
  entering?: number | null;
}) {
  useDeckFonts(doc.fonts);
  useWebFonts(doc);
  return (
    <Steps.Provider value={{ step, entering }}>
    <Still.Provider value={still}>
    <Silent.Provider value={silent}>
    <div className="corners-plain absolute inset-0 grid place-items-center [container-type:size]" style={letterbox ? { background: doc.background.color, overflow: "hidden" } : undefined}>
      <div
        ref={pageRef}
        className={`relative [container-type:inline-size] ${pageClassName}`}
        // As large as fits: the full width, or the full height on a wider screen.
        style={{ width: `min(100cqw, calc(100cqh * ${CANVAS_W} / ${CANVAS_H}))`, aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
      >
        {/* The page's own edge clips its layers; what draws over them (the editor's handles) may reach past it. */}
        <div className="absolute inset-0 overflow-clip rounded-[inherit]">
          <Background doc={doc} />
          <PageLayers layers={doc.layers} step={step} entering={entering} />
        </div>
        {children}
      </div>
    </div>
    </Silent.Provider>
    </Still.Provider>
    </Steps.Provider>
  );
}
