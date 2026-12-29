// Learn Latest Cards: every newly imported MCQ / Writing card passes through here before it can be due.
// Phase 1: timed reading, then judge each option. Phase 2: flip card. Phase 3 (optional): type the answer.
// Give it a new `key` per card. Nothing here touches levels or history.
import React, { useState, useEffect } from 'react';
import { FlipCard } from './FlipCard.js';
import { play } from './sound.js';

const h = React.createElement;

export function LearnCard({ card, onDone, colors, fontStyle, MathText, shuffle, normalize }) {
    const [options] = useState(() => shuffle([card.correctAnswer, ...(card.distractors || [])]
        .map((text, i) => ({ text, ok: i === 0, why: i === 0 ? card.solution : (card.distractorSolutions || [])[i - 1] }))
        .filter((o) => o.text)));
    const [step, setStep] = useState('read'); // read, ask, options, flip, askWrite, write
    const [left, setLeft] = useState(() => Math.max(2, Math.ceil(0.4 * String(card.question).split(/\s+/).filter(Boolean).length)));
    const [i, setI] = useState(0);
    const [said, setSaid] = useState(null);
    const [flipped, setFlipped] = useState(false);
    const [seen, setSeen] = useState(false);
    const [typed, setTyped] = useState('');
    const [result, setResult] = useState(null); // null, 'right', 'wrong', 'shown'

    useEffect(() => {
        if (step !== 'read') return undefined;
        if (left <= 0) { setStep('ask'); return undefined; }
        const t = setTimeout(() => setLeft(left - 1), 1000);
        return () => clearTimeout(t);
    }, [step, left]);

    const ink = { ...fontStyle, color: colors.ink };
    const text = (value, className, style) => h(MathText, { text: value, className, style: style || ink });
    const box = (borderColor, ...c) => h('div', { className: 'rounded-2xl border-2 px-5 py-6 flex flex-col gap-4 min-w-0 text-center', style: { borderColor, backgroundColor: colors.card } }, ...c);
    const btn = (label, onClick, solid) => h('button', {
        type: 'button', onClick,
        className: 'flex-1 rounded-xl border-2 py-3 px-3 font-bold active:scale-95',
        style: { ...fontStyle, borderColor: colors.accent, backgroundColor: solid ? colors.accent : 'transparent', color: solid ? colors.onAccent : colors.ink },
    }, label);
    const row = (...c) => h('div', { className: 'flex gap-3' }, ...c);
    const label = (s) => h('p', { className: 'text-xs tracking-widest uppercase text-center', style: { ...fontStyle, color: colors.inkFaint } }, s);
    const note = (s) => h('p', { className: 'font-bold text-center', style: ink }, s);
    const wrap = (...c) => h('div', { className: 'flex flex-col gap-4 min-w-0' }, ...c);
    const question = text(card.question, 'text-lg leading-relaxed font-medium block');

    if (step === 'read' || step === 'ask') {
        return wrap(label('Phase 1 of 3 · Read and judge'), box(colors.rule, question),
            step === 'read'
                ? h('p', { className: 'text-center text-sm', style: { ...fontStyle, color: colors.inkFaint } }, `Read the question… ${left}s`)
                : wrap(note('Do you want to see the options?'),
                    row(btn('Not yet', () => setStep('wait')), btn('Yes', () => setStep('options'), true))));
    }
    if (step === 'wait') {
        return wrap(label('Phase 1 of 3 · Think it over'), box(colors.rule, question), row(btn('Show options', () => setStep('options'), true)));
    }
    if (step === 'options') {
        const o = options[i];
        const judge = (yes) => { setSaid(yes); play(yes === o.ok ? 'correct' : 'wrong'); };
        const verdict = said === null ? null
            : said ? (o.ok ? 'Correct! This is the answer.' : 'Incorrect. This is not the answer.')
                : (o.ok ? 'Actually, this IS the answer.' : 'Right, this is not the answer.');
        const tone = said === null ? colors.rule : o.ok ? colors.green : colors.mustard;
        return wrap(label(`Phase 1 of 3 · Option ${i + 1} of ${options.length}`), box(colors.rule, question),
            box(tone, text(o.text, 'text-base block')),
            said === null
                ? wrap(note('Is this the answer?'), row(btn('No', () => judge(false)), btn('Yes', () => judge(true))))
                : wrap(note(verdict),
                    o.why && text(o.why, 'text-sm leading-relaxed block text-center', { ...fontStyle, color: colors.solutionText }),
                    row(btn(i + 1 < options.length ? 'Next option' : 'Go to Phase 2', () => {
                        if (i + 1 < options.length) { setI(i + 1); setSaid(null); } else setStep('flip');
                    }, true))));
    }
    if (step === 'flip') {
        return wrap(label('Phase 2 of 3 · Flip through'),
            h(FlipCard, { card, flipped, onFlip: () => { setFlipped(!flipped); setSeen(true); }, colors, fontStyle, MathText, shuffle }),
            seen && row(btn('Continue', () => setStep('askWrite'), true)));
    }
    if (step === 'askWrite') {
        return wrap(label('Phase 3 of 3 · Optional'), box(colors.rule, question), note('Do you want to practise writing the answer?'),
            row(btn('Skip', onDone), btn('Yes', () => setStep('write'), true)));
    }
    const check = () => {
        if (!typed.trim()) return;
        const ok = normalize(typed) === normalize(card.correctAnswer);
        play(ok ? 'correct' : 'wrong');
        setResult(ok ? 'right' : 'wrong');
    };
    const over = result === 'right' || result === 'shown';
    return wrap(label('Phase 3 of 3 · Write the answer'), box(colors.rule, question),
        h('textarea', {
            value: typed, rows: 3, autoFocus: true, readOnly: over, 'aria-label': 'Your answer',
            onChange: (e) => { setTyped(e.target.value); setResult(null); },
            onKeyDown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); check(); } },
            className: 'w-full rounded-xl border-2 px-4 py-3 focus:outline-none focus:ring-2',
            style: { ...ink, backgroundColor: colors.card, borderColor: result === 'right' ? colors.green : result ? colors.mustard : colors.rule },
        }),
        result === 'wrong' && note('Not quite. Try again or see the answer.'),
        result === 'right' && note('Correct!'),
        over && box(colors.green, text(card.correctAnswer, 'font-bold block'),
            card.solution && text(card.solution, 'text-sm block', { ...fontStyle, color: colors.solutionText })),
        over ? row(btn('Finish card', onDone, true))
            : row(btn('Show answer', () => setResult('shown')), btn('Check', check, true)));
}
