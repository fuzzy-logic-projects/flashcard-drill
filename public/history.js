// [2026-12-28] Full review history. It lives on Drive (one file per device per month);
// the browser only keeps a queue of reviews that have not been uploaded yet.
const QUEUE = 'flashdrill_history_queue', DEVICE = 'flashdrill_device_id';
const API = 'https://www.googleapis.com/drive/v3/files';
const readQueue = () => { try { return JSON.parse(localStorage.getItem(QUEUE)) || []; } catch (e) { return []; } };
const writeQueue = (rows) => { localStorage.setItem(QUEUE, JSON.stringify(rows)); };
const device = () => { let id = localStorage.getItem(DEVICE); if (!id) { id = Math.random().toString(36).slice(2, 8); localStorage.setItem(DEVICE, id); } return id; };
// row.u keeps one account's unsent reviews out of another account's Drive.
const mine = (email) => (r) => !r.u || r.u === email;
export const pendingCount = () => readQueue().length;
export function addReview(row) {
  try { writeQueue([...readQueue(), row]); }
  catch (e) { window.alert('Review history could not be saved: browser storage is full.'); }
}
const merge = (...lists) => [...new Map(lists.flat().map((r) => [r.id, r])).values()];
async function call(token, url, options = {}) {
  const res = await fetch(url, { ...options, headers: { Authorization: `Bearer ${token}`, ...options.headers } });
  if (!res.ok) throw new Error('drive-history-failed');
  return res.json();
}
async function listFiles(token) {
  const files = [];
  let page = '';
  do {
    const data = await call(token, `${API}?spaces=appDataFolder&pageSize=1000&fields=nextPageToken,files(id,name)&q=${encodeURIComponent("name contains 'history-'")}${page && `&pageToken=${page}`}`);
    files.push(...(data.files || []));
    page = data.nextPageToken || '';
  } while (page);
  return files;
}
async function upload(token, name, id, rows) {
  const meta = id ? { name } : { name, parents: ['appDataFolder'] };
  const body = `--fdh\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--fdh\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(rows)}\r\n--fdh--`;
  await call(token, `https://www.googleapis.com/upload/drive/v3/files${id ? `/${id}` : ''}?uploadType=multipart`, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=fdh' }, body });
}
let running = null;
export function syncHistory(getToken, email) {
  if (running) return running;
  running = (async () => {
    const waiting = readQueue().filter(mine(email));
    if (!waiting.length) return true;
    const token = await getToken();
    if (!token) return false;
    const files = await listFiles(token);
    const months = {};
    waiting.forEach((r) => { const m = new Date(r.t).toISOString().slice(0, 7); (months[m] || (months[m] = [])).push(r); });
    for (const [month, rows] of Object.entries(months)) {
      const name = `history-${device()}-${month}.json`;
      const file = files.find((f) => f.name === name);
      const old = file ? await call(token, `${API}/${file.id}?alt=media`) : [];
      await upload(token, name, file && file.id, merge(old, rows.map(({ u, ...r }) => r)));
      const sent = new Set(rows.map((r) => r.id));
      writeQueue(readQueue().filter((r) => !sent.has(r.id)));
    }
    return true;
  })().catch(() => false).finally(() => { running = null; });
  return running;
}
// complete = false means only the waiting reviews could be read.
export async function loadHistory(getToken, email) {
  const local = () => readQueue().filter(mine(email));
  const before = local();
  try {
    const token = email !== null && await getToken();
    if (!token) return { rows: local(), complete: false };
    const lists = [];
    for (const f of await listFiles(token)) lists.push(await call(token, `${API}/${f.id}?alt=media`));
    return { rows: merge(...lists, before, local()).sort((a, b) => a.t - b.t), complete: true };
  } catch (e) { return { rows: local(), complete: false }; }
}
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function downloadCsv(rows, name) {
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const two = (n) => String(n).padStart(2, '0');
  const head = ['date', 'time', 'weekday', 'deck', 'mode', 'phase', 'card_id', 'question', 'question_words', 'result', 'missed', 'seconds', 'tries', 'hint_opened', 'wrong_answer', 'position_in_session', 'typed_answer_words', 'level_before', 'level_after', 'ai_score_percent'];
  const lines = rows.map((r) => { const d = new Date(r.t); return [`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, `${two(d.getHours())}:${two(d.getMinutes())}`, WEEK[d.getDay()], r.deck, r.mode, r.phase, r.cardId, r.q, r.q && r.q.trim().split(/\s+/).length, r.result, r.missed, r.sec, r.tries, r.hint, r.wrong, r.pos, r.words, r.from, r.to, r.score]; });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...lines].map((l) => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  a.download = `${name.replace(/[^\w-]+/g, '_')}-reviews.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function reviewRow(card, deck, result, levelAfter, info = {}) {
  const t = Date.now(), round = typeof info.sec === 'number' ? Math.round(info.sec * 10) / 10 : null;
  return { id: `${card.id}-${t}`, t, deckId: card.deckId, deck, cardId: card.id, mode: card.mode || 'mcq', phase: card.phase || '', q: card.question, result, missed: result === 'incorrect' || result === 'poor' ? 1 : 0, sec: round, from: (card.sr && card.sr.level) || 1, to: levelAfter, score: info.score ?? null, hint: info.hint ? 1 : 0, wrong: info.wrong || '', tries: info.tries || 1, pos: info.pos || null, words: info.words ?? null, u: info.u || '' };
}
