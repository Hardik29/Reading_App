// Ambient AI Reading — library, preparing screen and the reader.
// The text comes from story.js (window.STORY); the scene comes from js/stage/ (window.Stage).
{
  const story = window.STORY;
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const pageBox = $("pageBox"), pageEl = $("page"), measure = $("measure");
  const slider = $("slider"), markBtn = $("markBtn"), fontBtn = $("fontBtn"), fontMenu = $("fontMenu");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- saved settings (only in this browser) ----------
  const settings = { fontSize: 0, ambient: true, dark: false, word: -1, marks: [], started: false, // word -1 = the cover
    streak: { count: 0, last: "", freezes: 0 }, // last = local date "YYYY-MM-DD" of the last finished scene
    bedtime: null }; // the reader's own bedtime choice: { on, period }, kept until the next 9 pm or 6 am
  try { Object.assign(settings, JSON.parse(localStorage.getItem("ambient-reading") || "{}")); } catch (e) {}
  function save() {
    try { localStorage.setItem("ambient-reading", JSON.stringify(settings)); } catch (e) {}
  }

  // ---------- daily streak: finish one scene a day ----------
  // One missed day is forgiven if a freeze is saved. A freeze is earned every 7 days (hold at most 2).
  const MAX_FREEZES = 2;
  function dateKey(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function daysSince(key) {
    const [y, m, d] = key.split("-").map(Number);
    const now = new Date();
    return Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(y, m - 1, d)) / 86400000);
  }
  // The streak still alive today (0 if it is broken).
  function currentStreak() {
    const s = settings.streak;
    if (!s.last) return 0;
    const gap = daysSince(s.last);
    if (gap <= 1) return s.count;
    if (gap === 2 && s.freezes > 0) return s.count;
    return 0;
  }
  const doneToday = () => settings.streak.last === dateKey(new Date());
  // Called when the reader finishes a scene. Counts once per day.
  function finishScene() {
    const s = settings.streak;
    if (doneToday()) return;
    const gap = s.last ? daysSince(s.last) : 0;
    if (gap === 1) s.count += 1;
    else if (gap === 2 && s.freezes > 0) { s.freezes -= 1; s.count += 1; }
    else s.count = 1;
    s.last = dateKey(new Date());
    if (s.count % 7 === 0) s.freezes = Math.min(MAX_FREEZES, s.freezes + 1);
    save();
  }

  const words = story.paragraphs.map((p) => p.split(" "));
  const totalWords = words.reduce((n, w) => n + w.length, 0);
  const minutes = (n) => Math.max(1, Math.round(n / 230));

  // ================= VIEWS =================
  function showView(name) {
    document.body.dataset.view = name;
    if (name === "library") renderLibrary();
    if (name === "prepare") renderPrepare();
    if (name === "read") openReader();
  }
  document.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => showView(b.dataset.go)));

  // ================= LIBRARY =================
  $("cardTitle").textContent = story.title;
  $("readBtn").addEventListener("click", () => showView("read"));
  $("detailsBtn").addEventListener("click", () => showView("prepare"));

  function renderLibrary() {
    const read = Math.max(0, Math.min(settings.word, totalWords));
    const pct = Math.round((read / totalWords) * 100);
    $("cardProgress").textContent = read > 0
      ? `${pct}% · ${minutes(totalWords - read)} min left`
      : `${minutes(totalWords)} min read`;
    $("readBtn").querySelector("span").textContent = read > 0 ? "Continue" : "Read";
    $("streakText").textContent = streakLine();
  }

  // One quiet line under the book: the streak, or a nudge to keep it.
  function streakLine() {
    const n = currentStreak();
    const freeze = settings.streak.freezes > 0 && n > 0 ? ` · ${settings.streak.freezes} freeze saved` : "";
    if (doneToday()) return `Today's scene done · ${n}-day streak${freeze}`;
    if (n > 0) return `Read today's scene to keep your ${n}-day streak${freeze}`;
    return "Read one scene a day to start a streak";
  }

  // the three tabs: this one book is ready and stored on this device
  document.querySelectorAll("[data-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll("[data-tab]").forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
      const preparing = tab.dataset.tab === "preparing";
      $("bookCard").hidden = preparing;
      $("emptyNote").hidden = !preparing;
    });
  });

  // ================= PREPARING =================
  // These steps describe what was really prepared for this book (see tools/build_story.py).
  $("prepTitle").textContent = story.title;
  function renderPrepare() {
    const scenes = new Set(story.timeline.map((t) => t.scene)).size;
    const steps = [
      ["Book analysis", `${story.paragraphs.length} paragraphs, text kept as written`],
      ["Characters", "Father Brown on the stage"],
      ["Environments & scenes", `${scenes} scenes, ${story.timeline.length} scene changes`],
      ["Scene art", "Landscape, sky and character drawn for each scene"],
      ["Pages & validation", "Pages fitted to your screen when you open the book"],
    ];
    $("steps").innerHTML = "";
    steps.forEach(([title, detail]) => {
      const li = document.createElement("li");
      li.innerHTML = `<svg class="icon check" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M7.5 12.5l3 3 6-6"/></svg><div><b></b><span></span></div>`;
      li.querySelector("b").textContent = title;
      li.querySelector("span").textContent = detail;
      $("steps").appendChild(li);
    });
    $("prepPct").textContent = "100%";
    $("prepMeter").style.width = "100%";
  }

  // ================= READER =================
  $("barTitle").textContent = "The Wisdom of Father Brown";
  $("barSub").textContent = "I · " + story.title;

  function sceneFor(paraIndex) {
    // only the current or earlier scene changes are used, so nothing ahead is given away
    let current = story.timeline[0];
    for (const t of story.timeline) if (t.from <= paraIndex) current = t;
    return current;
  }

  // ---------- scenes (short episodes, like Reels) ----------
  // The story is split into scenes of about 2-4 minutes. A scene ends at a paragraph end,
  // and where the story's own scene changes, if the scene has enough words by then.
  const SCENE_WORDS = 650;     // ~3 minutes at 230 words a minute
  const MIN_SCENE_WORDS = 250;

  function buildScenes() {
    const starts = new Set(story.timeline.map((t) => t.from));
    const list = [];
    let from = 0, count = 0;
    words.forEach((w, i) => {
      const storyTurns = starts.has(i);
      if (i > from && ((storyTurns && count >= MIN_SCENE_WORDS) || count >= SCENE_WORDS)) {
        list.push({ from, to: i });
        from = i;
        count = 0;
      }
      count += w.length;
    });
    if (count < MIN_SCENE_WORDS && list.length) list[list.length - 1].to = words.length; // fold a tiny last bit in
    else list.push({ from, to: words.length });
    return list;
  }
  const scenes = buildScenes();
  const sceneOfPara = (para) => scenes.findIndex((sc) => para >= sc.from && para < sc.to);

  // ---------- pagination ----------
  // A page is a list of pieces: { para, from, to } = words [from, to) of one paragraph.
  // Pages never cross a scene; each scene ends with a "hook" page that leads into the next.
  let pages = [];

  function pieceEl(piece) {
    const p = document.createElement("p");
    p.textContent = words[piece.para].slice(piece.from, piece.to).join(" ");
    if (piece.from > 0) p.className = "cont";                   // continues from the last page
    if (piece.para === 0 && piece.from === 0) p.className = "first";
    return p;
  }

  const fits = () => measure.scrollHeight <= measure.clientHeight + 1;

  // A page holds only about half a screen of text, so it never feels like a wall.
  const PAGE_FILL = 0.55;

  // Where to break a long paragraph: after the last sentence that fits, if there is one.
  function sentenceBreak(w, from, fitCount) {
    for (let k = fitCount; k >= Math.ceil(fitCount * 0.4); k--) {
      if (/[.!?;:][\u2019\u201d)]*$/.test(w[from + k - 1])) return k;
    }
    return fitCount; // no sentence end close enough: break between words
  }

  function paginate() {
    const pad = parseFloat(getComputedStyle(pageEl).paddingTop) + parseFloat(getComputedStyle(pageEl).paddingBottom);
    measure.style.height = Math.round((pageEl.offsetHeight - pad) * PAGE_FILL + pad) + "px";
    measure.style.width = pageEl.offsetWidth + "px";
    measure.innerHTML = "";
    pages = [{ type: "cover" }];
    let current = [];
    const finishPage = () => {
      if (current.length) pages.push({ type: "text", pieces: current });
      current = [];
      measure.innerHTML = "";
    };

    scenes.forEach((sc, n) => {
     for (let para = sc.from; para < sc.to; para++) {
      const w = words[para];
      let from = 0;
      while (from < w.length) {
        const rest = { para, from, to: w.length };
        const el = pieceEl(rest);
        measure.appendChild(el);
        if (fits()) { current.push(rest); from = w.length; continue; }

        // too long: find how many words still fit on this page
        let lo = 0, hi = w.length - from;
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          el.textContent = w.slice(from, from + mid).join(" ");
          if (fits()) lo = mid; else hi = mid - 1;
        }
        if (lo > 0) {
          const k = sentenceBreak(w, from, lo);
          current.push({ para, from, to: from + k });
          from += k;
        }
        else {
          measure.removeChild(el);
          if (!current.length) { current.push({ para, from, to: from + 1 }); from += 1; } // safety
        }
        finishPage();
      }
     }
      finishPage();
      if (n < scenes.length - 1) pages.push({ type: "hook", ep: n });
    });
    pages.push({ type: "end" });

    // Each text page shows the scene of the last paragraph on it,
    // so the picture changes on the same page where the text describes the change.
    let last = story.timeline[0];
    for (const pg of pages) {
      if (pg.type === "text") {
        pg.scene = sceneFor(pg.pieces[pg.pieces.length - 1].para);
        pg.word = wordIndex(pg.pieces[0]);
        pg.ep = sceneOfPara(pg.pieces[0].para);
        last = pg.scene;
      } else if (pg.type === "hook") {
        pg.scene = last;
        pg.word = wordIndex({ para: scenes[pg.ep + 1].from, from: 0 }) - 1; // just before the next scene
      } else {
        pg.scene = last;
        pg.word = pg.type === "cover" ? -1 : totalWords;
        pg.ep = pg.type === "cover" ? -1 : scenes.length - 1;
      }
    }
    slider.max = pages.length;
  }

  function wordIndex(piece) {
    let n = 0;
    for (let i = 0; i < piece.para; i++) n += words[i].length;
    return n + piece.from;
  }

  // ---------- showing a page ----------
  let index = -1;

  function render(i) {
    const pg = pages[i];
    pageEl.innerHTML = "";
    pageEl.className = "page " + pg.type;
    if (pg.type === "cover") {
      pageEl.innerHTML = `<div class="cover-in">
        <p class="series">The Wisdom of Father Brown · I</p>
        <h1></h1><p class="byline"></p>
        <p class="note">While you read, Father Brown waits. Turn the page and he walks on into the next part of the story.</p>
        <p class="hint">Tap the right side, swipe, or press → to turn</p></div>`;
      pageEl.querySelector("h1").textContent = story.title;
      pageEl.querySelector(".byline").textContent = story.author;
    } else if (pg.type === "hook") {
      renderHook(pg);
    } else if (pg.type === "end") {
      pageEl.innerHTML = `<div class="cover-in"><p class="end">— The End —</p><p class="source"></p></div>`;
      pageEl.querySelector(".source").textContent = story.source;
    } else {
      pg.pieces.forEach((piece) => pageEl.appendChild(pieceEl(piece)));
    }
    $("pageNum").textContent = `${i + 1} / ${pages.length}`;
    $("barSub").textContent = pg.type === "cover" ? "I · " + story.title
      : `Scene ${Math.min(pg.ep + 1, scenes.length)} of ${scenes.length}`;
    slider.value = i + 1;
    slider.style.setProperty("--fill", (pages.length > 1 ? (i / (pages.length - 1)) * 100 : 0) + "%");
    const marked = settings.marks.includes(pg.word);
    markBtn.setAttribute("aria-pressed", String(marked));
  }

  // The page at the end of each scene: how far you are, a teaser, and a clear place to stop.
  function renderHook(pg) {
    const next = scenes[pg.ep + 1];
    const teaser = words[next.from].slice(0, 16).join(" ");
    pageEl.innerHTML = `<div class="cover-in hook">
      <p class="series">Scene ${pg.ep + 1} of ${scenes.length} complete</p>
      <div class="dots">${scenes.map((_, k) => `<i class="${k <= pg.ep ? "on" : ""}"></i>`).join("")}</div>
      <p class="streak"></p>
      <p class="teaser"></p>
      <button class="primary" data-act="next-scene">Next scene <span aria-hidden="true">↑</span></button>
      <button class="quiet-btn" data-act="stop">Stop here</button>
      <p class="hint">Swipe up for the next scene</p></div>`;
    pageEl.querySelector(".teaser").textContent = teaser + " …";
    pageEl.querySelector(".streak").textContent = doneToday() ? `Today's scene done · ${currentStreak()}-day streak` : "";
  }

  function applyScene(entry) {
    root.dataset.scene = entry.scene;
    window.Stage.setScene(entry.scene);
  }

  // "Loading while you read": once a page is shown, paint the next page's scene ahead of time.
  // Later this is also where AI-made assets would be fetched.
  function prepareNext() {
    $("ready").classList.remove("on");
    const next = pages[index + 1];
    if (!next) return;
    window.Stage.prepare(next.scene.scene, () => $("ready").classList.add("on"));
  }

  function goTo(i, animate, walkOnJump) {
    if (i < 0 || i >= pages.length || i === index) return;
    const dir = i > index ? 1 : -1;
    const old = index;
    index = i;
    if (dir > 0 && (pages[i].type === "hook" || pages[i].type === "end")) finishScene();
    settings.word = pages[i].word;
    save();
    fontMenu.hidden = true;

    // a jump of more than one page (slider) or no motion: no walk, just arrive
    if (!animate || reduceMotion || (Math.abs(i - old) > 1 && !walkOnJump)) {
      render(i);
      applyScene(pages[i].scene);
      window.Stage.standAt(i);
      prepareNext();
      return;
    }

    // turn the page, and let him walk while the scene changes
    pageBox.classList.remove("turn-next", "turn-prev");
    void pageBox.offsetWidth;
    pageBox.classList.add(dir > 0 ? "turn-next" : "turn-prev");
    setTimeout(() => render(i), 220);
    if (pages[i].scene !== pages[old].scene) applyScene(pages[i].scene);
    if (settings.ambient) window.Stage.walk(dir, prepareNext);
    else { window.Stage.standAt(i); prepareNext(); }
  }

  const reading = () => document.body.dataset.view === "read";
  const next = () => reading() && goTo(index + 1, true);
  const prev = () => reading() && goTo(index - 1, true);

  // Swipe up: jump to the start of the next scene. Swipe down: back to this scene's start.
  function firstPageOf(ep) { return pages.findIndex((pg) => pg.type === "text" && pg.ep === ep); }
  function nextScene() {
    if (!reading()) return;
    const ep = pages[index].ep;
    if (ep + 1 >= scenes.length) { goTo(pages.length - 1, true, true); return; }
    goTo(firstPageOf(ep + 1), true, true);
  }
  function prevScene() {
    if (!reading()) return;
    const ep = Math.max(0, pages[index].ep);
    const start = firstPageOf(ep);
    goTo(index > start ? start : firstPageOf(Math.max(0, ep - 1)), true, true);
  }

  // open the book at the saved place (pages depend on screen size, so split them now)
  // All scenes are painted here, behind a loading screen, so reading never stops to paint.
  const allScenes = [...new Set(story.timeline.map((t) => t.scene))];
  const loading = $("loading");

  function openReader() {
    window.Stage.fit();
    paginate();
    let target = 0;
    if (settings.word >= totalWords) target = pages.length - 1;
    else if (settings.word >= 0) {
      for (let k = 0; k < pages.length; k++) if (pages[k].type === "text" && pages[k].word <= settings.word) target = k;
    }
    index = -1;

    if (!settings.ambient || window.Stage.isPainted(allScenes)) { goTo(target, false); return; }

    // paint the scene the reader starts in first, then the rest in story order
    const first = pages[target].scene.scene;
    const order = [first, ...allScenes.filter((s) => s !== first)];
    loading.hidden = false;
    window.Stage.paintAll(order, (done, total) => {
      const pct = Math.round((done / total) * 100);
      $("loadMeter").style.width = pct + "%";
      $("loadPct").textContent = pct + "%";
      $("loadStep").textContent = done < total ? `Painting scene ${done + 1} of ${total}` : "Ready";
    }, () => {
      loading.hidden = true;
      goTo(target, false);
    });
  }

  // ---------- controls ----------
  pageBox.addEventListener("click", (e) => {
    const act = e.target.closest("[data-act]");
    if (act) {
      if (act.dataset.act === "next-scene") nextScene();
      if (act.dataset.act === "stop") showView("library");
      return;
    }
    if (getSelection().toString()) return;
    if (!fontMenu.hidden) { fontMenu.hidden = true; return; }
    const r = pageBox.getBoundingClientRect();
    if (e.clientX - r.left < r.width / 3) prev(); else next();
  });

  // Swipe sideways to turn a page; swipe up or down to move between scenes.
  let touchStart = null;
  pageBox.addEventListener("touchstart", (e) => {
    touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  pageBox.addEventListener("touchend", (e) => {
    if (!touchStart) return;
    const dx = e.changedTouches[0].clientX - touchStart.x;
    const dy = e.changedTouches[0].clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 50) { e.preventDefault(); dy < 0 ? nextScene() : prevScene(); }
    else if (Math.abs(dx) > 40) { e.preventDefault(); dx < 0 ? next() : prev(); }
  });

  addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); next(); }
    if (e.key === "ArrowDown") { e.preventDefault(); nextScene(); }
    if (e.key === "ArrowUp") { e.preventDefault(); prevScene(); }
    if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); prev(); }
  });

  slider.addEventListener("input", () => goTo(Number(slider.value) - 1, true));

  markBtn.addEventListener("click", () => {
    const w = pages[index].word;
    settings.marks = settings.marks.includes(w) ? settings.marks.filter((m) => m !== w) : [...settings.marks, w];
    markBtn.setAttribute("aria-pressed", String(settings.marks.includes(w)));
    save();
  });

  let resizeTimer = null;
  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (document.body.dataset.view === "read") openReader(); }, 200);
  });

  // ---------- reading settings (the Aa menu) ----------
  fontBtn.addEventListener("click", () => {
    fontMenu.hidden = !fontMenu.hidden;
    fontBtn.setAttribute("aria-expanded", String(!fontMenu.hidden));
  });

  function setFontSize(px) {
    settings.fontSize = px;
    if (px) root.style.setProperty("--fs", px + "px"); else root.style.removeProperty("--fs");
    $("sizeLabel").textContent = Math.round(parseFloat(getComputedStyle(pageEl).fontSize)) + "px";
  }
  const currentSize = () => parseFloat(getComputedStyle(pageEl).fontSize);
  $("smaller").addEventListener("click", () => { setFontSize(Math.max(15, currentSize() - 1)); save(); openReader(); fontMenu.hidden = false; });
  $("bigger").addEventListener("click", () => { setFontSize(Math.min(26, currentSize() + 1)); save(); openReader(); fontMenu.hidden = false; });

  function setDark(on) {
    settings.dark = on;
    root.dataset.theme = on ? "dark" : "light";
    $("darkToggle").checked = on;
  }
  $("darkToggle").addEventListener("change", (e) => { setDark(e.target.checked); save(); });

  // Living Pages off = a plain book, the scene folds away
  function setAmbient(on) {
    settings.ambient = on;
    document.body.classList.toggle("classic", !on);
    $("ambToggle").checked = on;
    window.Stage.setAmbient(on);
  }
  $("ambToggle").addEventListener("change", (e) => {
    setAmbient(e.target.checked); save(); openReader(); fontMenu.hidden = false;
  });

  // Bedtime: the whole screen dims and warms, and motion slows. It turns on by itself from 9 pm
  // to 6 am. Flipping the switch overrides that until the next 9 pm or 6 am.
  const NIGHT_FROM = 21, NIGHT_TO = 6;
  const isNight = (d) => d.getHours() >= NIGHT_FROM || d.getHours() < NIGHT_TO;
  function periodKey() {   // "night 2026-12-07" lasts from 9 pm on the 7th to 6 am on the 8th
    const d = new Date();
    if (!isNight(d)) return "day " + dateKey(d);
    if (d.getHours() < NIGHT_TO) d.setDate(d.getDate() - 1);
    return "night " + dateKey(d);
  }
  function applyBedtime() {
    const choice = settings.bedtime;
    const on = choice && choice.period === periodKey() ? choice.on : isNight(new Date());
    root.dataset.bedtime = on ? "on" : "off";
    $("bedToggle").checked = on;
    window.Stage.setBedtime(on);
  }
  $("bedToggle").addEventListener("change", (e) => {
    settings.bedtime = { on: e.target.checked, period: periodKey() };
    save();
    applyBedtime();
  });
  setInterval(applyBedtime, 60000);   // so it turns on at 9 pm while someone is reading

  // ---------- start ----------
  setFontSize(settings.fontSize);
  setDark(settings.dark);
  setAmbient(settings.ambient);
  applyBedtime();
  // The very first time, skip the library and the cover: start inside the story, at scene 1.
  // After that, open on the library.
  const firstVisit = !settings.started;
  if (firstVisit) { settings.started = true; settings.word = 0; save(); }
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => showView(firstVisit ? "read" : "library"));
}
