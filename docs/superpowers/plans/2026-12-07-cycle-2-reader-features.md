# Cycle 2: Last time card, small surprises, open-book wait + reader bugs — Implementation Plan

> **Agents ke liye:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development (recommended) ya superpowers:executing-plans use karo, task-by-task. Steps checkbox (`- [ ]`) se track hote hain. Is cycle mein execution approach B hai: parallel git worktrees (neeche "Parallel groups" dekho).

**Goal:** Wapas aane wale reader ko "Last time" card (F7), scene ke mood se jude chhote surprises (F6), aur tez book opening + behtar intezaar screen (I3) dena; saath mein ADHD reader ke bugs B-003/B-004/B-005 aur junior polish B-001/B-002 theek karna.

**Architecture:** Plain `<script src>` files, sab `window.AR` share karti hain (cycle 1 jaisa). Features ek dusre ki files na chhuein, isliye Task 1 pehle do chhote "joint" banata hai: `AR.pageHooks` (har page dikhne ke baad callbacks) aur `tests/check_*.py` auto-discovery (har feature ka check apni file mein). Naye features `js/features/` mein; stage ka drawing `js/stage/` mein hi rahega.

**Tech Stack:** HTML/CSS/JS (no build), p5.js 2.x + p5.brush, Python 3.13 + Playwright, openpyxl, Pillow.

**Spec:** `docs/superpowers/specs/2026-12-07-agent-sprint-design.md` (khaas karke "Calls made by the sprint master": F6 aur F7 ke rules, aur "Owner decisions": I3). Design notes: `docs/design/2026-12-07-design-spike.md`.

## Owner ke sawaal (default ke saath; plan default pe chalta hai, ruka nahi)

1. **B-003 title:** reader header mein kaunsa naam? **Default:** header (`#barTitle`) = `The Absence of Mr Glass`, library card jaisa. Collection ka naam "The Wisdom of Father Brown" sirf cover page ki chhoti line (`.series`) aur cover pe `#barSub` mein rahega.
2. **F7 "card" ka look:** owner rule hai "no boxes". **Default:** card koi box nahi (na border, na shadow, na alag background) — page ki jagah pe text-only panel, hook page jaisa type. Card dikhne tak neeche ka page text chhupa rahega. Tap = card hatao (page nahi badalta); page turn = card hatao aur page badlo.
3. **B-005 Aa menu phone pe:** **Default:** chhoti screen (`max-width: 560px`) pe menu neeche se "bottom sheet" ki tarah khulega, stage strip ke upar, text ke upar nahi. Laptop pe jaisa hai waisa.
4. **F6 kitni baar:** **Default:** har scene ke liye 50% chance (bedtime mein 25%), lagaatar do scenes mein kabhi nahi, ek scene mein max ek. 11 scenes mein lagbhag 3 surprises.
5. **I3 target:** **Default:** headless phone pe text 8 s ke andar dikhe (aaj ~20 s). Asli phone pe isse tez hona chahiye.

## Is cycle mein nahi

- Reader feedback "page turn pe painting nahi badalti, upar aadha screen khaali" — Task 7 (T-013) page turn pe poora backdrop (upar ka aadha bhi) page ke saath khiskata hai; F6 thoda aur. Baaki bade stage changes (naye elements upar ke aadhe mein) lead designer ka next-cycle idea, Ideas sheet pe.
- AI summary for F7 (spec: "no AI summary yet").
- I2 tagging, Hindi book (Cycle 3).

## Global Constraints (har task pe lagu)

- `css/scenes.css` ka palette (`[data-scene=...]` vars) byte-for-byte same. Is cycle mein koi naya entry nahi chahiye.
- Saare visuals p5.brush se; koi box, blur ya glow nahi (stage pe bhi, F7 card pe bhi).
- ES modules ya bundler nahi: `index.html` mein simple `<script src>`, fixed order.
- Har JS/CSS/Python file ke top pe header comment (kya karti hai; JS mein "Uses: AR.x / Adds: AR.y" bhi). Nayi file bhi.
- Har task ke baad `python tests/check.py` ko `All checks passed.` print karna hai. Checks sirf add honge; koi check hatana ya dheela karna mana hai.
- `tests/screens.py compare` sirf refactor ke liye hai. Har task mein likha hai ki baseline re-capture hoga ya compare pass hona chahiye.
- Commits `sprint` branch pe, har task ek commit, phir push. Kabhi force-push nahi. `CLAUDE.md` commit nahi hoga.
- Owner jo padhega (board rows, summaries) woh Hinglish mein; code, comments, commits English mein.
- Saare agents ka output short (caveman style).
- Spoiler-safe: reader ko sirf current ya pichla text/scene dikhe, aage ka kabhi nahi (sirf hook page ka teaser, jo pehle se design hai).

## Parallel groups (approach B)

