// Daily streak: finish one scene a day.
// One missed day is forgiven if a freeze is saved. A freeze is earned every 7 days (hold at most 2).
// Uses: AR.settings, AR.save, AR.dateKey.
// Adds: AR.streak = { finishScene(), doneToday(), current(), libraryText() }.
window.AR = window.AR || {};
(() => {
  const MAX_FREEZES = 2;

  function daysSince(key) {
    const [y, m, d] = key.split("-").map(Number);
    const now = new Date();
    return Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(y, m - 1, d)) / 86400000);
  }

  // The streak still alive today (0 if it is broken).
  function current() {
    const s = AR.settings.streak;
    if (!s.last) return 0;
    const gap = daysSince(s.last);
    if (gap <= 1) return s.count;
    if (gap === 2 && s.freezes > 0) return s.count;
    return 0;
  }

  const doneToday = () => AR.settings.streak.last === AR.dateKey(new Date());

  // Called when the reader finishes a scene. Counts once per day.
  function finishScene() {
    const s = AR.settings.streak;
    if (doneToday()) return;
    const gap = s.last ? daysSince(s.last) : 0;
    if (gap === 1) s.count += 1;
    else if (gap === 2 && s.freezes > 0) { s.freezes -= 1; s.count += 1; }
    else s.count = 1;
    s.last = AR.dateKey(new Date());
    if (s.count % 7 === 0) s.freezes = Math.min(MAX_FREEZES, s.freezes + 1);
    AR.save();
  }

  // One quiet line under the book: the streak, or a nudge to keep it.
  function libraryText() {
    const n = current();
    const freezes = AR.settings.streak.freezes;
    const freeze = freezes > 0 && n > 0 ? ` · ${freezes} freeze saved` : "";
    if (doneToday()) return `Today's scene done · ${n}-day streak${freeze}`;
    if (n > 0) return `Read today's scene to keep your ${n}-day streak${freeze}`;
    return "Read one scene a day to start a streak";
  }

  AR.streak = { finishScene, doneToday, current, libraryText };
})();
