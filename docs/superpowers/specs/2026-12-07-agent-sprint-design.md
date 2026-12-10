# Agent sprint: finish Ambient Reading P1 with a simulated dev team

Date: 2026-12-07 · Owner: Hardik

## Intent and why

The owner wants the rest of the product built the way a real software team works: a sprint board,
clear roles, builders whose work is reviewed by someone stronger, testers, research, and a real
user check after every cycle. The point is quality and traceability, not speed: every change is
planned, reviewed, tested and logged, and the code ends up clean, commented and easy to walk through.

## Goals

1. Folder cleanup: split the 4 flat files into clear folders, every file commented at the top.
2. Ship F6 small surprises, F7 "Last time" card, I2 AI scene tagging for other books, I3 open-book wait,
   and a second demo book: a small Hindi Panchatantra with forest scenes and a walking animal.
3. Sprint board in Excel (`sprint/sprint.xlsx`) that the owner can open and follow, mirrored to the Claude Sheet tracker.
4. Every cycle: researcher findings and an ADHD reader report, turned into tasks or bugs on the board.
5. `python tests/check.py` passes at the end of every cycle; each finished task is one commit on `sprint`.

## Non-goals

- v2 ideas (learned pace, "you were here", eye tracking, loading scene, saved designs, attention-driven repaint).
- Accounts, servers, payments, push notifications.
- A build system or bundler.

## Anti-goals (failure even if it "works")

- Palette in `styles.css` (`[data-scene=...]` vars) changed.
- Visuals not made with p5.brush, or boxes / blur / glow added.
- Clever, hard-to-read code; files without a header comment.
- Tests weakened or skipped to get green.
- Agents guessing on product questions instead of asking the owner.
- Usage limit burned on agents talking to each other with nothing built.

## Constraints

- Project rules in `CLAUDE.md` hold for every agent.
- The app runs from `file://` (tests open `index.html` directly). ES modules do not load over
  `file://`, so the folder split must use plain `<script>` tags in order, each file adding to one
  global namespace (e.g. `window.AR`). No bundler.
- p5.brush for all visuals; palette fixed; layout changes fine.
- Weekly usage limit. All agent output in caveman style (terse). Sonnet for building and testing,
  Opus only for planning and review.
- Browser for agents = Playwright (Python, installed). `openpyxl` must be installed for the board.
- Commits on the `sprint` branch, pushed after each finished task. Merged into `main` at the end of each green cycle.

## Approaches

| | How | Trade-off |
|---|---|---|
| A. Sequential cycles, main session as sprint master | Roles run one after another each cycle | Cheapest, easy to follow, slower |
| B. Parallel developers in git worktrees | Each dev in own worktree, merged at cycle end | Faster, 2–3× usage, merge clashes on flat files |
| C. Scheduled loop | Timer starts the next cycle; survives limit resets | Less hands-on control between cycles |

**Picked by owner: A for cycle 1 (folder cleanup), then B for feature cycles, with C driving the
loop.** Why: the cleanup touches every file, so it must be sequential; after it, features live in
separate folders and can be built in parallel; the loop keeps work going across usage-limit resets.

## Roles (decided by owner; models and tools are my call)

| Role | Agent | Model | Job |
|---|---|---|---|
| Sprint master | main session | Opus | Runs cycles, updates board, asks owner, commits, pushes |
| Architect | general-purpose | Opus | Folder layout, task split, interfaces between files |
| Principal engineer | caveman:cavecrew-reviewer | Opus | Reviews every diff before commit; can send back |
| Developer (1–2) | general-purpose, worktree in B | Sonnet | Builds a task |
| Junior developer | caveman:cavecrew-builder | Sonnet | Small edits: comments, renames, one-file fixes |
| Tester 1 | general-purpose | Sonnet | Runs `tests/check.py`, adds checks for new work |
| Tester 2 | general-purpose | Sonnet | Manual-style Playwright run: screenshots phone + laptop, finds visual/flow bugs |
| Researcher | general-purpose (web search + Playwright) | Sonnet | Tests the product and checks independently whether the idea is solid; suggests changes |
| Lead designer | general-purpose (web search + Playwright + p5-brush skill) | Opus | Owns the look: reviews screenshots each cycle, researches design tools, libraries and references (web search), proposes visual improvements and designs new scenes (forest, jackal). Uses the reference images in `desgin/` (renamed `design/` in the folder cleanup). Any new tool or library goes on the Ideas sheet for owner approval; p5.brush and the palette rule still hold. Signs off visual tasks with the principal engineer |
| ADHD reader | general-purpose (Playwright) | Sonnet | Persona: adult with ADHD, low focus, reads at night on a phone. Uses the app for one scene, reports where attention dropped and what pulled them back |

## Cycle 0: design tools spike (owner request)

Before cycle 1 the lead designer searches the web for design tools and libraries that could make
the app look better (scene painting, textures, type, motion, Devanagari type). Each candidate is
tried in a throwaway page in `scratchpad`, opened in the browser (Playwright) and compared by
screenshot against today's look. Kept only if clearly better and it fits the rules (p5.brush for
visuals, palette unchanged); a tool that would replace p5.brush or change the palette goes to the
Ideas sheet for the owner. Anything installed and not kept is uninstalled. Findings go on the
Research sheet in Hinglish. Then cycle 1 starts automatically.

## Cycle