| Group | Tasks | Kab | Files (disjoint within group) |
|---|---|---|---|
| 0 | Task 1 | akela, sabse pehle | `index.html`, `js/core/settings.js`, `js/reader/pages.js`, stubs, `tests/check.py`, `tests/screens.py` |
| A | Task 2, Task 3, Task 4, Task 5 | Task 1 push hone ke baad, 4 worktrees parallel | T2: `js/reader/pages.js`, `css/base.css`, `tests/check_bugs.py` · T3: `js/features/last-time.js`, `css/last-time.css`, `tests/check_last_time.py` · T4: `js/stage/stage.js`, `js/stage/plates.js`, `js/reader/library.js`, `index.html` (sirf `#loading` block), `css/reader.css` (sirf loading section), `tests/check_open.py` · T5: `sprint/board.py`, `tests/test_board.py` |
| B | Task 6 | Task 4 merge hone ke baad (dono `js/stage/stage.js` chhoote hain) | `js/features/surprises.js`, `js/stage/surprise-art.js`, `js/stage/stage.js`, `tests/check_surprises.py` |
| C | Task 7 | Task 6 merge hone ke baad (wahi `js/stage/stage.js`; Task 4 ka queue aur Task 6 ka `Stage.surprise` bhi isi file mein) | `js/stage/stage.js`, `js/stage/brushes.js`, `js/stage/plates.js` (sirf mist step), `js/reader/pages.js` (sirf `goTo`), `css/reader.css` (sirf `.turn-next`/`.turn-prev`), `tests/check_sync.py` |

Har worktree `sprint` ke latest commit se banta hai. Group A ke merge ke baad `sprint` pe `python tests/check.py` dobara, phir baseline re-capture (Cycle close dekho), phir Group B, phir Group C (akela, seedha `sprint` pe ya ek worktree).

## Review Focus (yeh cheezein sabse zyada tootne ka darr)

1. **Background painting se jank (I3):** baaki scenes padhte waqt paint honge; ek bhi paint step 300 ms se lamba hua toh page turn atkega. Task 4 ka test har step ka time (`Stage.paintLog`) check karta hai, aur purana long-task check bhi chalta rahega.
2. **Unpainted scene pe jaana (I3):** slider se ya swipe-up se aise scene pe jaana jo abhi paint nahi hua → app ruke nahi, purana plate dikhe aur naya ready hote hi fade ho. Task 4 test: open ke turant baad aakhri scene pe jump, koi script error nahi, aur `Stage.isPainted` baad mein true.
3. **"Last time" card baar baar (F7):** `AR.openReader()` resize, font size aur Living Pages toggle pe bhi chalta hai. Card ek load mein sirf ek baar aaye. Task 3 test: card dismiss karke viewport resize → card wapas nahi aata.
4. **Card mein aage ka text (F7):** last 2 sentences sirf saved page se *pehle* ke text se aayein. Task 3 test: card ka text book ke `[0, word)` text mein exact milta hai.
5. **Surprise text ke upar ya Living Pages off mein (F6):** Living Pages off ya reduced motion → koi surprise nahi; har stroke text ke neeche (stage strip mein). Task 6 test: ambient off mein `AR.surprises.shown` khaali rehta hai; text ke neeche wala rule lead designer screenshots se sign off karega.
6. **Page aur animation alag chalna (T-013):** walk, page flip aur scene fade ek hi time (`AR.TURN_MS * slow`) pe khatam hon; tez turns pe walk na chhoote, na peeche jama ho; wapas aao toh wahi view. Bedtime mein CSS flip bhi utna hi slow ho jitna walk. Task 7 test yeh sab ms mein naapta hai.

---

### Task 1: Joints for parallel work (hooks, check modules, last-seen stamp, screens.py B-001)

**Files:**
- Modify: `js/reader/pages.js` (goTo ke end pe hooks), `js/core/settings.js` (`lastSeen`), `index.html` (script tags, `#lastTime` node, `css/last-time.css` link), `tests/check.py` (discovery + `watch`), `tests/screens.py` (B-001 + painted wait)
- Create (stubs: sirf header comment + `window.AR = window.AR || {};`): `js/features/last-time.js`, `js/features/surprises.js`, `js/stage/surprise-art.js`, `css/last-time.css` (sirf header comment)

**Interfaces:**
- Produces:
  - `AR.pageHooks: Array<(i: number, old: number, animate: boolean) => void>` — `js/reader/pages.js` mein `[]` se shuru; `goTo` ke dono raaston (jump aur animated) ke end pe sab callbacks chalte hain. `old` = pichla index; reader khulne pe `-1`.
  - `AR.settings.lastSeen: number` (ms, default `0`); `AR.save()` save se pehle `settings.lastSeen = Date.now()` karta hai.
  - `AR.lastSeenAtLoad: number` — load ke waqt saved `lastSeen` (koi save hone se pehle), `0` agar nahi tha.
  - `index.html`: `<div id="lastTime" class="last-time" hidden></div>` `#pageBox` ke andar `#page` ke baad. Scripts: `js/stage/surprise-art.js` `figures.js` ke baad aur `stage.js` se pehle; `js/features/last-time.js` aur `js/features/surprises.js` `js/reader/menu.js` ke baad, `js/main.js` se pehle. `<link rel="stylesheet" href="css/last-time.css">` `reader.css` ke baad.
  - `tests/check.py`: `watch(page, problems)` (pageerror + console error + failed response, IGNORED ke saath — aaj ke lambdas jaisa) aur `main()` mein `tests/check_*.py` ki har file (sorted) import karke `run(browser) -> list[str]` ka result `problems` mein add. Feature check files `from check import PAGE, IGNORED, watch` karti hain.

