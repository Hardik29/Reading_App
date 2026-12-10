"""T-015: bedtime really dims the screen, both from the clock (22:00) and from the switch."""
import io

from PIL import Image

from check import PAGE, watch

# landscape band below the text (ridge, hills, sea since the scene rose); the dim check is unchanged
LANDSCAPE = (20, 420, 370, 560)
TEXT = (26, 90, 364, 380)


def mean(png, box):
    img = Image.open(io.BytesIO(png)).convert("L").crop(box)
    return sum(img.getdata()) / (img.width * img.height)


def shot(browser, problems, hour, toggle=False):
    page = browser.new_page(viewport={"width": 390, "height": 844})
    watch(page, problems)
    page.clock.install(time=f"2026-12-08T{hour:02d}:00:00")
    page.add_init_script("localStorage.setItem('ambient-reading', JSON.stringify({started: true, word: -1}))")
    page.goto(PAGE)
    page.click("#readBtn")
    page.wait_for_function("AR.reader.index >= 0", timeout=90000)
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    # only the scene measured needs its plate (the others keep painting in the background)
    page.wait_for_function("""(() => { const id = AR.reader.pages[AR.reader.index].scene.scene;
      return Stage.current() === id && Stage.isPainted([id]); })()""", timeout=90000, polling=500)
    if toggle:
        page.click("#fontBtn")
        page.click("#bedToggle")
        page.click("#fontBtn")
    page.wait_for_timeout(1800)  # the dim fades in over 1.5 s
    state = page.get_attribute("html", "data-bedtime")
    png = page.screenshot()
    page.close()
    return state, mean(png, LANDSCAPE), mean(png, TEXT)


def run(browser):
    problems = []
    day_state, day_land, day_text = shot(browser, problems, 12)
    night_state, night_land, night_text = shot(browser, problems, 22)
    tog_state, tog_land, tog_text = shot(browser, problems, 12, toggle=True)
    print(f"day land {day_land:.1f} text {day_text:.1f} | night land {night_land:.1f} text {night_text:.1f} "
          f"| toggle land {tog_land:.1f} text {tog_text:.1f}")
    if day_state != "off":
        problems.append(f"noon: data-bedtime {day_state!r}, want 'off'")
    if night_state != "on":
        problems.append(f"22:00: data-bedtime {night_state!r}, want 'on'")
    if tog_state != "on":
        problems.append(f"toggle at noon: data-bedtime {tog_state!r}, want 'on'")
    for name, land, text in (("22:00", night_land, night_text), ("toggle", tog_land, tog_text)):
        if land > 0.85 * day_land:
            problems.append(f"{name}: land {land:.1f} not dimmed vs day {day_land:.1f}")
        if text > 0.85 * day_text:
            problems.append(f"{name}: text area {text:.1f} not dimmed vs day {day_text:.1f}")
    return problems
