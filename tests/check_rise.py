"""I-002 fix 2: on a tall phone the painted scene rises to just below the text.

The text is paginated into a half-page box (PAGE_FILL 0.55 of #page's content height, plus its padding, as #measure). On a 390x844 phone the
top of the landscape (the far headland ridge, world y SKYLINE) must sit 0..40 px below that line, and 70 px
below the line the screen (text hidden) must already be landscape, not sky. The laptop reader column
(620x800, also taller than wide) follows the same rule. The world is never shown smaller than at the
normal framing (the whole 600-unit world across the screen).
Turning the phone sideways (844x390, short and wide) keeps the normal framing, and turning it back gives the
same tall framing as before (the plates are repainted for it)."""
import io

from PIL import Image

from check import PAGE, watch

PAGE_FILL = 0.55
SKYLINE = 246   # world y of the top of the far headland ridge (js/stage/plates.js)
SIZES = [("phone", 390, 844, ["seafront", "dark"]), ("laptop", 1280, 800, ["seafront"])]
DIFF = 15   # sum of RGB differences from the sky just above the line that counts as landscape (night colours are close)
LIMIT = """(() => {
  const el = document.getElementById('page'), cs = getComputedStyle(el), r = el.getBoundingClientRect();
  const pt = parseFloat(cs.paddingTop), pb = parseFloat(cs.paddingBottom);
  return r.top + pt + pb + (r.height - pt - pb) * %s;
})()""" % PAGE_FILL


def open_at(browser, problems, w, h):
    ctx = browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce")
    ctx.add_init_script("localStorage.setItem('ambient-reading', JSON.stringify({started: true, word: -1, dark: false}))")
    page = ctx.new_page()
    watch(page, problems)
    page.goto(PAGE)
    page.click("#readBtn")
    page.wait_for_function("AR.reader.index >= 0", timeout=90000)
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    return ctx, page


def row(img, y, x0, x1):
    return [img.getpixel((x, y)) for x in range(x0, x1)]


def run(browser):
    problems = []
    for size, w, h, scenes in SIZES:
        problems += check_size(browser, size, w, h, scenes)
    return [f"[rise] {p}" for p in problems]


def check_size(browser, size, w, h, scenes):
    problems = []
    ctx, page = open_at(browser, problems, w, h)
    if not page.evaluate("typeof Stage.view === 'function'"):
        ctx.close()
        return ["Stage.view() is missing (tests read the framing from it)"]
    for scene in scenes:
        index = page.evaluate(f"AR.reader.pages.findIndex((q) => q.type === 'text' && q.scene.scene === '{scene}')")
        page.evaluate(f"AR.goTo({index}, false)")
        page.wait_for_function(f"Stage.current() === '{scene}' && Stage.isPainted(['{scene}'])", timeout=90000, polling=500)
        page.wait_for_timeout(1800)
        limit = page.evaluate(LIMIT)
        v = page.evaluate("Stage.view()")
        sky_y = (SKYLINE - v["top"]) * v["scale"]
        page.add_style_tag(content="#pageBox, .read-head { visibility: hidden !important; }")
        img = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
        page.evaluate("document.querySelector('style:last-of-type').remove()")
        x0, x1 = page.evaluate("(() => { const r = document.getElementById('stage').getBoundingClientRect(); "
                               "return [Math.ceil(r.left), Math.floor(r.right)]; })()")   # the stage only, not the paper beside it
        sky = row(img, int(limit) - 4, x0, x1)
        ref = sorted(sky, key=sum)[len(sky) // 2]   # the sky just above the line
        low = row(img, int(limit) + 70, x0, x1)
        changed = sum(1 for px in low if sum(abs(a - b) for a, b in zip(px, ref)) > DIFF) / len(low)
        base = (x1 - x0) / 600
        print(f"[rise] {size} {scene}: text limit {limit:.0f} px, skyline {sky_y:.0f} px, scale {v['scale']:.2f}, "
              f"landscape at limit+70: {changed:.0%}")
        if not limit <= sky_y <= limit + 40:
            problems.append(f"{size} {scene}: skyline at {sky_y:.0f} px, want {limit:.0f}..{limit + 40:.0f} (just below the text)")
        if changed < 0.5:
            problems.append(f"{size} {scene}: 70 px below the text is still sky ({changed:.0%} landscape, want 50 %+)")
        if v["scale"] < base - 1e-6:
            problems.append(f"{size} {scene}: world shown smaller than normal (scale {v['scale']:.3f} < {base:.3f})")
    if size == "phone":
        problems += rotate(page, v)
    ctx.close()
    return problems


def rotate(page, tall):
    """Sideways and back: the framing follows the screen, and comes back to the tall one."""
    problems = []
    views = []
    for w, h in ((844, 390), (390, 844)):
        page.set_viewport_size({"width": w, "height": h})
        page.wait_for_timeout(1500)   # the reader re-fits 200 ms after a resize
        page.wait_for_function("Stage.isPainted([Stage.current()])", timeout=90000, polling=500)
        views.append(page.evaluate("[Stage.view(), document.getElementById('stage').getBoundingClientRect().width]"))
    (side, side_w), (back, _) = views
    print(f"[rise] sideways scale {side['scale']:.2f} (normal {side_w / 600:.2f}), back {back['scale']:.2f} (was {tall['scale']:.2f})")
    if abs(side["scale"] - side_w / 600) > 1e-6:
        problems.append(f"phone sideways: scale {side['scale']:.3f}, want the normal {side_w / 600:.3f}")
    if any(abs(back[k] - tall[k]) > 1e-6 for k in ("scale", "top", "left")):
        problems.append(f"phone turned back: framing {back}, want {tall}")
    return problems


if __name__ == "__main__":
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        out = run(b)
        b.close()
    print("RESULT", out)
