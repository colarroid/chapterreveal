import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { EmberSmokeGL } from "./ember-smoke";
import { cssRgb, emberColors, type Rgb } from "@/lib/display/ember";
import { formatClock, formatRemaining } from "@/lib/slides/timer";
import { backgroundCss, DEFAULT_DISPLAY, DEFAULT_LOWER, DEFAULT_REFERENCE, FONTS, NEON_FONT, type Background, type DisplayTheme } from "@/lib/display/theme";
import { hasWords, type Slide } from "@/lib/scripture/bible";
import { QrCode } from "./qr-code";
import { wordKey } from "@/lib/scripture/words";
import { onControl, reportEnded, reportStatus, requestFile, useLocalVideoUrl } from "@/lib/live/local-video";
import { leadAndBig, neonLines } from "@/lib/display/neon";
import { CanvasView } from "./canvas-view";
import { SermonTitleView } from "./sermon-title-view";
import { DEFAULT_TRANSITION, SPEEDS, type CanvasDoc } from "@/lib/slides/canvas";
import { forgetVideo, playWithSound } from "@/lib/live/sound-blocked";

/**
 * "full": the whole screen, in the church's look. "lower": a lower third on
 * a 16:9 screen. "frame": the words alone, filling whatever box they're given
 * (an OBS browser source sized to the text area of the church's own design).
 */
export type SlideLayout = "full" | "lower" | "frame";

// Sizes are in container width units (cqw) so the console's small preview
// and the real 1920px output are the same picture at different scales.
/**
 * Lower thirds: the words fill a box the church sizes (width and height, see
 * LowerThird). They start at the largest size allowed (LOWER_MAX times the
 * Size setting), wrap across the box's width, and come down until they fit
 * its height, so a short verse is large and a long one never runs off.
 */
const LOWER_MAX = 3.6; // cqw at Size 100%
const MIN_FIT = 0.2;

function textSize(chars: number, layout: SlideLayout): number {
  if (layout !== "full") return LOWER_MAX;
  if (chars < 80) return 5.6;
  if (chars < 160) return 4.6;
  if (chars < 240) return 3.9;
  return 3.4;
}


function songSize(chars: number, lines: number, layout: SlideLayout): number {
  if (layout !== "full") return LOWER_MAX;
  if (lines <= 2 && chars < 70) return 6;
  if (lines <= 3 && chars < 130) return 5;
  if (lines <= 4 && chars < 200) return 4.2;
  return 3.5;
}

/** The sermon's title in a lower third: its words, then its passages on a line under them, each kept whole ("1 Corinthians 9:25"). */
const titleRows = (title: string, passages: string[]) => [{ label: "", text: title }, ...(passages.length ? [{ label: "", text: passages.map((x) => x.replace(/ /g, "\u00a0")).join(" · ") }] : [])];

/**
 * A song slide's lines as the lower third shows them: two rows at most, so
 * the band stays short over the video. Four lines become lines 1 and 2 on
 * the first row and 3 and 4 on the second; an odd count puts the extra
 * line on the first row. The slide itself is unchanged.
 */
export function lowerRows(lines: string[]): string[] {
  if (lines.length <= 2) return lines;
  const half = Math.ceil(lines.length / 2);
  return [lines.slice(0, half).join(" "), lines.slice(half).join(" ")];
}

/**
 * Which page it is: another slide comes in with its transition, while the
 * same one sent again (changed as it's edited, a countdown's moment set
 * afresh) just updates in place.
 */
const canvasKey = (label: string, doc: CanvasDoc) => `${label}|${doc.layers.map((l) => l.id).join(",")}`;

/** The theme a slide is drawn with: the one passed in, the one it carries, or the default for its kind. */
export function themeFor(slide: Slide | null, theme?: DisplayTheme): DisplayTheme {
  return theme ?? slide?.theme ?? (slide?.kind === "song" ? DEFAULT_DISPLAY.songs : DEFAULT_DISPLAY.scripture);
}

/** Narrower than this, a background is a preview (a console, Settings), not a screen. */
const PREVIEW_MAX_PX = 1000;
/** A smaller copy of a shared video background, from Cloudinary, for a preview. */
const previewCopy = (url: string) => url.replace(/(\/video\/upload\/(?:[\w,]*,)?)w_1920\b/, "$1w_960");

/**
 * A looping video background. On a screen (the projector, an output page)
 * it plays as it always has. In a preview it's the half-size copy (a quarter
 * of the pixels to decode), and it plays only while the preview can be
 * seen: not in a console that's hidden behind another, nor while the
 * browser tab is in the background. With three consoles loaded and video
 * backgrounds by default (2026-11-17), a media PC was decoding three
 * full-size videos besides the projector's.
 */
function BackgroundVideo({ src }: { src: string }) {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  // Measured once, before the video loads, so only one size is ever fetched.
  const [preview, setPreview] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const w = box.current?.getBoundingClientRect().width ?? 0;
    // Hidden (0 wide, in a console behind another) counts as a preview too.
    setPreview(w < PREVIEW_MAX_PX);
  }, []);
  useEffect(() => {
    const v = video.current;
    if (!v || !preview) return;
    let seen = false;
    const sync = () => {
      if (seen && document.visibilityState === "visible") void v.play().catch(() => {});
      else v.pause();
    };
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      sync();
    });
    io.observe(v);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [preview]);
  return (
    <div ref={box} className="absolute inset-0">
      {preview !== null && (
        <video
          ref={video}
          src={preview ? previewCopy(src) : src}
          autoPlay={!preview}
          muted
          loop
          playsInline
          preload={preview ? "metadata" : "auto"}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </div>
  );
}

/**
 * Ember's backdrop: crimson smoke drifting, rings of smoke rising, and a wide
 * soft light sweeping across, as in the lyric video it's after. Soft
 * gradients moved by transforms only (no blur filters), so a projector
 * computer draws it on the graphics card. Memoised: the words changing never
 * restarts it.
 */
const EmberSmoke = memo(function EmberSmoke({ glow, tint }: { glow: Rgb; tint: Rgb }) {
  return (
    <div aria-hidden className="ember-smoke pointer-events-none absolute inset-0 overflow-hidden" style={{ "--ember-glow": cssRgb(glow), "--ember-tint": cssRgb(tint) } as CSSProperties}>
      <div className="ember-glow-low" />
      <div className="ember-cloud ember-cloud-a" />
      <div className="ember-cloud ember-cloud-b" />
      <div className="ember-sweep" />
      <div className="ember-ring ember-ring-a" />
      <div className="ember-ring ember-ring-b" />
      <div className="ember-ring ember-ring-c" />
      <div className="ember-vignette" />
    </div>
  );
});

/** Ember's smoke: drawn by the graphics card (./ember-smoke), or, where it can't be, the CSS layers above. */
const EmberBackdrop = memo(function EmberBackdrop({ glow, tint }: { glow: Rgb; tint: Rgb }) {
  const [css, setCss] = useState(false);
  const fail = useCallback(() => setCss(true), []);
  // A new colour (the background changed) starts a new smoke in it.
  return css ? <EmberSmoke glow={glow} tint={tint} /> : <EmberSmokeGL key={cssRgb(glow)} glow={glow} tint={tint} onFail={fail} />;
});

/**
 * Ember's words, and the slide before them blowing away on the wind as these
 * come in (Transition other than None): the last slide's words stay a moment,
 * outside the fitting, drifting off sideways, blurring and fading.
 */
function EmberWords({ id, moving, children }: { id: string; moving: boolean; children: ReactNode }) {
  const prev = useRef<{ id: string; node: ReactNode } | null>(null);
  const [gone, setGone] = useState<{ id: string; node: ReactNode } | null>(null);
  useLayoutEffect(() => {
    const p = prev.current;
    if (p && p.id !== id && moving) setGone(p);
    prev.current = { id, node: children };
  }, [id, children, moving]);
  useEffect(() => {
    if (!gone) return;
    const t = setTimeout(() => setGone(null), 900);
    return () => clearTimeout(t);
  }, [gone]);
  return (
    <div className="relative">
      {children}
      {gone && gone.id !== id && (
        <div key={gone.id} aria-hidden className="ember-gone pointer-events-none absolute inset-0">
          {gone.node}
        </div>
      )}
    </div>
  );
}

// The background on its own, so changing the words never reloads a picture
// or restarts a looping video.
export const Backdrop = memo(function Backdrop({ background, dim }: { background: Background; dim: number }) {
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: backgroundCss(background) }}>
      {background.type === "gradient" && background.animate && (
        // A layer three screens wide (from, to, from) sliding back and forth.
        // Moving it is a transform, which the graphics card does on its own.
        <div
          className="animate-gradient-drift absolute inset-y-0 left-0 w-[300%]"
          style={{ background: `linear-gradient(${background.angle}deg, ${background.from}, ${background.to}, ${background.from})` }}
        />
      )}
      {background.type === "image" && background.url && (
        // eslint-disable-next-line @next/next/no-img-element -- a full-bleed background from storage, not a layout image
        <img src={background.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
      )}
      {background.type === "video" && background.url && <BackgroundVideo src={background.url} />}
      {dim > 0 && <div className="absolute inset-0 bg-black" style={{ opacity: dim }} />}
    </div>
  );
});

