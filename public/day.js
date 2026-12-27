// [2026-12-27] The study "day" starts at a chosen hour, in device local time (default 4 AM).
import React, { useState } from 'react';
const KEY = 'flashdrill_day_start';
// [2026-12-27] Saved as { h: hour, at: time of choice }, so Google Drive sync can keep the newest choice.
export function getDayStart() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (typeof v === 'number') return { h: v, at: 1 };
    if (v && v.h >= 0 && v.h < 24) return v;
  } catch (e) {}
  return { h: 4, at: 0 };
}
const save = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} };
export function applyDayStart(remote) { if (remote && remote.h >= 0 && remote.h < 24 && remote.at > getDayStart().at) save(remote); }
const startHour = () => getDayStart().h;
export function dayStr(add = 0) {
  const d = new Date();
  d.setHours(d.getHours() - startHour());
  d.setDate(d.getDate() + add);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}
// Today's work in a list of cards: done / total.
export function progress(list) {
  const t = dayStr();
  const set = list.filter((c) => c.sr && (c.sr.due <= t || c.reviewedDay === t || c.missedDay === t));
  const done = set.filter((c) => c.sr.due > t).length // [2026-12-28] a missed card left unfinished counts too: it is not due again today;
  return { done, total: set.length, part: set.length ? done / set.length : 1 };
}
// One solid colour that moves from `a` to `b` as part goes 0 -> 1.
export const blend = (a, b, part) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - part) + parseInt(b.slice(i, i + 2), 16) * part).toString(16).padStart(2, '0')).join('');
export function DayStart({ colors, onChange }) {
  const [, redraw] = useState(0);
  const h = startHour();
  const style = { borderColor: colors.rule, backgroundColor: colors.card, color: colors.ink };
  return React.createElement('label', { className: 'rounded-xl border-2 px-4 py-3 flex items-center justify-between gap-3 font-bold text-sm', style }, 'New day starts at',
    React.createElement('select', { value: h, className: 'rounded-lg border-2 px-2 py-1', style, onChange: (e) => { save({ h: Number(e.target.value), at: Date.now() }); redraw((n) => n + 1); if (onChange) onChange(); } },
      Array.from({ length: 24 }, (_, i) => React.createElement('option', { key: i, value: i }, `${i % 12 || 12}:00 ${i < 12 ? 'AM' : 'PM'}`))));
}