- [ ] **Step 1:** Pehle ki look ka capture: `python tests/screens.py capture <scratchpad>/c2-pre` (Task 1 look nahi badalta).
- [ ] **Step 2: Failing test** `tests/check_hooks.py` (`run(browser)`): phone pe reader kholo, `window.__hook = []; AR.pageHooks.push((i, o, a) => __hook.push([i, o, a]))`, ArrowRight dabao, 400 ms ruko; assert `__hook` mein ek entry `[k+1, k, true]` hai. Phir `JSON.parse(localStorage['ambient-reading']).lastSeen` `Date.now()` se 60 s ke andar ho. `typeof AR.lastSeenAtLoad === "number"`.
- [ ] **Step 3:** `python tests/check.py` chalao → fail (discovery ya `AR.pageHooks` nahi hai).
- [ ] **Step 4:** Upar ke Interfaces implement karo. Stubs banao (header: "Filled in by Task N of cycle 2 plan").
- [ ] **Step 5 (B-001):** `tests/screens.py`: hook-page loop 200 turns mein `[data-act="next-scene"]` na mile toh `raise SystemExit("hook page not found after 200 turns")`. Har non-library shot mein `#loading` hidden ke baad `page.wait_for_function("Stage.isPainted(AR.sceneNames)", timeout=120000)` (I3 ke baad zaroori; aaj bhi harmless).
- [ ] **Step 6:** `python tests/check.py` → `All checks passed.`
- [ ] **Step 7:** `python tests/screens.py capture <scratchpad>/c2-base`, phir `compare <scratchpad>/c2-pre <scratchpad>/c2-base` → sab `ok`. `c2-base` hi Group A ka baseline hai.
- [ ] **Step 8:** Review (principal), commit `refactor: page hooks, check modules, last-seen stamp (B-001)`, push. Sprint master board pe Task 1 ki row add kare (T-012, "Cycle 2 prep: joints").

### Task 2: Reader bugs B-003, B-004, B-005 (Group A)

**Files:**
- Modify: `js/reader/pages.js` (title, cover text, teaser), `css/base.css` (menu, sirf phone media query)
- Test: `tests/check_bugs.py`

**Interfaces:**
- Consumes: `watch`, `PAGE` from `tests/check.py`.
- Produces: `AR.teaserFor(ep: number) -> string` — scene `ep + 1` ki shuruat ka teaser (hook page `ep` pe dikhta hai).

Teaser rule (B-004): agle scene ke pehle paragraph ke words lo; pehle sentence-end (`/[.!?][’”)]*$/`) tak jo word index >= 5 pe ho, max 30 words. 30 words mein sentence-end na mile toh 24 words lo, phir end se woh words hatao jinmein 3 se kam letters hain, aur `" …"` jodo.

- [ ] **Step 1: Failing test** `tests/check_bugs.py` (`run(browser)`, phone 390x844):
  - B-003: library pe `#cardTitle` text == reader mein `#barTitle` text (dono `The Absence of Mr Glass`).
  - B-004: `for ep in range(len(AR.scenes) - 1)`: `t = AR.teaserFor(ep)`; assert `len(t.split()) <= 31`; assert `re.search(r"[.!?][’”)]*$", t) or (t.endswith(" …") and len(re.sub(r"\W", "", t.split()[-2])) >= 3)`; aur hook page (`[data-act="next-scene"]` tak ArrowRight) ka `.teaser` text == `AR.teaserFor(0)`.
  - B-005: `#fontBtn` click; `#fontMenu` ka `getBoundingClientRect().top >= ` `#page` ke aakhri `p` ka `bottom` (koi overlap nahi). Laptop 1280x800 pe menu wahi purani jagah (`top` header ke neeche, < 120 px).
- [ ] **Step 2:** `python tests/check.py` → in teeno pe fail.
- [ ] **Step 3:** `pages.js`: `#barTitle` = `AR.story.title`; cover pe `#barSub` = `"The Wisdom of Father Brown · I"` (cover ki `.series` line jaisi hi rahe). `renderHook` `AR.teaserFor(pg.ep)` use kare.
- [ ] **Step 4:** `css/base.css`: `@media (max-width: 560px) { .menu { position: fixed; top: auto; left: 0; right: 0; bottom: 0; width: auto; border-radius: 16px 16px 0 0; } }` (existing shadow aur colours same; palette nahi chhuna).
- [ ] **Step 5:** `python tests/check.py` → `All checks passed.`
- [ ] **Step 6:** Screens: look jaan-boojhke badla hai (header title, hook teaser) → compare nahi; Cycle close pe baseline re-capture. Tester 2 phone + laptop screenshots se dekhe ki Aa menu text ko nahi dhakta.
- [ ] **Step 7:** Review (principal + designer), commit `fix: same title, full hook teaser, Aa menu off the text (B-003 B-004 B-005)`, push.

### Task 3: F7 "Last time" card (T-007, Group A)

**Files:**
- Modify (stubs se bharo): `js/features/last-time.js`, `css/last-time.css`
- Test: `tests/check_last_time.py`

