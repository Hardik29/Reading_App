# Sprint setup + Cycle 1 (folder cleanup) Implementation Plan

> **Agents ke liye:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development (recommended) ya superpowers:executing-plans use karo, task-by-task. Steps checkbox (`- [ ]`) se track hote hain.

**Goal:** Sprint board aur branch set karna, phir 4 flat files ko saaf, commented folders mein todna, bina behaviour ya look badle.

**Architecture:** Koi bundler nahi hai; app `file://` se chalta hai, isliye har file ek simple `<script>` hai jo order mein load hoti hai. Saari files ek global namespace `window.AR` share karti hain. Har file ke top pe header comment: file kya karti hai, `AR` se kya use karti hai, `AR` mein kya add karti hai. Behaviour ko `tests/check.py` aur ek naya screenshot compare pakka karte hain (split se pehle baseline liya jayega).

**Tech Stack:** HTML/CSS/JS (no build), p5.js 2.x + p5.brush, Python 3.13 + Playwright, openpyxl, Pillow.

**Spec:** `docs/superpowers/specs/2026-12-07-agent-sprint-design.md`

Feature cycles (F7, F6, I3, I2, Hindi Panchatantra) ka apna plan hoga, jo architect har cycle ke start mein isi spec se likhega.

## Global Constraints (har task pe lagu)

- `[data-scene=...]` palette vars: byte-for-byte same rahenge (sirf apni file mein move honge, edit nahi).
- Saare visuals p5.brush se; koi box, blur ya glow nahi.
- ES modules ya bundler nahi: `index.html` mein simple `<script src>`, fixed order.
- Har JS/CSS/Python file ke top pe header comment (kya karti hai; JS mein "uses AR.x / adds AR.y" bhi).
- Har task ke baad `python tests/check.py` ko `All checks passed.` print karna hai. Tests mein sirf path update allowed; koi check hatana ya dheela karna mana hai.
- Commits `sprint` branch pe, har task ke baad push. Cycle ke end mein tests pass hon toh hi `sprint` → `main` merge aur push.
- Owner jo padhega (board rows, summaries) woh Hinglish mein; code, comments, commits English mein.
- Saare agents ka output short (caveman style).

## Review Focus (yeh cheezein sabse zyada tootne ka darr)

1. Script order: koi file `AR.x` use kare usse pehle jo file use define karti hai woh load na ho → blank page. `check.py` ka "no script errors" isse pakadta hai (Task 2–5).
2. Split se pehle ki saved settings (`localStorage["ambient-reading"]`: streak, bedtime, word, marks) phir bhi load honi chahiye. Task 5 ka test purani format ki settings daal ke check karta hai ki reader saved word pe khulta hai.
3. Phone aur laptop pe look same, light, dark aur bedtime mein. `tests/screens.py` diff pakka karta hai (Task 1 mein bana, Task 2–5 mein use).
4. Padhte waqt window resize → pages dobara bante hain aur plates repaint hote hain. Task 4 ka test: 390 → 1280 resize, koi script error nahi aur `#pageNum` sahi.
5. `tools/build_story.py` story wahi likhe jahan se `index.html` load karta hai (Task 5).

---

### Task 0: Sprint branch aur board

**Files:**
- Create: `sprint/board.py`, `sprint/sprint.xlsx` (generate hogi), `tests/test_board.py`

**Interfaces:**
- Produces: CLI `python sprint/board.py init` (6 sheets banata hai agar nahi hain, purani rows kabhi nahi mitata); `python sprint/board.py add <sheet> key=value ...` (row add, auto ID jaise `T-001`, `B-001`, `I-001`, `R-001`); `python sprint/board.py set <sheet> <ID> key=value ...`; `python sprint/board.py list <sheet> [status=...]` (har row ek line mein).
- Sheets aur columns bilkul spec ke "Board" section jaise: Tasks, Bugs, Cycles, Research, Reader reports, Ideas.

