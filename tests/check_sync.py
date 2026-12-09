"""T-013 page-turn sync: the flip, the walk and the scene fade end together, the whole
backdrop moves with every page, and a fast or backward turn never leaves a different view."""
import io

from PIL import Image, ImageChops, ImageStat

from check import PAGE, IGNORED, watch

HOOKS = """window.__turns = []; window.__ends = []; window.__long = [];
  AR.pageHooks.push(() => __turns.push(performance.now()));
  document.getElementById('page').addEventListener('animationend', () => __ends.push(performance.now()));
  new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); })
    .observe({ type: 'longtask' });"""


def open_reader(browser, problems, **opts):
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, **opts)
    page = ctx.new_page()
    watch(page, problems)
    page.goto(PAGE)
    page.wait_for_function("AR.reader.index >= 0", timeout=90000)
    page.wait_for_function("Stage.isPainted(AR.sceneNames)", timeout=90000, polling=500)
    set_bedtime(page, False)
    page.evaluate("AR.goTo(3, false)")
    page.wait_for_timeout(1500)
    return page


def top_shot(page):
    """The stage band below the page text (sun, hills and sea), down to the slider, with the text and header hidden."""
    y0, y1 = page.evaluate("""[Math.ceil(document.getElementById('pageBox').getBoundingClientRect().bottom),
      Math.floor(document.getElementById('slider').getBoundingClientRect().top)]""")
    page.add_style_tag(content="#pageBox, .read-head { visibility: hidden !important; }")
    png = page.screenshot(clip={"x": 0, "y": y0, "width": 390, "height": y1 - y0})
    page.evaluate("document.querySelector('style:last-of-type').remove()")
    return Image.open(io.BytesIO(png)).convert("RGB")


def band_rows(page):
    """Screen rows of the stage band that holds the far hills and the top of the sea (world y 310..372).
    The framing comes from the stage (on a tall phone the world is shown larger, I-002 fix 2)."""
    v = page.evaluate("Stage.view()")
    return round((310 - v["top"]) * v["scale"]), round((372 - v["top"]) * v["scale"])


def hills_shot(page):
    """The far hills and the top of the sea only (world y 310..372): the backdrop, with none of the near layer."""
    y0, y1 = band_rows(page)
    page.add_style_tag(content="#pageBox, .read-head { visibility: hidden !important; }")
    png = page.screenshot(clip={"x": 0, "y": y0, "width": 390, "height": y1 - y0})
    page.evaluate("document.querySelector('style:last-of-type').remove()")
    return Image.open(io.BytesIO(png)).convert("RGB")