**Interfaces:**
- Consumes: `AR.pageHooks`, `AR.lastSeenAtLoad`, `AR.settings.word`, `AR.words`, `AR.story.paragraphs`, `AR.sceneFor(para)` (`.label`), `#lastTime`, `#pageBox`.
- Produces: `AR.lastTime = { AWAY_MS: 8 * 3600 * 1000, lastSentences(word: number, n = 2) -> string, show(), hide(), isShown() -> boolean }`.

Rules (spec se): 8+ ghante baad wapas aana (`AR.lastSeenAtLoad > 0 && Date.now() - AR.lastSeenAtLoad >= AWAY_MS`), aur `settings.word > 0`. Card mein: chhoti line "Last time", scene label (`AR.sceneFor(para of word - 1).label`), aur `lastSentences(word)` — `word` se pehle khatam hone wale aakhri 2 poore sentences, book ka text hi (koi AI nahi). 60 words se lamba ho toh aakhri 60 words, aage `"… "`. Ek load mein max ek baar. Tab background se wapas aaye (`visibilitychange` → visible) aur 8+ ghante beete hon toh bhi dikhao; `hidden` hone pe `AR.save()` (lastSeen stamp). Hook: `old === -1` pe shart poori ho aur abhi tak nahi dikha → `show()`; baaki har goTo pe `hide()`. `#lastTime` pe click → `hide()` aur `stopPropagation` (page nahi badalta). Dikhte waqt `#pageBox` pe class `has-last-time`; CSS `.has-last-time .page { visibility: hidden }`. Card ka look Owner sawaal 2 ka default: koi border/shadow/background nahi; `.cover-in`/hook jaisi type.

- [ ] **Step 1: Failing test** `tests/check_last_time.py` (`run(browser)`, phone), har case naye context mein, `add_init_script` se settings `{started: true, word: 2000, lastSeen: <ms>}`, phir `#readBtn` click aur `AR.reader.index >= 0` ka wait:
  - 9 ghante pehle: `#lastTime` visible; text mein `AR.sceneFor(...)`. label hai; `AR.lastTime.lastSentences(2000)` khaali nahi; uska text (leading `"… "` hata ke) `AR.words.flat().slice(0, 2000).join(" ")` mein milta hai; aur `re.search(r"[.!?][’”)]*$", ...)`.
  - Usi page pe `#lastTime` click → hidden, `AR.reader.index` same.
  - Viewport 1280x800 karo, 800 ms ruko → `#lastTime` phir bhi hidden.
  - Naya case 9 ghante: ArrowRight → card hidden aur index +1.
  - 1 ghanta pehle → hidden. `lastSeen` missing → hidden. `word: 0`, 9 ghante → hidden.
- [ ] **Step 2:** `python tests/check.py` → fail.
- [ ] **Step 3:** `js/features/last-time.js` aur `css/last-time.css` likho (upar ke rules).
- [ ] **Step 4:** `python tests/check.py` → `All checks passed.`
- [ ] **Step 5:** Screens: `compare <scratchpad>/c2-base <new>` pass hona chahiye (screens seed mein `lastSeen` nahi → card nahi → look same). Tester 2 alag se 9-ghante seed ke saath phone + laptop screenshot le, light/dark/bedtime mein, designer ko de.
- [ ] **Step 6:** Review (principal + designer), commit `feat: last time card on return (F7)`, push.

### Task 4: I3 open-book wait: fast first scene, rest in background, better waiting screen (T-009, Group A)

**Files:**
- Modify: `js/stage/plates.js`, `js/stage/stage.js`, `js/reader/library.js` (`openReader`), `index.html` (sirf `#loading` block), `css/reader.css` (sirf loading section)
- Test: `tests/check_open.py`

**Interfaces:**
- Consumes: `AR.pageHooks` nahi chahiye; `AR.paginate`, `AR.goTo`, `AR.pieceEl`.
- Produces:
  - `AR.plateSteps(p, id, view) -> { steps: Array<() => void>, finish: () => p5.Image }` (plates.js). Steps aaj ke paint order mein hi (sky, stars, disc, clouds, far+sea, mid+houses, ghost, mist, ground), taaki pixels same rahein. Har step apne shuru mein `brush.load(g)` aur end mein `brush.load()` kare (beech mein main canvas draw ho sakta hai). Koi step 300 ms se lamba ho toh use aur todo (jaise sky bands do hisson mein). `AR.paintPlate` = sab steps + `finish()` (purane callers ke liye).
  - `Stage.paintFirst(id, onProgress(done, total), onDone)` — sirf ek scene, steps ke beech yield karke (progress = steps). `Stage.paintAll` hatao (koi aur use nahi karta).
  - `Stage.paintRest(ids)` — jo paint nahi hue unhe queue ke *peeche* daalo. `Stage.prepare(id, done)` queue ke aage (aaj jaisa).
  - Queue ek tick mein ek step chalata hai, sirf jab walk na chal raha ho; har step ka ms `Stage.paintLog: number[]` mein push.
  - `Stage.setScene(id)`: plate nahi hai toh kabhi sync paint nahi; `prepare(id, ...)` karo, purana plate dikhta rahe, ready hone pe fade.
  - `Stage.setWaiting(on: boolean)`: on mein plate ke bina bhi draw: `--paper` colour (CSS var, palette nahi) ka background, `GROUND` pe ek `strokeLine("2B", ...)` zameen, aur Father Brown `AR.drawHero` se walking in place (`swing` time se, `bob` waise hi jaise walk mein), canvas loop pe.
  - `index.html` `#loading`: cover svg hatao; `<h2>` text "Opening your book"; naya `<p id="loadLine" class="load-line"></p>`; meter aur `#loadPct` rahein.
  - `openReader()`: pages + target aaj jaise. Living Pages on aur target ka scene paint nahi → `#loadLine` = target page ka shuru (first piece ke words, pehle sentence-end tak, max 24 words, kata toh `" …"`; cover ho toh paragraph 0 se), `loading.hidden = false`, `Stage.setWaiting(true)`, `paintFirst(first, ...)`, done pe `setWaiting(false)`, hide, `AR.goTo(target, false)`, phir `Stage.paintRest(order.slice(1))`. Scene pehle se painted → seedha goTo + `paintRest`.
  - CSS: `.loading { bottom: var(--action-h); }` taaki neeche stage strip (Father Brown walking) dikhe; `.load-line` Literata italic, `--page-ink` nahi, `var(--ink)`.

