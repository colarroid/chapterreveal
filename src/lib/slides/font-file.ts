/**
 * A font file as the screens can use it: a plain TrueType/OpenType font, unwrapped from Office's EOT when it's one.
 * Null when it can't be read. Unwrapping one is a tenth of a second or more of work: done off the page (lib/workers).
 */
export async function plainFont(data: Uint8Array): Promise<Uint8Array | null> {
  const sig = String.fromCharCode(...data.slice(0, 4));
  if (sig === "\x00\x01\x00\x00" || sig === "OTTO" || sig === "true" || sig === "wOFF" || sig === "wOF2") return data;
  try {
    const { eotToTtf } = await import("mtx-decompressor");
    return eotToTtf(data);
  } catch {
    return null;
  }
}
