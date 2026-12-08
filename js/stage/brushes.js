// Small p5.brush helpers and shape point lists shared by the plates and the figures.
// Uses: the global `brush` (p5.brush).
// Adds: AR.WORLD (world sizes; PW and PAN_MAX = the wider plate and how far the backdrop may pan), AR.TURN_MS (one page turn), and AR.paint = { fillShape, washShape, strokeLine, circlePts, blobPts, hillPoints }.
window.AR = window.AR || {};
(() => {
  // World units: the stage is WORLD_W across; GROUND is the ground line, BOTTOM the lowest y shown.
  const WORLD = { W: 600, GROUND: 470, BOTTOM: 560, STEP: 150, EDGE: 200, FAR: 0.3, PW: 900, PAN_MAX: 300 };   // PW: a painted plate is 1.5 worlds wide; the backdrop pans inside it, up to PAN_MAX
  AR.WORLD = WORLD;
  AR.TURN_MS = 650;   // one page turn: the flip, the walk and the scene fade all take this long (times 1.6 at bedtime)

  function hillPoints(baseY, amp, waves) {
    const pts = [];
    // drawn well past both edges of the (wide) plate
    for (let x = -WORLD.EDGE; x <= WORLD.PW + WORLD.EDGE; x += 12) {
      let y = baseY;
      for (const [f, a, ph] of waves) y -= amp * a * Math.sin((2 * Math.PI * f * x) / WORLD.W + ph);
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

  AR.paint = { fillShape, washShape, strokeLine, circlePts, blobPts, hillPoints };
})();