- [ ] **Step 1:** Abhi ka time note karo: phone headless, `goto` se `AR.reader.index >= 0` tak (expect ~20 s). Har plate step ka time bhi ek baar measure karo (console), taaki pata chale kaunsa step todna hai.
- [ ] **Step 2: Failing test** `tests/check_open.py` (`run(browser)`, phone 390x844, fresh context = first visit seedha reader):
  - `t0` goto se `AR.reader.index >= 0` tak `<= 8000` ms (print bhi karo).
  - `#loadLine` text khaali nahi, aur `AR.reader.pages[AR.reader.index]` ke text ka shuru hai (`"…"` hata ke prefix match).
  - Turant slider se aakhri text page pe jump (`slider.value = AR.reader.pages.length - 1` + `input` event) → koi script error nahi (`watch`).
  - 90 s ke andar `Stage.isPainted(AR.sceneNames)` true.
  - `Math.max(...Stage.paintLog) < 300`.
- [ ] **Step 3:** `python tests/check.py` → fail (time aur `paintLog`).
- [ ] **Step 4:** Upar ke Interfaces implement karo.
- [ ] **Step 5:** `python tests/check.py` → `All checks passed.` (purana long-task check bhi, jab background painting chal rahi ho.)
- [ ] **Step 6:** Screens: `compare <scratchpad>/c2-base <new>` pass hona chahiye (loading screen shots mein nahi; plates ka paint order same → pixels same). Fail ho toh yahi bug hai, limit mat badhao. Tester 2 loading screen ka alag phone + laptop screenshot le (`paintFirst` ke beech), designer ko.
- [ ] **Step 7:** Review (principal + designer), commit `feat: open book fast, paint the rest in background (I3)`, push.

### Task 5: B-002 board.py edge cases (Group A, junior dev)

**Files:**
- Modify: `sprint/board.py`, `tests/test_board.py`

**Interfaces:**
- Produces: same CLI. Badlaav: `main()` sirf `if __name__ == "__main__":` mein; `next_id` woh IDs chhod de jo `^[A-Z]-\d+$` se match na karein; file na ho (aur cmd `init` nahi) → `sys.exit("board file not found: <path> (run: python sprint/board.py init)")`; `set` mein 3 se kam args → `sys.exit("usage: board.py set <sheet> <ID> key=value ...")`.

- [ ] **Step 1: Failing tests** `tests/test_board.py` mein add (purane asserts same): (a) `python -c "import sys; sys.path.insert(0, 'sprint'); import board"` returncode 0 aur stdout khaali; (b) Tasks mein `ID=note` wali row openpyxl se daal ke `add Tasks Title=z` → `T-003`; (c) `BOARD_PATH` missing file pe `list Tasks` → returncode != 0, stderr mein `board file not found`, `Traceback` nahi; (d) `set Tasks` → returncode != 0, stderr mein `usage`, `Traceback` nahi.
- [ ] **Step 2:** `python tests/test_board.py` → fail.
- [ ] **Step 3:** `sprint/board.py` fix karo (upar ke chaar points; `run()` helper ko failure cases ke liye returncode check skip karne ka option).
- [ ] **Step 4:** `python tests/test_board.py` → `board ok`; `python tests/check.py` → `All checks passed.`
- [ ] **Step 5:** Screens: app nahi badla → compare ki zaroorat nahi. Review (principal), commit `fix: board.py edge cases (B-002)`, push.

### Task 6: F6 small surprises on the stage (T-008, Group B — Task 4 merge ke baad)

**Files:**
- Modify (stubs se bharo): `js/features/surprises.js`, `js/stage/surprise-art.js`
- Modify: `js/stage/stage.js` (sirf `Stage.surprise`, draw call, `view.textBottom`)
- Test: `tests/check_surprises.py`

