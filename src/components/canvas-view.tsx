import type { CSSProperties } from "react";
import { FONTS } from "@/lib/display/theme";
import { CANVAS_H, CANVAS_W, type CanvasDoc, type Layer } from "@/lib/slides/canvas";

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

/** One layer, as it shows. */
export function LayerBody({ layer: l }: { layer: Layer }) {
  if (l.type === "text") {
    const font = FONTS.find((f) => f.key === l.font) ?? FONTS[0];
    return (
      <div
        className="flex h-full w-full flex-col"
        style={{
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
        }}
      >
        {l.text}
      </div>
    );
  }
  if (l.type === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- the church's own upload, drawn at whatever size the page is
      <img src={l.src} alt="" draggable={false} className="block h-full w-full select-none" style={{ objectFit: l.fit, borderRadius: scaled(l.radius) }} />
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

/** The page's background: its colour, a picture filling it, and the picture dimmed. */
function Background({ doc }: { doc: CanvasDoc }) {
  const { color, image, dim } = doc.background;
  return (
    <div className="absolute inset-0" style={{ background: color }}>
      {image && (
        // eslint-disable-next-line @next/next/no-img-element -- the church's own upload
        <img src={image} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover select-none" />
      )}
      {image && dim > 0 && <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${dim})` }} />}
    </div>
  );
}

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
}: {
  doc: CanvasDoc;
  children?: React.ReactNode;
  pageRef?: React.Ref<HTMLDivElement>;
  /** On the page itself (the editor's shadow and edge). */
  pageClassName?: string;
  /** Fill around the page in its colour (a screen); off, the page sits on whatever is behind (the editor). */
  letterbox?: boolean;
}) {
  return (
    <div className="absolute inset-0 grid place-items-center [container-type:size]" style={letterbox ? { background: doc.background.color, overflow: "hidden" } : undefined}>
      <div
        ref={pageRef}
        className={`relative [container-type:inline-size] ${pageClassName}`}
        // As large as fits: the full width, or the full height on a wider screen.
        style={{ width: `min(100cqw, calc(100cqh * ${CANVAS_W} / ${CANVAS_H}))`, aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
      >
        {/* The page's own edge clips its layers; what draws over them (the editor's handles) may reach past it. */}
        <div className="absolute inset-0 overflow-clip">
          <Background doc={doc} />
          {doc.layers.map((l) =>
            l.hidden ? null : (
              <div key={l.id} data-layer={l.id} style={layerStyle(l)}>
                <LayerBody layer={l} />
              </div>
            ),
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
