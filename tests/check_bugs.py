"""Bugs B-003 (same title), B-004 (full hook teaser), B-005 (Aa menu off the text)."""
import re

from check import PAGE, watch

TITLE = "The Wisdom of Father Brown"


def open_reader(browser, w, h, problems):
    page = browser.new_page(viewport={"width": w, "height": h})
    watch(page, problems)
    page.add_init_script("localStorage.setItem('ambient-reading', JSON.stringify({started: true, word: -1}))")
    page.goto(PAGE)
    library_title = page.inner_text("#cardTitle")
    page.click("#readBtn")
    page.wait_for_function("AR.reader.index >= 0", timeout=90000)
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    return page, library_title


def run(browser):
    problems = []
    page, lib = open_reader(browser, 390, 844, problems)
    bar = page.inner_text("#barTitle")
    prep = page.text_content("#prepTitle")
    if lib != TITLE or bar != TITLE or prep != TITLE:
        problems.append(f"B-003: library {lib!r} / reader {bar!r} / prepare {prep!r}, want {TITLE!r}")

    for ep in range(page.evaluate("AR.scenes.length") - 1):
        t = page.evaluate(f"AR.teaserFor({ep})")
        ok_end = re.search(r"[.!?][’”)]*$", t) or (t.endswith(" …") and len(re.sub(r"\W", "", t.split()[-2])) >= 3)
        if len(t.split()) > 31 or not ok_end:
            problems.append(f"B-004: teaser {ep}: {t!r}")
    hooks = page.evaluate("AR.reader.pages.map((pg, i) => pg.type === 'hook' ? i : -1).filter((i) => i >= 0)")
    for i in hooks:
        page.evaluate(f"AR.goTo({i}, false)")
        page.wait_for_selector('[data-act="next-scene"]', timeout=5000)
        ep = page.evaluate(f"AR.reader.pages[{i}].ep")
        if page.inner_text(".teaser") != page.evaluate(f"AR.teaserFor({ep})"):
            problems.append(f"B-004: hook page {i} teaser differs from AR.teaserFor({ep})")
        tb = page.evaluate("document.querySelector('.teaser').getBoundingClientRect().bottom")
        bt = page.evaluate("document.querySelector('[data-act=next-scene]').getBoundingClientRect().top")
        if tb > bt:
            problems.append(f"B-004: hook page {i} teaser bottom {tb} overlaps button top {bt}")

    page.evaluate(f"AR.goTo({hooks[0]} - 1, false)")
    page.wait_for_timeout(400)
    page.click("#fontBtn")
    menu_top = page.evaluate("document.getElementById('fontMenu').getBoundingClientRect().top")
    text_bottom = page.evaluate("(() => { const p = document.querySelectorAll('#page p'); return p.length ? p[p.length - 1].getBoundingClientRect().bottom : 0; })()")
    if menu_top < text_bottom:
        problems.append(f"B-005: phone menu top {menu_top} overlaps text bottom {text_bottom}")
    page.close()

    page, _ = open_reader(browser, 1280, 800, problems)
    page.click("#fontBtn")
    top = page.evaluate("document.getElementById('fontMenu').getBoundingClientRect().top")
    if top >= 120:
        problems.append(f"B-005: laptop menu top {top}, want < 120")
    page.close()
    return [f"[bugs] {p}" for p in problems]
