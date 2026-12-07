# Cycle 0 design spike — results (lead designer)

Spike code (throwaway, not in repo): scratchpad `design-spike/pages/forest.html` (`jackal()`, `ik()`).

| # | Candidate | Verdict | Why |
|---|---|---|---|
| 1 | Hindi font: Tiro Devanagari Hindi (Google Fonts); Martel, Noto Serif Devanagari also tried | keep | Literata has no Devanagari, so phones fall back to system sans. Tiro reads most book-like and pairs with Literata. |
| 2 | CSS `text-wrap: pretty` | keep | Fewer end-of-line hyphens on phone, fuller last line. Page count unchanged (phone 135, laptop 127). Firefox ignores it safely. |
| 3 | StPageFlip page curl (npm `page-flip`) | drop | Gradient shadow (glow-like), page becomes a DOM box covering the p5.brush stage, broken on phone portrait. Breaks rules. |
| 4 | Walking jackal: per-leg timing + 2-joint IK, all p5.brush (`wash` body, `charcoal` legs) | keep | Clear gait. Shape needs polish: curved back line, thicker neck, `2B` legs, bushy tail. |
| 5 | Paper texture via `brush.hatch` grain | drop | Too heavy, ignores colour alpha. |
| 5b | Sky: 3-5 large light textured washes (`fillTexture(0.95,0.7)`) over sky bands, palette colours only | keep | Paper-like texture, painted once per plate, no per-frame cost. |

## How to apply (kept items)
1. Tiro: add `&family=Tiro+Devanagari+Hindi` to the Google Fonts link. Hindi pages: `font-family: "Tiro Devanagari Hindi", "Literata", serif; line-height: 1.75;`, `hyphens: none`. Offline option: `@fontsource/tiro-devanagari-hindi` -> `vendor/`.
2. `text-wrap: pretty` on both `.page p` and `.measure p` (pagination measures `.measure`). Run `tests/check.py` after.
3. Jackal + sky washes: p5.brush code only, no install.

## Suggestions for later cycles
- Forest plate: round `far` canopy line, charcoal trunks + `mid` canopy, `leaf` undergrowth, light patches on ground as soft washes (no glow).
- Laptop (untried): faded plate wash out to the side margins so the whole screen feels like the scene.
- Forest scene needs a new `[data-scene=forest]` palette block (new entry; existing palettes untouched — owner allowed this).
