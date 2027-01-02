"use client";

import { ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { QrArt } from "@/components/canvas-view";
import { Button } from "@/components/ui";
import type { QrLayer } from "@/lib/slides/canvas";
import { LONG_QR_URL, MAX_QR_URL, QR_STYLES, qrScans, qrUrl, type QrStyle } from "@/lib/slides/qr";
import { BOX, ColourField, Field, Group, IconAction, INPUT } from "./editor-fields";
import { NumberField } from "./editor-panels";

// A QR code in the slide editor: the popup that asks for its link, and its
// settings in the side panel, where the link can be changed any time.

const NOT_A_LINK = "That isn't a web address. It should look like mychurch.com/give.";

const LONG_LINK = "A long link makes a crowded code. Use its short link if it has one, or make the code big on the slide.";

/** Asks for the link, showing its code as it's typed. */
export function QrDialog({ onAdd, onClose }: { onAdd: (url: string) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  const [typed, setTyped] = useState("");
  const [wrong, setWrong] = useState(false);
  const url = qrUrl(typed);
  return (
    <dialog
      ref={dialog}
      aria-label="Add a QR code"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // The editor's own keys and paste are for the slide behind.
      onKeyDown={(e) => e.stopPropagation()}
      onPaste={(e) => e.stopPropagation()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="dialog-in modal-surface m-auto w-[min(420px,calc(100vw-32px))] p-0"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (url) onAdd(url);
          else setWrong(true);
        }}
        className="p-5"
      >
        <h2 className="text-base font-bold">Add a QR code</h2>
        <p className="mt-1 text-[13px] text-muted">People scan it with their phone to open your link.</p>
        <div className="mt-4 flex items-start gap-4">
          <label className="block min-w-0 flex-1">
            <span className="text-[13px] font-semibold">Link</span>
            <input
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                setWrong(false);
              }}
              maxLength={MAX_QR_URL}
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              placeholder="mychurch.com/give"
              aria-invalid={wrong}
              className="inset-field mt-1.5 h-10 w-full rounded-lg bg-bg px-3 text-sm"
            />
          </label>
          <div className={`grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-lg bg-white transition-opacity ${url ? "" : "opacity-25"}`} aria-hidden>
            <QrArt url={url ?? "https://reedark.com"} style="rounded" color="#000000" />
          </div>
        </div>
        {wrong && (
          <p role="alert" className="mt-3 text-[13px] font-semibold text-negative-ink">
            {typed.trim() ? NOT_A_LINK : "Type or paste the link first."}
          </p>
        )}
        {url && url.length > LONG_QR_URL && <p className="mt-3 text-[13px] text-muted">{LONG_LINK}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm">
            Add QR code
          </Button>
        </div>
      </form>
    </dialog>
  );
}

const STYLE_NAMES: Record<QrStyle, string> = { rounded: "Rounded", dots: "Dots", square: "Square" };

/** Its settings: the link, the style, the logo and the colours. */
export function QrSettings({ layer: l, set, pickLogo }: { layer: QrLayer; set: (c: Record<string, unknown>, key?: string) => void; pickLogo: () => void }) {
  /** What's being typed, while it isn't the code's link yet: the code keeps the last whole one. */
  const [draft, setDraft] = useState<string | null>(null);
  const wrong = draft !== null && !qrUrl(draft);
  return (
    <>
      <Group title="Link">
        <input
          aria-label="Link"
          value={draft ?? l.url}
          onChange={(e) => {
            setDraft(e.target.value);
            const url = qrUrl(e.target.value);
            if (url && url !== l.url) set({ url }, "url");
          }}
          onBlur={() => !wrong && setDraft(null)}
          maxLength={MAX_QR_URL}
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={wrong}
          className={INPUT}
        />
        {wrong && (
          <p role="alert" className="mt-2 text-xs leading-relaxed text-negative-ink">
            {NOT_A_LINK} The code still opens {l.url}.
          </p>
        )}
        {!wrong && l.url.length > LONG_QR_URL && <p className="mt-2 text-xs leading-relaxed text-muted">{LONG_LINK}</p>}
      </Group>
      <Group title="Style">
        <div className="grid grid-cols-3 gap-2">
          {QR_STYLES.map((s) => (
            <button key={s} type="button" aria-pressed={l.style === s} onClick={() => set({ style: s })} className={`rounded-lg bg-surface-2 p-2 text-xs font-semibold transition hover:bg-surface-3 ${l.style === s ? "text-ink ring-2 ring-accent-fill ring-inset" : "text-muted ring-1 ring-line ring-inset"}`}>
              <span className="mx-auto mb-1.5 block aspect-square w-full max-w-14 overflow-hidden rounded bg-white">
                <QrArt url="https://reedark.com" style={s} color="#000000" />
              </span>
              {STYLE_NAMES[s]}
            </button>
          ))}
        </div>
      </Group>
      <Group title="Logo in the middle">
        {l.logo ? (
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-white ring-1 ring-line">
              {/* eslint-disable-next-line @next/next/no-img-element -- the church's own upload */}
              <img src={l.logo.src} alt="" className="h-7 w-7 object-contain" />
            </span>
            <button type="button" onClick={pickLogo} className={`${BOX} flex-1 justify-center text-[13px] font-semibold hover:bg-surface-3`}>
              Change
            </button>
            <IconAction label="Take the logo off" onClick={() => set({ logo: undefined })}>
              <X size={15} />
            </IconAction>
          </div>
        ) : (
          <button type="button" onClick={pickLogo} className={`${BOX} w-full justify-center gap-2 text-[13px] font-semibold hover:bg-surface-3`}>
            <ImagePlus size={15} /> Upload logo
          </button>
        )}
      </Group>
      <Group title="Colours">
        <Field label="Code">
          <ColourField value={l.color} onChange={(color) => set({ color }, "color")} />
        </Field>
        <Field label="Background" className="mt-2">
          <ColourField value={l.background} onChange={(background) => set({ background }, "background")} />
        </Field>
        <Field label="Corners" className="mt-2">
          <NumberField value={l.radius} min={0} max={1000} suffix="px" onChange={(radius) => set({ radius }, "radius")} />
        </Field>
        {!qrScans(l.color, l.background) && <p className="mt-2.5 text-xs leading-relaxed text-warning">Phones may not read these colours. Use a dark code on a light background.</p>}
      </Group>
    </>
  );
}
