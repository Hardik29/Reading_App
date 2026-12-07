// The stage, painted with p5.brush (watercolour fills and brush strokes).
//
// How it works:
// - Each scene is painted ONCE into its own "plate" (AR.paintPlate). Painting is slow, so
//   plates are painted ahead while you read.
// - Every frame we only show the plate (panned when Father Brown walks), then brush
//   Father Brown, birds and leaves on top. A fixed random seed keeps his strokes steady.
// - Scene colours come from css/scenes.css via AR.paletteFor, so the palette lives in one place.
//
// Uses: AR.WORLD, AR.paletteFor, AR.paintPlate, AR.drawNear, AR.drawHero, AR.particles, the global `brush`.
// Adds: window.Stage = { walk, standAt, setScene, prepare, paintAll, isPainted, setAmbient, setBedtime, fit }.
window.AR = window.AR || {};
{
  const { W: WORLD_W, BOTTOM, STEP } = AR.WORLD;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stageEl = document.getElementById("stage");

  const sketch = (p) => {
    brush.instance(p);

    const view = { scale: 1, top: 0, offset: 0 };  // scale: pixels per world unit; top: world y at the top of the screen; offset: how far the world has scrolled
    let facing = 1;
    let walkT = -1;       // walk progress 0..1, or -1 when standing
    let walkFrom = 0, walkTo = 0, walkStart = 0, walkDone = null;
    let scene = "seafront", fadeFrom = null, fadeStart = 0;
    let ambientOn = true;
    let slow = 1;         // bedtime: 1.6, so walks, fades and birds take longer
    let ready = false;    // true once the canvas exists
    const plates = {};    // scene id -> painted image
    let nextBird = 0, nextLeaf = 0;

    function plateFor(id) {
      if (!plates[id]) plates[id] = AR.paintPlate(p, id, view);
      return plates[id];
    }

    // Paint the next scene in the background while the reader reads (never during a walk),
    // so a page turn never waits for painting.
    const queue = [];
    const waiting = {};   // scene id -> callbacks to run once it is painted
    let queueTimer = null;
    function runQueue() {
      if (queueTimer || !queue.length) return;
      queueTimer = setTimeout(() => {
        queueTimer = null;
        if (!ready) { runQueue(); return; }   // canvas not made yet: try again shortly
        const id = queue.shift();
        if (id) {
          plateFor(id);
          (waiting[id] || []).forEach((cb) => cb());
          delete waiting[id];
        }
        runQueue();
      }, 300);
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
    const busy = () => walkT >= 0 || fadeFrom !== null || AR.particles.count() > 0;
    function wake() { if (ready && !p.isLooping()) p.loop(); }

    // Every second: start a bird or leaf now and then (this wakes the canvas).
    setInterval(() => {
      if (!ready || !ambientOn || reduceMotion || document.hidden) return;
      const now = p.millis();
      if (birdScenes.includes(scene) && now > nextBird) { AR.particles.spawn("bird", p.millis(), view); nextBird = now + (16000 + Math.random() * 14000) * slow * slow; wake(); }
      if (leafEvery[scene] && now > nextLeaf) { AR.particles.spawn("leaf", p.millis(), view); nextLeaf = now + leafEvery[scene] * (0.6 + Math.random() * 0.8) * slow * slow; wake(); }
    }, 1000);

    function measureWorld() {
      view.scale = p.width / WORLD_W;
      view.top = BOTTOM - p.height / view.scale;
    }

    // The painted backdrop stays still.
    function drawPlate(g, alpha) {
      p.tint(255, alpha);
      p.image(g, 0, 0, p.width, p.height);
      p.noTint();
    }

    p.draw = () => {
      const now = p.millis();
      p.clear();
      p.push();
      p.translate(-p.width / 2, -p.height / 2);

      // plates, cross-fading on a scene change (nothing to show until the scene is painted)
      const cur = plates[scene];
      if (!cur) { p.pop(); return; }
      if (fadeFrom && plates[fadeFrom]) {
        const k = Math.min(1, (now - fadeStart) / (1600 * slow));
        drawPlate(plates[fadeFrom], 255);
        drawPlate(cur, 255 * k);
        if (k >= 1) fadeFrom = null;
      } else {
        drawPlate(cur, 255);
      }

      p.scale(view.scale);
      p.translate(0, -view.top);
      const pal = AR.paletteFor(scene);

      // gentle life while reading
      if (ambientOn && !reduceMotion) AR.particles.draw(p, pal, p.millis(), slow);

      // walking
      let swing = 0, bob = 0;
      if (walkT >= 0) {
        const t = Math.min(1, (now - walkStart) / (1600 * slow));
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        view.offset = walkFrom + (walkTo - walkFrom) * e;
        const strength = Math.sin(Math.PI * t);
        const phase = (view.offset / 13) * facing;
        swing = Math.sin(phase) * strength;
        bob = -Math.abs(Math.sin(phase)) * 2 * strength;
        if (t >= 1) { walkT = -1; view.offset = walkTo; const d = walkDone; walkDone = null; d && d(); }
      }
      AR.drawNear(p, pal, view);
      AR.drawHero(p, pal, { swing, bob, facing });
      p.pop();
      if (!busy()) p.noLoop();
    };

    // ---------- public controls ----------
    window.Stage = {
      walk(dir, done) {
        facing = dir;
        if (reduceMotion) { view.offset += dir * STEP; done && done(); return; }
        walkFrom = view.offset; walkTo = view.offset + dir * STEP; walkStart = p.millis(); walkT = 0; walkDone = done;
        wake();
      },
      standAt(pageIndex) { walkT = -1; view.offset = pageIndex * STEP; facing = 1; wake(); },
      setScene(id) {
        if (id === scene) return;
        if (!ready) { scene = id; return; }
        plateFor(id);   // usually already painted in the background
        fadeFrom = scene; fadeStart = p.millis(); scene = id;
        if (id === "release") AR.particles.clear();
        wake();
      },
      // Ask for a scene to be painted next; done() runs once it is ready.
      prepare(id, done) {
        if (plates[id]) { done && done(); return; }
        if (done) (waiting[id] = waiting[id] || []).push(done);
        const i = queue.indexOf(id);
        if (i > 0) queue.splice(i, 1);
        if (i !== 0) queue.unshift(id);
        runQueue();
      },
      // Paint every scene now (used by the loading screen). Yields between scenes so the
      // progress bar can update. onProgress(done, total) then onDone() when all are ready.
      paintAll(ids, onProgress, onDone) {
        const todo = ids.filter((id) => !plates[id]);
        const total = ids.length;
        let done = total - todo.length;
        onProgress(done, total);
        const next = () => {
          if (!ready) { setTimeout(next, 100); return; }
          const id = todo.shift();
          if (!id) { wake(); onDone(); return; }
          plateFor(id);
          done += 1;
          onProgress(done, total);
          setTimeout(next, 30);
        };
        setTimeout(next, 30);
      },
      isPainted(ids) { return ids.every((id) => plates[id]); },
      setAmbient(on) { ambientOn = on; if (!on) AR.particles.clear(); wake(); },
      // Bedtime: slower walks and fades, and birds and leaves come about 2.5 times less often.
      setBedtime(on) { slow = on ? 1.6 : 1; },
      fit() {
        if (!ready) return;
        const r = stageEl.getBoundingClientRect();
        if (!r.width || !r.height || !p.width) return;
        if (Math.round(r.width) === p.width && Math.round(r.height) === p.height) return;
        p.resizeCanvas(r.width, r.height);
        measureWorld();
        for (const k of Object.keys(plates)) delete plates[k];
        wake();
      },
    };
  };

  p5.disableFriendlyErrors = true; // no debug messages (they also try to download translations)
  new p5(sketch);
}
