# Parloa.com: reference for a ReedArk website redesign

Studied 2026-10-25. The aim is Parloa's **layout, content structure and motion**, rebuilt with ReedArk's own design system: our tokens, fonts, colours, light and dark themes, components and copy. Copy none of Parloa's text, images or code.

## Overall feel

- **Calm and editorial, not "tech startup".** There is plenty of white space, a few big statements, and every section has one idea.
- **The headline type is a serif.** Their pairing is Season Serif for headings at 54px, weight 440, line-height 1.05, slightly tight letter-spacing. Body text is Geist, and small labels are Geist Mono at 9–11px uppercase.
  - Our equivalent: our serif face (`--font-serif`) for big headings, our UI font for body, and our mono face for eyebrow labels.
- **Section themes alternate.** Each section declares `theme-dark` or `theme-white`. The page opens dark, with a full-bleed video hero, then runs light, and closes dark with the CTA. The fixed header changes colour to match the section under it.
- **Photography is warm, cinematic and slightly hazy.** It's full-bleed and muted, with a darkening overlay, not product screenshots.

## Homepage structure, in order

1. **Hero:** full-screen, with a muted looping background video and a dark overlay. A big serif headline sits bottom-left, with one primary button.
   - Bottom-right is a small glass card that **plays a short chat conversation**: messages appear one by one, then a status line ("Resolved • 46 sec").
   - ReedArk version: a card showing a preacher's line, then the verse being detected and going live ("John 3:16 • on screen in 1.2s").
2. **Logo strip:** one row of greyscale customer logos.
3. **"The Difference":** a mono eyebrow label, a big serif headline, then **3 numbered columns** (1. 2. 3.). Each column has a tall soft gradient or abstract image card, a short bold title and two lines of copy.
4. **"The Platform":** eyebrow, headline, then a short paragraph.
5. **Two full-width media blocks:** big product visuals that lazy-load as they come into view.
6. **"Trusted by":** a heading, rating badges (Gartner 4.5/5, G2 4.5/5) and a **testimonial slider** with prev/next controls. Each card has a background image, a quote and author meta.
7. **Proof line:** a single big statement, a certification in their case.
8. **Big quote:** a single quote from a well-known person, with a photo.
9. **Security/trust:** a short statement ("Born in the EU. Secure by design.") plus a link to the trust center, then a grid of certification logos.
10. **Closing CTA, dark:** a background image, a headline, **3 metric tiles that count up** (00% → value), a paragraph and two buttons ("Book a demo", "Try the calculator").
11. **Footer:** a newsletter sign-up, then 8 link columns, a language toggle, social links and the copyright.

**Inner pages, such as Platform, follow the same pattern:** a hero with eyebrow, headline, subcopy and one CTA, no image. Then alternating image/text feature blocks, each with a title, a bold statement, subcopy and 3 bullets. Then case-study cards with stats, then the dark closing CTA, then the footer.

## Content patterns worth using

- **Every section has a mono eyebrow, a serif headline and at most one short paragraph.** Detail goes into cards, never long paragraphs.
- **Numbered reasons:** "1. 2. 3." columns explain why to choose the product.
- **Social proof comes in layers:** logos, then ratings, then a quote slider, then one hero quote, then case-study stats.
- **One primary CTA repeats everywhere,** "Book a demo". For ReedArk it would be "Start free".
- **The closing section mixes numbers with a CTA.** For ReedArk, numbers like these: verses detected, average seconds to screen, songs in the library, churches.

## Motion system (all CSS, no GSAP, Lottie or scroll libraries)

**Tokens**

| Token | Value |
|---|---|
| `--duration-sm` | 110ms (link colour) |
| `--duration-md` | 260ms (buttons, header, menus) |
| `--duration-lg` | 480ms (images, accordions) |
| `--duration-xl` | 920ms |
| `--duration-xxl` | reveal animations, about 1s+ |
| `--ease-out` | `cubic-bezier(0.14, 0.875, 0.33, 0.915)`, used almost everywhere |
| `--ease-in-out` | `cubic-bezier(0.77, 0, 0.175, 1)` |

**Scroll reveals:** each section is a `.reveal-root`. Its animations start paused (`--play-state: paused`), and an IntersectionObserver adds `.is-active` to run them once. The reveal types:

- **`split-text`:** the headline is split into words, and each word goes from blurred and transparent to sharp. That's `blur(6px)` and opacity 0, to `blur(0)` and opacity 1, over 1.5s, with a 75ms stagger per word. **This is the signature effect.**
- **`fade-in`:** paragraphs move 0.5–0.75rem up and fade in, after a delay of about 0.7s, so the text follows the headline.
- **`cascade-in`:** children of a grid or list rise 0.75rem and fade, staggered 120ms each through a `--child-index` variable. A `cascade-fade` variant fades without moving.
- **`separator`:** divider lines draw from left to right (`scaleX` 0 to 1).

**Other motion:**

- **Header:** fixed, hides when scrolling down and returns when scrolling up. Its background and text colour switch at the light/dark section edges. The mega-menu panel morphs its width and position between menus.
- **Hero chat:** the messages appear one after another, then the status pill.
- **Metrics:** numbers count up from 0 when the section comes into view.
- **Hover:** cards change border colour and text opacity over 0.3s, arrows nudge, and images scale slightly over 480ms. FAQ panels open with a `grid-template-rows` transition.
- **Video:** the hero video fades in over its thumbnail, and the background video is muted and loops.

## Mapping to ReedArk

- **Motion we can reuse:** we already have `src/components/motion.tsx` and `src/components/landing/use-playback.ts`, which respects reduced motion. Add Parloa-style tokens (durations and the ease-out curve) to `globals.css`. Then build one reveal wrapper with split-text, fade, cascade and separator, all CSS with an IntersectionObserver, all turned off under `prefers-reduced-motion`.
- **Our hero's typed headline** could become the blurred word-by-word reveal. The hero card plays a short service moment: speech, then the verse detected, then on screen.
- **Our sections** (features, FAQ, ask-AI) would be regrouped into Parloa's order: hero, logos of churches using ReedArk, three numbered reasons, product visuals, testimonials from case-study churches, trust and privacy, then the dark CTA with live numbers.
- **Keep ours:** the brand green accent, our fonts, our light/dark themes and our components. Write wording for every church, not only the case-study ones.
