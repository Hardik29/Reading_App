"""B-006: painting the other scenes in the background never stalls a page turn.

Measured on the real GPU (readers have one): this check starts its own Chromium with GPU_ARGS and fails loudly
if that browser still renders in software. The software GL browser check.py hands in (SwiftShader) runs the
700 ms pass too, for info only (sprint master ruling 2026-12-09).

The reader turns a page every 700 ms from the moment the book opens. Inside every turn (key press to the end of
the turn, TURN_MS) while background painting is still going on, no gap between two frames reaches 300 ms. Turns
made while the reader waits for a scene still being painted (the old plate held on screen) have their own limit,
600 ms: that scene may paint during a turn (owner decision 2026-12-09). Painting still finishes while the reader
keeps turning (background painting pauses during turns, so this checks the pause never starves it). No paint step
after the book is open runs 300 ms on the main thread. Gaps outside turns, and the steps painted behind the
waiting screen while the book opens, are printed only. A reader-pace pass (rest 2-4 s, then turn) follows."""
from check import PAGE, watch
from check_sync import set_bedtime

GPU_ARGS = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]
LIMIT_MS = 300
WAIT_LIMIT_MS = 600   # turns while the reader waits for an unpainted scene (owner decision 2026-12-09, see measure)
FINISH_S = 280   # all scenes painted within this, turning a page every 700 ms

RECORD = """window.__gaps = []; window.__turns = []; window.__paintedAt = null;
  document.addEventListener('keydown', () => __turns.push({ start: performance.now(),
    end: performance.now() + AR.TURN_MS * Stage.slow(), painting: !Stage.isPainted(AR.sceneNames), held: Stage.state().holding }), true);
  (function look(prev) {
    requestAnimationFrame((t) => {
      const turn = __turns[__turns.length - 1];
      if (turn && t <= turn.end && Stage.state().holding) turn.held = true;
      __gaps.push([t, Math.round(t - prev)]);
      if (Stage.isPainted(AR.sceneNames) && __paintedAt === null) __paintedAt = performance.now();
      if (__paintedAt === null || t - __paintedAt < 2000) look(t);
    });
  })(performance.now());"""


def renderer(page):
    return page.evaluate("""(() => { const gl = document.createElement('canvas').getContext('webgl2');
      const e = gl && gl.getExtension('WEBGL_debug_renderer_info');
      return gl ? (e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : 'no webgl2'; })()""")


def run(browser):
    problems = []
    try:
        gpu = browser.browser_type.launch(args=GPU_ARGS)
    except Exception as e:   # no silent pass: without the GPU this check cannot measure what readers see
        return [f"[paint jank] could not start Chromium on the GPU ({GPU_ARGS}): {e}"]
    try:
        r = measure(gpu, problems, "GPU", check=True)
        if r is not None:
            reader_pace(gpu, problems)
    finally:
        gpu.close()
    measure(browser, [], "software GL, info only", check=False)
    return [f"[paint jank] {p}" for p in problems]


