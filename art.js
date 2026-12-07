// The stage, painted with p5.brush (watercolour fills and brush strokes).
//
// How it works:
// - Each scene is painted ONCE into its own "plate" (sky, sun, clouds, hills, sea, houses,
//   trees, lamp). Painting is slow, so plates are painted ahead while you read.
// - Every frame we only show the plate (panned when Father Brown walks), then brush
//   Father Brown, birds and leaves on top. A fixed random seed keeps his strokes steady.
// - Scene colours come from css/scenes.css (the [data-scene=...] rules), so the palette lives in one place.
{
  const WORLD_W = 600;   // world units across the screen
  const GROUND = 470;    // y of the ground line, in world units
  const BOTTOM = 560;    // lowest world y shown
  const STEP = 150;      // how far he walks per page turn
  const EDGE = 200;      // shapes run this far past the plate's sides
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stageEl = document.getElementById("stage");

  // ---------- palette from CSS ----------
  const probe = document.createElement("div");
  probe.className = "scene-probe";
  probe.hidden = true;
  document.body.appendChild(probe);

  const paletteCache = {};
  function paletteFor(scene) {
    if (paletteCache[scene]) return paletteCache[scene];
    probe.dataset.scene = scene;
    const css = getComputedStyle(probe);
    const v = (name) => css.getPropertyValue(name).trim();
    const n = (name) => parseFloat(v(name)) || 0;
    const pal = {
      skyTop: v("--sky-top"), skyBottom: v("--sky-bottom"),
      disc: v("--disc"), discX: n("--disc-x"), discY: n("--disc-y"),
      cloud: v("--cloud"), cloudOp: n("--cloud-op"),
      far: v("--far"), sea: v("--sea"), shimmer: v("--shimmer"),
      mid: v("--mid"), ground: v("--ground"), grass: v("--grass"),
      house: v("--house"), win: v("--win"), houseOp: n("--house-op"),
      figure: v("--figure"), tree: v("--tree"), treeOp: n("--tree-op"),
      lamp: v("--lamp"), lampOp: n("--lamp-op"),
      ghostOp: n("--ghost-op"), mistOp: n("--mist-op"), starOp: n("--star-op"),
      leaf: v("--leaf"), bird: v("--bird"),
    };
    paletteCache[scene] = pal;
    return pal;
  }

  const sketch = (p) => {
    brush.instance(p);

    let scale = 1;        // pixels per world unit
    let top = 0;          // world y at the top of the screen
    let offset = 0;       // how far the world has scrolled (world units)
    let facing = 1;
    let walkT = -1;       // walk progress 0..1, or -1 when standing
    let walkFrom = 0, walkTo = 0, walkStart = 0, walkDone = null;
    let scene = "seafront", fadeFrom = null, fadeStart = 0;
    let ambientOn = true;
    let slow = 1;         // bedtime: 1.6, so walks, fades and birds take longer
    let ready = false;    // true once the canvas exists
    const plates = {};    // scene id -> painted p5.Graphics
    const particles = []; // birds and leaves
    let nextBird = 0, nextLeaf = 0;

    // ---------- painting a scene plate ----------
    function hillPoints(baseY, amp, waves) {
      const pts = [];
      // drawn well past both edges, so the plate's sides join without a seam when it repeats
      for (let x = -EDGE; x <= WORLD_W + EDGE; x += 12) {
        let y = baseY;
        for (const [f, a, ph] of waves) y -= amp * a * Math.sin((2 * Math.PI * f * x) / WORLD_W + ph);
        pts.push([x, y]);
      }
      return pts;
    }

    function fillShape(points, color, opacity, bleed = 0.12) {
      brush.noStroke();
      brush.fill(color, opacity);
      brush.fillBleed(bleed);
      brush.fillTexture(0.45, 0.25);
      brush.beginShape(0);
      for (const [x, y] of points) brush.vertex(x, y);
      brush.endShape(true);
      brush.noFill();
    }

    // Flat, solid colour (no watercolour) for the character, so he reads clearly.
    function washShape(points, color) {
      brush.noStroke();
      brush.noFill();
      brush.wash(color, 255);
      brush.beginShape(0);
      for (const [x, y] of points) brush.vertex(x, y);
      brush.endShape(true);
      brush.noWash();
    }

    function strokeLine(name, color, weight, x1, y1, x2, y2) {
      brush.set(name, color, weight);
      brush.line(x1, y1, x2, y2);
      brush.noStroke();
    }

    function paintTree(x, c, op) {
      if (op < 0.05) return;
      const col = p.color(c); col.setAlpha(255 * op);
      const lines = [
        ["charcoal", 2.6, [0, 0, -2, -55]], ["charcoal", 2.2, [-2, -55, 1, -110]],
        ["2B", 1.6, [0, -70, -50, -130]], ["2B", 1.6, [0, -82, 48, -138]],
        ["2B", 1.4, [0, -110, -18, -168]], ["2B", 1.4, [0, -110, 22, -170]],
        ["HB", 1, [-30, -102, -46, -98]], ["HB", 1, [30, -112, 46, -110]],
        ["HB", 1, [-12, -146, -26, -158]], ["HB", 1, [14, -150, 28, -160]],
      ];
      for (const [b, w, [x1, y1, x2, y2]] of lines) strokeLine(b, col, w, x + x1, GROUND + y1, x + x2, GROUND + y2);
    }

    function paintHouse(x, y, w, h, pal) {
      if (pal.houseOp < 0.05) return;
      const col = p.color(pal.house); col.setAlpha(255 * pal.houseOp);
      fillShape([[x, y], [x, y - h], [x + w / 2, y - h - 24], [x + w, y - h], [x + w, y]], col, 230, 0.05);
      const win = p.color(pal.win); win.setAlpha(255 * pal.houseOp);
      brush.noStroke(); brush.fill(win, 230); brush.fillBleed(0.02); brush.fillTexture(0.2, 0.1);
      brush.rect(x + w * 0.16, y - h * 0.68, w * 0.2, h * 0.32);
      brush.rect(x + w * 0.6, y - h * 0.68, w * 0.2, h * 0.32);
      brush.noFill();
    }

    function paintPlate(id) {
      const pal = paletteFor(id);
      const g = p.createGraphics(p.width, p.height, p.WEBGL);
      g.pixelDensity(p.pixelDensity());
      brush.load(g);
      g.background(pal.skyBottom);
      g.push();
      g.translate(-g.width / 2, -g.height / 2);

      // sky: a smooth painted gradient (flat bands, top to the horizon)
      const horizonPx = (372 - top) * scale;
      g.noStroke();
      for (let y = 0; y < g.height; y += 3) {
        const t = Math.min(1, y / Math.max(1, horizonPx));
        g.fill(p.lerpColor(p.color(pal.skyTop), p.color(pal.skyBottom), t));
        g.rect(0, y, g.width, 3);
      }

      g.scale(scale);
      g.translate(0, -top);
      p.randomSeed(id.length * 97 + 13);

      // stars (night scenes)
      if (pal.starOp > 0.05) {
        g.noStroke();
        for (let i = 0; i < 70; i++) {
          const sx = (i * 137) % WORLD_W, sy = 300 - ((i * 89) % (300 - top));
          g.fill(255, 255 * pal.starOp * (0.4 + (i % 3) * 0.3));
          g.circle(sx, sy, 1.2 + (i % 3) * 0.6);
        }
      }

      // sun or moon
      fillShape(circlePts(pal.discX, pal.discY, 62), pal.disc, 235, 0.04);

      // clouds: soft washes spread up the sky
      const cloudSpots = [[90, 250, 0.9], [420, 210, 0.7], [230, 80, 0.8], [500, -60, 1],
                          [70, -190, 0.7], [330, -320, 0.9], [520, -450, 0.8], [150, -570, 1]];
      const cc = p.color(pal.cloud);
      for (const [x, y, s] of cloudSpots) {
        if (y < top - 40) continue;
        fillShape(blobPts(x, y, 70 * s, 22 * s), cc, 150 * pal.cloudOp, 0.25);
      }

      // far hills, sea, sea strokes
      fillShape(hillPoints(345, 46, [[1, 0.7, 0.3], [3, 0.3, 1.4]]).concat([[WORLD_W + EDGE, 400], [-EDGE, 400]]), pal.far, 220);
      fillShape([[-EDGE, 372], [WORLD_W + EDGE, 372], [WORLD_W + EDGE, 455], [-EDGE, 455]], pal.sea, 235, 0.03);
      for (let i = 0; i < 9; i++) {
        const y = 381 + i * 7, x = (i * 97) % 500;
        strokeLine("2H", pal.shimmer, 1, x, y, x + 40 + (i * 31) % 70, y + 1);
      }

      // mid hills and houses
      fillShape(hillPoints(432, 16, [[2, 0.6, 2.1], [5, 0.4, 0.2]]).concat([[WORLD_W + EDGE, 480], [-EDGE, 480]]), pal.mid, 235);
      paintHouse(130, 434, 64, 40, pal);
      paintHouse(232, 436, 44, 30, pal);

      // ghost of the tall man in the sea mist (memory scene)
      if (pal.ghostOp > 0.05) {
        const c = p.color(250); c.setAlpha(255 * pal.ghostOp);
        fillShape([[449, 470], [449, 380], [461, 380], [461, 470]], c, 200, 0.1);
        fillShape(circlePts(455, 370, 8), c, 200, 0.05);
        fillShape([[447, 362], [447, 338], [463, 338], [463, 362]], c, 200, 0.05);
      }

      // flat fog bands (memory and night)
      if (pal.mistOp > 0.05) {
        const c = p.color(255);
        fillShape(blobPts(160, 392, 200, 12), c, 120 * pal.mistOp, 0.3);
        fillShape(blobPts(450, 425, 190, 10), c, 110 * pal.mistOp, 0.3);
      }

      // ground (the trees, lamp post and grass are drawn each frame: see drawNear)
      fillShape(hillPoints(GROUND, 3, [[1, 1, 0]]).concat([[WORLD_W + EDGE, BOTTOM + 10], [-EDGE, BOTTOM + 10]]), pal.ground, 250, 0.02);

      g.pop();
      brush.load();
      // Keep a still image, not the WEBGL canvas: p5 copies a canvas to the GPU on every
      // frame it is shown, but an image only once. This keeps page turns smooth.
      const img = g.get();
      g.remove();
      return img;
    }

    function circlePts(cx, cy, r) {
      const pts = [];
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 14) pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      return pts;
    }
    function blobPts(cx, cy, rx, ry) {
      const pts = [];
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) {
        const bump = a > Math.PI ? 1 + 0.35 * Math.abs(Math.sin(a * 3)) : 0.6; // bumpy top, flat base
        pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry * bump]);
      }
      return pts;
    }

    function plateFor(id) {
      if (!plates[id]) plates[id] = paintPlate(id);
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

    // ---------- near things that slide past while he walks ----------
    // The painted backdrop stays still (it is far away); the trees, lamp post and grass
    // are close, so they move with him. Each repeats every WORLD_W units.
    function drawNear(pal) {
      const at = (x0) => {
        const x = (((x0 - offset) % WORLD_W) + WORLD_W) % WORLD_W;
        return x > WORLD_W - 60 ? [x, x - WORLD_W] : x < 60 ? [x, x + WORLD_W] : [x];
      };
      for (let gx = 8; gx < WORLD_W; gx += 34) {
        p.randomSeed(gx);
        for (const x of at(gx)) strokeLine("HB", pal.grass, 1, x, GROUND + 4, x + 3, GROUND - 6 - (gx % 9));
      }
      for (const tx of [95, 505]) {
        p.randomSeed(tx);
        for (const x of at(tx)) paintTree(x, pal.tree, pal.treeOp);
      }
      p.randomSeed(400);
      for (const x of at(400)) {
        strokeLine("charcoal", pal.lamp, 1.6, x, GROUND, x, GROUND - 100);
        strokeLine("2B", pal.lamp, 1.4, x - 7, GROUND - 100, x + 7, GROUND - 100);
        if (pal.lampOp > 0.05) washShape(circlePts(x, GROUND - 106, 5), "#ffd98a");
      }
    }

    // ---------- Father Brown, brushed every frame with a fixed seed ----------
    function drawHero(pal, swing, bob) {
      p.randomSeed(7);
      p.push();
      p.translate(300, GROUND);
      p.scale(facing * 1.3, 1.3);
      // shadow
      washShape(blobPts(0, 1, 18, 2.5), "rgba(0,0,0,0.18)");
      // feet
      washShape(circlePts(-5 + swing * 6, -1.5, 3.4), pal.figure);
      washShape(circlePts(5 - swing * 6, -1.5, 3.4), pal.figure);
      p.translate(0, bob);
      p.rotate(swing * 0.025);
      // cassock
      washShape([[-13, -3], [-12, -20], [-11, -34], [-9, -44], [-4, -48], [4, -48], [9, -44], [11, -34], [12, -20], [13, -3]], pal.figure);
      // head and round hat
      washShape(circlePts(0, -52, 7), pal.figure);
      washShape(blobPts(0, -57, 16, 3.2), pal.figure);
      washShape(circlePts(0, -61, 7), pal.figure);
      // umbrella
      strokeLine("2B", pal.figure, 1.2, 11, -28, 18, 2);
      strokeLine("2B", pal.figure, 1.6, 12, -24, 17, -4);
      p.pop();
    }

    // ---------- birds and leaves ----------
    function spawn(kind) {
      const now = p.millis();
      if (kind === "bird") {
        particles.push({ kind, born: now, life: 16000, x: -40, y: 330 + Math.random() * 60, seed: Math.random() * 1000 });
      } else {
        particles.push({ kind, born: now, life: 7000 + Math.random() * 3000, x: -10,
          y: top + (BOTTOM - top) * (0.35 + Math.random() * 0.4), spin: Math.random() * 6, seed: Math.random() * 1000 });
      }
    }

    const birdScenes = ["seafront", "wind", "twilight", "release"];
    const leafEvery = { wind: 900, twilight: 2600, room: 4200, dark: 3200 };

    function drawParticles(pal) {
      const now = p.millis();
      for (let i = particles.length - 1; i >= 0; i--) {
        const q = particles[i];
        const t = (now - q.born) / q.life;
        if (t >= 1) { particles.splice(i, 1); continue; }
        p.randomSeed(q.seed);
        if (q.kind === "bird") {
          const x = -40 + t * (WORLD_W + 120), y = q.y - t * 30;
          for (let k = 0; k < 4; k++) {
            const bx = x + k * 13, by = y + (k % 2) * 6, flap = Math.sin(now / (90 * slow) + k) * 3;
            strokeLine("pen", pal.bird, 0.8, bx, by, bx + 4, by - 3 + flap);
            strokeLine("pen", pal.bird, 0.8, bx + 4, by - 3 + flap, bx + 8, by);
          }
        } else {
          const x = q.x + t * (WORLD_W + 40), y = q.y + Math.sin(t * 6 + q.spin) * 18 + t * 60;
          const a = t * 8 + q.spin;
          strokeLine("marker", pal.leaf, 0.5, x, y, x + Math.cos(a) * 6, y + Math.sin(a) * 3);
        }
      }
    }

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
    const busy = () => walkT >= 0 || fadeFrom !== null || particles.length > 0;
    function wake() { if (ready && !p.isLooping()) p.loop(); }

    // Every second: start a bird or leaf now and then (this wakes the canvas).
    setInterval(() => {
      if (!ready || !ambientOn || reduceMotion || document.hidden) return;
      const now = p.millis();
      if (birdScenes.includes(scene) && now > nextBird) { spawn("bird"); nextBird = now + (16000 + Math.random() * 14000) * slow * slow; wake(); }
      if (leafEvery[scene] && now > nextLeaf) { spawn("leaf"); nextLeaf = now + leafEvery[scene] * (0.6 + Math.random() * 0.8) * slow * slow; wake(); }
    }, 1000);

    function measureWorld() {
      scale = p.width / WORLD_W;
      top = BOTTOM - p.height / scale;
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

      p.scale(scale);
      p.translate(0, -top);
      const pal = paletteFor(scene);

      // gentle life while reading
      if (ambientOn && !reduceMotion) drawParticles(pal);

      // walking
      let swing = 0, bob = 0;
      if (walkT >= 0) {
        const t = Math.min(1, (now - walkStart) / (1600 * slow));
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        offset = walkFrom + (walkTo - walkFrom) * e;
        const strength = Math.sin(Math.PI * t);
        const phase = (offset / 13) * facing;
        swing = Math.sin(phase) * strength;
        bob = -Math.abs(Math.sin(phase)) * 2 * strength;
        if (t >= 1) { walkT = -1; offset = walkTo; const d = walkDone; walkDone = null; d && d(); }
      }
      drawNear(pal);
      drawHero(pal, swing, bob);
      p.pop();
      if (!busy()) p.noLoop();
    };

    // ---------- public controls ----------
    window.Stage = {
      walk(dir, done) {
        facing = dir;
        if (reduceMotion) { offset += dir * STEP; done && done(); return; }
        walkFrom = offset; walkTo = offset + dir * STEP; walkStart = p.millis(); walkT = 0; walkDone = done;
        wake();
      },
      standAt(pageIndex) { walkT = -1; offset = pageIndex * STEP; facing = 1; wake(); },
      setScene(id) {
        if (id === scene) return;
        if (!ready) { scene = id; return; }
        plateFor(id);   // usually already painted in the background
        fadeFrom = scene; fadeStart = p.millis(); scene = id;
        if (id === "release") particles.length = 0;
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
      setAmbient(on) { ambientOn = on; if (!on) particles.length = 0; wake(); },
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
