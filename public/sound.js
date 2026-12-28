// Sound effects made with Web Audio (no audio files). On/off is saved per device.
import React, { useState } from 'react';

const KEY = 'flashdrill_sound';
let ctx;
const isOn = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } };

// [frequency Hz, start s, length s]
const SOUNDS = {
  correct: [[660, 0, 0.09], [990, 0.08, 0.14]],
  wrong: [[220, 0, 0.11], [165, 0.11, 0.17]],
  done: [[523, 0, 0.12], [659, 0.11, 0.12], [784, 0.22, 0.12], [1047, 0.33, 0.3]],
};

export function play(name) {
  if (!isOn()) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = ctx || new AC();
    if (ctx.state !== 'running') ctx.resume();
    SOUNDS[name].forEach(([freq, at, len]) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + at;
      osc.type = name === 'wrong' ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + len);
    });
  } catch (e) {} // sound must never break a review
}

export function SoundSetting({ colors }) {
  const [on, setOn] = useState(isOn);
  const toggle = () => {
    try { localStorage.setItem(KEY, on ? 'off' : 'on'); } catch (e) {}
    setOn(!on);
    if (!on) setTimeout(() => play('correct'), 0);
  };
  return React.createElement('div', { className: 'rounded-xl border-2 p-4 flex items-center justify-between', style: { borderColor: colors.rule, backgroundColor: colors.card, color: colors.ink } },
    React.createElement('span', { className: 'text-sm font-bold' }, 'Sound effects'),
    React.createElement('button', { onClick: toggle, 'aria-pressed': on, className: 'rounded-lg border-2 px-4 py-2 text-sm font-bold', style: { borderColor: colors.rule } }, on ? 'On' : 'Off'));
}
