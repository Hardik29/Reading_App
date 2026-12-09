// Paints one scene's still backdrop (sky, sun, clouds, hills, sea, houses, ground) into an image.
// Uses: AR.WORLD, AR.paint, AR.paletteFor, the global `brush`.
// I-002: the sky between the page text and the far hills carries scene art: a pale far ridge, cloud banks, flocks by
//       day, a moon with a halo and a star field at night. Only scene palette colours; the part behind the text stays very light.
// I-002 fix 2: on a tall phone the stage shows the world larger (see js/stage/stage.js), so the landscape starts just
//       below the text. Then the plate holds only the part in view (from view.left), the far ridge is always painted,
//       the sea gets more shimmer, a night sky gets a moon rising behind a dark,
//       moonlit ridge. The sky behind the text is kept plain and light: its gradient
//       runs down the whole screen and no cloud wash sits behind the text.
// Adds: AR.plateSteps(p, sceneId, view) -> { steps, idle, finish, abort }.
//       view = { scale, top, left, offset }. Painting in steps lets the stage paint between frames.
//       All plates are painted on ONE shared WEBGL canvas, so paint one plate at a time (finish or abort it first).
window.AR = window.AR || {};
(() => {
  const { W, PW, PAN_MAX, GROUND, BOTTOM, EDGE } = AR.WORLD;   // PW: the plate is 1.5 worlds wide (the backdrop pans inside it)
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

  // One WEBGL canvas for every plate, made again only when the size changes. A new WEBGL canvas
  // has to build all of p5.brush's shaders again: in software GL that is about 1.5 s of GPU work
  // that holds up the page (B-006), and many short-lived canvases can crash the tab.
  let shared = null;
  let fence = null;   // the GPU signals this when it has finished the last step
  function canvasFor(p, scale) {
    const w = Math.ceil(p.width + PAN_MAX * scale) + 2;   // the screen plus the furthest pan (and 2 px, so no blank column at the edge)
    if (shared && shared.width === w && shared.height === p.height) return shared;
    if (shared) shared.remove();
    shared = p.createGraphics(w, p.height, p.WEBGL);
    shared.pixelDensity(p.pixelDensity());
    fence = null;
    return shared;
  }

  // A plate painted as a list of small steps. Run every step in order, then call finish().
  // Each step loads brush onto the plate and puts it back, so the main canvas can draw in between.
  // p5.brush shares p5's random generator, and every frame of the main canvas reseeds it. So each
  // step seeds it again itself (seed of the scene + step number): the picture is the same
  // however the steps are spaced.
  AR.plateSteps = function plateSteps(p, id, view) {
    const { scale, top, left } = view;
    const base = p.width / W, risen = scale > base + 1e-9;   // risen: the world is shown larger (tall phone)
    const pal = AR.paletteFor(id);
    let g = null;
    const seed = id.length * 97 + 13;
    const steps = [];

    // After a step, ask the GPU to signal when it is done with it. idle() says if it is, without
    // waiting, so the stage never blocks the page on a slow GPU. (No fence support: always idle.)
    function markGpu() {
      const gl = g.drawingContext;
      if (fence) gl.deleteSync(fence);
      if (!gl.fenceSync) return;
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    }
    function idle() {
      if (!fence || !shared) return true;
      const gl = shared.drawingContext;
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
      g = canvasFor(p, scale);
      brush.load(g);
      g.background(pal.skyBottom);
      g.push();
      g.translate(-g.width / 2, -g.height / 2);
      brush.load();
    });

    // sky: a smooth painted gradient (flat bands, top to the horizon). When risen, the sky is only the strip
    // behind the text, so the gradient runs down the whole screen: the text keeps the light top of the sky.
    const horizonPx = risen ? p.height : (372 - top) * scale;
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
      g.translate(-left, -top);
    });

    // stars (night scenes)
    step(() => {
      if (pal.starOp <= 0.05) return;
      g.noStroke();
      for (let i = 0; i < 70; i++) {
        const sx = (i * 137) % PW, sy = 300 - ((i * 89) % (300 - top));
        g.fill(255, 255 * pal.starOp * (0.4 + (i % 3) * 0.3));
        g.circle(sx, sy, 1.2 + (i % 3) * 0.6);
      }
    });

    // sun or moon
    step(() => fillShape(circlePts(pal.discX, pal.discY, 62), pal.disc, 235, 0.04));

    // The empty sky under the text (from half the screen down to the far hills), in world units
    const gapTop = top + 0.52 * p.height / scale, gapBottom = 300, gap = gapBottom - gapTop;
    const skyc = p.color(pal.skyTop);
    const night = (p.red(skyc) + p.green(skyc) + p.blue(skyc)) / 3 < 110;

    // clouds: soft washes spread up the sky (fainter where the page text sits)
    step(() => {
      const cloudSpots = [[90, 250, 0.9], [420, 210, 0.7], [230, 80, 0.8], [500, -60, 1],
                          [70, -190, 0.7], [330, -320, 0.9], [520, -450, 0.8], [150, -570, 1]];
      const cc = p.color(pal.cloud);
      for (const [x, y, s] of cloudSpots) {
        if (y < top - 40 || (risen && y < 250)) continue;   // risen: nothing behind the text
        fillShape(blobPts(x * 1.5, y, 70 * s, 22 * s), cc, (y < gapTop ? 50 : 150) * pal.cloudOp, 0.25);
      }
    });

    // risen, at night: a moon rising behind the far ridge (the ridge, painted next, hides its lower part).
    // Its top stays below the text.
    const MOON_X = 420;
    step(() => {
      if (!risen || !night) return;
      fillShape(circlePts(MOON_X, 268, 22), p.color(255), 60, 0.1);
      fillShape(circlePts(MOON_X, 268, 17), p.color(255), 225, 0.1);
    });

    // a further, higher ridge of distant headland, very pale, behind the far hills (the top of the landscape when risen)
    step(() => {
      if (gap < 60 && !risen) return;
      const crest = hillPoints(gapBottom - 34, 20, [[1, 0.6, 0.9], [4, 0.4, 2.2]]);
      if (!(risen && night)) { fillShape(crest.concat([[PW + EDGE, 400], [-EDGE, 400]]), pal.far, night ? 200 : 175, 0.1); return; }
      // risen night: a dark headland (sea colour) against the lighter low sky, its crest caught by the moon
      fillShape(crest.concat([[PW + EDGE, 400], [-EDGE, 400]]), pal.sea, 220, 0.1);
      for (let i = 0; i + 3 < crest.length; i += 3) {
        const [x1, y1] = crest[i], [x2, y2] = crest[i + 3];
        strokeLine("2H", pal.shimmer, 1, x1, y1 + 1, x2, y2 + 1);
      }
    });

    // fuller painted cloud banks: long bands, each with a few puffs stacked on top
    step(() => {
      if (gap < 60) return;
      const cc = p.color(pal.cloud), op = Math.max(0.5, pal.cloudOp);
      const bands = [[180, 0.08, 230, 10, 80], [660, 0.2, 250, 11, 110], [400, 0.36, 220, 11, 140], [850, 0.42, 200, 10, 140],
                     [140, 0.52, 210, 11, 160], [720, 0.66, 220, 11, 170], [430, 0.82, 200, 10, 175], [60, 0.9, 170, 8, 150]];
      for (const [x, f, rx, ry, a] of bands) {
        const y = gapTop + gap * f;
        fillShape(blobPts(x, y, rx, ry), cc, a * op, 0.3);
        fillShape(blobPts(x - rx * 0.3, y - ry * 1.1, rx * 0.4, ry * 1.2), cc, a * 0.8 * op, 0.3);
        fillShape(blobPts(x + rx * 0.25, y - ry * 0.9, rx * 0.3, ry), cc, a * 0.7 * op, 0.3);
      }
    });

    // far birds in small flocks (day)
    step(() => {
      if (gap < 60 || night) return;
      const flocks = [[200, 0.18, 4], [560, 0.3, 5], [820, 0.42, 3], [330, 0.55, 5], [700, 0.7, 4], [450, 0.85, 3]];
      for (const [x, f, n] of flocks) {
        for (let i = 0; i < n; i++) {
          const bx = x + i * 17 + (i % 2) * 6, by = gapTop + gap * f + ((i * 7) % 11) - 5;
          strokeLine("2H", pal.bird, 1, bx - 5, by - 3, bx, by);
          strokeLine("2H", pal.bird, 1, bx, by, bx + 5, by - 3);
        }
      }
    });

    // a moon with a pale painted halo, and a field of stars (night)
    step(() => {
      if (gap < 60 || !night) return;
      const my = gapTop + gap * 0.3;
      fillShape(circlePts(450, my, 40), p.color(255), 38, 0.1);
      fillShape(circlePts(450, my, 26), p.color(255), 70, 0.1);
      fillShape(circlePts(450, my, 17), p.color(255), 225, 0.1);
      g.noStroke();
      for (let i = 0; i < 130; i++) {
        g.fill(255, 170 + (i % 3) * 40);
        g.circle((i * 211) % PW, gapTop + ((i * 97) % Math.round(gap)), 1.5 + (i % 3) * 0.6);
      }
    });

    // a few brighter stars with small crossed rays (night)
    step(() => {
      if (gap < 60 || !night) return;
      for (let i = 0; i < 11; i++) {
        const sx = 40 + i * 80 + (i % 3) * 20, sy = gapTop + gap * (0.1 + ((i * 37) % 80) / 100), r = 4 + (i % 2);
        strokeLine("2H", p.color(255), 1, sx - r, sy, sx + r, sy);
        strokeLine("2H", p.color(255), 1, sx, sy - r, sx, sy + r);
      }
    });

    // far hills, sea, sea strokes
    step(() => fillShape(hillPoints(345, 46, [[1, 0.7, 0.3], [3, 0.3, 1.4]]).concat([[PW + EDGE, 400], [-EDGE, 400]]), pal.far, 220));
    step(() => fillShape([[-EDGE, 372], [PW + EDGE, 372], [PW + EDGE, 455], [-EDGE, 455]], pal.sea, 235, 0.03));
    step(() => {
      const n = risen ? 30 : 9;   // when risen the sea is bigger on screen: more strokes
      for (let i = 0; i < n; i++) {
        const y = 381 + (i % 9) * 7, x = (i * 97) % 750 + Math.floor(i / 9) * 41;
        strokeLine("2H", pal.shimmer, 1, x, y, x + 40 + (i * 31) % 70, y + 1);
      }
      if (!risen || !night) return;
      for (let i = 0; i < 8; i++) {   // the moon's path on the sea, below it
        const y = 378 + i * 9, w = 22 - i * 1.5;
        strokeLine("2H", p.color(255), 1, MOON_X - w / 2 + (i % 2) * 4, y, MOON_X + w / 2 + (i % 2) * 4, y);
      }
    });

    // mid hills and houses
    step(() => fillShape(hillPoints(432, 16, [[2, 0.6, 2.1], [5, 0.4, 0.2]]).concat([[PW + EDGE, 480], [-EDGE, 480]]), pal.mid, 235));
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
      fillShape(blobPts(160, 392, 200, 12), c, 120 * pal.mistOp, 0.3);
      fillShape(blobPts(450, 425, 190, 10), c, 110 * pal.mistOp, 0.3);
    });

    // ground (the trees, lamp post and grass are drawn each frame: see AR.drawNear)
    step(() => fillShape(hillPoints(GROUND, 3, [[1, 1, 0]]).concat([[PW + EDGE, BOTTOM + 10], [-EDGE, BOTTOM + 10]]), pal.ground, 250, 0.02));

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
        g = null;   // the shared canvas stays for the next plate
        return img;
      },
      abort() {
        if (!g) return;
        brush.load(g);
        g.pop();
        brush.load();
        g = null;
      },
    };
  };
})();