def measure(browser, problems, name, check):
    """The 700 ms pass. check=False only prints the numbers."""
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    watch(page, problems)
    page.goto(PAGE)
    gl = renderer(page)
    print(f"[paint jank] {name}: {gl}")
    if check and ("SwiftShader" in gl or "no webgl2" in gl):
        problems.append(f"the GPU browser renders in software ({gl}): start it on a real GPU")
        ctx.close()
        return None
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    page.wait_for_function("AR.reader.index >= 0", timeout=90000, polling=100)
    opened = page.evaluate("Stage.paintLog.length")   # steps painted behind the waiting screen
    set_bedtime(page, False)   # bedtime turns on by itself at night and makes a turn 1.6 times longer
    page.evaluate(RECORD)
    t0 = page.evaluate("performance.now()")
    last = page.evaluate("AR.reader.pages.length - 1")
    while page.evaluate("__paintedAt === null") and page.evaluate("performance.now()") - t0 < FINISH_S * 1000:
        # forward to the end of the book, then back: every press is a real turn
        key = "ArrowRight" if page.evaluate("AR.reader.index") < last else "ArrowLeft"
        if page.evaluate("AR.reader.index") == 0:
            key = "ArrowRight"
        page.keyboard.press(key)
        page.wait_for_timeout(700)
    gaps, turns, painted_at, log = page.evaluate("[__gaps, __turns, __paintedAt, Stage.paintLog]")
    ctx.close()

    counted = [w for w in turns if w["painting"] and not w["held"]]
    def inside(t, g, w):
        return t - g < w["end"] and t > w["start"]   # the gap (t - g .. t) overlaps the turn
    in_turn = [g for t, g in gaps if any(inside(t, g, w) for w in counted)]
    # Owner decision 2026-12-09: while the reader waits for an unpainted scene, that scene keeps painting during
    # turns and walks, so it always arrives; a small hitch on those turns is accepted, up to WAIT_LIMIT_MS.
    held = [g for t, g in gaps if any(inside(t, g, w) for w in turns if w["held"])]
    idle = [g for t, g in gaps if not any(inside(t, g, w) for w in turns)]
    top = lambda xs: sorted(xs, reverse=True)[:5]
    secs = (painted_at - t0) / 1000 if painted_at else None
    reading = log[opened:]   # paintLog is main-thread ms of each step (the GPU finishes it later, see plates.js idle())
    print(f"[paint jank] {name}: {len(turns)} turns ({len(counted)} with background painting, "
          f"{sum(w['held'] for w in turns)} waiting for a scene), all painted after "
          f"{'never' if secs is None else f'{secs:.0f} s'}; paint steps: {len(reading)} while reading, longest "
          f"{max(reading or [0]):.0f} ms; {opened} while the book opened, longest {max(log[:opened] or [0]):.0f} ms (info)")
    print(f"[paint jank] {name}: worst gaps: in turns {top(in_turn)} ms, waiting turns {top(held)} ms, "
          f"outside turns {top(idle)} ms (info)")
    if not check:
        return None
    if secs is None:
        problems.append(f"the scenes were not all painted within {FINISH_S} s of turning a page every 700 ms")
    if not counted:
        problems.append("no turn ran while background painting was going on")
    if max(in_turn or [0]) >= LIMIT_MS:
        problems.append(f"a frame gap of {max(in_turn)} ms inside a page turn while painting in the background (limit {LIMIT_MS})")
    if max(held or [0]) >= WAIT_LIMIT_MS:
        problems.append(f"a frame gap of {max(held)} ms inside a turn while the reader waits for a scene (limit {WAIT_LIMIT_MS})")
    if max(reading or [0]) >= LIMIT_MS:
        problems.append(f"a paint step took {max(reading):.0f} ms on the main thread while reading (limit {LIMIT_MS})")
    return True


def reader_pace(browser, problems):
    """A reader who rests 2-4 s on a page and then turns. In the 700 ms run above most steps paint the scene the
    reader waits for (turns with their own limit), so few background steps run there. Here background painting runs while
    the reader rests, and a turn can start while a step still keeps the GPU busy. Same rule: inside every turn
    with background painting, no frame gap reaches LIMIT_MS."""
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    watch(page, problems)
    page.goto(PAGE)
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    page.wait_for_function("AR.reader.index >= 0", timeout=90000, polling=100)
    set_bedtime(page, False)
    page.evaluate(RECORD)
    for i in range(12):
        if page.evaluate("Stage.isPainted(AR.sceneNames)"):
            break
        page.wait_for_timeout(2000 + 2000 * (i % 3) // 2)   # 2, 3, 4 s, again and again
        page.keyboard.press("ArrowRight")
    page.wait_for_timeout(1500)
    gaps, turns = page.evaluate("[__gaps, __turns]")
    ctx.close()
    counted = [w for w in turns if w["painting"] and not w["held"]]
    worst = [max([g for t, g in gaps if t - g < w["end"] and t > w["start"]] or [0]) for w in counted]
    print(f"[paint jank] reader pace: {len(turns)} turns, {len(counted)} with background painting, "
          f"worst gaps {sorted(worst, reverse=True)[:5]} ms")
    if not counted:
        problems.append("reader pace: no turn ran while background painting was going on")
    if max(worst or [0]) >= LIMIT_MS:
        problems.append(f"reader pace: a frame gap of {max(worst)} ms inside a page turn while painting "
                        f"in the background (limit {LIMIT_MS})")
