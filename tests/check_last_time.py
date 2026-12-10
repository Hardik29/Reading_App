"""F7 'Last time' strip: scene label + last two sentences under the page text on return, gone after 5 s, on tap or on a page turn."""
import json
import re
import time

from check import PAGE, watch  # noqa: F401

HOUR = 3600 * 1000


LINES_JS = """(() => { const out = [];
  document.querySelectorAll('#page p').forEach((p) => { const r = document.createRange(); r.selectNodeContents(p);
    for (const q of r.getClientRects()) out.push([q.left, q.top, q.right, q.bottom].map(Math.round)); });
  return out; })()"""
STRIP_JS = """(() => [...document.querySelectorAll('#lastTime .lt-label, #lastTime .lt-text')].map((e) => {
  const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom].map(Math.round); }))()"""
EXPECT_JS = """(() => { const W = AR.settings.word, w = AR.words.flat().slice(0, W), end = (t) => /[.!?][’”)"']*$/.test(t);
  let e = w.length - 1; while (e >= 0 && !end(w[e])) e--;
  let s = e, f = 0; while (s > 0) { if (end(w[s - 1]) && ++f === 2) break; s--; }
  let part = w.slice(s, e + 1);
  let n = 0, para = 0; for (; para < AR.words.length; para++) { n += AR.words[para].length; if (n > W) break; }
  return { sentences: part.join(' '), label: AR.sceneFor(para).label, words: part.length }; })()"""


def end_of(shown, full, name):
    """The shown text is the whole of `full`, or '… ' plus the exact end of it (whole words)."""
    if not shown:
        return [f"{name}: strip sentences are empty"]
    if shown == full:
        return []
    tail = shown[2:] if shown.startswith("… ") else None
    if tail and full.endswith(" " + tail):
        return []
    return [f"{name}: strip sentences {shown!r} are not the end of the last two sentences {full!r}"]


def open_reader(browser, seed, problems, size=(390, 844)):
    page = browser.new_page(viewport={"width": size[0], "height": size[1]})
    watch(page, problems)
    page.add_init_script(f"localStorage.setItem('ambient-reading', JSON.stringify({json.dumps(seed)}))")
    page.goto(PAGE)
    page.click("#readBtn")
    page.wait_for_function("AR.reader.index >= 0", timeout=90000)
    return page