**Interfaces:**
- Consumes: `AR.pageHooks`, `AR.reader.pages` (`type`, `ep`, `scene.scene`), `AR.settings.ambient`, `AR.root.dataset.bedtime`, `AR.paint`, `AR.WORLD`, Task 4 ka stage (queue/`setWaiting` ko mat chhuo).
- Produces:
  - `AR.surprises = { MOOD, plan(pages, rand, chance) -> { [pageIndex]: kind }, replan(chance?), shown: Array<{ page, ep, kind }> }` (`js/features/surprises.js`).
  - `MOOD = { seafront: "flock", wind: "flock", twilight: "fox", room: "lamp", dark: "fox", idea: "star", release: "lamp" }` (`memory` mein kuch nahi — dhundh aur yaad ka shaant scene). Research: animation story ke mood se judi ho; lead designer is map pe sign off karega.
  - `plan` rules: har `ep` ke liye `rand() < chance` toh ek page chuno, lekin pichle ep mein surprise tha toh nahi (kabhi lagaatar do nahi). Page = us ep ke text pages mein se random, pehla aur aakhri text page chhod ke (scene ka beech); us ep ke 3 se kam text pages hon toh skip. Kind = `MOOD[pages[k].scene.scene]`; undefined → skip.
  - `replan(chance)`: current pages ke liye plan; default chance = `AR.root.dataset.bedtime === "on" ? 0.25 : 0.5`. Hook mein `old === -1` pe `replan()`. Jo ep ek baar fire ho chuka, woh is load mein dobara kabhi nahi (pichhe jaake aage aao toh bhi).
  - Trigger (hook): `animate && i === old + 1 && plan[i]` aur ep used nahi → `Stage.surprise(kind)`; `true` mile toh `shown.push({ page: i, ep, kind })` aur ep used.
  - `Stage.surprise(kind) -> boolean`: `false` agar ambient off, reduced motion, ya kind is palette mein dikhega nahi (`lamp` jab `pal.lampOp <= 0.05`). Warna ek active surprise `{ kind, born, life: AR.surpriseArt.LIFE[kind] * slow }` set, `busy()` mein shamil, `wake()`.
  - `AR.surpriseArt = { LIFE: { fox: 6000, lamp: 2500, flock: 9000, star: 1800 }, draw(p, pal, kind, t, view) }` (`t` 0..1). Sab `AR.paint` ke brushes se, sirf palette colours (`pal.figure`, `pal.bird`, `pal.lamp`, `pal.disc` waghaira); koi box/blur/glow nahi. Lamp flicker = lamp ki wash kuch baar off/on (glow nahi, sirf wahi `washShape`). Har stroke ka y `>= view.textBottom` (text ke neeche); `view.textBottom` = `#pageBox` ke bottom edge ka world y, `measureWorld()` mein.

- [ ] **Step 1: Failing test** `tests/check_surprises.py` (`run(browser)`, phone):
  - Plan rules: browser mein 300 seeds (mulberry32 jaisa `rand`) ke saath `AR.surprises.plan(AR.reader.pages, rand, 0.5)`; har result ke liye assert: har ep mein max ek; koi do eps lagaatar (`ep` aur `ep+1`) nahi; har page `type === "text"` aur apne ep ka pehla ya aakhri text page nahi; `kind === MOOD[scene]`; `memory` scene kabhi nahi. 300 mein se kam se kam ek non-empty aur kam se kam ek alag-alag (variable reward). `plan(..., 0)` → `{}`.
  - Live: `AR.surprises.replan(1)`; pehle page se aakhri tak ArrowRight (400 ms gap); assert `shown.length >= 1`, har entry ka kind MOOD se match, `shown` mein lagaatar eps nahi; long tasks (PerformanceObserver) mein koi > 300 ms nahi.
  - Living Pages off (`#fontBtn`, `#ambToggle`), `replan(1)`, phir se pages chalo → `shown.length` nahi badhta.
- [ ] **Step 2:** `python tests/check.py` → fail.
- [ ] **Step 3:** `js/features/surprises.js`, `js/stage/surprise-art.js`, aur `stage.js` ke teen chhote badlaav.
- [ ] **Step 4:** `python tests/check.py` → `All checks passed.`
- [ ] **Step 5:** Screens: `compare <scratchpad>/c2-base2 <new>` pass (screens reduced motion mein → koi surprise nahi). Tester 2: `replan(1)` ke saath har kind ka phone + laptop screenshot (beech animation mein), light/dark/bedtime; designer check kare ki surprise text ke upar nahi aur scene ke mood mein fit hai.
- [ ] **Step 6:** Review (principal + designer), commit `feat: small surprises on the stage (F6)`, push.

### Task 7: Page-turn sync — animation page ke saath (T-013, Group C — Task 6 merge ke baad)

Owner: "Page ke saath sync — har page turn par animation saaf badle aur text ke saath chale, peeche na rahe ya alag na lage." Reader feedback (Cycle 1): page turn pe painting nahi badalti, sirf Father Brown chalta hai; upar ka aadha screen khaali lagta hai.