def edge_ratio(page):
    """Jump between the two right-most columns of the hills and sea, compared with the median jump between
    neighbouring columns. At the biggest pan the right edge of the plate sits at the screen edge: a plate that
    ended early (a blank strip, a cut) makes this far bigger than 1; smooth art stays near 1.
    Birds, leaves and surprises fly through this band at random, so they are switched off for the shot."""
    page.evaluate("Stage.setAmbient(false)")
    page.wait_for_timeout(300)   # one frame without them
    im = hills_shot(page)
    page.evaluate("Stage.setAmbient(AR.settings.ambient)")
    w, h = im.size
    px = im.load()
    jumps = []
    for x in range(w - 1):
        total = 0
        for y in range(h):
            a, b = px[x, y], px[x + 1, y]
            total += abs(a[0] - b[0]) + abs(a[1] - b[1]) + abs(a[2] - b[2])
        jumps.append(total / (3 * h))
    median = max(sorted(jumps)[len(jumps) // 2], 0.5)
    return max(jumps[-3:]) / median


def set_bedtime(page, on):
    """Bedtime turns on by itself at night, so set it on purpose."""
    page.click("#fontBtn")
    if page.is_checked("#bedToggle") != on:
        page.click("#bedToggle")
    page.click("#fontBtn")
    page.wait_for_timeout(500)


def settle(page):
    page.wait_for_function("Stage.state().walking === false", timeout=10000)
    page.wait_for_timeout(400)


def run(browser):
    problems = []
    page = open_reader(browser, problems)
    page.evaluate(HOOKS)
    step, turn_ms = page.evaluate("[AR.WORLD.STEP, AR.TURN_MS]")

    # one turn: start, end, duration
    before_img = top_shot(page)
    before_hills = hills_shot(page)
    before = page.evaluate("Stage.state()")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(1500)
    log = page.evaluate("Stage.walkLog")
    turn, ends = page.evaluate("[__turns[__turns.length - 1], __ends[__ends.length - 1]]")
    last = log[-1]
    start_gap, end_gap, dur = last["start"] - turn, last["end"] - ends, last["end"] - last["start"]
    print(f"[sync] start-turn {start_gap:.0f} ms, end vs animationend {end_gap:.0f} ms, duration {dur:.0f} ms (want {turn_ms})")
    if start_gap > 100:
        problems.append(f"walk started {start_gap:.0f} ms after the turn (limit 100)")
    if abs(end_gap) > 150:
        problems.append(f"walk ended {end_gap:.0f} ms from the flip end (limit 150)")
    if abs(dur - turn_ms) > 150:
        problems.append(f"walk took {dur:.0f} ms, want {turn_ms} +-150")
    st = page.evaluate("[Stage.state(), AR.reader.index]")
    if st[0]["offset"] != st[1] * step:
        problems.append(f"offset {st[0]['offset']} is not index {st[1]} * {step}")

    # the stage band changes, and the backdrop alone (far hills and sea, no near layer) changes too
    diff = sum(ImageStat.Stat(ImageChops.difference(before_img, top_shot(page))).mean) / 3
    hills = sum(ImageStat.Stat(ImageChops.difference(before_hills, hills_shot(page))).mean) / 3
    pan = st[0]["pan"] - before["pan"]
    want_pan = page.evaluate(f"AR.panFor({st[1]}).pan - AR.panFor({st[1] - 1}).pan")
    print(f"[sync] stage band diff {diff:.2f}, hills and sea only diff {hills:.2f}, pan {pan:.1f}")
    if diff <= 2.0:
        problems.append(f"stage band barely changed on a page turn (mean diff {diff:.2f}, need > 2.0)")
    if hills <= 2.0:
        problems.append(f"far hills and sea barely changed on a page turn (mean diff {hills:.2f}, need > 2.0)")
    if abs(pan - want_pan) > 0.01 or pan <= 0:
        problems.append(f"backdrop pan moved {pan:.2f}, want {want_pan:.2f} (more than 0)")

    # the pan never goes past PAN_MAX, so the plate's right edge never comes into view
    pans = page.evaluate("AR.reader.pages.map((_, i) => AR.panFor(i).pan)")
    most = max(pans)
    if most > 300 or min(pans) < 0:
        problems.append(f"backdrop pan out of range: {min(pans)}..{most} (allowed 0..300)")
    far = pans.index(most)   # the first page with the biggest pan: the edge of the plate is at the screen edge
    page.evaluate(f"AR.goTo({far}, false)")
    page.wait_for_timeout(800)
    ratio = edge_ratio(page)
    print(f"[sync] page {far}: pan {page.evaluate('Stage.state().pan')}, right edge jump {ratio:.1f}x the median")
    if ratio > 4:
        problems.append(f"plate right edge shows on page {far}: jump {ratio:.1f}x the median (limit 4)")
    page.evaluate("AR.goTo(%d, false)" % (st[1]))
    page.wait_for_timeout(300)

    # fast turns: 6 presses, 80 ms apart; none dropped, none backlogged
    k = page.evaluate("AR.reader.index")
    n0 = page.evaluate("Stage.walkCount")
    for _ in range(6):
        page.keyboard.press("ArrowRight")
        page.wait_for_timeout(80)
    last_turn = page.evaluate("__turns[__turns.length - 1]")
    page.wait_for_timeout(turn_ms + 300)
    log = page.evaluate("Stage.walkLog")
    new = log[-6:]
    started = page.evaluate("Stage.walkCount") - n0   # walkLog keeps only 50, so count the walks separately
    if started != 6:
        problems.append(f"fast turns: {started} walks started, want 6")
    elif len(new) != 6:
        problems.append(f"fast turns: {len(new)} walk entries, want 6")
    else:
        if [e["to"] for e in new] != [(k + j) * step for j in range(1, 7)]:
            problems.append(f"fast turns: targets {[e['to'] for e in new]}")
        if new[-1]["cut"] or new[-1]["end"] - last_turn > turn_ms + 150:
            problems.append(f"fast turns: last walk ended {new[-1]['end'] - last_turn:.0f} ms after the last press (cut {new[-1]['cut']})")
    s = page.evaluate("[Stage.state(), AR.reader.index]")
    if s[0]["walking"] or s[0]["offset"] != s[1] * step:
        problems.append(f"fast turns: ended with {s[0]}, index {s[1]}")

    # back to the same view: 3 forward, 3 back, and a slider jump
    page.evaluate("AR.goTo(5, false)")
    page.wait_for_timeout(300)
    ref = page.evaluate("Stage.state()")
    for key in ["ArrowRight"] * 3 + ["ArrowLeft"] * 3:
        page.keyboard.press(key)
        page.wait_for_timeout(80)
    settle(page)
    back = page.evaluate("[Stage.state(), AR.reader.index]")
    if back[1] != 5 or back[0]["offset"] != ref["offset"] or back[0]["pan"] != ref["pan"]:
        problems.append(f"after 3 right and 3 left: {back}, wanted {ref} at page 5")
    page.evaluate("AR.goTo(9, false)")
    page.evaluate("var s = document.getElementById('slider'); s.value = 6; s.dispatchEvent(new Event('input'))")
    settle(page)
    jump = page.evaluate("[Stage.state(), AR.reader.index]")
    if jump[1] != 5 or jump[0]["offset"] != ref["offset"] or jump[0]["pan"] != ref["pan"]:
        problems.append(f"after a slider jump to page 5: {jump}, wanted {ref}")

    # bedtime: everything takes 1.6 times as long
    set_bedtime(page, True)
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(600)
    css = page.evaluate("getComputedStyle(document.getElementById('page')).animationDuration")
    page.wait_for_timeout(1800)
    e = page.evaluate("[Stage.walkLog[Stage.walkLog.length - 1], __ends[__ends.length - 1]]")
    dur, end_gap = e[0]["end"] - e[0]["start"], e[0]["end"] - e[1]
    print(f"[sync] bedtime: css {css}, duration {dur:.0f} ms (want {turn_ms * 1.6:.0f}), end vs animationend {end_gap:.0f} ms")
    if css != f"{turn_ms * 1.6 / 1000:g}s":
        problems.append(f"bedtime flip lasts {css}, want {turn_ms * 1.6 / 1000:g}s")
    if abs(dur - turn_ms * 1.6) > 150:
        problems.append(f"bedtime walk took {dur:.0f} ms, want {turn_ms * 1.6:.0f} +-150")
    if abs(end_gap) > 150:
        problems.append(f"bedtime walk ended {end_gap:.0f} ms from the flip end")
    set_bedtime(page, False)

    slow = [t for t in page.evaluate("__long") if t > 300]
    if slow:
        problems.append(f"page turns blocked the page: {slow} ms")

    # into a new scene: the old plate keeps its pan while it fades, and after the fade the new plate pans again
    # (see fade_pan). Runs after the long-task check: repainting is slow.
    fade_pan(page, problems)
    held_in_fade(page, problems)
    page.context.close()

    # reduced motion: no flip, no walk, arrive at once
    page = open_reader(browser, problems, reduced_motion="reduce")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(300)
    r = page.evaluate("[document.getElementById('pageBox').className, Stage.state(), AR.reader.index]")
    if "turn-next" in r[0] or r[1]["walking"] or r[1]["offset"] != r[2] * step:
        problems.append(f"reduced motion: {r}")
    want = page.evaluate(f"AR.panFor({r[2]}).pan")
    if abs(r[1]["pan"] - want) > 0.01:
        problems.append(f"reduced motion: pan {r[1]['pan']}, want {want}")
    page.context.close()

    open_pan(browser, problems)
    return [f"[sync] {p}" for p in problems]


def idle(page):
    """Wait until nothing moves: no walk and no fade."""
    page.wait_for_function("!Stage.state().walking && Stage.state().fadePan === null", timeout=60000, polling=100)
    page.wait_for_timeout(200)


def same(a, b):
    return a is not None and b is not None and abs(a - b) <= 0.01


def fade_pan(page, problems):
    """Turn from the last page of a run into a new scene, with the new plate painted (fade at once) and not yet
    painted (the old plate waits on screen, then fades). Frames are recorded from before the turn until the fade ends.
    Before and during the fade the old plate stays at its own pan; after it, the new plate is at the page's pan, and
    it moves again on the next turn inside the new scene."""
    ends = page.evaluate("""AR.reader.pages.map((_, i) => i).filter((i) => i + 2 < AR.reader.pages.length
      && AR.panFor(i).pan > 0 && AR.panFor(i + 1).run !== AR.panFor(i).run && AR.panFor(i + 2).run === AR.panFor(i + 1).run)""")
    for i, painted in ((ends[0], True), (ends[1], False)):
        page.evaluate(f"AR.goTo({i}, false)")
        idle(page)
        old_pan = page.evaluate("Stage.state().pan")
        if not painted:
            page.evaluate(f"Stage.forget(AR.reader.pages[{i + 1}].scene.scene)")
        page.evaluate("""window.__frames = []; window.__fadeDone = false;
          (function look() {
            const s = Stage.state();
            __frames.push([s.fadePan, s.platePan, s.pan]);
            const seen = __frames.some((f) => f[0] !== null);
            if (seen && s.fadePan === null) { __fadeDone = true; return; }
            requestAnimationFrame(look);
          })();""")
        page.keyboard.press("ArrowRight")
        page.wait_for_function("__fadeDone", timeout=90000, polling=200)
        frames = page.evaluate("__frames")
        first = next(k for k, f in enumerate(frames) if f[0] is not None)
        last = max(k for k, f in enumerate(frames) if f[0] is not None)
        before, during, after = frames[:first], frames[first:last + 1], frames[last + 1:]
        print(f"[sync] fade into a new scene from page {i} (new plate painted: {painted}): old pan {old_pan:.1f}, "
              f"{len(before)} frames before, {len(during)} during, after {after}")
        bad = sorted({round(f[1], 2) for f in before if not same(f[1], old_pan)})
        if bad:
            problems.append(f"old plate moved before the fade from page {i} (painted {painted}): pans {bad}, want {old_pan:.2f}")
        bad = sorted({round(f[0], 2) for f in during if not same(f[0], old_pan)})
        if bad:
            problems.append(f"old plate moved during the fade from page {i} (painted {painted}): pans {bad}, want {old_pan:.2f}")
        if not after or not same(after[-1][1], after[-1][2]):
            problems.append(f"after the fade from page {i} (painted {painted}) the plate is at {after[-1:]}, want platePan === pan")
        idle(page)
        s, want = page.evaluate("[Stage.state(), AR.panFor(AR.reader.index).pan]")
        if not same(s["platePan"], want) or not same(s["pan"], want):
            problems.append(f"after the fade from page {i} (painted {painted}): platePan {s['platePan']}, pan {s['pan']}, want {want}")
        page.keyboard.press("ArrowRight")
        idle(page)
        t, want2 = page.evaluate("[Stage.state(), AR.panFor(AR.reader.index).pan]")
        if not same(t["platePan"], want2) or not same(t["pan"], want2) or same(t["platePan"], s["platePan"]):
            problems.append(f"next turn in the new scene (from page {i + 1}, painted {painted}): platePan {s['platePan']} -> "
                            f"{t['platePan']}, pan {t['pan']}, want {want2} (moved)")


def held_in_fade(page, problems):
    """B-007: a scene fade is running (into B, painted) when the reader jumps on to page c, whose scene C is not
    painted yet. While C paints, the plate on screen (B, still fading in) stays at B's own pan, never at c's pan;
    when C's plate arrives it fades in from B at B's pan, and after that platePan === pan === panFor(c).
    Stage.state().drawn is the plate each frame really drew on top and its pan, so a draw that skips shownPan()
    shows up here."""
    a, c = page.evaluate("""(() => { const P = AR.reader.pages, n = P.length, id = (i) => P[i].scene.scene;
      for (let a = 0; a + 1 < n; a++) {
        const b = a + 1;
        if (AR.panFor(b).run === AR.panFor(a).run || id(a) === id(b)) continue;
        for (let c = b + 2; c < n; c++)
          if (id(c) !== id(b) && id(c) !== id(a) && AR.panFor(c).pan !== AR.panFor(b).pan && AR.panFor(c).pan > 0) return [a, c];
      }
      return [-1, -1]; })()""")
    if a < 0:
        problems.append("held in fade: no two scene changes to test with")
        return
    b = a + 1
    sb, sc, pan_b, pan_c = page.evaluate(f"""[AR.reader.pages[{b}].scene.scene, AR.reader.pages[{c}].scene.scene,
      AR.panFor({b}).pan, AR.panFor({c}).pan]""")
    page.evaluate(f"AR.goTo({a}, false)")
    idle(page)
    page.wait_for_function(f"Stage.isPainted([{sb!r}])", timeout=120000, polling=500)
    page.evaluate(f"Stage.forget({sc!r})")
    page.evaluate("""window.__frames = []; window.__fadeDone = false;
      (function look() {
        const s = Stage.state();
        __frames.push([Stage.current(), s.fadePan, s.platePan, s.pan, s.drawn]);
        if (Stage.current() === %r && s.fadePan === null && __frames.some((f) => f[0] === %r && f[1] !== null)) { __fadeDone = true; return; }
        requestAnimationFrame(() => setTimeout(look, 0));
      })();""" % (sc, sc))
    page.keyboard.press("ArrowRight")   # into B: its plate is painted, so the fade starts at once
    page.wait_for_function("Stage.state().fadePan !== null", timeout=10000, polling=20)
    page.evaluate(f"AR.goTo({c}, false)")   # on to C while that fade still runs
    mid = page.evaluate("Stage.state().fadePan !== null")
    page.wait_for_function("__fadeDone", timeout=120000, polling=200)
    frames = page.evaluate("__frames")
    on_b = [f for f in frames if f[0] == sb]
    into_c = [f for f in frames if f[0] == sc and f[1] is not None]
    after = [f for f in frames if f[0] == sc and f[1] is None]
    print(f"[sync] held in fade: pages {a} -> {b} ({sb}, pan {pan_b}) -> {c} ({sc}, pan {pan_c}), jump during the fade {mid}, "
          f"{len(on_b)} frames on B, {len(into_c)} fading into C, after {after[-1:]}")
    if not mid:
        problems.append("held in fade: the fade into B had ended before the jump to C (no fade running)")
    bad = sorted({round(f[2], 2) for f in on_b if not same(f[2], pan_b)})
    bad += sorted({round(f[4]["pan"], 2) for f in frames if f[4]["scene"] == sb and not same(f[4]["pan"], pan_b)})
    if bad:
        problems.append(f"held in fade: plate B moved while C was painting: pans {bad}, want {pan_b}")
    bad = sorted({round(f[1], 2) for f in into_c if not same(f[1], pan_b)})
    if bad:
        problems.append(f"held in fade: plate B moved while fading out to C: pans {bad}, want {pan_b}")
    bad = sorted({round(f[4]["pan"], 2) for f in frames if f[4]["scene"] == sc and not same(f[4]["pan"], pan_c)})
    if bad:
        problems.append(f"held in fade: plate C drawn at pans {bad} while fading in, want {pan_c}")
    if not into_c or not after or not all(same(after[-1][k], pan_c) for k in (2, 3)):
        problems.append(f"held in fade: after the fade into C the plate is at {after[-1:]}, want platePan === pan === {pan_c}")
    idle(page)
    s = page.evaluate("Stage.state()")
    if not same(s["platePan"], pan_c) or not same(s["pan"], pan_c):
        problems.append(f"held in fade: at rest platePan {s['platePan']}, pan {s['pan']}, want {pan_c}")


def open_pan(browser, problems):
    """Open the book (and jump) straight into the middle of a painted scene that is not the seafront: the plate
    is at that page's pan, not 0, and moves on the next turn."""
    page = open_reader(browser, problems)
    i, word = page.evaluate("""(() => { const P = AR.reader.pages;
      const i = P.findIndex((pg, k) => k + 1 < P.length && pg.type === 'text' && pg.scene.scene !== 'seafront'
        && AR.panFor(k).pan > 0 && AR.panFor(k + 1).run === AR.panFor(k).run && P[k + 1].type === 'text');
      return [i, P[i].word]; })()""")

    def look(how):
        idle(page)
        s, k, want, scene = page.evaluate("[Stage.state(), AR.reader.index, AR.panFor(AR.reader.index).pan, Stage.current()]")
        print(f"[sync] {how} page {k} ({scene}): platePan {s['platePan']}, pan {s['pan']}, want {want}")
        if scene == "seafront" or want <= 0:
            problems.append(f"{how}: landed on page {k} ({scene}, pan {want}), want a mid-scene page off the seafront")
        if not same(s["platePan"], want) or not same(s["pan"], want):
            problems.append(f"{how} page {k}: platePan {s['platePan']}, pan {s['pan']}, want {want}")
        page.keyboard.press("ArrowRight")
        idle(page)
        t, want2 = page.evaluate("[Stage.state(), AR.panFor(AR.reader.index).pan]")
        if not same(t["platePan"], want2) or same(t["platePan"], s["platePan"]):
            problems.append(f"{how}: next turn platePan {s['platePan']} -> {t['platePan']}, want {want2} (moved)")

    page.evaluate("AR.goTo(3, false)")
    idle(page)
    # the scene must be painted already, so the jump takes the painted path (no wait on screen)
    page.wait_for_function(f"Stage.isPainted([AR.reader.pages[{i}].scene.scene])", timeout=120000, polling=500)
    page.evaluate(f"AR.goTo({i}, false)")
    look("jump into")
    page.context.close()

    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    watch(page, problems)
    page.add_init_script("localStorage.setItem('ambient-reading', JSON.stringify({started: true, word: %d}))" % word)
    page.goto(PAGE)
    page.click("#readBtn")
    page.wait_for_function("AR.reader.index >= 0", timeout=90000)
    page.wait_for_timeout(500)
    set_bedtime(page, False)
    look("open at")
    ctx.close()
