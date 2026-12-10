"""I-002: page text stays readable on the phone, with the sky art under it.

For seafront, room, dark and idea, in light, dark and bedtime looks: take the page with its text hidden, read the
pixels behind every text line, and compare with the text colour (WCAG contrast). The text colour is the line's
most extreme pixel in a second shot with the text shown, so the bedtime filter counts too. The worst 5 % of
background pixels of a line is what must read at 4.5 or more. Baseline numbers are printed.
Each scene is read on its first page and on its page whose text runs lowest (I-002 fix 2: the painted scene now
rises to just below the half-page text box, and a few pages run a line past it)."""
import io

from PIL import Image

from check import PAGE, watch
from check_sync import set_bedtime

SCENES = ["seafront", "room", "dark", "idea"]
LOOKS = ["light", "dark", "bedtime"]
MIN_CONTRAST = 4.5
LINES = """(() => {
  const out = [], r = document.createRange();
  const walker = document.createTreeWalker(document.getElementById('page'), NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim()) continue;
    r.selectNodeContents(n);
    for (const q of r.getClientRects()) if (q.width > 8 && q.height > 6) out.push([q.left, q.top, q.right, q.bottom]);
  }
  return out;
})()"""
LOWEST = """((scene) => {   // the text page of this scene whose last line ends lowest on screen
  const el = document.getElementById('page'), r = document.createRange();
  let best = -1, low = -1;
  AR.reader.pages.forEach((q, i) => {
    if (q.type !== 'text' || q.scene.scene !== scene) return;
    AR.render(i);
    for (const p of el.querySelectorAll('p')) { r.selectNodeContents(p); for (const b of r.getClientRects()) if (b.bottom > low) { low = b.bottom; best = i; } }
  });
  AR.render(AR.reader.index);
  return best;
})"""


def lum(px):
    def f(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(px[0]) + 0.7152 * f(px[1]) + 0.0722 * f(px[2])


def ratio(a, b):
    hi, lo = max(a, b), min(a, b)
    return (hi + 0.05) / (lo + 0.05)


def crop(img, box):
    l, t, r, b = (int(box[0]), int(box[1]), int(box[2]) + 1, int(box[3]) + 1)
    return list(img.crop((max(0, l), max(0, t), min(img.width, r), min(img.height, b))).getdata())


def worst_line(shown, bare, boxes):
    """Lowest contrast over all lines: (ratio, box)."""
    worst = (99.0, None)
    for box in boxes:
        bg = [lum(px) for px in crop(bare, box)]
        ink = crop(shown, box)
        if not bg or not ink:
            continue
        mid = sorted(bg)[len(bg) // 2]
        text = max((lum(px) for px in ink), key=lambda v: abs(v - mid))   # the pixel farthest from the background
        rs = sorted(ratio(text, b) for b in bg)
        low = rs[int(len(rs) * 0.05)]
        if low < worst[0]:
            worst = (low, box)
    return worst


def run(browser):
    problems = []
    for look in LOOKS:
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        ctx.add_init_script("localStorage.setItem('ambient-reading', JSON.stringify({started: true, word: -1, dark: %s}))"
                            % ("true" if look == "dark" else "false"))
        page = ctx.new_page()
        watch(page, problems)
        page.goto(PAGE)
        page.click("#readBtn")
        page.wait_for_function("AR.reader.index >= 0", timeout=90000)
        page.wait_for_selector("#loading", state="hidden", timeout=90000)
        set_bedtime(page, look == "bedtime")
        if look == "light" and page.get_attribute("html", "data-theme") == "dark":
            problems.append("light look opened in the dark theme")
        row = []
        for scene in SCENES:
            first = page.evaluate(f"AR.reader.pages.findIndex((q) => q.type === 'text' && q.scene.scene === '{scene}')")
            if first < 0:
                problems.append(f"{scene}: no page in this scene")
                continue
            for which, index in (("first", first), ("lowest", page.evaluate(LOWEST + f"('{scene}')"))):
                page.evaluate(f"AR.goTo({index}, false)")
                page.wait_for_function(f"Stage.current() === '{scene}' && Stage.isPainted(['{scene}'])", timeout=90000, polling=500)
                page.wait_for_timeout(2200)   # scene colours and the bedtime dim settle
                boxes = page.evaluate(LINES)
                shown = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
                page.add_style_tag(content="#page { visibility: hidden !important; }")
                bare = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
                page.evaluate("document.querySelector('style:last-of-type').remove()")
                low, box = worst_line(shown, bare, boxes)
                row.append(f"{scene}/{which} {low:.1f}")
                if low < MIN_CONTRAST:
                    problems.append(f"{look}/{scene} {which} page {index}: text contrast {low:.2f} < {MIN_CONTRAST} at line {box}")
        print(f"[contrast] {look}: " + ", ".join(row))
        ctx.close()
    return [f"[contrast] {p}" for p in problems]