**Aaj kyun alag lagta hai (code se naapa, commit `657e09e`):**
- Walk `1600 * slow` ms (`js/stage/stage.js:124`), page flip CSS `.55s` (`css/reader.css` `.turn-next/.turn-prev`), text badalta hai 220 ms pe (`js/reader/pages.js:104`). Page 550 ms pe ruk jaata hai, Father Brown 1050 ms aur chalta hai (bedtime: 2560 vs 550, kyunki CSS aur 220 ms `slow` se scale nahi hote). Scene fade bhi `1600 * slow` (`stage.js:106`).
- Backdrop plate kabhi nahi hilta: `drawPlate` hamesha `(0, 0)` pe (`stage.js:89-93`, "stays still"). Sirf `drawNear` (ghaas, ped, lamp — neeche ki patti) `view.offset` se khiskte hain (`figures.js:26-45`). Isliye upar ka aadha har page pe same.
- Tez turns: `walk()` naya walk beech se shuru karta hai, `walkTo = view.offset + dir * STEP` (`stage.js:144`), page index se nahi. Beech mein kata walk → offset `i * STEP` nahi rehta; slider/jump `standAt(i)` (`stage.js:147`) `i * STEP` pe snap karta hai → wapas jaane pe alag view, aur jump pe jhatka. Purana `walkDone` (prepareNext) chupchaap overwrite.
- Background paint queue walk ke beech bhi chalta hai (`stage.js:42-55`, comment ke ulat) → walk mein frame atakte hain. Task 4 isko "sirf jab walk na chal raha ho" se theek karta hai; lamba walk (1600 ms) queue ko bhi rokta hai.
- Pending `render(i)` timers (`pages.js:104`) cancel nahi hote; flip restart hota hai par purana timer apne 220 ms pe hi chalta hai.

**Files:**
- Modify: `js/stage/brushes.js` (constants), `js/stage/stage.js` (walk, standAt, drawPlate, fade, `state`, `walkLog`, `slow()`), `js/stage/plates.js` (sirf mist step: seam pe wrap), `js/reader/pages.js` (sirf `goTo`), `css/reader.css` (sirf `.turn-next`/`.turn-prev` lines)
- Test: `tests/check_sync.py`

**Interfaces:**
- Consumes: Task 4 ka queue (walk ke beech paint nahi), Task 6 ka `Stage.surprise` (mat chhuo), `AR.pageHooks`, `#bedToggle`, `#ambToggle`.
- Produces:
  - `AR.WORLD.FAR = 0.3` (backdrop parallax: near layer ka 0.3 guna) aur `AR.TURN_MS = 650` (`js/stage/brushes.js`). Ek page turn = 650 ms (bedtime 1040 ms): flip, walk, scene fade teeno.
  - `Stage.slow() -> number` (1 ya 1.6).
  - `Stage.walk(toIndex, done)` — signature badla (`dir` nahi, target page index). `walkFrom = view.offset` (beech mein ho toh wahi), `walkTo = toIndex * STEP`, `facing = Math.sign(walkTo - walkFrom) || facing`, duration `AR.TURN_MS * slow`. Pehle se walk chal raha ho toh pichla `walkDone` turant chalao (drop nahi), phir naya set. Reduced motion: `standAt(toIndex)` + `done()`.
  - `Stage.standAt(i)` same (`view.offset = i * STEP`). Rule: aaram mein hamesha `view.offset === index * STEP`, kisi bhi raaste se aao.
  - `drawPlate(g, alpha)`: `pan = (((view.offset * FAR) % WORLD_W) + WORLD_W) % WORLD_W`; `x = -pan * view.scale`; image do baar: `x` aur `x + p.width` (plate ek world width ka hai aur hills `sin` ki integer frequencies se bane → horizontally repeat hota hai). Fading plate pe bhi wahi pan. Ek page = `150 * 0.3 = 45` world units (phone 390 px pe ~29 px) — poora sky/hills/sea page ke saath khiskta hai.
  - Scene fade: `AR.TURN_MS * slow` (aaj `1600 * slow`).
  - `Stage.state() -> { offset, pan, walking: boolean, slow }`.
  - `Stage.walkLog: Array<{ to, start, end, cut }>` (max 50, purane hatao): `start` = pehle `draw` frame ka `performance.now()` jisme yeh walk chala; `end` = frame jisme `t >= 1` (ya retarget ka waqt, `cut: true`).
  - `plates.js` mist step: har mist blob jo `0` ya `WORLD_W` cross kare, `x ± WORLD_W` pe bhi paint (taaki repeat pe seam na dikhe). Baaki shapes already `[0, WORLD_W]` ke andar ya `-EDGE..W+EDGE` tak hain (disc-x max 470 + r 62 = 532).
  - `pages.js` `goTo` animated raasta: `const ms = AR.TURN_MS * Stage.slow()`; `pageBox.style.setProperty("--turn-ms", ms + "ms")`; pichla render timer `clearTimeout`, naya `setTimeout(() => render(i), Math.round(ms * 0.4))` (40% = keyframe jahan page chhupa hai); ambient on → `Stage.walk(i, prepareNext)`. Jump raasta same (`standAt(i)`).
  - `css/reader.css`: `.turn-next .page { animation: turnNext var(--turn-ms, 650ms) ease; ... }`, `.turn-prev` bhi. Keyframes same. Reduced motion: `base.css` ka `animation: none !important` aur `goTo` ka jump raasta (koi flip, koi walk nahi, offset/pan seedha naye page ka) — waise hi rahe.

