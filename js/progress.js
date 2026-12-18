// Streaks and the local top-5 list. Everything is saved in this browser only.
// Days are text like "2026-12-18" (UTC), the same day keys the daily challenge uses.
Dotline.Progress = (function () {
  const S = Dotline.Storage;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const pad = (n) => (n < 10 ? '0' : '') + n;
  const fmt = (y, m, d) => y + '-' + pad(m) + '-' + pad(d);
  function daysIn(y, m) {
    if (m === 2) return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28;
    return [4, 6, 9, 11].indexOf(m) >= 0 ? 30 : 31;
  }

  // "2026-12-18" -> "2026-12-17" (plain arithmetic, so no time-zone surprises)
  function prevDay(day) {
    const [y, m, d] = day.split('-').map(Number);
    if (d > 1) return fmt(y, m, d - 1);
    if (m > 1) return fmt(y, m - 1, daysIn(y, m - 1));
    return fmt(y - 1, 12, 31);
  }

  function formatDay(day) {
    const [y, m, d] = day.split('-').map(Number);
    return d + ' ' + MONTHS[m - 1] + ' ' + y;
  }

  // Call when a daily run starts. Playing on consecutive days grows the streak.
  function recordDaily(day) {
    const last = S.getStreakDay();
    let current = S.getStreak();
    if (last === day) return current;                // already counted today
    current = last && prevDay(day) === last ? current + 1 : 1;
    S.setStreak(current, day);
    if (current > S.getLongest()) S.setLongest(current);
    return current;
  }

  // A streak stays alive if you played today or yesterday; otherwise it has ended.
  function getStreakInfo(today) {
    const last = S.getStreakDay();
    const alive = last === today || (!!last && last === prevDay(today));
    return {
      current: alive ? S.getStreak() : 0,
      longest: Math.max(S.getLongest(), alive ? S.getStreak() : 0),
      playedToday: last === today
    };
  }

  // Adds a finished run to the top 5. Returns its rank (0 = best) or -1 if it didn't make it.
  function addRun(run) {
    if (run.score <= 0) return -1;
    const list = S.getTop();
    let i = list.findIndex((r) => run.score > r.s);   // ties keep the older run first
    if (i < 0) i = list.length;
    if (i >= 5) return -1;
    list.splice(i, 0, { s: run.score, m: run.mode, d: run.day });
    S.setTop(list.slice(0, 5));
    return i;
  }

  return { prevDay, formatDay, recordDaily, getStreakInfo, addRun, getTop: () => S.getTop() };
})();
