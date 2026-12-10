# Cycle 3: Reader polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Researcher ke 3 picks (T-014, T-015, T-016), do bugs (B-006, B-007) aur phone ka khaali sky (I-002) theek karna; saath mein Researcher Cycle 4 ke liye Hindi text ka licence pakka kare.

**Architecture:** Same app: plain `<script>` IIFE files on `window.AR`, p5.brush stage, Playwright checks (`tests/check_*.py`, `run(browser) -> list[str]`). Teen agents: `worker` banata hai, `reviewer` review + test karta hai, `researcher` saath mein chalta hai. Tasks ek ke baad ek, seedha `sprint` branch pe (ek hi worker, worktree nahi).

**Tech Stack:** JS (no bundler), p5.js 2.x + p5.brush, Python Playwright, openpyxl board.

**Spec:** `docs/superpowers/specs/2026-12-07-agent-sprint-design.md` + `docs/superpowers/specs/2026-12-08-three-agent-team-design.md`

## Owner decisions (2026-12-08)

- Do cycles: Cycle 3 = yeh plan; Cycle 4 = I2 AI scene tagging + Hindi Panchatantra book (licence pakka hone ke baad).
- T-016: purana rule (ek scene mein max ek surprise, do scenes lagataar nahi) hat gaya. Naya: har 6-8 text page pe ek surprise, bedtime mein har 10-12; kind scene ke mood se.
- Picked: T-014, T-015, T-016. Not picked: 3+ din wala recap (v2), "surprise kam rakho".

## Global Constraints

- `css/scenes.css` palette bilkul nahi badlega. Rang sirf `AR.paletteFor(scene)` se.
- Visuals sirf p5.brush; koi box, border-box card, shadow, blur, glow nahi.
- Code aasaan; har file ke upar header "Uses: / Adds:".
- Checks sirf jodte hain, kabhi dheele nahi. Owner ka naya rule (T-016) purane surprise check ko badalta hai: yeh owner ka faisla hai, dheela karna nahi.
- Worker aur reviewer sirf focused checks chalate hain; poora `python tests/check.py` (~9 min) sprint master chalata hai.
- Page turn pe 300 ms se lamba task nahi (purana long-task check).
- Owner jo padhta hai (board, reports) Hinglish; code, comments, commits English, trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. F7 strip lamba hua toh page ka text dhak sakta hai ya khiska sakta hai: Task 2 test, strip dikhne pe text lines ki jagah same aur overlap zero.
2. Surprise har 6-8 page pe aaye toh page turn pe jank: Task 3 test, surprise wale turns pe bhi long task nahi.
3. Sky art text ke peeche padhna mushkil kare: Task 5 contrast check (light, dark, bedtime).
4. Background painting ke time page turn atke (B-006): Task 4 frame-gap check.
5. Bedtime clock se on ho par screen dim na ho: Task 1, clock 22:00 aur toggle dono raaste.

---

### Task 1: T-015 Bedtime dim check

**Files:**
- Test: Create `tests/check_bedtime.py`
- Modify (sirf agar test fail ho): `css/reader.css:16-18`, `js/core/bedtime.js`

**Interfaces:**
- Consumes: `AR.root.dataset.bedtime`, `#bedToggle`, `AR.bedtime.apply()`.

- [ ] **Step 1: Test** `tests/check_bedtime.py` (`from check import PAGE, IGNORED, watch`), phone 390x844:
  - `day_mean`: clock 12:00 (`page.clock.install(time=...)` before `goto`), reader khol ke `Stage.isPainted(AR.sceneNames)` ka wait, screenshot; sky band `x 20..370, y 420..560` ka average luminance.
  - `night_mean`: same, clock 22:00, koi saved bedtime choice nahi. Assert `data-bedtime == "on"` aur `night_mean <= 0.85 * day_mean`.
  - `toggle_mean`: clock 12:00, `#bedToggle` click, 1.5 s ruko. Assert `toggle_mean <= 0.85 * day_mean`.
  - Text area `x 26..364, y 90..380` ka luminance bhi same rule.
- [ ] **Step 2:** Ek check akela chalane ka tareeka (har task mein yahi, `NAME` badal ke):
  `cd tests && python -c "from playwright.sync_api import sync_playwright; import check_bedtime as m; p = sync_playwright().start(); b = p.chromium.launch(); print(m.run(b) or 'NO PROBLEMS'); b.close(); p.stop()"`
  Dekho pass/fail. Pass hua toh Researcher wala "bright cream" galat tha: report mein likho, koi code change nahi. Fail hua toh Step 3.
