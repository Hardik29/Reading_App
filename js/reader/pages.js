// Showing a page, turning pages, and moving between scenes.
// Uses: AR.TURN_MS, AR.settings, AR.save, AR.streak, AR.story, AR.words, AR.scenes, AR.pieceEl, AR.$, AR.root, Stage.*.
// Adds: AR.panFor(i) -> { pan, run }, AR.bookTitle, AR.teaserFor(ep), AR.reader = { pages, index }, AR.render(i), AR.goTo(i, animate, walkOnJump),
//       AR.pageHooks (callbacks (i, old, animate) run at the end of goTo), AR.next(), AR.prev(), AR.nextScene(), AR.prevScene().
window.AR = window.AR || {};
(() => {
  const $ = AR.$;
  const pageBox = $("pageBox"), pageEl = $("page"), slider = $("slider"), markBtn = $("markBtn"), fontMenu = $("fontMenu");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  AR.pageHooks = [];
  const runHooks = (i, old, animate) => AR.pageHooks.forEach((fn) => fn(i, old, animate));
  const reader = AR.reader = { pages: [], index: -1 };

  AR.bookTitle = "The Wisdom of Father Brown";  // book title; AR.story.title is the chapter
  $("barTitle").textContent = AR.bookTitle;
  $("barSub").textContent = "I · " + AR.story.title;

  // Teaser for the hook page of scene ep: the start of scene ep + 1, cut at a sentence end.
  function teaserFor(ep) {
    const w = AR.words[AR.scenes[ep + 1].from].slice(0, 30);
    const end = w.findIndex((x, k) => k >= 5 && /[.!?][’”)]*$/.test(x));
    if (end >= 0) return w.slice(0, end + 1).join(" ");
    const part = w.slice(0, 24);
    while (part.length > 1 && part[part.length - 1].replace(/\W/g, "").length < 3) part.pop();
    return part.join(" ") + " …";
  }
  AR.teaserFor = teaserFor;

  function render(i) {
    const { story, scenes } = AR;
    const pages = reader.pages;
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
      pg.pieces.forEach((piece) => pageEl.appendChild(AR.pieceEl(piece)));
    }
    renderBar(i);
  }

  // The bar around the page: scene name, page number, slider and bookmark. It is not part of the
  // flipping page, so a turn updates it at once (the page text waits until the page is hidden).
  function renderBar(i) {
    const { story, scenes } = AR;
    const pages = reader.pages;
    const pg = pages[i];
    $("pageNum").textContent = `${i + 1} / ${pages.length}`;
    $("barSub").textContent = pg.type === "cover" ? "I · " + story.title
      : `Scene ${Math.min(pg.ep + 1, scenes.length)} of ${scenes.length}`;
    slider.value = i + 1;
    slider.style.setProperty("--fill", (pages.length > 1 ? (i / (pages.length - 1)) * 100 : 0) + "%");
    const marked = AR.settings.marks.includes(pg.word);
    markBtn.setAttribute("aria-pressed", String(marked));
  }

  // The page at the end of each scene: how far you are, a teaser, and a clear place to stop.
  function renderHook(pg) {
    const { scenes } = AR;
    pageEl.innerHTML = `<div class="cover-in hook">
      <p class="series">Scene ${pg.ep + 1} of ${scenes.length} complete</p>
      <div class="dots">${scenes.map((_, k) => `<i class="${k <= pg.ep ? "on" : ""}"></i>`).join("")}</div>
      <p class="streak"></p>
      <p class="teaser"></p>
      <button class="primary" data-act="next-scene">Next scene <span aria-hidden="true">↑</span></button>
      <button class="quiet-btn" data-act="stop">Stop here</button>
      <p class="hint">Swipe up for the next scene</p></div>`;
    pageEl.querySelector(".teaser").textContent = AR.teaserFor(pg.ep);
    pageEl.querySelector(".streak").textContent = AR.streak.doneToday() ? `Today's scene done · ${AR.streak.current()}-day streak` : "";
  }

  // Where the backdrop sits on page i. The plate is 1.5 worlds wide, so it pans inside one scene (a run of pages
  // with the same scene id) and never wraps: pan = min(PAN_MAX, perPage * pages since the run began).
  // run = the first page of that run; a new run starts at pan 0.
  function panFor(i) {
    const pages = reader.pages, id = pages[i].scene.scene;
    let start = i, end = i;
    while (start > 0 && pages[start - 1].scene.scene === id) start--;
    while (end < pages.length - 1 && pages[end + 1].scene.scene === id) end++;
    const perPage = Math.min(45, AR.WORLD.PAN_MAX / Math.max(1, end - start));
    return { pan: Math.min(AR.WORLD.PAN_MAX, perPage * (i - start)), run: start };
  }

  function applyScene(entry) {
    AR.root.dataset.scene = entry.scene;
    window.Stage.setScene(entry.scene);
  }

  // "Loading while you read": once a page is shown, paint the next page's scene ahead of time.
  // Later this is also where AI-made assets would be fetched.
  function prepareNext() {
    $("ready").classList.remove("on");
    const next = reader.pages[reader.index + 1];
    if (!next) return;
    window.Stage.prepare(next.scene.scene, () => $("ready").classList.add("on"));
  }

  let renderTimer = null;
  function goTo(i, animate, walkOnJump) {
    const pages = reader.pages;
    if (i < 0 || i >= pages.length || i === reader.index) return;
    const dir = i > reader.index ? 1 : -1;
    const old = reader.index;
    reader.index = i;
    if (dir > 0 && (pages[i].type === "hook" || pages[i].type === "end")) AR.streak.finishScene();
    AR.settings.word = pages[i].word;
    AR.save();
    fontMenu.hidden = true;

    // a jump of more than one page (slider) or no motion: no walk, just arrive
    if (!animate || reduceMotion || (Math.abs(i - old) > 1 && !walkOnJump)) {
      clearTimeout(renderTimer);
      render(i);
      applyScene(pages[i].scene);
      window.Stage.standAt(i);
      prepareNext();
      runHooks(i, old, animate);
      return;
    }

    // turn the page, and let him walk while the scene changes
    pageBox.classList.remove("turn-next", "turn-prev");
    void pageBox.offsetWidth;
    pageBox.classList.add(dir > 0 ? "turn-next" : "turn-prev");
    const ms = AR.TURN_MS * Stage.slow();   // the flip, the walk and the scene fade all take this long
    pageBox.style.setProperty("--turn-ms", ms + "ms");
    clearTimeout(renderTimer);
    renderBar(i);
    renderTimer = setTimeout(() => render(i), Math.round(ms * 0.4));   // 40% = the keyframe where the page is hidden
    if (pages[i].scene !== pages[old].scene) applyScene(pages[i].scene);
    if (AR.settings.ambient) window.Stage.walk(i, prepareNext);
    else { window.Stage.standAt(i); prepareNext(); }
    runHooks(i, old, animate);
  }

  const reading = () => document.body.dataset.view === "read";
  const next = () => reading() && goTo(reader.index + 1, true);
  const prev = () => reading() && goTo(reader.index - 1, true);

  // Swipe up: jump to the start of the next scene. Swipe down: back to this scene's start.
  function firstPageOf(ep) { return reader.pages.findIndex((pg) => pg.type === "text" && pg.ep === ep); }
  function nextScene() {
    if (!reading()) return;
    const ep = reader.pages[reader.index].ep;
    if (ep + 1 >= AR.scenes.length) { goTo(reader.pages.length - 1, true, true); return; }
    goTo(firstPageOf(ep + 1), true, true);
  }
  function prevScene() {
    if (!reading()) return;
    const ep = Math.max(0, reader.pages[reader.index].ep);
    const start = firstPageOf(ep);
    goTo(reader.index > start ? start : firstPageOf(Math.max(0, ep - 1)), true, true);
  }

  AR.render = render;
  AR.goTo = goTo;
  AR.panFor = panFor;
  AR.next = next;
  AR.prev = prev;
  AR.nextScene = nextScene;
  AR.prevScene = prevScene;
})();
