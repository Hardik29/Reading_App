// Pagination. A page is a list of pieces: { para, from, to } = words [from, to) of one paragraph.
// Pages never cross a scene; each scene ends with a "hook" page that leads into the next.
// Uses: AR.story, AR.words, AR.totalWords, AR.scenes, AR.sceneOfPara, AR.sceneFor, AR.$.
// Adds: AR.paginate() -> pages[], AR.pieceEl(piece).
window.AR = window.AR || {};
(() => {
  const pageEl = AR.$("page"), measure = AR.$("measure");

  // A page holds only about half a screen of text, so it never feels like a wall.
  const PAGE_FILL = 0.55;

  function pieceEl(piece) {
    const p = document.createElement("p");
    p.textContent = AR.words[piece.para].slice(piece.from, piece.to).join(" ");
    if (piece.from > 0) p.className = "cont";                   // continues from the last page
    if (piece.para === 0 && piece.from === 0) p.className = "first";
    return p;
  }

  const fits = () => measure.scrollHeight <= measure.clientHeight + 1;

  // Where to break a long paragraph: after the last sentence that fits, if there is one.
  function sentenceBreak(w, from, fitCount) {
    for (let k = fitCount; k >= Math.ceil(fitCount * 0.4); k--) {
      if (/[.!?;:][\u2019\u201d)]*$/.test(w[from + k - 1])) return k;
    }
    return fitCount; // no sentence end close enough: break between words
  }

  function wordIndex(piece) {
    let n = 0;
    for (let i = 0; i < piece.para; i++) n += AR.words[i].length;
    return n + piece.from;
  }

  function paginate() {
    const { words, scenes, story, totalWords } = AR;
    const pad = parseFloat(getComputedStyle(pageEl).paddingTop) + parseFloat(getComputedStyle(pageEl).paddingBottom);
    measure.style.height = Math.round((pageEl.offsetHeight - pad) * PAGE_FILL + pad) + "px";
    measure.style.width = pageEl.offsetWidth + "px";
    measure.innerHTML = "";
    const pages = [{ type: "cover" }];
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
        pg.scene = AR.sceneFor(pg.pieces[pg.pieces.length - 1].para);
        pg.word = wordIndex(pg.pieces[0]);
        pg.ep = AR.sceneOfPara(pg.pieces[0].para);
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
    return pages;
  }

  AR.paginate = paginate;
  AR.pieceEl = pieceEl;
})();
