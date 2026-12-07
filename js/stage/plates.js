// Paints one scene's still backdrop (sky, sun, clouds, hills, sea, houses, ground) into an image.
// Uses: AR.WORLD, AR.paint, AR.paletteFor, the global `brush`.
// Adds: AR.plateSteps(p, sceneId, view) -> { steps, finish, abort }, AR.paintPlate(p, sceneId, view) -> p5.Image.
//       view = { scale, top, offset }. Painting in steps lets the stage paint between frames.
window.AR = window.AR || {};
(() => {
  const { W: WORLD_W, GROUND, BOTTOM, EDGE } = AR.WORLD;
  const { fillShape, circlePts, blobPts, hillPoints, strokeLine } = AR.paint;

  function paintHouse(p, x, y, w, h, pal) {
    if (pal.houseOp < 0.05) return;
    const col = p.color(pal.house); col.setAlpha(255 * pal.houseOp);
    fillShape([[x, y], [x, y - h], [x + w / 2, y - h - 24], [x + w, y - h], [x + w, y]], col, 230, 0.05);
    const win = p.color(pal.win); win.setAlpha(255 * pal.houseOp);
    brush.noStroke(); brush.fill(win, 230); brush.fillBleed(0.02); brush.fillTexture(0.2, 0.1);
    brush.rect(x + w * 0.16, y - h * 0.68, w * 0.2, h * 0.32);
    brush.rect(x + w * 0.6, y - h * 0.68, w * 0.2, h * 0.32);
    brush.noFill();
  }

  const SKY_PARTS = 4;   // the sky is painted in parts so no single step runs long

  // A plate painted as a list of small steps. Run every step in order, then call finish().
  // Each step loads brush onto the plate and puts it back, so the main canvas can draw in between.
  // p5.brush shares p5's random generator, and every frame of the main canvas reseeds it. So each
  // step seeds it again itself (seed of the scene + step number): the picture is the same
  // however the steps are spaced.
  AR.plateSteps = function plateSteps(p, id, view) {
    const { scale, top } = view;
    const pal = AR.paletteFor(id);
    let g = null, fence = null;
    const seed = id.length * 97 + 13;
    const steps = [];

    // After a step, ask the GPU to signal when it is done with it. idle() says if it is, without
    // waiting, so the stage never blocks the page on a slow GPU. (No fence support: always idle.)
    function markGpu() {
      const gl = g.drawingContext;
      if (!gl.fenceSync) return;
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    }
    function idle() {
      if (!fence || !g) return true;
      const gl = g.drawingContext;
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
      gl.deleteSync(fence);
      fence = null;
      return true;
    }

    function step(fn) {
      const k = steps.length;
      steps.push(() => {
        brush.load(g);
        p.randomSeed(seed + k);
        try { fn(); } finally {
          brush.load();
          markGpu();
        }
      });
    }

    // setup (the plate itself is made in the first step, so brush.load(g) has something to load)
    steps.push(() => {
      g = p.createGraphics(p.width, p.height, p.WEBGL);
      g.pixelDensity(p.pixelDensity());
      brush.load(g);
      g.background(pal.skyBottom);
      g.push();
      g.translate(-g.width / 2, -g.height / 2);
      brush.load();
    });

    // sky: a smooth painted gradient (flat bands, top to the horizon)
    const horizonPx = (372 - top) * scale;
    const part = Math.ceil(Math.ceil(p.height / 3) / SKY_PARTS) * 3;
    for (let k = 0; k < SKY_PARTS; k++) {
      step(() => {
        g.noStroke();
        for (let y = k * part; y < Math.min(g.height, (k + 1) * part); y += 3) {
          const t = Math.min(1, y / Math.max(1, horizonPx));
          g.fill(p.lerpColor(p.color(pal.skyTop), p.color(pal.skyBottom), t));
          g.rect(0, y, g.width, 3);
        }
      });
    }

    // world transform (a step that paints nothing)
    step(() => {
      g.scale(scale);
      g.translate(0, -top);
    });

    // stars (night scenes)
    step(() => {
      if (pal.starOp <= 0.05) return;
      g.noStroke();
      for (let i = 0; i < 70; i++) {
        const sx = (i * 137) % WORLD_W, sy = 300 - ((i * 89) % (300 - top));
        g.fill(255, 255 * pal.starOp * (0.4 + (i % 3) * 0.3));
        g.circle(sx, sy, 1.2 + (i % 3) * 0.6);
      }
    });

    // sun or moon
    step(() => fillShape(circlePts(pal.discX, pal.discY, 62), pal.disc, 235, 0.04));

    // clouds: soft washes spread up the sky
    step(() => {
      const cloudSpots = [[90, 250, 0.9], [420, 210, 0.7], [230, 80, 0.8], [500, -60, 1],
                          [70, -190, 0.7], [330, -320, 0.9], [520, -450, 0.8], [150, -570, 1]];
      const cc = p.color(pal.cloud);
      for (const [x, y, s] of cloudSpots) {
        if (y < top - 40) continue;
        fillShape(blobPts(x, y, 70 * s, 22 * s), cc, 150 * pal.cloudOp, 0.25);
      }
    });

    // far hills, sea, sea strokes
    step(() => fillShape(hillPoints(345, 46, [[1, 0.7, 0.3], [3, 0.3, 1.4]]).concat([[WORLD_W + EDGE, 400], [-EDGE, 400]]), pal.far, 220));
    step(() => fillShape([[-EDGE, 372], [WORLD_W + EDGE, 372], [WORLD_W + EDGE, 455], [-EDGE, 455]], pal.sea, 235, 0.03));
    step(() => {
      for (let i = 0; i < 9; i++) {
        const y = 381 + i * 7, x = (i * 97) % 500;
        strokeLine("2H", pal.shimmer, 1, x, y, x + 40 + (i * 31) % 70, y + 1);
      }
    });

    // mid hills and houses
    step(() => fillShape(hillPoints(432, 16, [[2, 0.6, 2.1], [5, 0.4, 0.2]]).concat([[WORLD_W + EDGE, 480], [-EDGE, 480]]), pal.mid, 235));
    step(() => {
      paintHouse(p, 130, 434, 64, 40, pal);
      paintHouse(p, 232, 436, 44, 30, pal);
    });

    // ghost of the tall man in the sea mist (memory scene)
    step(() => {
      if (pal.ghostOp <= 0.05) return;
      const c = p.color(250); c.setAlpha(255 * pal.ghostOp);
      fillShape([[449, 470], [449, 380], [461, 380], [461, 470]], c, 200, 0.1);
      fillShape(circlePts(455, 370, 8), c, 200, 0.05);
      fillShape([[447, 362], [447, 338], [463, 338], [463, 362]], c, 200, 0.05);
    });

    // flat fog bands (memory and night)
    step(() => {
      if (pal.mistOp <= 0.05) return;
      const c = p.color(255);
      // a blob that crosses x = 0 or x = WORLD_W is painted again one world over, so the repeating plate has no seam
      fillShape(blobPts(160, 392, 200, 12), c, 120 * pal.mistOp, 0.3);
      fillShape(blobPts(160 + WORLD_W, 392, 200, 12), c, 120 * pal.mistOp, 0.3);
      fillShape(blobPts(450, 425, 190, 10), c, 110 * pal.mistOp, 0.3);
      fillShape(blobPts(450 - WORLD_W, 425, 190, 10), c, 110 * pal.mistOp, 0.3);
    });

    // ground (the trees, lamp post and grass are drawn each frame: see AR.drawNear)
    step(() => fillShape(hillPoints(GROUND, 3, [[1, 1, 0]]).concat([[WORLD_W + EDGE, BOTTOM + 10], [-EDGE, BOTTOM + 10]]), pal.ground, 250, 0.02));

    return {
      steps,
      idle,
      finish() {
        brush.load(g);
        g.pop();
        brush.load();
        // Keep a still image, not the WEBGL canvas: p5 copies a canvas to the GPU on every
        // frame it is shown, but an image only once. This keeps page turns smooth.
        const img = g.get();
        g.remove();
        g = null;
        return img;
      },
      abort() {
        if (!g) return;
        const gl = g.drawingContext;
        if (fence) gl.deleteSync(fence);
        fence = null;
        brush.load(g);
        g.pop();
        brush.load();
        g.remove();
        g = null;
      },
    };
  };

  // All steps at once (for callers that can wait).
  AR.paintPlate = function paintPlate(p, id, view) {
    const plate = AR.plateSteps(p, id, view);
    plate.steps.forEach((run) => run());
    return plate.finish();
  };
})();
