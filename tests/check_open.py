"""Opening the book is fast: the first page shows within 8 s, the rest paints in the background."""
import io
import time

from PIL import Image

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

    # the first scene was painted while the waiting screen drew frames; keep its pixels
    first = page.evaluate("AR.reader.pages[AR.reader.index].scene.scene")
    page.evaluate("""(id) => { const im = Stage.plate(id); im.loadPixels(); window.__first = Array.from(im.pixels); }""", first)

    # jump at once to the last text page while the rest still paints
    page.evaluate("""(() => { const s = document.getElementById('slider');
      s.value = AR.reader.pages.length - 1; s.dispatchEvent(new Event('input')); })()""")
    page.wait_for_function("Stage.isPainted(AR.sceneNames)", timeout=90000, polling=500)
    page.wait_for_timeout(2500)
    log = page.evaluate("Stage.paintLog")
    if not log:
        problems.append("paintLog is empty")
    elif not max(log) < 300:
        problems.append(f"a paint step took {max(log)} ms (limit 300)")
    shown, wanted = page.evaluate("[Stage.current(), AR.reader.pages[AR.reader.index].scene.scene]")
    if shown != wanted:
        problems.append(f"stage shows {shown!r}, page wants {wanted!r}")

    # painting again with no frames in between gives the same picture
    diff = page.evaluate("""(id) => new Promise((done) => Stage.forget(id, () => {
      const im = Stage.plate(id); im.loadPixels();
      let sum = 0; const a = window.__first, b = im.pixels;
      if (a.length !== b.length) { done(-1); return; }
      for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
      done(sum / a.length);
    }))""", first)
    if not 0 <= diff < 0.01:
        problems.append(f"scene {first} painted twice differs (mean diff {diff})")
    ctx.close()
    return [f"[open] {p}" for p in problems] + run_waiting(browser)


def hero_drawn(page, width, height):
    """True when the stage strip under the waiting screen has dark (brushed) pixels where Father Brown stands."""
    for _ in range(20):
        if page.evaluate("!document.getElementById('loading').hidden"):
            shot = Image.open(io.BytesIO(page.screenshot())).convert("L")
            area = shot.crop((width // 2 - 70, height - 140, width // 2 + 70, height - 50))
            if sum(1 for v in area.getdata() if v < 100) > 50:
                return True
        page.wait_for_timeout(150)
    return False


def run_waiting(browser):
    """While the book opens, Father Brown is on screen (also with reduced motion: one still frame)."""
    problems = []
    for name, reduced in (("walking", "no-preference"), ("reduced motion", "reduce")):
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion=reduced)
        page = ctx.new_page()
        watch(page, problems)
        page.goto(PAGE)
        if not hero_drawn(page, 390, 844):
            problems.append(f"waiting screen ({name}): no Father Brown drawn on the stage strip")
        ctx.close()
    return [f"[open] {p}" for p in problems]
