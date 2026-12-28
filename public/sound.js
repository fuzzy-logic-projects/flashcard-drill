// Sound effects made with Web Audio (no audio files). Choices, on/off and volume are saved per device.
import React, { useState } from 'react';

const KEY = 'flashdrill_sound';
// A note: [frequency, start s, length s, wave, peak gain, fade-in s]
const arp = (m, gap, len, vol, w = 'triangle', fade = 0.01) => m.map((n, i) => [n, i * gap, len, w, vol, fade]);
// melody (0 = rest), then a held final chord
const seq = (m, gap, len, w, chord) => [
  ...m.flatMap((n, i) => (n ? [[n, i * gap, len, w, w === 'square' ? 0.07 : 0.18, 0.01]] : [])),
  ...chord.map((n) => [n, m.length * gap, 1.5, w === 'square' ? 'triangle' : w, 0.18, 0.01]),
];
const C = [523, 659, 784, 1047];

const EFFECTS = {
  correct: { label: 'Right answer', sounds: {
    'Slow float': arp(C, 0.1, 0.8, 0.07, 'sine', 0.035),
    'Harp flick': arp(C, 0.035, 0.3, 0.18),
    'Soft dream harp': arp(C, 0.06, 0.55, 0.09, 'triangle', 0.035),
  } },
  wrong: { label: 'Wrong answer', sounds: {
    Buzz: [[220, 0, 0.11, 'triangle', 0.18, 0.01], [165, 0.11, 0.17, 'triangle', 0.18, 0.01]],
  } },
  done: { label: 'Session finished', sounds: {
    'Sparkle shower': seq([1047, 1319, 1568, 2093, 1175, 1480, 1760, 2349, 1319, 1568, 2093, 2637, 1568, 2093, 2637, 3136], 0.12, 0.3, 'sine', [1047, 1319, 1568, 2093]),
    'Level up': seq([392, 523, 659, 784, 0, 659, 784, 1047, 0, 784, 1047, 1319], 0.17, 0.22, 'square', C),
    'Grand ta-da': seq([523, 523, 523, 659, 0, 587, 659, 784], 0.22, 0.25, 'triangle', C),
  } },
};

function load() {
  let saved = null, off = false;
  try {
    const raw = localStorage.getItem(KEY);
    off = raw === 'off'; // the old single on/off switch
    saved = JSON.parse(raw);
  } catch (e) {}
  const out = {};
  for (const [id, { sounds }] of Object.entries(EFFECTS)) {
    const s = (saved && saved[id]) || {};
    out[id] = { on: s.on ?? !off, volume: s.volume ?? 100, sound: sounds[s.sound] ? s.sound : Object.keys(sounds)[0] };
  }
  return out;
}

let ctx;
function playNotes(notes, volume) {
  if (!volume) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = ctx || new AC();
    if (ctx.state !== 'running') ctx.resume();
    notes.forEach(([freq, at, len, wave, peak, fade]) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + at;
      osc.type = wave;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime((peak * volume) / 100, t + fade);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + len);
    });
  } catch (e) {} // sound must never break a review
}

export function play(id) {
  const s = load()[id];
  if (s.on) playNotes(EFFECTS[id].sounds[s.sound], s.volume);
}

export function SoundSetting({ colors }) {
  const [prefs, setPrefs] = useState(load);
  const h = React.createElement;
  const box = { borderColor: colors.rule, backgroundColor: colors.card, color: colors.ink };
  const change = (id, patch) => {
    const next = { ...prefs, [id]: { ...prefs[id], ...patch } };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) {}
    setPrefs(next);
  };
  const preview = (id, s = prefs[id]) => playNotes(EFFECTS[id].sounds[s.sound], s.volume);
  const btn = (text, onClick, extra) => h('button', { onClick, className: 'rounded-lg border-2 px-3 py-2 text-sm font-bold', style: box, ...extra }, text);
  return h('div', { className: 'rounded-xl border-2 p-4 flex flex-col gap-4', style: box },
    h('span', { className: 'text-sm font-bold' }, 'Sound effects'),
    Object.entries(EFFECTS).map(([id, { label, sounds }]) => {
      const s = prefs[id], names = Object.keys(sounds);
      return h('div', { key: id, className: 'flex flex-col gap-2' },
        h('div', { className: 'flex items-center justify-between' },
          h('span', { className: 'text-sm font-bold' }, label),
          btn(s.on ? 'On' : 'Off', () => change(id, { on: !s.on }), { 'aria-pressed': s.on, 'aria-label': `${label} sound` })),
        h('div', { className: 'flex gap-2' },
          names.length > 1 && h('select', { value: s.sound, 'aria-label': `${label} choice`, className: 'flex-1 min-w-0 rounded-lg border-2 px-2 py-2 text-sm', style: box,
            onChange: (e) => { change(id, { sound: e.target.value }); preview(id, { ...s, sound: e.target.value }); } },
            names.map((n) => h('option', { key: n, value: n }, n))),
          btn('Play', () => preview(id))),
        h('label', { className: 'flex items-center gap-2 text-sm' }, 'Volume',
          h('input', { type: 'range', min: 0, max: 200, step: 10, value: s.volume, className: 'flex-1 min-w-0',
            onChange: (e) => change(id, { volume: Number(e.target.value) }) }),
          h('span', { className: 'w-12 text-right' }, `${s.volume}%`)));
    }));
}
