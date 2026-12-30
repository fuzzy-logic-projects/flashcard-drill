// Flip Through card: 3D flip, Hint + Options on the front, Explanation on the back.
// Give it a new `key` per card so every card starts face up with everything closed.
import React, { useState } from 'react';
import { Speak } from './speak.js';

const h = React.createElement;

export function FlipCard({ card, flipped, onFlip, colors, fontStyle, MathText, shuffle, locked }) {
    const wrong = (card.distractors || []).filter(Boolean);
    const [options] = useState(() => (wrong.length ? shuffle([card.correctAnswer, ...wrong]) : []));
    const [showHint, setShowHint] = useState(false);
    const [showOptions, setShowOptions] = useState(false);
    const [showWhy, setShowWhy] = useState(false);

    const ink = { ...fontStyle, color: colors.ink };
    const toggle = (label, open, set) => h('button', {
        type: 'button', 'aria-expanded': open,
        onClick: (e) => { e.stopPropagation(); set(!open); },
        style: { borderColor: colors.rule, ...ink },
        className: 'rounded-lg border-2 px-3 py-2 text-sm font-bold active:scale-95',
    }, `${open ? 'Hide' : 'Show'} ${label}`);
    const text = (value, className, style) => h(MathText, { text: value, className, style: style || ink });
    const face = (isBack, ...children) => h('div', {
        inert: flipped === isBack ? undefined : '',
        className: 'rounded-2xl border-2 px-5 py-6 flex flex-col gap-4 min-w-0',
        style: {
            gridArea: '1 / 1', backgroundColor: colors.card, borderColor: isBack ? colors.green : colors.rule,
            backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden',
            transform: isBack ? 'rotateY(180deg)' : 'rotateY(0deg)',
        },
    }, ...children);
    const middle = (...children) => h('div', { className: 'flex-1 flex flex-col justify-center gap-3 text-center min-w-0' }, ...children);
    const tip = (s) => h('p', { className: 'text-xs text-center', style: { ...fontStyle, color: colors.inkFaint } }, s);
    const row = (...children) => h('div', { className: 'flex flex-wrap justify-center gap-2' }, ...children);

    return h('div', { style: { perspective: '1200px' } },
        h('style', null, '.fd-flip{transition:transform .6s cubic-bezier(.4,.2,.2,1)}@media (prefers-reduced-motion:reduce){.fd-flip{transition:none}}'),
        h('div', {
            role: 'button', tabIndex: 0, 'aria-label': flipped ? 'Answer. Flip to question' : 'Question. Flip to answer',
            onClick: onFlip,
            onKeyDown: (e) => {
                if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onFlip(); }
            },
            className: 'fd-flip grid cursor-pointer',
            style: { transformStyle: 'preserve-3d', transform: flipped ? 'rotateY(180deg)' : 'none', minHeight: '55vh', gridTemplateColumns: 'minmax(0, 1fr)' },
        },
            face(false,
                middle(
                    text(card.question, 'text-lg leading-relaxed font-medium block'),
                    !flipped && h(Speak, { text: card.question, color: colors.accent }),
                    showHint && text(card.hint, 'text-sm italic block', { ...fontStyle, color: colors.mustardText }),
                    showOptions && h('ul', { className: 'flex flex-col gap-2 text-left' }, options.map((o, i) =>
                        h('li', { key: i, className: 'rounded-lg border px-3 py-2 min-w-0', style: { borderColor: colors.rule } },
                            text(o, 'text-sm block'))))),
                (card.hint || options.length > 0) && row(
                    card.hint && toggle('hint', showHint, setShowHint),
                    options.length > 0 && toggle('options', showOptions, setShowOptions)),
                !locked && tip('Tap the card to see the answer')),
            face(true,
                middle(
                    text(card.correctAnswer, 'text-lg font-bold block', { ...fontStyle, color: colors.green }),
                    flipped && h(Speak, { text: card.correctAnswer, color: colors.accent }),
                    showWhy && text(card.solution, 'text-sm leading-relaxed block', { ...fontStyle, color: colors.solutionText })),
                card.solution && row(toggle('explanation', showWhy, setShowWhy)),
                tip('Tap the card to see the question'))));
}