/**
 * A picture's size on screen: its full height (the default; a wide picture
 * is trimmed at the sides), or its full width (a tall one is trimmed top
 * and bottom). Centred either way.
 */
const pictureFit = (fit?: "height" | "width") => (fit === "width" ? "w-full h-auto max-h-none" : "h-full w-auto max-w-none");

/** A picture slide's pictures, filling the screen the slide's way. */
function Pictures({ slide }: { slide: Slide }) {
  return (slide.images?.length ?? 0) > 1 ? (
    // Several pictures on black, each filling its cell the slide's
    // way: side by side up to three, two rows from four.
    <div
      className={`h-full w-full gap-[1.2cqw] p-[1.2cqw] ${slide.images!.length >= 4 ? "grid" : "flex items-center"}`}
      style={slide.images!.length >= 4 ? { gridTemplateColumns: `repeat(${Math.ceil(slide.images!.length / 2)}, minmax(0, 1fr))`, gridTemplateRows: "minmax(0, 1fr) minmax(0, 1fr)" } : undefined}
    >
      {slide.images!.map((src, i) => (
        <div key={`${i}-${src}`} className="flex h-full min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element -- pictures from the church's own storage */}
          <img src={src} alt="" className={pictureFit(slide.fit)} />
        </div>
      ))}
    </div>
  ) : (
    <div className="flex h-full w-full items-center justify-center overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element -- a full-screen picture from the church's own storage */}
      <img src={slide.image} alt="" className={pictureFit(slide.fit)} />
    </div>
  );
}

