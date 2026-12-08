"""Page hooks and the last-seen stamp."""
import json
import time

from check import PAGE, IGNORED, watch  # noqa: F401


def run(browser):
    problems = []
    page = browser.new_page(viewport={"width": 390, "height": 844})
    watch(page, problems)
    page.add_init_script("localStorage.setItem('ambient-reading', JSON.stringify({started: true, word: -1}))")
    page.goto(PAGE)
    page.click("#readBtn")
    page.wait_for_function("AR.reader.index >= 0", timeout=90000)
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    k = page.evaluate("AR.reader.index")
    page.evaluate("window.__hook = []; AR.pageHooks.push((i, o, a) => __hook.push([i, o, a]))")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(400)
    hook = page.evaluate("__hook")
    if [k + 1, k, True] not in hook:
        problems.append(f"hook: expected {[k + 1, k, True]} in {hook}")
    saved = json.loads(page.evaluate("localStorage['ambient-reading']"))
    if abs(saved.get("lastSeen", 0) - time.time() * 1000) > 60000:
        problems.append(f"lastSeen not stamped: {saved.get('lastSeen')}")
    if page.evaluate("typeof AR.lastSeenAtLoad") != "number":
        problems.append("AR.lastSeenAtLoad is not a number")
    page.close()
    return [f"[hooks] {p}" for p in problems]
