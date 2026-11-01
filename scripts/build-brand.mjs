// Builds the logo files from the logo's shapes (src/lib/brand-logo.ts): the
// SVGs in public/brand, the browser tab icon (src/app/icon.svg), the app
// icons and the email logo. Run after the logo changes: npm run brand
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const src = fs.readFileSync(path.join("src", "lib", "brand-logo.ts"), "utf8");
const green = src.match(/BRAND_GREEN = "([^"]+)"/)[1];
const mark = JSON.parse(src.match(/MARK_PATH =\s*("[^"]+")/)[1]);
const words = [...src.match(/WORD_PATHS = \[([\s\S]*?)\];/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const box = (name) => {
  const m = src.match(new RegExp(`${name} = \\{ x: ([\\d.]+), y: ([\\d.]+), w: ([\\d.]+), h: ([\\d.]+) \\}`));
  return m.slice(1).map(Number);
};
const [mx, my, mw, mh] = box("MARK_BOX");
const [wx, , ww] = box("WORD_BOX");

const INK = "#020202";
const PAPER = "#f9f9fa";
const DARK = "#121212";

// The whole logo: from the mark's left edge to the name's right edge.
const fullBox = `${mx} ${my} ${wx + ww - mx} ${mh}`;
const full = (wordColor) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fullBox}"><path fill="${green}" d="${mark}"/><g fill="${wordColor}">${words.map((d) => `<path d="${d}"/>`).join("")}</g></svg>\n`;
// The mark alone, centred in a square with room around it.
const markSquare = (pad, bg) => {
  const side = Math.max(mw, mh) * (1 + pad * 2);
  const x = mx - (side - mw) / 2;
  const y = my - (side - mh) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${side} ${side}">${bg ? `<rect x="${x}" y="${y}" width="${side}" height="${side}" fill="${bg}"/>` : ""}<path fill="${green}" d="${mark}"/></svg>\n`;
};

const write = (file, text) => {
  fs.writeFileSync(file, text);
  console.log("wrote", file);
};
const png = async (file, svg, width, height = width) => {
  await sharp(Buffer.from(svg), { density: 600 }).resize(width, height, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(file);
  console.log("wrote", file);
};

write("public/brand/logo-on-light.svg", full(INK));
write("public/brand/logo-on-dark.svg", full(PAPER));
write("public/brand/logo-icon.svg", markSquare(0.04));
write("src/app/icon.svg", markSquare(0.04));

// App icons: the mark on the app's dark ground, as before. Maskable ones are
// cropped to a circle by some phones, so the mark sits further in.
await png("public/brand/app-icon-192.png", markSquare(0.22, DARK), 192);
await png("public/brand/app-icon-512.png", markSquare(0.22, DARK), 512);
await png("public/brand/app-icon-512-maskable.png", markSquare(0.36, DARK), 512);
await png("src/app/apple-icon.png", markSquare(0.22, DARK), 180);

// Emails: the whole logo, dark lettering, at twice the size it's shown.
const [, , fw, fh] = fullBox.split(" ").map(Number);
await png("public/brand/email-logo.png", full(INK), 480, Math.round((480 * fh) / fw));
