"""Checks to run before every commit.

    pip install playwright && playwright install chromium
    python tests/check.py

Opens the reader at phone and laptop sizes and checks that:
  1. there are no script errors,
  2. no page's text overflows,
  3. swipe-up scene navigation works,
  4. turning pages never blocks the page for long (no "long tasks" over 300 ms),
  5. the bedtime switch dims the screen and is saved,
  6. finishing a scene starts the daily streak, and a saved freeze keeps it over one missed day,
  7. resizing the window while reading re-fits the pages without errors,
  8. settings saved by an older version (no scene field, freezes 0) still load.
Exits with code 1 if anything fails.
"""
import pathlib
import sys

from playwright.sync_api import sync_playwright

PAGE = (pathlib.Path(__file__).resolve().parent.parent / "index.html").as_uri()
SIZES = [("phone", 390, 844), ("laptop", 1280, 800)]
IGNORED = ("en-US.json", "/translations/", "ERR_TUNNEL", "ERR_INTERNET", "fonts.g")  # p5 translations and web fonts offline


def check(browser, name, width, height):
    problems = []
    page = browser.new_page(viewport={"width": width, "height": height})
    page.on("pageerror", lambda e: problems.append(f"script error: {e}"))
    # "Failed to load resource" messages carry no URL, so failed files are checked by URL below instead
    page.on("console", lambda m: problems.append(f"console error: {m.text}")
            if m.type == "error" and "Failed to load resource" not in m.text
            and not any(s in m.text for s in IGNORED) else None)
    page.on("response", lambda r: problems.append(f"file failed to load ({r.status}): {r.url}")
            if r.status >= 400 and not any(s in r.url for s in IGNORED) else None)

    page.goto(PAGE)
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    page.wait_for_timeout(500)
    page.evaluate("""window.__long = [];
      new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); })
        .observe({ type: 'longtask' });""")

    total = int(page.inner_text("#pageNum").split("/")[1])
    for _ in range(total):
        overflow = page.evaluate("(() => { const e = document.getElementById('page'); return e.scrollHeight - e.clientHeight; })()")
        if overflow > 2:
            problems.append(f"page {page.inner_text('#pageNum')} overflows by {overflow}px")
        page.keyboard.press("ArrowRight")
        page.wait_for_timeout(60)

    slow = [t for t in page.evaluate("window.__long") if t > 300]  # 300 ms leaves room for machines with no GPU
    if slow:
        problems.append(f"page turns blocked the page: {slow} ms")

    # scene navigation: ArrowUp/ArrowDown are the keyboard version of swiping
    page.evaluate("document.getElementById('slider').value = 3; document.getElementById('slider').dispatchEvent(new Event('input'))")
    page.wait_for_timeout(300)
    before = page.inner_text("#barSub")
    page.keyboard.press("ArrowDown")
    page.wait_for_timeout(400)
    after = page.inner_text("#barSub")
    if before == after:
        problems.append(f"swipe-up to next scene did nothing ({before})")

    # bedtime: the switch flips the dimmed screen, and the choice is saved
    before = page.get_attribute("html", "data-bedtime")
    page.click("#fontBtn")
    page.click("#bedToggle")
    after = page.get_attribute("html", "data-bedtime")
    saved = page.evaluate("JSON.parse(localStorage.getItem('ambient-reading')).bedtime")
    if before not in ("on", "off") or after == before or not saved or saved["on"] != (after == "on"):
        problems.append(f"bedtime switch did not work: {before} -> {after}, saved {saved}")

    # daily streak: paging through the book finished scenes today
    streak = page.evaluate("JSON.parse(localStorage.getItem('ambient-reading')).streak")
    today = page.evaluate("(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })()")
    if streak.get("count", 0) < 1 or streak.get("last") != today:
        problems.append(f"finishing a scene did not count for the streak: {streak}")

    # one missed day with a freeze saved: the library still shows the streak
    page.evaluate("""(() => {
      const s = JSON.parse(localStorage.getItem('ambient-reading'));
      const d = new Date(); d.setDate(d.getDate() - 2);
      s.streak = { count: 5, freezes: 1,
        last: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
      localStorage.setItem('ambient-reading', JSON.stringify(s));
    })()""")
    page.reload()
    page.wait_for_selector("#streakText", state="visible", timeout=30000)
    text = page.inner_text("#streakText")
    if "keep your 5-day streak" not in text:
        problems.append(f"streak freeze not shown in library: {text!r}")

    page.close()
    return [f"[{name}] {p}" for p in problems]


def resize_check(browser):
    """Open the reader at phone size, then resize to laptop size mid-read."""
    import re
    problems = []
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.on("pageerror", lambda e: problems.append(f"script error: {e}"))
    page.goto(PAGE)
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    page.wait_for_timeout(500)
    page.set_viewport_size({"width": 1280, "height": 800})
    page.wait_for_timeout(600)
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    num = page.inner_text("#pageNum")
    if not re.match(r"^\d+ / \d+$", num):
        problems.append(f"page number after resize is {num!r}")
    else:
        total = page.evaluate("AR.reader.pages.length")
        if int(num.split("/")[1]) != total:
            problems.append(f"page number after resize is {num!r}, but the book has {total} pages")
    page.close()
    return [f"[resize] {p}" for p in problems]


def old_settings_check(browser):
    """Settings saved by an older version load: the reader opens at the saved word."""
    problems = []
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.on("pageerror", lambda e: problems.append(f"script error: {e}"))
    page.on("console", lambda m: problems.append(f"console error: {m.text}")
            if m.type == "error" and "Failed to load resource" not in m.text
            and not any(s in m.text for s in IGNORED) else None)
    page.on("response", lambda r: problems.append(f"file failed to load ({r.status}): {r.url}")
            if r.status >= 400 and not any(s in r.url for s in IGNORED) else None)
    page.add_init_script("""localStorage.setItem('ambient-reading', JSON.stringify(
      {started: true, word: 500, streak: {count: 3, last: '2026-12-06', freezes: 0}, bedtime: null, marks: [400]}))""")
    page.goto(PAGE)
    page.click("#readBtn")
    page.wait_for_function("AR.reader.index >= 0", timeout=90000)  # the first page shows once the scenes are painted
    word = page.evaluate("AR.reader.pages[AR.reader.index].word")
    if not 0 < word <= 500:
        problems.append(f"old settings: reader opened at word {word}, not in 1..500 (saved word 500)")
    marks = page.evaluate("AR.settings.marks.length")
    if marks != 1:
        problems.append(f"old settings: saved mark not loaded ({marks} marks)")
    page.close()
    return [f"[old settings] {p}" for p in problems]


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(args=sys.argv[1:])  # e.g. --use-gl=angle on machines without a GPU
        problems = []
        for size in SIZES:
            problems += check(browser, *size)
        problems += resize_check(browser)
        problems += old_settings_check(browser)
        browser.close()
    if problems:
        print("\n".join(problems))
        sys.exit(1)
    print("All checks passed.")


if __name__ == "__main__":
    main()
