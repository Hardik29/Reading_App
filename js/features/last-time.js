// F7 "Last time": a one-line strip above the page, shown on return after 8+ hours, hides itself after 5 s.
// Uses: AR.pageHooks, AR.lastSeenAtLoad, AR.settings, AR.words, AR.reader, AR.$.
// Adds: AR.lastTime = { AWAY_MS, lastSentences(word, n), show(), hide(), isShown() }.
window.AR = window.AR || {};
(() => {
  const AWAY_MS = 8 * 3600 * 1000, SHOW_MS = 5000, MAX_WORDS = 60;
  const el = AR.$("lastTime");
  let shown = false, shownOnce = false, away = AR.lastSeenAtLoad, timer = 0, fadeTimer = 0;
  const endsSentence = (w) => /[.!?][’”)"']*$/.test(w);

  // The last n whole sentences that end before word number `word`. Book text only, nothing after the saved word.
  const lastSentences = (word, n = 2) => {
    const w = AR.words.flat().slice(0, word);
    let end = w.length - 1;
    while (end >= 0 && !endsSentence(w[end])) end--;
    if (end < 0) return "";
    let start = end, found = 0;
    while (start > 0) {
      if (endsSentence(w[start - 1]) && ++found === n) break;
      start--;
    }
    let part = w.slice(start, end + 1);
    const cut = part.length > MAX_WORDS;
    if (cut) part = part.slice(-MAX_WORDS);
    return (cut ? "… " : "") + part.join(" ");
  };

  const hide = () => {
    clearTimeout(timer);
    if (!shown) return;
    shown = false;
    el.classList.remove("on");
    clearTimeout(fadeTimer);
    const fade = parseFloat(getComputedStyle(el).transitionDuration) * 1000 || 0; // bedtime fades slower
    fadeTimer = setTimeout(() => { if (!shown) el.hidden = true; }, fade + 100);
  };

  const show = () => {
    const text = lastSentences(AR.settings.word, 1);
    if (!text) return;
    clearTimeout(fadeTimer);
    el.textContent = text;
    el.hidden = false;
    void el.offsetWidth; // let the fade start from 0
    el.classList.add("on");
    shown = shownOnce = true;
    clearTimeout(timer);
    timer = setTimeout(hide, SHOW_MS);
  };

  const wasAway = () => AR.settings.word > 0 && away > 0 && Date.now() - away >= AWAY_MS;

  el.addEventListener("click", (e) => { e.stopPropagation(); hide(); });

  AR.pageHooks.push((i, old) => {
    if (old === -1 && !shownOnce && wasAway()) show();
    else hide();
  });

  // Stamp only lastSeen in the stored copy, so nothing else saved there is overwritten when the tab closes.
  const stamp = () => {
    away = Date.now();
    try {
      const saved = JSON.parse(localStorage.getItem("ambient-reading") || "{}");
      saved.lastSeen = away;
      localStorage.setItem("ambient-reading", JSON.stringify(saved));
    } catch (e) {}
  };

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { stamp(); return; }
    if (document.body.dataset.view === "read" && AR.reader.index >= 0 && !shown && wasAway()) show();   // only in the reader
  });

  AR.lastTime = { AWAY_MS, lastSentences, show, hide, isShown: () => shown };
})();
