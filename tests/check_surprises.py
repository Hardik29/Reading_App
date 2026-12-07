"""F6 small surprises: plan rules, they show while reading, and none with Living Pages off."""
from check import PAGE, watch

SEEDS = """
(() => {
  const mood = AR.surprises.MOOD, pages = AR.reader.pages, bad = [];
  let nonEmpty = 0; const sigs = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    let a = seed * 7919;
    const rand = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const plan = AR.surprises.plan(pages, rand, 0.5);
    const idx = Object.keys(plan).map(Number);
    if (idx.length) nonEmpty++;
    sigs.add(idx.join(","));
    const eps = idx.map((i) => pages[i].ep);
    if (new Set(eps).size !== eps.length) bad.push("two in one scene, seed " + seed);
    for (const ep of eps) if (eps.includes(ep + 1)) bad.push("scenes " + ep + " and " + (ep + 1) + " in a row, seed " + seed);
    for (const i of idx) {
      const pg = pages[i], texts = pages.filter((q) => q.type === "text" && q.ep === pg.ep);
      if (pg.type !== "text") bad.push("not a text page " + i);
      else if (pages.indexOf(texts[0]) === i || pages.indexOf(texts[texts.length - 1]) === i) bad.push("first or last text page " + i);
      if (plan[i] !== mood[pg.scene.scene]) bad.push("kind " + plan[i] + " for " + pg.scene.scene);
      if (pg.scene.scene === "memory") bad.push("memory scene got one");
    }
  }
  const zero = Object.keys(AR.surprises.plan(pages, Math.random, 0)).length;
  return { bad: bad.slice(0, 5), nonEmpty, variety: sigs.size, zero };
})()
"""


def open_reader(browser, problems):
    page = browser.new_page(viewport={"width": 390, "height": 844})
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
    if r["nonEmpty"] < 1 or r["variety"] < 2:
        problems.append(f"plan not varied: {r['nonEmpty']} non-empty, {r['variety']} different")
    if r["zero"]:
        problems.append("plan with chance 0 is not empty")

    room = page.evaluate("""(() => {
      const pages = AR.reader.pages, z = () => 0;   // chance 1, always the first middle page
      const plan = AR.surprises.plan(pages, z, 1);
      const eps = Object.keys(plan).map((i) => pages[i].ep);
      const info = [];
      for (const pg of pages) if (pg.type === "text" && pg.scene.scene === "room" && !info.some((r) => r.ep === pg.ep)) {
        const next = pages.find((q) => q.type === "text" && q.ep === pg.ep + 1);
        info.push({ ep: pg.ep, planned: eps.includes(pg.ep),
          nextCanShow: !!next && (AR.surprises.MOOD[next.scene.scene] || "x") !== "lamp" && !!AR.surprises.MOOD[next.scene.scene],
          nextPlanned: !!next && eps.includes(next.ep) });
      }
      return info;
    })()""")
    for r in room:
        if r["planned"]:
            problems.append(f"room scene {r['ep']} got a surprise it cannot show")
        if r["nextCanShow"] and not r["nextPlanned"]:
            problems.append(f"scene after room scene {r['ep']} was blocked")

    page.evaluate("AR.goTo(0, false)")
    page.evaluate("AR.surprises.replan(1); __long.length = 0")   # forget long tasks from opening the book
    read_through(page)
    shown = page.evaluate("AR.surprises.shown")
    mood = page.evaluate("AR.surprises.MOOD")
    scenes = page.evaluate("AR.reader.pages.map((pg) => pg.scene && pg.scene.scene)")
    if len(shown) < 1:
        problems.append("no surprise shown with chance 1")
    for s in shown:
        if s["kind"] != mood.get(scenes[s["page"]]):
            problems.append(f"surprise {s} does not match the scene mood")
    eps = [s["ep"] for s in shown]
    if len(set(eps)) != len(eps) or any(e + 1 in eps for e in eps):
        problems.append(f"surprises in the same or following scenes: {eps}")
    long = page.evaluate("Math.max(0, ...__long)")
    if long > 300:
        problems.append(f"long task of {long:.0f} ms while surprises ran")

    # Living Pages off: no new surprise
    before = len(shown)
    page.evaluate("AR.goTo(0, false)")
    page.click("#fontBtn")
    page.click("#ambToggle")
    page.evaluate("AR.surprises.replan(1)")
    read_through(page)
    if page.evaluate("AR.surprises.shown.length") != before:
        problems.append("surprise shown with Living Pages off")
    page.close()
    return [f"[surprises] {p}" for p in problems]
