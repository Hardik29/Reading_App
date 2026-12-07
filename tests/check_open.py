"""Opening the book is fast: the first page shows within 8 s, the rest paints in the background."""
import time

from check import PAGE, watch

OPEN_LIMIT_MS = 8000


def run(browser):
    problems = []
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    watch(page, problems)
    t0 = time.time()
    page.goto(PAGE)
    page.wait_for_function("AR.reader.index >= 0", timeout=90000, polling=100)
    ms = round((time.time() - t0) * 1000)
    print(f"[open] first page after {ms} ms")
    if ms > OPEN_LIMIT_MS:
        problems.append(f"book opened after {ms} ms, limit {OPEN_LIMIT_MS}")

    line = page.evaluate("document.getElementById('loadLine').textContent").replace(" …", "").strip()
    want = page.evaluate("""(() => {
      const pg = AR.reader.pages[AR.reader.index];
      const w = pg.type === 'text' ? AR.words[pg.pieces[0].para].slice(pg.pieces[0].from, pg.pieces[0].to) : AR.words[0];
      return w.join(' ');
    })()""")
    if not line or not want.startswith(line):
        problems.append(f"loadLine {line!r} is not the start of the first page {want[:60]!r}")

    # jump at once to the last text page while the rest still paints
    page.evaluate("""(() => { const s = document.getElementById('slider');
      s.value = AR.reader.pages.length - 1; s.dispatchEvent(new Event('input')); })()""")
    page.wait_for_function("Stage.isPainted(AR.sceneNames)", timeout=90000, polling=500)
    page.wait_for_timeout(300)
    worst = page.evaluate("Math.max(...Stage.paintLog)")
    if not worst < 300:
        problems.append(f"a paint step took {worst} ms (limit 300)")
    ctx.close()
    return [f"[open] {p}" for p in problems]