- [ ] **Step 3 (sirf fail pe):** wajah dhoondho (filter kahan lagta hai, canvas pe lagta hai ya nahi), fix `css/reader.css` / `js/core/bedtime.js` mein, palette nahi.
- [ ] **Step 4:** Commit `test: bedtime dims the screen by clock and by switch (T-015)` (ya `fix: ...`).

### Task 2: T-014 F7 strip: scene label + last 2 sentences

**Files:**
- Modify: `js/features/last-time.js`, `css/last-time.css`, `index.html` (sirf agar strip ki jagah badle)
- Test: `tests/check_last_time.py`

**Interfaces:**
- Produces: `AR.lastTime.text(word) -> { label: string, sentences: string }` — `label = AR.sceneFor(para).label` (para = saved word wala paragraph), `sentences = lastSentences(word, 2)` (max 60 words, aage ka text kabhi nahi).
- `lastSentences(word, n)` same.

- [ ] **Step 1: Test** `check_last_time.py` mein: 9 ghante purana `lastSeen` seed, reader kholo. Assert:
  - strip ke text mein `AR.sceneFor(para).label` hai aur `lastSentences(word, 2)` exact (book `[0, word)` text se).
  - `#page` ki har text line ka `getBoundingClientRect` strip dikhne pe aur chhupne ke baad same (text khiska nahi), aur strip ka rect kisi text line se overlap nahi karta. Phone aur laptop dono.
  - Strip 3 lines se zyada nahi (`scrollHeight <= 3 * lineHeight`), koi ellipsis cut nahi jab text 60 words ke andar ho.
- [ ] **Step 2:** Test chalao: fail (aaj 1 sentence, label nahi, ek line).
- [ ] **Step 3:** Implement. Jagah worker ka design call hai: text ko dhake ya khiskaaye bina (jaise phone pe text ke neeche wale khaali sky mein, laptop pe page ke upar). Label chhota (Jost, `--page-muted`), sentences italic Literata. Box/background nahi. Tap se band, page turn se band, 5 s baad khud band (bedtime fade 1.2 s) — waise hi.
- [ ] **Step 4:** Test pass, `check_hooks`, `check_open` pass.
- [ ] **Step 5:** Commit `feat: last time strip shows the scene and the last two sentences (T-014)`.

### Task 3: T-016 Surprise rhythm

**Files:**
- Modify: `js/features/surprises.js`
- Test: `tests/check_surprises.py`

**Interfaces:**
- Produces: `AR.surprises.GAP = { day: [6, 8], bed: [10, 12] }`; `AR.surprises.plan(pages, rand, gap) -> { [pageIndex]: kind }` where `gap = [min, max]` in text pages. `AR.surprises.replan()` bedtime dekh ke `GAP.bed` ya `GAP.day` leta hai. `MOOD`, `shown` same.
- Plan rule: text pages ko order mein gino; pehla surprise `min..max` text pages ke baad, har agla pichle se `min..max` text pages baad (`rand` se). Kind = us page ke scene ka `MOOD`; `canShow` false (jaise room mein lamp) ya `memory` scene → agle text page pe khisko jo dikha sake, par agle slot se pehle tak. Hook pages kabhi nahi. `usedEps` aur "scene ke baad wala scene" rule hata do.
- Same rakho: Living Pages off ya reduced motion → koi surprise nahi; sirf forward animated turn pe (`i === old + 1`); stage pe, text ke upar kabhi nahi.

- [ ] **Step 1: Test** `check_surprises.py` update (owner decision likho comment mein): `plan(pages, seeded rand, [6, 8])` ke lagataar surprise pages ke beech text-page gap har baar `6..8` (canShow wala khisakna `<= max`); `plan(..., [10, 12])` ke gaps `10..12`; poori book mein day count `floor(textPages / 8) ..ceil(textPages / 6)`; hook page pe koi nahi; har kind scene ke `MOOD` se. Read-through: dikhe surprises ke beech ka gap `>= 6` text pages; surprise wale turns pe long task `< 300 ms`. Living Pages off check same.
- [ ] **Step 2:** Test fail (aaj plan alag signature).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Test pass.
- [ ] **Step 5:** Commit `feat: surprises come every 6 to 8 pages, 10 to 12 at bedtime (T-016)`.

### Task 4: B-006 background painting stall + B-007 fade test

Worker model: Opus (mushkil debugging). Pehle wajah dhoondho (`superpowers:systematic-debugging`), phir fix.