// Memoised: the console re-renders on every partial transcript, the slide
// only when the operator changes it.
export const SlideView = memo(function SlideView({
  slide,
  layout = "full",
  visible = true,
  showWords = true,
  theme,
  chroma,
  muted = false,
  look = false,
  study,
  still = false,
  projector = false,
  fitAfterPaint = false,
}: {
  slide: Slide | null;
  layout?: SlideLayout;
  visible?: boolean;
  /** Off: the words are cleared but the background stays up. */
  showWords?: boolean;
  /** Overrides the slide's own theme (the console preview, the theme editor). */
  theme?: DisplayTheme;
  /**
   * The livestream output: a flat key colour (chroma green) behind
   * everything, blank screen included, for vMix or OBS to key out. The
   * slide's own background isn't drawn.
   */
  chroma?: string;
  /** Video slides: a preview (the console) stays silent and still. */
  muted?: boolean;
  /**
   * Frame layout only: the projector's own look (background, font, colours,
   * capitals, alignment) instead of the lower third's plain words.
   */
  look?: boolean;
  /**
   * The console preview, for word study: the verse's words that can be
   * looked up become buttons. Never on an output.
   */
  study?: WordLinks;
  /** A thumbnail: a countdown or clock shows a time without ticking, a designed page stands still. */
  still?: boolean;
  /**
   * The projector's own screen (screen/[token]/output.tsx): the costly
   * effects, Ember's real smoke and gusts, run only here. The console's and
   * Design's previews keep them light, or the site drags with several up.
   */
  projector?: boolean;
  /**
   * A preview beside controls (the Design panel): the click that changed it
   * shows first, and its words are fitted on the next frame. Never on an
   * output, where a wrong size mustn't show even for a frame.
   */
  fitAfterPaint?: boolean;
}) {
  const t = themeFor(slide, theme);
  const font = FONTS.find((f) => f.key === t.font) ?? FONTS[0];
  const chars = slide ? slide.lines.reduce((n, l) => n + l.text.length, 0) : 0;
  const many = (slide?.lines.length ?? 0) > 1;
  const on = visible && !!slide;
  // The words, which can go while the background stays. A countdown or
  // clock has no lines but draws its numbers live: it counts as words.
  const text = on && showWords && hasWords(slide);

  // Picture slides fade from one to the next (an imported presentation's
  // slides, as PowerPoint's Fade): the last stays underneath while the new
  // one fades in over it, then goes. The first after anything else fades
  // in from black.
  const picture = slide?.kind === "image" && slide.image ? slide : null;
  const pictureKey = picture ? `${picture.image}|${picture.images?.join(",") ?? ""}|${picture.fit ?? ""}` : "";
  const [pictures, setPictures] = useState<{ key: string; current: Slide | null; previous: Slide | null }>({ key: pictureKey, current: picture, previous: null });
  if (pictures.key !== pictureKey) setPictures({ key: pictureKey, current: picture, previous: pictures.current });
  // Designed pages the same way: the last one stays under the next while it comes in.
  const page = slide?.kind === "canvas" && slide.canvas ? slide.canvas : null;
  const pagesKey = page ? canvasKey(slide!.label, page) : "";
  const [pages, setPages] = useState<{ key: string; current: CanvasDoc | null; previous: CanvasDoc | null }>({ key: pagesKey, current: page, previous: null });
  if (pages.key !== pagesKey) setPages({ key: pagesKey, current: page, previous: pages.current });
  // Its builds (lib/slides/canvas.ts): the click showing, and whether it was
  // just reached going forward on this same page, so what it brings in moves in.
  const pageStep = page ? (slide?.step ?? 0) : 0;
  const [steps, setSteps] = useState<{ key: string; step: number; entering: number | null }>({ key: pagesKey, step: pageStep, entering: null });
  if (steps.key !== pagesKey || steps.step !== pageStep) setSteps({ key: pagesKey, step: pageStep, entering: steps.key === pagesKey && pageStep === steps.step + 1 ? pageStep : null });

  // The lower third keeps its own look: white words on a dark band (or, on
  // green, on nothing).
  const frame = layout === "frame";
  // The frame takes the lower third's settings (capitals, size, alignment, colour).
  const lower = layout === "lower" || frame;
  // Its own position, size and capitals (a look saved before it had them gets the defaults).
  const lt = t.lower ?? DEFAULT_LOWER;
  // A frame in the projector's look styles its words like the projector.
  const styled = frame && look;
  // On a key colour (green screen) nothing may be green: the keyer removes
  // green pixels wherever they are, so the reference would vanish. Words and
  // reference are white there, straight on the green (no band), with a hard
  // dark edge to stay readable over the video. The edge has no blur: a soft
  // shadow is half see-through, and comes out as a green haze once keyed.
  const chromaEdge = "0.045em 0.045em 0 #000, -0.02em -0.02em 0 #000, 0.02em -0.02em 0 #000, -0.02em 0.02em 0 #000";
  // A frame's words are the colour the church picks, to match its design.
  const textColor = styled ? t.textColor : frame ? lt.color : lower || chroma ? "#ffffff" : t.textColor;
  const accent = styled ? t.accentColor : frame ? lt.color : chroma ? "#ffffff" : lower ? "#1ed760" : t.accentColor;
  // The slide's other text (the reference, verse numbers, headings, credits)
  // is in the app's sans-serif, or, for a face with a `sub` weight (Inter),
  // in that face at that weight: data-sub on the slide's root (globals.css).
  // Sermon points, every church: Montserrat Black, as the sermon's title is
  // (sermon-title-view.tsx), whatever face the scripture is in.
  const pointFace = !!slide?.point;
  const words: CSSProperties = {
    fontFamily: pointFace ? "var(--font-bold-face), system-ui, sans-serif" : font.family,
    fontWeight: pointFace ? 900 : font.weight,
    textTransform: (lower && !styled ? lt.uppercase : t.uppercase) ? "uppercase" : undefined,
    // The lower third has its own shadow setting (Design → Livestream): on
    // green a solid, sharp one under the edge (a blurred one keys out as a
    // green haze), elsewhere the soft one.
    textShadow:
      lower && !styled && lt.shadow
        ? chroma
          ? `0.07em 0.07em 0 #000, ${chromaEdge}`
          : "0 0.06em 0.3em rgba(0,0,0,0.75), 0 0.02em 0.06em rgba(0,0,0,0.6)"
        : chroma
          ? chromaEdge
          : t.shadow && (!lower || styled)
            ? "0 0.06em 0.3em rgba(0,0,0,0.7)"
            : undefined,
  };
  // The largest size (--fit, 0.2 to 1) at which the words fit their box,
  // found by measuring before the screen paints (a few quick layouts, no
  // re-render), so a wrong size never shows. The lower third's box is the
  // one the church sizes; the full screen's is the screen less its margins,
  // so a long slide at a large Size setting, or a 4:3 projector, never runs
  // off the bottom.
  const full = layout === "full";
  const box = useRef<HTMLDivElement>(null);
  const fitKey = (lower || full) && slide ? `${slide.label}|${slide.heading ?? ""}|${slide.lines.map((l) => l.text).join("|")}|${slide.points ? JSON.stringify(slide.points) : ""}|${JSON.stringify(lt)}|${t.font}|${t.scale}|${t.uppercase}|${t.style ?? ""}` : "";
  useLayoutEffect(() => {
    const el = box.current;
    if (!(lower || full) || !el) return;
    // How to tell whether the words fit at the current --fit.
    const measure = () => {
      // The words' size at rest: offsets ignore the transforms of a lyric
      // transition (words starting half a line low, the slide's gentle float
      // scaling it a little), which scrollHeight and scrollWidth count, and
      // which shrank the lyrics to a fraction of their size.
      const tall = () => {
        const kids = Array.from(el.children) as HTMLElement[];
        if (!kids.length) return 0;
        const css = getComputedStyle(el);
        const top = Math.min(...kids.map((c) => c.offsetTop));
        const bottom = Math.max(...kids.map((c) => c.offsetTop + c.offsetHeight));
        return bottom - top + parseFloat(css.paddingTop) + parseFloat(css.paddingBottom);
      };
      // A child's own scrollWidth: a word too long for the line, without the child's own transform.
      const wide = () => Math.max(0, ...(Array.from(el.children) as HTMLElement[]).map((c) => c.offsetLeft + c.scrollWidth));
      // Neon lyrics: each line's own width. Its entrance starts the big word
      // at 1.7 times its size, which scrollWidth counts, and which shrank
      // the whole slide to a fraction of its size.
      const neonParts = Array.from(el.querySelectorAll<HTMLElement>(".neon-lyrics > div > *, .ember-lyrics > div > *"));
      const fitsAcross = () => {
        const css = getComputedStyle(el);
        if (!neonParts.length) return wide() <= el.clientWidth - parseFloat(css.paddingRight) + 1;
        return Math.max(...neonParts.map((c) => c.offsetWidth)) <= el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) + 1;
      };
      const fits = () => tall() <= el.clientHeight + 1 && fitsAcross();
      return { fits, tall, wide };
    };
    const set = (v: number) => el.style.setProperty("--fit", String(v));
    const fitText = () => {
      const { fits, tall, wide } = measure();
      set(1);
      if (fits()) return;
      // A first guess from how far over it is at full size: the height grows
      // about with the square of the size (bigger words and more lines), a
      // word too long for the line with the size. Then a short search close
      // to it: 5 or 6 layouts, not 10. Each layout is the slow part.
      const h = tall();
      const w = wide();
      const across = w > el.clientWidth ? el.clientWidth / w : 1;
      const guess = Math.max(MIN_FIT, Math.min(1, Math.sqrt(el.clientHeight / Math.max(h, 1)), across) * 0.99);
      let lo: number;
      let hi: number;
      set(guess);
      if (fits()) {
        lo = guess;
        hi = Math.min(1, guess * 1.12);
      } else {
        hi = guess;
        lo = Math.max(MIN_FIT, guess * 0.82);
        set(lo);
        // Far off (rare): the whole range, as before.
        if (!fits()) lo = MIN_FIT;
      }
      const steps = hi - lo > 0.3 ? 8 : 4;
      for (let i = 0; i < steps; i++) {
        const mid = (lo + hi) / 2;
        set(mid);
        if (fits()) lo = mid;
        else hi = mid;
      }
      set(lo);
    };
    // Checked again later (a font loaded, the next frame, a resize): usually
    // nothing moved, and one or two measurements say so; the full search (8
    // layouts) only when the size no longer fits or could now be larger.
    // Each search is a forced layout per step, so repeating it on every
    // change made the Design panel's previews slow to answer a click.
    const check = () => {
      const { fits } = measure();
      const now = Number(el.style.getPropertyValue("--fit")) || 1;
      if (fits()) {
        if (now >= 1) return;
        set(Math.min(1, now + 0.01));
        const larger = fits();
        set(now);
        if (!larger) return;
      }
      fitText();
    };
    // After paint: a frame callback runs before the frame is drawn, so the
    // timeout it sets runs once the click's change is on screen.
    let first = 0;
    let afterPaint: ReturnType<typeof setTimeout> | undefined;
    if (fitAfterPaint) first = requestAnimationFrame(() => (afterPaint = setTimeout(fitText, 0)));
    else fitText();
    // Measured again when a font finishes loading (its widths differ from the
    // stand-in), and once more on the next frame in case anything shifted.
    const fonts = document.fonts;
    fonts?.addEventListener("loadingdone", check);
    // (Fitted after paint: that's already the later look.)
    let frame = fitAfterPaint
      ? 0
      : requestAnimationFrame(() => {
          frame = 0;
          check();
        });
    if (fonts && fonts.status !== "loaded") void fonts.ready.then(check);
    // And when the screen or frame changes size (a resized OBS source). Its
    // size never depends on the words, so fitting can't set this off again.
    const root = el.closest("[data-slide-root]");
    let last = "";
    const resized = new ResizeObserver(([e]) => {
      const size = `${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`;
      if (last && size !== last) check();
      last = size;
    });
    if (root) resized.observe(root);
    return () => {
      resized.disconnect();
      fonts?.removeEventListener("loadingdone", check);
      if (frame) cancelAnimationFrame(frame);
      if (first) cancelAnimationFrame(first);
      clearTimeout(afterPaint);
    };
  }, [lower, full, fitKey, fitAfterPaint]);
  const scale = lower && !styled ? lt.scale : t.scale;
  // Every size follows --fit. A frame can be any shape (long and thin, or
  // square), so its words start from whichever of its height or width is
  // tighter.
  const sized = (cqw: number) =>
    frame
      ? `calc(min(40cqh, 9cqw) * ${(cqw / LOWER_MAX).toFixed(3)} * var(--fit, 1))`
      : `calc(${cqw.toFixed(3)}cqw * var(--fit, 1))`;
  const small = (n: number) => sized(lower ? n * 0.75 : n);
  // The reference line as the church set it (Design → Scripture → Text): its
  // colours on the projector and a frame in its look (the livestream keeps
  // its own), its size everywhere, and above, below or in a corner of the
  // projector's screen (elsewhere under the verse).
  const refStyle = t.reference ?? DEFAULT_REFERENCE;
  const ownRef = !chroma && (!lower || styled);
  const refColor = ownRef && refStyle.color ? refStyle.color : accent;
  const transColor = ownRef && refStyle.translationColor ? refStyle.translationColor : textColor;
  const refCorner = layout === "full" && refStyle.place.includes("-") ? refStyle.place : null;
  const refAbove = refStyle.place === "above";
  const referenceLine = (className: string) =>
    slide && (
      <p className={`font-sans font-semibold tracking-wide ${className}`} style={{ color: refColor, fontSize: small(2 * refStyle.scale), textShadow: chroma ? chromaEdge : refCorner && t.shadow ? "0 0.06em 0.3em rgba(0,0,0,0.7)" : undefined }}>
        {/* Solid on green: see-through text comes out green-tinted once keyed. */}
        {slide.label} <span className={`ml-[0.6em] font-medium ${chroma || (ownRef && refStyle.translationColor) ? "" : "opacity-60"}`} style={{ color: transColor }}>{slide.translation}</span>
      </p>
    );
  // A sermon point's number ("Point 2") on the full screen: as big, and in the
  // same colour, as a verse's reference ("John 3:16") in the church's design.
  // Small spaced capitals were too small to read on projectors.
  const pointHeading = { className: "font-sans font-semibold tracking-wide", style: { color: refColor, fontSize: small(2 * refStyle.scale), textShadow: chroma ? chromaEdge : undefined } };
  // Song lyrics move, full screen and in the lower third (on green too), as
  // the church chose (Design → Transition); see the song body below. The
  // words-in-a-box frame stays still.
  // Bible verses have their own (Design → Scripture → Transition), none unless chosen.
  const verse = !!slide && !slide.kind && slide.lines.length > 0;
  const transition = verse ? (t.verseTransition ?? "none") : (t.transition ?? "drop");
  const moving = (slide?.kind === "song" || verse) && (full || layout === "lower") && transition !== "none";
  // Drop in and Rise bring the words one by one; Fade and Zoom the whole slide.
  const perWord = transition === "drop" || transition === "rise";
  const lyricMotion = !moving ? "" : perWord ? "animate-lyric-float" : transition === "fade" ? "animate-lyric-fade" : "animate-lyric-zoom";
  // The float and zoom grow the words a little: from the side they're aligned
  // to, so left-aligned words (a lower third's) don't grow past the box's edge.
  const sideways = lower && !styled ? lt.align : t.align;
  const motionOrigin: CSSProperties | undefined = moving ? { transformOrigin: sideways === "left" ? "left center" : sideways === "right" ? "right center" : "center" } : undefined;

  // Neon lyrics (Design → Song Lyrics → Text → Style), full screen only: the
  // lower thirds keep plain words, to stay readable over video. Each line's
  // last word large, the words before it small above. Sized so the longest
  // big word fits across, and the lines fit down (--fit finishes the job).
  const neonOn = slide?.kind === "song" && (t.style === "neon" || t.style === "ember") && full;
  // Ember (after a lyric video, 2026-12-11): Neon's layout, warm white words with a red glow, each
  // word in out of a blur, over drifting crimson smoke (EmberSmoke).
  const ember = neonOn && t.style === "ember";
  // The real smoke and the gusts on the projector only; previews draw the light CSS smoke.
  const richEmber = ember && projector;
  // Its colours from the background, laid over whatever background is chosen (lib/display/ember.ts).
  const emberHue = ember ? emberColors(t.background) : null;
  // Words in brackets are a translation: a small line of their own (lib/display/neon.ts).
  const neon = neonOn ? neonLines(slide!.lines.map((l) => l.text)) : [];
  const neonLongest = Math.max(3, ...neon.map((l) => leadAndBig(l.words).big.length));
  const neonRows = neon.filter((l) => l.words.length).length + 0.4 * neon.reduce((n, l) => n + l.notes.length, 0);
  const neonBig = Math.min(14, 210 / neonLongest, 34 / Math.max(1, neonRows)) * scale;
  const neonLead = Math.max(2.6 * scale, neonBig * 0.36);
  const neonNote = Math.max(2.2 * scale, neonLead * 0.85);
  // The reflection goes under the last line that has a big word.
  const neonLast = neon.map((l) => l.words.length > 0).lastIndexOf(true);
  const neonFace = FONTS.find((f) => f.key === (t.neonFont ?? NEON_FONT)) ?? FONTS[0];

  // A sermon point or a text slide, full screen, wears the QR slide's type:
  // large tight words under a small line in spaced capitals.
  const pointLook = slide?.kind === "text" && full;
  // A sermon point's few words, full screen: big, not the whole screen
  // (4.8, as a text slide's, blew "Be confident in yourself" up across it).
  const pointSize = slide?.point ? 3.4 : 4.8;
  // A point in the lower third or a frame: its words as a line of text, the
  // size of a verse's in the lower third; in a frame (the scripture, lyrics
  // and slides outputs) no bigger than that either, whatever the frame's
  // size (a frame's words otherwise grow to fill it, and a point's few words
  // filled the screen).
  const pointLine = frame ? `calc(min(12cqh, ${(LOWER_MAX * 0.9).toFixed(2)}cqw) * ${scale.toFixed(3)} * var(--fit, 1))` : sized(LOWER_MAX * scale);
  // A song in the lower third: two rows at most (lowerRows).
  // Each row stays on one line, the words shrinking to fit across instead.
  const paired = slide?.kind === "song" && layout === "lower";
  const rows = slide ? (paired ? lowerRows(slide.lines.map((l) => l.text)) : slide.lines.map((l) => l.text)) : [];

  const body =
    slide?.kind === "qr" && slide.qr && slide.qr.length < 300 ? (
      <div className="flex flex-col items-center" style={words}>
        {slide.heading && (
          <p className="text-center leading-[1.08] whitespace-pre-line" style={{ fontSize: sized(4.8 * scale) }}>
            {slide.heading}
          </p>
        )}
        {slide.caption && (
          <p className="mt-[1.5cqw] text-center font-sans tracking-[0.2em] uppercase opacity-70" style={{ fontSize: sized(1.15), textShadow: "none" }}>
            {slide.caption}
          </p>
        )}
        <QrCode value={slide.qr} label={slide.heading ?? "QR code"} className={`block rounded-[0.8cqw] ${slide.heading || slide.caption ? "mt-[2.2cqw]" : ""}`} width={slide.caption ? "20cqw" : "26cqw"} />
        {slide.message && (
          <p className="mt-[0.6em] text-center" style={{ fontSize: sized(2 * scale) }}>
            {slide.message}
          </p>
        )}
      </div>
    ) : slide?.kind === "countdown" || slide?.kind === "clock" ? (
      <TimerBody slide={slide} words={words} accent={accent} size={sized} scale={scale} still={still} />
    ) : slide?.kind === "word" && slide.word ? (
      // A Hebrew or Greek word: the English word and its verse, the word as
      // written (large), how it's said, then what it means.
      <>
        <p className="font-sans font-bold tracking-wide" style={{ color: accent, fontSize: small(2.2), textShadow: words.textShadow }}>
          {slide.heading} <span className={`ml-[0.6em] font-medium ${chroma ? "" : "opacity-60"}`} style={{ color: textColor }}>{slide.label}</span>
        </p>
        <p
          lang={slide.word.lang === "hebrew" ? "he" : "el"}
          dir={slide.word.lang === "hebrew" ? "rtl" : "ltr"}
          className="mt-[0.1em] leading-[1.35]"
          style={{
            ...words,
            textTransform: undefined,
            fontFamily: slide.word.lang === "hebrew" ? "var(--font-hebrew-face), 'Times New Roman', serif" : "var(--font-greek-face), 'Times New Roman', serif",
            fontWeight: 500,
            fontSize: sized(lower ? LOWER_MAX * 1.5 : 9 * scale),
          }}
        >
          {slide.word.lemma}
        </p>
        <p className="font-sans" style={{ fontSize: small(2.2), opacity: chroma ? 1 : 0.7, textShadow: words.textShadow }}>
          <i>{slide.word.xlit}</i> · {slide.word.lang === "hebrew" ? "Hebrew" : "Greek"}
        </p>
        <p className="mt-[0.5em] leading-[1.3] text-balance" style={{ ...words, fontSize: sized(textSize(chars, layout) * scale * 0.85) }}>
          {slide.lines[0]?.text}
        </p>
        {slide.copyright && (
          <p className="mt-[1.6cqw] font-sans" style={{ fontSize: small(1.1), opacity: chroma ? 1 : 0.45, textShadow: chroma ? chromaEdge : undefined }}>
            {slide.copyright}
          </p>
        )}
      </>
    ) : ember && slide ? (
      <EmberWords id={slide.lines.map((l) => l.text).join("|")} moving={moving}>
      {/* Replayed (keyed by the words) when the slide changes, unless Transition is None. */}
      <div key={moving ? slide.lines.map((l) => l.text).join("|") : undefined} className="ember-lyrics flex flex-col items-center text-center"
        style={{ "--neon-font": neonFace.family, "--neon-weight": neonFace.weight, ...(emberHue && { "--ember-glow": cssRgb(emberHue.glow), "--ember-tint": cssRgb(emberHue.tint) }) } as React.CSSProperties}
      >
        {(() => {
          // Word by word down the slide, each a little after the one before.
          let n = 0;
          const word = (w: string, size: string, cls: string) => (
            // Then, every few seconds, the word catches the wind (ember-breeze), each at its own moment.
            <span key={n} className={`ember-text ember-breeze inline-block ${cls} ${moving ? "ember-in" : ""}`} style={{ fontSize: size, animationDelay: moving ? `${n * 140}ms, ${n * 140 + 1400 + ((n * 2300) % 7000)}ms` : `${1400 + ((n * 2300) % 7000)}ms` }} data-n={n++}>
              {w}
            </span>
          );
          return neon.map((l, i) => {
            const { lead, big } = leadAndBig(l.words);
            return (
              <div key={i} className={`flex flex-col items-center ${i ? "mt-[1.2cqw]" : ""}`}>
                {lead && <span className="flex flex-wrap justify-center gap-x-[0.28em] text-balance">{lead.split(/\s+/).map((w) => word(w, sized(neonLead), "ember-lead"))}</span>}
                {big && word(big, sized(neonBig), "")}
                {l.notes.map((x, k) => (
                  <span key={`n${k}`} className={`ember-note text-balance ${moving ? "ember-in" : ""}`} style={{ fontSize: sized(neonNote), animationDelay: `${n * 140 + 200}ms` }}>
                    {x}
                  </span>
                ))}
              </div>
            );
          });
        })()}
      </div>
      </EmberWords>
    ) : neonOn && slide ? (
      // Replayed (keyed by the words) when the slide changes, unless Transition is None.
      <div key={moving ? slide.lines.map((l) => l.text).join("|") : undefined} className="neon-lyrics flex flex-col items-center text-center"
        style={{ "--neon-font": neonFace.family, "--neon-weight": neonFace.weight } as React.CSSProperties}
      >
        {neon.map((l, i) => {
          const { lead, big } = leadAndBig(l.words);
          const at = i * 160;
          return (
            <div key={i} className={`neon-glow flex flex-col items-center ${i ? "mt-[1.4cqw]" : ""}`}>
              {lead && (
                <span className={`neon-text neon-lead text-balance ${moving ? "neon-flicker" : ""}`} style={{ fontSize: sized(neonLead), animationDelay: `${at}ms` }}>
                  {lead}
                </span>
              )}
              {big && (
                // The last big word keeps room below for its reflection (before any
                // translation under it), so the screen's fit allows for it.
                <span
                  className={`relative ${moving ? "neon-slam" : ""}`}
                  style={{ fontSize: sized(neonBig), animationDelay: `${at + 120}ms`, ...(i === neonLast && { marginBottom: sized(neonBig * 0.3) }) }}
                >
                  <span className="neon-text block">{big}</span>
                  {/* Under the last big line only, and outside the fitting: it may run into the margin. */}
                  {i === neonLast && (
                    <span aria-hidden className="neon-reflect">
                      <span className="neon-mirror">{big}</span>
                    </span>
                  )}
                </span>
              )}
              {l.notes.map((n, k) => (
                <span key={k} className={`neon-note text-balance ${moving ? "neon-note-in" : ""}`} style={{ fontSize: sized(neonNote), animationDelay: `${at + 520}ms` }}>
                  {n}
                </span>
              ))}
            </div>
          );
        })}
      </div>
    ) : slide?.kind === "text" && slide.point && slide.list && slide.points?.length && full ? (
      <PointList slide={slide} words={words} accent={accent} sized={sized} scale={scale} chroma={chroma} chromaEdge={chromaEdge} />
    ) : slide?.kind === "text" && slide.point && !full && slide.points?.length && !slide.sermonTitle ? (
      // Sermon points as a list (Show all, or named together) on the livestream (the lower third or the
      // frame): each point's number and words ("1: BE CONFIDENT IN YOURSELF"), in two columns once
      // there are four or more, read down the first and then the second, so the words stay large.
      <div
        className="mx-auto w-fit max-w-full text-left leading-[1.25]"
        style={{ ...words, textTransform: "uppercase", fontSize: pointLine, ...(slide.points.length >= 4 && { columnCount: 2, columnGap: "1.6em" }) }}
      >
        {slide.points.map((p, i) => (
          // A point that wraps carries on under its words, not under its number.
          <span key={i} className="grid break-inside-avoid grid-cols-[auto_1fr] gap-x-[0.3em]">
            <span>{`${p.label.match(/(\d+)\s*$/)?.[1] ?? i + 1}:`}</span>
            <span>{p.text}</span>
          </span>
        ))}
      </div>
    ) : slide?.kind === "text" && slide.point && !full ? (
      // A sermon point in the lower third or a frame: just the words, a line
      // each ("POINT 1: BE CONFIDENT IN YOURSELF"), as plain as a verse there.
      <div className="leading-[1.25] text-balance" style={{ ...words, textTransform: "uppercase", fontSize: pointLine }}>
        {(slide.sermonTitle ? titleRows(slide.lines[0]?.text ?? "", slide.sermonTitle.passages ?? (slide.sermonTitle.passage ? [slide.sermonTitle.passage] : [])) : [{ label: slide.heading ?? slide.label, text: slide.lines[0]?.text ?? "" }]).map((p, i) => (
          <span key={i} className="block">
            {p.label ? `${p.label}: ` : ""}
            {p.text}
          </span>
        ))}
      </div>
    ) : slide?.kind === "text" && slide.points?.length ? (
      // Sermon points named in one breath: each label over its words, with
      // room between them. Full screen, in the point's own look; in the
      // lower third and the frame, a line each, the label leading.
      pointLook ? (
        <div className="flex flex-col items-center">
          {slide.points.map((p, i) => (
            <div key={i} className={i ? "mt-[4cqw]" : ""}>
              <p className={`mb-[0.9cqw] ${pointHeading.className}`} style={pointHeading.style}>
                {p.label}
              </p>
              <p className="leading-[1.08] text-balance" style={{ ...words, fontSize: sized((slide.points!.length > 3 ? 2.4 : 3) * scale) }}>
                {p.text}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-[auto_1fr] gap-x-[0.5em] gap-y-[0.35em] leading-[1.3]" style={{ ...words, fontSize: sized(songSize(chars, slide.points.length, layout) * scale * 0.9) }}>
          {slide.points.map((p, i) => (
            <Fragment key={i}>
              <span className="font-sans font-bold tracking-wide" style={{ color: accent }}>
                {p.label}
              </span>
              <span>{p.text}</span>
            </Fragment>
          ))}
        </div>
      )
    ) : slide?.kind === "song" || slide?.kind === "text" ? (
      // Lyrics: one line per line, larger, nothing else but the credit.
      // A text slide may carry a heading above its lines.
      <>
        {slide.kind === "text" && slide.heading && pointLook && slide.point && (
          <p className={`mb-[1.5cqw] ${pointHeading.className}`} style={pointHeading.style}>
            {slide.heading}
          </p>
        )}
        {slide.kind === "text" && slide.heading && pointLook && !slide.point && (
          // On the full screen, set as the members' QR slide is: the heading (a
          // slide's title, a sermon point's number) small, in spaced capitals,
          // over the words.
          <p className="mb-[1.5cqw] font-sans tracking-[0.2em] uppercase" style={{ fontSize: sized(1.15), opacity: chroma ? 1 : 0.7, textShadow: chroma ? chromaEdge : "none" }}>
            {slide.heading}
          </p>
        )}
        {slide.kind === "text" && slide.heading && !pointLook && (
          // In the lower third and the frame, the heading sits close to its words.
          <p className={`mb-[0.25em] font-sans font-bold tracking-wide`} style={{ color: accent, fontSize: sized(songSize(chars, slide.lines.length + 1, layout) * scale * 0.8), textShadow: words.textShadow }}>
            {slide.heading}
          </p>
        )}
        <p
          // Lyrics on the projector arrive with a little life: each new
          // slide's words drop in one after another, then it floats gently
          // while it's up (globals.css). Keyed by the words, so only a new
          // lyric replays it. On green they come in sharp: a blurred edge
          // is half see-through, and would key out as a green haze.
          key={moving ? slide.lines.map((l) => l.text).join("|") : undefined}
          className={`${pointLook ? "leading-[1.08]" : "leading-[1.25]"} text-balance ${moving ? `${lyricMotion} motion-reduce:animate-none` : ""}`}
          style={{ ...words, ...motionOrigin, fontSize: sized((pointLook ? pointSize : songSize(chars, slide.lines.length, layout)) * scale) }}
        >
          {rows.map((text, i) => (
            // A paired row is measured at its own width, with a little room at the
            // side: it fills the band, and the float grows it a little.
            <span key={i} className={paired ? `block w-max whitespace-nowrap ${sideways === "center" ? "mx-auto" : sideways === "right" ? "ml-auto" : ""} ${sideways === "left" ? "pr-[0.8em]" : "px-[0.4em]"}` : "block"}>
              {moving && perWord ? <DroppingWords text={text} from={rows.slice(0, i).reduce((n, x) => n + x.split(" ").length, 0)} sharp={!!chroma} rise={transition === "rise"} /> : text}
            </span>
          ))}
        </p>
        {slide.copyright && (
          <p className="mt-[1.6cqw] font-sans" style={{ fontSize: small(1.1), opacity: chroma ? 1 : 0.45, textShadow: chroma ? chromaEdge : undefined }}>
            {slide.copyright}
          </p>
        )}
      </>
    ) : (
      slide && (
        <>
          {refAbove && referenceLine("mb-[1.6cqw]")}
          <p
            // A new verse comes in as the church chose (Transition), keyed by its words so only a new one replays it.
            key={moving ? slide.lines.map((l) => l.text).join("|") : undefined}
            className={`leading-[1.32] text-balance ${moving ? `${lyricMotion} motion-reduce:animate-none` : ""}`}
            style={{ ...words, ...motionOrigin, fontSize: sized(textSize(chars, layout) * scale) }}
          >
            {slide.lines.map((l, i) => (
              <span key={`${l.verse}-${l.text.slice(0, 12)}`}>
                {many && (
                  <sup className="mr-[0.25em] align-[0.5em] font-sans text-[0.5em] font-semibold" style={{ color: accent }}>
                    {l.verse}
                  </sup>
                )}
                {study ? (
                  <StudyWords text={l.text} verse={l.verse} study={study} />
                ) : moving && perWord ? (
                  <DroppingWords text={l.text} from={slide.lines.slice(0, i).reduce((n, x) => n + x.text.split(" ").length, 0)} sharp={!!chroma} rise={transition === "rise"} />
                ) : (
                  l.text
                )}{" "}
              </span>
            ))}
          </p>
          {!refAbove && !refCorner && referenceLine("mt-[1.6cqw]")}
          {slide.copyright && (
            // Small, but the licence asks for it to be readable.
            <p className="mt-[0.8cqw] font-sans" style={{ fontSize: small(1.1), opacity: chroma ? 1 : 0.45, textShadow: chroma ? chromaEdge : undefined }}>
              {slide.copyright}
            </p>
          )}
        </>
      )
    );

  if (slide?.kind === "canvas" && slide.canvas) {
    // A page the church designed (lib/slides/canvas.ts): drawn as it is, in
    // every layout, no theme. A new page comes in over the last as it was
    // set to (its transition); the last stays underneath until it has.
    const t = slide.canvas.transition ?? DEFAULT_TRANSITION;
    const ms = SPEEDS[t.speed];
    const moving = t.effect !== "none" && !!pages.previous;
    return (
      <div className="relative h-full w-full overflow-hidden bg-black" style={chroma ? { background: chroma } : undefined}>
        <div className={`absolute inset-0 transition-opacity duration-200 ${on ? "opacity-100" : "opacity-0"}`}>
          {moving && pages.previous && (
            <div className="absolute inset-0" style={t.effect === "push" ? { animation: `canvas-out-push ${ms}ms ease-in-out both` } : undefined}>
              <CanvasView doc={pages.previous} still={still} />
            </div>
          )}
          <div
            key={pagesKey}
            className="absolute inset-0 motion-reduce:animate-none"
            style={t.effect === "none" ? undefined : { animation: `canvas-in-${t.effect} ${ms}ms ${t.effect === "push" ? "ease-in-out" : "ease-out"} both` }}
            onAnimationEnd={(e) => e.target === e.currentTarget && setPages((p) => (p.previous ? { ...p, previous: null } : p))}
          >
            <CanvasView doc={slide.canvas} still={still} silent={muted} step={still ? undefined : pageStep} entering={steps.entering} />
          </div>
        </div>
      </div>
    );
  }

  if (slide?.kind === "text" && slide.point && full && !slide.sermonTitle && slide.points?.length) {
    // Sermon points as a list (Show all), or named together: in the notes look too, for every church.
    // One view kept while the list grows, so only a point added comes in; those up already stay still.
    return <SermonTitleView alive={projector} key="sermon-points" title="" list={{ heading: slide.list ? slide.heading : slide.label, items: slide.points }} visible={on} chroma={chroma} still={still} />;
  }

  if (slide?.kind === "text" && slide.point && full && !slide.sermonTitle && !slide.list && !slide.points?.length && slide.lines[0]?.text) {
    // One sermon point, full screen: in the notes look, for every church, its words typed in.
    return <SermonTitleView alive={projector} key={slide.lines[0].text} title={slide.lines[0].text} kicker={slide.heading ?? slide.label} visible={on} chroma={chroma} still={still} />;
  }

  if (slide?.sermonTitle && full) {
    // The sermon's title, in its own look, for every church.
    return <SermonTitleView alive={projector} key={slide.lines[0]?.text ?? ""} title={slide.lines[0]?.text ?? ""} passages={slide.sermonTitle.passages ?? (slide.sermonTitle.passage ? [slide.sermonTitle.passage] : [])} visible={on} chroma={chroma} still={still} />;
  }

  if (slide?.kind === "video" && slide.local && (!lower || frame)) {
    // A video played from the computer: only a window in the browser that
    // has the file plays it; anywhere else it's blank.
    return (
      <div className="relative h-full w-full overflow-hidden bg-black" style={chroma ? { background: chroma } : undefined}>
        <div className={`absolute inset-0 transition-opacity duration-200 ${on ? "opacity-100" : "opacity-0"}`}>
          <LocalVideo id={slide.local} playing={on} preview={muted} soundOff={!!slide.muted} end={slide.end ?? "hold"} />
        </div>
      </div>
    );
  }

  if ((slide?.kind === "image" || slide?.kind === "video") && slide.image && (!lower || frame)) {
    // A picture or video slide fills the screen (or the frame) as it is: no theme, no words.
    return (
      <div className="relative h-full w-full overflow-hidden bg-black" style={chroma ? { background: chroma } : undefined}>
        <div className={`absolute inset-0 transition-opacity duration-200 ${on ? "opacity-100" : "opacity-0"}`}>
          {slide.kind === "video" ? (
            <SlideVideo src={slide.image} playing={on && !muted} muted={muted} />
          ) : (
            <>
              {/* An imported slide comes in as PowerPoint had it (its transition); any other picture fades in gently. */}
              {pictures.previous && slide.transition?.effect !== "none" && (
                <div className="absolute inset-0" style={slide.transition?.effect === "push" ? { animation: `canvas-out-push ${SPEEDS[slide.transition.speed]}ms ease-in-out both` } : undefined}>
                  <Pictures slide={pictures.previous} />
                </div>
              )}
              <div
                key={pictureKey}
                className={`absolute inset-0 motion-reduce:animate-none ${slide.transition ? "" : "animate-slide-fade"}`}
                style={
                  slide.transition && slide.transition.effect !== "none"
                    ? { animation: `canvas-in-${slide.transition.effect} ${SPEEDS[slide.transition.speed]}ms ${slide.transition.effect === "push" ? "ease-in-out" : "ease-out"} both` }
                    : undefined
                }
                onAnimationEnd={(e) => e.target === e.currentTarget && setPictures((p) => (p.previous ? { ...p, previous: null } : p))}
              >
                <Pictures slide={slide} />
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const align = styled ? t.align : lt.align;
  const alignText = align === "center" ? "text-center" : align === "right" ? "text-right" : "";

  if (frame) {
    // The words filling the frame: on green or see-through (OBS browser
    // sources show the page's transparency), or in the projector's look, its
    // background behind them and its top/middle/bottom placement.
    const place = styled && t.position === "top" ? "justify-start" : styled && t.position === "bottom" ? "justify-end" : "justify-center";
    return (
      <div data-slide-root data-sub={font.sub ? font.key : undefined} className="relative h-full w-full overflow-hidden [container-type:size]" style={{ background: chroma ?? (styled ? "#000000" : "transparent") }}>
        {styled && (
          <div className={`absolute inset-0 transition-opacity duration-200 ${on ? "opacity-100" : "opacity-0"}`}>
            <Backdrop background={t.background} dim={t.dim} />
          </div>
        )}
        <div
          ref={box}
          className={`relative flex h-full w-full flex-col ${place} overflow-hidden px-[3cqw] py-[6cqh] ${alignText} transition-opacity duration-150 ${text ? "opacity-100" : "opacity-0"}`}
          style={{ color: textColor }}
        >
          {body}
        </div>
      </div>
    );
  }

  if (lower) {
    const top = lt.position === "top";
    // On green (livestream output) there's no band at all: the words sit on
    // the key colour, so only they show over the video once keyed. Off green,
    // a dark fade from the edge the words sit on.
    // A band of the church's own behind the words (Design → Livestream) takes
    // the place of the dark fade; on green it's all that isn't key colour.
    const own = lt.band;
    const band = chroma || own
      ? top ? "pb-[2.6cqw]" : "pt-[2.6cqw]"
      : top
        ? "bg-gradient-to-b from-black/90 via-black/80 to-black/0 pb-[4cqw]"
        : "bg-gradient-to-t from-black/90 via-black/80 to-black/0 pt-[4cqw]";
    return (
      <div data-slide-root data-sub={font.sub ? font.key : undefined} className="relative h-full w-full overflow-hidden [container-type:inline-size]" style={chroma ? { background: chroma } : undefined}>
        <div
          className={`absolute inset-x-0 ${top ? "top-0 pt-[3.2cqw]" : "bottom-0 pb-[3.2cqw]"} ${band} ${alignText} px-[6cqw] transition-opacity duration-150 ${text ? "opacity-100" : "opacity-0"}`}
          style={{ color: textColor }}
        >
          {/* The text box: its width (of the space between the margins) and
              height (of the screen's, 56.25cqw on 16:9) come from the settings. */}
          <div className={`relative ${lt.align === "center" ? "mx-auto" : lt.align === "right" ? "ml-auto" : ""}`} style={{ width: `${lt.width}%` }}>
            {/* The band: behind the text box only, solid (a see-through one keys out tinted green). */}
            {own && (
              <div className="absolute inset-0 overflow-hidden rounded-[0.5cqw]">
                <Backdrop background={own} dim={0} />
              </div>
            )}
            {/* Room above and below, and at the sides, so the words never sit on the band's edge. */}
            <div className="relative" style={own ? { padding: "1.9cqw 2.6cqw" } : undefined}>
              <div ref={box} className="relative overflow-hidden" style={{ maxHeight: `${((lt.height / 100) * 56.25).toFixed(2)}cqw` }}>
                {body}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const justify = t.position === "top" ? "justify-start" : t.position === "bottom" ? "justify-end" : "justify-center";
  return (
    // Blank (Live off, or nothing up) is plain black, background and all.
    // Words cleared: the background stays and only the words fade.
    <div data-slide-root data-sub={font.sub ? font.key : undefined} className="relative h-full w-full overflow-hidden bg-black [container-type:inline-size]" style={chroma ? { background: chroma } : undefined}>
      <div className={`absolute inset-0 transition-opacity duration-200 ${on ? "opacity-100" : "opacity-0"}`}>
        {!chroma && <Backdrop background={t.background} dim={t.dim} />}
        {/* Ember's smoke, over whatever background is chosen, in its colour. */}
        {!chroma && emberHue && (richEmber ? <EmberBackdrop glow={emberHue.glow} tint={emberHue.tint} /> : <EmberSmoke glow={emberHue.glow} tint={emberHue.tint} />)}
        <div className={`absolute inset-0 flex flex-col px-[7cqw] py-[5cqw] ${justify} transition-opacity duration-300 ${text ? "opacity-100" : "opacity-0"} ${t.align === "left" ? "items-start text-left" : "items-center text-center"}`}>
          {/* The words' box: as wide as the margins allow, never taller than the screen (see the fit above). */}
          <div ref={box} className="relative max-h-full max-w-[86cqw] overflow-hidden" style={{ color: textColor }}>
            {body}
            {/* Ember: a gust now and then, blurring the letters it passes, as the wind smears them in the video. */}
            {richEmber && moving && <div aria-hidden className="ember-gust pointer-events-none absolute inset-y-0" />}
          </div>
        </div>
        {/* The reference in a corner of the screen, when the church put it there. */}
        {refCorner && slide && !slide.kind && (
          <div className={`absolute ${refCorner.startsWith("top") ? "top-[4cqw]" : "bottom-[4cqw]"} ${refCorner.endsWith("left") ? "left-[5cqw] text-left" : "right-[5cqw] text-right"} transition-opacity duration-300 ${text ? "opacity-100" : "opacity-0"}`}>
            {referenceLine("")}
          </div>
        )}
      </div>
    </div>
  );
});

/**
 * A lyric line's words, each dropping into place a moment after the one
 * before (`from`: words on the lines above). `sharp`: without the blur, for
 * a key colour.
 */
function DroppingWords({ text, from, sharp, rise = false }: { text: string; from: number; sharp: boolean; rise?: boolean }) {
  const name = `animate-lyric-${rise ? "rise" : "word"}${sharp ? "-sharp" : ""}`;
  return text.split(" ").map((w, i) => (
    <span key={i}>
      <span className={`${name} inline-block motion-reduce:animate-none`} style={{ animationDelay: `${(from + i) * 45}ms` }}>
        {w}
      </span>
      {" "}
    </span>
  ));
}

/** Word study in the console's preview: the words of each verse that can be looked up, and what a click does. */
export interface WordLinks {
  words: (verse: number) => ReadonlyMap<string, string>;
  onWord: (english: string, verse: number, strong: string) => void;
}

/** A verse's text with its looked-up-able words as buttons, dotted underneath. */
function StudyWords({ text, verse, study }: { text: string; verse: number; study: WordLinks }) {
  const words = study.words(verse);
  return text.split(/([A-Za-z]+(?:['’][A-Za-z]+)?)/).map((part, i) => {
    const strong = i % 2 ? words.get(wordKey(part)) : undefined;
    return strong ? (
      <button
        key={i}
        type="button"
        onClick={() => study.onWord(part, verse, strong)}
        title={`Look up “${part}” in the ${strong.startsWith("H") ? "Hebrew" : "Greek"}`}
        className="cursor-pointer rounded-[0.12em] underline decoration-dotted decoration-[0.06em] underline-offset-[0.22em] transition-colors hover:bg-white/15"
      >
        {part}
      </button>
    ) : (
      part
    );
  });
}

/**
 * A countdown or clock, ticking once a second: the message above, the
 * numbers large, and (a countdown at zero) its closing words instead.
 */
function TimerBody({ slide, words, accent, size, scale, still = false }: { slide: Slide; words: CSSProperties; accent: string; size: (cqw: number) => string; scale: number; still?: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (still) return;
    // On the second, so the digits change together on every screen.
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      t = setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    tick();
    return () => clearTimeout(t);
  }, [still]);
  const countdown = slide.kind === "countdown";
  const left = countdown ? (slide.until ?? now) - now : 0;
  const done = countdown && left <= 0;
  const big = done ? slide.after || "0:00" : countdown ? formatRemaining(left) : formatClock(now);
  // Closing words are sentences, not digits: a little smaller, and allowed to wrap.
  const digits = !done || !slide.after;
  return (
    <>
      {slide.message && !done && (
        <p className="mb-[0.3em] font-sans font-bold tracking-wide" style={{ color: accent, fontSize: size((countdown ? 6 : 4) * scale), textShadow: words.textShadow }}>
          {slide.message}
        </p>
      )}
      {/* Line height a little over 1: at exactly 1 the glyphs overflow their
          line by a few pixels, and the fit (above) would shrink the numbers
          to almost nothing trying to make that overflow go away. */}
      {/* A countdown fills the screen: the largest digits that fit a 16:9
          screen under their message without the fit above shrinking them (it
          shrinks the message too, to nothing). A clock is calmer. */}
      <p className={`leading-[1.15] ${digits ? "tabular-nums" : "text-balance"}`} style={{ ...words, fontSize: size((digits ? (countdown ? 34 : 22) : 8) * scale) }}>
        {big}
      </p>
    </>
  );
}

/**
 * A video slide on the output: plays once from the start, with sound when
 * the browser allows it (it may insist on starting muted until someone has
 * clicked the window; Present's click usually counts).
 */
function SlideVideo({ src, playing, muted }: { src: string; playing: boolean; muted: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (!playing) {
      v.pause();
      forgetVideo(v);
      return;
    }
    v.currentTime = 0;
    // With sound; silent (and said, sound at the window's first click) when the browser won't yet.
    playWithSound(v);
    return () => forgetVideo(v);
  }, [playing, src]);
  return <video ref={ref} src={src} playsInline preload="auto" muted={muted} className="h-full w-full object-contain" />;
}

/** How often the projector says where a video is up to. */
const STATUS_MS = 250;

/**
 * A video played from the computer. On the projector (and any output in
 * the console's browser) it plays from the file the console handed over,
 * answers play, pause, restart and sound from the console, and says where
 * it's up to. In the console's own preview (`preview`) it shows its first
 * frame, silent and still.
 */
function LocalVideo({ id, playing, preview, soundOff, end }: { id: string; playing: boolean; preview: boolean; soundOff: boolean; end: "hold" | "black" | "next" }) {
  const url = useLocalVideoUrl(id);
  const ref = useRef<HTMLVideoElement>(null);
  const [black, setBlack] = useState(false);
  const soundOffRef = useRef(soundOff);

  // No file yet (this window opened after it was handed over): ask for it,
  // and again every few seconds in case the console is busy or reloading.
  useEffect(() => {
    if (url || preview) return;
    requestFile(id);
    const t = setInterval(() => requestFile(id), 2000);
    return () => clearInterval(t);
  }, [id, url, preview]);

  // Going on screen starts it from the beginning, with the slide's sound setting.
  useEffect(() => {
    const v = ref.current;
    if (!v || !url) return;
    setBlack(false);
    if (preview || !playing) {
      v.pause();
      forgetVideo(v);
      return;
    }
    v.currentTime = 0;
    if (soundOffRef.current) {
      v.muted = true;
      void v.play().catch(() => {});
    } else playWithSound(v);
    return () => forgetVideo(v);
  }, [playing, url, preview]);

  // Sound on or off from the console: while it plays, without starting it again.
  useEffect(() => {
    soundOffRef.current = soundOff;
    if (ref.current && !preview) ref.current.muted = soundOff;
    // Sound turned off on purpose: no longer a video missing its sound.
    if (soundOff) forgetVideo(ref.current);
  }, [soundOff, preview]);

  // The console's buttons.
  useEffect(() => {
    if (preview) return;
    return onControl(id, ({ action, muted }) => {
      const v = ref.current;
      if (!v) return;
      if (muted !== undefined) v.muted = muted;
      if (muted) forgetVideo(v);
      if (action === "restart") {
        setBlack(false);
        v.currentTime = 0;
        void v.play().catch(() => {});
      } else if (action === "play") {
        setBlack(false);
        if (v.ended) v.currentTime = 0;
        void v.play().catch(() => {});
      } else if (action === "pause") v.pause();
    });
  }, [id, preview]);

  // Where it's up to, for the console's progress bar.
  useEffect(() => {
    if (preview || !url) return;
    const t = setInterval(() => {
      const v = ref.current;
      if (v) reportStatus({ id, time: v.currentTime, duration: Number.isFinite(v.duration) ? v.duration : 0, paused: v.paused, ended: v.ended });
    }, STATUS_MS);
    return () => clearInterval(t);
  }, [id, url, preview]);

  if (!url) return null;
  return (
    <video
      ref={ref}
      src={url}
      playsInline
      preload="auto"
      muted={preview}
      onEnded={() => {
        if (preview) return;
        if (end === "black") setBlack(true);
        else if (end === "next") reportEnded(id);
      }}
      className={`h-full w-full object-contain transition-opacity duration-300 ${black ? "opacity-0" : "opacity-100"}`}
    />
  );
}

/**
 * Every sermon point so far, as one list on the full screen (the console's
 * Show all), set like a printed sheet of prayer points: the heading, then the
 * points numbered, each verse they came with a small line above the first
 * of them. Landscape: two columns once there are more than seven. Sized by
 * how many there are; the slide's fitting (--fit) finishes the job.
 */
function PointList({
  slide,
  words,
  accent,
  sized,
  scale,
  chroma,
  chromaEdge,
}: {
  slide: Slide;
  words: CSSProperties;
  accent: string;
  sized: (cqw: number) => string;
  scale: number;
  chroma?: string;
  chromaEdge: string;
}) {
  const points = slide.points ?? [];
  const n = points.length;
  const size = (n <= 3 ? 3 : n <= 5 ? 2.5 : n <= 7 ? 2.1 : n <= 10 ? 1.9 : 1.6) * scale;
  const columns = n > 7 ? [points.slice(0, Math.ceil(n / 2)), points.slice(Math.ceil(n / 2))] : [points];
  const number = (label: string, i: number) => label.match(/(\d+)\s*$/)?.[1] ?? String(i + 1);
  let at = 0;
  return (
    <div className="flex w-full max-w-[86cqw] flex-col items-center">
      {slide.heading && (
        <p className="mb-[2.4cqw] font-sans font-bold tracking-[0.12em] uppercase" style={{ ...words, fontSize: sized(2.2 * scale) }}>
          {slide.heading}
        </p>
      )}
      <div className={`grid w-full gap-x-[5cqw] ${columns.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
        {columns.map((col, c) => {
          const from = at;
          at += col.length;
          return (
            <ol key={c} className="grid grid-cols-[auto_1fr] content-start items-baseline gap-x-[0.7em] gap-y-[0.5em] text-left" style={{ ...words, fontSize: sized(size) }}>
              {col.map((p, k) => {
                const i = from + k;
                const scripture = p.scripture && p.scripture !== points[i - 1]?.scripture ? p.scripture : null;
                return (
                  <Fragment key={i}>
                    {scripture && (
                      <li className="col-span-2 mt-[0.3em] font-sans font-bold tracking-wide" style={{ color: accent, fontSize: "0.62em", textShadow: chroma ? chromaEdge : words.textShadow }}>
                        {scripture}
                      </li>
                    )}
                    <li className="contents">
                      <span className="text-right font-sans font-bold tabular-nums" style={{ color: accent, textShadow: chroma ? chromaEdge : words.textShadow }}>
                        {number(p.label, i)}.
                      </span>
                      <span className="leading-[1.15] text-balance">{p.text}</span>
                    </li>
                  </Fragment>
                );
              })}
            </ol>
          );
        })}
      </div>
    </div>
  );
}

