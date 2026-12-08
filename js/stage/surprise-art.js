// F6 surprise drawings, brushed every frame while one is alive. Every stroke stays below the text
// (y >= view.textBottom, in world units), uses palette colours and p5.brush only. No boxes, blur or glow.
// Uses: AR.WORLD, AR.paint.
// Adds: AR.surpriseArt = { LIFE (ms per kind), draw(p, pal, kind, t, view) }, t = 0..1 over the life.
window.AR = window.AR || {};
(() => {
  const { W: WORLD_W, GROUND } = AR.WORLD;
  const { washShape, strokeLine, circlePts, blobPts } = AR.paint;
  const LIFE = { fox: 6000, lamp: 2500, flock: 9000, star: 1800, moth: 4000, wisp: 4500 };

  // a stroke or shape point is never higher than the text bottom
  const low = (view, y) => Math.max(y, view.textBottom + 4);

  // a small V of birds crossing the strip, wings flapping
  function flock(p, pal, t, view) {
    const x0 = -60 + t * (WORLD_W + 160);
    const base = low(view, 380 - t * 25);
    for (let k = 0; k < 7; k++) {
      const side = k % 2 ? 1 : -1, row = Math.ceil(k / 2);
      const bx = x0 - row * 16, by = low(view, base + side * row * 7);
      const flap = Math.sin(t * 110 + k) * 3.5;
      strokeLine("pen", pal.bird, 0.9, bx, by, bx + 5, low(view, by - 3 + flap));
      strokeLine("pen", pal.bird, 0.9, bx + 5, low(view, by - 3 + flap), bx + 10, by);
    }
  }

  // a fox trots along the ground, brush body, ears, tail and four legs
  function fox(p, pal, t, view) {
    const x = -50 + t * (WORLD_W + 100), g = GROUND, ph = t * 90;
    const s = (a) => Math.sin(ph + a) * 4;
    washShape(blobPts(x, g - 1, 12, 2), "rgba(0,0,0,0.18)");
    for (const [dx, a] of [[-9, 0], [-5, 2], [6, 1], [10, 3]]) strokeLine("2B", pal.figure, 1.2, x + dx, low(view, g - 9), x + dx + s(a), g);
    washShape([[x - 12, g - 11], [x - 11, g - 18], [x, g - 20], [x + 11, g - 18], [x + 13, g - 11], [x, g - 8]].map(([a, b]) => [a, low(view, b)]), pal.figure);
    washShape(circlePts(x + 15, low(view, g - 20), 5), pal.figure);
    washShape([[x + 16, g - 24], [x + 18, g - 31], [x + 21, g - 24]].map(([a, b]) => [a, low(view, b)]), pal.figure);
    washShape([[x + 19, g - 22], [x + 26, g - 21], [x + 19, g - 18]].map(([a, b]) => [a, low(view, b)]), pal.figure);
    strokeLine("charcoal", pal.figure, 3, x - 12, low(view, g - 14), x - 26, low(view, g - 17 + Math.sin(ph) * 2));
  }

  // the lamp head goes out and comes back a few times: a lamp-coloured spot hides the flame, then the flame returns
  function lamp(p, pal, t, view) {
    const x = (((400 - view.offset) % WORLD_W) + WORLD_W) % WORLD_W, y = GROUND - 106;
    if (y < view.textBottom + 8) return;
    const on = t < 0.15 || (t > 0.3 && t < 0.4) || (t > 0.55 && t < 0.62) || t > 0.8;
    if (on) washShape(circlePts(x, y, 8), "#ffd98a");
    else washShape(circlePts(x, y, 7), pal.lamp);
  }

  // a shooting star: a bright head and a short brushed tail, falling to the left
  function star(p, pal, t, view) {
    const x = 520 - t * 260, y = low(view, view.textBottom + 12 + t * 70);
    const tx = x + 80, ty = low(view, y - 32);
    strokeLine("2B", pal.disc, 2.4, tx, ty, x, y);
    strokeLine("HB", pal.disc, 1.4, tx + 14, low(view, ty - 6), x + 10, low(view, y - 3));
    washShape(circlePts(x, y, 4), pal.disc);
  }

  // a moth circles in the room, a looping brushed flight with a flutter
  function moth(p, pal, t, view) {
    const cx = 120 + t * 160, cy = low(view, view.textBottom + 50 + Math.sin(t * 5) * 14);
    const x = cx + Math.sin(t * 26) * 22, y = low(view, cy + Math.sin(t * 39) * 12);
    const f = Math.abs(Math.sin(t * 90));   // wing beat: 0 closed, 1 open
    const w = 6 + 14 * f, h = 14 - 6 * f;
    for (const d of [-1, 1]) {
      // upper wing (big) and lower wing (small), dark so it reads on the pale room
      washShape([[x, y], [x + d * w, low(view, y - h)], [x + d * (w + 4), low(view, y - h * 0.2)], [x + d * w * 0.6, low(view, y + 3)]], pal.figure);
      washShape([[x, y + 1], [x + d * w * 0.7, low(view, y + 3)], [x + d * w * 0.5, low(view, y + 10)], [x, low(view, y + 6)]], pal.bird);
    }
    strokeLine("2B", pal.figure, 2.2, x, low(view, y - 5), x, low(view, y + 9));
    strokeLine("pen", pal.figure, 0.9, x, low(view, y - 5), x - 5, low(view, y - 12));
    strokeLine("pen", pal.figure, 0.9, x, low(view, y - 5), x + 5, low(view, y - 12));
  }

  // a slow curl of mist rises and thins away, for the remembering scene
  function wisp(p, pal, t, view) {
    const x0 = 200 + Math.sin(t * 3) * 30, y0 = low(view, view.textBottom + 90 - t * 30);
    let px = x0, py = y0;
    for (let k = 1; k <= 6; k++) {
      const nx = x0 + Math.sin(t * 4 + k * 0.9) * (10 + k * 4), ny = low(view, y0 - k * 9);
      strokeLine("charcoal", pal.disc, Math.max(0.9, 3.6 - k * 0.4) * Math.sin(Math.PI * t), px, py, nx, ny);
      px = nx; py = ny;
    }
  }

  const DRAW = { flock, fox, lamp, star, moth, wisp };

  function draw(p, pal, kind, t, view) {
    p.randomSeed(23);
    DRAW[kind](p, pal, t, view);
  }

  AR.surpriseArt = { LIFE, draw };
})();
