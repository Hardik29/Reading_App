// The stage, painted with p5.brush (watercolour fills and brush strokes).
//
// How it works:
// - Each scene is painted ONCE into its own "plate" (AR.plateSteps). Painting is slow, so it
//   is cut into small steps: one step per tick, never during a walk, so reading stays smooth.
//   Opening the book paints only the first scene (Stage.paintFirst); the rest follow in the background.
// - Every frame we show the plate (1.5 worlds wide; it pans inside its scene while Father Brown walks), then brush
//   Father Brown, birds and leaves on top. A fixed random seed keeps his strokes steady.
// - Scene colours come from css/scenes.css via AR.paletteFor, so the palette lives in one place.
// - Framing (I-002): the world is WORLD_W wide and its BOTTOM sits at the screen bottom. On a tall narrow screen
//   that leaves an empty sky under the text, so there the world is shown larger (centred on Father Brown) until
//   the top of the landscape (SKYLINE) sits just below the text's half page (PAGE_FILL). Wide screens keep the whole world.
//
// Uses: AR.WORLD, AR.TURN_MS, AR.panFor, AR.paletteFor, AR.plateSteps, AR.paint, AR.drawNear, AR.drawHero, AR.particles, AR.surpriseArt, the global `brush`.
// Adds: window.Stage = { walk, standAt, setScene, prepare, paintFirst, paintRest, isPainted, paintLog,
//   setWaiting, setAmbient, surprise, setBedtime, slow, state, walkLog, walkCount, fit,
//   plate, forget, current, view (the last four are for tests) }.
window.AR = window.AR || {};
{
  const { W: WORLD_W, GROUND, BOTTOM, STEP, EDGE } = AR.WORLD;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stageEl = document.getElementById("stage");

  const sketch = (p) => {
    brush.instance(p);

    const view = { scale: 1, top: 0, left: 0, offset: 0, pan: 0, textBottom: 0 };  // pan: how far the backdrop plate has moved (inside its scene, never wraps); scale: pixels per world unit; top / left: world y / x at the top / left of the screen; offset: how far the world has scrolled; textBottom: world y of the page text's bottom edge
    let facing = 1;
    let walkT = -1;       // walk progress 0..1, or -1 when standing
    let walkFrom = 0, walkTo = 0, walkStart = 0, walkDone = null;
    let panFrom = 0, panTo = 0, walkMs = 0;   // the backdrop pan walks along; walkMs is fixed when the walk starts
    let curRun = -1;      // which run of pages with one scene we are in (see AR.panFor); the pan restarts at 0 in a new one
    let fadePan = 0, fadeMs = 0;   // the old scene's plate keeps its own pan while it fades out
    let heldPan = null;   // while the new scene is still being painted, the old plate stays at this pan
    let drawn = { scene: null, pan: null };  // for tests: the plate drawn on top in the last frame, and its pan
    let walkEntry = null; // the walkLog entry of the walk now running
    const walkLog = [];   // for tests: { to, start, end, cut } of the last 50 walks (times from performance.now())
    let scene = "seafront", fadeFrom = null, fadeStart = 0;
    let ambientOn = true;
    let slow = 1;         // bedtime: 1.6, so walks, fades and birds take longer
    let ready = false;    // true once the canvas exists
    let waiting = false;  // the waiting screen: no plate, Father Brown walks in place
    let paper = "#f4efe4"; // page colour behind the waiting screen (read from --paper)
    const plates = {};    // scene id -> painted image
    let nextBird = 0, nextLeaf = 0;
    let surprise = null;  // F6: the one small surprise alive now, { kind, born, life }

    // Paint plates in the background, one small step per tick, only while the reader is still.
    // A step can keep the GPU busy for a while after it returns, so background painting waits during
    // a walk, during a scene fade, and for SETTLE_MS after them.
    // The scene the reader is waiting for (the old plate is held on screen, or the book is opening)
    // does not wait: it paints even while the reader keeps turning pages, so it always arrives.
    const SETTLE_MS = 150;
    let stillSince = 0;   // performance.now() when the last walk or fade ended
    const queue = [];     // scene ids still to paint, next first
    const jobs = {};      // scene id -> { plate, next, onProgress } while being painted
    const callbacks = {}; // scene id -> callbacks to run once it is painted
    const paintLog = [];  // ms of every step, to check none runs long
    let queueTimer = null;

    function runStep() {
      const id = queue[0];
      let job = jobs[id];
      if (!job) job = jobs[id] = { plate: AR.plateSteps(p, id, view), next: 0, onProgress: null };
      if (!job.plate.idle()) return;   // the GPU is still busy with the last step: try again next tick
      const t0 = performance.now();
      const total = job.plate.steps.length;
      if (job.next < total) job.plate.steps[job.next++]();
      else plates[id] = job.plate.finish();
      paintLog.push(performance.now() - t0);
      const finished = !!plates[id];
      if (job.onProgress) job.onProgress(finished ? total + 1 : job.next, total + 1);   // the last tick turns the plate into an image
      if (finished) {
        queue.shift();
        delete jobs[id];
        const cbs = callbacks[id] || [];
        delete callbacks[id];
        cbs.forEach((cb) => cb());
      }
    }

    function runQueue() {
      if (queueTimer || !queue.length) return;
      queueTimer = setTimeout(() => {
        queueTimer = null;
        const awaited = waiting || (pending !== null && queue[0] === pending);
        const still = walkT < 0 && fadeFrom === null && performance.now() - stillSince >= SETTLE_MS;
        if (!ready || (!awaited && !still)) { runQueue(); return; }
        runStep();
        runQueue();
      }, waiting ? 4 : (callbacks[queue[0]] ? 20 : 250));   // short gap when someone waits for this scene
    }

    // All plates share one canvas (see AR.plateSteps), so only the first scene in the queue may be
    // half painted. A scene pushed back from the front starts again from its first step later.
    function restart(id) {
      const job = jobs[id];
      if (!job || !job.next) return;
      job.plate.abort();
      job.plate = AR.plateSteps(p, id, view);
      job.next = 0;
    }

    function addToQueue(id, front) {
      if (plates[id]) return;
      const i = queue.indexOf(id);
      if (front) {
        if (i !== 0 && queue.length) restart(queue[0]);
        if (i > 0) queue.splice(i, 1);
        if (i !== 0) queue.unshift(id);
      } else if (i < 0) queue.push(id);
      runQueue();
    }

    // the scene on screen, and the one we are waiting to fade to
    let pending = null;
    function showScene(id) {
      pending = null;   // nothing to wait for now: newRun must not hold the new plate at the old pan
      // the old plate fades at the pan it had: view.pan still holds it, unless the walk already moved on (heldPan)
      fadePan = heldPan === null ? view.pan : heldPan; heldPan = null;
      fadeFrom = plates[scene] ? scene : null; fadeStart = p.millis(); fadeMs = AR.TURN_MS * slow; scene = id;
      if (id === "release") AR.particles.clear();
      surprise = null;   // F6: a surprise never carries over into the next scene
      wake();
    }

    const birdScenes = ["seafront", "wind", "twilight", "release"];
    const leafEvery = { wind: 900, twilight: 2600, room: 4200, dark: 3200 };

    // ---------- the frame ----------
    p.setup = () => {
      const r = stageEl.getBoundingClientRect();
      const c = p.createCanvas(Math.max(10, r.width), Math.max(10, r.height), p.WEBGL);
      c.parent(stageEl);
      p.pixelDensity(1);   // painting at full retina size is too slow
      p.frameRate(30);
      brush.scaleBrushes(1);
      measureWorld();
      ready = true;
    };

    // Only redraw while something moves; otherwise the canvas rests.
    const busy = () => walkT >= 0 || fadeFrom !== null || AR.particles.count() > 0 || surprise !== null || (waiting && !reduceMotion);
    function wake() { if (ready && !p.isLooping()) p.loop(); }

    // Every second: start a bird or leaf now and then (this wakes the canvas).
    setInterval(() => {
      if (!ready || !ambientOn || reduceMotion || document.hidden) return;
      const now = p.millis();
      if (birdScenes.includes(scene) && now > nextBird) { AR.particles.spawn("bird", p.millis(), view); nextBird = now + (16000 + Math.random() * 14000) * slow * slow; wake(); }
      if (leafEvery[scene] && now > nextLeaf) { AR.particles.spawn("leaf", p.millis(), view); nextLeaf = now + leafEvery[scene] * (0.6 + Math.random() * 0.8) * slow * slow; wake(); }
    }, 1000);

    // Framing: see the note at the top. Returns true if the scale, top or left changed.
    const PAGE_FILL = 0.55;   // same as js/reader/pagination.js: text fills at most this much of #page
    const SKYLINE = 246;      // world y of the top of the landscape (the far headland ridge in js/stage/plates.js)
    const RISE_GAP = 14;      // px between the text's half page and the skyline
    const MIN_VIEW = 260;     // never show less than this many world units across
    function measureWorld() {
      const old = view.scale + "," + view.top + "," + view.left;
      const base = p.width / WORLD_W;
      const page = document.getElementById("page"), pr = page.getBoundingClientRect();
      let scale = base;
      if (pr.height > 0) {
        const cs = getComputedStyle(page), pt = parseFloat(cs.paddingTop), pb = parseFloat(cs.paddingBottom);
        const textLimit = pr.top - stageEl.getBoundingClientRect().top + pt + pb + (pr.height - pt - pb) * PAGE_FILL;   // bottom of the half-page text box (as #measure in pagination)
        const fit = (p.height - textLimit - RISE_GAP) / (BOTTOM - SKYLINE);
        scale = Math.max(base, Math.min(fit, p.width / MIN_VIEW));
      }
      view.scale = scale;
      view.left = (WORLD_W - p.width / scale) / 2;
      view.top = BOTTOM - p.height / scale;
      const box = document.getElementById("pageBox").getBoundingClientRect();   // F6: surprises are drawn below the text
      view.textBottom = view.top + (box.bottom - stageEl.getBoundingClientRect().top) / view.scale;
      return old !== view.scale + "," + view.top + "," + view.left;
    }

    // The painted backdrop (1.5 worlds wide) slides left by pan world units, so it shows a different part of the picture.
    // The pan of the plate on screen: the old pan while its scene waits to be painted (heldPan), else view.pan.
    const shownPan = () => heldPan === null ? view.pan : heldPan;

    function drawPlate(g, alpha, pan) {
      p.tint(255, alpha);
      p.image(g, -pan * view.scale, 0, g.width, p.height);
      p.noTint();
    }

    // The waiting screen: paper, a ground line, and Father Brown walking in place.
    function drawWaiting(now) {
      const pal = AR.paletteFor(scene);
      p.background(paper);
      p.push();
      p.translate(-p.width / 2, -p.height / 2);
      p.scale(view.scale);
      p.translate(-view.left, -view.top);
      p.randomSeed(11);
      AR.paint.strokeLine("2B", pal.figure, 1.4, -EDGE, GROUND, WORLD_W + EDGE, GROUND);
      const phase = reduceMotion ? 0 : now / 220 / slow;
      const swing = Math.sin(phase);
      AR.drawHero(p, pal, { swing, bob: -Math.abs(swing) * 2, facing: 1 });
      p.pop();
    }

    p.draw = () => {
      const now = p.millis();
      if (waiting) { drawWaiting(now); if (!busy()) p.noLoop(); return; }
      p.clear();
      p.push();
      p.translate(-p.width / 2, -p.height / 2);

      // walking
      let swing = 0, bob = 0;
      if (walkT >= 0) {
        if (walkEntry && walkEntry.start === null) walkEntry.start = performance.now();
        const t = Math.min(1, (now - walkStart) / walkMs);
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        view.offset = walkFrom + (walkTo - walkFrom) * e;
        view.pan = panFrom + (panTo - panFrom) * e;
        const strength = Math.sin(Math.PI * t);
        const phase = (view.offset / 13) * facing;
        swing = Math.sin(phase) * strength;
        bob = -Math.abs(Math.sin(phase)) * 2 * strength;
        if (t >= 1) { walkT = -1; view.offset = walkTo; view.pan = panTo; endWalk(false); }
      }
      // plates, cross-fading on a scene change (nothing to show until the scene is painted)
      const cur = plates[scene];
      if (!cur) { p.pop(); return; }
      if (fadeFrom && plates[fadeFrom]) {
        const k = Math.min(1, (now - fadeStart) / fadeMs);
        drawPlate(plates[fadeFrom], 255, fadePan);
        drawn = { scene, pan: shownPan() };
        drawPlate(cur, 255 * k, drawn.pan);
        if (k >= 1) { fadeFrom = null; stillSince = performance.now(); }
      } else {
        drawn = { scene, pan: shownPan() };
        drawPlate(cur, 255, drawn.pan);
      }

      p.scale(view.scale);
      p.translate(-view.left, -view.top);
      const pal = AR.paletteFor(scene);

      // gentle life while reading
      if (ambientOn && !reduceMotion) AR.particles.draw(p, pal, p.millis(), slow);

      AR.drawNear(p, pal, view);
      AR.drawHero(p, pal, { swing, bob, facing });
      // F6: a small surprise on top, drawn only here in the frame (never between plate steps)
      if (surprise) {
        const t = (now - surprise.born) / surprise.life;
        if (t >= 1) surprise = null; else AR.surpriseArt.draw(p, pal, surprise.kind, t, view);
      }
      p.pop();
      if (!busy()) p.noLoop();
    };

    // A walk ends (or is cut by the next one): note the time and run its done callback.
    function endWalk(cut) {
      const now = performance.now();
      stillSince = now;
      if (walkEntry) { if (walkEntry.start === null) walkEntry.start = now; walkEntry.end = now; walkEntry.cut = cut; walkEntry = null; }
      const d = walkDone; walkDone = null;
      d && d();
    }

    // Entering another run of pages (another scene). If its plate is not painted yet, the old plate
    // stays on screen at its own pan until the fade (heldPan). The new pan is set at once.
    function newRun(target) {
      if (pending && heldPan === null) heldPan = view.pan;
      view.pan = target.pan;
      curRun = target.run;
    }

    // ---------- public controls ----------
    window.Stage = {
      // Walk to page toIndex. A walk still running is cut short (its done() runs now) and the new one starts from where he is.
      walk(toIndex, done) {
        if (reduceMotion) { window.Stage.standAt(toIndex); done && done(); return; }
        if (walkT >= 0) endWalk(true);
        const target = AR.panFor(toIndex);
        if (target.run !== curRun) newRun(target);   // a new scene: its backdrop appears in place, no slide
        panFrom = view.pan; panTo = target.pan; walkMs = AR.TURN_MS * slow;
        window.Stage.walkCount++;
        walkFrom = view.offset; walkTo = toIndex * STEP;
        facing = Math.sign(walkTo - walkFrom) || facing;
        walkStart = p.millis(); walkT = 0; walkDone = done;
        walkEntry = { to: walkTo, start: null, end: null, cut: false };
        walkLog.push(walkEntry);
        if (walkLog.length > 50) walkLog.shift();
        wake();
      },
      // Rest at page pageIndex: always view.offset === pageIndex * STEP.
      standAt(pageIndex) {
        if (walkT >= 0) { walkT = -1; endWalk(true); }
        const target = AR.panFor(pageIndex);
        if (target.run !== curRun) newRun(target);
        view.offset = pageIndex * STEP; view.pan = target.pan; facing = 1; wake();
      },
      slow() { return slow; },
      // platePan: the pan of the plate on screen; fadePan: the pan of the old plate while it fades (null when none);
      // drawn: the plate really drawn on top in the last frame, { scene, pan };
      // holding: the old plate is held on screen while the reader waits for the new scene to be painted
      state() {
        return { offset: view.offset, pan: view.pan, walking: walkT >= 0, slow,
          platePan: shownPan(), fadePan: fadeFrom ? fadePan : null, drawn, holding: pending !== null };
      },
      walkCount: 0,   // for tests: how many walks were started (walkLog keeps only the last 50)
      walkLog,
      // Never paints on the spot: the old picture stays until the new plate is ready, then fades.
      setScene(id) {
        pending = id === scene ? null : id;
        if (id === scene) { heldPan = null; return; }
        if (!ready) { pending = null; scene = id; return; }
        if (plates[id]) { showScene(id); return; }
        window.Stage.prepare(id, () => { if (pending === id) { pending = null; showScene(id); } });
      },
      // Ask for a scene to be painted next; done() runs once it is ready.
      prepare(id, done) {
        if (plates[id]) { done && done(); return; }
        if (done) (callbacks[id] = callbacks[id] || []).push(done);
        addToQueue(id, true);
      },
      // Open the book: paint one scene, a step at a time. onProgress(done, total) counts steps.
      paintFirst(id, onProgress, onDone) {
        if (plates[id]) { onProgress(1, 1); onDone(); return; }
        if (!jobs[id]) jobs[id] = { plate: AR.plateSteps(p, id, view), next: 0, onProgress: null };
        jobs[id].onProgress = onProgress;
        onProgress(jobs[id].next, jobs[id].plate.steps.length + 1);
        window.Stage.prepare(id, onDone);
      },
      // Paint these scenes in the background, after everything already queued.
      paintRest(ids) { ids.forEach((id) => addToQueue(id, false)); },
      paintLog,
      // for tests: the painted plate of a scene, forget it so it paints again, the scene on screen
      plate(id) { return plates[id]; },
      forget(id, done) { delete plates[id]; window.Stage.prepare(id, done); },
      current() { return scene; },
      view() { return { scale: view.scale, top: view.top, left: view.left }; },
      setWaiting(on) {
        waiting = on;
        if (on) paper = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim() || paper;
        wake();
      },
      isPainted(ids) { return ids.every((id) => plates[id]); },
      setAmbient(on) { ambientOn = on; if (!on) { AR.particles.clear(); surprise = null; } wake(); },
      // F6: start one small surprise (fox, lamp, flock, star, moth, wisp). false if it would not show: ambient off, reduced motion, busy, or no lamp here.
      surprise(kind) {
        if (!ready || !ambientOn || reduceMotion || waiting || surprise || !AR.surpriseArt.LIFE[kind]) return false;
        if (kind === "lamp" && AR.paletteFor(pending || scene).lampOp <= 0.05) return false;
        measureWorld();   // the text may have changed size since the last frame
        surprise = { kind, born: p.millis(), life: AR.surpriseArt.LIFE[kind] * slow };
        wake();
        return true;
      },
      // Bedtime: slower walks and fades, and birds and leaves come about 2.5 times less often.
      setBedtime(on) { slow = on ? 1.6 : 1; },
      fit() {
        if (!ready) return;
        const r = stageEl.getBoundingClientRect();
        if (!r.width || !r.height || !p.width) return;
        const sameSize = Math.round(r.width) === p.width && Math.round(r.height) === p.height;
        if (!sameSize) p.resizeCanvas(r.width, r.height);
        if (!measureWorld() && sameSize) return;   // same size and same framing: the plates still fit
        for (const k of Object.keys(plates)) delete plates[k];
        for (const k of Object.keys(jobs)) { jobs[k].plate.abort(); delete jobs[k]; }   // painted at the old size
        wake();
      },
    };
  };

  p5.disableFriendlyErrors = true; // no debug messages (they also try to download translations)
  new p5(sketch);
}
