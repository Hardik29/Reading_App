"""F6 small surprises: rhythm rules, they show while reading, and none with Living Pages off or reduced motion."""
from check import PAGE, watch

# Owner decision 2026-12-08 (T-016): a surprise every 6-8 text pages (10-12 at bedtime), kind from the scene mood.
# The old rule (one per scene, never two scenes in a row) is gone on purpose.
SEEDS = """
(() => {
  const mood = AR.surprises.MOOD, pages = AR.reader.pages, bad = [];
  const textIdx = pages.map((q, i) => (q.type === "text" ? i : -1)).filter((i) => i >= 0);
  const T = textIdx.length, ord = new Map(textIdx.map((i, n) => [i, n + 1]));
  const sigs = new Set(), counts = { day: [], bed: [] };
  const mk = (seed) => { let a = seed * 7919;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const scenesSeen = new Set(pages.map((q) => q.scene && q.scene.scene).filter(Boolean));
  for (const s of scenesSeen) if (!mood[s]) bad.push("scene " + s + " has no surprise kind");
  for (const s of scenesSeen) if (mood[s] === "lamp" && AR.paletteFor(s).lampOp <= 0.05) bad.push("lamp kind in " + s + " has no lamp");
  for (const [name, gap] of [["day", [6, 8]], ["bed", [10, 12]]]) {
    for (let seed = 1; seed <= 200; seed++) {
      const plan = AR.surprises.plan(pages, mk(seed), gap);
      const idx = Object.keys(plan).map(Number).sort((x, y) => x - y);
      counts[name].push(idx.length);
      if (name === "day") sigs.add(idx.join(","));
      let prev = 0;
      for (const i of idx) {
        const pg = pages[i];
        if (pg.type !== "text") { bad.push("not a text page " + i); continue; }
        const g = ord.get(i) - prev; prev = ord.get(i);
        if (g < gap[0]) bad.push(name + " gap " + g + " too short, seed " + seed);
        if (g > gap[1]) bad.push(name + " gap " + g + " too long, seed " + seed);
        if (plan[i] !== mood[pg.scene.scene]) bad.push("kind " + plan[i] + " for " + pg.scene.scene);
      }
      if (idx[0] !== undefined && ord.get(idx[0]) < gap[0]) bad.push(name + " first too early");
      if (idx[0] === undefined || ord.get(idx[0]) > gap[1]) bad.push(name + " first too late, seed " + seed);
      if (T - (idx.length ? ord.get(idx[idx.length - 1]) : 0) >= gap[1] + 1 && T > gap[1]) bad.push(name + " tail too long, seed " + seed);
    }
  }
  // counts: every plan holds at least floor(T/max) and at most floor(T/min) surprises
  const lo = Math.floor(T / 8), hi = Math.floor(T / 6);
  const dayOut = counts.day.filter((c) => c < lo || c > hi).length;
  const bedLo = Math.floor(T / 12), bedHi = Math.floor(T / 10);
  const bedOut = counts.bed.filter((c) => c < bedLo || c > bedHi).length;
  return { bad: bad.slice(0, 5), variety: sigs.size, dayOut, bedOut, lo, hi, T };
})()
"""


def open_reader(browser, problems, motion="no-preference"):
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion=motion)
    watch(page, problems)
    page.add_init_script("localStorage.setItem('ambient-reading', JSON.stringify({started: true, word: -1}))")
    page.add_init_script("window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => __long.push(e.duration))).observe({entryTypes: ['longtask']})")
    page.goto(PAGE)
    page.click("#readBtn")
    page.wait_for_function("AR.reader.index >= 0", timeout=90000)
    page.wait_for_selector("#loading", state="hidden", timeout=90000)
    return page


def read_through(page):
    n = page.evaluate("AR.reader.pages.length")
    for _ in range(n):
        page.keyboard.press("ArrowRight")
        page.wait_for_timeout(400)


def run(browser):
    problems = []
    page = open_reader(browser, problems)
    r = page.evaluate(SEEDS)
    problems += r["bad"]
    if r["variety"] < 2:
        problems.append("plan not varied across seeds")
    if r["dayOut"]:
        problems.append(f"{r['dayOut']} day plans outside {r['lo']}..{r['hi']} surprises")
    if r["bedOut"]:
        problems.append(f"{r['bedOut']} bedtime plans outside the 10-12 page count")

    page.evaluate("AR.goTo(0, false)")
    page.evaluate("AR.surprises.replan(); __long.length = 0")   # forget long tasks from opening the book
    read_through(page)
    shown = page.evaluate("AR.surprises.shown")
    mood = page.evaluate("AR.surprises.MOOD")
    scenes = page.evaluate("AR.reader.pages.map((pg) => pg.scene && pg.scene.scene)")
    if len(shown) < 1:
        problems.append("no surprise shown with the day rhythm")
    for s in shown:
        if s["kind"] != mood.get(scenes[s["page"]]):
            problems.append(f"surprise {s} does not match the scene mood")
    texts = page.evaluate("AR.reader.pages.map((pg) => pg.type === 'text')")
    ords = [sum(texts[: s["page"] + 1]) for s in shown]
    gaps = [b - a for a, b in zip(ords, ords[1:])]
    if any(g < 6 for g in gaps):
        problems.append(f"shown surprises less than 6 text pages apart: {gaps}")
    long = page.evaluate("Math.max(0, ...__long)")
    if long > 300:
        problems.append(f"long task of {long:.0f} ms while surprises ran")

    # Living Pages off: no new surprise
    before = len(shown)
    page.evaluate("AR.goTo(0, false)")
    page.click("#fontBtn")
    page.click("#ambToggle")
    page.evaluate("AR.surprises.replan()")
    read_through(page)
    if page.evaluate("AR.surprises.shown.length") != before:
        problems.append("surprise shown with Living Pages off")
    page.close()

    # Reduced motion: no surprise on the first 20 page turns (a day plan puts one by text page 8)
    page = open_reader(browser, problems, motion="reduce")
    page.evaluate("AR.goTo(0, false); AR.surprises.replan()")
    for _ in range(20):
        page.keyboard.press("ArrowRight")
        page.wait_for_timeout(300)
    if page.evaluate("AR.surprises.shown.length"):
        problems.append("surprise shown with reduced motion")
    page.close()
    return [f"[surprises] {p}" for p in problems]