**Files:**
- Modify: `js/stage/stage.js` (paint queue), `js/stage/plates.js` (steps), jo wajah nikle
- Test: Create `tests/check_paint_jank.py`; `tests/check_sync.py` (B-007)

**Interfaces:**
- Consumes: `Stage.paintLog`, `Stage.isPainted(ids)`, `Stage.paintRest`.

- [ ] **Step 1: Test** `check_paint_jank.py`: phone, reader kholo (`#loading` hidden), turant `requestAnimationFrame` loop se frame gaps record karo jab tak `Stage.isPainted(AR.sceneNames)`; is dauraan har 700 ms ArrowRight. Assert max frame gap `< 300 ms` aur `max(Stage.paintLog) < 300`. Numbers print karo.
- [ ] **Step 2:** Chalao, gap numbers aur kaunsa step (`plateSteps` ka index) lamba hai, report mein likho.
- [ ] **Step 3:** Fix: lamba step todo (jaise `g.get()` / GPU readback, sky parts) ya page turn ke dauraan queue roko. Headless software GL mein 300 ms mumkin hi na ho toh NEEDS_CONTEXT, numbers ke saath; threshold khud mat badlo.
- [ ] **Step 4 (B-007):** `check_sync.py` mein case: unpainted scene mein fade shuru, fade ke beech plate paint ho jaaye → naya plate `shownPan()` pe banta hai, fade ke baad `platePan === pan === panFor(index)`, koi jump nahi.
- [ ] **Step 5:** `check_paint_jank`, `check_sync`, `check_open` pass.
- [ ] **Step 6:** Commit `fix: background painting no longer stalls page turns (B-006)` aur `test: new plate during a running fade (B-007)`.

### Task 5: I-002 Phone sky art

Task 4 ke baad (dono `plates.js` chhute hain).

**Files:**
- Modify: `js/stage/plates.js` (sky step)
- Test: Create `tests/check_contrast.py`

**Interfaces:**
- Consumes: `AR.paletteFor(id)` (sirf maujooda keys: `skyTop`, `skyBottom`, `cloud`, `cloudOp`, star/sun keys), `AR.WORLD`.

- [ ] **Step 1: Test** `check_contrast.py`: phone, scenes seafront, dark, idea (jump se), light/dark/bedtime: har `#page` text line ke rect ke peeche ke background pixels (text chhupa ke screenshot: `#page` `visibility: hidden`) ka luminance, text colour (`getComputedStyle(...).color`) se WCAG contrast. Assert min `>= 4.5`. Aaj pass hona chahiye (baseline numbers print).
- [ ] **Step 2:** Design (worker = lead designer): phone pe text ke neeche se hills tak ka khaali sky scene ke mood se bharo, p5.brush se: door ke halke cloud bands, din mein door ke pakshi, raat / dark / idea mein chaand + taare. Text ke peeche wala hissa bahut halka. Plate mein paint (static, pan ke saath chale). Naya rang nahi.
- [ ] **Step 3:** `check_contrast`, `check_sync` (seam), `check_paint_jank` pass. `python tests/screens.py capture <cycle folder>/shots/after-t5`, phone shots dekho.
- [ ] **Step 4:** Commit `feat: phone sky gets scene art below the text (I-002)`. Owner ko phone shots dikhenge merge se pehle.

### Researcher (Task 1 ke saath shuru, parallel)

- Hindi Panchatantra: public domain Devanagari text (5-10k words), source page aur licence pakka (anuvadak/lekhak ki mrityu ka saal, Wikisource licence tag). Pakka na ho toh 2 aur source.
- Cycle 4 prep: Devanagari pagination (hyphenation off, line break rules), Baloo 2 font (I-004) licence.
- Sirf generic queries. Report `research-report.md` (cycle folder), board rows report ke end mein; board sprint master likhta hai.

### Cycle 3 close

- [ ] Har task ke baad reviewer: PASS ya send back (max 2).
- [ ] Sprint master: poora `python tests/check.py` → `All checks passed.`
- [ ] Reviewer: `python tests/screens.py capture <cycle folder>/shots/c3-base`, phone + laptop shots (F7 strip, surprise, bedtime, sky art).
- [ ] Researcher: ADHD reader run (phone, bedtime, ek scene, 9 ghante seed).
- [ ] Owner: sky art phone shots dekhe aur haan bole.
- [ ] Board: T-014, T-015, T-016, B-006, B-007, I-002 Done (sha ke saath), Cycle 3 retro, Claude Sheet mirror, `sprint.xlsx` commit.
- [ ] `git merge --no-ff sprint` into `main`, `main` pe `check.py`, `main` push.
