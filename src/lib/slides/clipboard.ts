// Copying things on a slide's page: held here, in this tab, so they paste
// onto any slide of any presentation. The computer's own clipboard gets
// their words (to paste into anything else), and those words are how a paste
// knows whether what's held here is still the last thing copied.

import { canvasFileIds, canvasWords, MAX_LAYERS, newId, pageSteps, type CanvasDoc, type Layer } from "./canvas";
import { stepOff } from "./placing";

export interface Clip {
  layers: Layer[];
  /** The imported fonts they use. */
  fonts: NonNullable<CanvasDoc["fonts"]>;
  /** The page they're from (any object standing for it). */
  from: object;
  /** What the computer's clipboard was given. */
  words: string;
}

let held: Clip | null = null;

export const heldClip = () => held;

/** Holds these layers, in the order they're stacked. Null when none is on the page. */
export function copyLayers(doc: CanvasDoc, ids: string[], from: object): Clip | null {
  const layers = doc.layers.filter((l) => ids.includes(l.id));
  if (!layers.length) return null;
  const used = JSON.stringify(layers);
  held = {
    layers,
    fonts: (doc.fonts ?? []).filter((f) => used.includes(f.family)),
    from,
    words: canvasWords({ ...doc, layers }) || `ReedArk slide: ${layers.length === 1 ? "1 item" : `${layers.length} items`}`,
  };
  return held;
}

const plain = (s: string) => s.replace(/\r\n?/g, "\n").trim();
/** Whether the computer's clipboard still holds what was copied here. */
export const isHeld = (text: string) => !!held && plain(text) === plain(held.words);

/** The stored pictures of what's held: not to be deleted while they can still be pasted. */
export const heldFiles = () => (held ? canvasFileIds({ layers: held.layers }) : []);

/** Files deleted from storage (their slide was): what's held, if it shows any of them, is let go. */
export function forgetFiles(ids: string[]) {
  if (heldFiles().some((f) => ids.includes(f))) held = null;
}

/** Its clicks moved along by `by`: a layer joining a page after the page's own clicks. */
function laterBy(l: Layer, by: number): Layer {
  const c = { ...l } as Layer;
  if (c.build) c.build = { ...c.build, step: c.build.step + by };
  if (c.leave) c.leave += by;
  if (c.fx) c.fx = c.fx.map((f) => (f.click ? { ...f, click: f.click + by } : f));
  if (c.type === "video" && c.play) c.play += by;
  return c;
}

/**
 * The page with what's held on top, in the place it was copied from (a step
 * off when the original is still there). On another page, what comes in on a
 * click comes after that page's own clicks. Null when there's no room.
 */
export function pasteLayers(doc: CanvasDoc, clip: Clip, onto: object): { doc: CanvasDoc; ids: string[] } | null {
  if (doc.layers.length + clip.layers.length > MAX_LAYERS) return null;
  const groups = new Map<string, string>();
  const by = clip.from === onto ? 0 : pageSteps(doc);
  const layers = stepOff(
    doc,
    clip.layers.map((l) => {
      const copy = { ...laterBy(l, by), id: newId() } as Layer;
      delete copy.locked;
      delete copy.hidden;
      if (l.group) {
        if (!groups.has(l.group)) groups.set(l.group, newId());
        copy.group = groups.get(l.group);
      }
      return copy;
    }),
  );
  const fonts = [...(doc.fonts ?? []), ...clip.fonts.filter((f) => !doc.fonts?.some((g) => g.family === f.family && g.weight === f.weight && g.style === f.style))];
  return { doc: { ...doc, layers: [...doc.layers, ...layers], ...(fonts.length && { fonts }) }, ids: layers.map((l) => l.id) };
}
