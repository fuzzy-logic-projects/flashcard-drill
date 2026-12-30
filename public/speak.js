// Read aloud: Gemini voice (clips cached in IndexedDB), device voice as backup.
import React, { useState, useEffect, useRef } from 'react';
import { KEY_NAME } from './gemini.js';
const h = React.createElement;
const PREF = 'flashdrill_voice';
const MODEL = 'gemini-3.8-flash-tts';
const VOICES = { Kore: 'firm', Puck: 'upbeat', Charon: 'informative', Aoede: 'breezy', Zephyr: 'bright', Fenrir: 'excitable', Leda: 'youthful', Orus: 'firm' };
const prefs = () => { const d = { engine: 'ai', voice: 'Kore', speed: 1, device: '' }; try { return { ...d, ...JSON.parse(localStorage.getItem(PREF)) }; } catch (e) { return d; } };

const spoken = (s) => String(s || '')
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1 over $2').replace(/\\sqrt\{([^{}]*)\}/g, 'square root of $1')
    .replace(/\^\{?2\}?/g, ' squared').replace(/\^\{?3\}?/g, ' cubed').replace(/\^\{?([\w-]+)\}?/g, ' to the power $1')
    .replace(/\\times/g, ' times ').replace(/\\div/g, ' divided by ').replace(/\\pm/g, ' plus or minus ').replace(/\\leq?\b/g, ' at most ').replace(/\\geq?\b/g, ' at least ')
    .replace(/\\([a-zA-Z]+)/g, ' $1 ').replace(/<[^>]*>/g, ' ').replace(/[$*#`{}\\]/g, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

const db = () => new Promise((ok, no) => { const r = indexedDB.open('flashdrill_tts', 1); r.onupgradeneeded = () => r.result.createObjectStore('clips'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const clip = async (key, value) => { try { const d = await db(); return await new Promise((ok) => { const s = d.transaction('clips', value ? 'readwrite' : 'readonly').objectStore('clips'); const r = value ? s.put(value, key) : s.get(key); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); }); } catch (e) { return null; } };

function toBlob(b64, mime) {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    if (b64.startsWith('UklGR') || !/L16|pcm/i.test(mime)) return new Blob([bytes], { type: mime || 'audio/wav' });
    const rate = Number((mime.match(/rate=(\d+)/) || [])[1]) || 24000;
    const v = new DataView(new ArrayBuffer(44));
    const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + bytes.length, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, bytes.length, true);
    return new Blob([v.buffer, bytes], { type: 'audio/wav' });
}

async function gemini(text, voice) {
    const id = `${MODEL}|${voice}|${text}`;
    const saved = await clip(id);
    if (saved) return saved;
    const key = localStorage.getItem(KEY_NAME);
    if (!key) throw new Error('No Gemini key saved');
    const call = (voiceConfig) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, signal: AbortSignal.timeout(30000),
        body: JSON.stringify({ contents: [{ parts: [{ text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig } } }),
    });
    let res = await call({ voice });
    if (res.status === 400) res = await call({ prebuiltVoiceConfig: { voiceName: voice } });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(res.status === 429 ? 'Gemini voice limit reached' : (json.error && json.error.message) || `Gemini error ${res.status}`);
    const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
    if (!part) throw new Error('Gemini sent no audio');
    const blob = toBlob(part.inlineData.data, part.inlineData.mimeType);
    await clip(id, blob);
    return blob;
}

let turn = 0, audio = null, stopCurrent = null;
function stop() {
    turn++;
    if (audio) { audio.pause(); URL.revokeObjectURL(audio.src); audio = null; }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    if (stopCurrent) { stopCurrent(); stopCurrent = null; }
}
async function read(raw, set, p = prefs()) {
    stop();
    const mine = turn, text = spoken(raw);
    if (!text) return;
    stopCurrent = () => set('idle', '');
    const done = () => { if (mine === turn) set('idle'); };
    const device = (note) => {
        const s = window.speechSynthesis;
        if (!s) return set('idle', `${note} This browser has no device voice.`.trim());
        const u = new SpeechSynthesisUtterance(text);
        u.voice = s.getVoices().find((v) => v.name === p.device) || null;
        u.rate = p.speed; u.onend = done; u.onerror = done;
        set('playing', note && `${note} Using device voice.`);
        s.speak(u);
    };
    if (p.engine === 'device') { set('idle', ''); return device(''); }
    set('loading', '');
    try {
        const blob = await gemini(text, p.voice);
        if (mine !== turn) return;
        audio = new Audio(URL.createObjectURL(blob));
        audio.playbackRate = p.speed; audio.onended = done;
        set('playing', '');
        await audio.play().catch(() => { if (mine === turn) set('idle', 'Ready. Tap again to play.'); });
    } catch (e) {
        if (mine !== turn) return;
        device(`${e.message}.`);
    }
}

function useReader() {
    const [s, setS] = useState({ state: 'idle', note: '' });
    const own = useRef(false);
    const set = (state, note) => setS((old) => ({ state, note: note === undefined ? old.note : note }));
    useEffect(() => () => { if (own.current) stop(); }, []);
    return { ...s, play: (text, p) => { own.current = true; read(text, set, p); } };
}

// Joins the visible parts of a card into one script, with a pause after each.
export const say = (...parts) => parts.flat().filter(Boolean).map((s) => String(s).trim()).map((s) => (/[.?!:]$/.test(s) ? s : `${s}.`)).join(' ');
export const lettered = (options) => options.map((o, i) => `Option ${String.fromCharCode(65 + i)}: ${o}`);

// Sits in the top right corner; the parent must be `relative` and leave room for it.
export function Speak({ text, color }) {
    const r = useReader();
    const busy = r.state !== 'idle';
    return h('span', { className: 'absolute top-2 right-2 z-10 flex flex-col items-end gap-1' },
        h('button', {
            type: 'button', title: r.note || 'Read aloud', 'aria-label': busy ? 'Stop reading' : 'Read aloud',
            onClick: (e) => { e.stopPropagation(); if (busy) stop(); else r.play(text); },
            className: `w-7 h-7 rounded-full border flex items-center justify-center active:scale-90 ${r.state === 'loading' ? 'animate-pulse' : ''}`,
            style: { color, borderColor: 'currentColor' },
        }, h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
            busy ? h('rect', { x: 6, y: 6, width: 12, height: 12, rx: 1 }) : h('path', { d: 'M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14' }))),
        r.note && h('span', { role: 'status', className: 'text-xs text-right rounded px-1', style: { color, maxWidth: '12rem', backdropFilter: 'blur(8px)' } }, r.note));
}

// Android app only: one daily study notification.
function Reminder({ box }) {
    const [t, setT] = useState(() => window.AndroidApp.getReminder());
    const change = (v) => { setT(v); window.AndroidApp.setReminder(v); };
    return h('label', { className: 'flex flex-col gap-1 text-sm font-bold' }, 'Daily study reminder (clear to turn off)',
        h('input', { type: 'time', value: t, onChange: (e) => change(e.target.value), className: 'rounded-lg border-2 px-2 py-2', style: box }));
}

export function VoiceSetting({ colors }) {
    const [p, setP] = useState(prefs);
    const [list, setList] = useState([]);
    const r = useReader();
    useEffect(() => {
        const s = window.speechSynthesis;
        if (!s) return;
        const load = () => setList(s.getVoices());
        load(); s.addEventListener?.('voiceschanged', load);
        return () => s.removeEventListener?.('voiceschanged', load);
    }, []);
    const box = { borderColor: colors.rule, color: colors.ink, backgroundColor: colors.card };
    const change = (patch) => { const next = { ...p, ...patch }; setP(next); try { localStorage.setItem(PREF, JSON.stringify(next)); } catch (e) { } };
    const pick = (label, value, key, options) => h('label', { className: 'flex flex-col gap-1 text-sm font-bold' }, label,
        h('select', { value, className: 'rounded-lg border-2 px-2 py-2 min-w-0', style: box, onChange: (e) => { stop(); change({ [key]: key === 'speed' ? Number(e.target.value) : e.target.value }); } },
            options.map(([v, t]) => h('option', { key: v, value: v }, t))));
    return h('div', { className: 'rounded-xl border-2 p-4 flex flex-col gap-3', style: box },
        h('span', { className: 'text-sm font-bold' }, 'Read aloud'),
        pick('Read with', p.engine, 'engine', [['ai', 'AI voice'], ['device', 'Device voice']]),
        pick('Gemini voice', p.voice, 'voice', Object.entries(VOICES).map(([v, t]) => [v, `${v} (${t})`])),
        pick('Speed', p.speed, 'speed', [0.8, 1, 1.2, 1.5].map((n) => [n, `${n}x`])),
        pick('Device voice (also the backup)', p.device, 'device', [['', 'Default'], ...list.map((v) => [v.name, `${v.name} (${v.lang})`])]),
        h('button', { type: 'button', className: 'rounded-lg border-2 px-3 py-2 text-sm font-bold', style: box,
            onClick: () => (r.state === 'idle' ? r.play('Hello! This is how I will read your cards.', p) : stop()) },
            r.state === 'loading' ? 'Loading…' : r.state === 'playing' ? 'Stop' : 'Preview'),
        r.note && h('p', { role: 'status', className: 'text-xs' }, r.note),
        window.AndroidApp && h(Reminder, { box }));
}
