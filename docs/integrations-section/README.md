# Integrations section: the design to use

Saved 2026-12-22 for the homepage section on what ReedArk works with (OBS, vMix, Zoom, Google Meet and so on). **Not built yet: add it only when the owner asks.**

The owner chose the "Clusia reads from the systems your answers already live in" section on clusia.com and wants its spacing, motion and responsiveness exactly. That site may change, so **build from this folder, not from the site**:

- `demo.html` is a working copy in our own code, with placeholder tiles and words. Open it in a browser.
- This file has every number.

It was checked against the live section at 1920, 1440, 1280, 1024, 768, 767, 640 and 390 px wide. Tiles, text and badges sat within 0.02 px and the fading was the same. The entrance, idle turn, drag, throw and scroll movement matched too.

Use none of Clusia's words, logos, font or code. This repository is public, so don't add pictures of their site either.

## What it is

A dark, full-width band. On the left, a big wheel of 14 white logo tiles tilted in 3D, with our mark at its centre. It turns slowly, can be dragged and thrown, and speeds up with the scroll. Tiles are brightest at the right, next to the words, and fade to nothing on the far left. On the right, one heading in two colours, then a line: "Connects to", five overlapping badges, "+more".

## Layout

| | Under 768 px | 768 px and up |
|---|---|---|
| Direction | Stacked: wheel, then words | Side by side, centred vertically, two equal columns |
| Least height | 480 px | 800 px |
| Padding, top / bottom | 32 / 64 px | 80 / 80 px |
| Padding, sides | 20 px | 20 px, then 48 px from 1024 px |
| Wheel's shift | none | 25% of its width left, 40 px up |
| Gap in the "Connects to" line | 16 px | 32 px |

- Container: at most 1408 px wide, padding included, centred. The band clips what spills out, and has no padding or margin of its own.
- Gap between the stacked wheel and words: 48 px.
- Wheel column: at most 644 px. Wheel: square, full width of its column, at most 644 px.
- Words column: at most 668 px. Heading: at most 571 px. When stacked, the words column is centred but its text stays left-aligned.
- "Connects to" line: 32 px under the heading.

Resulting sizes:

| Window | Band height | Wheel | Tile |
|---|---|---|---|
| 1920, 1440 | 804 | 644 | 78 |
| 1280 | 800 | 592 | 72 |
| 1024 | 800 | 464 | 56 |
| 768 | 800 | 364 | 44 |
| 767 | 1005 | 644 | 78 |
| 640 | 958 | 600 | 73 |
| 390 | 772 | 350 | 43 |

## Type and colour

| Part | Size | Line | Weight | Spacing | Their colour |
|---|---|---|---|---|---|
| Heading | 28 px up to 480 px wide, rising evenly to 32 px at 1280 | 1.2 | 420 | 0 | `#fbfcf9` |
| Heading's second part | same | same | same | same | `#928b87` |
| "Connects to" | 16 px | 1.45 | 400 | 0.02em | `#d5d9cc` |
| "+more" | 15 px | 1 | 440 | 0.02em | `#fbfcf9` |

The band is `#1c130f`. For ReedArk, use our own fonts and colours: the sermon points section's `#030d07`, white, and white at 70%, unless the owner says otherwise. Keep the sizes.

## The wheel

- **Tiles:** 14. With fewer logos, repeat them round the wheel; with more, use them all.
- **Place:** each tile's centre is 42% of the wheel's box from its centre. The first is at the top, going clockwise.
- **Tile width:** `2 × 42 × sin(180° / tiles) × 0.65`, as a % of the box (12.15% for 14), so 35% of each step is gap.
- **Tile:** white, square, 10 px corners at every size, shadow `0 1px 3px rgb(0 0 0 / .1), 0 1px 2px -1px rgb(0 0 0 / .1)`. Each is turned to face outwards by its angle round the wheel, and its logo is turned back by 90°, so a logo is upright at the right (3 o'clock).
- **Logo:** one dark colour (`#1c0f0f`), about 30 to 38 px in a 90 px square drawing that fills the tile.
- **Centre mark:** 24 px, scaled 1.2, on the same tilted disc, so it turns with it.
- **Perspective:** 800 px, from the middle.
- **Pose:** `rotateY(-10° + s) rotate(45°) rotateX(50° + s) rotate(-45°) rotateZ(spin)`, in that order.
- **`s`, the scroll's tilt:** 0 when the wheel's top reaches the window's foot, evenly to -20° when its foot leaves the window's top. Measured on the layout box, before the 25% / 40 px shift.
- **Fading:** opacity is `max(0, 0.8 - d / 180) ^ 1.6`, where `d` is how many degrees the tile is from 3 o'clock. That's 0.70 at its brightest, and 0 from 144°. It's live as the wheel turns.

## Movement

| What | How |
|---|---|
| Idle turn | 6° a second, clockwise, only while any of the wheel is in view |
| Scroll boost | Adds 0.15° a second for each px a second scrolled. Scrolling down speeds it up; scrolling up turns it back. The scroll's speed goes through a spring: stiffness 400, damping 50, mass 0.5 |
| Drag | Dragging across the wheel's full width is half a turn. Left turns it forwards. The idle turn stops while held. Up and down still scrolls the page on a phone (`touch-action: pan-y`). Cursor: grab, then grabbing |
| Throw | On letting go at `v` widths a second: `-180 × (v + v × abs(v) × 0.12)` degrees a second, at most 600, fading by `e^(-2.2 t)` on top of the idle turn. No throw if held still first |
| Tiles' entrance | Once, when 40% of the wheel is in view. Each slides in from outside the wheel (`translateY(-180%)` of itself, opacity 0) over 0.9 s, `cubic-bezier(.22, 1, .36, 1)`, 80 ms apart. The bottom tile is first, then clockwise. All in by about 1.95 s |
| "Connects to" | Once, when half its line is in view. From 16 px above and clear, over 0.5 s |
| Badges | With it: each grows from 0 to full over 0.3 s, 100 ms apart, left to right |
| "+more" | With it: from 16 px to the right and clear, over 0.5 s, after 0.4 s |

Those last three ease with `cubic-bezier(.4, 0, .2, 1)`. The heading and the centre mark don't animate.

**Our addition:** the reference has no still version. With reduced motion on, the wheel stands still at mid tilt and everything is simply there.

## Badges

Five, each 44 px, overlapping by 16 px, later ones on top. Drawn in a 52 px square: a 48 px box with 10 px corners, filled `#322727`, with a 4 px ring in the band's colour that cuts each from the next. Logos here are in full colour, about 14 to 20 px.

## When building it

- Name only what ReedArk works with that day, and check each claim first. If a tool works by adding a link or sharing a window, say that and don't call it an integration.
- 14 tiles need logos. `public/landing/obs.svg` and `vmix.svg` are there already; the wheel wants one-colour versions. Check each company's rules on using its logo.
- No animation library is needed: `demo.html` does it all in plain code. Move the wheel by its style, not by React state, so it doesn't redraw 60 times a second.
- Show the owner a picture before publishing.
