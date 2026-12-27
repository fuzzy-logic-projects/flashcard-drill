// [2026-12-28] Settings: delete one whole set (Notes, Writing cards or Long Answer cards) from a deck.
import React, { useState } from 'react';
const h = React.createElement;
export function DeleteSets({ decks, cards, notes, colors: C, onDelete }) {
  const [deckId, setDeckId] = useState('');
  const [asking, setAsking] = useState(null);
  const [done, setDone] = useState('');
  const deck = decks.find((d) => d.id === deckId);
  const count = (mode) => cards.filter((c) => c.deckId === deckId && c.mode === mode).length;
  const sets = [['notes', 'Notes', notes.filter((n) => n.deckId === deckId).length], ['writing', 'Writing Mode cards', count('writing')], ['long', 'Long Answer cards', count('long')]];
  const box = { borderColor: C.rule, backgroundColor: C.card, color: C.ink };
  const red = { borderColor: C.red, color: C.red };
  return h('div', { className: 'rounded-xl border-2 p-4 flex flex-col gap-2', style: box },
    h('label', { className: 'text-sm font-bold', htmlFor: 'fd-del-deck' }, 'Delete a whole set'),
    h('select', { id: 'fd-del-deck', value: deck ? deckId : '', className: 'rounded-lg border-2 px-2 py-2 text-sm', style: box, onChange: (e) => { setDeckId(e.target.value); setAsking(null); setDone(''); } },
      h('option', { value: '' }, 'Choose a deck'), decks.map((d) => h('option', { key: d.id, value: d.id }, d.category ? `${d.category} / ${d.name}` : d.name))),
    deck ? sets.map(([kind, label, n]) => asking === kind
      ? h('div', { key: kind, className: 'flex flex-col gap-2' },
        h('p', { className: 'text-sm' }, `Delete all ${n} ${label} from “${deck.name}”? This can’t be undone.`),
        h('div', { className: 'flex gap-2' },
          h('button', { className: 'flex-1 rounded-lg border-2 py-2 text-sm font-bold', style: red, onClick: () => { onDelete(deckId, kind); setAsking(null); setDone(`Deleted ${label}. Use Back Up Now to update Drive.`); } }, 'Yes, delete'),
          h('button', { className: 'flex-1 rounded-lg border-2 py-2 text-sm font-bold', style: box, onClick: () => setAsking(null) }, 'Cancel')))
      : h('button', { key: kind, disabled: !n, className: 'rounded-lg border-2 py-2 text-sm font-bold disabled:opacity-50', style: red, onClick: () => { setAsking(kind); setDone(''); } }, `Delete ${label} (${n})`)) : null,
    done ? h('p', { className: 'text-xs', role: 'status' }, done) : null);
}
