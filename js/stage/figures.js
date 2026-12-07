// Things brushed every frame: near trees/lamp/grass, Father Brown, birds and leaves.
// Uses: AR.WORLD, AR.paint.
// Adds: AR.drawNear(p, pal, view), AR.drawHero(p, pal, pose),
//   AR.particles = { spawn(kind, now, view), draw(p, pal, now, slow), clear(), count() }.
//   view = { scale, top, offset } (offset = how far the world has scrolled); pose = { swing, bob, facing }.
window.AR = window.AR || {};
(() => {
  const { W: WORLD_W, GROUND, BOTTOM } = AR.WORLD;
  const { washShape, strokeLine, circlePts, blobPts } = AR.paint;

  function paintTree(p, x, c, op) {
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

  // The painted backdrop stays still (it is far away); the trees, lamp post and grass
  // are close, so they move with him. Each repeats every WORLD_W units.
  AR.drawNear = function drawNear(p, pal, view) {
    const at = (x0) => {
      const x = (((x0 - view.offset) % WORLD_W) + WORLD_W) % WORLD_W;
      return x > WORLD_W - 60 ? [x, x - WORLD_W] : x < 60 ? [x, x + WORLD_W] : [x];
    };
    for (let gx = 8; gx < WORLD_W; gx += 34) {
      p.randomSeed(gx);
      for (const x of at(gx)) strokeLine("HB", pal.grass, 1, x, GROUND + 4, x + 3, GROUND - 6 - (gx % 9));
    }
    for (const tx of [95, 505]) {
      p.randomSeed(tx);
      for (const x of at(tx)) paintTree(p, x, pal.tree, pal.treeOp);
    }
    p.randomSeed(400);
    for (const x of at(400)) {
      strokeLine("charcoal", pal.lamp, 1.6, x, GROUND, x, GROUND - 100);
      strokeLine("2B", pal.lamp, 1.4, x - 7, GROUND - 100, x + 7, GROUND - 100);
      if (pal.lampOp > 0.05) washShape(circlePts(x, GROUND - 106, 5), "#ffd98a");
    }
  };

  // Father Brown, brushed every frame with a fixed seed.
  AR.drawHero = function drawHero(p, pal, pose) {
    const { swing, bob, facing } = pose;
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
  };

  // ---------- birds and leaves ----------
  const list = [];

  function spawn(kind, now, view) {
    if (kind === "bird") {
      list.push({ kind, born: now, life: 16000, x: -40, y: 330 + Math.random() * 60, seed: Math.random() * 1000 });
    } else {
      list.push({ kind, born: now, life: 7000 + Math.random() * 3000, x: -10,
        y: view.top + (BOTTOM - view.top) * (0.35 + Math.random() * 0.4), spin: Math.random() * 6, seed: Math.random() * 1000 });
    }
  }

  function draw(p, pal, now, slow) {
    for (let i = list.length - 1; i >= 0; i--) {
      const q = list[i];
      const t = (now - q.born) / q.life;
      if (t >= 1) { list.splice(i, 1); continue; }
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

  AR.particles = {
    spawn, draw,
    clear() { list.length = 0; },
    count() { return list.length; },
  };
})();
