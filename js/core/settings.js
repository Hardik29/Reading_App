// Saved settings (only in this browser) and small helpers shared by every file.
// Uses: nothing.
// Adds: AR.settings, AR.save(), AR.dateKey(date), AR.$(id), AR.root.
window.AR = window.AR || {};
(() => {
  const settings = { fontSize: 0, ambient: true, dark: false, word: -1, marks: [], started: false, // word -1 = the cover
    streak: { count: 0, last: "", freezes: 0 }, // last = local date "YYYY-MM-DD" of the last finished scene
    bedtime: null }; // the reader's own bedtime choice: { on, period }, kept until the next 9 pm or 6 am
  try { Object.assign(settings, JSON.parse(localStorage.getItem("ambient-reading") || "{}")); } catch (e) {}

  AR.settings = settings;
  AR.root = document.documentElement;
  AR.$ = (id) => document.getElementById(id);
  AR.save = () => {
    try { localStorage.setItem("ambient-reading", JSON.stringify(settings)); } catch (e) {}
  };
  AR.dateKey = (d) =>
    d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
})();
