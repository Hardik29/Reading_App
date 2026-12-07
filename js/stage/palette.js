// Scene colours for the stage. Reads them from css/scenes.css (the [data-scene=...] rules)
// through a hidden .scene-probe element, so the palette lives in one place.
// Uses: nothing.
// Adds: AR.paletteFor(sceneId) -> colour object (cached).
window.AR = window.AR || {};
(() => {
  const probe = document.createElement("div");
  probe.className = "scene-probe";
  probe.hidden = true;
  document.body.appendChild(probe);

  const paletteCache = {};
  AR.paletteFor = function paletteFor(scene) {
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
  };
})();
