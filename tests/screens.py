"""Screenshot compare, to prove a refactor does not change the look.

    python tests/screens.py capture <dir>          # save PNGs (library, page-2, hook-page, dark-page-2, bedtime-page-2)
    python tests/screens.py compare <dirA> <dirB>  # one line per shot; exit 1 if any mean pixel difference > LIMIT

Each shot is taken at phone (390x844) and laptop (1280x800) size, with reduced motion (no birds,
no walking band) and a fixed localStorage seed ("ambient-reading": started, word 0).
Stable at any clock time: the seed always sets bedtime explicitly, as {on, period} with the same
period key the app computes (see periodKey() in js/core/bedtime.js), so the 9 pm - 6 am auto-bedtime never
changes a shot. Math.random is replaced by a seeded generator from the test side, so the painted
scenes come out the same every run. App files are not touched.
LIMIT is the mean difference on a 0-255 scale; 1.0 is the brief's value (not loosened).
"""
import pathlib
import sys

from playwright.sync_api import sync_playwright

PAGE = (pathlib.Path(__file__).resolve().parent.parent / "index.html").as_uri()
SIZES = [("phone", 390, 844), ("laptop", 1280, 800)]
SHOTS = ["library", "page-2", "hook-page", "dark-page-2", "bedtime-page-2"]
LIMIT = 1.0

# runs before the app: seeded Math.random + the saved settings. __SETTINGS__ is filled per shot.
INIT = """
(() => {
  let a = 123456789;
  Math.random = () => {   // mulberry32
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const key = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const d = new Date(), h = d.getHours();
  let period;   // same rule as periodKey() in js/core/bedtime.js
  if (h < 21 && h >= 6) period = 'day ' + key(d);
  else { if (h < 6) d.setDate(d.getDate() - 1); period = 'night ' + key(d); }
  const s = __SETTINGS__;
  s.started = true; s.word = 0;
  s.bedtime = { on: !!s.__bed, period };
  delete s.__bed;
  localStorage.setItem('ambient-reading', JSON.stringify(s));
})();
"""


def capture(out):
    out = pathlib.Path(out)
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=sys.argv[3:])  # e.g. --use-gl=angle
        for size, w, h in SIZES:
            for shot in SHOTS:
                settings = {"dark": shot == "dark-page-2", "__bed": shot == "bedtime-page-2"}
                ctx = browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce")
                ctx.add_init_script(INIT.replace("__SETTINGS__", str(settings).replace("True", "true").replace("False", "false")))
                page = ctx.new_page()
                page.goto(PAGE)
                if shot != "library":
                    page.wait_for_selector("#library", state="visible", timeout=30000)
                    page.click("#readBtn")
                    page.wait_for_selector("#read", state="visible", timeout=30000)
                    page.wait_for_selector("#loading", state="hidden", timeout=120000)
                    page.wait_for_function("Stage.isPainted(AR.sceneNames)", timeout=120000)
                    if shot == "hook-page":
                        for _ in range(200):
                            if page.query_selector('[data-act="next-scene"]'):
                                break
                            page.keyboard.press("ArrowRight")
                            page.wait_for_timeout(60)
                        else:
                            raise SystemExit("hook page not found after 200 turns")
                    else:
                        page.keyboard.press("ArrowRight")
                else:
                    page.wait_for_selector("#library", state="visible", timeout=30000)
                page.wait_for_timeout(1500)
                page.screenshot(path=str(out / f"{shot}-{size}.png"))
                ctx.close()
        browser.close()
    print(f"saved {len(SHOTS) * len(SIZES)} shots in {out}")


def compare(a, b):
    from PIL import Image, ImageChops, ImageStat
    bad = 0
    for size, _, _ in SIZES:
        for shot in SHOTS:
            name = f"{shot}-{size}.png"
            try:
                ia = Image.open(pathlib.Path(a) / name).convert("RGB")
                ib = Image.open(pathlib.Path(b) / name).convert("RGB")
            except FileNotFoundError as e:
                print(f"FAIL {name}: missing {e.filename}")
                bad += 1
                continue
            if ia.size != ib.size:
                print(f"FAIL {name}: size {ia.size} vs {ib.size}")
                bad += 1
                continue
            mean = sum(ImageStat.Stat(ImageChops.difference(ia, ib)).mean) / 3
            ok = mean <= LIMIT
            bad += not ok
            print(f"{'ok  ' if ok else 'FAIL'} {name}: mean diff {mean:.3f}")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "capture":
        capture(sys.argv[2])
    elif len(sys.argv) == 4 and sys.argv[1] == "compare":
        compare(sys.argv[2], sys.argv[3])
    else:
        sys.exit(__doc__)
