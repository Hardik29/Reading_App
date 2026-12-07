"""Checks to run before every commit.

    pip install playwright && playwright install chromium
    python tests/check.py

Opens the reader at phone and laptop sizes and checks that:
  1. there are no script errors,
  2. no page's text overflows,
  3. swipe-up scene navigation works,
  4. turning pages never blocks the page for long (no "long tasks" over 300 ms).
Exits with code 1 if anything fails.
"""
import pathlib
import sys

from playwright.sync_api import sync_playwright

PAGE = (pathlib.Path(__file__).resolve().parent.parent / "index.html").as_uri()
SIZES = [("phone", 390, 844), ("laptop", 1280, 800)]
IGNORED = ("en-US.json", "ERR_TUNNEL", "ERR_INTERNET", "fonts.g")  # p5 translations and web fonts offline


def check(browser, name, width, height):
    problems = []
    page = browser.new_page(viewport={"width": width, "height": height})
    page.on("pageerror", lambda e: problems.append(f"script error: {e}"))
    page.on("console", lambda m: problems.append(f"console error: {m.text}")
            if m.type == "error" and not any(s in m.text for s in IGNORED) else None)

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

    page.close()
    return [f"[{name}] {p}" for p in problems]


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(args=sys.argv[1:])  # e.g. --use-gl=angle on machines without a GPU
        problems = []
        for size in SIZES:
            problems += check(browser, *size)
        browser.close()
    if problems:
        print("\n".join(problems))
        sys.exit(1)
    print("All checks passed.")


if __name__ == "__main__":
    main()
