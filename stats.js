// [2026-12-28] Review history + stats dashboard (one deck, one mode).
// History lives on the card (card.log = { day: [reviews, misses] }), so it syncs with the card.
import React, { useState, useEffect } from 'react';
import { dayStr } from './day.js';
import { downloadCsv } from './history.js';
const h = React.createElement;
const KEEP_DAYS = 90;
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const GROUPS = {
  'Hour of day': (r) => `${String(new Date(r.t).getHours()).padStart(2, '0')}:00`,
  Weekday: (r) => WEEK[new Date(r.t).getDay()],
  Result: (r) => r.result,
  'Level before review': (r) => `Level ${r.from}`,
  'Hint opened': (r) => (r.hint ? 'Yes' : 'No'),
  'Position in session': (r) => (r.pos ? `${Math.floor((r.pos - 1) / 10) * 10 + 1}-${Math.floor((r.pos - 1) / 10) * 10 + 10}` : 'Unknown'),
};
export function logReview(card, missed) {
  const day = dayStr(), from = dayStr(-KEEP_DAYS);
  const log = Object.fromEntries(Object.entries(card.log || {}).filter(([d]) => d > from));
  const [n, m] = log[day] || [0, 0];
  log[day] = [n + 1, m + (missed ? 1 : 0)];
  return log;
}
const span = (from, n) => Array.from({ length: n }, (_, i) => dayStr(from + i));
const short = (d) => new Date(d + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
export function Stats({ cards, colors: C, MathText, onPractice, name, deckId, mode, history }) {
  const [log, setLog] = useState(null);
  useEffect(() => { let on = true; history().then((x) => on && setLog(x)); return () => { on = false; }; }, []);
  const [by, setBy] = useState('Hour of day');
  const [picked, setPicked] = useState(null);
  const [open, setOpen] = useState(null);
  const total = {};
  cards.forEach((c) => Object.entries(c.log || {}).forEach(([d, [n, m]]) => { const t = total[d] || (total[d] = [0, 0]); t[0] += n; t[1] += m; }));
  const at = (d) => total[d] || [0, 0];
  let streak = 0;
  for (let i = at(dayStr())[0] ? 0 : -1; at(dayStr(i))[0]; i--) streak++;
  const [n30, m30] = span(-29, 30).reduce(([n, m], d) => [n + at(d)[0], m + at(d)[1]], [0, 0]);
  const today = dayStr();
  const past = span(-13, 14).map((d) => ({ d, n: at(d)[0], m: at(d)[1] }));
  const next = span(0, 7).map((d, i) => ({ d, n: cards.filter((c) => c.sr && (i ? c.sr.due === d : c.sr.due <= today)).length, m: 0 }));
  const weak = cards.map((c) => ({ c, m: Object.values(c.log || {}).reduce((s, v) => s + v[1], 0) })).filter((x) => x.m > 0).sort((a, b) => b.m - a.m).slice(0, 10);
  const box = { borderColor: C.rule, backgroundColor: C.card, color: C.ink };
  const panel = (title, ...kids) => h('section', { className: 'rounded-xl border-2 p-3 flex flex-col gap-2', style: box }, h('h3', { className: 'text-sm font-bold' }, title), ...kids);
  const chart = (key, rows, color, say) => {
    const max = Math.max(1, ...rows.map((r) => r.n));
    const sel = rows.find((r) => picked === key + r.d) || rows[key === 'past' ? rows.length - 1 : 0];
    return h(React.Fragment, null,
      h('div', { className: 'flex items-end gap-1 h-24' }, rows.map((r) => h('button', { key: r.d, onClick: () => setPicked(key + r.d), 'aria-label': say(r), 'aria-pressed': r === sel, className: 'flex-1 min-w-0 h-full flex flex-col justify-end' },
        h('span', { className: 'block w-full overflow-hidden flex flex-col justify-end', style: { height: r.n ? `${Math.max(8, (r.n / max) * 100)}%` : 3, backgroundColor: r.n ? color : C.rule, outline: r === sel ? `2px solid ${C.ink}` : 'none' } },
          r.m ? h('span', { className: 'block w-full', style: { height: `${(r.m / r.n) * 100}%`, backgroundColor: C.red } }) : null)))),
      h('p', { className: 'text-xs', 'aria-live': 'polite' }, say(sel)));
  };
  const figure = (value, label) => h('div', { className: 'rounded-xl border-2 p-2 text-center', style: box }, h('div', { className: 'text-2xl font-bold' }, value), h('div', { className: 'text-xs', style: { color: C.inkFaint } }, label));
  const all = log ? log.rows : [];
  const events = all.filter((r) => r.deckId === deckId && r.mode === mode);
  const groups = {};
  events.forEach((r) => { const k = GROUPS[by](r); const g = groups[k] || (groups[k] = { n: 0, m: 0, s: 0, ns: 0 }); g.n++; g.m += r.missed; if (r.sec != null) { g.s += r.sec; g.ns++; } });
  const order = by === 'Weekday' ? WEEK.filter((d) => groups[d]) : Object.keys(groups).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const tr = (cells, tag, key) => h('tr', { key, className: 'border-t-2', style: { borderColor: C.rule } }, cells.map((v, i) => h(tag, { key: i, className: `py-1 ${i ? 'text-right' : 'text-left'}` }, v)));
  const analysis = panel('Break it down',
    h('select', { value: by, 'aria-label': 'Group reviews by', className: 'rounded-lg border-2 px-2 py-1 text-sm', style: box, onChange: (e) => setBy(e.target.value) }, Object.keys(GROUPS).map((k) => h('option', { key: k }, k))),
    events.length ? h('table', { className: 'w-full text-xs' }, h('thead', null, tr([by, 'Reviews', 'Accuracy', 'Avg seconds'], 'th', 'h')),
      h('tbody', null, order.map((k) => { const g = groups[k]; return tr([k, g.n, `${Math.round(((g.n - g.m) / g.n) * 100)}%`, g.ns ? (g.s / g.ns).toFixed(1) : '—'], 'td', k); })))
      : h('p', { className: 'text-xs', style: { color: C.inkFaint } }, log ? 'Do a Review Due to fill this in.' : 'Loading history…'),
    log && !log.complete ? h('p', { className: 'text-xs', role: 'status', style: { color: C.red } }, 'Drive not reachable or not signed in. Showing only reviews still waiting on this device.') : null,
    ...[[`Download CSV: this deck and mode (${events.length} rows)`, events, name], [`Download CSV: everything (${all.length} rows)`, all, 'all-decks']].map(([label, rows, file]) =>
      h('button', { key: file, onClick: () => downloadCsv(rows, file), disabled: !rows.length, className: 'rounded-xl border-2 py-2 text-sm font-bold disabled:opacity-50', style: { borderColor: C.accent, color: C.accent } }, label)));
  return h('div', { className: 'flex flex-col gap-3' },
    h('div', { className: 'grid grid-cols-3 gap-2' }, figure(at(today)[0], 'reviews today'), figure(streak, 'day streak'), figure(n30 ? `${Math.round(((n30 - m30) / n30) * 100)}%` : '—', '30-day accuracy')),
    panel('Last 14 days (red = missed)', chart('past', past, C.accent, (r) => `${short(r.d)}: ${r.n} reviewed, ${r.m} missed`)),
    panel('Due in the next 7 days', chart('next', next, C.mustard, (r) => `${r.d === today ? 'Today, including overdue' : short(r.d)}: ${r.n} due`)),
    analysis,
    panel('Weak spots',
      weak.length ? null : h('p', { className: 'text-xs', style: { color: C.inkFaint } }, 'No misses recorded yet. Cards you miss in Review Due show up here.'),
      weak.map(({ c, m }) => h('button', { key: c.id, onClick: () => setOpen(open === c.id ? null : c.id), 'aria-expanded': open === c.id, className: 'text-left border-t-2 pt-2 flex flex-col gap-1', style: { borderColor: C.rule } },
        h('span', { className: 'flex justify-between gap-2 text-sm' }, h(MathText, { text: c.question, className: 'min-w-0' }), h('b', { className: 'shrink-0', style: { color: C.red } }, `${m}× missed`)),
        open === c.id ? h(MathText, { text: c.correctAnswer, className: 'text-sm font-bold', style: { color: C.green } }) : null)),
      weak.length ? h('button', { onClick: () => onPractice(weak.map((x) => x.c)), className: 'rounded-xl py-2.5 text-sm font-bold', style: { backgroundColor: C.accent, color: C.onAccent } }, 'Practice weak spots') : null),
    h('p', { className: 'text-xs', style: { color: C.inkFaint } }, 'Counts Review Due only. History starts from this update.'));
}
