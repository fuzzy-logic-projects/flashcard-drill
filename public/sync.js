// [2027-01-01] Keep-style sync: merge local and Drive by id; deletions travel as tombstones.
// dead[id] = time deleted (negative = brought back). st = what this device held after its last sync.
const DEAD = 'sync-deleted.json';
const touched = (r) => r.updatedAt || r.modifiedAt || r.createdAt || 0;
const sig = (v) => { const s = JSON.stringify(v); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) | 0; return s.length + ':' + h; };
const byId = (list) => new Map(list.map((r) => [r.id, r]));
const same = (a, b) => a.length === b.length && sig([...a].sort((x, y) => (x.id > y.id ? 1 : -1))) === sig([...b].sort((x, y) => (x.id > y.id ? 1 : -1)));
function join(local, remote, pick) {
  const out = byId(local);
  remote.forEach((r) => out.set(r.id, out.has(r.id) ? pick(out.get(r.id), r) : r));
  return [...out.values()];
}

export async function syncOnce(io) {
  const st = { ids: [], files: {}, decks: {}, dead: {}, ...(await io.load()) };
  const files = await io.list();
  const changed = (n) => files.has(n) && files.get(n).modifiedTime !== st.files[n]?.mod;
  const fetch = async (n) => (changed(n) ? io.get(files.get(n).id) : null);
  const [rDead, rDecks] = await Promise.all([fetch(DEAD), fetch('decks.json')]);
  const deckIds = new Set([...io.read().decks, ...(rDecks || [])].map((d) => d.id));
  const remote = {};
  await Promise.all([...deckIds].flatMap((id) => ['cards', 'notes'].map(async (k) => {
    const n = `deck-${id}-${k}.json`;
    remote[n] = await fetch(n);
  })));
  if (changed('settings.json')) io.settings(await io.get(files.get('settings.json').id));
  if (io.stopped()) return;

  // No await from here to apply(), so nothing the person just did gets overwritten.
  const local = io.read();
  const now = Date.now();
  const dead = { ...st.dead };
  const mark = (id, t) => { if (Math.abs(t) > Math.abs(dead[id] || 0)) dead[id] = t; };
  Object.entries(rDead || {}).forEach(([id, t]) => mark(id, t));
  local.deletedDecks.forEach((id) => { if (!dead[id]) dead[id] = now; });
  const here = new Set([...local.decks, ...local.cards, ...local.notes].map((r) => r.id));
  const known = new Set(st.ids);
  st.ids.forEach((id) => { if (!here.has(id) && !(dead[id] > 0)) dead[id] = now; });
  // Something deleted earlier has reappeared here (restored from a backup file).
  const revive = (r) => {
    if (known.has(r.id) || !(dead[r.id] > 0) || local.deletedDecks.includes(r.id)) return r;
    if (!r.question && !r.title && r.name) { dead[r.id] = -now; return r; }
    return { ...r, updatedAt: now };
  };
  const alive = (r) => !(dead[r.id] > 0 && dead[r.id] >= touched(r));
  const lDecks = local.decks.map(revive), lCards = local.cards.map(revive), lNotes = local.notes.map(revive);
  const decks = join(lDecks, rDecks || [], (l, r) => (st.decks[l.id] !== JSON.stringify(l) ? l : r))
    .filter((d) => !(dead[d.id] > 0));
  const newer = (l, r) => (touched(r) > touched(l) ? r : l);
  const merge = (list, k) => decks.flatMap((d) => join(list.filter((x) => x.deckId === d.id),
    remote[`deck-${d.id}-${k}.json`] || [], newer).filter(alive));
  const cards = merge(lCards, 'cards'), notes = merge(lNotes, 'notes');

  const apply = io.canApply();
  if (apply && !(same(decks, local.decks) && same(cards, local.cards) && same(notes, local.notes))) io.apply(decks, cards, notes);

  const next = { ...st.files };
  const push = async (name, data, got, isEmpty) => {
    const s = sig(data);
    const exists = files.has(name);
    const differs = got ? sig(got) !== s : !exists || st.files[name]?.sig !== s;
    let mod = files.get(name)?.modifiedTime;
    // Something still to be applied here: keep the old stamp so it is pulled again.
    if (got && !apply) mod = st.files[name]?.mod;
    if (differs && (exists || !isEmpty)) {
      const res = await io.put(name, data);
      if (!got || apply) mod = res.modifiedTime;
    }
    next[name] = { mod, sig: s };
  };
  await Promise.all([
    push(DEAD, dead, rDead, !Object.keys(dead).length),
    push('decks.json', decks, rDecks, !decks.length),
    ...decks.flatMap((d) => [['cards', cards], ['notes', notes]].map(([k, all]) => {
      const n = `deck-${d.id}-${k}.json`;
      const data = all.filter((x) => x.deckId === d.id);
      return push(n, data, remote[n], !data.length);
    })),
    ...[...files.keys()].filter((n) => dead[(/^deck-(.+)-(cards|notes)\.json$/.exec(n) || [])[1]] > 0)
      .map((n) => io.remove(n, files.get(n).id)),
  ]);
  if (changed('settings.json')) next['settings.json'] = { mod: files.get('settings.json').modifiedTime };
  if (io.stopped()) return;
  const held = apply ? { decks, cards, notes } : { decks: lDecks, cards: lCards, notes: lNotes };
  await io.save({
    ids: [...held.decks, ...held.cards, ...held.notes].map((r) => r.id),
    decks: Object.fromEntries(held.decks.map((d) => [d.id, JSON.stringify(d)])),
    files: next, dead,
  });
}