1. Plan: sprint master picks tasks from the board; architect splits them and names files touched.
2. Build: developers (parallel in B) and junior dev.
3. Test: tester 1 and tester 2. Failures become bugs on the board.
4. Review: principal engineer (code) and lead designer (look, from phone + laptop screenshots). "Send back" returns the task to Build (max 2 rounds, then owner decides).
5. Commit and push each passed task; board updated.
6. ADHD reader and researcher report; findings become new tasks/bugs marked "proposed".
   The owner approves proposed items before they enter a cycle.
7. Merge `sprint` into `main` and push (only if tests pass), so the owner can test.
8. Retro line on the board; loop schedules the next cycle.

Stop when all goal tasks are Done, open bugs are zero or owner-deferred, and tests pass.

## Board (`sprint/sprint.xlsx`)

- **Tasks:** ID, Title, Role, Owner agent, Status (Todo / In progress / Review / Done / Proposed),
  Cycle, Files, Notes.
- **Bugs:** ID, Found by, Steps, Severity, Status, Fixed in commit.
- **Cycles:** Cycle, Dates, Goal, Done, Retro.
- **Research:** Date, Source/finding, Suggestion, Decision.
- **Reader reports:** Cycle, Where attention dropped, What helped, Resulting task IDs.
- **Ideas:** ID, Date, Proposed by (owner or agent), Idea, Why, Status (New / Picked / Later / No),
  Task ID. The owner adds rows any time. At the start of each cycle the sprint master reads new
  ideas; the architect sizes them; the owner marks which to pick, and picked ideas become tasks.
  Agents never pick an idea by themselves.

Written by a small script `sprint/board.py` (openpyxl) so every agent updates it the same way.

## Folder layout (proposal; architect finalises in cycle 1)

```
index.html
css/        base.css, scenes.css (palette, untouched), reader.css
js/core/    settings.js, streak.js, bedtime.js
js/reader/  pagination.js, reader.js, library.js
js/stage/   stage.js (p5.brush), plates.js, hero.js, particles.js
js/features/ surprises.js (F6), last-time.js (F7)
data/  story.js  tools/  tests/  vendor/  sprint/  docs/
```

## Left to the builder

File split details, test design for new features, exact surprise list for F6 within the
"never on every page" rule, Excel styling.

## Owner decisions (after builder check)

- **Board:** `sprint/sprint.xlsx` and the Claude Sheet tracker (6e56b100-…) both kept in sync.
  The Sheet is updated through the Claude Docs connector after each cycle.
- **Push:** agents commit and push each task to a `sprint` branch. At the end of every cycle, once
  all its tasks passed review and `tests/check.py` passes on `sprint`, the sprint master merges
  `sprint` into `main` and pushes, so the owner can test `main`. A cycle with failing tests is not
  merged; the board says why.
- **I3 open-book wait:** both: paint the starting scene first and open the book, paint the rest in
  the background; and a waiting screen that holds attention (book's first line, Father Brown
  walking in place, progress filling).
- **I2 AI scene tagging:** for this demo a Claude agent in the session reads a new book and writes
  its scene list (scene id from the existing scenes, label, first words of the starting paragraph)
  into a per-book list used by `tools/build_story.py`. No API key. Automation later.

- **Language:** everything the owner reads (board rows, cycle summaries, research and reader
  reports, chat) is in Hinglish. Code, comments, commits and paths stay in English.

## Calls made by the sprint master (owner may correct)

- Model override per agent is allowed: Opus plans and reviews, Sonnet builds and tests.
- Folder split is behaviour-preserving: `tests/check.py` passes before and after, and tester 2
  compares phone + laptop screenshots before/after. Tests may get path updates only; no check
  removed or loosened.
- Order after cleanup: F7, F6, I3, I2, then the Hindi Panchatantra book.
- F6 surprises (owner changed 2026-12-08: now one every 6-8 text pages, 10-12 at bedtime; the per-scene rule below is replaced): at most one per scene, never two scenes in a row, random page in the middle of the
  scene, drawn with p5.brush on the stage only (never over text), off when Living Pages is off,
  rarer in bedtime mode. List: fox crossing, lamp flicker, a second bird flock, falling star (night).
- F7 "Last time" card: on reopening after 8+ hours away, one card above the page with the current
  scene label and the last 2 sentences the reader read (text from the book only, no AI). Dismiss
  with a tap or by turning the page.
- Researcher uses web search with generic queries only; no project details or private data sent out.
- Loop (C): each wake runs the next cycle only from tasks the owner approved; state lives in the
  board, so a cycle stopped by the usage limit resumes from it.
- Second book for I2: the Panchatantra in Hindi (see below), so I2 is proven on it.

## Hindi Panchatantra book (owner request, after I2)

- **Text:** a small public-domain Hindi Panchatantra in Devanagari (a few stories, about 5–10k
  words). Source must be clearly public domain, e.g. Hindi Wikisource; the researcher checks the
  licence and records it on the board before any text is added. No modern copyrighted translation.
- **Library:** second book in the library next to Mr Glass; each book keeps its own position,
  marks and scenes.
- **Reader:** Devanagari font (open licence, bundled in `vendor/` or loaded like the current web
  font with an offline fallback), pages split correctly for Hindi (no English hyphenation), tests
  run on both books at phone and laptop size.
- **Scenes:** new p5.brush scenes for the fables (e.g. forest, riverbank, village, night jungle),
  each with its own new `[data-scene=...]` palette entry. Existing palette entries stay untouched.
- **Character:** a walking animal (e.g. a jackal) drawn with p5.brush in place of Father Brown for
  this book, same walk-on-page-turn behaviour.
- **Tagging:** scene changes for this book done by the I2 Claude agent.
