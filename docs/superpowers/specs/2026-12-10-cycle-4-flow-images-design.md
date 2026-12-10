# Cycle 4: Flow images + p5.brush emotion (design)

Status: approved by the owner 2026-12-10.

## Why
The owner wants the scenes to look more beautiful (I-005). Google Flow images give the beauty; p5.brush gives the emotion on top.

## Goals
- 8 scenes shown as Flow images, with Father Brown walking on page turns.
- p5.brush adds one clear feeling per scene.
- No scene painting at run time. Expected to fix B-009 (opening freeze) and B-010 (page-turn stall without a GPU); check.py must prove it.

## Not in this cycle
Hindi book, scene tagging (Cycle 5). No change to the palette, text layout or page rhythm.
Failure would be: text harder to read, page turns slower, or Father Brown looking like a different man on each page.

## Approaches
- A. Images as plain page layers, p5.brush removed. Fastest, but loses the hand-drawn life.
- B. Images loaded inside p5. Opened from file://, WebGL cannot use image files directly; they would have to be embedded as text. Heavy.
- **Picked by the owner (2026-12-10): both.** Images are plain page layers (as in A); a transparent p5.brush canvas sits on top for emotion only. This also avoids B's file:// problem.

## Layers, back to front
1. `--sky-top` / `--sky-bottom` colours (as today).
2. Backdrop image. Its empty sky fades into layer 1, so text always sits on a calm colour. Pans while Father Brown walks, as today (`AR.panFor`).
3. Near strip image (grass, railings, floor). Moves faster than the backdrop.
4. Father Brown image: standing pose plus 4 walking poses, swapped in step with the page turn (`AR.TURN_MS`).
5. p5.brush canvas, transparent: emotion and surprises. It stops drawing when nothing moves.
6. Text and menu (as today).

Bedtime and dark mode dim all image layers with the existing `#stage` brightness rule.

## Scenes and feelings
| Scene | Image | p5.brush feeling |
|---|---|---|
| seafront | Sea-front of a Victorian seaside town, afternoon sun | calm: gulls drift |
| memory | Same coast in pale sea-mist, a faint tall man | uncertainty: slow mist strokes |
| wind | Same coast, grass bent by wind | unrest: leaves and quick wind strokes |
| twilight | Shabby narrow street by the sea, orange dusk | loneliness: birds going home |
| room | Lodger's room, overturned, grey window light | curiosity: dust in the light |
| dark | Same room, almost night, bare trees at the window | dread: dark charcoal strokes creep in from the sides, below the text |
| idea | Same room, one lamp lit | surprise: a few warm sparks by the lamp |
| release | Same room, full warm lamplight | joy: one burst of bright paint flecks on entry |

- Emotion strokes use the scene's palette colours, stay below the text, and have no boxes, blur or glow.
- Bedtime slows them. Reduced motion turns them off.
- Surprises (every 6-8 pages, 10-12 in bedtime) stay p5.brush instead of images, because they need to move. They appear beside Father Brown, not in the corner. The mist one is redrawn (B-012).

## Making the images
- Tool: Flow in the Claude desktop app's browser. The owner signs in. Flow credits are the owner's; Claude says how many images it is about to make before each batch.
- Prompts describe the picture only: no personal details, no book text.
- Shared style line, in every prompt: "hand-painted watercolour storybook illustration, soft paper texture, muted limited colours, Edwardian English seaside, no text, no border".
- Backdrops: 16:9, at least 1920 px wide, upper half plain empty sky or wall, ground line at the same height in all 8. Prompts name the scene's palette colours.
- The four room images start from the same room image, so only the light changes. The same for seafront, memory and wind.
- Father Brown and near strips: on a flat plain background, cut out by a script.
- Originals go in `design/flow/` (not shipped), finished WebP files in `img/`. Target: under 300 KB per backdrop, under 3 MB in total.

## Order of work
1. **Sample:** seafront backdrop, near strip and Father Brown (5 poses), shown to the owner as phone and laptop screenshots. Nothing else is made until the owner likes it. If Father Brown's poses do not match, fall back to one standing image that bobs gently while he walks.
2. Image layers replace the painted plates.
3. The other 7 scenes.
4. Emotion strokes and surprises.
5. Waiting screen: the opening image and Father Brown walking; it closes as soon as the first images are loaded.
6. Bugs B-008 and B-011.

## Checks
- `tests/check.py` passes on the real GPU **and** without a GPU.
- New check: every scene's images load, and page text keeps at least 4.5:1 contrast over them. (Bedtime twilight is about 3.4:1 today; if the fixed palette cannot reach 4.5:1 there, ask the owner.)
- Old checks for plate painting go only together with the painting code; the rest stay.

## The builder's calls
File names, exact sizes, cut-out method, stroke details.

## CLAUDE.md change (approved and done 2026-12-10)
CLAUDE.md line "Use p5.brush for all visuals" becomes "Flow images for scenes; p5.brush for emotion and surprises".
