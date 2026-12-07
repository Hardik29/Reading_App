// Views: the library, the preparing screen, and opening the reader at the saved place.
// Uses: AR.settings, AR.streak, AR.story, AR.totalWords, AR.sceneNames, AR.paginate, AR.goTo, AR.reader, AR.$, Stage.*.
// Adds: AR.showView(name), AR.openReader().
window.AR = window.AR || {};
(() => {
  const $ = AR.$;
  const { story } = AR;
  const slider = $("slider");
  const minutes = (n) => Math.max(1, Math.round(n / 230));

  function showView(name) {
    document.body.dataset.view = name;
    if (name === "library") renderLibrary();
    if (name === "prepare") renderPrepare();
    if (name === "read") openReader();
  }
  document.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => showView(b.dataset.go)));

  // ================= LIBRARY =================
  $("cardTitle").textContent = AR.bookTitle;
  $("readBtn").addEventListener("click", () => showView("read"));
  $("detailsBtn").addEventListener("click", () => showView("prepare"));

  function renderLibrary() {
    const totalWords = AR.totalWords;
    const read = Math.max(0, Math.min(AR.settings.word, totalWords));
    const pct = Math.round((read / totalWords) * 100);
    $("cardProgress").textContent = read > 0
      ? `${pct}% · ${minutes(totalWords - read)} min left`
      : `${minutes(totalWords)} min read`;
    $("readBtn").querySelector("span").textContent = read > 0 ? "Continue" : "Read";
    $("streakText").textContent = AR.streak.libraryText();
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
  $("prepTitle").textContent = AR.bookTitle;
  document.querySelector("#prepTitle + .muted").textContent = story.title;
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

  // ================= OPEN THE BOOK =================
  // Open at the saved place (pages depend on screen size, so split them now).
  // All scenes are painted here, behind a loading screen, so reading never stops to paint.
  const loading = $("loading");

  function openReader() {
    const reader = AR.reader;
    window.Stage.fit();
    reader.pages = AR.paginate();
    slider.max = reader.pages.length;
    const pages = reader.pages;
    let target = 0;
    if (AR.settings.word >= AR.totalWords) target = pages.length - 1;
    else if (AR.settings.word >= 0) {
      for (let k = 0; k < pages.length; k++) if (pages[k].type === "text" && pages[k].word <= AR.settings.word) target = k;
    }
    reader.index = -1;

    if (!AR.settings.ambient || window.Stage.isPainted(AR.sceneNames)) { AR.goTo(target, false); return; }

    // paint the scene the reader starts in first, then the rest in story order
    const first = pages[target].scene.scene;
    const order = [first, ...AR.sceneNames.filter((s) => s !== first)];
    loading.hidden = false;
    window.Stage.paintAll(order, (done, total) => {
      const pct = Math.round((done / total) * 100);
      $("loadMeter").style.width = pct + "%";
      $("loadPct").textContent = pct + "%";
      $("loadStep").textContent = done < total ? `Painting scene ${done + 1} of ${total}` : "Ready";
    }, () => {
      loading.hidden = true;
      AR.goTo(target, false);
    });
  }

  AR.showView = showView;
  AR.openReader = openReader;
})();
