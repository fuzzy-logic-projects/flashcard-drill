// Learn Latest Cards: every newly imported MCQ / Writing card passes through here before it can be due.
// Each phase runs over ALL cards before the next: 1 judge options, 2 flip, 3 (optional, asked once) type the answer.
// Also used for the flagged-card review at the end of a practice session.
// The reading-time lock is deliberately invisible: never show a countdown. Nothing here touches levels or history.
import { Speak, say } from './speak.js';
import React, { useState, useEffect } from 'react';
import { FlipCard } from './FlipCard.js';
import { play } from './sound.js';

const h = React.createElement;

function LearnCard({ card, phase, onNext, colors, fontStyle, MathText, shuffle, normalize }) {
    const [options] = useState(() => shuffle([card.correctAnswer, ...(card.distractors || [])]
        .map((text, i) => ({ text, ok: i === 0, why: i === 0 ? card.solution : (card.distractorSolutions || [])[i - 1] }))
        .filter((o) => o.text)));
    const [step, setStep] = useState(phase === 1 ? 'read' : phase === 2 ? 'flip' : 'write'); // read, ask, wait, options, flip, write
    const [locked, setLocked] = useState(phase !== 3);
    const [i, setI] = useState(0);
    const [said, setSaid] = useState(null);
    const [flipped, setFlipped] = useState(false);
    const [seen, setSeen] = useState(false);
    const [typed, setTyped] = useState('');
    const [result, setResult] = useState(null); // null, 'right', 'wrong', 'shown'

    useEffect(() => {
        if (phase === 3) return undefined;
        const ms = 1000 * Math.max(2, 0.4 * String(card.question).split(/\s+/).filter(Boolean).length);
        const t = setTimeout(() => { setLocked(false); setStep((s) => (s === 'read' ? 'ask' : s)); }, ms);
        return () => clearTimeout(t);
    }, []);

    const ink = { ...fontStyle, color: colors.ink };
    const text = (value, className, style) => h(MathText, { text: value, className, style: style || ink });
    const box = (borderColor, ...c) => h('div', { className: `relative rounded-2xl border-2 px-5 pb-6 flex flex-col gap-4 min-w-0 text-center ${c[0] === question ? 'pt-12' : 'pt-6'}`, style: { borderColor, backgroundColor: colors.card } }, ...c);
    const btn = (label, onClick, solid) => h('button', {
        type: 'button', onClick,
        className: 'flex-1 rounded-xl border-2 py-3 px-3 font-bold active:scale-95',
        style: { ...fontStyle, borderColor: colors.accent, backgroundColor: solid ? colors.accent : 'transparent', color: solid ? colors.onAccent : colors.ink },
    }, label);
    const row = (...c) => h('div', { className: 'flex gap-3' }, ...c);
    const label = (s) => h('p', { className: 'text-xs tracking-widest uppercase text-center', style: { ...fontStyle, color: colors.inkFaint } }, s);
    const note = (s) => h('p', { className: 'font-bold text-center', style: ink }, s);
    const wrap = (...c) => h('div', { className: 'flex flex-col gap-4 min-w-0' }, ...c);
    const question = h(React.Fragment, null, text(card.question, 'text-lg leading-relaxed font-medium block'), h(Speak, { key: `${card.id}-${step}-${i}-${said}`, color: colors.accent, text: step === 'options' ? say(card.question, `Option ${String.fromCharCode(65 + i)}: ${options[i].text}`, said !== null && options[i].why && `Explanation: ${options[i].why}`) : card.question }));

    if (step === 'read' || step === 'ask') {
        return wrap(label('Phase 1 of 3 · Read and judge'), box(colors.rule, question),
            step === 'ask' && wrap(note('Do you want to see the options?'),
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
                    row(btn(i + 1 < options.length ? 'Next option' : 'Next', () => {
                        if (i + 1 < options.length) { setI(i + 1); setSaid(null); } else onNext();
                    }, true))));
    }
    if (step === 'flip') {
        return wrap(label('Phase 2 of 3 · Flip through'),
            h(FlipCard, { card, flipped, locked, onFlip: () => { if (locked) return; setFlipped(!flipped); setSeen(true); }, colors, fontStyle, MathText, shuffle }),
            seen && row(btn('Next', onNext, true)));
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
        over ? row(btn('Next', onNext, true))
            : row(btn('Show answer', () => setResult('shown')), btn('Check', check, true)));
}

export function LearnSession({ cards, onFinish, ...ui }) {
    const [list] = useState(() => cards); // fixed for the whole session
    // Phase 1 needs wrong options to judge; cards without any (old Writing cards) start at phase 2.
    const [judged] = useState(() => cards.filter((c) => (c.distractors || []).some(Boolean)));
    const [phase, setPhase] = useState(judged.length ? 1 : 2);
    const deck = phase === 1 ? judged : list;
    const [i, setI] = useState(0);
    const [asking, setAsking] = useState(false);
    const { colors, fontStyle } = ui;
    const next = () => {
        if (i + 1 < deck.length) setI(i + 1);
        else if (phase === 1) { setPhase(2); setI(0); }
        else if (phase === 2) setAsking(true);
        else onFinish();
    };
    const btn = (label, onClick, solid) => h('button', {
        type: 'button', onClick,
        className: 'flex-1 rounded-xl border-2 py-3 px-3 font-bold active:scale-95',
        style: { ...fontStyle, borderColor: colors.accent, backgroundColor: solid ? colors.accent : 'transparent', color: solid ? colors.onAccent : colors.ink },
    }, label);
    if (asking) {
        return h('div', { className: 'flex flex-col gap-4 text-center' },
            h('p', { className: 'font-bold', style: { ...fontStyle, color: colors.ink } }, 'Phase 2 done. Do you want to proceed with Phase 3 (writing the answers)?'),
            h('div', { className: 'flex gap-3' }, btn('Skip', onFinish), btn('Yes', () => { setAsking(false); setPhase(3); setI(0); }, true)));
    }
    return h('div', { className: 'flex flex-col gap-3 min-w-0' },
        h('p', { className: 'text-xs text-center', style: { ...fontStyle, color: colors.inkFaint } }, `Card ${i + 1} of ${deck.length}`),
        h(LearnCard, { key: `${phase}-${deck[i].id}`, card: deck[i], phase, onNext: next, ...ui }));
}
