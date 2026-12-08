"""F7 'Last time' strip: one line above the page on return, gone after 5 s, on tap or on a page turn."""
import json
import re
import time

from check import PAGE, watch  # noqa: F401

HOUR = 3600 * 1000


def open_reader(browser, seed, problems):
    page = browser.new_page(viewport={"width": 390, "height": 844})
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
    text = page.inner_text("#lastTime")
    sent = page.evaluate("AR.lastTime.lastSentences(2000)")
    body = page.evaluate("AR.words.flat().slice(0, 2000).join(' ')")
    if not sent or re.sub(r"^… ", "", sent) not in body:
        problems.append(f"sentences not from book text before the saved word: {sent!r}")
    if not re.search(r"[.!?][’”)]*$", sent):
        problems.append(f"sentences do not end on a full stop: {sent!r}")
    one = page.evaluate("AR.lastTime.lastSentences(2000, 1)")
    if text.strip() != one or not one:
        problems.append(f"strip text {text!r} is not lastSentences(2000, 1) {one!r}")
    if not re.search(r"[.!?][’”)]*$", text.strip()):
        problems.append(f"strip text does not end on a full stop: {text!r}")
    if re.sub(r"^… ", "", text.strip()) not in body:
        problems.append("strip text is not from the words before the saved word")
    page.wait_for_timeout(1500)
    if not page.is_visible("#lastTime"):
        problems.append("strip hid before 2 s")
    box = page.evaluate("(() => { const r = document.getElementById('lastTime').getBoundingClientRect(); return r.height; })()")
    if box > 24:
        problems.append(f"strip is not one line: height {box}")
    if not page.is_visible("#page"):
        problems.append("page text hidden while strip shows")
    style = page.evaluate("(() => { const s = getComputedStyle(document.getElementById('lastTime')); return [s.boxShadow, s.borderTopWidth, s.backgroundColor]; })()")
    if style[0] != "none" or style[1] != "0px" or style[2] != "rgba(0, 0, 0, 0)":
        problems.append(f"strip has box styling: {style}")
    idx = page.evaluate("AR.reader.index")
    page.click("#lastTime")
    page.wait_for_selector("#lastTime", state="hidden", timeout=3000)
    if page.evaluate("AR.reader.index") != idx:
        problems.append("tap on strip turned the page")
    page.set_viewport_size({"width": 1280, "height": 800})
    page.wait_for_timeout(800)
    if page.is_visible("#lastTime"):
        problems.append("strip came back after resize")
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
            texts.append(page.inner_text("#lastTime").strip())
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
