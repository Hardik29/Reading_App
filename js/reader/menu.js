// The Aa menu: font size, dark page, Living Pages.
// Uses: AR.settings, AR.save, AR.openReader, AR.$, AR.root, Stage.setAmbient.
// Adds: AR.menu = { setFontSize(px), setDark(on), setAmbient(on) }.
window.AR = window.AR || {};
(() => {
  const $ = AR.$;
  const pageEl = $("page"), fontBtn = $("fontBtn"), fontMenu = $("fontMenu");
  const settings = AR.settings;

  fontBtn.addEventListener("click", () => {
    fontMenu.hidden = !fontMenu.hidden;
    fontBtn.setAttribute("aria-expanded", String(!fontMenu.hidden));
  });

  function setFontSize(px) {
    settings.fontSize = px;
    if (px) AR.root.style.setProperty("--fs", px + "px"); else AR.root.style.removeProperty("--fs");
    $("sizeLabel").textContent = Math.round(parseFloat(getComputedStyle(pageEl).fontSize)) + "px";
  }
  const currentSize = () => parseFloat(getComputedStyle(pageEl).fontSize);
  $("smaller").addEventListener("click", () => { setFontSize(Math.max(15, currentSize() - 1)); AR.save(); AR.openReader(); fontMenu.hidden = false; });
  $("bigger").addEventListener("click", () => { setFontSize(Math.min(26, currentSize() + 1)); AR.save(); AR.openReader(); fontMenu.hidden = false; });

  function setDark(on) {
    settings.dark = on;
    AR.root.dataset.theme = on ? "dark" : "light";
    $("darkToggle").checked = on;
  }
  $("darkToggle").addEventListener("change", (e) => { setDark(e.target.checked); AR.save(); });

  // Living Pages off = a plain book, the scene folds away
  function setAmbient(on) {
    settings.ambient = on;
    document.body.classList.toggle("classic", !on);
    $("ambToggle").checked = on;
    window.Stage.setAmbient(on);
  }
  $("ambToggle").addEventListener("change", (e) => {
    setAmbient(e.target.checked); AR.save(); AR.openReader(); fontMenu.hidden = false;
  });

  AR.menu = { setFontSize, setDark, setAmbient };
})();
