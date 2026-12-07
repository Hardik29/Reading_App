// Bedtime: the whole screen dims and warms, and motion slows. It turns on by itself from 9 pm
// to 6 am. Flipping the switch overrides that until the next 9 pm or 6 am.
// Uses: AR.settings, AR.save, AR.dateKey, AR.$, AR.root, Stage.setBedtime.
// Adds: AR.bedtime = { apply(), periodKey() }.
window.AR = window.AR || {};
(() => {
  const NIGHT_FROM = 21, NIGHT_TO = 6;
  const isNight = (d) => d.getHours() >= NIGHT_FROM || d.getHours() < NIGHT_TO;

  function periodKey() {   // "night 2026-12-07" lasts from 9 pm on the 7th to 6 am on the 8th
    const d = new Date();
    if (!isNight(d)) return "day " + AR.dateKey(d);
    if (d.getHours() < NIGHT_TO) d.setDate(d.getDate() - 1);
    return "night " + AR.dateKey(d);
  }

  function apply() {
    const choice = AR.settings.bedtime;
    const on = choice && choice.period === periodKey() ? choice.on : isNight(new Date());
    AR.root.dataset.bedtime = on ? "on" : "off";
    AR.$("bedToggle").checked = on;
    window.Stage.setBedtime(on);
  }

  AR.$("bedToggle").addEventListener("change", (e) => {
    AR.settings.bedtime = { on: e.target.checked, period: periodKey() };
    AR.save();
    apply();
  });
  setInterval(apply, 60000);   // so it turns on at 9 pm while someone is reading

  AR.bedtime = { apply, periodKey };
})();
