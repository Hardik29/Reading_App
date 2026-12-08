// F6 small surprises: now and then a short painted moment on the stage (a flock, a fox, a lamp flicker, a star).
// About half the scenes get one (a quarter at bedtime), never in two scenes in a row, at most one per scene.
// Uses: AR.paletteFor, AR.pageHooks, AR.reader.pages, AR.root.dataset.bedtime, window.Stage.surprise.
// Adds: AR.surprises = { MOOD, plan(pages, rand, chance, used), replan(chance), shown }.
window.AR = window.AR || {};
(() => {
  // Which surprise fits which scene mood. "memory" (fog and remembering) gets none.
  const MOOD = { seafront: "flock", wind: "flock", twilight: "fox", room: "lamp", dark: "fox", idea: "star", release: "lamp" };

  // Can this scene's palette show this kind? The lamp needs a visible lamp (room has none).
  const canShow = (kind, scene) => !!kind && (kind !== "lamp" || AR.paletteFor(scene).lampOp > 0.05);

  // { pageIndex: kind }. Per scene (ep): with chance `chance`, one text page from the middle of the scene
  // (not the first or last text page). A scene right after one with a surprise gets none.
  // `used` = scenes that already had one this load: they count as "had one" and get no new one.
  function plan(pages, rand, chance, used = new Set()) {
    const byEp = new Map();
    pages.forEach((pg, i) => {
      if (pg.type !== "text") return;
      if (!byEp.has(pg.ep)) byEp.set(pg.ep, []);
      byEp.get(pg.ep).push(i);
    });
    const out = {};
    let prevHad = false;
    for (const ep of [...byEp.keys()].sort((a, b) => a - b)) {
      let had = used.has(ep);
      const idx = byEp.get(ep);
      if (!had && !prevHad && idx.length >= 3 && rand() < chance) {
        const middle = idx.slice(1, -1);
        const k = middle[Math.floor(rand() * middle.length)];
        const kind = MOOD[pages[k].scene.scene];
        if (canShow(kind, pages[k].scene.scene)) { out[k] = kind; had = true; }   // a scene that cannot show one does not count
      }
      prevHad = had;
    }
    return out;
  }

  let current = {};
  const usedEps = new Set();
  const shown = [];

  function replan(chance) {
    const c = chance === undefined ? (AR.root.dataset.bedtime === "on" ? 0.25 : 0.5) : chance;
    current = plan(AR.reader.pages, Math.random, c, usedEps);
  }

  AR.pageHooks.push((i, old, animate) => {
    if (old === -1) replan();
    if (!animate || i !== old + 1 || !current[i]) return;
    const ep = AR.reader.pages[i].ep;
    if (usedEps.has(ep)) return;
    if (window.Stage.surprise(current[i])) { shown.push({ page: i, ep, kind: current[i] }); usedEps.add(ep); }
  });

  AR.surprises = { MOOD, plan, replan, shown };
})();