def run(browser):
    problems = []
    ago = lambda h: int(time.time() * 1000) - h * HOUR  # noqa: E731
    seed = {"started": True, "word": 2000, "lastSeen": ago(9)}

    page = open_reader(browser, seed, problems)
    page.wait_for_selector("#lastTime", state="visible", timeout=5000)
    want = page.evaluate(EXPECT_JS)
    got = page.evaluate("AR.lastTime.text(2000)")
    label = page.inner_text("#lastTime .lt-label").strip()
    sent = page.inner_text("#lastTime .lt-text").strip()
    if got != {"label": want["label"], "sentences": want["sentences"]}:
        problems.append(f"AR.lastTime.text(2000) {got!r} is not the scene label and last two sentences {want!r}")
    if page.evaluate("AR.lastTime.lastSentences(2000, 2)") != want["sentences"]:
        problems.append("AR.lastTime.lastSentences(2000, 2) is not the last two sentences from the book")
    if label != want["label"] or not label:
        problems.append(f"strip label {label!r} is not the scene label {want['label']!r}")
    problems += end_of(sent, want["sentences"], "phone")
    if not re.search(r"[.!?][’”)]*$", sent):
        problems.append(f"strip sentences do not end on a full stop: {sent!r}")
    page.wait_for_timeout(1500)
    if not page.is_visible("#lastTime"):
        problems.append("strip hid before 2 s")
    if not page.is_visible("#page"):
        problems.append("page text hidden while strip shows")
    # a longer strip must not move or cover the page text (phone and laptop, checked below for laptop)
    lh = page.evaluate("parseFloat(getComputedStyle(document.querySelector('#lastTime .lt-text')).lineHeight)")
    th = page.evaluate("document.querySelector('#lastTime .lt-text').getBoundingClientRect().height")
    if th > 3 * lh + 1:
        problems.append(f"strip sentences take more than 3 lines: {th} px of {lh} px lines")
    lines_on = page.evaluate(LINES_JS)
    strip = page.evaluate(STRIP_JS)
    for a in strip:
        for b in lines_on:
            if a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]:
                problems.append(f"strip {a} overlaps a text line {b}")
                break
    box = page.evaluate("(() => { const r = document.getElementById('lastTime').getBoundingClientRect(); return [r.top, r.bottom]; })()")
    pg = page.evaluate("(() => { const r = document.getElementById('pageBox').getBoundingClientRect(); return [r.top, r.bottom]; })()")
    if box[1] > pg[1] + 1:
        problems.append(f"strip runs below the page area: {box} vs {pg}")
    style = page.evaluate("(() => { const s = getComputedStyle(document.getElementById('lastTime')); return [s.boxShadow, s.borderTopWidth, s.backgroundColor]; })()")
    if style[0] != "none" or style[1] != "0px" or style[2] != "rgba(0, 0, 0, 0)":
        problems.append(f"strip has box styling: {style}")
    idx = page.evaluate("AR.reader.index")
    page.click("#lastTime")
    page.wait_for_selector("#lastTime", state="hidden", timeout=3000)
    if page.evaluate("AR.reader.index") != idx:
        problems.append("tap on strip turned the page")
    if page.evaluate(LINES_JS) != lines_on:
        problems.append("text lines moved when the strip hid")
    page.set_viewport_size({"width": 1280, "height": 800})
    page.wait_for_timeout(800)
    if page.is_visible("#lastTime"):
        problems.append("strip came back after resize")
    page.close()

    # laptop, and the largest text size in the Aa menu (26 px) on phone and laptop
    for name, size, font in [("laptop", (1280, 800), 0), ("phone 26px", (390, 844), 26), ("laptop 26px", (1280, 800), 26)]:
        page = open_reader(browser, {**seed, "fontSize": font}, problems, size)
        page.wait_for_selector("#lastTime", state="visible", timeout=5000)
        lines_on, strip = page.evaluate(LINES_JS), page.evaluate(STRIP_JS)
        if not strip:
            problems.append(f"{name}: strip has no label or sentences")
        else:
            problems += end_of(page.inner_text("#lastTime .lt-text").strip(), page.evaluate(EXPECT_JS)["sentences"], name)
            if "phone" in name and strip[-1][3] - strip[-1][1] > 3 * 18 + 1:
                problems.append(f"{name}: strip sentences take more than 3 lines: {strip[-1]}")
        for a in strip:
            for b in lines_on:
                if a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]:
                    problems.append(f"{name}: strip {a} overlaps a text line {b}")
                    break
        box = page.evaluate("(() => { const r = document.getElementById('lastTime').getBoundingClientRect(); return [r.top, r.bottom]; })()")
        pg = page.evaluate("(() => { const r = document.getElementById('pageBox').getBoundingClientRect(); return [r.top, r.bottom]; })()")
        if box[1] > pg[1] + 1:
            problems.append(f"{name}: strip runs below the page area (cut off): {box} vs {pg}")
        page.evaluate("AR.lastTime.hide()")
        page.wait_for_selector("#lastTime", state="hidden", timeout=3000)
        if page.evaluate(LINES_JS) != lines_on:
            problems.append(f"{name}: text lines moved when the strip hid")
        page.close()

    # saved word on the "The End" page: the strip is visible, inside the page area, not over the text
    for name, size in [("end page phone", (390, 844)), ("end page laptop", (1280, 800))]:
        page = open_reader(browser, {**seed, "word": 7000}, problems, size)
        page.wait_for_selector("#lastTime", state="visible", timeout=5000)
        on_end = page.evaluate("!!document.querySelector('#page .end')")
        lines_on, strip = page.evaluate(LINES_JS), page.evaluate(STRIP_JS)
        pg = page.evaluate("(() => { const r = document.getElementById('pageBox').getBoundingClientRect(); return [r.top, r.bottom]; })()")
        if not on_end:
            problems.append(f"{name}: word 7000 did not open the The End page")
        if not strip or not page.evaluate("document.getElementById('lastTime').getBoundingClientRect().height > 0"):
            problems.append(f"{name}: strip not visible on the The End page")
        for a in strip:
            if a[1] < pg[0] - 1 or a[3] > pg[1] + 1:
                problems.append(f"{name}: strip {a} is outside the page area {pg}")
            for b in lines_on:
                if a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]:
                    problems.append(f"{name}: strip {a} overlaps a text line {b}")
                    break
        page.evaluate("AR.lastTime.hide()")
        page.wait_for_selector("#lastTime", state="hidden", timeout=3000)
        if page.evaluate(LINES_JS) != lines_on:
            problems.append(f"{name}: text lines moved when the strip hid")
        page.close()

    page = open_reader(browser, seed, problems)
    page.wait_for_selector("#lastTime", state="visible", timeout=5000)
    page.wait_for_timeout(2000)
    if not page.is_visible("#lastTime"):
        problems.append("strip not visible at 2 s")
    page.wait_for_selector("#lastTime", state="hidden", timeout=6000)  # self-hides after 5 s
    page.close()

    page = open_reader(browser, seed, problems)
    page.wait_for_selector("#lastTime", state="visible", timeout=5000)
    # wait for plates first: a background paint step can stall the main thread on software GL (bug B-006)
    page.wait_for_function("Stage.isPainted(AR.sceneNames)", timeout=90000)
    page.evaluate("AR.lastTime.show()")   # the strip hid itself while we waited (5 s): show it again
    page.wait_for_selector("#lastTime", state="visible", timeout=5000)
    idx = page.evaluate("AR.reader.index")
    page.keyboard.press("ArrowRight")
    page.wait_for_selector("#lastTime", state="hidden", timeout=3000)
    page.wait_for_timeout(400)
    if page.evaluate("AR.reader.index") != idx + 1:
        problems.append("page did not turn with the strip showing")
    page.close()

    # come back twice (tab hidden, 9 hours pass, tab shown): the strip behaves the same both times;
    # coming back while on the library screen shows nothing
    page = open_reader(browser, {"started": True, "word": 2000}, problems)
    page.evaluate("""(() => { window.__vis = 'visible'; window.__shift = 0; const real = Date.now;
      Date.now = () => real() + window.__shift;
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__vis });
      window.__away = () => { __vis = 'hidden'; document.dispatchEvent(new Event('visibilitychange'));
        __shift += 9 * 3600 * 1000; __vis = 'visible'; document.dispatchEvent(new Event('visibilitychange')); };
    })()""")
    texts = []
    for n in (1, 2):
        page.evaluate("__away()")
        try:
            page.wait_for_selector("#lastTime", state="visible", timeout=3000)
            texts.append(page.inner_text("#lastTime").strip())  # label and sentences
            # self-hides after 5 s, then fades (0.5 s, or 1.2 s in bedtime, which is on at night)
            page.wait_for_selector("#lastTime", state="hidden", timeout=9000)
        except Exception:  # noqa: BLE001
            problems.append(f"return {n}: strip did not show and then hide by itself")
    if len(texts) == 2 and (texts[0] != texts[1] or not texts[0]):
        problems.append(f"return twice: strip text differs {texts}")
    page.evaluate("AR.showView('library')")
    page.evaluate("__away()")
    page.wait_for_timeout(500)
    if page.evaluate("AR.lastTime.isShown()"):
        problems.append("strip shown on return while on the library screen")
    page.close()

    for name, s in [("1 hour", {**seed, "lastSeen": ago(1)}),
                    ("no lastSeen", {"started": True, "word": 2000}),
                    ("word 0", {**seed, "word": 0})]:
        page = open_reader(browser, s, problems)
        page.wait_for_timeout(800)
        if page.is_visible("#lastTime"):
            problems.append(f"strip shown for case: {name}")
        page.close()
    return [f"[last-time] {p}" for p in problems]
