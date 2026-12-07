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
    """Screen rows of the stage band that holds the far hills and the top of the sea (world y 310..372)."""
    w, h = page.evaluate("[innerWidth, innerHeight]")
    scale = w / 600
    top = 560 - h / scale
    return round((310 - top) * scale), round((372 - top) * scale)


def seam_ratio(page):
    """Jump across the column where two copies of the backdrop meet, compared with the median jump
    between neighbouring columns of the hills and sea. A hard cut (the plate's edge showing) makes this
    far bigger than 1; smooth art stays near 1. (The sun and houses add their own edges elsewhere,
    so only the meeting column is looked at.)"""
    y0, y1 = band_rows(page)
    pan = page.evaluate("Stage.state().offset * AR.WORLD.FAR")
    seam = round((600 * (int(pan // 600) + 1) - pan) * 390 / 600)   # screen x where one copy ends and the next starts
    page.add_style_tag(content="#pageBox, .read-head { visibility: hidden !important; }")
    png = page.screenshot(clip={"x": 0, "y": y0, "width": 390, "height": y1 - y0})
    page.evaluate("document.querySelector('style:last-of-type').remove()")
    im = Image.open(io.BytesIO(png)).convert("RGB")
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
    at = max(jumps[max(0, seam - 2):seam + 2])
    return at / median, seam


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

    # the stage band changes and the backdrop pans by 45 world units
    diff = sum(ImageStat.Stat(ImageChops.difference(before_img, top_shot(page))).mean) / 3
    pan = (st[0]["pan"] - before["pan"]) % 600
    print(f"[sync] stage band diff {diff:.2f}, pan {pan:.1f}")
    if diff <= 2.0:
        problems.append(f"stage band barely changed on a page turn (mean diff {diff:.2f}, need > 2.0)")
    if abs(pan - 45) > 0.5:
        problems.append(f"backdrop pan moved {pan:.1f}, want 45")

    # no seam where two copies of the backdrop meet, at several pans
    for i in (3, 5, 7):
        page.evaluate(f"AR.goTo({i}, false)")
        page.wait_for_timeout(600)
        ratio, seam = seam_ratio(page)
        print(f"[sync] page {i}: seam at x={seam}, jump {ratio:.1f}x the median")
        if ratio > 4:
            problems.append(f"backdrop seam at x={seam} on page {i}: jump {ratio:.1f}x the median (limit 4)")
    page.evaluate("AR.goTo(%d, false)" % (st[1]))
    page.wait_for_timeout(300)

    # fast turns: 6 presses, 80 ms apart; none dropped, none backlogged
    k = page.evaluate("AR.reader.index")
    n0 = len(page.evaluate("Stage.walkLog"))
    for _ in range(6):
        page.keyboard.press("ArrowRight")
        page.wait_for_timeout(80)
    last_turn = page.evaluate("__turns[__turns.length - 1]")
    page.wait_for_timeout(turn_ms + 300)
    log = page.evaluate("Stage.walkLog")
    new = log[n0:] if len(log) < 50 else log[-6:]
    if len(new) != 6:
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
    if back[1] != 5 or back[0]["offset"] != ref["offset"] or abs(back[0]["pan"] - ref["pan"]) > 0.01:
        problems.append(f"after 3 right and 3 left: {back}, wanted {ref} at page 5")
    page.evaluate("AR.goTo(9, false)")
    page.evaluate("var s = document.getElementById('slider'); s.value = 6; s.dispatchEvent(new Event('input'))")
    settle(page)
    jump = page.evaluate("[Stage.state(), AR.reader.index]")
    if jump[1] != 5 or jump[0]["offset"] != ref["offset"] or abs(jump[0]["pan"] - ref["pan"]) > 0.01:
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
    page.context.close()

    # reduced motion: no flip, no walk, arrive at once
    page = open_reader(browser, problems, reduced_motion="reduce")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(300)
    r = page.evaluate("[document.getElementById('pageBox').className, Stage.state(), AR.reader.index]")
    if "turn-next" in r[0] or r[1]["walking"] or r[1]["offset"] != r[2] * step:
        problems.append(f"reduced motion: {r}")
    want = (r[2] * step * 0.3) % 600
    if abs(r[1]["pan"] - want) > 0.01:
        problems.append(f"reduced motion: pan {r[1]['pan']}, want {want}")
    page.context.close()
    return [f"[sync] {p}" for p in problems]
