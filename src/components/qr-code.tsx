"use client";

import { create } from "qrcode";
import { useMemo } from "react";

// A QR code as an SVG, drawn straight away, for the console's Members page and
// the output screens. Dark on white with its quiet margin, as scanners expect.

const MARGIN = 2;

export function qrPath(value: string): { path: string; size: number } {
  const { modules } = create(value, { errorCorrectionLevel: "M" });
  let path = "";
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) {
      if (modules.get(y, x)) path += `M${x + MARGIN} ${y + MARGIN}h1v1h-1z`;
    }
  }
  return { path, size: modules.size + MARGIN * 2 };
}

export function QrCode({ value, label, className, width }: { value: string; label: string; className?: string; width?: string }) {
  const { path, size } = useMemo(() => qrPath(value), [value]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className={className} shapeRendering="crispEdges" style={{ background: "#fff", width }}>
      <path d={path} fill="#000" />
    </svg>
  );
}
