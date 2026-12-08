"""B-006: painting the other scenes in the background never stalls the page. While the plates paint,
the reader turns a page every 700 ms; no gap between two frames reaches 300 ms and no paint step runs 300 ms."""
from check import PAGE, watch

LIMIT_MS = 300

RECORD = """window.__gaps = []; window.__paintedAt = null;
  (function look(prev) {
    requestAnimationFrame((t) => {
      __gaps.push(Math.round(t - prev));
      if (Stage.isPainted(AR.sceneNames)) { __paintedAt = performance.now(); return; }
      look(t);
    });
  })(performance.now());"""


def run(browser):
    problems = []
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    watch(page, problems)
    page.goto(PAGE)
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    page.wait_for_function("AR.reader.index >= 0", timeout=90000, polling=100)
    page.evaluate(RECORD)
    turns = 0
    for _ in range(400):   # at most 280 s
        if page.evaluate("__paintedAt !== null"):
            break
        page.keyboard.press("ArrowRight")
        turns += 1
        page.wait_for_timeout(700)
    gaps, log, painted = page.evaluate("[__gaps, Stage.paintLog, Stage.isPainted(AR.sceneNames)]")
    ctx.close()
    worst = sorted(gaps, reverse=True)[:5]
    print(f"[paint jank] {turns} turns, {len(gaps)} frames, worst frame gaps {worst} ms, "
          f"{len(log)} paint steps, longest {max(log or [0]):.0f} ms")
    if not painted:
        problems.append("the scenes were not all painted within 280 s")
    if max(gaps or [0]) >= LIMIT_MS:
        problems.append(f"a frame gap of {max(gaps)} ms while painting in the background (limit {LIMIT_MS})")
    if max(log or [0]) >= LIMIT_MS:
        problems.append(f"a paint step took {max(log):.0f} ms (limit {LIMIT_MS})")
    return [f"[paint jank] {p}" for p in problems]
