# Cycle 4, step 1: the sample

Design: `docs/superpowers/specs/2026-12-10-cycle-4-flow-images-design.md` (approved).
Goal: sea-front + Father Brown from Flow, shown to the owner on phone and laptop. Stop there until the owner says yes.

## Part A: images (Claude desktop app, built-in browser)
1. Open Google Flow (`https://labs.google/fx/tools/flow`). The owner signs in; Claude never types a password.
2. Tell the owner: 3 images in the first batch (backdrop, strip, standing Father Brown), then 4 walking poses. Retries cost extra credits: ask before more than 2 retries of one image.
3. Choose image mode, 16:9 for images 1 and 2, portrait for Father Brown. One result per prompt.
4. Save to `design/flow/` under the names below.

**`seafront.png` (16:9)**
> Hand-painted watercolour storybook illustration, soft paper texture, muted limited colours, Edwardian English seaside, no text, no border. A calm sea-front in afternoon sun, seen straight on. The upper half is plain empty cream sky (#f3ecda to #efe2c2) with nothing in it. Just below the middle, pale sage hills (#a9bfae) and a soft orange sun (#f2a93b) low on the horizon, right of centre. Then a grey-green sea (#6f9e95). A few small Victorian seaside houses (#3e6658) with cream windows at the left. The bottom eighth is a flat, level, dark green path (#26453b) across the whole width. No people, no animals, no boats, no birds.

**`seafront-near.png` (16:9)**
> Hand-painted watercolour storybook illustration, soft paper texture, no text, no border. A long, low, level strip of dark green seaside grass tufts and a few simple railing posts (#26453b), seen straight on from the side, running the full width along the bottom fifth of the picture. Everything above it is flat plain magenta (#ff00ff), with no shadow or texture. No people.

**`brown-stand.png` (portrait)**
> Hand-painted watercolour storybook illustration. A short, round, gentle Edwardian Catholic priest, full figure from hat to shoes, side view facing right, standing still. Plain long black cassock, wide round black clerical hat, round kind face, a shabby furled black umbrella in his right hand. Same height as the picture, feet at the bottom edge. Flat plain magenta (#ff00ff) background, no ground, no shadow, no text.

**`brown-walk-1.png` to `brown-walk-4.png`** (give `brown-stand.png` as the reference image each time)
> The same man as the reference image: same face, hat, cassock, umbrella, size, painting style and flat plain magenta (#ff00ff) background. Side view facing right, walking: POSE. Feet at the bottom edge.

POSE: 1 "right leg forward, heel touching the ground" · 2 "legs passing, left foot lifted" · 3 "left leg forward, heel touching the ground" · 4 "legs passing, right foot lifted".

**Accept only if:** top half of the backdrop is empty and the path is level; the five Father Browns look like one man of one size.

## Part B: files
5. `tools/cut_images.py`: magenta to transparent (also clean the pink edge), trim, all five Father Browns to one height with feet on one line, write WebP to `img/`. Backdrop under 300 KB.

## Part C: trial page (throwaway)
6. `design/flow/sample.html`: backdrop, strip, Father Brown and one real page of text, at 390x844 and 1440x900. Clicking walks him one page (650 ms, 4 poses) and pans the backdrop. A transparent p5.brush canvas draws drifting gulls.
7. Screenshots in light, dark and bedtime. Measure text contrast (4.5:1 or more).
8. Show the owner. Yes: write the full Cycle 4 plan. No: change the prompts and retry.