- [ ] **Step 1:** Owner wala check: `python -c "import openpyxl, PIL"` kuch print na kare. Fail ho toh ruko aur owner se `python -m pip install openpyxl pillow` chalwao.
- [ ] **Step 2:** `main` se `git checkout -b sprint`.
- [ ] **Step 3: Failing test** `tests/test_board.py` (simple asserts, env `BOARD_PATH` se temp copy pe chalta hai): `init` do baar chalane pe bhi 6 sheets aur headers double nahi; `add Tasks Title=x` → `T-001`, dusri baar → `T-002`; `set Tasks T-001 Status=Done` ke baad `list Tasks Status=Done` ek row print kare jismein `T-001` ho.
- [ ] **Step 4:** `python tests/test_board.py` chalao → fail (board.py nahi hai).
- [ ] **Step 5:** openpyxl se `sprint/board.py` banao; header row bold aur frozen; `BOARD_PATH` env default `sprint/sprint.xlsx` ko override kare.
- [ ] **Step 6:** `python tests/test_board.py` → `board ok`.
- [ ] **Step 7:** `python sprint/board.py init`, phir sprint load karo: is plan ke Task 1–5 + design spike ke liye T-001..T-006, aur aage ke tasks F7, F6, I3, I2, Hindi book (Status Todo, Cycle 2+). Titles aur notes Hinglish mein.
- [ ] **Step 8:** Sprint master yahi rows Claude Sheet tracker mein bhi daalega (Claude Docs connector se; code nahi).
- [ ] **Step 9:** Commit `sprint: add sprint board`, `sprint` push.

### Task 1: Screenshot baseline

**Files:**
- Create: `tests/screens.py`

**Interfaces:**
- Produces: `python tests/screens.py capture <dir>` PNGs save karta hai; `python tests/screens.py compare <dirA> <dirB>` har shot ki ek line print karta hai aur exit 1 karta hai agar kisi shot ka mean pixel difference 1.0 se zyada ho (0–255 scale).
- Shots, har ek 390x844 aur 1280x800 pe, `reduced_motion="reduce"` ke saath (birds aur walking band) aur fixed `localStorage` seed (started, word 0, bedtime off jab tak naam mein na ho): `library`, `page-2`, `hook-page` (scene 1 ka end page), `dark-page-2`, `bedtime-page-2`.

- [ ] **Step 1:** `tests/screens.py` likho (Playwright + Pillow `ImageChops.difference` → `ImageStat` mean).
- [ ] **Step 2:** `python tests/screens.py capture <scratchpad>/base` do baar, `base` aur `base2` mein; `compare base base2` pass hona chahiye (matlab shots stable hain). Na ho toh limit utni hi badhao jitni zaroori ho, aur file header mein reason likho.
- [ ] **Step 3:** Commit `test: screenshot compare for refactors`, push.

### Task 2: CSS ko `css/` mein

**Files:**
- Create: `css/scenes.css` (`:root, .scene-probe` block aur saare `[data-scene=...]` rules, as-it-is move), `css/base.css` (theme vars, html/body, app column, menus), `css/library.css` (library + preparing), `css/reader.css` (reader, page, hook page, stage, loading, nav, bedtime)
- Delete: `styles.css`
- Modify: `index.html` ke `<link>` is order mein: base, scenes, library, reader.

- [ ] **Step 1:** Rules move karo; cascade order purani file jaisa hi rahe (baad wale rules baad mein).
- [ ] **Step 2:** Palette check: `git show main:styles.css` ka palette block aur `css/scenes.css` ka block same ho (extracted lines ka diff empty).
- [ ] **Step 3:** `python tests/check.py` → `All checks passed.`; `after` capture karo aur `compare base after` pass.
- [ ] **Step 4:** Principal + designer review, commit `refactor: split styles into css/`, push.

### Task 3: Stage (`art.js`) ko `js/stage/` mein

**Files:**
- Create: `js/stage/palette.js` (`AR.paletteFor(sceneId) -> object`), `js/stage/brushes.js` (`AR.paint = { fillShape, washShape, strokeLine, circlePts, blobPts, hillPoints }`, args aaj jaise hi; global sirf `brush`, aur jahan zaroorat ho p5 instance pehle arg `p` mein), `js/stage/plates.js` (`AR.paintPlate(p, sceneId, view) -> p5.Image`, `view = { scale, top }`), `js/stage/figures.js` (`AR.drawNear(p, pal, view)`, `AR.drawHero(p, pal, pose)`, `AR.particles = { spawn(kind, now, view), draw(p, pal, now, slow), clear(), count() }`), `js/stage/stage.js` (sketch, frame loop, queue, aur `window.Stage` API bilkul aaj jaisa: `walk, standAt, setScene, prepare, paintAll, isPainted, setAmbient, setBedtime, fit`)
- Delete: `art.js`
- Modify: `index.html` scripts: p5, p5.brush, story, `js/stage/palette.js`, `brushes.js`, `plates.js`, `figures.js`, `stage.js`, phir app.

