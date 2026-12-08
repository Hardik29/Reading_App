// F6 small surprises: now and then a short painted moment on the stage (a flock, a fox, a lamp flicker, a star).
// One every 6 to 8 text pages (10 to 12 at bedtime), the kind comes from the scene mood.
// Uses: AR.paletteFor, AR.pageHooks, AR.reader.pages, AR.root.dataset.bedtime, window.Stage.surprise.
// Adds: AR.surprises = { GAP, MOOD, plan(pages, rand, gap), replan(), shown }.
window.AR = window.AR || {};
(() => {
  // Which surprise fits which scene mood. "memory" (fog and remembering) gets none.
  const MOOD = { seafront: "flock", wind: "flock", twilight: "fox", room: "lamp", dark: "fox", idea: "star", release: "lamp" };

  // Can this scene's palette show this kind? The lamp needs a visible lamp (room has none).
  const canShow = (kind, scene) => !!kind && (kind !== "lamp" || AR.paletteFor(scene).lampOp > 0.05);

  // Owner rule (T-016): a surprise every gap[0]..gap[1] text pages, the kind comes from the scene mood.
  // { pageIndex: kind }. Count text pages in order; the first surprise comes gap[0]..gap[1] text pages in, each
  // next one gap[0]..gap[1] after the last. A page that cannot show one (no lamp, memory scene) slides to the
  // next text page that can; the next slot is counted from there. Hook pages never get one.
  function plan(pages, rand, gap) {
    const text = [];
    pages.forEach((pg, i) => { if (pg.type === "text") text.push(i); });
    const kindAt = (n) => { const sc = pages[text[n - 1]].scene.scene; const k = MOOD[sc]; return canShow(k, sc) ? k : null; };
    const out = {};
    let prev = 0;
    while (true) {
      let n = prev + gap[0] + Math.floor(rand() * (gap[1] - gap[0] + 1));
      while (n <= text.length && !kindAt(n)) n++;
      if (n > text.length) break;
      out[text[n - 1]] = kindAt(n);
      prev = n;
    }
    return out;
  }

  const GAP = { day: [6, 8], bed: [10, 12] };
  let current = {};
  const shown = [];

  function replan() {
    current = plan(AR.reader.pages, Math.random, AR.root.dataset.bedtime === "on" ? GAP.bed : GAP.day);
  }

  AR.pageHooks.push((i, old, animate) => {
    if (old === -1) replan();
    if (!animate || i !== old + 1 || !current[i]) return;
    if (shown.some((s) => s.page === i)) return;
    if (window.Stage.surprise(current[i])) shown.push({ page: i, ep: AR.reader.pages[i].ep, kind: current[i] });
  });

  AR.surprises = { GAP, MOOD, plan, replan, shown };
})();