- [ ] **Step 1: Failing test** `tests/check_sync.py` (`run(browser)`, phone 390x844, `from check import PAGE, IGNORED, watch`). Reader kholo, `Stage.isPainted(AR.sceneNames)` ka wait, `STEP = AR.WORLD.STEP`. Har turn ke liye page change ka time hook se: `AR.pageHooks.push(() => __turns.push(performance.now()))`; flip end: `#page` pe `animationend` → `__ends.push(performance.now())`.
  - **Sync:** ek ArrowRight, 1500 ms ruko. Aakhri `walkLog` entry: `start - turn <= 100` ms; `abs(end - animationend) <= 150` ms; `abs((end - start) - AR.TURN_MS) <= 150`. `Stage.state().offset === AR.reader.index * STEP`.
  - **Upar ka aadha badla:** turn se pehle aur baad (walk khatam) `#pageBox` aur `.read-head` ko `visibility: hidden` karke `#stage` ka upar 45% screenshot (Pillow); mean abs pixel diff `> 2.0`. `Stage.state().pan` mein badlaav `== 45` (mod 600, `±0.5`).
  - **Tez turns:** 6 baar ArrowRight, 80 ms gap; last press ke `AR.TURN_MS + 300` ms baad: `walkLog` mein 6 nayi entries (koi drop nahi), har entry ka `to` == `(k+1..k+6) * STEP`; aakhri entry `cut` nahi aur `end - lastTurn <= AR.TURN_MS + 150` (backlog nahi); `state().walking === false`; `offset === index * STEP`.
  - **Wapas wahi view:** page `k` pe `state()` note karo; ArrowRight x3 (80 ms gap), ArrowLeft x3, settle → `offset` aur `pan` page `k` wale ke barabar. Slider se `k` pe jump bhi same `offset`/`pan`.
  - **Bedtime:** `#fontBtn`, `#bedToggle` (on). ArrowRight → `getComputedStyle(#page).animationDuration` == `(AR.TURN_MS * 1.6 / 1000) + "s"`; walk `abs((end - start) - AR.TURN_MS * 1.6) <= 150` aur `abs(end - animationend) <= 150`. Bedtime wapas off.
  - **Long tasks:** in sab turns mein PerformanceObserver longtask koi `> 300` ms nahi.
  - **Reduced motion:** naya context `reduced_motion="reduce"`: ArrowRight → `#pageBox` pe `turn-next` nahi, `state().walking === false`, `offset === index * STEP`, `pan` naye page ka (`index * STEP * 0.3 % 600`).
- [ ] **Step 2:** `python tests/check.py` → fail (`Stage.state`/`walkLog` nahi, walk 1600 ms, pan 0).
- [ ] **Step 3:** Upar ke Interfaces implement karo. Sirf likhi hui jagah chhuo; `css/scenes.css` palette nahi. Sab drawing pehle jaisa p5.brush plate + `drawNear`; koi naya box/blur/glow nahi.
- [ ] **Step 4:** `python tests/check.py` → `All checks passed.` (purana 60 ms-gap long-task check bhi.)
- [ ] **Step 5:** Screens: look jaan-boojhke badla (har page ka backdrop pan, mist wrap) → compare nahi; baseline re-capture `python tests/screens.py capture <scratchpad>/c2-base3` (Cycle close mein). Tester 2: phone + laptop, light/dark/bedtime, ek page turn ka 3 frame (shuru, beech, end) screenshot + ek chhota screen recording agar ho sake; designer dekhe ki repeat seam (x = 0/600) nahi dikhta aur flip + walk saath khatam hote hain.
- [ ] **Step 6:** Review (principal + designer), commit `feat: stage moves with the page turn (T-013)`, push. Sprint master board pe T-013 row ("Page-turn sync", owner ki line ke saath).

### Cycle 2 close

- [ ] Group A ke chaaron worktrees `sprint` mein merge (no force-push); `python tests/check.py` → `All checks passed.`; `python tests/test_board.py` → `board ok`.
- [ ] Baseline re-capture: `python tests/screens.py capture <scratchpad>/c2-base2` (Task 2 ne look badla). Task 6 isi se compare karega.
- [ ] Task 6 (Group B), phir `sprint` pe poora `check.py`.
- [ ] Task 7 (Group C), phir `sprint` pe poora `check.py`; baseline re-capture `python tests/screens.py capture <scratchpad>/c2-base3` (Task 7 ne har page ka backdrop badla). Cycle 3 isi se compare karega.
- [ ] Testers: poora `check.py`; tester 2 phone + laptop screenshots (F7 card, loading screen, har surprise kind, page turn ke 3 frames). ADHD reader persona run (phone, bedtime on, ek scene, 9-ghante seed se F7 bhi) → Reader reports sheet; researcher → Research sheet.
- [ ] Board: T-007, T-008, T-009, T-013, B-001..B-005 Done (commit sha ke saath), Cycles mein retro row (Hinglish); Claude Sheet tracker mein mirror. `README.md` ki "How it works" table mein `js/features/` ki ek row (commit `docs: features folder in README`). `CLAUDE.md` commit nahi hoga (untracked).
- [ ] `sprint` → `main` merge (`git merge --no-ff sprint`), `main` pe `check.py`, `main` push.