- [ ] **Step 1:** Code move karke todo; badlaav sirf itna ki closure variables ki jagah `p`/`view`/`pose` pass ho. `window.Stage` ka signature same.
- [ ] **Step 2:** `python tests/check.py` pass; `compare base after` pass.
- [ ] **Step 3:** Review, commit `refactor: split stage into js/stage/`, push.

### Task 4: Reader (`app.js`) ko `js/core/` aur `js/reader/` mein

**Files:**
- Create:
  - `js/core/settings.js`: `AR.settings` (defaults + load), `AR.save()`, `AR.dateKey(date) -> "YYYY-MM-DD"`, `AR.$(id)`, `AR.root`.
  - `js/core/streak.js`: `AR.streak = { finishScene(), doneToday() -> bool, current() -> number, libraryText() -> string }` (aaj ke functions, naam sirf zaroorat pe badle).
  - `js/core/bedtime.js`: `AR.bedtime = { apply(), periodKey() }`; `#bedToggle` jodta hai; 60 s ka interval.
  - `js/reader/scenes.js`: `window.STORY` se scene list → `AR.scenes`.
  - `js/reader/pagination.js`: `AR.paginate() -> pages[]` (PAGE_FILL 0.55, half page).
  - `js/reader/pages.js`: `AR.reader = { pages, index }` state, `AR.render(i)`, `AR.goTo(i, animate, walkOnJump)`, `AR.nextScene()`, `AR.prevScene()`.
  - `js/reader/controls.js`: tap, swipe, keys, slider, mark button.
  - `js/reader/menu.js`: Aa menu: font size, dark page, Living Pages.
  - `js/reader/library.js`: library aur preparing views, `AR.showView(name)`, `AR.openReader()`.
  - `js/main.js`: start-up (sirf purana "start" section).
- Delete: `app.js`
- Modify: `index.html` script order: core/settings, core/streak, core/bedtime, reader/scenes, reader/pagination, reader/pages, reader/library, reader/controls, reader/menu, main.

- [ ] **Step 1: Pehle test** `tests/check.py` mein: naya check "resize mid-read": phone size pe reader kholo, viewport 1280x800 karo, 600 ms ruko, assert koi script error nahi aur `#pageNum` `^\d+ / \d+$` se match kare. `main` code pe chalao → pass (aaj ka behaviour pakka karta hai).
- [ ] **Step 2:** Code move karke todo; shared state sirf `AR` ke through.
- [ ] **Step 3:** `python tests/check.py` pass; `compare base after` pass.
- [ ] **Step 4:** Review, commit `refactor: split reader into js/core and js/reader`, push.

### Task 5: Data, tools, naam, docs

**Files:**
- Move: `story.js` → `data/story.js`; `desgin/` → `design/`.
- Modify: `tools/build_story.py` ka output path → `data/story.js`; `index.html` script src; `README.md` aur `CLAUDE.md` ke "Files" sections naye layout pe; har file ka header comment check.
- Test: `tests/check.py` naya check "old settings load": `localStorage` mein `{"started":true,"word":500,"streak":{"count":3,"last":"2026-12-06","freezes":0},"bedtime":null}` daalo, reader kholo, assert dikhaye gaye page ka `pages[k].word <= 500` (`AR.reader` se padho) aur koi script error nahi.

- [ ] **Step 1:** "old settings load" check add karo; chalao → pass.
- [ ] **Step 2:** Moves aur path updates; `python tools/build_story.py` `data/story.js` dobara banaye, koi diff nahi.
- [ ] **Step 3:** `python tests/check.py` pass; `compare base after` pass.
- [ ] **Step 4:** Junior dev pass: har file mein header comment; jin files mein nahi hai unka `grep -L` kuch na de.
- [ ] **Step 5:** Review, commit `refactor: data/ and design/ folders, docs`, push.

### Cycle 1 close

- [ ] Testers: poora `check.py` + `screens.py compare`; ADHD reader persona run (phone, bedtime on, ek scene) → Reader reports sheet; researcher ki findings → Research sheet.
- [ ] Board: tasks Done, Cycles mein retro row (Hinglish); Claude Sheet mein bhi mirror.
- [ ] `sprint` → `main` merge (`git merge --no-ff sprint`), `main` pe `check.py` chalao, `main` push.
- [ ] Agla cycle schedule (loop); architect F7 ka plan likhega.
