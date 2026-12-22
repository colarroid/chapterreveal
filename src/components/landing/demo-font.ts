import localFont from "next/font/local";

// The public pages' live demos (console-demo.tsx, live-screens.tsx) are set in
// Inter, like a church's screens. A demo only ever shows our own English
// words, so it gets Inter with just those letters: 35 KB, where the whole
// face, with every language a church might project, is 232 KB.
//
// Put `demoFont` on the page's outer element. It answers to the same name as
// the whole face (app/layout.tsx), so the demos pick it up by themselves.
// Next names the face after this constant: it can't be `inter` too, or the page fetches both.
const demoInter = localFont({
  variable: "--font-inter-face",
  src: [
    { path: "../../app/fonts/inter.18pt-bold.site.woff2", weight: "700", style: "normal" },
    { path: "../../app/fonts/inter.24pt-extrabold.site.woff2", weight: "800", style: "normal" },
  ],
  display: "swap",
  preload: false,
});

export const demoFont = `demo-font ${demoInter.variable}`;
