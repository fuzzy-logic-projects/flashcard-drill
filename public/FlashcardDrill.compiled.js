import React, { useState, useEffect, useRef } from 'react';
import katex from 'katex';
import { dayStr, progress, blend, DayStart, getDayStart, applyDayStart } from './day.js'; // [2026-12-27]
import { syncOnce } from './sync.js'; // [2027-01-01]
import NoteEditor, { ImmersiveView } from './NoteEditor.js';
import { marked } from 'marked';
// [2026-12-28] Stats dashboard and bulk delete.
import { Stats, logReview } from './stats.js';
import { addReview, reviewRow, syncHistory, loadHistory, pendingCount } from './history.js';
import { DeleteSets } from './manage.js';
import { play, SoundSetting } from './sound.js'; // [2026-12-28] sound effects
import { FlipCard } from './FlipCard.js'; // [2026-12-29]
import { LearnSession } from './LearnLatest.js'; // [2026-12-29]
import { Speak, VoiceSetting, say, lettered } from './speak.js'; // [2026-12-30] read aloud
// [Long Answer + AI] Gemini code lives in gemini.js.
import { LongAI, KeySettings, AiNote, NoteAI, noteHtml, parseLong, syncKey, forgetKey, KEY_FILE } from './gemini.js';
import { Eye, EyeOff, Upload, Settings as SettingsIcon, ChevronLeft, Trash2, Plus, Search, Layers, FileText, Cloud, Download, RefreshCw, LogOut, Check, AlertTriangle, HardDriveDownload, Pencil, Brain, BookOpen, Clipboard, Home as HomeIcon, Moon, Sun, PanelLeft, Maximize2 } from 'lucide-react';
// =====================================================================
// CHANGE LOG — CARDS MODES  (search: CHANGE LOG — CARDS MODES)
//
// [PREVIOUS CHANGE] Cards Writing Mode
//   A third option on the deck-choice screen. It uses the same screens as MCQ
//   (Deck, Practice All, Practice by Difficulty, Flip, Sheet), but instead of
//   tapping an option you TYPE the answer. Each card gets up to 3 tries:
//     - right on try 1  -> 'strong'     (a clean first-try answer)
//     - right on try 2  -> 'good'
//     - right on try 3  -> 'weak'
//     - wrong 3 times   -> 'incorrect'  (correct answer is shown, then Next)
//   After every wrong try an "Oops!" banner shows and the box clears.
//   Writing mode has NO timing and NO Race. Only "Review Due" saves results
//   (same rule as MCQ); Practice All / Practice by Difficulty are read-only.
//   An answer counts as right if it matches ignoring capital letters, extra
//   spaces and one trailing . , ; : ! ?  — but spelling must be exact.
//   Where to look: writeMode state (top of the component), normalizeAnswer +
//   handleWriteSubmit (just above FUNCTIONS: DECK CARD CRUD), writingEl (inside
//   SECTION: PRACTICE MCQ SCREEN).
//
// [THIS CHANGE — 2026-12-22] CARDS WRITING MODE IS NOW "MCQ FIRST, THEN WRITING"
//   Writing-Mode cards can no longer be added without wrong options, and they are
//   no longer practised by typing straight away. Every Writing-Mode card has a
//   `phase`:   'mcq'  ->  'writing'  ->  'learned'
//   1. IMPORT: Cards Writing Mode now uses the MCQ format ($question, 4 or 5 @
//      lines = answer + 3 wrong options + optional hint, optional # explanation).
//      The 3 wrong options are MANDATORY. The old 1-2 @ writing format is rejected
//      with a clear error. New cards: mode:'writing', phase:'mcq', sr level 1, due today.
//   2-5. SUPERSEDED 2026-12-22: both card sets now share 7 levels + Learned —
//      see scheduleCard (next to scheduleNextLevel).
//   6. OLD WRITING CARDS (no `phase`) count as 'writing' and keep sr.level.
//
// [PREVIOUS CHANGE — 2026-12-07] (the "NO distractors" rule in item 3 below is
//   SUPERSEDED by 2026-12-22 above) Three things:
//   1. RENAME: the deck-choice tile "Cards" is now "Cards MCQ Mode".
//   2. SEPARATE CARD SETS: MCQ cards and Writing cards are two different sets
//      that never mix. Every card now has a `mode` field: 'mcq' or 'writing'.
//      A card with NO mode field (everything saved before this change) counts
//      as 'mcq', so nothing needs migrating. Use cardMode(card) to read it —
//      never read card.mode directly. Every screen, count, practice pool and
//      import now filters by mode. Home's "Review All Due", the ring and the
//      sidebar "Due" count MCQ cards only. Think Time (Edit Zone) resets MCQ
//      cards only, because Writing has no timing. Drive backup needed no
//      change: both modes live in the same per-deck cards.json, and the merge
//      on sign-in now treats "same question text in a different mode" as two
//      different cards (see mergeBackups).
//   3. WRITING FORMAT: Writing cards are imported with their own format and
//      their own parser mode — parseCards(text, 'writing'):
//          $question
//          @answer
//          @hint          (optional)
//          #explanation   (optional)
//      (SUPERSEDED 2026-12-22: Writing import now needs wrong options too.) Exactly 1 or 2 @ lines. MCQ import is unchanged
//      (4 or 5 @ lines). Writing cards are stored with distractors: [].
//   Also fixed in this change: the Race button on Practice All is now really
//   hidden in Writing Mode (before, it was only disabled by an onClick check).
// =====================================================================
// =====================================================================
// SECTION: COLOR PALETTE  (search: SECTION: COLOR PALETTE)
// Every color in the app comes from ONE of these two objects — COLORS_LIGHT
// for light mode, COLORS_DARK for dark mode. To change any color anywhere
// in the app (backgrounds, text, buttons, borders), edit the value here —
// you don't need to touch any of the screens below.
//   paper       = main page background
//   card        = card/box background (sits on top of paper)
//   ink         = main text color
//   inkFaint    = secondary/muted text color
//   rule        = border color
//   red/redBg   = error color / error background tint
//   green/greenBg = success color / success background tint
//   mustard/mustardBg = accent color (Review Due, warnings) / its background tint
//   mustardText = text color used on top of mustardBg
//   accent      = primary filled-button color (Practice All, Save, etc.)
//   neutralBg/disabledBg = neutral box background / disabled button background
//   flashGreenBg/flashRedBg = brief flash color when an MCQ answer is right/wrong
//   incorrect/incorrectBg = distinct purple-pink accent, used for the "Good"
//     difficulty tier tiles/pills (Session Summary & Practice by Difficulty) —
//     the name is a holdover from an earlier tier-color mapping
//   solution/solutionBg/solutionText = optional "#" solution/explanation field
//     (Practice MCQ post-answer reveal, Flip/Sheet/Edit Zone previews)
//   cardsAccent/cardsAccentBg = blue "Cards" identity color (Deck Choice tile,
//     Home screen per-deck card count+icon, Import type chooser)
//   notesAccent/notesAccentBg = violet "Notes" identity color (Deck Choice tile,
//     Home screen per-deck note count+icon, Import type chooser)
// =====================================================================
// [2026-12-27] softer / higher-contrast values
const COLORS_LIGHT = {
    navBg: '#0B4F57',
    navInk: '#E8FAF8',
    onAccent: '#FFFFFF',
    paper: '#EAF4F3',
    card: '#FFFFFF',
    ink: '#0E2A30',
    inkFaint: '#456369',
    rule: '#BBD8D6',
    red: '#A5333B',
    redBg: '#F5DEDA',
    green: '#2E6B4F',
    greenBg: '#DCEEE3',
    flashGreenBg: '#DCEEE3',
    flashRedBg: '#F5DEDA',
    mustard: '#7F5718',
    mustardBg: '#F1E2C4',
    mustardText: '#6B4E17',
    neutralBg: '#DCECEB',
    disabledBg: '#8FAEAD',
    accent: '#00747C',
    incorrect: '#7A3B69',
    incorrectBg: '#EDDCE7',
    solution: '#3D6B94',
    solutionBg: '#DCE6F0',
    solutionText: '#1F3A52',
    cardsAccent: '#28639A',
    cardsAccentBg: '#DCE8F5',
    notesAccent: '#6E4FA3',
    notesAccentBg: '#E7E0F3',
};
// VS Code Dark+ theme, mapped from Microsoft's actual source
// (microsoft/vscode: extensions/theme-defaults/themes/dark_plus.json + dark_vs.json).
// [2026-12-27] softer / higher-contrast values
const COLORS_DARK = {
    navBg: '#0C2F35',
    navInk: '#C9DDDC',
    onAccent: '#04191B',
    paper: '#0C1B1E',
    card: '#132528', // menu.background (VS Code's classic panel/sidebar gray)
    ink: '#C9DDDC', // editor.foreground
    inkFaint: '#8FADAE', // between input.placeholderForeground (#A6A6A6) and sideBarTitle.foreground (#BBBBBB)
    rule: '#27474D', // menu.separatorBackground / menu.border
    red: '#D98580', // VS Code's standard error/terminal red (close to the "invalid" scope's #F44747)
    redBg: '#3A1E1F',
    green: '#8CBF96', // VS Code's git-added/success green
    greenBg: '#1B3A2B',
    flashGreenBg: '#1F4A33',
    flashRedBg: '#5A2A2D',
    mustard: '#C4A15A', // editorWarning.foreground — VS Code's standard warning amber
    mustardBg: '#322B18',
    mustardText: '#D9BF80',
    incorrect: '#C58CB5', // muted plum, hue-matched to light mode's incorrect
    incorrectBg: '#3A2A38',
    neutralBg: '#17343A',
    disabledBg: '#3A585D',
    accent: '#4FAFAD', // muted navy, hue-matched to light mode's ink
    solution: '#749DC3', // muted steel blue, hue-matched to light mode's solution
    solutionBg: '#1E2D3D',
    solutionText: '#8FC1E9',
    cardsAccent: '#61AFD1', // muted cyan-blue, kept distinct from solution
    cardsAccentBg: '#1B2B3A',
    notesAccent: '#B180D7', // violet, distinct from incorrect's purple-pink
    notesAccentBg: '#2B2140',
};
const DECKS_KEY = 'flashdrill:v2:decks';
const CARDS_KEY = 'flashdrill:v2:cards';
const NOTES_KEY = 'flashdrill:v2:notes';
const SETTINGS_KEY = 'flashdrill:v2:settings';
const FONT_SIZE_KEY = 'flashdrill:v2:fontSize';
const DARK_MODE_KEY = 'flashdrill:v2:darkMode';
const SIDEBAR_HIDDEN_KEY = 'flashdrill:v2:sidebarHidden';
const BACKUP_META_KEY = 'flashdrill:v2:backupMeta';
const DRIVE_TOKEN_CACHE_KEY = 'flashdrill:v2:driveTokenCache';
// ---- Google Drive backup config -------------------------------------------------
// Auth is handled entirely server-side now, by the Cloudflare Pages Functions
// under /api/auth/* (see /functions/api/auth/*.js) — this file never holds a
// client ID/secret and never talks to Google directly for sign-in. See
// "Google sign-in persistence" in CONTEXT.md for why.
// DRIVE_BACKUP_FILENAME: the OLD single-file backup name. Kept only as a
// migration source (FUNCTION: RESTORE ON SIGN-IN reads it once, the first
// time decks.json doesn't exist yet) and as a dormant safety net — nothing
// writes to it anymore. See "Target Drive file layout" in CONTEXT.md.
const DRIVE_BACKUP_FILENAME = 'flashdrill-backup.json';
// ---- Sharded Drive file layout (replaces the single flashdrill-backup.json
// above) — one small file per deck instead of one ever-growing blob, so an
// edit in one deck only rewrites that deck's files. See "Target Drive file
// layout" / "What triggers which file write" in CONTEXT.md, Persistence.
const DRIVE_DECKS_FILENAME = 'decks.json';
const DRIVE_SETTINGS_FILENAME = 'settings.json';
function driveCardsFilename(deckId) { return `deck-${deckId}-cards.json`; }
function driveNotesFilename(deckId) { return `deck-${deckId}-notes.json`; }
const BACKUP_VERSION = 2;
const SAMPLE_TEXT = `$Who is known as the chief architect of the Indian Constitution?
@Dr. B. R. Ambedkar
@Mahatma Gandhi
@Jawaharlal Nehru
@Sardar Vallabhbhai Patel
@He chaired the Constitution Drafting Committee
#Ambedkar chaired the Drafting Committee of the Constituent Assembly and shaped the Constitution's structure on fundamental rights.
#Gandhi was not a member of the Constituent Assembly.
#Nehru moved the Objectives Resolution but did not head the drafting.
#Patel chaired the committee on fundamental rights and minorities, not drafting.`;
// [Separate card sets — 2026-12-07; changed 2026-12-22] Placeholder shown in the Import box
// when importing into Cards Writing Mode. Same shape as an MCQ card: $question, @answer,
// 3 wrong @options (mandatory), optional 5th @hint, optional #explanation. The card starts
// in the MCQ phase and is typed only after it has moved to the Writing phase.
const SAMPLE_WRITING_TEXT = `$What is the capital of India?
@Delhi
@Mumbai
@Kolkata
@Chennai
@Also home to the Red Fort
#Delhi is the seat of India's central government.
#Mumbai is the capital of Maharashtra.
#Kolkata was the capital of British India until 1911.
#Chennai is the capital of Tamil Nadu.`;
// ===== FUNCTIONS: CORE HELPERS (search: FUNCTIONS: CORE HELPERS) =====
// shuffle: randomizes the order of an array (used for MCQ options, card order).
function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}
// chunkArray: splits a list of cards into cycles of N (see "Cards per cycle" in Settings).
function chunkArray(arr, size) {
    const s = Math.max(1, size);
    const out = [];
    for (let i = 0; i < arr.length; i += s)
        out.push(arr.slice(i, i + s));
    return out;
}
// formatRaceTime: seconds -> "MM:SS" for the Flashcards Race countdown bar.
function formatRaceTime(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}
// Orders a pool of card ids per the user's practice-order setting.
// 'random' (default) reshuffles; 'new'/'old' sort by createdAt; 'difficult' sorts by ease (lower = harder).
// orderPool: decides the order cards appear in (random / newest-first / oldest-first / hardest-first). Edit the practiceOrder cases below to change the sort logic.
function orderPool(ids, order, allCards) {
    const byId = {};
    allCards.forEach((c) => { byId[c.id] = c; });
    const arr = [...ids];
    if (order === 'new')
        return arr.sort((a, b) => (byId[b] ? byId[b].createdAt || 0 : 0) - (byId[a] ? byId[a].createdAt || 0 : 0));
    if (order === 'old')
        return arr.sort((a, b) => (byId[a] ? byId[a].createdAt || 0 : 0) - (byId[b] ? byId[b].createdAt || 0 : 0));
    if (order === 'difficult') {
        return arr.sort((a, b) => {
            const levelA = byId[a] && byId[a].sr && typeof byId[a].sr.level === 'number' ? byId[a].sr.level : 1;
            const levelB = byId[b] && byId[b].sr && typeof byId[b].sr.level === 'number' ? byId[b].sr.level : 1;
            return levelA - levelB;
        });
    }
    return shuffle(arr);
}
// ===== FUNCTIONS: MATH BRACKET PROTECTION (search: FUNCTIONS: MATH BRACKET PROTECTION) =====
// Anything inside [...] is math (rendered via KaTeX — see MathText component).
// Before parsing $/@ lines, every [...] region — even ones spanning several
// lines — gets swapped for a single-line placeholder token, so a stray $ or @
// inside a math expression is never mistaken for a new question/option. The
// placeholders get swapped back once the surrounding text has been split into
// question/answer/option fields.
//
// findMathRegions is bracket-DEPTH-aware, not just "match up to the next ]" —
// this matters because some LaTeX commands take their own [...] argument
// (e.g. \sqrt[3]{x} for a cube root). A naive match would stop at that inner
// ] and cut the expression short. Shared by both the parser (below) and the
// MathText display component, so both agree on where a math region ends.
function findMathRegions(text) {
    const regions = [];
    let i = 0;
    while (i < text.length) {
        if (text[i] === '[') {
            let depth = 1;
            let j = i + 1;
            while (j < text.length && depth > 0) {
                if (text[j] === '[')
                    depth++;
                else if (text[j] === ']')
                    depth--;
                j++;
            }
            regions.push({ start: i, end: j });
            i = j;
        }
        else {
            i++;
        }
    }
    return regions;
}
function maskMathRegions(text) {
    const stored = [];
    const regions = findMathRegions(text);
    if (!regions.length)
        return { masked: text, stored };
    let masked = '';
    let last = 0;
    regions.forEach((r) => {
        masked += text.slice(last, r.start);
        const token = `\u0000MATH${stored.length}\u0000`;
        stored.push(text.slice(r.start, r.end));
        masked += token;
        last = r.end;
    });
    masked += text.slice(last);
    return { masked, stored };
}
function unmaskMathRegions(text, stored) {
    return text.replace(/\u0000MATH(\d+)\u0000/g, (_, idx) => stored[Number(idx)] || '');
}
// ===== FUNCTION: NOTE MARKDOWN + MATH RENDERING (search: FUNCTION: NOTE MARKDOWN RENDERING) =====
// renderNoteHtml: turns a note's raw Markdown body into displayable HTML.
// Math regions are masked out FIRST (same [...] convention and same
// findMathRegions scanner as flashcards use), so Markdown syntax like ** or _
// never accidentally interacts with LaTeX content. The Markdown is parsed by
// the real `marked` library, THEN each math placeholder is swapped for its
// KaTeX-rendered HTML. Used by the note-reading screen and Edit Zone's note
// list — see the NoteBody component below.
function renderNoteHtml(rawMarkdown) {
    const { masked, stored } = maskMathRegions(rawMarkdown || '');
    let html = '';
    try {
        html = marked.parse(masked);
    }
    catch (e) {
        html = masked;
    }
    // Wrap every rendered table in its own scroll viewport. marked's default table
    // renderer emits bare <table>/</table> with no attributes, and GFM markdown
    // tables can't nest, so open/close tags always pair up correctly here. The
    // wrapper (not the table) owns overflow-x/scrolling; the table itself stays
    // free to grow past the wrapper via min-width:max-content. See .note-table-wrap
    // CSS and NoteBody's JS below.
    html = html.replace(/<table>/g, '<div class="note-table-wrap"><table>').replace(/<\/table>/g, '</table></div>');
    stored.forEach((region, idx) => {
        const inner = region.slice(1, -1); // strip the outer [ and ]
        let katexHtml;
        try {
            katexHtml = katex.renderToString(inner, { throwOnError: false, displayMode: false, output: 'html' });
        }
        catch (e) {
            katexHtml = region;
        }
        html = html.replace(`\u0000MATH${idx}\u0000`, katexHtml);
    });
    return html;
}
// ===== FUNCTION: IMPORT TEXT PARSER (search: FUNCTION: IMPORT TEXT PARSER) =====
// cardMode: [Separate card sets — 2026-12-07] tells which of the two SEPARATE
// card sets a card belongs to: 'mcq' (Cards MCQ Mode) or 'writing' (Cards
// Writing Mode). A card with no `mode` field — every card saved before this
// change — counts as 'mcq', so old data keeps working with no migration.
// Always call cardMode(c); never read c.mode directly.
function cardMode(c) {
// [Long Answer + AI] third card set: mode 'long'.
    return c && (c.mode === 'writing' || c.mode === 'long') ? c.mode : 'mcq';
}
// parseCards(text, mode): turns pasted "$question / @answer" text into card
// objects. mode is 'mcq' (the default, so old callers still work) or 'writing'.
//
// MCQ format (mode 'mcq'): the FIRST @line after a $line is always the correct
// answer; the rest are wrong options; an optional 5th @line is a hint.
// Independently, one or more consecutive lines starting with "#" (anywhere
// after the $line) are joined into an optional solution/explanation — a card
// can have neither, either, or both of hint and solution. To change the
// required number of @ lines (currently 4 or 5), edit lineCountOk below.
//
// Writing format (mode 'writing') [added 2026-12-07, CHANGED 2026-12-22]:
//     $question
//     @answer          (required)
//     @wrong option    (required)
//     @wrong option    (required)
//     @wrong option    (required)
//     @hint            (optional 5th @ line)
//     #explanation     (optional, same as MCQ's # lines)
//   Wrong options are now MANDATORY (4 or 5 @ lines, none blank) because every Writing
//   card starts in an MCQ phase. The old 1-2 @ format gives a clear error. New cards are
//   saved with mode:'writing', phase:'mcq' and 3 distractors.
//   opts.allowLegacyNoOptions (used ONLY by the Edit Zone for an old Writing card that
//   has no wrong options) additionally accepts 1 or 2 @ lines and saves distractors: [].
function parseCards(text, mode, opts) {
// [Long Answer + AI] long cards have their own parser.
    if (mode === 'long')
        return parseLong(text);
    const isWriting = mode === 'writing';
    const allowLegacy = isWriting && !!(opts && opts.allowLegacyNoOptions);
    const { masked, stored } = maskMathRegions(text);
    const lines = masked.split('\n');
    const cards = [];
    const errors = [];
    let current = null;
    function pushCurrent() {
        if (!current)
            return;
        const at = current.atLines;
        // "#" lines: 0, 1 (answer) or 4 (answer, then why each distractor is wrong, in order).
        const ex = current.solutionLines;
        const solutionText = ex[0] || null;
        const whyWrong = ex.length === 4 ? ex.slice(1).map((e) => unmaskMathRegions(e, stored)) : null;
        const lineCountOk = at.length === 4 || at.length === 5;
        const legacyCountOk = allowLegacy && (at.length === 1 || at.length === 2);
        const shortQ = unmaskMathRegions(current.question, stored).slice(0, 44);
        if (current.question && ![0, 1, 4].includes(ex.length)) {
            errors.push(`"${shortQ}" has ${ex.length} # lines, needs 1 (answer only) or 4 (answer + all 3 wrong options).`);
        }
        else if (ex.length === 4 && ex.some((e) => !e)) {
            errors.push(`"${shortQ}" has an empty # line \u2014 with 4 # lines, fill in all of them.`);
        }
        else if (ex.length === 4 && legacyCountOk) {
            errors.push(`"${shortQ}" has no wrong options, so it can only have 1 # line.`);
        }
        else if (isWriting && (lineCountOk || legacyCountOk) && !at[0]) {
            // A writing card with a blank @answer could never be answered correctly.
            errors.push(`"${shortQ}" has an empty @answer line.`);
        }
        else if (isWriting && lineCountOk && (!at[1] || !at[2] || !at[3])) {
            errors.push(`"${shortQ}" has an empty wrong option \u2014 Writing cards need all 3 wrong options filled in.`);
        }
        else if (legacyCountOk) {
            // Edit Zone only: an old Writing card that never had wrong options.
            cards.push({
                id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
                mode: 'writing',
                question: unmaskMathRegions(current.question, stored),
                correctAnswer: unmaskMathRegions(at[0], stored),
                distractors: [],
                hint: at.length === 2 ? unmaskMathRegions(at[1], stored) : null,
                solution: solutionText ? unmaskMathRegions(solutionText, stored) : null,
                createdAt: Date.now() + cards.length,
            });
        }
        else if (lineCountOk) {
            cards.push({
                id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
                mode: isWriting ? 'writing' : 'mcq',
                ...(isWriting ? { phase: 'mcq' } : {}),
                question: unmaskMathRegions(current.question, stored),
                correctAnswer: unmaskMathRegions(at[0], stored),
                distractors: [unmaskMathRegions(at[1], stored), unmaskMathRegions(at[2], stored), unmaskMathRegions(at[3], stored)],
                hint: at.length === 5 ? unmaskMathRegions(at[4], stored) : null,
                solution: solutionText ? unmaskMathRegions(solutionText, stored) : null,
                distractorSolutions: whyWrong,
                createdAt: Date.now() + cards.length,
            });
        }
        else if (current.question) {
            errors.push(isWriting
                ? `"${shortQ}" has ${at.length} @ line(s), needs 4 or 5 (answer + 3 wrong options + optional hint). Writing cards need wrong options \u2014 they start in an MCQ phase.`
                : `"${shortQ}" has ${at.length} @ line(s), needs 4 or 5.`);
        }
    }
    lines.forEach((raw) => {
        const line = raw.trim();
        if (!line)
            return;
        if (line.startsWith('$')) {
            pushCurrent();
            current = { question: line.slice(1).trim(), atLines: [], solutionLines: [] };
        }
        else if (line.startsWith('@')) {
            if (current)
                current.atLines.push(line.slice(1).trim());
        }
        else if (line.startsWith('#')) {
            if (current)
                current.solutionLines.push(line.slice(1).trim());
        }
        // A line with no $ @ # prefix right after a "#" line continues that explanation.
        else if (current && current.solutionLines.length) {
            current.solutionLines[current.solutionLines.length - 1] += `\n${line}`;
        }
    });
    pushCurrent();
    return { cards, errors };
}
// Inverse of parseCards — turns a single card back into the editable $question/@answer
// text format, used by the Edit Zone's raw-text editor.
// cardToRawText: the reverse of parseCards — turns one card back into editable $/@/#
// text (used by Edit Zone's card editor). A multi-line solution is written back out
// as one "#" line per line of text. Works for both modes: a Writing card has no
// distractors, so it comes out as $question / @answer / @hint / #explanation.
function cardToRawText(c) {
    const lines = [`$${c.question}`, `@${c.correctAnswer}`, ...(c.distractors || []).map((d) => `@${d}`)];
    if (c.hint)
        lines.push(`@${c.hint}`);
    if (c.solution)
        lines.push(`#${c.solution}`);
    if (c.solution && c.distractorSolutions)
        c.distractorSolutions.forEach((e) => lines.push(`#${e}`));
    return lines.join('\n');
}
// todayStr / addDaysStr: date helpers used by the spaced-repetition scheduler.
function todayStr() {
    return dayStr(); // [2026-12-27] local time, custom day start
}
function addDaysStr(days) {
    return dayStr(days);
}
// ===== FUNCTION: SPACED REPETITION — PER-CARD LEVELS (search: FUNCTION: SPACED REPETITION) =====
// Each card has its own "level" (1, 2, 3...), each level maps to a number of
// days until next due. To change the day intervals, edit LEVEL_DAYS below —
// add more numbers to extend it, or change the existing ones. Levels beyond
// the end of this list reuse the last (largest) number as a cap.
const LEVEL_DAYS = [1, 2, 4, 7, 15, 30, 60]; // cards
const NOTE_LEVEL_DAYS = [...LEVEL_DAYS, 120, 180, 365];
function daysForLevel(level, table = LEVEL_DAYS) {
    const idx = Math.max(1, level || 1) - 1;
    return table[Math.min(idx, table.length - 1)];
}
// defaultSr: the starting schedule for a brand new card — level 1, due today.
function defaultSr() {
    return { level: 1, due: todayStr() };
}
// ===== FUNCTION: DIFFICULTY FORMULA (search: FUNCTION: DIFFICULTY FORMULA) =====
// countWords: simple whitespace word counter used by the reading-time formula below.
function countWords(text) {
    return (text || '').trim().split(/\s+/).filter(Boolean).length;
}
// Strong max time = 0.4s per word of (question + correct answer), and ALSO
// every distractor option's words IF the correct answer is longer than 3
// words, PLUS a flat 6 seconds. computeReadingTimeSeconds: word count x rate.
// Word count = question + correct answer, PLUS all the wrong options too
// if the correct answer is longer than 3 words. The 0.4s/word rate (up from
// an earlier, harsher 0.24s/word) reflects real reading + active-recall
// speed rather than pure fast-reading speed — flashcards need time to
// actually recall, not just skim. To change the rate, or the 3-word rule,
// edit the numbers below.
function computeReadingTimeSeconds(card) {
    const answerWords = countWords(card.correctAnswer);
    let totalWords = countWords(card.question) + answerWords;
    if (answerWords > 3) {
        totalWords += (card.distractors || []).reduce((sum, d) => sum + countWords(d), 0);
    }
    return 0.4 * totalWords;
}
// classifyDifficulty: turns an answer time into Strong / Good / Weak.
//   Strong = answered within (0.4s/word reading time) + 6s (+ deck's Strong offset)
//   Good   = answered within Strong's max time + 4s (+ deck's Good offset)
//   Weak   = anything slower than Good's max time
// deck is optional — pass the card's deck to apply its per-deck think-time
// offsets (Settings > Edit Zone > Decks > brain icon). Without a deck, offsets
// default to 0. To change the base +6s/+4s numbers themselves (not the
// per-deck offset), edit them below.
function classifyDifficulty(card, elapsedSeconds, deck) {
    const readingTime = computeReadingTimeSeconds(card);
    const strongOffset = (deck && deck.strongOffsetSec) || 0;
    const goodOffset = (deck && deck.goodOffsetSec) || 0;
    const strongMax = readingTime + 6 + strongOffset;
    const goodMax = strongMax + 4 + goodOffset;
    if (elapsedSeconds <= strongMax)
        return 'strong';
    if (elapsedSeconds <= goodMax)
        return 'good';
    return 'weak';
}
// ===================================================================
// scheduleNextLevel — decides a card's new level after an answer.
// ===================================================================
// Called only by Review Due (the one mode that changes progress). Practice
// All MCQ, Practice by Difficulty and Flashcards Race are read-only and
// never call this.
//
// The rules depend on how many days the card's CURRENT level is worth
// (daysForLevel(current), checked BEFORE the answer is applied). Levels
// map to days through LEVEL_DAYS, e.g. level 6 = 30 days, level 7 = 60.
//
//   Outcome     | Current level under 60 days   | Current level 60+ days
//   ------------+-------------------------------+-----------------------
//   'incorrect' | level - 1 (never below 1)     | unchanged
//   'weak'      | unchanged                     | +1
//   'good'      | +1                            | +1
//   'strong'    | +2 (see exception below)      | +1
//
// Exception for 'strong': the +2 is only given if the NEW level is still
// under 60 days. Otherwise it is +1. Example: level 5 (15d) would jump to
// level 7 (60d), so it gets +1 and lands on level 6 instead.
//
// Why two rule sets: while a card is still young (under 60 days), a miss
// is punished and a weak answer is not rewarded. Once a card is mature
// (60+ days), a miss no longer drops its level, and any correct answer,
// even a slow one, moves it forward.
//
// Returns { level, due }, where due = today + days for the new level.
//
// To change the 60-day cutoff, edit HIGH_LEVEL_DAYS below.
// To change how many days each level is worth, edit LEVEL_DAYS (above).
// Notes use a separate, simpler function: scheduleNoteLevel.
const HIGH_LEVEL_DAYS = 60;
function scheduleNextLevel(sr, outcome) {
    // Current level; a card with no saved level counts as level 1.
    const current = Math.min(LEVEL_DAYS.length, sr && typeof sr.level === 'number' ? sr.level : 1);
    let level = current;

    if (daysForLevel(current) >= HIGH_LEVEL_DAYS) {
        // MATURE CARD (current level is 60+ days)
        // Any correct answer moves it up by 1, whatever its speed.
        if (outcome === 'weak' || outcome === 'good' || outcome === 'strong')
            level = current + 1;
        // 'incorrect' falls through: level stays unchanged.
    }
    else {
        // YOUNG CARD (current level is under 60 days)
        if (outcome === 'incorrect')
            level = Math.max(1, current - 1); // down 1, floor at level 1
        else if (outcome === 'good')
            level = current + 1;
        else if (outcome === 'strong')
            // +2 only if it still lands under 60 days, else +1.
            level = daysForLevel(current + 2) < HIGH_LEVEL_DAYS ? current + 2 : current + 1;
        // 'weak' falls through: level stays unchanged.
    }
    level = Math.min(LEVEL_DAYS.length, level);
    return { level, due: addDaysStr(daysForLevel(level)) };
}
// ===== CARD PHASES + LEARNED (search: CARD PHASES) =====
// Writing-Mode cards: 'mcq' -> 'writing' -> 'learned'. MCQ-Mode cards: none -> 'learned'.
// Same level rules (scheduleNextLevel). A right answer at the top level leaves the phase:
// level 5 (15d) in the MCQ phase, level 7 (60d) otherwise.
const LEARNED_DUE = '9999-12-31'; // never due
const MCQ_PHASE_TOP = 5;
function cardPhase(c) {
    if (cardMode(c) !== 'writing')
        return c.phase === 'learned' ? 'learned' : null;
    return c.phase === 'mcq' || c.phase === 'learned' ? c.phase : 'writing';
}
function isTypingCard(c) {
    return cardMode(c) === 'writing' && cardPhase(c) !== 'mcq';
}
function phaseBadgeLabel(c) {
    const ph = cardPhase(c);
    return ph === 'mcq' ? 'WRITING MODE \u00B7 MCQ PHASE' : ph === 'learned' ? 'LEARNED' : 'WRITING PHASE';
}
// -> { phase?, sr, move: 'toWriting' | 'learned' | null }. Copy phase/sr only.
// [2026-12-27] Stamp the day, for "12/45 Reviewed". A miss is not "reviewed" yet.
function scheduleCard(card, outcome, deckName, info) {
    const next = scheduleCardBase(card, outcome);
    addReview(reviewRow(card, deckName, outcome, next.sr.level, info));
    return { ...next, log: logReview(card, outcome === 'incorrect'), [outcome === 'incorrect' ? 'missedDay' : 'reviewedDay']: todayStr() };
}
function scheduleCardBase(card, outcome) {
    const ph = cardPhase(card);
    const max = ph === 'mcq' ? MCQ_PHASE_TOP : LEVEL_DAYS.length;
    const top = card.sr && card.sr.level >= max;
    if (ph === 'learned')
        return { phase: ph, sr: card.sr, move: null };
    if (top && outcome !== 'incorrect') {
        return ph === 'mcq'
            ? { phase: 'writing', sr: { level: 1, due: todayStr() }, move: 'toWriting' }
            : { phase: 'learned', sr: { level: LEVEL_DAYS.length, due: LEARNED_DUE }, move: 'learned' };
    }
    let sr = scheduleNextLevel(card.sr, outcome);
    if (sr.level > max) // strong +2 must not skip the top level
        sr = { level: max, due: addDaysStr(daysForLevel(max)) };
    return { ...(ph && { phase: ph }), sr, move: null };
}
// ===== FUNCTION: NOTES SPACED REPETITION (search: FUNCTION: NOTES SPACED REPETITION) =====
// ===== FUNCTIONS: BACKUP FILE FORMAT (search: FUNCTIONS: BACKUP FILE FORMAT) =====
// buildBackupPayload: the exact JSON shape written to both local backup
// files and the Google Drive backup file.
function buildBackupPayload(decks, cards, notes, settings) {
    return {
        app: 'flashdrill',
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        decks,
        cards,
        notes,
        settings,
    };
}
// Deck identity = category + name together (not name alone). Same category+name on
// both sides => same deck, cards/notes merge with whichever side was touched more
// recently winning on any question/title that exists on both sides. Same name but
// different category => two separate decks, both preserved independently.
// deckKey / mergeBackups: used when signing in with existing local decks —
// decides which decks/cards count as "the same" (category + name) vs. which
// stay separate. See the Keep & Merge behavior in Backup & Restore.
function deckKey(d) {
    return `${(d.category || '').trim().toLowerCase()}|||${(d.name || '').trim().toLowerCase()}`;
}
// lastTouched: the timestamp used to pick a winner when the same card/note exists
// on both sides of a merge. updatedAt is bumped on every real change to a card
// (level/difficulty change, content edit) or note (rating, content edit); modifiedAt
// is the older notes-only field, kept as a fallback. createdAt is the last resort for
// records saved before updatedAt existed.
function lastTouched(entity) {
    return entity.updatedAt || entity.modifiedAt || entity.createdAt || 0;
}
// mergeByRecency: matches two lists of records (cards or notes) belonging to the
// same deck by a normalized identity (question text / title) and keeps whichever
// side's record was touched more recently — NOT "Drive always wins" like before.
// Records that exist on only one side pass through untouched. retagDeckId re-stamps
// any record sourced from `localList` onto the canonical (Drive) deck id.
function mergeByRecency(localList, driveList, identityFn, retagDeckId) {
    const localByIdentity = new Map();
    localList.forEach((r) => {
        const key = identityFn(r);
        if (!localByIdentity.has(key))
            localByIdentity.set(key, r);
    });
    const usedLocalKeys = new Set();
    const out = [];
    driveList.forEach((dr) => {
        const key = identityFn(dr);
        const lr = localByIdentity.get(key);
        if (lr) {
            usedLocalKeys.add(key);
            out.push(lastTouched(lr) > lastTouched(dr) ? (retagDeckId ? { ...lr, deckId: retagDeckId } : lr) : dr);
        }
        else {
            out.push(dr);
        }
    });
    localList.forEach((lr) => {
        const key = identityFn(lr);
        if (!usedLocalKeys.has(key)) {
            usedLocalKeys.add(key);
            out.push(retagDeckId ? { ...lr, deckId: retagDeckId } : lr);
        }
    });
    return out;
}
function mergeBackups(localDecks, localCards, localNotes, driveDecks, driveCards, driveNotes) {
    const driveByKey = new Map(driveDecks.map((d) => [deckKey(d), d]));
    const resultDecks = [];
    const resultCards = [];
    const resultNotes = [];
    const usedDriveDeckIds = new Set();
    for (const ld of localDecks) {
        const dd = driveByKey.get(deckKey(ld));
        if (dd) {
            // Same category + name — same deck. Drive's deck record is kept as canonical
            // (deck metadata itself isn't versioned); cards/notes merge with whichever
            // side was touched more recently winning on duplicates.
            usedDriveDeckIds.add(dd.id);
            resultDecks.push(dd);
            const driveDeckCards = driveCards.filter((c) => c.deckId === dd.id);
            const localDeckCards = localCards.filter((c) => c.deckId === ld.id);
            // [Separate card sets — 2026-12-07] Identity = mode + question text, so an MCQ card
            // and a Writing card that happen to share the same question stay two separate
            // cards instead of one overwriting the other.
            mergeByRecency(localDeckCards, driveDeckCards, (c) => `${cardMode(c)}|||${(c.question || '').trim().toLowerCase()}`, dd.id)
                .forEach((c) => resultCards.push(c));
            const driveDeckNotes = (driveNotes || []).filter((n) => n.deckId === dd.id);
            const localDeckNotes = (localNotes || []).filter((n) => n.deckId === ld.id);
            mergeByRecency(localDeckNotes, driveDeckNotes, (n) => n.contentType === 'rich' ? n.id : (n.title || '').trim().toLowerCase(), dd.id)
                .forEach((n) => resultNotes.push(n));
        }
        else {
            // No match by category+name — local-only deck, kept as-is (even if the name
            // matches a Drive deck under a different category).
            resultDecks.push(ld);
            localCards.filter((c) => c.deckId === ld.id).forEach((c) => resultCards.push(c));
            (localNotes || []).filter((n) => n.deckId === ld.id).forEach((n) => resultNotes.push(n));
        }
    }
    for (const dd of driveDecks) {
        if (usedDriveDeckIds.has(dd.id))
            continue;
        resultDecks.push(dd);
        driveCards.filter((c) => c.deckId === dd.id).forEach((c) => resultCards.push(c));
        (driveNotes || []).filter((n) => n.deckId === dd.id).forEach((n) => resultNotes.push(n));
    }
    return { decks: resultDecks, cards: resultCards, notes: resultNotes };
}
// validateBackupShape: rejects a backup file/Drive payload that's missing decks/cards, so a corrupt file can't wipe your data.
// notes is optional in the shape check — older backups made before notes existed
// simply won't have any, and that's fine, not corruption.
function validateBackupShape(obj) {
    if (!obj || typeof obj !== 'object')
        return 'File is not valid JSON.';
    if (!Array.isArray(obj.decks) || !Array.isArray(obj.cards))
        return 'This file is missing decks or cards — it may not be a Flashcard Drill backup.';
    return null;
}
// formatTimestamp: turns a stored date into the "today, 3:45 PM" style text shown next to backup buttons.
function formatTimestamp(iso) {
    if (!iso)
        return 'never';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()))
        return 'never';
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    const datePart = sameDay ? 'today' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const timePart = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return `${datePart}, ${timePart}`;
}
// ===== FUNCTIONS: GOOGLE SIGN-IN / DRIVE (search: FUNCTIONS: GOOGLE SIGN-IN) =====
export default function FlashcardDrillApp() {
    const [loaded, setLoaded] = useState(false);
    const [view, setView] = useState('home'); // home | newDeck | importChoice | importCardsChoice | importNotesChoice | import | deck | settings | practice | practiceAllModes | raceSetup
    const [decks, setDecks] = useState([]);
    const [cards, setCards] = useState([]);
    const [notes, setNotes] = useState([]);
    const [cycleSize, setCycleSize] = useState(10);
    const [selectedDeckId, setSelectedDeckId] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeCategory, setActiveCategory] = useState('All'); // Home screen category filter chips
    // new deck screen state
    const [newDeckName, setNewDeckName] = useState('');
    const [newDeckCategory, setNewDeckCategory] = useState('');
    // import screen state
    const [importText, setImportText] = useState('');
    const [parsedPreview, setParsedPreview] = useState(null);
    const [importMode, setImportMode] = useState('add'); // add | replace
    const [importOrigin, setImportOrigin] = useState('deck'); // 'deck' (Import More / per-deck Paste) | 'home' (Home screen Import button, via type chooser) — controls where the Back button on import/noteImport lands
    const cardFileInputRef = useRef(null);
    // settings screen state
    const [cycleSizeDraft, setCycleSizeDraft] = useState('10');
    const [fontSizePx, setFontSizePx] = useState(18);
    // [2026-12-27] follow the device until the user picks
    const [darkMode, setDarkMode] = useState(() => !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches));
    // Desktop only: the sidebar can be hidden. Remembered per browser.
    const [sidebarHidden, setSidebarHidden] = useState(false);
    const [immersive, setImmersive] = useState(false); // markdown/HTML notes; rich notes handle it in NoteEditor
    useEffect(() => {
        window.storage.get(SIDEBAR_HIDDEN_KEY, false).then((r) => setSidebarHidden(r.value === 'true')).catch(() => { });
    }, []);
    function toggleSidebar() {
        const next = !sidebarHidden;
        setSidebarHidden(next);
        window.storage.set(SIDEBAR_HIDDEN_KEY, String(next), false).catch(() => { });
    }
    const [confirmReset, setConfirmReset] = useState(false);
    // backup & restore state
    const [lastLocalBackupAt, setLastLocalBackupAt] = useState(null);
    const [lastDriveBackupAt, setLastDriveBackupAt] = useState(null);
    const [googleSignedIn, setGoogleSignedIn] = useState(false);
    const [googleEmail, setGoogleEmail] = useState(null);
    const [driveSignedOutByUser, setDriveSignedOutByUser] = useState(false);
    // hasSignedInBefore: true once a real explicit Google sign-in has ever
    // succeeded on this browser. Kept for informational/telemetry purposes —
    // no longer gates whether a silent check is attempted (that used to matter
    // to avoid flashing Google's own UI; checkServerSession never shows any
    // Google UI at all, so there's nothing to avoid). Reset to false whenever
    // manual sign-out wipes storage. Added 2026-07-23, see CONTEXT.md.
    const [hasSignedInBefore, setHasSignedInBefore] = useState(false);
    const [driveAccessToken, setDriveAccessToken] = useState(null);
    // driveBackendMissing: true only if /api/auth/token comes back 404, meaning
    // the /functions/api/auth/* Pages Functions aren't deployed on this host —
    // surfaced as a setup notice on the Backup screen (see driveConfigured below).
    const [driveBackendMissing, setDriveBackendMissing] = useState(false);
    const [driveBusy, setDriveBusy] = useState(false);
    const [driveNotice, setDriveNotice] = useState(null); // { tone: 'error'|'success'|'info', text }
    const [pendingRestore, setPendingRestore] = useState(null); // { source: 'file'|'drive', payload }
    const [signInSyncPrompt, setSignInSyncPrompt] = useState(null); // { drivePayload } — shown only when local decks already exist at sign-in
    const [confirmSignOut, setConfirmSignOut] = useState(false); // gates handleGoogleSignOut behind an "are you sure" step — shared by both entry points (Settings, Backup screen)
    const [signOutBusy, setSignOutBusy] = useState(false); // spans the whole sign-out operation (last backup + revoke + local wipe), not just driveBackupNow's own driveBusy window
    // pendingTokenRequestRef: the in-flight Promise for a /api/auth/token call, so
    // a mount-time check racing the 45-min background refresh (or online-reconnect)
    // reuses the same request instead of firing a second one.
    const pendingTokenRequestRef = useRef(null);
    const restoreFileInputRef = useRef(null);
    const silentSignInAttemptedRef = useRef(false);
    // [2027-01-01] Keep-style sync (see sync.js)
    const [syncReady, setSyncReady] = useState(false);
    const syncRef = useRef({ running: null, stopped: false, live: null });
    const skipNextHistoryPushRef = useRef(false); // true while applying a popstate — avoids re-pushing the entry we just popped
    const practiceDirtyRef = useRef(false); // true once any card is answered this practice session
    const hintUsedRef = useRef(false);
    const positionRef = useRef(0); // questions shown in this session
    const questionShownAtRef = useRef(null); // timestamp the current question appeared, for difficulty timing
    const cardsRef = useRef(cards); // always-current mirror of `cards`, read inside effects that must NOT re-run just because card metadata (sr/difficulty) changed — see the options-regen effect below
    cardsRef.current = cards;
    // driveFileIdCacheRef: filename -> Drive file id, populated by driveListAppFiles
    // (the one files.list call at sign-in) and by every upload/create response after
    // that, so repeat writes to the same file (decks.json, a deck's cards.json, etc.)
    // don't need a separate lookup call first. Not React state — nothing renders off
    // it, it's pure bookkeeping for FUNCTIONS: GOOGLE SIGN-IN below.
    const driveFileIdCacheRef = useRef({});
    // deckSyncMetaRef: per-deck { cardsModifiedTime, notesModifiedTime } — the Drive
    // modifiedTime this device last saw (pushed OR pulled) for each deck's sharded
    // files. Lets FUNCTION: RESTORE ON SIGN-IN skip re-fetching a deck whose Drive
    // files haven't changed since last time. Mirrored to BACKUP_META_KEY via
    // persistBackupMeta so it survives a reload; loaded back into this ref on mount.
    const deckSyncMetaRef = useRef({});
    // deletedDeckIdsRef: deck ids deliberately deleted locally (deleteDeck/
    // deleteCategory) whose removal hasn't been confirmed gone from Drive's
    // decks.json yet. Deletions deliberately skip auto-backup (see deleteDeck),
    // so this is what lets a *later* decks.json write (auto or full) still know
    // to drop that deck rather than reviving it from Drive's copy — see
    // buildMergedDecksForUpload / FUNCTION: BACK UP TO DRIVE. Mirrored to
    // BACKUP_META_KEY via persistBackupMeta so it survives a reload; loaded back
    // into this ref on mount, same pattern as deckSyncMetaRef.
    const deletedDeckIdsRef = useRef([]);
    // Edit Zone (Settings → Categories → Decks → Cards) state
    const [editZoneLevel, setEditZoneLevel] = useState('categories'); // 'categories' | 'decks' | 'cards'
    const [editZoneCategory, setEditZoneCategory] = useState(null);
    const [editZoneDeckId, setEditZoneDeckId] = useState(null);
    const [editZoneQuery, setEditZoneQuery] = useState('');
    const [editZoneNotice, setEditZoneNotice] = useState('');
    const [renamingCategory, setRenamingCategory] = useState(null);
    const [renameCategoryDraft, setRenameCategoryDraft] = useState('');
    const [renamingDeckId, setRenamingDeckId] = useState(null);
    const [renameDeckDraft, setRenameDeckDraft] = useState('');
    const [confirmDeleteCategory, setConfirmDeleteCategory] = useState(null);
    const [confirmDeleteDeckId, setConfirmDeleteDeckId] = useState(null);
    const [editingCardId, setEditingCardId] = useState(null);
    const [editingCardDraft, setEditingCardDraft] = useState('');
    const [editingCardError, setEditingCardError] = useState('');
    const [confirmDeleteCardId, setConfirmDeleteCardId] = useState(null);
    const [thinkTimeDeckId, setThinkTimeDeckId] = useState(null);
    const [thinkTimeCategoryKey, setThinkTimeCategoryKey] = useState(null);
    // Notes feature state (Deck > Notes, for studying)
    const [noteSort, setNoteSort] = useState('modified'); // modified | new | old | due | undue
    const [selectedNoteId, setSelectedNoteId] = useState(null);
    const [noteImportTitle, setNoteImportTitle] = useState('');
    const [noteImportBody, setNoteImportBody] = useState('');
    const [noteImportContentType, setNoteImportContentType] = useState('markdown');
    const noteFileInputRef = useRef(null);
    // Notes feature state (Settings > Edit Zone > Notes, for editing/deleting)
    const [editZoneNoteQuery, setEditZoneNoteQuery] = useState('');
    const [editingNoteId, setEditingNoteId] = useState(null);
    const [editingNoteTitleDraft, setEditingNoteTitleDraft] = useState('');
    const [editingNoteBodyDraft, setEditingNoteBodyDraft] = useState('');
    const [confirmDeleteNoteId, setConfirmDeleteNoteId] = useState(null);
    const [thinkTimeStrongDraft, setThinkTimeStrongDraft] = useState('0');
    const [thinkTimeGoodDraft, setThinkTimeGoodDraft] = useState('0');
    // practice session state
    const [cycles, setCycles] = useState([]);
    const [cycleIndex, setCycleIndex] = useState(0);
    const [cycleOrder, setCycleOrder] = useState([]);
    const [cardPos, setCardPos] = useState(0);
    const [missedSet, setMissedSet] = useState(new Set());
    const [roundNumber, setRoundNumber] = useState(1);
    const [phase, setPhase] = useState('question'); // question | cycleComplete | roundComplete | allClear
    const [currentOptions, setCurrentOptions] = useState([]);
    // [2026-12-27] wrong picks stay marked until the next question
    const [wrongPicks, setWrongPicks] = useState([]);
    useEffect(() => setWrongPicks([]), [currentOptions]);
    // [2026-12-27] keys 1-4 pick an MCQ option
    // [2026-12-28] upload waiting reviews when not mid-practice.
    useEffect(() => {
        if (googleSignedIn && (view !== 'practice' || phase === 'allClear') && pendingCount())
            syncHistory(getDriveAccessToken, googleEmail);
    }, [view, phase, googleSignedIn, cards]);
    // Move rows that an earlier build stored on the cards into the queue.
    useEffect(() => {
        if (!cards.some((c) => c.events))
            return;
        cards.forEach((c) => (c.events || []).forEach(([t, result, sec, from, to, score]) => addReview({ ...reviewRow(c, (decks.find((d) => d.id === c.deckId) || {}).name || '', result, to, { sec, score }), id: `${c.id}-${t}`, t, from })));
        persistCards(cards.map(({ events, ...c }) => c));
    }, [cards]);
    useEffect(() => {
        const onKey = (e) => {
            if (view !== 'practice' || phase !== 'question' || showSolutionReveal || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !/^[1-4]$/.test(e.key) || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))
                return;
            if (currentCard && (forceMcq || !isTypingCard(currentCard)))
                handleOptionClick(Number(e.key) - 1);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });
    const [firstAttempt, setFirstAttempt] = useState(true);
    const [flashWrongIdx, setFlashWrongIdx] = useState(null);
    const [flashCorrectIdx, setFlashCorrectIdx] = useState(null);
    const [showHint, setShowHint] = useState(false);
    const [showSolutionReveal, setShowSolutionReveal] = useState(false); // post-correct-answer solution step, only when the card has a #solution
    // [Previous change — Cards Writing Mode, comment expanded 2026-12-07] writeMode is the
    // single switch for "which card set am I in": false = Cards MCQ Mode, true = Cards Writing
    // Mode. It is set by the deck-choice tiles and by the Import type chooser, reset to false
    // whenever the Home screen shows (effect below), and read by every card screen to filter
    // cards by mode (see activeCardMode / cardMode). writeInput / writeWrongCount /
    // writeRevealed are the per-card typing state — reset for every new card by the
    // options-regeneration effect.
    const [writeMode, setWriteMode] = useState(false);
    const [writeInput, setWriteInput] = useState('');
    const [learnIds, setLearnIds] = useState([]);
    const [learnDone, setLearnDone] = useState(false);
    const [flaggedIds, setFlaggedIds] = useState([]);
    const [writeWrongCount, setWriteWrongCount] = useState(0);
    const [writeRevealed, setWriteRevealed] = useState(false);
    const writeInputRef = useRef(null);
    // flip-mode (traditional flashcard) state — independent of MCQ/SR entirely
    const [flipOrder, setFlipOrder] = useState([]);
    const [flipIndex, setFlipIndex] = useState(0);
    const [flipShowAnswer, setFlipShowAnswer] = useState(false);
    // whole-session (across rounds) tracking, used for spaced-repetition scheduling
    const [sessionPoolIds, setSessionPoolIds] = useState([]);
    const [sessionEverMissed, setSessionEverMissed] = useState(new Set());
    const [sessionLabel, setSessionLabel] = useState('');
    const [sessionAffectsProgress, setSessionAffectsProgress] = useState(true);
    // sessionResults: { [cardId]: { elapsedSeconds, outcome } } — one entry per card the
    // moment it's FIRST answered correctly this appearance, overwritten if it reappears
    // in a later review round. Built regardless of sessionAffectsProgress (every practice
    // mode gets an end-of-session summary), only sometimes persisted to card.difficulty —
    // see FUNCTION: ANSWERING AN MCQ. Reset per session in beginSession, read by the
    // 'allClear' phase's Session Summary screen.
    const [sessionResults, setSessionResults] = useState({});
    // [2026-12-22] sessionMoves: how many Writing-Mode cards changed phase during THIS session
    // ('toWriting' = MCQ phase cleared, 'learned' = Day 60 cleared). Shown as a banner on the
    // Session Summary. Reset in beginSession.
    const [sessionMoves, setSessionMoves] = useState({ toWriting: 0, learned: 0 });
    const [selectedDifficultyTier, setSelectedDifficultyTier] = useState(null); // 'strong' | 'good' | 'weak' | 'incorrect'
    const [sheetFilterIds, setSheetFilterIds] = useState(null); // null = whole deck; array = restrict to these ids
    const [returnView, setReturnView] = useState('home');
    const [sessionOrder, setSessionOrder] = useState('random'); // order used for the CURRENT session's rounds (Review Due uses the deck's saved order; Flashcards Race uses the ephemeral picker below)
    // ===== FLASHCARDS RACE STATE (search: FLASHCARDS RACE STATE) =====
    // Everything below is ephemeral — never persisted to window.storage or Drive.
    // raceOrderChoice: the practice-order dropdown on the Practice All / Practice by
    // Difficulty entry screens — resets to 'random' every time that section is opened.
    const [raceOrderChoice, setRaceOrderChoice] = useState('random');
    const [racePendingPoolIds, setRacePendingPoolIds] = useState([]); // pool queued up for the raceSetup (time entry) screen
    const [racePendingLabel, setRacePendingLabel] = useState('');
    const [racePendingReturnView, setRacePendingReturnView] = useState('deck'); // where raceSetup's back button + the eventual race session return to
    const [racePendingOrder, setRacePendingOrder] = useState('random');
    const [raceDurationDraft, setRaceDurationDraft] = useState('120');
    const [forceMcq, setForceMcq] = useState(false); // options even for typing cards
    const [raceActive, setRaceActive] = useState(false); // true only while the CURRENT practice session is a Race
    const [raceSecondsLeft, setRaceSecondsLeft] = useState(0);
    useEffect(() => {
        (async () => {
            try {
                const res = await window.storage.get(DECKS_KEY, false);
                if (res && res.value)
                    setDecks(JSON.parse(res.value));
            }
            catch (e) { }
            try {
                const res = await window.storage.get(CARDS_KEY, false);
                if (res && res.value)
                    setCards(JSON.parse(res.value));
            }
            catch (e) { }
            try {
                const res = await window.storage.get(NOTES_KEY, false);
                if (res && res.value)
                    setNotes(JSON.parse(res.value));
            }
            catch (e) { }
            try {
                const res = await window.storage.get(SETTINGS_KEY, false);
                if (res && res.value) {
                    const s = JSON.parse(res.value);
                    if (s.cycleSize) {
                        setCycleSize(s.cycleSize);
                        setCycleSizeDraft(String(s.cycleSize));
                    }
                }
            }
            catch (e) { }
            try {
                const res = await window.storage.get(FONT_SIZE_KEY, false);
                if (res && res.value) {
                    const px = parseInt(res.value, 10);
                    if (px && px >= 12 && px <= 28)
                        setFontSizePx(px);
                }
            }
            catch (e) { }
            try {
                const res = await window.storage.get(DARK_MODE_KEY, false);
                if (res && res.value)
                    setDarkMode(res.value === 'true');
            }
            catch (e) { }
            try {
                const res = await window.storage.get(BACKUP_META_KEY, false);
                if (res && res.value) {
                    const m = JSON.parse(res.value);
                    if (m.lastLocalBackupAt)
                        setLastLocalBackupAt(m.lastLocalBackupAt);
                    if (m.lastDriveBackupAt)
                        setLastDriveBackupAt(m.lastDriveBackupAt);
                    if (m.googleEmail)
                        setGoogleEmail(m.googleEmail);
                    if (typeof m.driveSignedOutByUser === 'boolean')
                        setDriveSignedOutByUser(m.driveSignedOutByUser);
                    if (typeof m.hasSignedInBefore === 'boolean')
                        setHasSignedInBefore(m.hasSignedInBefore);
                    if (m.deckSync && typeof m.deckSync === 'object')
                        deckSyncMetaRef.current = m.deckSync;
                    if (Array.isArray(m.deletedDeckIds))
                        deletedDeckIdsRef.current = m.deletedDeckIds;
                }
            }
            catch (e) { }
            setLoaded(true);
        })();
    }, []);
    // ===== FUNCTIONS: SAVE TO STORAGE (search: FUNCTIONS: SAVE TO STORAGE) =====
    // persistDecks / persistCards / persistSettings / persistFontSize /
    // persistDarkMode / persistBackupMeta: every one of these does the same
    // two things — update on-screen state, then write to local storage so it
    // survives closing the tab. If you add a new setting, copy this pattern.
    async function persistDecks(next) {
        setDecks(next);
        try {
            await window.storage.set(DECKS_KEY, JSON.stringify(next), false);
        }
        catch (e) { }
    }
    async function persistCards(next) {
        setCards(next);
        try {
            await window.storage.set(CARDS_KEY, JSON.stringify(next), false);
        }
        catch (e) { }
    }
    async function persistNotes(next) {
        setNotes(next);
        try {
            await window.storage.set(NOTES_KEY, JSON.stringify(next), false);
        }
        catch (e) { }
    }
    async function persistSettings(nextCycleSize) {
        setCycleSize(nextCycleSize);
        try {
            await window.storage.set(SETTINGS_KEY, JSON.stringify({ cycleSize: nextCycleSize }), false);
        }
        catch (e) { }
    }
    async function persistFontSize(px) {
        const clamped = Math.max(12, Math.min(28, px));
        setFontSizePx(clamped);
        try {
            await window.storage.set(FONT_SIZE_KEY, String(clamped), false);
        }
        catch (e) { }
    }
    async function persistDarkMode(next) {
        setDarkMode(next);
        try {
            await window.storage.set(DARK_MODE_KEY, String(next), false);
        }
        catch (e) { }
    }
    async function persistBackupMeta(patch) {
        const next = {
            lastLocalBackupAt,
            lastDriveBackupAt,
            googleEmail,
            driveSignedOutByUser,
            hasSignedInBefore,
            deckSync: deckSyncMetaRef.current,
            deletedDeckIds: deletedDeckIdsRef.current,
            ...patch,
        };
        if ('lastLocalBackupAt' in patch)
            setLastLocalBackupAt(patch.lastLocalBackupAt);
        if ('lastDriveBackupAt' in patch)
            setLastDriveBackupAt(patch.lastDriveBackupAt);
        if ('googleEmail' in patch)
            setGoogleEmail(patch.googleEmail);
        if ('driveSignedOutByUser' in patch)
            setDriveSignedOutByUser(patch.driveSignedOutByUser);
        if ('hasSignedInBefore' in patch)
            setHasSignedInBefore(patch.hasSignedInBefore);
        if ('deckSync' in patch)
            deckSyncMetaRef.current = patch.deckSync;
        if ('deletedDeckIds' in patch)
            deletedDeckIdsRef.current = patch.deletedDeckIds;
        try {
            await window.storage.set(BACKUP_META_KEY, JSON.stringify(next), false);
        }
        catch (e) { }
    }
    // recordDeckSyncMeta: merges a { cardsModifiedTime?, notesModifiedTime? } patch
    // for one deck into deckSyncMetaRef and persists it. Called after every Drive
    // write AND every Drive read of a deck's cards/notes files, so the bookkeeping
    // always reflects the most recent modifiedTime this device has actually seen —
    // see FUNCTION: RESTORE ON SIGN-IN for how it's used to skip unchanged decks.
    function recordDeckSyncMeta(deckId, patch) {
        const nextDeckSync = { ...deckSyncMetaRef.current, [deckId]: { ...deckSyncMetaRef.current[deckId], ...patch } };
        persistBackupMeta({ deckSync: nextDeckSync });
    }
    // ---------- Local backup (fully works right here in the preview) ----------
    // ===== FUNCTIONS: LOCAL BACKUP FILE (search: FUNCTIONS: LOCAL BACKUP FILE) =====
    // downloadLocalBackup: saves a .json file to the device. Change the
    // filename format (currently flashdrill-backup-YYYY-MM-DD.json) below.
    function downloadLocalBackup() {
        const payload = buildBackupPayload(decks, cards, notes, { cycleSize });
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const stamp = todayStr();
        a.href = url;
        a.download = `flashdrill-backup-${stamp}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        persistBackupMeta({ lastLocalBackupAt: new Date().toISOString() });
        setDriveNotice({ tone: 'success', text: 'Backup file downloaded.' });
    }
    function triggerRestoreFilePicker() {
        if (restoreFileInputRef.current)
            restoreFileInputRef.current.click();
    }
    // handleRestoreFileSelected / applyPendingRestore: reads an uploaded backup file and, after your confirmation, replaces local decks/cards with it.
    function handleRestoreFileSelected(e) {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file)
            return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(reader.result);
                const err = validateBackupShape(parsed);
                if (err) {
                    setDriveNotice({ tone: 'error', text: err });
                    return;
                }
                setPendingRestore({ source: 'file', payload: parsed });
            }
            catch (err) {
                setDriveNotice({ tone: 'error', text: 'Could not read that file — make sure it\'s an unedited backup JSON.' });
            }
        };
        reader.onerror = () => setDriveNotice({ tone: 'error', text: 'Could not read that file.' });
        reader.readAsText(file);
    }
    function applyPendingRestore() {
        if (!pendingRestore)
            return;
        const { payload } = pendingRestore;
        persistDecks(Array.isArray(payload.decks) ? payload.decks : []);
        persistCards(Array.isArray(payload.cards) ? payload.cards : []);
        persistNotes(Array.isArray(payload.notes) ? payload.notes : []);
        if (payload.settings) {
            persistSettings(payload.settings.cycleSize || cycleSize);
        }
        setPendingRestore(null);
        setDriveNotice({ tone: 'success', text: 'Restore complete.' });
        setSelectedDeckId(null);
    }
    // ---------- Google Sign-In + Drive backup ----------
    // ===== FUNCTIONS: GOOGLE DRIVE CONNECTION (search: FUNCTIONS: GOOGLE DRIVE CONNECTION) =====
    // Auth lives entirely behind the Cloudflare Pages Functions under /api/auth/*
    // (see /functions/api/auth/*.js) using a real OAuth authorization-code flow
    // with a server-held refresh token. The client never sees a client ID/secret
    // and never talks to Google for sign-in — it only ever calls its own
    // /api/auth/* endpoints. This is what makes "stay signed in" survive any
    // length of browser closure, not just under an hour — see "Google sign-in
    // persistence" in CONTEXT.md.
    // driveConfigured: false only if /api/auth/token has come back 404, meaning
    // the Functions aren't deployed on this host yet.
    async function syncToken() {
        try {
            const c = JSON.parse((await window.storage.get(DRIVE_TOKEN_CACHE_KEY, false)).value);
            if (c.expiresAt - 120000 > Date.now())
                return c.token;
        }
        catch (e) { }
        return getDriveAccessToken();
    }
    // runSync: one sync at a time; a call during a run queues one more.
    function runSync() {
        const box = syncRef.current;
        if (box.running) {
            box.again = true;
            return box.running;
        }
        box.running = (async () => {
            try {
                do {
                    box.again = false;
                    const token = await syncToken();
                    if (!token || box.stopped)
                        break;
                    await syncOnce({
                        load: async () => { try {
                            return JSON.parse((await window.storage.get('flashdrill:v2:sync', false)).value);
                        }
                        catch (e) {
                            return {};
                        } },
                        save: (st) => window.storage.set('flashdrill:v2:sync', JSON.stringify(st), false),
                        list: () => driveListAppFiles(token),
                        get: (id) => driveFetchJson(token, id),
                        put: (name, data) => driveUploadNamedFile(token, name, data),
                        remove: (name, id) => driveDeleteNamedFile(token, name, id),
                        read: () => box.live,
                        canApply: () => box.live.canApply,
                        stopped: () => box.stopped,
                        apply: (d, c, n) => { box.live = { ...box.live, decks: d, cards: c, notes: n }; persistDecks(d); persistCards(c); persistNotes(n); },
                        settings: (x) => { if (x) {
                            applyDayStart(x.dayStart);
                            if (x.cycleSize) {
                                persistSettings(x.cycleSize);
                                setCycleSizeDraft(String(x.cycleSize));
                            }
                        } },
                    });
                } while (box.again && !box.stopped);
            }
            catch (e) { } // offline or Drive error: the next tick retries
            box.running = null;
        })();
        return box.running;
    }
    // Refreshed every render, so a running sync always merges with the latest data.
    syncRef.current.live = { decks, cards, notes, deletedDecks: deletedDeckIdsRef.current,
        canApply: ['home', 'deck', 'deckChoice', 'notes', 'settings', 'backup', 'sheet'].includes(view) && !signInSyncPrompt && !pendingRestore };
    syncRef.current.run = runSync;
    const syncOn = syncReady && googleSignedIn && !signInSyncPrompt;
    // shortly after any change or screen switch
    useEffect(() => {
        if (!syncOn)
            return;
        syncRef.current.stopped = false;
        const t = setTimeout(() => syncRef.current.run(), 2000);
        return () => clearTimeout(t);
    }, [syncOn, decks, cards, notes, view]);
    // on open, on return to the app, on reconnect, and every 30s while visible
    useEffect(() => {
        if (!syncOn)
            return;
        const go = () => { if (document.visibilityState === 'visible')
            syncRef.current.run(); };
        go();
        const t = setInterval(go, 30000);
        // also runs when leaving the app, to push the last change
        const flip = () => syncRef.current.run();
        window.addEventListener('focus', go);
        window.addEventListener('online', go);
        document.addEventListener('visibilitychange', flip);
        return () => {
            clearInterval(t);
            window.removeEventListener('focus', go);
            window.removeEventListener('online', go);
            document.removeEventListener('visibilitychange', flip);
        };
    }, [syncOn]);
    function driveConfigured() {
        return !driveBackendMissing;
    }
    // fetchServerDriveToken: asks OUR backend for a fresh Google Drive access
    // token. The backend holds the refresh token — never the browser — and mints
    // a new ~1hr access token from it on every call, invisibly, with no Google UI
    // involved and no dependence on any browser-held Google session. Resolves to
    // null if there's no server session (never signed in, or signed out/expired).
    // Throws only on a genuine network/server error.
    async function fetchServerDriveToken() {
        let res;
        try {
            res = await fetch('/api/auth/token', { credentials: 'same-origin' });
        }
        catch (e) {
            throw new Error('token-fetch-failed');
        }
        if (res.status === 404) {
            // /functions/api/auth/* isn't deployed on this host yet.
            setDriveBackendMissing(true);
            return null;
        }
        if (res.status === 401) {
            return null; // no session — never signed in, or signed out/revoked
        }
        if (!res.ok)
            throw new Error('token-fetch-failed');
        const data = await res.json();
        if (!data || !data.access_token)
            return null;
        const expiresInSec = Number(data.expires_in) || 3600;
        persistDriveTokenCache(data.access_token, Date.now() + expiresInSec * 1000);
        return data;
    }
    // getDriveAccessToken: every call site that used to call requestDriveToken()
    // now calls this. There's no popup/consent path here at all any more — that
    // only happens during the full-page redirect kicked off by handleGoogleSignIn
    // below. Dedupes concurrent callers so a mount check racing the 45-min
    // refresh timer doesn't fire two requests at once.
    async function getDriveAccessToken() {
        if (pendingTokenRequestRef.current)
            return pendingTokenRequestRef.current;
        const attempt = (async () => {
            const data = await fetchServerDriveToken();
            return data ? data.access_token : null;
        })();
        pendingTokenRequestRef.current = attempt.finally(() => {
            pendingTokenRequestRef.current = null;
        });
        return pendingTokenRequestRef.current;
    }
    // persistDriveTokenCache: local-only cache of the current Drive access token and
    // when it expires. Lets a page reload reuse a token that's still good instead of
    // asking our backend again — see tryReuseCachedDriveToken. Cleared entirely
    // (along with everything else) on manual sign-out, see handleGoogleSignOut.
    async function persistDriveTokenCache(token, expiresAt) {
        try {
            await window.storage.set(DRIVE_TOKEN_CACHE_KEY, JSON.stringify({ token, expiresAt }), false);
        }
        catch (e) { }
    }
    // handleGoogleSignIn: runs when the "Continue with Google" button (home
    // screen) is clicked. A full top-level redirect to our backend's login
    // endpoint, which sends the browser on to Google's consent screen and back —
    // the page reloads on return; see the mount effect below (search "gdrive=")
    // for what happens next.
    function handleGoogleSignIn() {
        window.location.href = '/api/auth/login';
    }
    // handleGoogleSignOut: a manual sign-out wipes every local trace of this app —
    // decks/cards/notes, settings, and the sign-in info — from this browser, AND
    // tells the backend to delete the server-side session (refresh token + KV
    // entry) so this browser can't silently recover it later. Google Drive itself
    // is never touched (no delete call is made against the backup file), so the
    // next sign-in on any device can restore from it. Runs one last silent backup
    // first (best-effort, using the token we already have) so nothing created
    // since the last backup is lost once local storage is cleared below.
    // [AI key] two-way sync of gemini-key.json. Returns true only if Drive was reached.
    async function syncGeminiKey(given) {
        try {
            const token = given || (googleSignedIn ? await getDriveAccessToken() : null);
            if (!token)
                return false;
            await syncKey({
                read: async () => { const id = await driveFindFileIdByName(token, KEY_FILE); return id ? driveFetchJson(token, id) : null; },
                write: (value) => driveUploadNamedFile(token, KEY_FILE, value),
            });
            return true;
        }
        catch (e) {
            return false;
        }
    }
    async function handleGoogleSignOut() {
        setSignOutBusy(true);
        try {
            // [AI key] upload before the local wipe; never wait more than 10s.
            await Promise.race([syncGeminiKey(), new Promise((resolve) => setTimeout(resolve, 10000))]);
            // [2026-12-28] send waiting reviews before signing out; unsent ones stay queued.
            await Promise.race([syncHistory(getDriveAccessToken, googleEmail), new Promise((resolve) => setTimeout(resolve, 10000))]);
            if (driveAccessToken) {
                try {
                    // Best-effort only — sign-out must never hang waiting on Drive.
                    await Promise.race([
                        runSync(), // [2027-01-01] merge, don't overwrite
                        new Promise((resolve) => setTimeout(resolve, 10000)),
                    ]);
                }
                catch (e) { }
            }
            try {
                // Revokes the refresh token with Google and deletes the KV session —
                // see /functions/api/auth/logout.js. Best-effort: the local wipe
                // below still runs even if this fails or the network is down.
                await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
            }
            catch (e) { }
            // Record the explicit sign-out before attempting the wipe below, so that even
            // if the wipe only partly succeeds, checkServerSession still won't reuse the
            // old session on the next load.
            await persistBackupMeta({ driveSignedOutByUser: true });
            syncRef.current.stopped = true; // before the wipe, so it never counts as deleting
            // Wipe every key this app has written to localStorage (private scope only —
            // window.storage is never called with shared:true elsewhere in this app).
            try {
                const listed = await window.storage.list('', false);
                const keys = (listed && listed.keys) || [];
                await Promise.all(keys.map((k) => window.storage.delete(k, false).catch(() => { })));
            }
            catch (e) { }
            setDecks([]);
            setCards([]);
            setNotes([]);
// [Long Answer + AI] sign-out removes the API key.
            forgetKey();
            setCycleSize(10);
            setCycleSizeDraft('10');
            setFontSizePx(18);
            setDarkMode(false);
            setDriveAccessToken(null);
            setGoogleSignedIn(false);
            setGoogleEmail(null);
            setDriveSignedOutByUser(false);
            setHasSignedInBefore(false);
            setLastLocalBackupAt(null);
            setLastDriveBackupAt(null);
            setDriveNotice(null);
            setSelectedDeckId(null);
            setConfirmSignOut(false);
            setView('home');
        }
        finally {
            // Always clears, even if something above throws unexpectedly — the Log Out
            // button must never get stuck showing "Logging out…" forever.
            setSignOutBusy(false);
        }
    }
    // captureGoogleEmailIfMissing: fetches and persists the account email if we
    // don't have it yet. Called opportunistically after every successful token
    // acquisition. Works because /api/auth/login requests the (non-sensitive)
    // openid/email scopes alongside drive.appdata — see /functions/api/auth/login.js.
    async function captureGoogleEmailIfMissing(token) {
        if (googleEmail || !token)
            return;
        try {
            const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.ok) {
                const info = await res.json();
                if (info.email)
                    persistBackupMeta({ googleEmail: info.email });
            }
        }
        catch (e) { }
    }
    // tryReuseCachedDriveToken: on load, before ever asking our backend for
    // anything, check whether we already have an access token saved from earlier
    // that hasn't expired yet (2 min safety buffer). If so, use it directly and
    // skip a network call entirely. Returns true if it reused a token.
    async function tryReuseCachedDriveToken() {
        try {
            const res = await window.storage.get(DRIVE_TOKEN_CACHE_KEY, false);
            if (!res || !res.value)
                return false;
            const cached = JSON.parse(res.value);
            if (cached && cached.token && cached.expiresAt && cached.expiresAt - 120000 > Date.now()) {
                setDriveAccessToken(cached.token);
                setGoogleSignedIn(true);
                captureGoogleEmailIfMissing(cached.token);
                return true;
            }
        }
        catch (e) { }
        return false;
    }
    // checkServerSession: runs once when the app opens (on a normal reload — not
    // right after the OAuth redirect, which the mount effect below handles
    // separately), and again on 'online' after a connectivity gap. Asks our
    // backend for a token; no session just means "not signed in" — show
    // "Continue with Google" and move on, no error shown. Deliberately does NOT
    // run the sign-in sync/merge prompt — that's a one-time setup decision, only
    // triggered right after a fresh OAuth round trip.
    async function checkServerSession() {
        if (driveSignedOutByUser)
            return null;
        try {
            const token = await getDriveAccessToken();
            if (!token)
                return null;
            setDriveAccessToken(token);
            setGoogleSignedIn(true);
            persistBackupMeta({ hasSignedInBefore: true });
            captureGoogleEmailIfMissing(token);
            return token;
        }
        catch (e) {
            return null;
        }
    }
    // driveListAppFiles: lists every file in the app's hidden Drive folder in one
    // request — id, name, modifiedTime for each. Populates driveFileIdCacheRef so
    // later uploads in the same flow skip a separate per-file lookup, and gives
    // FUNCTION: RESTORE ON SIGN-IN what it needs to decide which per-deck files
    // actually changed since last sync. Returns a Map keyed by filename.
    async function driveListAppFiles(token) {
        const res = await fetch(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name,modifiedTime)&pageSize=1000`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok)
            throw new Error('drive-list-failed');
        const data = await res.json();
        const byName = new Map();
        (data.files || []).forEach((f) => {
            byName.set(f.name, f);
            driveFileIdCacheRef.current[f.name] = f.id;
        });
        return byName;
    }
    // driveFindFileIdByName: id for one named file — cache hit if driveListAppFiles
    // or a prior upload already saw it this session, else a single targeted lookup.
    async function driveFindFileIdByName(token, filename) {
        if (driveFileIdCacheRef.current[filename])
            return driveFileIdCacheRef.current[filename];
        const q = encodeURIComponent(`name='${filename}'`);
        const res = await fetch(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok)
            throw new Error('drive-list-failed');
        const data = await res.json();
        const id = data.files && data.files.length ? data.files[0].id : null;
        if (id)
            driveFileIdCacheRef.current[filename] = id;
        return id;
    }
    // driveUploadNamedFile: writes one JSON file to the app's hidden Drive folder —
    // creates it (POST) the first time, overwrites in place (PATCH) after. This is
    // the sharded-file replacement for the old single-file multipart upload that
    // used to live inline in driveBackupNow. Returns {id, modifiedTime} (requested
    // via `fields=`) so callers can cache the id and record Drive's own modifiedTime
    // — see recordDeckSyncMeta — instead of trusting the local clock.
    async function driveUploadNamedFile(token, filename, payload) {
        const existingId = await driveFindFileIdByName(token, filename);
        const metadata = { name: filename, mimeType: 'application/json', parents: existingId ? undefined : ['appDataFolder'] };
        const boundary = 'flashdrill_boundary';
        const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
            `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(payload)}\r\n--${boundary}--`;
        const url = existingId
            ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart&fields=id,modifiedTime`
            : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime';
        const res = await fetch(url, {
            method: existingId ? 'PATCH' : 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
            body,
        });
        if (!res.ok)
            throw new Error('drive-upload-failed');
        const result = await res.json();
        if (result && result.id)
            driveFileIdCacheRef.current[filename] = result.id;
        return result;
    }
    // driveDeleteNamedFile: best-effort delete of one named file, by id if already
    // known (idHint) to skip a lookup. Used only for orphan cleanup — see
    // cleanupOrphanedDeckFiles / "Open edge case" in CONTEXT.md.
    async function driveDeleteNamedFile(token, filename, idHint) {
        try {
            const id = idHint !== undefined ? idHint : await driveFindFileIdByName(token, filename);
            if (!id)
                return;
            await fetch(`https://www.googleapis.com/drive/v3/files/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
            delete driveFileIdCacheRef.current[filename];
        }
        catch (e) { }
    }
    // driveFetchJson: downloads and parses one Drive file's content by id.
    async function driveFetchJson(token, fileId) {
        const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok)
            throw new Error('drive-download-failed');
        return res.json();
    }
    // cleanupOrphanedDeckFiles: deletes any deck-{id}-cards.json / deck-{id}-notes.json
    // still on Drive for a deck that no longer exists in `keepDecks`. Needed because
    // whole-deck deletion deliberately skips auto-backup (same as every other
    // deletion — see FUNCTIONS: EDIT ZONE), so once files are sharded per deck, a
    // deleted deck's own files would otherwise never get cleaned up. Runs as part of
    // sign-in reconciliation rather than at delete time, so deletions keep their
    // existing "nothing reaches Drive until a manual/auto backup" behavior — see
    // "Open edge case" in CONTEXT.md. Best-effort: a failed cleanup just leaves a
    // harmless orphaned file for next time.
    async function cleanupOrphanedDeckFiles(token, filesByName, keepDecks) {
        const keepIds = new Set((keepDecks || []).map((d) => d.id));
        const jobs = [];
        filesByName.forEach((file, name) => {
            const cardsMatch = /^deck-(.+)-cards\.json$/.exec(name);
            const notesMatch = /^deck-(.+)-notes\.json$/.exec(name);
            const deckId = (cardsMatch && cardsMatch[1]) || (notesMatch && notesMatch[1]);
            if (deckId && !keepIds.has(deckId)) {
                jobs.push(driveDeleteNamedFile(token, name, file.id));
            }
        });
        await Promise.all(jobs);
    }
    // ===== FUNCTION: BACK UP TO DRIVE (search: FUNCTION: BACK UP TO DRIVE) =====
    // driveBackupNow: uploads only what actually changed to the app's hidden Drive
    // folder — decks.json, settings.json, and/or one deck's cards.json/notes.json,
    // per `scope` — instead of the old single flashdrill-backup.json blob resent in
    // full on every edit. See "Target Drive file layout" / "What triggers which
    // file write" in CONTEXT.md, Persistence. silent=true means no success/error
    // message is shown — used for automatic background backups.
    //   scope.full === true        -> every file: decks.json, settings.json, and
    //                                  every deck's cards.json (+ notes.json if it
    //                                  has notes). Used by the manual "Back Up Now"
    //                                  button, sign-out's last backup, and the push
    //                                  after a sign-in merge/rewrite.
    //   scope.decks === true       -> decks.json only.
    //   scope.settings === true    -> settings.json only.
    //   scope.cards + scope.deckId -> that one deck's cards.json only.
    //   scope.notes + scope.deckId -> that one deck's notes.json only.
    // Any combination of the scoped flags may be set together (e.g. a rating change
    // sets {notes:true, deckId}). overrideDecks/overrideCards/overrideNotes/
    // overrideSettings: freshly computed values to use instead of state, same
    // reasoning as before — so a just-computed value can be sent immediately
    // without waiting on state to propagate first. overrideToken: same idea but for
    // the access token — required for any caller that runs synchronously right after
    // its own setDriveAccessToken(token) call (e.g. syncAfterSignIn from within
    // handleGoogleSignIn), since driveAccessToken state hasn't re-rendered yet at that
    // point and would otherwise still read as the PRE-sign-in (often null) value —
    // see "Fixed 2026-07-24" in CONTEXT.md.
    // buildMergedDecksForUpload: decks.json is the one Drive file that's a single
    // shared manifest rather than sharded per deck, so writing it from local state
    // alone races across concurrent sessions — e.g. two browsers signed into the
    // same account each creating a different new deck around the same time. Each
    // browser only knows about its own new deck; a blind overwrite from either
    // side wipes the other's deck out of the manifest even though nothing was ever
    // deleted (confirmed by testing 2026-07-24 — see CONTEXT.md). Before every
    // decks.json write, fetch Drive's current copy and take the union with local:
    // local's version of a shared deck id wins (this session's create/rename/
    // practiceOrder change is the freshest thing known about it); any deck id
    // Drive has that this session doesn't is preserved rather than dropped —
    // unless it's in deletedDeckIdsRef, meaning THIS session explicitly deleted it
    // (deleteDeck/deleteCategory deliberately skip auto-backup, so this merge step
    // is what actually lands that removal on Drive). Tombstones no longer present
    // in Drive's copy are pruned so the list doesn't grow forever. Network failure
    // while fetching Drive's copy falls back to local-only so the write still goes
    // through — the next successful write re-merges and heals any gap.
    async function buildMergedDecksForUpload(token, localDecks) {
        let driveDecks = [];
        try {
            const existingId = await driveFindFileIdByName(token, DRIVE_DECKS_FILENAME);
            if (existingId) {
                const fetched = await driveFetchJson(token, existingId);
                if (Array.isArray(fetched))
                    driveDecks = fetched;
            }
        }
        catch (e) {
            return localDecks;
        }
        const tombstones = new Set(deletedDeckIdsRef.current || []);
        const localIds = new Set(localDecks.map((d) => d.id));
        const merged = [...localDecks];
        driveDecks.forEach((dd) => {
            if (!localIds.has(dd.id) && !tombstones.has(dd.id))
                merged.push(dd);
        });
        const stillPresentOnDrive = new Set(driveDecks.map((d) => d.id));
        const nextTombstones = (deletedDeckIdsRef.current || []).filter((id) => stillPresentOnDrive.has(id));
        if (nextTombstones.length !== (deletedDeckIdsRef.current || []).length) {
            persistBackupMeta({ deletedDeckIds: nextTombstones });
        }
        return merged;
    }
    async function driveBackupNow(silent, scope, overrideDecks, overrideCards, overrideNotes, overrideSettings, overrideToken) {
        if (!scope.full && !scope.settings)
            return; // [2027-01-01] sync.js handles these
        if (!silent)
            setDriveNotice(null);
        setDriveBusy(true);
        const decksNow = overrideDecks || decks;
        const cardsNow = overrideCards || cards;
        const notesNow = overrideNotes || notes;
        const settingsNow = overrideSettings !== undefined ? overrideSettings : cycleSize;
        const attemptUpload = async (token) => {
            const jobs = [];
            if (scope.full || scope.decks) {
                jobs.push(buildMergedDecksForUpload(token, decksNow)
                    .then((merged) => driveUploadNamedFile(token, DRIVE_DECKS_FILENAME, merged)));
            }
            if (scope.full || scope.settings) {
                // [2026-12-27] read Drive first, so an older "new day" time never overwrites a newer one
                jobs.push((async () => {
                    const id = await driveFindFileIdByName(token, DRIVE_SETTINGS_FILENAME);
                    const remote = id ? await driveFetchJson(token, id) : null;
                    applyDayStart(remote && remote.dayStart);
                    await driveUploadNamedFile(token, DRIVE_SETTINGS_FILENAME, { cycleSize: settingsNow, dayStart: getDayStart() });
                })());
            }
            if (scope.full) {
                decksNow.forEach((d) => {
                    jobs.push(driveUploadNamedFile(token, driveCardsFilename(d.id), cardsNow.filter((c) => c.deckId === d.id))
                        .then((r) => recordDeckSyncMeta(d.id, { cardsModifiedTime: r && r.modifiedTime })));
                    const deckNotes = notesNow.filter((n) => n.deckId === d.id);
                    if (deckNotes.length) {
                        jobs.push(driveUploadNamedFile(token, driveNotesFilename(d.id), deckNotes)
                            .then((r) => recordDeckSyncMeta(d.id, { notesModifiedTime: r && r.modifiedTime })));
                    }
                });
            }
            else {
                if (scope.cards && scope.deckId) {
                    jobs.push(driveUploadNamedFile(token, driveCardsFilename(scope.deckId), cardsNow.filter((c) => c.deckId === scope.deckId))
                        .then((r) => recordDeckSyncMeta(scope.deckId, { cardsModifiedTime: r && r.modifiedTime })));
                }
                if (scope.notes && scope.deckId) {
                    jobs.push(driveUploadNamedFile(token, driveNotesFilename(scope.deckId), notesNow.filter((n) => n.deckId === scope.deckId))
                        .then((r) => recordDeckSyncMeta(scope.deckId, { notesModifiedTime: r && r.modifiedTime })));
                }
            }
            await Promise.all(jobs);
        };
        try {
            let token = overrideToken || driveAccessToken;
            if (!token)
                token = await getDriveAccessToken();
            try {
                await attemptUpload(token);
            }
            catch (e) {
                // Token may have expired mid-session (~1hr lifetime) — our backend
                // mints a fresh one from the stored refresh token, no popup, always
                // available regardless of how long this tab's been open. Retry once
                // before giving up.
                token = await getDriveAccessToken();
                await attemptUpload(token);
            }
            setDriveAccessToken(token);
            setGoogleSignedIn(true);
            persistBackupMeta({ lastDriveBackupAt: new Date().toISOString() });
            if (!silent)
                setDriveNotice({ tone: 'success', text: 'Backed up to Google Drive.' });
        }
        catch (e) {
            if (!silent) {
                setDriveNotice({ tone: 'error', text: 'Drive backup failed. Sign in again and retry.' });
            }
        }
        finally {
            setDriveBusy(false);
        }
    }
    // General-purpose event-based backup trigger — call after any discrete data
    // change (new deck, import, delete, edit) or practice checkpoint. Silently does
    // nothing if not signed in. Accepts overrides so the just-computed fresh data
    // can be sent immediately, without waiting on state to propagate first.
    // ===== FUNCTION: AUTO-BACKUP TRIGGERS (search: FUNCTION: AUTO-BACKUP TRIGGERS) =====
    // triggerAutoBackup: called after any real data change (new deck, import,
    // rename, card edit, note import/edit/rating). Deliberately NOT called after
    // deletions — see deleteDeck/deleteCategory/deleteSingleCard/deleteNote below.
    // scope: see driveBackupNow above — every call site already knows which single
    // deck it touched, so it passes { decks: true } / { cards: true, deckId } /
    // { notes: true, deckId } as appropriate instead of full-array overrides.
    function triggerAutoBackup(scope, overrideDecks, overrideCards, overrideNotes, overrideSettings) {
        if (googleSignedIn) {
            driveBackupNow(true, scope, overrideDecks, overrideCards, overrideNotes, overrideSettings);
        }
    }
    // migrateLegacyDriveBackupIfNeeded: one-time migration to the sharded layout.
    // If decks.json doesn't exist yet but the old single flashdrill-backup.json
    // does, split it into decks.json/settings.json/per-deck files and upload those.
    // The old file is deliberately left in place afterward as a dormant safety net
    // — nothing reads it once migration has run. See "One-time migration from the
    // old format" in CONTEXT.md. Mutates filesByName in place with the newly
    // created files so the caller's listing reflects them without a second Drive
    // round trip.
    async function migrateLegacyDriveBackupIfNeeded(token, filesByName) {
        if (filesByName.has(DRIVE_DECKS_FILENAME))
            return; // already on the new format
        const legacy = filesByName.get(DRIVE_BACKUP_FILENAME);
        if (!legacy)
            return; // nothing backed up at all yet, in either format
        const parsed = await driveFetchJson(token, legacy.id);
        if (validateBackupShape(parsed))
            return; // corrupt/unrecognized legacy file — leave it alone, nothing to migrate
        const legacyDecks = Array.isArray(parsed.decks) ? parsed.decks : [];
        const legacyCards = Array.isArray(parsed.cards) ? parsed.cards : [];
        const legacyNotes = Array.isArray(parsed.notes) ? parsed.notes : [];
        filesByName.set(DRIVE_DECKS_FILENAME, await driveUploadNamedFile(token, DRIVE_DECKS_FILENAME, legacyDecks));
        filesByName.set(DRIVE_SETTINGS_FILENAME, await driveUploadNamedFile(token, DRIVE_SETTINGS_FILENAME, parsed.settings || { cycleSize }));
        await Promise.all(legacyDecks.map(async (d) => {
            filesByName.set(driveCardsFilename(d.id), await driveUploadNamedFile(token, driveCardsFilename(d.id), legacyCards.filter((c) => c.deckId === d.id)));
            const deckNotes = legacyNotes.filter((n) => n.deckId === d.id);
            if (deckNotes.length) {
                filesByName.set(driveNotesFilename(d.id), await driveUploadNamedFile(token, driveNotesFilename(d.id), deckNotes));
            }
        }));
    }
    // driveFetchDeckCardsNotes: reads one deck's cards.json/notes.json (whichever
    // exist in filesByName), used by every restore path below.
    async function driveFetchDeckCardsNotes(token, deckId, filesByName) {
        const cardsFile = filesByName.get(driveCardsFilename(deckId));
        const notesFile = filesByName.get(driveNotesFilename(deckId));
        const deckCards = cardsFile ? await driveFetchJson(token, cardsFile.id) : [];
        const deckNotes = notesFile ? await driveFetchJson(token, notesFile.id) : [];
        return {
            cards: Array.isArray(deckCards) ? deckCards : [],
            notes: Array.isArray(deckNotes) ? deckNotes : [],
            cardsModifiedTime: cardsFile && cardsFile.modifiedTime,
            notesModifiedTime: notesFile && notesFile.modifiedTime,
        };
    }
    // Runs right after a successful sign-in. If there's no local data, restore Drive's
    // backup automatically. If local decks already exist, merge automatically unless
    // there's a genuine two-way conflict (a deck only local has AND a deck only Drive
    // has), in which case ask before touching anything.
    // ===== FUNCTION: RESTORE ON SIGN-IN (search: FUNCTION: RESTORE ON SIGN-IN) =====
    // syncAfterSignIn: runs right after a successful sign-in. Auto-restores from
    // Drive if there are no local decks yet. Otherwise auto-merges (recency wins
    // on duplicate cards/notes, see mergeByRecency) whenever at most one side has
    // decks the other lacks; only asks Keep & Merge vs. Rewrite (see
    // applySignInRewrite / applySignInMerge below) when both sides have decks the
    // other doesn't. On an auto-merge, a deck's cards.json/notes.json is only
    // re-fetched if its Drive modifiedTime is newer than what deckSyncMetaRef last
    // recorded for it (or it's a deck this device has never seen) — see "Restore /
    // merge logic" in CONTEXT.md. This full comparison only runs here (sign-in /
    // explicit restore), never on every edit.
    async function syncAfterSignIn(token) {
        try {
            await syncGeminiKey(token); // [AI key] restore it on a new device
            const filesByName = await driveListAppFiles(token);
            await migrateLegacyDriveBackupIfNeeded(token, filesByName);
            const decksFile = filesByName.get(DRIVE_DECKS_FILENAME);
            if (!decksFile)
                return; // nothing backed up yet, in either format — nothing to sync
            const driveDecks = await driveFetchJson(token, decksFile.id);
            if (!Array.isArray(driveDecks))
                return;
            const settingsFile = filesByName.get(DRIVE_SETTINGS_FILENAME);
            const driveSettings = settingsFile ? await driveFetchJson(token, settingsFile.id) : null;
            applyDayStart(driveSettings && driveSettings.dayStart); // [2026-12-27]
            if (decks.length === 0) {
                // Nothing local yet — full restore, one deck's files at a time.
                const perDeck = await Promise.all(driveDecks.map(async (d) => ({ deckId: d.id, ...(await driveFetchDeckCardsNotes(token, d.id, filesByName)) })));
                persistDecks(driveDecks);
                persistCards(perDeck.flatMap((p) => p.cards));
                persistNotes(perDeck.flatMap((p) => p.notes));
                if (driveSettings)
                    persistSettings(driveSettings.cycleSize || cycleSize);
                const nextDeckSync = {};
                perDeck.forEach((p) => { nextDeckSync[p.deckId] = { cardsModifiedTime: p.cardsModifiedTime, notesModifiedTime: p.notesModifiedTime }; });
                persistBackupMeta({ deckSync: nextDeckSync });
                setDriveNotice({ tone: 'success', text: 'Restored your decks from Google Drive.' });
                setTimeout(() => {
                    setDriveNotice((prev) => (prev && prev.text === 'Restored your decks from Google Drive.' ? null : prev));
                }, 5000);
                return;
            }
            // Only interrupt sign-in with a prompt when BOTH sides have a deck the
            // other side lacks — that's the one case with no lossless default,
            // since picking either side alone would silently drop a whole deck. If
            // every deck matches 1:1 (identical deck sets), or only one side has
            // extra decks, nothing is lost by merging automatically: matching decks
            // resolve card/note conflicts by recency (see mergeByRecency), and any
            // one-sided extra decks just get folded in and pushed back to Drive.
            const driveKeySet = new Set(driveDecks.map(deckKey));
            const localKeySet = new Set(decks.map(deckKey));
            const hasLocalOnlyDeck = decks.some((d) => !driveKeySet.has(deckKey(d)));
            const hasDriveOnlyDeck = driveDecks.some((d) => !localKeySet.has(deckKey(d)));
            if (hasLocalOnlyDeck && hasDriveOnlyDeck) {
                // A genuine two-way conflict — fetch every Drive deck's cards/notes now
                // so Keep & Merge / Rewrite below have everything already in hand, no
                // further round trip once the person picks one.
                const perDeck = await Promise.all(driveDecks.map((d) => driveFetchDeckCardsNotes(token, d.id, filesByName)));
                const drivePayload = {
                    decks: driveDecks,
                    cards: perDeck.flatMap((p) => p.cards),
                    notes: perDeck.flatMap((p) => p.notes),
                    settings: driveSettings || { cycleSize },
                    exportedAt: decksFile.modifiedTime,
                };
                setSignInSyncPrompt({ drivePayload, filesByName });
                setView('backup');
                return;
            }
            // Auto-merge: skip re-fetching a deck's cards/notes when its Drive files
            // haven't changed since we last synced them — the local copy already
            // reflects everything Drive has for that deck.
            const deckSync = deckSyncMetaRef.current || {};
            const perDeck = await Promise.all(driveDecks.map(async (d) => {
                const cardsFile = filesByName.get(driveCardsFilename(d.id));
                const notesFile = filesByName.get(driveNotesFilename(d.id));
                const meta = deckSync[d.id];
                const cardsChanged = !meta || !meta.cardsModifiedTime || (cardsFile && cardsFile.modifiedTime > meta.cardsModifiedTime);
                const notesChanged = !meta || !meta.notesModifiedTime || (notesFile && notesFile.modifiedTime > meta.notesModifiedTime);
                const deckCards = cardsChanged && cardsFile ? await driveFetchJson(token, cardsFile.id) : [];
                const deckNotes = notesChanged && notesFile ? await driveFetchJson(token, notesFile.id) : [];
                return {
                    deckId: d.id,
                    cards: Array.isArray(deckCards) ? deckCards : [],
                    notes: Array.isArray(deckNotes) ? deckNotes : [],
                    cardsModifiedTime: cardsFile ? cardsFile.modifiedTime : (meta && meta.cardsModifiedTime),
                    notesModifiedTime: notesFile ? notesFile.modifiedTime : (meta && meta.notesModifiedTime),
                };
            }));
            const merged = mergeBackups(decks, cards, notes, driveDecks, perDeck.flatMap((p) => p.cards), perDeck.flatMap((p) => p.notes));
            persistDecks(merged.decks);
            persistCards(merged.cards);
            persistNotes(merged.notes);
            const nextDeckSync = { ...deckSync };
            perDeck.forEach((p) => { nextDeckSync[p.deckId] = { cardsModifiedTime: p.cardsModifiedTime, notesModifiedTime: p.notesModifiedTime }; });
            persistBackupMeta({ deckSync: nextDeckSync });
            setDriveNotice({ tone: 'success', text: 'Synced with Google Drive.' });
            // Pass `token` explicitly (overrideToken) instead of letting driveBackupNow
            // fall back to driveAccessToken state: this can run synchronously right
            // after a setDriveAccessToken(token) call, before React has re-rendered —
            // so that state var may still be the PRE-sign-in value (null, or an old
            // token) in this closure. See "Fixed 2026-07-24" in CONTEXT.md.
            driveBackupNow(true, { full: true }, merged.decks, merged.cards, merged.notes, undefined, token);
            cleanupOrphanedDeckFiles(token, filesByName, merged.decks);
        }
        catch (e) {
            // Sign-in itself still succeeded even if this sync step failed silently.
        }
    }
    function applySignInRewrite() {
        if (!signInSyncPrompt)
            return;
        const { drivePayload, filesByName } = signInSyncPrompt;
        persistDecks(Array.isArray(drivePayload.decks) ? drivePayload.decks : []);
        persistCards(Array.isArray(drivePayload.cards) ? drivePayload.cards : []);
        persistNotes(Array.isArray(drivePayload.notes) ? drivePayload.notes : []);
        if (drivePayload.settings)
            persistSettings(drivePayload.settings.cycleSize || cycleSize);
        if (driveAccessToken && filesByName)
            cleanupOrphanedDeckFiles(driveAccessToken, filesByName, drivePayload.decks || []);
        setSignInSyncPrompt(null);
        setDriveNotice({ tone: 'success', text: 'Replaced local data with your Drive backup.' });
    }
    function applySignInMerge() {
        if (!signInSyncPrompt)
            return;
        const { drivePayload, filesByName } = signInSyncPrompt;
        const driveDecks = Array.isArray(drivePayload.decks) ? drivePayload.decks : [];
        const driveCards = Array.isArray(drivePayload.cards) ? drivePayload.cards : [];
        const driveNotesIn = Array.isArray(drivePayload.notes) ? drivePayload.notes : [];
        const merged = mergeBackups(decks, cards, notes, driveDecks, driveCards, driveNotesIn);
        persistDecks(merged.decks);
        persistCards(merged.cards);
        persistNotes(merged.notes);
        setSignInSyncPrompt(null);
        setDriveNotice({ tone: 'success', text: 'Merged local decks with your Drive backup.' });
        driveBackupNow(true, { full: true }, merged.decks, merged.cards, merged.notes, undefined, driveAccessToken);
        if (driveAccessToken && filesByName)
            cleanupOrphanedDeckFiles(driveAccessToken, filesByName, merged.decks);
    }
    // driveRestoreNow: the manual "Restore" button in Backup & Restore — pulls every
    // sharded Drive file down (decks.json, settings.json, each deck's cards.json/
    // notes.json — or the old single-file backup if this account hasn't migrated
    // yet), reassembles the same {decks,cards,notes,settings} shape the rest of the
    // restore UI already expects, and asks for confirmation before replacing local
    // data (applyPendingRestore, unchanged).
    async function driveRestoreNow() {
        setDriveNotice(null);
        setDriveBusy(true);
        try {
            let token = driveAccessToken;
            if (!token)
                token = await getDriveAccessToken();
            const filesByName = await driveListAppFiles(token);
            const decksFile = filesByName.get(DRIVE_DECKS_FILENAME);
            let payload;
            if (decksFile) {
                const driveDecks = await driveFetchJson(token, decksFile.id);
                const settingsFile = filesByName.get(DRIVE_SETTINGS_FILENAME);
                const driveSettings = settingsFile ? await driveFetchJson(token, settingsFile.id) : null;
                applyDayStart(driveSettings && driveSettings.dayStart); // [2026-12-27]
                const perDeck = await Promise.all((Array.isArray(driveDecks) ? driveDecks : []).map((d) => driveFetchDeckCardsNotes(token, d.id, filesByName)));
                payload = {
                    app: 'flashdrill',
                    version: BACKUP_VERSION,
                    exportedAt: decksFile.modifiedTime,
                    decks: Array.isArray(driveDecks) ? driveDecks : [],
                    cards: perDeck.flatMap((p) => p.cards),
                    notes: perDeck.flatMap((p) => p.notes),
                    settings: driveSettings || { cycleSize },
                };
            }
            else {
                const legacy = filesByName.get(DRIVE_BACKUP_FILENAME);
                if (!legacy) {
                    setDriveNotice({ tone: 'error', text: 'No backup found in Google Drive yet.' });
                    return;
                }
                payload = await driveFetchJson(token, legacy.id);
            }
            const err = validateBackupShape(payload);
            if (err) {
                setDriveNotice({ tone: 'error', text: err });
                return;
            }
            setDriveAccessToken(token);
            setGoogleSignedIn(true);
            setPendingRestore({ source: 'drive', payload });
        }
        catch (e) {
            setDriveNotice({ tone: 'error', text: 'Couldn\u2019t reach Google Drive. Check your connection and sign-in.' });
        }
        finally {
            setDriveBusy(false);
        }
    }
    // Makes the phone/browser back button navigate between screens inside the app
    // instead of closing the tab. Every screen change pushes a history entry; the
    // back button pops it and we move the app's own `view` state to match, rather
    // than letting the browser leave the page. Seeded once on mount so the very
    // first screen still lets a "back" press genuinely exit, as expected.
    //
    // Bug fix: this listener must be re-registered whenever cards/decks change, not
    // just when the screen changes — otherwise a card answered mid-practice (which
    // doesn't change `view`) leaves the handler holding a stale, pre-answer copy of
    // the data, and a back-button-triggered backup silently re-uploads the old
    // version instead of the just-saved one.
    useEffect(() => {
        if (!window.history.state || typeof window.history.state.view === 'undefined') {
            window.history.replaceState({ view }, '');
        }
        const onPopState = (e) => {
            skipNextHistoryPushRef.current = true;
            if (view === 'practice')
                flushPracticeBackupIfNeeded();
            setView((e.state && e.state.view) || 'home');
        };
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view, googleSignedIn, cards, decks, driveAccessToken]);
    useEffect(() => {
        if (skipNextHistoryPushRef.current) {
            skipNextHistoryPushRef.current = false;
            return;
        }
        window.history.pushState({ view }, '');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view]);
    // Runs once per app load. Two cases:
    // 1. We just landed back here from the /api/auth/login → Google consent →
    //    /api/auth/callback round trip (see /functions/api/auth/*.js), marked by
    //    a "?gdrive=connected" (or "=error") query param on the redirect back.
    //    That's a genuine fresh sign-in, so run the full sync/merge flow, same as
    //    the old explicit-click path.
    // 2. A normal reload: first try a still-valid cached token (no network call
    //    at all — see tryReuseCachedDriveToken); otherwise ask our backend via
    //    checkServerSession — invisible, no Google UI involved, and unlike the
    //    old GIS-based silent reauth this works after ANY length of closure,
    //    since it's backed by a real server-side refresh token rather than a
    //    browser-held Google session.
    useEffect(() => {
        if (!loaded || silentSignInAttemptedRef.current)
            return;
        silentSignInAttemptedRef.current = true;
        (async () => {
            const params = new URLSearchParams(window.location.search);
            const gdrive = params.get('gdrive');
            if (gdrive) {
                params.delete('gdrive');
                const qs = params.toString();
                window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
            }
            if (gdrive === 'error') {
                setDriveNotice({ tone: 'error', text: 'Sign-in didn\u2019t complete. Please try \u201cContinue with Google\u201d again.' });
                return;
            }
            if (gdrive === 'connected') {
                const token = await fetchServerDriveToken();
                if (token && token.access_token) {
                    setDriveAccessToken(token.access_token);
                    setGoogleSignedIn(true);
                    persistBackupMeta({ driveSignedOutByUser: false, hasSignedInBefore: true });
                    await captureGoogleEmailIfMissing(token.access_token);
                    await syncAfterSignIn(token.access_token);
                    setSyncReady(true);
                    setDriveNotice((prev) => prev || { tone: 'success', text: 'Signed in.' });
                }
                else {
                    setDriveNotice({ tone: 'error', text: 'Sign-in didn\u2019t complete. Please try again.' });
                }
                return;
            }
            setSyncReady(true);
            const reused = await tryReuseCachedDriveToken();
            if (!reused)
                checkServerSession();
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loaded]);
    // Google's Drive access token expires after ~1hr regardless of how it was
    // obtained. If the tab is left open longer than that, nothing else renews
    // it — so proactively re-check with our backend every 45 minutes while
    // signed in, well before the token actually expires.
    // ===== FUNCTION: BACKGROUND TOKEN REFRESH (search: FUNCTION: BACKGROUND TOKEN REFRESH) =====
    useEffect(() => {
        if (!googleSignedIn)
            return;
        const id = setInterval(() => {
            checkServerSession();
        }, 45 * 60 * 1000);
        return () => clearInterval(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [googleSignedIn]);
    // The cached token's ~1hr clock runs regardless of connectivity, so any offline
    // stretch past that point leaves it expired the moment we're back online — and
    // if the 45-min interval above happened to tick while still offline, that retry
    // was wasted too. Without this, recovery waits for the next interval tick (up to
    // 45 more min) or a manual reload. 'online' fires as soon as the OS reports
    // connectivity back, so retry immediately: reuse the cache if it's still valid,
    // otherwise ask our backend.
    // ===== FUNCTION: ONLINE RECONNECT SIGN-IN (search: FUNCTION: ONLINE RECONNECT SIGN-IN) =====
    useEffect(() => {
        function onOnline() {
            (async () => {
                const reused = await tryReuseCachedDriveToken();
                if (!reused)
                    checkServerSession();
            })();
        }
        window.addEventListener('online', onOnline);
        return () => window.removeEventListener('online', onOnline);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [googleEmail, driveSignedOutByUser]);
    // Tailwind's text-xs/sm/base/etc classes are all rem-based, relative to the root
    // <html> font-size — so changing that one value scales every piece of text in
    // the app proportionally, without needing to touch each component individually.
    useEffect(() => {
        document.documentElement.style.fontSize = fontSizePx + 'px';
    }, [fontSizePx]);
    useEffect(() => {
        document.body.style.backgroundColor = darkMode ? COLORS_DARK.paper : COLORS_LIGHT.paper;
    }, [darkMode]);
    useEffect(() => {
        if (view === 'home')
            setWriteMode(false);
    }, [view]);
    // [Separate card sets — 2026-12-07] A parsed import preview belongs to ONE mode. If the mode
    // flips (e.g. Import -> Cards MCQ Mode, back, then Cards Writing Mode) a leftover preview from the
    // other mode must not be shown or committed, so it is cleared whenever writeMode changes.
    useEffect(() => {
        setParsedPreview(null);
    }, [writeMode]);
    // regenerate options whenever we land on a new question.
    // Deliberately reads cardsRef.current instead of depending on `cards` —
    // handleOptionClick now persists a miss to `cards` immediately (see
    // FUNCTION: ANSWERING AN MCQ), and that must NOT be treated as "landed on
    // a new question" (it would reshuffle options and reset firstAttempt/the
    // timer out from under an in-progress retry). Only an actual change to
    // which question is showing (cardPos/cycleOrder/phase/view) should do that.
    useEffect(() => {
        if (view !== 'practice' || phase !== 'question')
            return;
        if (!cycleOrder.length)
            return;
        const id = cycleOrder[cardPos];
        const card = cardsRef.current.find((c) => c.id === id);
        if (!card)
            return;
        // [2026-12-22] Only a card that is answered by TYPING gets no options (the typing box
        // is shown instead — see writingEl): Writing-phase / Learned cards and old Writing
        // cards. A Writing-Mode card in its MCQ phase gets options like any MCQ card.
        const dis = card.distractors || [];
        const opts = !forceMcq && isTypingCard(card) ? [] : shuffle([
            { text: card.correctAnswer, correct: true },
            { text: dis[0], correct: false, why: (card.distractorSolutions || [])[0] },
            { text: dis[1], correct: false, why: (card.distractorSolutions || [])[1] },
            { text: dis[2], correct: false, why: (card.distractorSolutions || [])[2] },
        ]);
        setCurrentOptions(opts);
        setFirstAttempt(true);
        setShowHint(false);
        hintUsedRef.current = false;
        if (view === 'practice' && phase === 'question')
            positionRef.current += 1;
        setShowSolutionReveal(false);
        setFlashWrongIdx(null);
        setFlashCorrectIdx(null);
        setWriteInput('');
        setWriteWrongCount(0);
        setWriteRevealed(false);
        questionShownAtRef.current = Date.now();
    }, [view, phase, cycleIndex, cardPos, cycleOrder]);
    // Note: spaced-repetition scheduling is now applied immediately per-card, the
    // moment a card is answered correctly on its first attempt (see handleOptionClick).
    // That's the exact moment a card's fate for this session is sealed — a first-attempt
    // correct answer means it won't reappear in any later review round. Applying it here
    // in a batch at session-end would double-schedule every card, so this is intentionally
    // no longer a separate step.
    // ===== EFFECT: RACE COUNTDOWN TIMER (search: EFFECT: RACE COUNTDOWN TIMER) =====
    // Ticks raceSecondsLeft down once a second, real-time, for as long as a race is on
    // the practice screen — it does NOT pause for the flash/solution/anything else, by
    // design (that's the point of a race). Stops (effect cleanup) once the race ends
    // (phase becomes 'allClear'), the person leaves the practice screen, or raceActive
    // goes false. A second effect below watches for the countdown reaching zero and
    // ends the race at that instant — kept separate so the interval itself doesn't get
    // torn down and rebuilt every single second (which resetting it inside one effect
    // keyed on raceSecondsLeft would cause).
    useEffect(() => {
        if (!raceActive || view !== 'practice' || phase === 'allClear')
            return;
        const t = setInterval(() => {
            setRaceSecondsLeft((s) => Math.max(0, s - 1));
        }, 1000);
        return () => clearInterval(t);
    }, [raceActive, view, phase]);
    useEffect(() => {
        if (raceActive && view === 'practice' && phase !== 'allClear' && raceSecondsLeft === 0) {
            endRace();
        }
    }, [raceSecondsLeft, raceActive, view, phase]);
    // ===== FUNCTIONS: MCQ PRACTICE ENGINE (search: FUNCTIONS: MCQ PRACTICE ENGINE) =====
    // startRound: begins one pass through a batch of cards, split into cycles
    // (see "Cards per cycle" in Settings). order falls back to the current
    // session's order (sessionOrder) when not passed explicitly — used by
    // startReviewRound, which starts a later round of the SAME session.
    function startRound(poolIds, round, order) {
        const ordered = orderPool(poolIds, order || sessionOrder, cards);
        const chunks = chunkArray(ordered, cycleSize);
        setCycles(chunks);
        setCycleIndex(0);
        setCycleOrder(shuffle(chunks[0] || []));
        setCardPos(0);
        setMissedSet(new Set());
        setRoundNumber(round);
        setPhase('question');
        setView('practice');
    }
    // beginSession: entry point for any NON-race practice session (Review Due,
    // Flashcards Race's own "Normal Practice" button). affectsProgress=false is what
    // makes Practice All / Practice by Difficulty's Normal Practice read-only (no SR
    // change, no difficulty change, no backup) — same as before. order is the
    // practice order to use for this session (deck's saved order for Review Due, the
    // ephemeral race-section dropdown for Normal Practice); defaults to 'random'.
    function beginSession(poolIds, returnTo, label, affectsProgress, order, mcqOnly) {
        positionRef.current = 0;
        if (!poolIds.length)
            return;
        const useOrder = order || 'random';
        setForceMcq(!!mcqOnly);
        setRaceActive(false); // in case a previous session was a Race — this one isn't
        setSessionPoolIds(poolIds);
        setSessionEverMissed(new Set());
        setSessionResults({});
        setSessionMoves({ toWriting: 0, learned: 0 });
        setSessionLabel(label);
        setReturnView(returnTo);
        setSessionAffectsProgress(affectsProgress !== false);
        setSessionOrder(useOrder);
        practiceDirtyRef.current = false;
        startRound(poolIds, 1, useOrder);
    }
    function startFlip(poolIds, returnTo, order) {
        if (!poolIds.length)
            return;
        setFlipOrder(orderPool(poolIds, order || 'random', cards));
        setFlipIndex(0);
        setFlipShowAnswer(false);
        setReturnView(returnTo || 'deck');
        setView('flip');
    }
    // continueToNextCycle / startReviewRound: the "Continue" buttons between cycles/rounds. Also where a Drive backup checkpoint fires (see flushPracticeBackupIfNeeded below).
    // Neither is ever reached by a Flashcards Race session — see FUNCTIONS: FLASHCARDS
    // RACE ENGINE below for the one-pass equivalent (handleRaceAdvance).
    function continueToNextCycle() {
        flushPracticeBackupIfNeeded();
        const nextIdx = cycleIndex + 1;
        setCycleIndex(nextIdx);
        setCycleOrder(shuffle(cycles[nextIdx]));
        setCardPos(0);
        setPhase('question');
    }
    function startReviewRound() {
        flushPracticeBackupIfNeeded();
        // [2026-12-31] flagged cards are reviewed the Learn Latest way, once, then the summary.
        setFlaggedIds(orderPool(Array.from(missedSet), sessionOrder, cards));
        setPhase('flagged');
    }
    // ===== FUNCTIONS: FLASHCARDS RACE ENGINE (search: FUNCTIONS: FLASHCARDS RACE ENGINE) =====
    // Everything in this block is ephemeral by design — a Race never reads or writes
    // window.storage/Drive (sessionAffectsProgress is always false, same mechanism that
    // already makes Practice All / Practice by Difficulty read-only — see
    // FUNCTION: ANSWERING AN MCQ). Nothing here touches decks/cards.
    // goToRaceSetup: stashes the pool/label/return-view/order chosen on the Practice
    // All or Practice by Difficulty screens, then opens the time-entry screen.
    function goToRaceSetup(poolIds, label, returnTo, order) {
        if (!poolIds.length)
            return;
        setRacePendingPoolIds(poolIds);
        setRacePendingLabel(label);
        setRacePendingReturnView(returnTo);
        setRacePendingOrder(order || 'random');
        setRaceDurationDraft('120');
        setView('raceSetup');
    }
    // confirmStartRace: the "Start Race" button on the time-entry screen.
    function confirmStartRace() {
        const secs = Math.max(5, parseInt(raceDurationDraft, 10) || 120);
        startRace(racePendingPoolIds, racePendingOrder, secs, racePendingLabel, racePendingReturnView);
    }
    // startRace: begins a Flashcards Race — every one of poolIds in ONE single pass, in
    // the exact order chosen (unlike startRound, no chunking by "Cards per cycle" and no
    // per-cycle reshuffle — a race runs straight through the ordered list once).
    // raceActive=true is what makes handleOptionClick skip retries/review rounds/
    // solution pauses and makes SessionSummaryScreen use the Winners/Losers renaming.
    function startRace(poolIds, order, durationSec, label, returnTo) {
        if (!poolIds.length)
            return;
        const ordered = orderPool(poolIds, order || 'random', cards);
        setSessionPoolIds(poolIds);
        setSessionEverMissed(new Set());
        setSessionResults({});
        setSessionMoves({ toWriting: 0, learned: 0 });
        setSessionLabel(label);
        setReturnView(returnTo || 'deck');
        setSessionAffectsProgress(false);
        setSessionOrder(order || 'random');
        setCycles([ordered]);
        setCycleIndex(0);
        setCycleOrder(ordered);
        setCardPos(0);
        setMissedSet(new Set());
        setRoundNumber(1);
        practiceDirtyRef.current = false;
        setForceMcq(true);
        setRaceActive(true);
        setRaceSecondsLeft(durationSec);
        setPhase('question');
        setView('practice');
    }
    // endRace: fires when the countdown hits zero OR the "End Race" button is tapped.
    // Every pool card not yet in sessionResults at this instant (including whichever
    // card was on screen, unanswered) becomes "Never Fought" in the summary — see
    // SessionSummaryScreen's raceMode branch, which is what actually computes that.
    function endRace() {
        setPhase('allClear');
    }
    // handleRaceAdvance: Race's equivalent of handleAdvance — no cycle/round/review-round
    // branching (a race is always exactly one pass through one list), so this only ever
    // moves to the next card or, once the list is exhausted, straight to the summary.
    function handleRaceAdvance() {
        const nextPos = cardPos + 1;
        if (nextPos < cycleOrder.length) {
            setCardPos(nextPos);
        }
        else {
            setPhase('allClear');
        }
    }
    // Shared by the in-app exit button AND the browser/hardware back-button handler
    // below — whichever way practice is exited, a signed-in backup still fires if
    // anything was answered.
    // flushPracticeBackupIfNeeded: the shared "should we back up now?" check —
    // only backs up if signed in AND something was actually answered this
    // session. Used by cycle checkpoints, the exit button, and the hardware
    // back button, so all three behave the same way.
    function flushPracticeBackupIfNeeded() {
        if (practiceDirtyRef.current && googleSignedIn) {
            // Practice is always scoped to one open deck (selectedDeckId) — see
            // CONTEXT.md, Practice session mechanics — so only that deck's
            // cards.json needs rewriting, however many cards changed this session.
            driveBackupNow(true, { cards: true, deckId: selectedDeckId });
        }
        practiceDirtyRef.current = false;
    }
    // Single exit point for practice — used by both the early-exit chevron (mid-round)
    // and the "continue" button after a completed session. Per-card progress is already
    // saved as it happens (see handleOptionClick), so this only needs to trigger a
    // Drive backup, and only if signed in and something was actually answered.
    // Clicking the "Flashcard Drill" title always goes home, same as any normal web
    // app's logo. If practice is in progress, flush the same backup check first.
    // goHome: what the "Flashcard Drill" title does when clicked — flushes a backup first if you're mid-practice, then returns to the home screen.
    function goHome() {
        if (view === 'practice')
            flushPracticeBackupIfNeeded();
        setSelectedDeckId(null);
        setView('home');
    }
    // exitPractice: the in-app back arrow during practice.
    function exitPractice() {
        flushPracticeBackupIfNeeded();
        setView(returnView);
    }
    // handleAdvance: moves to the next question, or to the next cycle/round/allClear screen once a batch is finished.
    function handleAdvance() {
        const nextPos = cardPos + 1;
        if (nextPos < cycleOrder.length) {
            setCardPos(nextPos);
            return;
        }
        if (cycleIndex + 1 < cycles.length) {
            setPhase('cycleComplete');
        }
        else if (missedSet.size > 0) {
            setPhase('roundComplete');
        }
        else {
            setPhase('allClear');
        }
    }
    // continueAfterSolution: the "Continue"/"Next"/"Next Cycle"/"Review Flagged"/
    // "Finish Session" button shown in place of the options once a card with a
    // #solution has been answered correctly after being missed earlier this
    // session (see showSolutionReveal below).
    function continueAfterSolution() {
        setShowSolutionReveal(false);
        handleAdvance();
    }
    // nextButtonLabel: what continueAfterSolution's button should say, computed from
    // exactly the same four-way branch handleAdvance() uses, WITHOUT changing state —
    // "Next" (more cards left in this cycle), "Next Cycle" (this was the cycle's last
    // card but more cycles remain), "Review Flagged" (last card of the last cycle, but
    // cards are still flagged — a review round starts next; that round is part of THIS
    // session, not something after it, so it never gets called "Finish Session"), or
    // "Finish Session" (last card of the last cycle AND nothing is left flagged —
    // genuinely done).
    function nextButtonLabel() {
        if (cardPos + 1 < cycleOrder.length)
            return 'Next';
        if (cycleIndex + 1 < cycles.length)
            return 'Next Cycle';
        if (missedSet.size > 0)
            return 'Review Flagged';
        return 'Finish Session';
    }
    // ===== FUNCTION: ANSWERING AN MCQ (search: FUNCTION: ANSWERING AN MCQ) =====
    // handleOptionClick: runs on every tap of an A/B/C/D option.
    //   - Correct + first try  -> SR schedule updates immediately (graduates)
    //   - Correct (any try)    -> difficulty (Strong/Good/Weak/Incorrect) updates.
    //                             If the card was ever missed this session, it's
    //                             tagged 'incorrect' (not the timing tier) and
    //                             sent to level 1, no matter how fast the
    //                             eventual correct retry was.
    //   - Wrong first try      -> card gets requeued for a review round, AND is
    //                             immediately persisted locally at level 1 /
    //                             'incorrect' (not deferred until the eventual
    //                             correct retry). This is a LOCAL save only
    //                             (window.storage) — it does not upload to
    //                             Drive. Drive backup still only happens when
    //                             you exit practice (back button/title tap) or
    //                             press "Back Up Now", never mid-session — but
    //                             now that exit-time backup actually captures
    //                             the miss instead of silently dropping it.
    //   - None of the above happens if sessionAffectsProgress is false
    //     (Practice by Difficulty mode)
    //   - Correct AND the card has a #solution AND the card was missed earlier
    //     this session -> instead of auto-advancing, the options are replaced
    //     with the solution text + a "Next"/"Next Cycle"/"Review Flagged"/
    //     "Finish Session" button (showSolutionReveal / continueAfterSolution
    //     above). A clean first-try correct answer (never missed) always
    //     auto-advances straight to the next card/cycle/review round/summary,
    //     even if the card has a solution — the solution stays reachable from
    //     the Session Summary screen's per-card reveal button instead. Applies
    //     to every practice mode, not just Review Due — it's independent of
    //     sessionAffectsProgress.
    //   - raceActive (Flashcards Race) short-circuits BOTH branches into a single
    //     one-pass step: correct or wrong, the card is scored exactly once (via
    //     sessionResults, same shape everything else reads) and handleRaceAdvance()
    //     moves straight to the next card — no retries, no missedSet/review-round
    //     queueing, no solution pause (Solution/Explanation only ever shows in the
    //     post-race Session Summary), and no persistence (raceActive sessions are
    //     always sessionAffectsProgress=false, same read-only mechanism Practice All /
    //     Practice by Difficulty's Normal Practice already uses).
    // The 350ms/400ms setTimeouts are the green/red flash duration — change those
    // numbers to make the flash faster/slower.
    function handleOptionClick(idx) {
        if (phase !== 'question' || flashCorrectIdx !== null || (raceActive && flashWrongIdx !== null))
            return;
        const opt = currentOptions[idx];
        if (!opt)
            return;
        play(opt.correct ? 'correct' : 'wrong');
        const id = cycleOrder[cardPos];
        const elapsedSeconds = questionShownAtRef.current ? (Date.now() - questionShownAtRef.current) / 1000 : 0;
        if (opt.correct) {
            const graduates = firstAttempt;
            const wasEverMissed = sessionEverMissed.has(id);
            if (sessionAffectsProgress)
                practiceDirtyRef.current = true;
            setFlashCorrectIdx(idx);
            setTimeout(() => {
                setFlashCorrectIdx(null);
                // Timing tier + outcome are computed for EVERY practice mode now (not just
                // sessionAffectsProgress ones) so read-only sessions (Practice All,
                // Practice by Difficulty, Flashcards Race) still get a Strong/Good/Weak/
                // Incorrect breakdown in the end-of-session summary. Only
                // sessionAffectsProgress persists it back to the card's stored
                // difficulty/sr — see the block below.
                const card = cards.find((c) => c.id === id);
                const newDifficulty = card ? classifyDifficulty(card, elapsedSeconds, decks.find((d) => d.id === card.deckId)) : null;
                if (raceActive) {
                    // One pass only — this correct answer IS the card's only attempt, so
                    // there's no "was it ever missed this session" to fold in.
                    setSessionResults((prev) => ({ ...prev, [id]: { elapsedSeconds, outcome: newDifficulty || 'good' } }));
                    handleRaceAdvance();
                    return;
                }
                // A miss anywhere this session always fully resets the level AND
                // tags the card 'incorrect' (not the timing tier), regardless of how
                // fast the eventual correct retry was. Only a clean, never-missed
                // correct answer uses the timing tier (weak/good/strong).
                const outcome = wasEverMissed ? 'incorrect' : newDifficulty;
                setSessionResults((prev) => ({ ...prev, [id]: { elapsedSeconds, outcome: outcome || 'good' } }));
                if (sessionAffectsProgress) {
                    // Progress-affecting session only — Review Due is the ONLY mode that
                    // sets sessionAffectsProgress=true. Practice All MCQ, Practice by
                    // Difficulty, and Flashcards Race are all read-only. SR scheduling
                    // happens on graduation (first-try correct, won't reappear this
                    // session), plus a difficulty update on every correct click, timed
                    // from when the question first appeared. Done here, after the flash,
                    // so the save doesn't re-render mid-animation and cut the green flash
                    // short.
                    let phaseMove = null;
                    const updated = cards.map((c) => {
                        if (c.id !== id)
                            return c;
                        const next = { ...c };
                        // A missed card was already scheduled at the miss.
                        if (graduates && !wasEverMissed) {
                            const { move, ...patch } = scheduleCard(c, outcome, deckNameOf(c), reviewInfo(elapsedSeconds));
                            Object.assign(next, patch);
                            phaseMove = move;
                        }
                        if (outcome)
                            next.difficulty = outcome;
                        next.reviewedDay = todayStr(); // [2026-12-27] answered correctly
                        next.updatedAt = Date.now();
                        return next;
                    });
                    persistCards(updated);
                    if (phaseMove)
                        setSessionMoves((prev) => ({ ...prev, [phaseMove]: prev[phaseMove] + 1 }));
                }
                // If this card has a #solution AND it was missed at some point this
                // session, pause here on a "Continue" screen instead of auto-advancing —
                // continueAfterSolution() calls handleAdvance() once the person has read
                // it and tapped through. A card answered correctly on its very first
                // attempt (never missed) always advances immediately, even if it has a
                // solution — nothing to review, so no reason to interrupt the flow; the
                // solution stays reachable afterward via the Session Summary screen's
                // per-card reveal button.
                if (currentCard && currentCard.solution && wasEverMissed) {
                    setShowSolutionReveal(true);
                }
                else {
                    handleAdvance();
                }
            }, 350);
        }
        else {
            if (raceActive) {
                // One pass only, no retries: a wrong pick in a Race is final for that
                // card — tagged 'incorrect' ("The Dead" in the summary) — and the race
                // moves straight to the next card. No missedSet/sessionEverMissed
                // bookkeeping (nothing to review later) and no persistence.
                setFlashWrongIdx(idx);
                setTimeout(() => {
                    setFlashWrongIdx(null);
                    setSessionResults((prev) => ({ ...prev, [id]: { elapsedSeconds, outcome: 'incorrect' } }));
                    handleRaceAdvance();
                }, 400);
                return;
            }
            if (sessionAffectsProgress)
                practiceDirtyRef.current = true;
            const isFirstMiss = firstAttempt;
            if (isFirstMiss) {
                setMissedSet((prev) => new Set(prev).add(id));
                setSessionEverMissed((prev) => new Set(prev).add(id));
                setFirstAttempt(false);
            }
            setFlashWrongIdx(idx);
            setWrongPicks((p) => [...p, idx]); // [2026-12-27] keep it marked
            setTimeout(() => {
                setFlashWrongIdx(null);
                // Same "after the flash" timing as the correct-answer branch above,
                // and same reasoning: saving mid-animation would re-render and cut
                // the red flash short. Only fires once per card (isFirstMiss), same
                // as the missedSet/sessionEverMissed bookkeeping above.
                if (sessionAffectsProgress && isFirstMiss && !sessionEverMissed.has(id)) {
                    const updated = cardsRef.current.map((c) => {
                        if (c.id !== id)
                            return c;
                        const { move, ...patch } = scheduleCard(c, 'incorrect', deckNameOf(c), reviewInfo(elapsedSeconds, { wrong: opt.text }));
                        return { ...c, ...patch, difficulty: 'incorrect', updatedAt: Date.now() };
                    });
                    persistCards(updated);
                }
            }, 400);
        }
    }
    // ===== [Previous change — Cards Writing Mode] ANSWERING A WRITING CARD =====
    // normalizeAnswer: makes a typed answer and the stored answer comparable — lower-cases,
    // collapses runs of spaces, trims, and drops ONE trailing . , ; : ! ? — so "delhi." matches
    // "Delhi". Spelling still has to be exact ("Delli" is wrong). To make matching looser or
    // stricter, change this one function.
    // handleWriteSubmit: runs on Enter / the Check button. wrongSoFar (0, 1, 2) is how many wrong
    // tries this card has had. A right answer maps wrongSoFar -> outcome: 0 'strong', 1 'good',
    // 2 'weak'. A wrong answer on the 3rd try (wrongSoFar >= 2) is 'incorrect' and reveals the
    // answer. settle() records the outcome in sessionResults (no time: elapsedSeconds is null)
    // and — only when sessionAffectsProgress (Review Due) — saves sr + difficulty. A card with an
    // explanation pauses on the solution screen only if it needed more than one try; a clean
    // first-try answer always auto-advances. The 350ms / 400ms timeouts are the green / red flash.
    function normalizeAnswer(s) {
        return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim().replace(/[.,;:!?]+$/, '');
    }
    // [2026-12-28] extra columns for the review history.
    const deckNameOf = (c) => (decks.find((d) => d.id === c.deckId) || {}).name || '';
    const reviewInfo = (sec, extra) => ({ sec, hint: hintUsedRef.current, pos: positionRef.current, u: googleEmail, ...extra });
    function handleWriteSubmit() {
        if (phase !== 'question' || writeRevealed || flashCorrectIdx !== null || flashWrongIdx !== null)
            return;
        const id = cycleOrder[cardPos];
        const card = cardsRef.current.find((c) => c.id === id);
        if (!card || !writeInput.trim())
            return;
        const wrongSoFar = writeWrongCount; // 0, 1 or 2
        if (sessionAffectsProgress)
            practiceDirtyRef.current = true;
        function settle(outcome) {
            setSessionResults((prev) => ({ ...prev, [id]: { elapsedSeconds: null, outcome } }));
            if (sessionAffectsProgress) {
                let phaseMove = null;
                persistCards(cardsRef.current.map((c) => {
                    if (c.id !== id)
                        return c;
                    const { move, ...patch } = scheduleCard(c, outcome, deckNameOf(c), reviewInfo(questionShownAtRef.current ? (Date.now() - questionShownAtRef.current) / 1000 : null, { tries: Math.min(3, wrongSoFar + 1), wrong: outcome === 'incorrect' ? writeInput.trim() : '', words: writeInput.trim().split(/\s+/).length }));
                    phaseMove = move;
                    return { ...c, ...patch, difficulty: outcome, reviewedDay: todayStr(), updatedAt: Date.now() }; // [2026-12-27] writing card is finished
                }));
                if (phaseMove)
                    setSessionMoves((prev) => ({ ...prev, [phaseMove]: prev[phaseMove] + 1 }));
            }
        }
        play(normalizeAnswer(writeInput) === normalizeAnswer(card.correctAnswer) ? 'correct' : 'wrong');
        if (normalizeAnswer(writeInput) === normalizeAnswer(card.correctAnswer)) {
            const outcome = ['strong', 'good', 'weak'][wrongSoFar];
            setFlashCorrectIdx(0);
            setTimeout(() => {
                setFlashCorrectIdx(null);
                settle(outcome);
                if (card.solution && wrongSoFar > 0)
                    setShowSolutionReveal(true);
                else
                    handleAdvance();
            }, 350);
        }
        else if (wrongSoFar >= 2) {
            setFlashWrongIdx(0);
            setTimeout(() => {
                setFlashWrongIdx(null);
                settle('incorrect');
                setWriteRevealed(true);
            }, 400);
        }
        else {
            setWriteWrongCount(wrongSoFar + 1);
            setFlashWrongIdx(0);
            setTimeout(() => {
                setFlashWrongIdx(null);
                setWriteInput('');
                if (writeInputRef.current)
                    writeInputRef.current.focus();
            }, 400);
        }
    }
    // ===== FUNCTIONS: DECK / CARD CRUD (search: FUNCTIONS: DECK CARD CRUD) =====
    // createDeck: the "Create Deck" button on the New Deck screen.
    function createDeck() {
        const name = newDeckName.trim();
        if (!name)
            return;
        const category = newDeckCategory.trim() || null;
        const deck = {
            id: `d_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
            name,
            category,
            createdAt: Date.now(),
        };
        const nextDecks = [...decks, deck];
        persistDecks(nextDecks);
        triggerAutoBackup({ decks: true }, nextDecks);
        setSelectedDeckId(deck.id);
        setNewDeckName('');
        setNewDeckCategory('');
        setImportText('');
        setParsedPreview(null);
        setView('deckChoice');
    }
    // [Separate card sets — 2026-12-07] Parses with the rules of whichever card set you are
    // importing into. [2026-12-22] Both modes now need 4 or 5 @ lines (Writing cards need their 3
    // wrong options too and start in the MCQ phase).
    function handleImportParse() {
        setParsedPreview(parseCards(importText, writeMode ? 'writing' : 'mcq'));
    }
    // commitImport: the "Import" button — parses pasted text into real cards and adds them to the selected deck.
    function commitImport() {
        if (!parsedPreview || parsedPreview.cards.length === 0 || !selectedDeckId)
            return;
        // [Separate card sets — 2026-12-07] importCardMode comes from the parsed cards themselves, so
        // exactly what was previewed is what gets saved. "Replace" only removes this deck's cards
        // of the SAME mode — importing Writing cards with Replace never deletes the deck's MCQ
        // cards, and vice versa.
        const importCardMode = cardMode(parsedPreview.cards[0]);
        // [2026-12-22] Writing cards always enter the MCQ phase (sr level 1 = Day 0, due today).
        const withMeta = parsedPreview.cards.map((c) => ({ ...c, mode: importCardMode, ...(importCardMode === 'writing' ? { phase: 'mcq' } : {}), deckId: selectedDeckId, latest: true, sr: { level: 1, due: LEARNED_DUE }, difficulty: 'good', updatedAt: Date.now() }));
        const next = importMode === 'replace'
            ? [...cards.filter((c) => !(c.deckId === selectedDeckId && cardMode(c) === importCardMode)), ...withMeta]
            : [...cards, ...withMeta];
        persistCards(next);
        triggerAutoBackup({ cards: true, deckId: selectedDeckId }, undefined, next);
        setImportText('');
        setParsedPreview(null);
        setView('deck');
    }
    // saveCycleSize: the one remaining control in Settings that affects how practice
    // sessions are batched. (Practice order used to live here too — it's now per-deck,
    // see updateDeckPracticeOrder, plus the ephemeral raceOrderChoice for Flashcards Race.)
    function saveCycleSize() {
        const n = Math.max(1, parseInt(cycleSizeDraft, 10) || 1);
        persistSettings(n);
        setCycleSizeDraft(String(n));
    }
    // resetEverything: Settings > Danger Zone > wipe all local data.
    // Deliberately does NOT touch Google Drive — your Drive backup survives
    // a reset so you can restore from it if this was a mistake.
    function resetEverything() {
        persistDecks([]);
        persistCards([]);
        persistNotes([]);
        setConfirmReset(false);
        setSelectedDeckId(null);
        setView('home');
    }
    // Deletions (category/deck/card) deliberately do NOT auto-backup — a destructive
    // action shouldn't silently propagate to Drive. A manual "Back Up Now" is needed
    // to actually save the change there.
    // ===== FUNCTIONS: EDIT ZONE (search: FUNCTIONS: EDIT ZONE) =====
    // deleteDeck / deleteCategory / deleteSingleCard: all deletions. On
    // purpose, none of these call triggerAutoBackup — deleting something is
    // the one action that should never silently reach Google Drive. A note
    // is shown asking for a manual "Back Up Now" instead.
    function deleteDeck(deckId) {
        const nextDecks = decks.filter((d) => d.id !== deckId);
        const nextCards = cards.filter((c) => c.deckId !== deckId);
        const nextNotes = notes.filter((n) => n.deckId !== deckId);
        persistDecks(nextDecks);
        persistCards(nextCards);
        persistNotes(nextNotes);
        persistBackupMeta({ deletedDeckIds: [...new Set([...deletedDeckIdsRef.current, deckId])] });
        setEditZoneNotice(googleSignedIn ? 'Deck deleted. Back up manually to save this on Drive.' : 'Deck deleted.');
    }
    function deleteCategory(categoryKey) {
        const isUncategorized = categoryKey === 'Uncategorized';
        const match = (d) => (isUncategorized ? !d.category || !d.category.trim() : d.category === categoryKey);
        const removedDeckIds = new Set(decks.filter(match).map((d) => d.id));
        const nextDecks = decks.filter((d) => !removedDeckIds.has(d.id));
        const nextCards = cards.filter((c) => !removedDeckIds.has(c.deckId));
        const nextNotes = notes.filter((n) => !removedDeckIds.has(n.deckId));
        persistDecks(nextDecks);
        persistCards(nextCards);
        persistNotes(nextNotes);
        persistBackupMeta({ deletedDeckIds: [...new Set([...deletedDeckIdsRef.current, ...removedDeckIds])] });
        setEditZoneNotice(googleSignedIn ? 'Category and its decks deleted. Back up manually to save this on Drive.' : 'Category and its decks deleted.');
    }
    // renameCategory / renameDeck: unlike deletions, renames DO trigger an auto-backup — they're not destructive.
    function renameCategory(categoryKey, newName) {
        const name = newName.trim();
        if (!name)
            return;
        const isUncategorized = categoryKey === 'Uncategorized';
        const match = (d) => (isUncategorized ? !d.category || !d.category.trim() : d.category === categoryKey);
        const nextDecks = decks.map((d) => (match(d) ? { ...d, category: name } : d));
        persistDecks(nextDecks);
        triggerAutoBackup({ decks: true }, nextDecks);
    }
    function renameDeck(deckId, newName) {
        const name = newName.trim();
        if (!name)
            return;
        const nextDecks = decks.map((d) => (d.id === deckId ? { ...d, name } : d));
        persistDecks(nextDecks);
        triggerAutoBackup({ decks: true }, nextDecks);
    }
    // updateDeckThinkTime: the brain icon in Edit Zone's deck list — sets extra
    // thinking seconds added to that deck's Strong/Good cutoffs (for decks that
    // legitimately need longer, like math). Because this changes what "Strong"
    // and "Good" even mean for the deck, every card's level and difficulty reset
    // to their defaults — old timings aren't comparable under the new cutoffs.
    // Like deletions, this deliberately skips auto-backup — a manual "Back Up
    // Now" is needed to save the change to Drive.
    function updateDeckThinkTime(deckId, strongOffsetSec, goodOffsetSec) {
        const clamp = (n) => Math.max(0, Math.min(1200, Number.isFinite(n) ? n : 0));
        const nextDecks = decks.map((d) => d.id === deckId ? { ...d, strongOffsetSec: clamp(strongOffsetSec), goodOffsetSec: clamp(goodOffsetSec) } : d);
        // [Separate card sets — 2026-12-07] Think time is about answer SPEED, and Writing cards have
        // no timing — so only this deck's MCQ cards are reset. Writing cards keep their progress.
        const nextCards = cards.map((c) => (c.deckId === deckId && cardMode(c) === 'mcq' && c.phase !== 'learned' && !c.latest ? { ...c, sr: defaultSr(), difficulty: 'good', updatedAt: Date.now() } : c));
        persistDecks(nextDecks);
        persistCards(nextCards);
        setEditZoneNotice(googleSignedIn ? 'Think time updated and MCQ card progress reset (Writing cards untouched). Back up manually to save this on Drive.' : 'Think time updated and MCQ card progress reset (Writing cards untouched).');
    }
    // updateDeckPracticeOrder: the Practice Order dropdown on the Deck screen, just
    // below "Spaced Repetition · MCQ". Unlike updateDeckThinkTime above, this DOES
    // trigger an immediate auto-backup — per spec it should save to Drive as soon as
    // it's set, not wait for a manual "Back Up Now". Doesn't touch cards/SR at all.
    function updateDeckPracticeOrder(deckId, order) {
        const nextDecks = decks.map((d) => (d.id === deckId ? { ...d, practiceOrder: order } : d));
        persistDecks(nextDecks);
        triggerAutoBackup({ decks: true }, nextDecks);
    }
    // updateCategoryThinkTime: the brain icon in Edit Zone's category list —
    // same idea as updateDeckThinkTime, but applies the offset to EVERY deck in
    // the category at once, and resets EVERY card in all of those decks. Also
    // skips auto-backup, same reasoning as the single-deck version.
    function updateCategoryThinkTime(categoryKey, strongOffsetSec, goodOffsetSec) {
        const clamp = (n) => Math.max(0, Math.min(1200, Number.isFinite(n) ? n : 0));
        const isUncategorized = categoryKey === 'Uncategorized';
        const inCategory = (d) => (isUncategorized ? !d.category || !d.category.trim() : d.category === categoryKey);
        const affectedDeckIds = new Set(decks.filter(inCategory).map((d) => d.id));
        const nextDecks = decks.map((d) => affectedDeckIds.has(d.id) ? { ...d, strongOffsetSec: clamp(strongOffsetSec), goodOffsetSec: clamp(goodOffsetSec) } : d);
        // [Separate card sets — 2026-12-07] MCQ cards only — same reason as updateDeckThinkTime.
        const nextCards = cards.map((c) => (affectedDeckIds.has(c.deckId) && cardMode(c) === 'mcq' && c.phase !== 'learned' && !c.latest ? { ...c, sr: defaultSr(), difficulty: 'good', updatedAt: Date.now() } : c));
        persistDecks(nextDecks);
        persistCards(nextCards);
        setEditZoneNotice(googleSignedIn
            ? `Think time updated for ${affectedDeckIds.size} deck${affectedDeckIds.size !== 1 ? 's' : ''} and their MCQ card progress reset. Back up manually to save this on Drive.`
            : `Think time updated for ${affectedDeckIds.size} deck${affectedDeckIds.size !== 1 ? 's' : ''} and their MCQ card progress reset.`);
    }
    // beginEditCard / saveEditCard: the pencil icon in Edit Zone's card list.
    // Editing re-parses the card through parseCards (same rules as Import),
    // and always resets that card's difficulty back to Good (the new default) — the level stays untouched.
    function beginEditCard(card) {
        setEditingCardId(card.id);
        setEditingCardDraft(cardToRawText(card));
        setEditingCardError('');
    }
    function cancelEditCard() {
        setEditingCardId(null);
        setEditingCardDraft('');
        setEditingCardError('');
    }
    // [Separate card sets — 2026-12-07] The edit is parsed with the card's OWN mode, so an MCQ card
    // still needs 4 or 5 @ lines, and so does a Writing card [2026-12-22] (an OLD Writing card with no
    // wrong options may still be saved with 1 or 2 @ lines). A card can never change mode here.
    function saveEditCard() {
        const editedCard = cards.find((c) => c.id === editingCardId) || {};
        const editMode = cardMode(editedCard);
        // [2026-12-22] An old Writing card that never had wrong options may still be edited in
        // its 1-2 @ line form (or upgraded by adding the 3 wrong options). Every other card
        // needs 4 or 5 @ lines.
        const legacyNoOptions = editMode === 'writing' && !(editedCard.distractors && editedCard.distractors.length);
        const { cards: parsed, errors } = parseCards(editingCardDraft, editMode, { allowLegacyNoOptions: legacyNoOptions });
        if (errors.length) {
            setEditingCardError(errors[0]);
            return;
        }
        if (parsed.length !== 1) {
            setEditingCardError(legacyNoOptions
                ? 'Edit one card at a time — needs exactly one $question with 1 or 2 @ lines (or 4 or 5 to add wrong options).'
                : 'Edit one card at a time — needs exactly one $question with 4 or 5 @ lines.');
            return;
        }
        const p = parsed[0];
        const editedDeckId = editedCard.deckId;
        const nextCards = cards.map((c) => c.id === editingCardId
            ? { ...c, question: p.question, correctAnswer: p.correctAnswer, distractors: p.distractors, hint: p.hint, solution: p.solution, distractorSolutions: p.distractorSolutions || null, difficulty: 'good', updatedAt: Date.now() }
            : c);
        persistCards(nextCards);
        triggerAutoBackup({ cards: true, deckId: editedDeckId }, undefined, nextCards);
        setEditingCardId(null);
        setEditingCardDraft('');
        setEditingCardError('');
    }
    function deleteSingleCard(cardId) {
        const nextCards = cards.filter((c) => c.id !== cardId);
        persistCards(nextCards);
        setEditZoneNotice(googleSignedIn ? 'Card deleted. Back up manually to save this on Drive.' : 'Card deleted.');
        setConfirmDeleteCardId(null);
    }
    // ===== FUNCTIONS: NOTES CRUD (search: FUNCTIONS: NOTES CRUD) =====
    // importNote: Deck > Notes > Import. Each import creates exactly ONE note —
    // pasted/imported content is never auto-split, per how this feature was
    // scoped. Starts at level 1, due immediately, like a brand new card.
    // contentType: 'markdown' (default) renders through NoteBody's Markdown+math
    // pipeline; 'html' renders through a sandboxed iframe instead (see
    // SECTION: NOTE READ) — needed for real interactivity (buttons, JS), which
    // plain HTML injection can't run.
    // handleNoteFileSelected: "Import from Local Storage" on the Notes list —
    // reads a picked .md or .html file straight from the device, detects which
    // kind it is from the file extension, and pre-fills the title (from the
    // filename) and body on the Import screen so the user just confirms/saves.
    async function handleNoteFileSelected(e) {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file)
            return;
        try {
            const text = await file.text();
            const isHtml = /\.html?$/i.test(file.name);
            const titleGuess = file.name.replace(/\.(html?|md|markdown)$/i, '');
            setNoteImportTitle(titleGuess);
            setNoteImportBody(text);
            setNoteImportContentType(isHtml ? 'html' : 'markdown');
            setView('noteImport');
        }
        catch (err) {
            setEditZoneNotice("Couldn't read that file.");
        }
    }
    // handleCardFileSelected: "Upload" on the Cards import type chooser (Home screen
    // Import → Cards → Upload) — reads a picked text file straight from the device and
    // pre-fills the $/@/# textarea on the Import screen. Nothing is parsed or saved yet;
    // same as pasting the text by hand, the user still has to tap Parse, then Add to
    // Deck / Replace Deck Cards before anything touches storage or Drive.
    async function handleCardFileSelected(e) {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file)
            return;
        try {
            const text = await file.text();
            setSelectedDeckId((id) => id || (decks[0] && decks[0].id) || null);
            setImportText(text);
            setParsedPreview(null);
            setView('import');
        }
        catch (err) {
            setEditZoneNotice("Couldn't read that file.");
        }
    }
    function importNote(deckId, title, body, contentType) {
        const trimmedTitle = title.trim();
        if (!trimmedTitle || !body.trim())
            return;
        const now = Date.now();
        const note = {
            id: `note_${now}_${Math.random().toString(36).slice(2, 9)}`,
            deckId,
            title: trimmedTitle,
            body,
            contentType: contentType === 'html' ? 'html' : 'markdown',
            createdAt: now,
            modifiedAt: now,
            updatedAt: now,
        };
        const nextNotes = [...notes, note];
        persistNotes(nextNotes);
        triggerAutoBackup({ notes: true, deckId }, undefined, undefined, nextNotes);
        setNoteImportTitle('');
        setNoteImportBody('');
        setNoteImportContentType('markdown');
    }
    // Notes are plain documents: no spaced repetition.
    const notesRef = useRef(notes);
    notesRef.current = notes;
    function addNote(deckId) {
        const now = Date.now();
        const note = { id: `note_${now}_${Math.random().toString(36).slice(2, 9)}`, deckId, title: 'Untitled note', body: '', contentType: 'rich', createdAt: now, modifiedAt: now, updatedAt: now };
        persistNotes([...notesRef.current, note]);
        setSelectedNoteId(note.id);
        setView('noteRead');
    }
// [Long Answer + AI] saves an AI note as a new note.
    function addAiNote(deckId, title, body) {
        const now = Date.now();
        const note = { id: `note_${now}_${Math.random().toString(36).slice(2, 9)}`, deckId, title, body, contentType: 'rich', createdAt: now, modifiedAt: now, updatedAt: now };
        const next = [...notesRef.current, note];
        notesRef.current = next;
        persistNotes(next);
        triggerAutoBackup({ notes: true, deckId }, undefined, undefined, next);
        setSelectedNoteId(note.id);
        setView('noteRead');
    }
    const dirtyNoteRef = useRef(false);
    // saves while typing; uploads to Drive once, when the editor closes
    function saveNote(id, patch, done) {
        const old = notesRef.current.find((n) => n.id === id);
        if (!old) return;
        let next = notesRef.current;
        if (Object.keys(patch).some((k) => patch[k] !== old[k])) {
            const now = Date.now();
            next = next.map((n) => (n.id === id ? { ...n, ...patch, modifiedAt: now, updatedAt: now } : n));
            notesRef.current = next;
            dirtyNoteRef.current = true;
            persistNotes(next);
        }
        if (done && dirtyNoteRef.current) {
            dirtyNoteRef.current = false;
            triggerAutoBackup({ notes: true, deckId: old.deckId }, undefined, undefined, next);
        }
    }
    function beginEditNote(note) {
        setEditingNoteId(note.id);
        setEditingNoteTitleDraft(note.title);
        setEditingNoteBodyDraft(note.body);
    }
    function cancelEditNote() {
        setEditingNoteId(null);
        setEditingNoteTitleDraft('');
        setEditingNoteBodyDraft('');
    }
    // saveEditNote: Settings > Edit Zone > Notes > pencil. Updates modifiedAt
    // (drives "Modified Recently First" sorting) but deliberately leaves the
    // level/due schedule untouched — same "edit doesn't reset progress"
    // philosophy already used for card edits.
    function saveEditNote() {
        const title = editingNoteTitleDraft.trim();
        if (!title || !editingNoteBodyDraft.trim())
            return;
        const editedNoteDeckId = (notes.find((n) => n.id === editingNoteId) || {}).deckId;
        const nextNotes = notes.map((n) => n.id === editingNoteId ? { ...n, title, body: editingNoteBodyDraft, modifiedAt: Date.now(), updatedAt: Date.now() } : n);
        persistNotes(nextNotes);
        triggerAutoBackup({ notes: true, deckId: editedNoteDeckId }, undefined, undefined, nextNotes);
        setEditingNoteId(null);
        setEditingNoteTitleDraft('');
        setEditingNoteBodyDraft('');
    }
    // deleteNote: like deleteSingleCard, deliberately skips auto-backup.
    function deleteNote(noteId) {
        const nextNotes = notes.filter((n) => n.id !== noteId);
        persistNotes(nextNotes);
        setEditZoneNotice(googleSignedIn ? 'Note deleted. Back up manually to save this on Drive.' : 'Note deleted.');
        setConfirmDeleteNoteId(null);
    }
    const today = todayStr();
    const categories = Array.from(new Set(decks.map((d) => d.category).filter(Boolean)));
    // [Separate card sets — 2026-12-07] totalDue (Home ring, "Review All Due", sidebar Due) counts
    // MCQ cards ONLY. Writing cards are reviewed inside each deck's Cards Writing Mode, so they
    // get their own count (totalWritingDue, shown as a chip on Home).
    const totalDue = cards.filter((c) => cardMode(c) === 'mcq' && c.sr && c.sr.due <= today).length;
    const totalWritingDue = cards.filter((c) => cardMode(c) === 'writing' && c.sr && c.sr.due <= today).length;
    // activeCardMode: the card set the open deck screens are showing. Every deck screen below
    // (Deck, Practice All, Practice by Difficulty, Sheet, Import) filters with it.
    const history = () => loadHistory(getDriveAccessToken, googleSignedIn ? googleEmail : null);
    const activeCardMode = writeMode ? 'writing' : 'mcq';
    const selectedDeck = decks.find((d) => d.id === selectedDeckId) || null;
    const currentCard = view === 'practice' && cycleOrder.length ? cards.find((c) => c.id === cycleOrder[cardPos]) : null;
    const COLORS = darkMode ? COLORS_DARK : COLORS_LIGHT;
    const fontStyle = { fontFamily: "'Atkinson Hyperlegible', sans-serif" };
    const monoStyle = { fontFamily: "'Atkinson Hyperlegible', sans-serif" };
    let content = null;
    if (!loaded) {
        content = (React.createElement("div", { className: "py-16 text-center", style: { ...monoStyle, color: COLORS.inkFaint } }, "loading decks..."));
        // =====================================================================
        // SECTION: HOME SCREEN  (search: SECTION: HOME SCREEN)
        // Review All Due button, New Deck / Import, search bar, category-grouped
        // deck list, Continue with Google. Colors come from COLORS.* (search
        // SECTION: COLOR PALETTE). Spacing between blocks: change the "gap-3" /
        // "mb-*" classNames. Deck card padding: change "p-4" on each deck button.
        // =====================================================================
    }
    else if (view === 'home') {
        const q = searchQuery.trim().toLowerCase();
        const allCategoryKeys = Array.from(new Set(decks.map((d) => (d.category && d.category.trim()) ? d.category.trim() : 'Uncategorized'))).sort((a, b) => {
            if (a === 'Uncategorized')
                return 1;
            if (b === 'Uncategorized')
                return -1;
            return a.localeCompare(b);
        });
        const searchedDecks = decks.filter((d) => {
            const matchesQuery = !q || d.name.toLowerCase().includes(q) || (d.category || '').toLowerCase().includes(q);
            const deckCategory = (d.category && d.category.trim()) ? d.category.trim() : 'Uncategorized';
            const matchesCategory = activeCategory === 'All' || deckCategory === activeCategory;
            return matchesQuery && matchesCategory;
        });
        const grouped = {};
        searchedDecks.forEach((d) => {
            const key = d.category && d.category.trim() ? d.category.trim() : 'Uncategorized';
            if (!grouped[key])
                grouped[key] = [];
            grouped[key].push(d);
        });
        const categoryKeys = Object.keys(grouped).sort((a, b) => {
            if (a === 'Uncategorized')
                return 1;
            if (b === 'Uncategorized')
                return -1;
            return a.localeCompare(b);
        });
        const homeNoticeColor = driveNotice?.tone === 'error' ? COLORS.red : driveNotice?.tone === 'success' ? COLORS.green : COLORS.mustardText;
        const homeNoticeBg = driveNotice?.tone === 'error' ? COLORS.redBg : driveNotice?.tone === 'success' ? COLORS.greenBg : COLORS.mustardBg;
        // [Separate card sets — 2026-12-07] The ring + hero count MCQ cards only (see totalDue).
        const totalCardsAll = cards.filter((c) => cardMode(c) === 'mcq').length;
        const RING_R = 52;
        const RING_C = 2 * Math.PI * RING_R;
        const today_ = progress(cards); // [2026-12-28] today's MCQ + Writing + Long
        const totalLongDue = cards.filter((c) => cardMode(c) === 'long' && c.sr && c.sr.due <= today).length;
        const ringOffset = RING_C * (1 - today_.part);
        const ringColor = blend(COLORS.mustard, COLORS.green, today_.part);
        const hour = new Date().getHours();
        const greeting = "Today’s Review"; // [2026-12-27]
        // Signature element: a ring dial (fits the "spaced repetition" concept —
        // literally how much of today's review cycle is left) instead of flat
        // stat tiles. Fills via CSS custom properties + the .ring-progress
        // keyframe defined in SECTION: APP FRAME's <style> block.
        const ringEl = (React.createElement("div", { className: "relative shrink-0 w-28 h-28 lg:w-36 lg:h-36" },
            React.createElement("svg", { viewBox: "0 0 120 120", className: "w-full h-full" },
                React.createElement("circle", { cx: 60, cy: 60, r: RING_R, fill: "none", stroke: COLORS.rule, strokeWidth: 10 }),
                React.createElement("circle", { cx: 60, cy: 60, r: RING_R, fill: "none", stroke: ringColor, strokeWidth: 10, strokeLinecap: "round", className: "ring-progress", style: { strokeDasharray: RING_C, '--ring-from': RING_C, '--ring-to': ringOffset } })),
            React.createElement("div", { className: "absolute inset-0 flex flex-col items-center justify-center" }, today_.total > 0 ? (React.createElement(React.Fragment, null,
                React.createElement("span", { style: { ...fontStyle, color: COLORS.ink }, className: "text-2xl lg:text-3xl font-bold leading-none" }, `${today_.done}/${today_.total}`),
                React.createElement("span", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs tracking-widest uppercase mt-1" }, "Reviewed"))) : (React.createElement(React.Fragment, null,
                React.createElement(Check, { size: 26, style: { color: COLORS.green } }),
                React.createElement("span", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs tracking-widest uppercase mt-1" }, "nothing due"))))));
        const statChipsEl = (React.createElement("div", { className: "flex flex-wrap gap-2" },
            React.createElement("div", { className: "flex items-center gap-1.5 rounded-full px-3 py-1.5 shrink-0 whitespace-nowrap", style: { backgroundColor: COLORS.neutralBg } },
                React.createElement(Layers, { size: 12, style: { color: COLORS.ink } }),
                React.createElement("span", { style: { ...monoStyle, color: COLORS.ink }, className: "text-xs font-bold" }, decks.length),
                React.createElement("span", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs" }, decks.length === 1 ? 'deck' : 'decks')),
            totalWritingDue > 0 && (React.createElement("div", { className: "flex items-center gap-1.5 rounded-full px-3 py-1.5 shrink-0 whitespace-nowrap", style: { backgroundColor: COLORS.cardsAccentBg } },
                React.createElement(Pencil, { size: 12, style: { color: COLORS.cardsAccent } }),
                React.createElement("span", { style: { ...monoStyle, color: COLORS.cardsAccent }, className: "text-xs font-bold" }, totalWritingDue),
                React.createElement("span", { style: { ...monoStyle, color: COLORS.cardsAccent }, className: "text-xs" }, "writing due"))),
            totalLongDue > 0 && React.createElement("div", { className: "rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap", style: { backgroundColor: COLORS.cardsAccentBg, color: COLORS.cardsAccent } }, `${totalLongDue} long due`)));
        const heroEl = (React.createElement("div", { className: "flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-8" },
            React.createElement("div", { className: "flex items-center gap-4 lg:gap-6" },
                ringEl,
                React.createElement("div", { className: "flex flex-col gap-2 min-w-0" },
                    React.createElement("div", null,
                        React.createElement("h1", { style: { ...fontStyle, color: COLORS.ink }, className: "text-lg lg:text-3xl font-bold whitespace-nowrap" }, `${greeting}: ${today_.total}`),),
                    statChipsEl)),
            React.createElement("button", { onClick: () => {
                    // [Separate card sets — 2026-12-07] MCQ cards only; Writing cards are reviewed inside a deck.
                    const dueIds = cards.filter((c) => cardMode(c) === 'mcq' && c.sr && c.sr.due <= today).map((c) => c.id);
                    beginSession(dueIds, 'home', 'All Decks \u00B7 Due');
                }, disabled: totalDue === 0, style: { backgroundColor: totalDue > 0 ? COLORS.accent : COLORS.disabledBg, color: totalDue > 0 ? COLORS.onAccent : '#fff', ...fontStyle }, className: "w-full lg:w-auto lg:ml-auto rounded-xl py-3 px-6 text-white font-bold tracking-wide flex items-center justify-center gap-2 transition-transform active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-offset-2 lg:py-4 lg:text-base lg:rounded-2xl" },
                React.createElement(RefreshCw, { size: 16 }),
                "Review All Due \u00B7 MCQ")));
        const noticeEl = driveNotice && (React.createElement("div", { className: "rounded-lg border-2 px-3 py-2 flex items-start gap-2", style: { borderColor: homeNoticeColor, backgroundColor: homeNoticeBg } },
            driveNotice.tone === 'error' ? (React.createElement(AlertTriangle, { size: 16, style: { color: homeNoticeColor }, className: "shrink-0 mt-0.5" })) : (React.createElement(Check, { size: 16, style: { color: homeNoticeColor }, className: "shrink-0 mt-0.5" })),
            React.createElement("span", { style: { ...fontStyle, color: homeNoticeColor }, className: "text-xs leading-relaxed" }, driveNotice.text)));
        const actionRowEl = (React.createElement("div", { className: "flex gap-2 lg:gap-3" },
            React.createElement("button", { onClick: () => setView('newDeck'), 'data-home': true, style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: (sidebarHidden ? "" : "lg:hidden ") + "flex-1 rounded-xl border-2 py-2.5 font-bold flex items-center justify-center gap-1 text-sm transition-transform active:scale-[0.98] focus:outline-none focus:ring-2 lg:py-3 lg:rounded-2xl" },
                React.createElement(Plus, { size: 16 }), " New Deck"),
            React.createElement("button", { onClick: () => {
                    if (!decks.length)
                        return;
                    setSelectedDeckId((id) => id || decks[0].id);
                    setImportOrigin('home');
                    setView('importChoice');
                }, disabled: decks.length === 0, style: { borderColor: COLORS.rule, color: decks.length ? COLORS.ink : COLORS.inkFaint, ...fontStyle }, className: "flex-1 rounded-xl border-2 py-2.5 font-bold flex items-center justify-center gap-1 text-sm disabled:opacity-50 transition-transform active:scale-[0.98] focus:outline-none focus:ring-2 lg:py-3 lg:rounded-2xl" },
                React.createElement(Upload, { size: 16 }), " Import")));
        const searchEl = decks.length > 0 && (React.createElement("div", { className: "relative" },
            React.createElement(Search, { size: 16, style: { color: COLORS.inkFaint }, className: "absolute left-3 top-1/2 -translate-y-1/2" }),
            React.createElement("input", { type: "text", value: searchQuery, onChange: (e) => setSearchQuery(e.target.value), placeholder: "Search decks or categories", style: { ...fontStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2" })));
        // Category filter chips: only worth showing once decks span more than
        // one category — otherwise it's a control with nothing to filter.
        const chipsEl = allCategoryKeys.length > 1 && (React.createElement("div", { className: "flex gap-2 overflow-x-auto pb-1 -mx-1 px-1" }, ['All', ...allCategoryKeys].map((cat) => {
            const isActive = activeCategory === cat;
            return (React.createElement("button", { key: cat, onClick: () => setActiveCategory(cat), style: { backgroundColor: isActive ? COLORS.accent : COLORS.card, color: isActive ? COLORS.onAccent : '#fff', color: isActive ? COLORS.onAccent : COLORS.ink, borderColor: isActive ? COLORS.accent : COLORS.rule, ...monoStyle }, className: "shrink-0 rounded-full border-2 px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-transform active:scale-95" }, cat));
        })));
        const deckListEl = decks.length === 0 ? (React.createElement("p", { style: { ...fontStyle, color: COLORS.inkFaint }, className: "text-sm px-1 mt-2" }, "No decks yet. Create one to start building your first set of questions.")) : searchedDecks.length === 0 ? (React.createElement("p", { style: { ...fontStyle, color: COLORS.inkFaint }, className: "text-sm px-1 mt-2" },
            "No decks match \"", searchQuery, "\".")) : (React.createElement("div", { className: "flex flex-col gap-4 mt-1 lg:gap-6" }, categoryKeys.map((cat) => (React.createElement("div", { key: cat, className: "flex flex-col gap-2" },
            activeCategory === 'All' && (React.createElement("div", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs tracking-widest uppercase" }, cat)),
            React.createElement("div", { className: "grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-3 xl:grid-cols-3" }, grouped[cat].map((deck) => {
                // [Separate card sets — 2026-12-07] deckCards = this deck's MCQ cards, deckCardsWriting =
                // its Writing cards (two separate sets). The pill + progress bar describe the whole deck
                // (both sets together); the icon line below shows each set on its own.
                const deckCards = cards.filter((c) => c.deckId === deck.id && cardMode(c) === 'mcq');
                const deckCardsWriting = cards.filter((c) => c.deckId === deck.id && cardMode(c) === 'writing');
                const deckNotes = notes.filter((n) => n.deckId === deck.id);
                const deckLongCards = cards.filter((c) => c.deckId === deck.id && cardMode(c) === 'long'); // [2026-12-28]
                const longDueCount = deckLongCards.filter((c) => c.sr && c.sr.due <= today).length;
                const dueCount = deckCards.filter((c) => c.sr && c.sr.due <= today).length;
                const writingDueCount = deckCardsWriting.filter((c) => c.sr && c.sr.due <= today).length;
                const deckCardsAny = deckCards.length + deckCardsWriting.length + deckLongCards.length;
                const deckDueAny = dueCount + writingDueCount + longDueCount;
                const empty = deckCardsAny === 0;
                const pillLabel = empty ? 'empty' : deckDueAny > 0 ? `${deckDueAny} due` : 'up to date';
                const pillColor = empty ? COLORS.inkFaint : deckDueAny > 0 ? COLORS.mustard : COLORS.green;
                const pillBg = empty ? COLORS.rule : deckDueAny > 0 ? COLORS.mustardBg : COLORS.greenBg;
                const cardsDueColor = deckCards.length === 0 ? COLORS.inkFaint : dueCount > 0 ? COLORS.mustard : COLORS.green;
                const writingDueColor = deckCardsWriting.length === 0 ? COLORS.inkFaint : writingDueCount > 0 ? COLORS.mustard : COLORS.green;
                const readyPct = deckCardsAny ? Math.round(((deckCardsAny - deckDueAny) / deckCardsAny) * 100) : 0;
                return (React.createElement("button", { key: deck.id, onClick: () => {
                        setSelectedDeckId(deck.id);
                        setView('deckChoice');
                    }, className: "w-full text-left rounded-xl border-2 px-4 py-3 flex flex-col gap-2 transition-transform duration-150 active:scale-[0.98] lg:p-5 lg:rounded-2xl lg:h-full lg:hover:-translate-y-0.5 lg:hover:shadow-lg shadow-sm", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
                    React.createElement("div", { className: "flex items-center justify-between gap-2" },
                        React.createElement("div", { style: { ...fontStyle, color: COLORS.ink }, className: "font-bold lg:text-base" }, deck.name),
                        React.createElement("span", { style: { ...monoStyle, color: pillColor, backgroundColor: pillBg }, className: "text-xs px-2 py-1 rounded-full shrink-0" }, pillLabel)),
                    React.createElement("div", { style: { ...monoStyle }, className: "text-xs flex flex-wrap items-center gap-x-3 gap-y-1" },
                        // [2026-12-27] plain words; empty types are hidden
                        deckCards.length > 0 && React.createElement("span", { style: { color: cardsDueColor } }, dueCount > 0 ? `MCQ: ${dueCount} due` : 'MCQ: up to date'),
                        deckCardsWriting.length > 0 && React.createElement("span", { style: { color: writingDueColor } }, writingDueCount > 0 ? `Writing: ${writingDueCount} due` : 'Writing: up to date'),
                        deckLongCards.length > 0 && React.createElement("span", { style: { color: longDueCount > 0 ? COLORS.mustard : COLORS.green } }, longDueCount > 0 ? `Long: ${longDueCount} due` : 'Long: up to date'),
                        deckNotes.length > 0 && React.createElement("span", { style: { color: COLORS.notesAccent } }, `Notes: ${deckNotes.length}`)),
                    !empty && (React.createElement("div", { className: "h-1.5 rounded-full overflow-hidden", style: { backgroundColor: COLORS.rule } }, React.createElement("div", { className: "h-full rounded-full transition-all duration-500", style: { width: `${progress(cards.filter((c) => c.deckId === deck.id)).part * 100}%`, backgroundColor: blend(COLORS.mustard, COLORS.green, progress(cards.filter((c) => c.deckId === deck.id)).part) } })))));
            })))))));
        const driveEl = !googleSignedIn ? (React.createElement("button", { onClick: handleGoogleSignIn, disabled: driveBusy, style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "w-full rounded-xl border-2 text-sm font-bold py-2.5 mt-2 flex items-center justify-center gap-2 disabled:opacity-50 transition-transform active:scale-[0.98]" },
            React.createElement(Cloud, { size: 16 }),
            " ",
            driveBusy ? 'Connecting…' : 'Continue with Google')) : (React.createElement("div", { className: "w-full rounded-xl border-2 text-xs py-2 mt-2 flex items-center justify-center gap-1", style: { borderColor: COLORS.rule, color: COLORS.green, ...monoStyle } },
            React.createElement(Check, { size: 13 }),
            " ",
            googleEmail || 'Signed in',
            " \u00B7 Drive backup on"));
        content = (React.createElement("div", { className: "flex flex-col gap-4 lg:gap-6" },
            heroEl,
            noticeEl,
            actionRowEl,
            decks.length > 0 && (React.createElement("div", { className: "flex flex-col gap-2" }, searchEl, chipsEl)),
            deckListEl,
            driveEl));
        // =====================================================================
        // SECTION: NEW DECK SCREEN  (search: SECTION: NEW DECK SCREEN)
        // Deck name + category input fields, Create button.
        // =====================================================================
    }
    else if (view === 'newDeck') {
        content = (React.createElement("div", { className: "flex flex-col gap-4" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('home'), title: "New Deck" }),
            React.createElement("div", null,
                React.createElement("label", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold block mb-1" }, "Deck Name"),
                React.createElement("input", { type: "text", value: newDeckName, onChange: (e) => setNewDeckName(e.target.value), placeholder: "e.g. SSC Vocabulary \u2014 Set 3", style: { ...fontStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 px-3 py-2 focus:outline-none focus:ring-2" })),
            React.createElement("div", null,
                React.createElement("label", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold block mb-1" }, "Category (optional)"),
                React.createElement("input", { type: "text", list: "category-list", value: newDeckCategory, onChange: (e) => setNewDeckCategory(e.target.value), placeholder: "e.g. Vocabulary, Current Affairs, Maths", style: { ...fontStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 px-3 py-2 focus:outline-none focus:ring-2" }),
                React.createElement("datalist", { id: "category-list" }, categories.map((c) => React.createElement("option", { key: c, value: c }))),
                React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs mt-1" }, "Leave blank to file this under Uncategorized.")),
            React.createElement("button", { onClick: createDeck, disabled: !newDeckName.trim(), style: { backgroundColor: newDeckName.trim() ? COLORS.accent : COLORS.disabledBg, color: newDeckName.trim() ? COLORS.onAccent : '#fff', ...fontStyle }, className: "w-full rounded-xl py-3 text-white font-bold tracking-wide disabled:opacity-60" }, "Create Deck")));
        // =====================================================================
        // SECTION: IMPORT TYPE CHOOSER  (search: SECTION: IMPORT TYPE CHOOSER)
        // Shown after tapping "New Deck" → Create Deck (lands here via deckChoice,
        // see SECTION: DECK CHOICE) and after the Home screen's "Import" button
        // (via importOrigin='home'). Cards vs Notes, then (for whichever type)
        // a method chooser — Write/Upload for Cards, Paste/Upload for Notes.
        // [Separate card sets — 2026-12-07] "Cards" is now two choices: Cards MCQ Mode and
        // Cards Writing Mode. Tapping one sets writeMode (which also picks the import format
        // and parser on the Import screen) and goes to the same Write/Upload chooser.
        // Nothing is parsed or saved on these screens; storage/Drive are only
        // touched once the user reaches Parse → Add to Deck (Cards) or
        // Parse & Save (Notes) on the screens these lead to.
        // =====================================================================
    }
    else if (view === 'importChoice') {
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('home'), title: "Import" }),
            React.createElement("p", { style: { ...fontStyle, color: COLORS.inkFaint }, className: "text-sm px-1" }, "What are you importing?"),
            React.createElement("button", { onClick: () => { setWriteMode(false); setView('importCardsChoice'); }, className: "w-full rounded-2xl border-2 p-6 flex flex-col items-center gap-1", style: { borderColor: COLORS.cardsAccent, backgroundColor: COLORS.cardsAccentBg } },
                React.createElement(Layers, { size: 22, style: { color: COLORS.cardsAccent } }),
                React.createElement("span", { style: { ...fontStyle, color: COLORS.cardsAccent }, className: "text-lg font-bold" }, "Cards MCQ Mode")),
            React.createElement("button", { onClick: () => { setWriteMode(true); setView('importCardsChoice'); }, className: "w-full rounded-2xl border-2 p-6 flex flex-col items-center gap-1", style: { borderColor: COLORS.cardsAccent, backgroundColor: COLORS.cardsAccentBg } },
                React.createElement(Pencil, { size: 22, style: { color: COLORS.cardsAccent } }),
                React.createElement("span", { style: { ...fontStyle, color: COLORS.cardsAccent }, className: "text-lg font-bold" }, "Cards Writing Mode")),
            React.createElement("button", { onClick: () => setView('importNotesChoice'), className: "w-full rounded-2xl border-2 p-6 flex flex-col items-center gap-1", style: { borderColor: COLORS.notesAccent, backgroundColor: COLORS.notesAccentBg } },
                React.createElement(BookOpen, { size: 22, style: { color: COLORS.notesAccent } }),
                React.createElement("span", { style: { ...fontStyle, color: COLORS.notesAccent }, className: "text-lg font-bold" }, "Notes"))));
    }
    else if (view === 'importCardsChoice') {
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('importChoice'), title: writeMode ? "Import Writing Cards" : "Import MCQ Cards" }),
            editZoneNotice && (React.createElement("div", { className: "rounded-lg border-2 px-3 py-2", style: { borderColor: COLORS.mustard, backgroundColor: COLORS.mustardBg } },
                React.createElement("span", { style: { ...monoStyle, color: COLORS.mustardText }, className: "text-xs" }, editZoneNotice))),
            React.createElement("p", { style: { ...fontStyle, color: COLORS.inkFaint }, className: "text-sm px-1" }, "How do you want to add them?"),
            React.createElement("button", { onClick: () => setView('import'), className: "w-full rounded-2xl border-2 p-6 flex flex-col items-center gap-1", style: { borderColor: COLORS.cardsAccent, backgroundColor: COLORS.cardsAccentBg } },
                React.createElement(Pencil, { size: 22, style: { color: COLORS.cardsAccent } }),
                React.createElement("span", { style: { ...fontStyle, color: COLORS.cardsAccent }, className: "text-lg font-bold" }, "Write")),
            React.createElement("input", { ref: cardFileInputRef, type: "file", accept: ".txt,.md,.markdown", onChange: handleCardFileSelected, className: "hidden" }),
            React.createElement("button", { onClick: () => cardFileInputRef.current && cardFileInputRef.current.click(), className: "w-full rounded-2xl border-2 p-6 flex flex-col items-center gap-1", style: { borderColor: COLORS.cardsAccent, backgroundColor: COLORS.cardsAccentBg } },
                React.createElement(Upload, { size: 22, style: { color: COLORS.cardsAccent } }),
                React.createElement("span", { style: { ...fontStyle, color: COLORS.cardsAccent }, className: "text-lg font-bold" }, "Upload"))));
    }
    else if (view === 'importNotesChoice') {
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('importChoice'), title: "Import Notes" }),
            editZoneNotice && (React.createElement("div", { className: "rounded-lg border-2 px-3 py-2", style: { borderColor: COLORS.mustard, backgroundColor: COLORS.mustardBg } },
                React.createElement("span", { style: { ...monoStyle, color: COLORS.mustardText }, className: "text-xs" }, editZoneNotice))),
            React.createElement("p", { style: { ...fontStyle, color: COLORS.inkFaint }, className: "text-sm px-1" }, "How do you want to add it?"),
            React.createElement("button", { onClick: () => { setNoteImportTitle(''); setNoteImportBody(''); setNoteImportContentType('markdown'); setView('noteImport'); }, className: "w-full rounded-2xl border-2 p-6 flex flex-col items-center gap-1", style: { borderColor: COLORS.notesAccent, backgroundColor: COLORS.notesAccentBg } },
                React.createElement(Clipboard, { size: 22, style: { color: COLORS.notesAccent } }),
                React.createElement("span", { style: { ...fontStyle, color: COLORS.notesAccent }, className: "text-lg font-bold" }, "Paste")),
            React.createElement("input", { ref: noteFileInputRef, type: "file", accept: ".md,.markdown,.html,.htm", onChange: handleNoteFileSelected, className: "hidden" }),
            React.createElement("button", { onClick: () => noteFileInputRef.current && noteFileInputRef.current.click(), className: "w-full rounded-2xl border-2 p-6 flex flex-col items-center gap-1", style: { borderColor: COLORS.notesAccent, backgroundColor: COLORS.notesAccentBg } },
                React.createElement(Upload, { size: 22, style: { color: COLORS.notesAccent } }),
                React.createElement("span", { style: { ...fontStyle, color: COLORS.notesAccent }, className: "text-lg font-bold" }, "Upload"))));
        // =====================================================================
        // SECTION: IMPORT SCREEN  (search: SECTION: IMPORT SCREEN)
        // Paste-text box, Add/Replace mode toggle, live parsed-card preview.
        // [Separate card sets — 2026-12-07] Shows the MCQ format ($ + 4-5 @) or the Writing
        // format ($ + 4-5 @ for both modes since 2026-12-22; Writing cards start in the MCQ phase) depending on writeMode, and parses/saves
        // into that card set only (see handleImportParse / commitImport).
        // =====================================================================
    }
    else if (view === 'import') {
        if (decks.length === 0) {
            content = (React.createElement("div", { className: "flex flex-col gap-4" },
                React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('home'), title: "Import Questions" }),
                React.createElement("p", { style: { ...fontStyle, color: COLORS.inkFaint }, className: "text-sm" }, "You need a deck before you can import cards."),
                React.createElement("button", { onClick: () => setView('newDeck'), style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "w-full rounded-xl py-3 text-white font-bold" }, "Create Your First Deck")));
        }
        else {
            content = (React.createElement("div", { className: "flex flex-col gap-4" },
                React.createElement(BackHeader, { colors: COLORS, onBack: () => setView(importOrigin === 'home' ? 'importCardsChoice' : (selectedDeckId ? 'deck' : 'home')), title: writeMode ? "Import Writing Cards" : "Import MCQ Cards" }),
                React.createElement("div", null,
                    React.createElement("label", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold block mb-1" }, "Deck"),
                    React.createElement("select", { value: selectedDeckId || '', onChange: (e) => setSelectedDeckId(e.target.value), style: { ...fontStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card }, className: "w-full rounded-lg border-2 px-3 py-2 focus:outline-none focus:ring-2" }, decks.map((d) => (React.createElement("option", { key: d.id, value: d.id },
                        d.name,
                        d.category ? ` — ${d.category}` : ''))))),
                writeMode ? (React.createElement("p", { style: { ...fontStyle, color: COLORS.inkFaint }, className: "text-sm" },
                    "Writing cards \u2014 one block per question. Start each with ",
                    React.createElement("b", null, "$"),
                    ", then exactly 4 or 5 lines starting with ",
                    React.createElement("b", null, "@"),
                    " \u2014 first is the correct answer, then ",
                    React.createElement("b", null, "3 wrong options (required)"),
                    ", and an optional 5th as a hint. An optional line starting with ",
                    React.createElement("b", null, "#"),
                    " explains the answer. Use 1 such line, or 4 to also explain why each wrong option is wrong (same order). New cards start in the MCQ phase; once you have answered them right at the 15-day MCQ review they move to the Writing phase, where you type the answer with no options.")) : (React.createElement("p", { style: { ...fontStyle, color: COLORS.inkFaint }, className: "text-sm" },
                    "One block per question. Start each with ",
                    React.createElement("b", null, "$"),
                    ", then exactly 4 or 5 lines starting with ",
                    React.createElement("b", null, "@"),
                    " \u2014 first is the correct answer, the optional 5th is a hint. An optional line starting with ",
                    React.createElement("b", null, "#"),
                    " explains the answer. Use 1 such line, or 4 to also explain why each wrong option is wrong (same order).")),
                React.createElement("textarea", { value: importText, onChange: (e) => { setImportText(e.target.value); setParsedPreview(null); }, placeholder: writeMode ? SAMPLE_WRITING_TEXT : SAMPLE_TEXT, rows: 9, style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-xl border-2 p-3 text-xs leading-relaxed focus:outline-none focus:ring-2" }),
                React.createElement("button", { onClick: handleImportParse, disabled: !importText.trim(), style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "w-full rounded-xl border-2 py-2.5 font-bold disabled:opacity-40" }, "Parse"),
                parsedPreview && (React.createElement("div", { className: "rounded-xl border-2 p-3", style: { borderColor: parsedPreview.errors.length ? COLORS.red : COLORS.green, backgroundColor: COLORS.card } },
                    React.createElement("div", { style: { ...monoStyle, color: COLORS.ink }, className: "text-xs mb-2" },
                        parsedPreview.cards.length,
                        " card",
                        parsedPreview.cards.length !== 1 ? 's' : '',
                        " parsed",
                        parsedPreview.errors.length > 0 ? `, ${parsedPreview.errors.length} skipped` : ''),
                    parsedPreview.errors.length > 0 && (React.createElement("ul", { style: { ...monoStyle, color: COLORS.red }, className: "text-xs list-disc pl-4 space-y-1 mb-2" }, parsedPreview.errors.map((e, i) => React.createElement("li", { key: i }, e)))),
                    parsedPreview.cards.length > 0 && (React.createElement("div", { className: "flex flex-col gap-2 mt-2" },
                        React.createElement("div", { className: "flex gap-3 text-xs", style: { ...fontStyle, color: COLORS.ink } },
                            React.createElement("label", { className: "flex items-center gap-1" },
                                React.createElement("input", { type: "radio", checked: importMode === 'add', onChange: () => setImportMode('add') }),
                                "Add to deck"),
                            React.createElement("label", { className: "flex items-center gap-1" },
                                React.createElement("input", { type: "radio", checked: importMode === 'replace', onChange: () => setImportMode('replace') }),
                                `Replace this deck's ${writeMode ? 'Writing' : 'MCQ'} cards`)),
                        React.createElement("button", { onClick: commitImport, style: { backgroundColor: COLORS.green, ...fontStyle }, className: "w-full rounded-xl py-2.5 text-white font-bold" }, importMode === 'replace' ? `Replace ${writeMode ? 'Writing' : 'MCQ'} Cards` : 'Add to Deck')))))));
        }
        // =====================================================================
        // SECTION: DECK CHOICE  (search: SECTION: DECK CHOICE)
        // The Notes / Practice picker shown right after clicking a deck.
        // [Separate card sets — 2026-12-07] Three tiles: "Cards MCQ Mode" (renamed from
        // "Cards"), "Notes", and "Cards Writing Mode". The two card tiles count/show ONLY
        // their own card set — MCQ and Writing cards never mix.
        // =====================================================================
    }
    else if (view === 'deckChoice' && selectedDeck) {
        const deckMcqAll = cards.filter((c) => c.deckId === selectedDeck.id && cardMode(c) === 'mcq');
        const deckWritingAll = cards.filter((c) => c.deckId === selectedDeck.id && cardMode(c) === 'writing');
        const deckNotesAll = notes.filter((n) => n.deckId === selectedDeck.id);
// [Long Answer + AI] long cards for the deck tile.
        const deckLong = cards.filter((c) => c.deckId === selectedDeck.id && cardMode(c) === 'long');
        const dueMcqCount = deckMcqAll.filter((c) => c.sr && c.sr.due <= today).length;
        const dueWritingCount = deckWritingAll.filter((c) => c.sr && c.sr.due <= today).length;
        const mcqReadyPct = deckMcqAll.length ? Math.round(((deckMcqAll.length - dueMcqCount) / deckMcqAll.length) * 100) : 0;
        const writingReadyPct = deckWritingAll.length ? Math.round(((deckWritingAll.length - dueWritingCount) / deckWritingAll.length) * 100) : 0;
        // choiceTile: shared Cards/Notes tile — reuses the same due-pill + thin
        // progress-bar language as Home's per-deck tiles (SECTION: HOME SCREEN)
        // instead of a bare icon+label, so "at a glance" status reads the same
        // way across the app. duration-200/300 (not Home's 500) to stay inside
        // this redesign's 150–300ms motion mandate.
        const choiceTile = ({ Icon, label, noun, accent, accentBg, count, dueCount, list = [], onClick, plain }) => {
            const empty = count === 0;
            const toLearn = list.filter((c) => c.latest).length;
            const pillLabel = empty ? 'empty' : dueCount > 0 ? `${dueCount} due` : toLearn ? `${toLearn} to learn` : 'up to date';
            const pillColor = empty ? COLORS.inkFaint : dueCount > 0 ? COLORS.mustard : COLORS.green;
            const pillBg = empty ? COLORS.rule : dueCount > 0 ? COLORS.mustardBg : COLORS.greenBg;
            return (React.createElement("button", { onClick: onClick, className: "w-full text-left rounded-2xl border-2 p-5 flex flex-col gap-3 shadow-sm transition-transform duration-200 active:scale-[0.97] lg:p-8 lg:hover:-translate-y-0.5 lg:hover:shadow-lg", style: { borderColor: accent, backgroundColor: accentBg } },
                React.createElement("div", { className: "flex items-center justify-between gap-2" },
                    React.createElement("div", { className: "flex items-center gap-2" },
                        React.createElement(Icon, { size: 22, style: { color: accent } }),
                        React.createElement("span", { style: { ...fontStyle, color: accent }, className: "text-lg font-bold" }, label)),
                    !plain && React.createElement("span", { style: { ...monoStyle, color: pillColor, backgroundColor: pillBg }, className: "text-xs px-2 py-1 rounded-full shrink-0" }, pillLabel)),
                React.createElement("span", { style: { ...monoStyle, color: accent }, className: "text-xs" }, count, ` ${noun}${count !== 1 ? 's' : ''}`),
                !empty && !plain && (React.createElement("div", { className: "h-1.5 rounded-full overflow-hidden", style: { backgroundColor: COLORS.rule } }, React.createElement("div", { className: "h-full rounded-full transition-all duration-300", style: { width: `${progress(list).part * 100}%`, backgroundColor: blend(COLORS.mustard, COLORS.green, progress(list).part) } })))));
        };
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => { setSelectedDeckId(null); setView('home'); }, title: selectedDeck.name }),
            React.createElement("div", { className: "flex flex-col gap-3 mt-1 lg:grid lg:grid-cols-2 lg:gap-4 lg:mt-2" },
                choiceTile({ Icon: Layers, label: 'Cards MCQ Mode', noun: 'card', accent: COLORS.cardsAccent, accentBg: COLORS.cardsAccentBg, count: deckMcqAll.length, dueCount: dueMcqCount, list: deckMcqAll, onClick: () => { setWriteMode(false); setView('deck'); } }),
                choiceTile({ Icon: BookOpen, label: 'Notes', noun: 'note', accent: COLORS.notesAccent, accentBg: COLORS.notesAccentBg, count: deckNotesAll.length, plain: true, onClick: () => setView('notes') }),
                React.createElement("div", { className: "flex flex-col" },
                    choiceTile({ Icon: Pencil, label: 'Cards Writing Mode', noun: 'card', accent: COLORS.cardsAccent, accentBg: COLORS.cardsAccentBg, count: deckWritingAll.length, dueCount: dueWritingCount, list: deckWritingAll, onClick: () => { setWriteMode(true); setView('deck'); } })),
// [Long Answer + AI] tile for the new mode.
                choiceTile({ Icon: Brain, label: 'Long Answers AI Writing Mode', noun: 'card', accent: COLORS.cardsAccent, accentBg: COLORS.cardsAccentBg, count: deckLong.length, dueCount: deckLong.filter((c) => c.sr && c.sr.due <= today).length, list: deckLong, onClick: () => { setWriteMode(false); setView('long'); } }))));
        // =====================================================================
        // SECTION: DECK VIEW  (search: SECTION: DECK VIEW)
        // Redesigned 2026-07-20: Review Due — the only action here that writes to
        // sr/schedule (sessionAffectsProgress=true in beginSession) — lives in its
        // own tinted primaryCardEl card (mustard when cards are due, neutral once
        // caught up) so it visually outranks the read-only actions below it, which
        // keep plain/unfilled styling: Flip Through, View as Sheet, Import More,
        // then Flashcards Race's Practice All/Practice by Difficulty. The Practice
        // Order dropdown lives inside primaryCardEl and sets selectedDeck.practiceOrder,
        // [Separate card sets — 2026-12-07] Every card list on this screen (and on Practice All,
        // Practice by Difficulty and Sheet) is filtered by activeCardMode, so this screen only ever
        // shows the cards of the mode you tapped on Deck Choice — never both sets together.
        // which Review Due, Flip Through, and View as Sheet all read (defaults to
        // 'random' when unset). Practice All · MCQ and Practice by Difficulty each
        // have their own ephemeral, never-saved order picker (raceOrderChoice) —
        // see SECTION: FLASHCARDS RACE ENTRY SCREENS. A thin readyPct bar (same
        // motif as Home's per-deck tiles) sits under the card/due count line.
        // =====================================================================
    }
    else if (view === 'deck' && selectedDeck) {
        const deckCards = cards.filter((c) => c.deckId === selectedDeck.id && cardMode(c) === activeCardMode && !c.latest);
        const dueCards = deckCards.filter((c) => c.sr && c.sr.due <= today);
        const latestIds = cards.filter((c) => c.deckId === selectedDeck.id && cardMode(c) === activeCardMode && c.latest).map((c) => c.id);
        const deckOrder = selectedDeck.practiceOrder || 'random';
        const readyPct = deckCards.length ? Math.round(((deckCards.length - dueCards.length) / deckCards.length) * 100) : 0;
        // primaryCardEl: the one action that touches sr/schedule, set apart in its
        // own tinted card (mustard border+fill while cards are due, neutral rule/
        // card once caught up) so it reads as primary against the plain read-only
        // rows below — see SECTION: DECK VIEW comment above.
        // [2026-12-22] In Cards Writing Mode the card has TWO review buttons — one per phase —
        // and a small phase summary above it. MCQ Mode keeps its single Review Due button.
        // dueMcqPhase / dueWritingPhase come from cardPhase(); 'learned' cards are never due.
        const phaseCounts = { mcq: 0, writing: 0, learned: 0 };
        if (writeMode)
            deckCards.forEach((c) => { phaseCounts[cardPhase(c)] += 1; });
        const dueMcqPhase = writeMode ? dueCards.filter((c) => cardPhase(c) === 'mcq') : [];
        const dueWritingPhase = writeMode ? dueCards.filter((c) => cardPhase(c) === 'writing') : [];
        const phaseSummaryEl = writeMode ? (React.createElement("div", { className: "rounded-xl border-2 px-3 py-2.5 flex flex-col gap-1.5", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
            React.createElement("div", { style: { ...monoStyle, color: COLORS.ink }, className: "text-xs flex flex-wrap gap-x-4 gap-y-1" },
                React.createElement("span", null, "MCQ phase ", React.createElement("b", null, phaseCounts.mcq)),
                React.createElement("span", null, "Writing phase ", React.createElement("b", null, phaseCounts.writing)),
                React.createElement("span", { style: { color: COLORS.green } }, "Learned ", React.createElement("b", null, phaseCounts.learned))),
            React.createElement("p", { style: { ...fontStyle, color: COLORS.inkFaint }, className: "text-xs leading-relaxed" }, "New cards start in the MCQ phase. A right answer at the 15-day level moves a card to Writing; at the 60-day level in Writing makes it Learned."))) : null;
        const reviewBtnClass = "w-full rounded-xl py-3.5 text-white font-bold tracking-wide disabled:opacity-60 flex items-center justify-center gap-2 transition-transform duration-200 active:scale-[0.98]";
        const primaryCardEl = (React.createElement("div", { className: "rounded-2xl border-2 p-4 flex flex-col gap-3 shadow-sm transition-colors duration-300", style: { borderColor: dueCards.length ? COLORS.mustard : COLORS.rule, backgroundColor: dueCards.length ? COLORS.mustardBg : COLORS.card } },
            React.createElement("div", { style: { ...monoStyle, color: dueCards.length ? COLORS.mustardText : COLORS.inkFaint }, className: "text-xs tracking-widest uppercase" }, "Affects Your Schedule"),
            React.createElement(PracticeOrderSelect, { colors: COLORS, fontStyle: monoStyle, value: deckOrder, onChange: (order) => updateDeckPracticeOrder(selectedDeck.id, order) }),
            writeMode ? (React.createElement(React.Fragment, null,
                React.createElement("button", { onClick: () => beginSession(dueMcqPhase.map((c) => c.id), 'deck', `${selectedDeck.name} · MCQ Phase Due`, true, deckOrder), disabled: dueMcqPhase.length === 0, style: { backgroundColor: dueMcqPhase.length ? COLORS.mustard : COLORS.disabledBg, ...fontStyle }, className: reviewBtnClass },
                    React.createElement(Layers, { size: 16 }),
                    `Review Due \u00B7 MCQ Phase (${dueMcqPhase.length})`),
                React.createElement("button", { onClick: () => beginSession(dueWritingPhase.map((c) => c.id), 'deck', `${selectedDeck.name} · Writing Phase Due`, true, deckOrder), disabled: dueWritingPhase.length === 0, style: { backgroundColor: dueWritingPhase.length ? COLORS.mustard : COLORS.disabledBg, ...fontStyle }, className: reviewBtnClass },
                    React.createElement(Pencil, { size: 16 }),
                    `Review Due \u00B7 Writing Phase (${dueWritingPhase.length})`))) : (React.createElement("button", { onClick: () => beginSession(dueCards.map((c) => c.id), 'deck', `${selectedDeck.name} · Due`, true, deckOrder), disabled: dueCards.length === 0, style: { backgroundColor: dueCards.length ? COLORS.mustard : COLORS.disabledBg, ...fontStyle }, className: reviewBtnClass },
                React.createElement(RefreshCw, { size: 16 }),
                "Review Due (",
                dueCards.length,
                ")"))));
        // studyRowEl / raceRowEl: read-only actions (no sr writes) — unfilled
        // outline styling, unchanged from before aside from tap feedback and
        // inline card counts, so they read as secondary next to primaryCardEl.
        const studyRowEl = (React.createElement("div", { className: "flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-3" },
            React.createElement("button", { onClick: () => startFlip(deckCards.map((c) => c.id), 'deck', deckOrder), disabled: deckCards.length === 0, style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "w-full rounded-xl border-2 py-2.5 font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition-transform duration-200 active:scale-[0.98]" },
                React.createElement(Layers, { size: 16 }),
                ` Flip Through (${deckCards.length})`),
            React.createElement("button", { onClick: () => { setSheetFilterIds(null); setView('sheet'); }, disabled: deckCards.length === 0, style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "w-full rounded-xl border-2 py-2.5 font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition-transform duration-200 active:scale-[0.98]" },
                React.createElement(FileText, { size: 16 }),
                ` View as Sheet (${deckCards.length})`)));
        const raceRowEl = (React.createElement("div", { className: "flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-3" },
            React.createElement("button", { onClick: () => { setRaceOrderChoice('random'); setView('practiceAllModes'); }, disabled: deckCards.length === 0, style: { backgroundColor: deckCards.length ? COLORS.accent : COLORS.disabledBg, color: deckCards.length ? COLORS.onAccent : '#fff', ...fontStyle }, className: "w-full rounded-xl py-3 text-white font-bold tracking-wide disabled:opacity-60 transition-transform duration-200 active:scale-[0.98]" }, `Practice All \u00B7 ${writeMode ? 'Writing' : 'MCQ'} (${deckCards.length})`),
            React.createElement("button", { onClick: () => { setRaceOrderChoice('random'); setSelectedDifficultyTier(null); setView('difficultyTiers'); }, disabled: deckCards.length === 0, style: { borderColor: COLORS.mustard, color: COLORS.mustard, ...fontStyle }, className: "w-full rounded-xl border-2 py-2.5 font-bold tracking-wide disabled:opacity-50 transition-transform duration-200 active:scale-[0.98]" }, "Practice by Difficulty")));
        content = (React.createElement("div", { className: "flex flex-col gap-5" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => {
                    setView('deckChoice');
                    setEditZoneQuery('');
                    setEditingCardId(null);
                    setEditingCardDraft('');
                    setConfirmDeleteCardId(null);
                }, title: writeMode ? `${selectedDeck.name} \u00B7 Writing` : `${selectedDeck.name} \u00B7 MCQ` }),
            React.createElement("div", { className: "flex flex-col gap-1.5 -mt-2" },
                React.createElement("div", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs" },
                    selectedDeck.category || 'Uncategorized',
                    " \u00B7 ",
                    deckCards.length,
                    " card",
                    deckCards.length !== 1 ? 's' : '',
                    " \u00B7 ",
                    dueCards.length,
                    " due"),
                deckCards.length > 0 && (React.createElement("div", { className: "h-1.5 rounded-full overflow-hidden", style: { backgroundColor: COLORS.rule } }, React.createElement("div", { className: "h-full rounded-full transition-all duration-300", style: { width: `${progress(deckCards).part * 100}%`, backgroundColor: blend(COLORS.mustard, COLORS.green, progress(deckCards).part) } })))),
            React.createElement("button", { onClick: () => { setLearnIds(latestIds); setLearnDone(false); setView('learn'); }, disabled: latestIds.length === 0, style: { borderColor: COLORS.cardsAccent, color: COLORS.cardsAccent, backgroundColor: COLORS.cardsAccentBg, ...fontStyle }, className: "w-full rounded-xl border-2 py-3.5 font-bold disabled:opacity-50" }, `Learn Latest Cards (${latestIds.length})`),
            phaseSummaryEl,
            primaryCardEl,
            React.createElement("button", { onClick: () => setView('stats'), style: { borderColor: COLORS.accent, color: COLORS.accent, ...fontStyle }, className: "w-full rounded-xl border-2 py-2.5 font-bold" }, "Stats and weak spots"),
            React.createElement("div", { className: "flex flex-col gap-2" },
                React.createElement("div", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs tracking-widest uppercase" }, "Study Only \u00B7 No Scheduling Impact"),
                studyRowEl,
                React.createElement("button", { onClick: () => setView('learned'), style: { borderColor: COLORS.green, color: COLORS.green, ...fontStyle }, className: "w-full rounded-xl border-2 py-2.5 font-bold flex items-center justify-center gap-2 active:scale-[0.98]" },
                    React.createElement(Check, { size: 16 }),
                    `Learned Cards (${deckCards.filter((c) => cardPhase(c) === 'learned').length})`)),
            React.createElement("button", { onClick: () => { setImportOrigin('deck'); setView('import'); }, style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "w-full rounded-xl border-2 py-2.5 font-bold flex items-center justify-center gap-2 transition-transform duration-200 active:scale-[0.98]" },
                React.createElement(Upload, { size: 16 }),
                " Import More"),
            React.createElement("div", { className: "flex flex-col gap-2" },
                React.createElement("div", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs tracking-widest uppercase" }, writeMode ? "Practice \u00B7 No Scheduling Impact" : "Practice (does not change your schedule)"),
                raceRowEl),
            React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs text-center px-2" }, "Go to Settings for Editing or Deleting Decks or Categories."),
            deckCards.length === 0 && (React.createElement("p", { style: { ...fontStyle, color: COLORS.inkFaint }, className: "text-sm px-1" }, writeMode ? "No Writing cards in this deck yet \u2014 import some (with 3 wrong options each) to start practicing." : "No MCQ cards in this deck yet \u2014 import some to start practicing."))));
        // =====================================================================
        // SECTION: NOTES LIST  (search: SECTION: NOTES LIST)
        // Deck > Notes. Sort dropdown (5 options), Import button, list of notes.
        // Notes are purely for reading/importing/rating here — editing and
        // deleting only happens in Settings > Edit Zone > Notes.
        // Redesigned 2026-07-20: a notes-count + due-count line and readyPct bar
        // (identical motif to Deck/Notes-tile elsewhere) now sit under BackHeader,
        // giving this list the same "at a glance" summary the Deck screen has for
        // cards. Row/button press feedback (active:scale) added; Due/HTML pill
        // padding unified with the rest of the app's due-pill convention.
        // =====================================================================
    }
// [Long Answer + AI] new screen; saves and backs up long cards.
    else if (view === 'long' && selectedDeck) {
        const id = selectedDeck.id;
        const commit = (next) => { persistCards(next); triggerAutoBackup({ cards: true, deckId: id }, undefined, next); };
        content = React.createElement(LongAI, { key: id, deck: selectedDeck, colors: COLORS, BackHeader, MathText, cycleSize, cards: cards.filter((c) => c.deckId === id && cardMode(c) === 'long'), onBack: () => setView('deckChoice'), history, reviewer: googleEmail,
            onImport: (parsed, replace) => commit([...(replace ? cards.filter((c) => !(c.deckId === id && cardMode(c) === 'long')) : cards), ...parsed.map((c) => ({ ...c, deckId: id, sr: defaultSr(), difficulty: 'good', updatedAt: Date.now() }))]),
            onGrade: (patches) => commit(cards.map((c) => (patches[c.id] ? { ...c, ...patches[c.id], updatedAt: Date.now() } : c))) });
    }
    else if (view === 'notes' && selectedDeck) {
        const deckNotes = notes.filter((n) => n.deckId === selectedDeck.id);
        const sortedNotes = [...deckNotes].sort((a, b) => {
            if (noteSort === 'modified')
                return (b.modifiedAt || 0) - (a.modifiedAt || 0);
            if (noteSort === 'new')
                return (b.createdAt || 0) - (a.createdAt || 0);
            if (noteSort === 'old')
                return (a.createdAt || 0) - (b.createdAt || 0);
            return 0;
        });
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('deckChoice'), title: `${selectedDeck.name} · Notes` }),
            deckNotes.length > 0 && (React.createElement("div", { className: "flex flex-col gap-1.5 -mt-2" },
                React.createElement("div", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs" },
                    deckNotes.length,
                    " note",
                    deckNotes.length !== 1 ? 's' : ''))),
            editZoneNotice && (React.createElement("div", { className: "rounded-lg border-2 px-3 py-2", style: { borderColor: COLORS.mustard, backgroundColor: COLORS.mustardBg } },
                React.createElement("span", { style: { ...monoStyle, color: COLORS.mustardText }, className: "text-xs" }, editZoneNotice))),
            React.createElement("input", { ref: noteFileInputRef, type: "file", accept: ".md,.markdown,.html,.htm", onChange: handleNoteFileSelected, className: "hidden" }),
            React.createElement("select", { value: noteSort, onChange: (e) => setNoteSort(e.target.value), style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 px-2 py-2 text-xs focus:outline-none focus:ring-2" },
                React.createElement("option", { value: "modified" }, "Modified Recently First"),
                React.createElement("option", { value: "new" }, "New Notes First"),
                React.createElement("option", { value: "old" }, "Old Notes First")),
            React.createElement("div", { className: "flex gap-2" },
                React.createElement("button", { onClick: () => addNote(selectedDeck.id), style: { borderColor: COLORS.accent, color: COLORS.accent, ...fontStyle }, className: "flex-1 rounded-lg border-2 px-3 py-2 text-xs font-bold flex items-center justify-center gap-1 transition-transform duration-150 active:scale-[0.97]" },
                    React.createElement(Plus, { size: 14 }),
                    " Add Note"),
                React.createElement("button", { onClick: () => { setImportOrigin('deck'); noteFileInputRef.current && noteFileInputRef.current.click(); }, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "flex-1 rounded-lg px-3 py-2 text-white text-xs font-bold flex items-center justify-center gap-1 transition-transform duration-150 active:scale-[0.97]" },
                    React.createElement(FileText, { size: 14 }),
                    " From File")),
// [Long Answer + AI] make a note from all deck cards.
            React.createElement(AiNote, { colors: COLORS, label: "AI note from this deck’s cards", task: 'Write clear, well organised revision notes from these flashcards.',
                source: () => { const list = cards.filter((c) => c.deckId === selectedDeck.id); if (!list.length) throw new Error('This deck has no cards yet.'); return list.map((c) => `Q: ${c.question}\nA: ${c.correctAnswer}${c.solution ? `\nWhy: ${c.solution}` : ''}`).join('\n\n'); },
                onNote: (html) => addAiNote(selectedDeck.id, `${selectedDeck.name} – AI notes`, html) }),
            React.createElement("div", { className: "flex flex-col gap-2" },
                sortedNotes.map((n) => {
                    return (React.createElement("button", { key: n.id, onClick: () => { setSelectedNoteId(n.id); setView('noteRead'); }, className: "w-full text-left rounded-xl border-2 px-4 py-3 flex items-center justify-between gap-2 shadow-sm transition-transform duration-150 active:scale-[0.98]", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
                        React.createElement("span", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold flex-1 truncate" }, n.title),
                        n.contentType === 'html' && (React.createElement("span", { style: { ...monoStyle, color: COLORS.ink, backgroundColor: COLORS.neutralBg }, className: "text-xs rounded-full px-2 py-1 shrink-0" }, "HTML"))));
                }),
                sortedNotes.length === 0 && (React.createElement("p", { style: { ...fontStyle, color: COLORS.inkFaint }, className: "text-sm px-1" }, "No notes yet \u2014 tap Add Note to create your first one.")))));
        // =====================================================================
        // SECTION: NOTE IMPORT  (search: SECTION: NOTE IMPORT)
        // Title + Markdown paste box. Each import creates exactly one note —
        // pasted text is never auto-split into multiple notes.
        // =====================================================================
    }
    else if (view === 'noteImport' && selectedDeck) {
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView(importOrigin === 'home' ? 'importNotesChoice' : 'notes'), title: noteImportContentType === 'html' ? 'Import HTML Note' : 'Import Note' }),
            React.createElement("div", null,
                React.createElement("label", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold block mb-1" }, "Deck"),
                React.createElement("select", { value: selectedDeckId || '', onChange: (e) => setSelectedDeckId(e.target.value), style: { ...fontStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card }, className: "w-full rounded-lg border-2 px-3 py-2 focus:outline-none focus:ring-2" }, decks.map((d) => (React.createElement("option", { key: d.id, value: d.id },
                    d.name,
                    d.category ? ` — ${d.category}` : ''))))),
            noteImportContentType === 'html' && (React.createElement("div", { className: "rounded-lg border-2 px-3 py-2", style: { borderColor: COLORS.accent, backgroundColor: COLORS.neutralBg } },
                React.createElement("span", { style: { ...monoStyle, color: COLORS.ink }, className: "text-xs" }, "This will render as an interactive page (scripts run), not as Markdown."))),
            React.createElement("input", { type: "text", value: noteImportTitle, onChange: (e) => setNoteImportTitle(e.target.value), placeholder: "Note title (e.g. Part 3: Fundamental Rights)", style: { ...fontStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 px-3 py-2 text-sm focus:outline-none focus:ring-2" }),
            React.createElement("textarea", { value: noteImportBody, onChange: (e) => setNoteImportBody(e.target.value), rows: 14, placeholder: noteImportContentType === 'html'
                    ? 'HTML source…'
                    : 'Paste your Markdown notes here. Use [ ] for math, e.g. [x^2 + 1]', style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 p-3 text-xs leading-relaxed focus:outline-none focus:ring-2" }),
            React.createElement("button", { onClick: () => { importNote(selectedDeck.id, noteImportTitle, noteImportBody, noteImportContentType); setView('notes'); }, disabled: !noteImportTitle.trim() || !noteImportBody.trim(), style: { backgroundColor: noteImportTitle.trim() && noteImportBody.trim() ? COLORS.accent : COLORS.disabledBg, color: noteImportTitle.trim() && noteImportBody.trim() ? COLORS.onAccent : '#fff', ...fontStyle }, className: "w-full rounded-xl py-3 text-white font-bold tracking-wide disabled:opacity-60" }, "Parse & Save")));
        // =====================================================================
        // SECTION: NOTE READ  (search: SECTION: NOTE READ)
        // Full rendered Markdown+math body, then a Hard/Moderate/Easy self-rating
        // that drives this note's own level — same mechanism as cards, simpler
        // (no per-deck think-time offsets, no "incorrect" reset case).
        // Redesigned 2026-07-20: chrome only — title row gained a notesAccent
        // BookOpen icon (ties to the same violet Notes identity used on Deck
        // Choice/Home) and the body wrapper a shadow-sm; rating buttons got
        // press feedback. NoteBody/HtmlNoteFrame internals below are untouched.
        // =====================================================================
    }
    else if (view === 'noteRead' && selectedDeck) {
        const n = notes.find((x) => x.id === selectedNoteId);
        const back = n && React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('notes'), title: n.title });
        // HTML notes run scripts in a sandbox, so they stay read-only.
        const plain = n && n.contentType !== 'rich';
        const body = plain && React.createElement(n.contentType === 'html' ? HtmlNoteFrame : NoteBody, n.contentType === 'html' ? { html: n.body } : { text: n.body });
        const immersiveButton = React.createElement("button", { onClick: () => setImmersive(true), className: "flex-1 rounded-lg border-2 py-2 text-sm font-bold flex items-center justify-center gap-2", style: { color: COLORS.accent, borderColor: COLORS.accent } }, React.createElement(Maximize2, { size: 14 }), "View in immersive mode");
        content = !n ? null : plain && immersive ? React.createElement(ImmersiveView, { background: COLORS.paper, color: COLORS.ink, onClose: () => setImmersive(false) }, body)
            : plain ? React.createElement("div", { className: "flex flex-col gap-4" }, back,
                React.createElement("div", { className: "flex gap-2" },
                    n.contentType !== 'html' && React.createElement("button", { onClick: () => window.confirm('Convert to an editable note? Math will show as plain source text.') && saveNote(n.id, { body: marked.parse(n.body), contentType: 'rich' }, true), className: "flex-1 rounded-lg border-2 py-2 text-sm font-bold", style: { color: COLORS.accent, borderColor: COLORS.accent } }, "Edit"),
// [AI notes] same buttons on Markdown/HTML notes; a change turns the note into an editable one.
                    React.createElement(NoteAI, { key: n.id, colors: COLORS, getHtml: () => noteHtml(n), onApply: (body) => { if (!window.confirm('Apply the AI change? This turns the note into an editable note.')) return false; saveNote(n.id, { body, contentType: 'rich' }, true); } }),
                    immersiveButton),
                body)
            : React.createElement(NoteEditor, { key: n.id, note: n, colors: COLORS, onSave: saveNote, onBack: () => setView('notes') });
        // =====================================================================
        // SECTION: FLIP SCREEN  (search: SECTION: FLIP SCREEN)
        // Flipping card (FlipCard.js). Never affects scheduling or difficulty.
        // Redesigned 2026-07-20: added a thin progress bar under the header (same
        // track/fill language as Practice's), which fills through when a card's
        // answer is revealed, not just on advance. Card frame and Next Card
        // button gained shadow-sm/press feedback. Finished state still renders
        // the shared StampScreen component (defined near the bottom of the file,
        // just above SECTION: SESSION SUMMARY) — restyled once there, applies here too.
        // =====================================================================
    }
    else if (view === 'stats' && selectedDeck) {
        const list = cards.filter((c) => c.deckId === selectedDeck.id && cardMode(c) === activeCardMode && !c.latest);
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('deck'), title: `${selectedDeck.name} \u00B7 ${writeMode ? 'Writing' : 'MCQ'} stats` }),
            React.createElement(Stats, { key: `${selectedDeck.id}-${activeCardMode}`, cards: list, deckId: selectedDeck.id, mode: activeCardMode, history, name: `${selectedDeck.name} ${writeMode ? 'Writing' : 'MCQ'}`, colors: COLORS, MathText, onPractice: (weak) => beginSession(weak.map((c) => c.id), 'deck', `${selectedDeck.name} \u00B7 Weak spots`, false, 'difficult') })));
    }
    else if (view === 'learned' && selectedDeck) {
        const list = cards.filter((c) => c.deckId === selectedDeck.id && cardMode(c) === activeCardMode && cardPhase(c) === 'learned');
        const ids = list.map((c) => c.id);
        const mcqIds = list.filter((c) => c.distractors && c.distractors.length >= 3).map((c) => c.id);
        const order = selectedDeck.practiceOrder || 'random';
        const label = `${selectedDeck.name} · Learned`;
        const btn = (text, onClick, pool) => React.createElement("button", { key: text, onClick, disabled: !pool.length, style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "w-full rounded-xl border-2 py-2.5 font-bold disabled:opacity-50 active:scale-[0.98]" }, `${text} (${pool.length})`);
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('deck'), title: label }),
            React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs -mt-1" }, "Never due \u00B7 study only"),
            React.createElement(PracticeOrderSelect, { colors: COLORS, fontStyle: monoStyle, value: order, onChange: (o) => updateDeckPracticeOrder(selectedDeck.id, o) }),
            btn('MCQ Mode', () => beginSession(mcqIds, 'learned', label, false, order, true), mcqIds),
            writeMode && btn('Writing Mode', () => beginSession(ids, 'learned', label, false, order), ids),
            btn('Race Mode', () => goToRaceSetup(mcqIds, label, 'learned', order), mcqIds),
            btn('Flip Through', () => startFlip(ids, 'learned', order), ids),
            btn('View as Sheet', () => { setSheetFilterIds(ids); setView('sheet'); }, ids)));
    }
    else if (view === 'learn') {
        const learnCards = cards.filter((c) => learnIds.includes(c.id));
        const finishLearning = () => {
            const next = cards.map((c) => { if (!learnIds.includes(c.id)) return c; const { latest, ...rest } = c; return { ...rest, sr: defaultSr(), updatedAt: Date.now() }; });
            persistCards(next);
            triggerAutoBackup({ cards: true, deckId: learnCards[0].deckId }, undefined, next);
            setLearnDone(true);
        };
        content = !learnDone && learnCards.length ? (React.createElement("div", { className: "flex flex-col gap-4" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('deck'), title: "Learn Latest Cards" }),
            React.createElement(LearnSession, { cards: learnCards, onFinish: finishLearning, colors: COLORS, fontStyle, MathText, shuffle, normalize: normalizeAnswer })))
            : (React.createElement(StampScreen, { colors: COLORS, tone: "navy", title: "ALL LEARNT", subtitle: `${learnIds.length} card${learnIds.length !== 1 ? 's' : ''} moved to Due`, buttonLabel: "Back", onContinue: () => setView('deck') }));
    }
    else if (view === 'flip') {
        const flipCard = flipOrder.length && flipIndex < flipOrder.length ? cards.find((c) => c.id === flipOrder[flipIndex]) : null;
        if (flipCard) {
            // flipProgress counts the current card as "in progress" once its answer is
            // revealed, so the bar visibly ticks forward on each reveal rather than only
            // on advance — same 150–300ms fill motion as Practice's top bar.
            const flipProgress = flipOrder.length ? ((flipIndex + (flipShowAnswer ? 1 : 0)) / flipOrder.length) * 100 : 0;
            content = (React.createElement("div", { className: "flex flex-col gap-4 justify-center", style: { minHeight: '85vh' } },
                React.createElement("div", { className: "flex justify-between items-center" },
                    React.createElement("button", { "aria-label": "Back", onClick: () => setView(returnView), style: { color: COLORS.inkFaint }, className: "p-1 rounded-full transition-transform duration-150 active:scale-90" },
                        React.createElement(ChevronLeft, { size: 20 })),
                    React.createElement("div", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs tracking-widest" },
                        selectedDeck ? `${selectedDeck.name.toUpperCase()} · ` : '',
                        "FLIP ",
                        flipIndex + 1,
                        "/",
                        flipOrder.length),
                    React.createElement("div", { style: { width: 28 } })),
                React.createElement("div", { className: "w-full h-1.5 rounded-full overflow-hidden", style: { backgroundColor: COLORS.rule } },
                    React.createElement("div", { className: "h-full rounded-full transition-all duration-300", style: { width: `${flipProgress}%`, backgroundColor: COLORS.accent, color: COLORS.onAccent } })),
                React.createElement(FlipCard, { key: `${flipIndex}-${flipCard.id}`, card: flipCard, flipped: flipShowAnswer, onFlip: () => setFlipShowAnswer((v) => !v), colors: COLORS, fontStyle, MathText, shuffle }),
                flipShowAnswer && (React.createElement("button", { onClick: () => {
                        if (flipIndex + 1 < flipOrder.length) {
                            setFlipIndex(flipIndex + 1);
                            setFlipShowAnswer(false);
                        }
                        else {
                            setFlipIndex(flipOrder.length);
                        }
                    }, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "w-full rounded-xl py-3 text-white font-bold tracking-wide transition-transform duration-200 active:scale-[0.98]" }, "Next Card"))));
        }
        else {
            content = (React.createElement(StampScreen, { colors: COLORS, tone: "navy", title: "DECK COMPLETE", subtitle: `${flipOrder.length} card${flipOrder.length !== 1 ? 's' : ''} reviewed · flip-through, not scheduled`, buttonLabel: "Back", onContinue: () => setView(returnView) }));
        }
        // =====================================================================
        // SECTION: SHEET SCREEN  (search: SECTION: SHEET SCREEN)
        // All Q&A pairs listed at once, scrollable. Never affects scheduling.
        // Redesigned 2026-07-20: lowest-risk screen in this batch — no new
        // interactivity (still pure static scroll). Row rhythm only: the bare
        // "1." index prefix became a small rounded chip (matches the Practice
        // option-letter badge motif), rows gained shadow-sm and a touch more
        // padding, and each row's text column got min-w-0 as a defensive guard
        // against KaTeX math forcing row overflow (a flex item without min-w-0
        // can be forced wider than its container by long inline math — same
        // failure mode worth guarding against here even though it hasn't been
        // reported on this screen).
        // =====================================================================
    }
    else if (view === 'sheet' && selectedDeck) {
        const baseIds = sheetFilterIds || cards.filter((c) => c.deckId === selectedDeck.id && cardMode(c) === activeCardMode && !c.latest).map((c) => c.id);
        const sheetIds = orderPool(baseIds, selectedDeck.practiceOrder || 'random', cards);
        content = (React.createElement("div", { className: "flex flex-col gap-4" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView(sheetFilterIds ? 'learned' : 'deck'), title: `${selectedDeck.name} · Sheet` }),
            sheetIds.length === 0 ? (React.createElement("p", { style: { ...fontStyle, color: COLORS.inkFaint }, className: "text-sm" }, "This deck is empty.")) : (React.createElement("div", { className: "flex flex-col gap-3.5" }, sheetIds.map((id, i) => {
                const c = cards.find((cc) => cc.id === id);
                if (!c)
                    return null;
                return (React.createElement("div", { key: id, className: "relative pr-12 rounded-xl border-2 px-4 py-3.5 shadow-sm", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
                    React.createElement("div", { className: "flex items-start gap-2.5" },
                        React.createElement("span", { style: { ...monoStyle, color: COLORS.inkFaint, backgroundColor: COLORS.neutralBg }, className: "shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold" }, i + 1),
                        React.createElement("div", { className: "flex-1 min-w-0" },
                            React.createElement(MathText, { text: c.question, style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-medium block" }),
                            React.createElement(Speak, { key: c.question, text: c.question, color: COLORS.accent }),
                            React.createElement(MathText, { text: c.correctAnswer, style: { ...fontStyle, color: COLORS.green }, className: "text-sm font-bold mt-1 block" }),
                            c.hint && (React.createElement("div", { style: { ...fontStyle, color: COLORS.mustard }, className: "text-xs mt-1 italic" },
                                "Hint: ",
                                React.createElement(MathText, { text: c.hint }))),
                            c.solution && (React.createElement("div", { style: { ...fontStyle, color: COLORS.solution }, className: "text-xs mt-1 italic" },
                                "Solution: ",
                                React.createElement(MathText, { text: c.solution })))))));
            })))));
        // =====================================================================
        // SECTION: DIFFICULTY TIERS SCREEN  (search: SECTION: DIFFICULTY TIERS)
        // The Strong / Good / Weak / Incorrect picker — part of Flashcards Race now
        // (reached from the deck screen's "Practice by Difficulty" button). The
        // Practice Order dropdown here is the ephemeral raceOrderChoice — never saved,
        // reset to 'random' each time this screen is entered — carried forward to
        // whichever tier gets picked (see SECTION: DIFFICULTY MODES SCREEN below).
        // Tile colors (same mapping as Session Summary — kept in sync, both arrays
        // edited together): Strong=COLORS.green/greenBg, Good=COLORS.incorrect/
        // incorrectBg, Weak=COLORS.mustard/mustardBg, Incorrect=COLORS.red/redBg.
        // =====================================================================
    }
    else if (view === 'difficultyTiers' && selectedDeck) {
        const deckCards = cards.filter((c) => c.deckId === selectedDeck.id && cardMode(c) === activeCardMode && !c.latest);
        const tierCards = { strong: [], good: [], weak: [], incorrect: [] };
        deckCards.forEach((c) => {
            const d = ['strong', 'weak', 'incorrect'].includes(c.difficulty) ? c.difficulty : 'good';
            tierCards[d].push(c);
        });
        const tiers = [
            { key: 'strong', label: 'Strong Cards', color: COLORS.green, bg: COLORS.greenBg },
            { key: 'good', label: 'Good Cards', color: COLORS.incorrect, bg: COLORS.incorrectBg },
            { key: 'weak', label: 'Weak Cards', color: COLORS.mustard, bg: COLORS.mustardBg },
            { key: 'incorrect', label: 'Incorrect Cards', color: COLORS.red, bg: COLORS.redBg },
        ];
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('deck'), title: `${selectedDeck.name} · By Difficulty` }),
            React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs -mt-1" }, "Doesn't affect scheduling or difficulty \u2014 pick a tier to study."),
            React.createElement(PracticeOrderSelect, { colors: COLORS, fontStyle: monoStyle, value: raceOrderChoice, onChange: setRaceOrderChoice }),
            tiers.map((t) => (React.createElement("button", { key: t.key, onClick: () => { setSelectedDifficultyTier(t.key); setView('difficultyModes'); }, disabled: tierCards[t.key].length === 0, className: "w-full rounded-xl border-2 p-4 flex items-center justify-between disabled:opacity-40", style: { borderColor: t.color, backgroundColor: t.bg } },
                React.createElement("span", { style: { ...fontStyle, color: t.color }, className: "font-bold" }, t.label),
                React.createElement("span", { style: { ...monoStyle, color: t.color }, className: "text-sm" }, tierCards[t.key].length))))));
        // =====================================================================
        // SECTION: DIFFICULTY MODES SCREEN  (search: SECTION: DIFFICULTY MODES)
        // Normal Practice / Race picker for a chosen difficulty tier. Both are
        // read-only — see beginSession's affectsProgress=false argument and
        // startRace's comment. Order was already chosen on the tier picker above
        // (raceOrderChoice) — no second dropdown here.
        // =====================================================================
    }
    else if (view === 'difficultyModes' && selectedDeck) {
        const deckCards = cards.filter((c) => c.deckId === selectedDeck.id && cardMode(c) === activeCardMode && !c.latest);
        const tierLabel = { strong: 'Strong Cards', good: 'Good Cards', weak: 'Weak Cards', incorrect: 'Incorrect Cards' }[selectedDifficultyTier] || '';
        const tierIds = deckCards
            .filter((c) => (['strong', 'weak', 'incorrect'].includes(c.difficulty) ? c.difficulty : 'good') === selectedDifficultyTier)
            .map((c) => c.id);
        const sessionLabelText = `${selectedDeck.name} · ${tierLabel}`;
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('difficultyTiers'), title: tierLabel }),
            React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs -mt-1" },
                tierIds.length,
                " card",
                tierIds.length !== 1 ? 's' : '',
                " \u00B7 study only, no scheduling or backup impact"),
            React.createElement("button", { onClick: () => beginSession(tierIds, 'difficultyModes', sessionLabelText, false, raceOrderChoice), disabled: tierIds.length === 0, style: { backgroundColor: tierIds.length ? COLORS.accent : COLORS.disabledBg, color: tierIds.length ? COLORS.onAccent : '#fff', ...fontStyle }, className: "w-full rounded-xl py-3 text-white font-bold tracking-wide disabled:opacity-60" }, "Normal Practice"),
            !writeMode && React.createElement("button", { onClick: () => goToRaceSetup(tierIds, sessionLabelText, 'difficultyModes', raceOrderChoice), disabled: tierIds.length === 0, style: { borderColor: COLORS.red, color: COLORS.red, ...fontStyle }, className: "w-full rounded-xl border-2 py-2.5 font-bold tracking-wide disabled:opacity-50" }, "Race")));
        // =====================================================================
        // SECTION: FLASHCARDS RACE ENTRY SCREENS  (search: SECTION: FLASHCARDS RACE ENTRY)
        // practiceAllModes: Normal Practice / Race picker for the WHOLE deck, reached
        // from the deck screen's "Practice All · MCQ" button. Has its own ephemeral
        // Practice Order dropdown (raceOrderChoice) right on this screen, since there's
        // no earlier tier-picker step here the way there is for Practice by Difficulty.
        // raceSetup: the time-entry screen — reached by tapping "Race" on either this
        // screen or the Difficulty Modes screen above. confirmStartRace() reads
        // racePendingPoolIds/Label/ReturnView/Order (stashed by goToRaceSetup) plus
        // raceDurationDraft to actually start the race — see startRace.
        // =====================================================================
    }
    else if (view === 'practiceAllModes' && selectedDeck) {
        const deckCards = cards.filter((c) => c.deckId === selectedDeck.id && cardMode(c) === activeCardMode && !c.latest);
        const poolIds = deckCards.map((c) => c.id);
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('deck'), title: `${selectedDeck.name} · Practice All` }),
            React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs -mt-1" },
                poolIds.length,
                " card",
                poolIds.length !== 1 ? 's' : '',
                " \u00B7 study only, no scheduling or backup impact"),
            React.createElement(PracticeOrderSelect, { colors: COLORS, fontStyle: monoStyle, value: raceOrderChoice, onChange: setRaceOrderChoice }),
            React.createElement("button", { onClick: () => beginSession(poolIds, 'practiceAllModes', selectedDeck.name, false, raceOrderChoice), disabled: poolIds.length === 0, style: { backgroundColor: poolIds.length ? COLORS.accent : COLORS.disabledBg, color: poolIds.length ? COLORS.onAccent : '#fff', ...fontStyle }, className: "w-full rounded-xl py-3 text-white font-bold tracking-wide disabled:opacity-60" }, "Normal Practice"),
            !writeMode && React.createElement("button", { onClick: () => goToRaceSetup(poolIds, selectedDeck.name, 'practiceAllModes', raceOrderChoice), disabled: poolIds.length === 0, style: { borderColor: COLORS.red, color: COLORS.red, ...fontStyle }, className: "w-full rounded-xl border-2 py-2.5 font-bold tracking-wide disabled:opacity-50" }, "Race")));
    }
    else if (view === 'raceSetup') {
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView(racePendingReturnView), title: `${racePendingLabel} · Race Setup` }),
            React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs -mt-1" },
                racePendingPoolIds.length,
                " card",
                racePendingPoolIds.length !== 1 ? 's' : '',
                " \u00B7 one attempt per card, no retries \u2014 whatever's left when time runs out is Never Fought"),
            React.createElement("label", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold block -mb-1" }, "Race Duration (seconds)"),
            React.createElement("input", { type: "number", min: "5", value: raceDurationDraft, onChange: (e) => setRaceDurationDraft(e.target.value), style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 px-3 py-2 focus:outline-none focus:ring-2" }),
            React.createElement("button", { onClick: confirmStartRace, disabled: racePendingPoolIds.length === 0, style: { backgroundColor: racePendingPoolIds.length ? COLORS.red : COLORS.disabledBg, ...fontStyle }, className: "w-full rounded-xl py-3 text-white font-bold tracking-wide disabled:opacity-60 mt-1" }, "Start Race")));
        // =====================================================================
        // SECTION: SETTINGS SCREEN  (search: SECTION: SETTINGS SCREEN)
        // Cards-per-cycle, Font Size, Backup & Restore nav, Edit Zone nav, Dark
        // Mode toggle, Danger Zone, Log Out — in that top-to-bottom order below.
        // Log Out reuses handleGoogleSignOut (see FUNCTIONS: GOOGLE DRIVE
        // CONNECTION) — disabled when !googleSignedIn since there's nothing to
        // sign out of; same action as Backup & Restore's "Sign out" link, just
        // surfaced here too for direct access. To reorder sections, move their
        // <div> blocks. (Practice Order used to live here — it's now per-deck;
        // see updateDeckPracticeOrder.)
        // =====================================================================
    }
    else if (view === 'settings') {
        content = (React.createElement("div", { className: "flex flex-col gap-4" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => { setView('home'); setConfirmReset(false); setConfirmSignOut(false); }, title: "Settings" }),
// [Long Answer + AI] API key box and instructions.
            React.createElement(DayStart, { colors: COLORS, onChange: () => triggerAutoBackup({ settings: true }) }), // [2026-12-27]
            React.createElement(VoiceSetting, { colors: COLORS }),
            React.createElement(SoundSetting, { colors: COLORS }),
            React.createElement(KeySettings, { colors: COLORS, sync: () => syncGeminiKey() }),
            React.createElement("div", { className: "rounded-xl border-2 p-4", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
                React.createElement("label", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold block mb-2" }, "Cards per cycle"),
                React.createElement("div", { className: "flex gap-2" },
                    React.createElement("input", { type: "number", min: 1, value: cycleSizeDraft, onChange: (e) => setCycleSizeDraft(e.target.value), style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-24 rounded-lg border-2 px-3 py-2 text-center focus:outline-none focus:ring-2" }),
                    React.createElement("button", { onClick: saveCycleSize, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "flex-1 rounded-lg text-white font-bold" }, "Save")),
                React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs mt-2" },
                    "Applies to every deck. Currently ",
                    cycleSize,
                    " card",
                    cycleSize !== 1 ? 's' : '',
                    " per cycle.")),
            React.createElement("div", { className: "rounded-xl border-2 p-4", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
                React.createElement("label", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold block mb-2" }, "Font Size"),
                React.createElement("div", { className: "flex items-center gap-2" },
                    React.createElement("button", { onClick: () => persistFontSize(fontSizePx - 1), style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "w-10 h-10 rounded-lg border-2 font-bold text-lg" }, "\u2212"),
                    React.createElement("input", { type: "number", min: 12, max: 28, value: fontSizePx, onChange: (e) => {
                            const v = parseInt(e.target.value, 10);
                            if (!Number.isNaN(v))
                                persistFontSize(v);
                        }, style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-20 rounded-lg border-2 px-3 py-2 text-center focus:outline-none focus:ring-2" }),
                    React.createElement("button", { onClick: () => persistFontSize(fontSizePx + 1), style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "w-10 h-10 rounded-lg border-2 font-bold text-lg" }, "+"),
                    React.createElement("span", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs" }, "px (12\u201328)"))),
            React.createElement("button", { onClick: () => { setDriveNotice(null); setView('backup'); }, className: "w-full text-left rounded-xl border-2 p-4 flex items-center justify-between gap-2", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
                React.createElement("div", { className: "flex items-center gap-3" },
                    React.createElement(Cloud, { size: 20, style: { color: COLORS.ink } }),
                    React.createElement("div", null,
                        React.createElement("div", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold" }, "Backup & Restore"),
                        React.createElement("div", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs" }, "Local file \u00B7 Google Drive \u00B7 Auto-backup")))),
            React.createElement("button", { onClick: () => {
                    setEditZoneLevel('categories');
                    setEditZoneCategory(null);
                    setEditZoneDeckId(null);
                    setEditZoneQuery('');
                    setEditZoneNotice('');
                    setView('editZone');
                }, className: "w-full text-left rounded-xl border-2 p-4 flex items-center justify-between gap-2", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
                React.createElement("div", { className: "flex items-center gap-3" },
                    React.createElement(Pencil, { size: 20, style: { color: COLORS.ink } }),
                    React.createElement("div", null,
                        React.createElement("div", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold" }, "Edit Zone"),
                        React.createElement("div", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs" }, "Rename or delete categories, decks, and cards")))),
            React.createElement("div", { className: "rounded-xl border-2 p-4 flex items-center justify-between", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
                React.createElement("span", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold" }, "Dark Mode"),
                React.createElement("button", { onClick: () => persistDarkMode(!darkMode), style: { backgroundColor: darkMode ? COLORS.ink : COLORS.rule }, className: "w-12 h-7 rounded-full relative transition-colors" },
                    React.createElement("span", { className: "absolute top-0.5 w-6 h-6 rounded-full bg-white transition-all", style: { left: darkMode ? '22px' : '2px' } }))),
            React.createElement(DeleteSets, { decks, cards, notes, colors: COLORS, onDelete: (deckId, kind) => {
                    if (kind === 'notes')
                        persistNotes(notes.filter((n) => n.deckId !== deckId));
                    else
                        persistCards(cards.filter((c) => !(c.deckId === deckId && cardMode(c) === kind)));
                } }),
            React.createElement("div", { className: "rounded-xl border-2 p-4", style: { borderColor: COLORS.red, backgroundColor: COLORS.card } },
                React.createElement("div", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold mb-2" }, "Danger Zone"),
                !confirmReset ? (React.createElement("button", { onClick: () => setConfirmReset(true), disabled: decks.length === 0, style: { color: COLORS.red, ...fontStyle }, className: "flex items-center gap-2 text-sm font-bold disabled:opacity-40" },
                    React.createElement(Trash2, { size: 16 }),
                    " Reset All Data (",
                    decks.length,
                    " deck",
                    decks.length !== 1 ? 's' : '',
                    ")")) : (React.createElement("div", { className: "flex flex-col gap-2" },
                    React.createElement("p", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm" }, "This deletes every deck and card permanently."),
                    React.createElement("div", { className: "flex gap-2" },
                        React.createElement("button", { onClick: resetEverything, style: { backgroundColor: COLORS.red, ...fontStyle }, className: "flex-1 rounded-lg text-white text-sm font-bold py-2" }, "Yes, Delete Everything"),
                        React.createElement("button", { onClick: () => setConfirmReset(false), style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-sm font-bold py-2" }, "Cancel"))))),
            !confirmSignOut ? (React.createElement("button", { onClick: () => setConfirmSignOut(true), disabled: !googleSignedIn, style: { borderColor: COLORS.red, color: COLORS.red, ...fontStyle }, className: "w-full rounded-xl border-2 py-3 font-bold flex items-center justify-center gap-2 text-sm disabled:opacity-40 transition-transform active:scale-[0.98]" },
                React.createElement(LogOut, { size: 16 }),
                " Log Out")) : (React.createElement("div", { className: "rounded-xl border-2 p-4 flex flex-col gap-2", style: { borderColor: COLORS.red, backgroundColor: COLORS.card } },
                React.createElement("p", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm" }, "Sign out of Google Drive? This clears decks, cards, and notes stored on this device \u2014 they stay backed up in Drive, so signing back in restores them."),
                React.createElement("div", { className: "flex gap-2" },
                    React.createElement("button", { onClick: handleGoogleSignOut, disabled: signOutBusy, style: { backgroundColor: COLORS.red, ...fontStyle }, className: "flex-1 rounded-lg text-white text-sm font-bold py-2 flex items-center justify-center gap-2 disabled:opacity-60" }, signOutBusy ? React.createElement(RefreshCw, { size: 16, className: "animate-spin" }) : React.createElement(LogOut, { size: 16 }), " ", signOutBusy ? 'Logging out\u2026' : 'Yes, Log Out'),
                    React.createElement("button", { onClick: () => setConfirmSignOut(false), disabled: signOutBusy, style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-sm font-bold py-2 disabled:opacity-40" }, "Cancel"))))));
        // =====================================================================
        // SECTION: BACKUP & RESTORE SCREEN  (search: SECTION: BACKUP SCREEN)
        // Local backup/restore buttons, Google Drive status + backup/restore/
        // sign-out, sign-in-sync prompt (Keep & Merge vs Rewrite).
        // =====================================================================
    }
    else if (view === 'backup') {
        const noticeColor = driveNotice?.tone === 'error' ? COLORS.red : driveNotice?.tone === 'success' ? COLORS.green : COLORS.mustard;
        const noticeBg = driveNotice?.tone === 'error' ? COLORS.redBg : driveNotice?.tone === 'success' ? COLORS.greenBg : COLORS.mustardBg;
        content = (React.createElement("div", { className: "flex flex-col gap-4" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => { setView('settings'); setPendingRestore(null); setSignInSyncPrompt(null); setConfirmSignOut(false); }, title: "Backup & Restore" }),
            React.createElement("input", { ref: restoreFileInputRef, type: "file", accept: ".json,application/json", onChange: handleRestoreFileSelected, className: "hidden" }),
            driveNotice && (React.createElement("div", { className: "rounded-lg border-2 px-3 py-2 flex items-start gap-2", style: { borderColor: noticeColor, backgroundColor: noticeBg } },
                driveNotice.tone === 'error' ? (React.createElement(AlertTriangle, { size: 16, style: { color: noticeColor }, className: "shrink-0 mt-0.5" })) : (React.createElement(Check, { size: 16, style: { color: noticeColor }, className: "shrink-0 mt-0.5" })),
                React.createElement("span", { style: { ...fontStyle, color: noticeColor }, className: "text-xs leading-relaxed" }, driveNotice.text))),
            pendingRestore && (React.createElement("div", { className: "rounded-xl border-2 p-4", style: { borderColor: COLORS.mustard, backgroundColor: COLORS.mustardBg } },
                React.createElement("div", { style: { ...fontStyle, color: COLORS.mustardText }, className: "text-sm font-bold mb-1" },
                    "Restore from ",
                    pendingRestore.source === 'drive' ? 'Google Drive' : 'file',
                    "?"),
                React.createElement("p", { style: { ...monoStyle, color: COLORS.mustardText }, className: "text-xs mb-3 leading-relaxed" },
                    "This replaces every deck and card currently on this device with the backup",
                    pendingRestore.payload.exportedAt ? ` from ${formatTimestamp(pendingRestore.payload.exportedAt)}` : '',
                    ". It can't be undone."),
                React.createElement("div", { className: "flex gap-2" },
                    React.createElement("button", { onClick: applyPendingRestore, style: { backgroundColor: COLORS.mustard, ...fontStyle }, className: "flex-1 rounded-lg text-white text-sm font-bold py-2" }, "Restore"),
                    React.createElement("button", { onClick: () => setPendingRestore(null), style: { borderColor: COLORS.mustardText, color: COLORS.mustardText, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-sm font-bold py-2" }, "Cancel")))),
            signInSyncPrompt && (React.createElement("div", { className: "rounded-xl border-2 p-4", style: { borderColor: COLORS.mustard, backgroundColor: COLORS.mustardBg } },
                React.createElement("div", { style: { ...fontStyle, color: COLORS.mustardText }, className: "text-sm font-bold mb-1" }, "You already have decks on this device"),
                React.createElement("p", { style: { ...monoStyle, color: COLORS.mustardText }, className: "text-xs mb-3 leading-relaxed" },
                    "Your Drive also has a backup",
                    signInSyncPrompt.drivePayload.exportedAt ? ` from ${formatTimestamp(signInSyncPrompt.drivePayload.exportedAt)}` : '',
                    ". Rewrite replaces everything on this device with Drive's version. Keep & Merge combines both \u2014 matching decks (same category and name) merge their cards, everything else is kept side by side."),
                React.createElement("div", { className: "flex gap-2" },
                    React.createElement("button", { onClick: applySignInMerge, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "flex-1 rounded-lg text-white text-sm font-bold py-2" }, "Keep & Merge"),
                    React.createElement("button", { onClick: applySignInRewrite, style: { borderColor: COLORS.red, color: COLORS.red, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-sm font-bold py-2" }, "Rewrite")))),
            React.createElement("div", { className: "rounded-xl border-2 p-4", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
                React.createElement("label", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold block mb-1" }, "Local Backup"),
                React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs mb-3" }, "Saves a .json file with every deck, card, and spaced-repetition progress value. Works fully offline, right here."),
                React.createElement("div", { className: "flex gap-2" },
                    React.createElement("button", { onClick: downloadLocalBackup, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "flex-1 rounded-lg text-white text-sm font-bold py-2.5 flex items-center justify-center gap-2" },
                        React.createElement(Download, { size: 16 }),
                        " Download"),
                    React.createElement("button", { onClick: triggerRestoreFilePicker, style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-sm font-bold py-2.5 flex items-center justify-center gap-2" },
                        React.createElement(HardDriveDownload, { size: 16 }),
                        " Restore File")),
                React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs mt-2" },
                    "Last downloaded: ",
                    formatTimestamp(lastLocalBackupAt))),
            React.createElement("div", { className: "rounded-xl border-2 p-4", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
                React.createElement("label", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold block mb-1" }, "Google Drive Backup"),
                React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs mb-3" }, "Signs in with your Google account and stores one hidden backup file in your Drive's app folder \u2014 not visible in your regular Drive files."),
                !googleSignedIn ? (React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs" }, "Not signed in \u2014 use the \"Continue with Google\" button on the home screen to connect.")) : (React.createElement("div", { className: "flex flex-col gap-2" },
                    React.createElement("div", { className: "flex items-center justify-between" },
                        React.createElement("span", { style: { ...monoStyle, color: COLORS.green }, className: "text-xs flex items-center gap-1" },
                            React.createElement(Check, { size: 14 }),
                            " ",
                            googleEmail || 'Signed in'),
                        React.createElement("button", { onClick: () => setConfirmSignOut(true), style: { color: COLORS.inkFaint, ...fontStyle }, className: "text-xs flex items-center gap-1" },
                            React.createElement(LogOut, { size: 13 }),
                            " Sign out")),
                    confirmSignOut && (React.createElement("div", { className: "rounded-lg border-2 p-3 flex flex-col gap-2", style: { borderColor: COLORS.red, backgroundColor: COLORS.card } },
                        React.createElement("p", { style: { ...monoStyle, color: COLORS.ink }, className: "text-xs leading-relaxed" }, "Sign out of Google Drive? This clears decks, cards, and notes stored on this device \u2014 they stay backed up in Drive, so signing back in restores them."),
                        React.createElement("div", { className: "flex gap-2" },
                            React.createElement("button", { onClick: handleGoogleSignOut, disabled: signOutBusy, style: { backgroundColor: COLORS.red, ...fontStyle }, className: "flex-1 rounded-lg text-white text-xs font-bold py-2 flex items-center justify-center gap-2 disabled:opacity-60" }, signOutBusy ? React.createElement(RefreshCw, { size: 14, className: "animate-spin" }) : React.createElement(LogOut, { size: 14 }), " ", signOutBusy ? 'Logging out\u2026' : 'Yes, Log Out'),
                            React.createElement("button", { onClick: () => setConfirmSignOut(false), disabled: signOutBusy, style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-xs font-bold py-2 disabled:opacity-40" }, "Cancel")))),
                    React.createElement("div", { className: "flex gap-2" },
                        React.createElement("button", { onClick: () => driveBackupNow(false, { full: true }), disabled: driveBusy, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "flex-1 rounded-lg text-white text-sm font-bold py-2.5 flex items-center justify-center gap-2 disabled:opacity-50" },
                            React.createElement(RefreshCw, { size: 16 }),
                            " ",
                            driveBusy ? 'Working…' : 'Back Up Now'),
                        React.createElement("button", { onClick: driveRestoreNow, disabled: driveBusy, style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-sm font-bold py-2.5 flex items-center justify-center gap-2 disabled:opacity-50" },
                            React.createElement(HardDriveDownload, { size: 16 }),
                            " Restore")),
                    React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs" },
                        "Last Drive backup: ",
                        formatTimestamp(lastDriveBackupAt)))),
                React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs mt-4" }, "Backs up automatically whenever something changes \u2014 new decks, imports, edits, deletions, and practice checkpoints \u2014 no schedule to configure."),
                !driveConfigured() && (React.createElement("div", { className: "mt-4 rounded-lg border border-dashed px-3 py-2", style: { borderColor: COLORS.mustard, backgroundColor: COLORS.mustardBg } },
                    React.createElement("p", { style: { ...monoStyle, color: COLORS.mustardText }, className: "text-xs leading-relaxed" }, "Setup needed: this app's /api/auth backend isn't reachable here. Deploy the /functions folder alongside this site on Cloudflare Pages and set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET and the KV binding \u2014 see DEPLOY.md."))))));
        // =====================================================================
        // SECTION: EDIT ZONE — CATEGORIES  (search: SECTION: EDIT ZONE CATEGORIES)
        // Top level of Settings > Edit Zone. Search bar, category list, each
        // with rename (pencil) and delete (trash) — except "Uncategorized",
        // which can't be renamed/deleted since it isn't a real stored value.
        // =====================================================================
    }
    else if (view === 'editZone' && editZoneLevel === 'categories') {
        const grouped = {};
        decks.forEach((d) => {
            const key = d.category && d.category.trim() ? d.category.trim() : 'Uncategorized';
            if (!grouped[key])
                grouped[key] = [];
            grouped[key].push(d);
        });
        const q = editZoneQuery.trim().toLowerCase();
        const categoryKeys = Object.keys(grouped)
            .filter((k) => !q || k.toLowerCase().includes(q))
            .sort((a, b) => {
            if (a === 'Uncategorized')
                return 1;
            if (b === 'Uncategorized')
                return -1;
            return a.localeCompare(b);
        });
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setView('settings'), title: "Edit Zone" }),
            editZoneNotice && (React.createElement("div", { className: "rounded-lg border-2 px-3 py-2", style: { borderColor: COLORS.mustard, backgroundColor: COLORS.mustardBg } },
                React.createElement("span", { style: { ...monoStyle, color: COLORS.mustardText }, className: "text-xs" }, editZoneNotice))),
            React.createElement("div", { className: "relative" },
                React.createElement(Search, { size: 14, style: { color: COLORS.inkFaint }, className: "absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" }),
                React.createElement("input", { type: "text", value: editZoneQuery, onChange: (e) => setEditZoneQuery(e.target.value), placeholder: "Search categories\u2026", style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 pl-8 pr-3 py-2 text-sm focus:outline-none focus:ring-2" })),
            React.createElement("div", { className: "flex flex-col gap-2" },
                categoryKeys.map((key) => {
                    const isUncategorized = key === 'Uncategorized';
                    return (React.createElement("div", { key: key, className: "rounded-lg border p-3", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } }, renamingCategory === key ? (React.createElement("div", { className: "flex flex-col gap-2" },
                        React.createElement("input", { type: "text", value: renameCategoryDraft, onChange: (e) => setRenameCategoryDraft(e.target.value), style: { ...fontStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 px-3 py-2 text-sm focus:outline-none focus:ring-2" }),
                        React.createElement("div", { className: "flex gap-2" },
                            React.createElement("button", { onClick: () => { renameCategory(key, renameCategoryDraft); setRenamingCategory(null); }, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "flex-1 rounded-lg text-white text-xs font-bold py-2" }, "Save"),
                            React.createElement("button", { onClick: () => setRenamingCategory(null), style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-xs font-bold py-2" }, "Cancel")))) : confirmDeleteCategory === key ? (React.createElement("div", { className: "flex flex-col gap-2" },
                        React.createElement("p", { style: { ...fontStyle, color: COLORS.ink }, className: "text-xs" },
                            "Delete \"",
                            key,
                            "\" and all ",
                            grouped[key].length,
                            " deck",
                            grouped[key].length !== 1 ? 's' : '',
                            " in it? This can't be undone."),
                        React.createElement("div", { className: "flex gap-2" },
                            React.createElement("button", { onClick: () => { deleteCategory(key); setConfirmDeleteCategory(null); }, style: { backgroundColor: COLORS.red, ...fontStyle }, className: "flex-1 rounded-lg text-white text-xs font-bold py-2" }, "Yes, Delete"),
                            React.createElement("button", { onClick: () => setConfirmDeleteCategory(null), style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-xs font-bold py-2" }, "Cancel")))) : (React.createElement("div", { className: "flex items-center justify-between gap-2" },
                        React.createElement("button", { onClick: () => { setEditZoneCategory(key); setEditZoneQuery(''); setEditZoneLevel('decks'); }, className: "flex-1 text-left" },
                            React.createElement("span", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold" }, key),
                            React.createElement("span", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs block" },
                                grouped[key].length,
                                " deck",
                                grouped[key].length !== 1 ? 's' : '')),
                        React.createElement("button", { onClick: () => {
                                setThinkTimeCategoryKey(key);
                                setThinkTimeDeckId(null);
                                setThinkTimeStrongDraft('0');
                                setThinkTimeGoodDraft('0');
                                setEditZoneLevel('thinkTime');
                            }, style: { color: COLORS.mustard }, className: "p-1 shrink-0" },
                            React.createElement(Brain, { size: 16 })),
                        !isUncategorized && (React.createElement(React.Fragment, null,
                            React.createElement("button", { onClick: () => { setRenamingCategory(key); setRenameCategoryDraft(key); }, style: { color: COLORS.ink }, className: "p-1 shrink-0" },
                                React.createElement(Pencil, { size: 16 })),
                            React.createElement("button", { onClick: () => setConfirmDeleteCategory(key), style: { color: COLORS.red }, className: "p-1 shrink-0" },
                                React.createElement(Trash2, { size: 16 }))))))));
                }),
                categoryKeys.length === 0 && (React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs text-center py-4" }, "No categories match.")))));
        // =====================================================================
        // SECTION: EDIT ZONE — DECKS  (search: SECTION: EDIT ZONE DECKS)
        // Second level — decks inside one category.
        // =====================================================================
    }
    else if (view === 'editZone' && editZoneLevel === 'decks') {
        const isUncategorized = editZoneCategory === 'Uncategorized';
        const catDecks = decks.filter((d) => isUncategorized ? !d.category || !d.category.trim() : d.category === editZoneCategory);
        const q = editZoneQuery.trim().toLowerCase();
        const filteredDecks = catDecks.filter((d) => !q || d.name.toLowerCase().includes(q));
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => { setEditZoneLevel('categories'); setEditZoneQuery(''); }, title: editZoneCategory }),
            editZoneNotice && (React.createElement("div", { className: "rounded-lg border-2 px-3 py-2", style: { borderColor: COLORS.mustard, backgroundColor: COLORS.mustardBg } },
                React.createElement("span", { style: { ...monoStyle, color: COLORS.mustardText }, className: "text-xs" }, editZoneNotice))),
            React.createElement("div", { className: "relative" },
                React.createElement(Search, { size: 14, style: { color: COLORS.inkFaint }, className: "absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" }),
                React.createElement("input", { type: "text", value: editZoneQuery, onChange: (e) => setEditZoneQuery(e.target.value), placeholder: "Search decks\u2026", style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 pl-8 pr-3 py-2 text-sm focus:outline-none focus:ring-2" })),
            React.createElement("div", { className: "flex flex-col gap-2" },
                filteredDecks.map((d) => {
                    // [Separate card sets — 2026-12-07] count = all of this deck's cards (used by the
                    // delete warning); mcqCount / writingCount are the two sets shown separately.
                    const deckCardList = cards.filter((c) => c.deckId === d.id);
                    const count = deckCardList.length;
                    const mcqCount = deckCardList.filter((c) => cardMode(c) === 'mcq').length;
                    const writingCount = deckCardList.filter((c) => cardMode(c) === 'writing').length;
                    return (React.createElement("div", { key: d.id, className: "rounded-lg border p-3", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } }, renamingDeckId === d.id ? (React.createElement("div", { className: "flex flex-col gap-2" },
                        React.createElement("input", { type: "text", value: renameDeckDraft, onChange: (e) => setRenameDeckDraft(e.target.value), style: { ...fontStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 px-3 py-2 text-sm focus:outline-none focus:ring-2" }),
                        React.createElement("div", { className: "flex gap-2" },
                            React.createElement("button", { onClick: () => { renameDeck(d.id, renameDeckDraft); setRenamingDeckId(null); }, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "flex-1 rounded-lg text-white text-xs font-bold py-2" }, "Save"),
                            React.createElement("button", { onClick: () => setRenamingDeckId(null), style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-xs font-bold py-2" }, "Cancel")))) : confirmDeleteDeckId === d.id ? (React.createElement("div", { className: "flex flex-col gap-2" },
                        React.createElement("p", { style: { ...fontStyle, color: COLORS.ink }, className: "text-xs" },
                            "Delete \"",
                            d.name,
                            "\" and its ",
                            count,
                            " card",
                            count !== 1 ? 's' : '',
                            "? This can't be undone."),
                        React.createElement("div", { className: "flex gap-2" },
                            React.createElement("button", { onClick: () => { deleteDeck(d.id); setConfirmDeleteDeckId(null); }, style: { backgroundColor: COLORS.red, ...fontStyle }, className: "flex-1 rounded-lg text-white text-xs font-bold py-2" }, "Yes, Delete"),
                            React.createElement("button", { onClick: () => setConfirmDeleteDeckId(null), style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-xs font-bold py-2" }, "Cancel")))) : (React.createElement("div", { className: "flex items-center justify-between gap-2" },
                        React.createElement("button", { onClick: () => { setEditZoneDeckId(d.id); setEditZoneQuery(''); setEditZoneLevel('cards'); }, className: "flex-1 text-left" },
                            React.createElement("span", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold" }, d.name),
                            React.createElement("span", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs block" },
                                `${mcqCount} MCQ card${mcqCount !== 1 ? 's' : ''}`,
                                writingCount > 0 ? ` \u00B7 ${writingCount} Writing card${writingCount !== 1 ? 's' : ''}` : '')),
                        React.createElement("button", { onClick: () => {
                                setThinkTimeDeckId(d.id);
                                setThinkTimeCategoryKey(null);
                                setThinkTimeStrongDraft(String(d.strongOffsetSec || 0));
                                setThinkTimeGoodDraft(String(d.goodOffsetSec || 0));
                                setEditZoneLevel('thinkTime');
                            }, style: { color: COLORS.mustard }, className: "p-1 shrink-0" },
                            React.createElement(Brain, { size: 16 })),
                        React.createElement("button", { onClick: () => { setEditZoneDeckId(d.id); setEditZoneNoteQuery(''); setEditZoneLevel('notes'); }, style: { color: COLORS.green }, className: "p-1 shrink-0" },
                            React.createElement(BookOpen, { size: 16 })),
                        React.createElement("button", { onClick: () => { setRenamingDeckId(d.id); setRenameDeckDraft(d.name); }, style: { color: COLORS.ink }, className: "p-1 shrink-0" },
                            React.createElement(Pencil, { size: 16 })),
                        React.createElement("button", { onClick: () => setConfirmDeleteDeckId(d.id), style: { color: COLORS.red }, className: "p-1 shrink-0" },
                            React.createElement(Trash2, { size: 16 }))))));
                }),
                filteredDecks.length === 0 && (React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs text-center py-4" }, "No decks match.")))));
        // =====================================================================
        // SECTION: EDIT ZONE — THINK TIME  (search: SECTION: EDIT ZONE THINK TIME)
        // The brain icon in the decks list. Sets extra seconds added to a deck's
        // Strong/Good cutoffs — useful for math or any deck that fairly needs more
        // thinking time than the plain default. Saving resets that deck's cards
        // (level + difficulty) since old timings aren't comparable under new cutoffs.
        // =====================================================================
    }
    else if (view === 'editZone' && editZoneLevel === 'thinkTime') {
        const isCategoryMode = !!thinkTimeCategoryKey;
        const ttDeck = isCategoryMode ? null : decks.find((d) => d.id === thinkTimeDeckId);
        const strongNum = Math.max(0, Math.min(1200, parseInt(thinkTimeStrongDraft, 10) || 0));
        const goodNum = Math.max(0, Math.min(1200, parseInt(thinkTimeGoodDraft, 10) || 0));
        const screenTitle = isCategoryMode ? `${thinkTimeCategoryKey} · Think Time` : ttDeck ? `${ttDeck.name} · Think Time` : 'Think Time';
        const scopeNote = isCategoryMode ? 'every deck in this category' : 'this deck only';
        // [Separate card sets — 2026-12-07] Think time only resets MCQ cards (Writing has no timing).
        const resetNote = isCategoryMode ? "resets MCQ card progress for every deck in this category" : "resets this deck's MCQ card progress";
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => setEditZoneLevel(isCategoryMode ? 'categories' : 'decks'), title: screenTitle }),
            React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs -mt-1" },
                "Extra seconds added on top of the default Strong/Good cutoffs for ",
                scopeNote,
                " \u2014 good for math or anything that fairly takes longer to work out. Max 1200s each."),
            React.createElement("div", { className: "rounded-xl border-2 p-4 flex flex-col gap-4", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
                React.createElement("div", null,
                    React.createElement("label", { style: { ...fontStyle, color: COLORS.green }, className: "text-sm font-bold block mb-2" },
                        "Strong: Default + ",
                        React.createElement("input", { type: "number", min: 0, max: 1200, value: thinkTimeStrongDraft, onChange: (e) => setThinkTimeStrongDraft(e.target.value), style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.paper, color: COLORS.ink }, className: "w-20 mx-1 rounded-lg border-2 px-2 py-1 text-center focus:outline-none focus:ring-2" }),
                        " seconds")),
                React.createElement("div", null,
                    React.createElement("label", { style: { ...fontStyle, color: COLORS.mustard }, className: "text-sm font-bold block mb-2" },
                        "Good: Default + ",
                        React.createElement("input", { type: "number", min: 0, max: 1200, value: thinkTimeGoodDraft, onChange: (e) => setThinkTimeGoodDraft(e.target.value), style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.paper, color: COLORS.ink }, className: "w-20 mx-1 rounded-lg border-2 px-2 py-1 text-center focus:outline-none focus:ring-2" }),
                        " seconds")),
                React.createElement("button", { onClick: () => {
                        if (isCategoryMode) {
                            updateCategoryThinkTime(thinkTimeCategoryKey, strongNum, goodNum);
                            setEditZoneLevel('categories');
                        }
                        else {
                            updateDeckThinkTime(thinkTimeDeckId, strongNum, goodNum);
                            setEditZoneLevel('decks');
                        }
                    }, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "w-full rounded-xl py-3 text-white font-bold tracking-wide" },
                    "Save (",
                    resetNote,
                    ")"))));
        // =====================================================================
        // SECTION: EDIT ZONE — NOTES LIST  (search: SECTION: EDIT ZONE NOTES LIST)
        // The BookOpen icon in the decks list. Search + pencil (title/body edit,
        // opens SECTION: EDIT ZONE NOTE EDIT below) + trash (delete, no auto-backup,
        // same rule as every other deletion in Edit Zone).
        // =====================================================================
    }
    else if (view === 'editZone' && editZoneLevel === 'notes') {
        const zoneDeckForNotes = decks.find((d) => d.id === editZoneDeckId);
        const deckNotesHere = notes.filter((n) => n.deckId === editZoneDeckId);
        const nq = editZoneNoteQuery.trim().toLowerCase();
        const filteredNotes = deckNotesHere.filter((n) => !nq || n.title.toLowerCase().includes(nq));
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => { setEditZoneLevel('decks'); setEditZoneNoteQuery(''); setEditingNoteId(null); setConfirmDeleteNoteId(null); }, title: zoneDeckForNotes ? `${zoneDeckForNotes.name} · Notes` : 'Notes' }),
            editZoneNotice && (React.createElement("div", { className: "rounded-lg border-2 px-3 py-2", style: { borderColor: COLORS.mustard, backgroundColor: COLORS.mustardBg } },
                React.createElement("span", { style: { ...monoStyle, color: COLORS.mustardText }, className: "text-xs" }, editZoneNotice))),
            React.createElement("div", { className: "relative" },
                React.createElement(Search, { size: 14, style: { color: COLORS.inkFaint }, className: "absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" }),
                React.createElement("input", { type: "text", value: editZoneNoteQuery, onChange: (e) => setEditZoneNoteQuery(e.target.value), placeholder: "Search notes\u2026", style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 pl-8 pr-3 py-2 text-sm focus:outline-none focus:ring-2" })),
            React.createElement("div", { className: "flex flex-col gap-2 max-h-[32rem] overflow-y-auto" },
                filteredNotes.map((n) => (React.createElement("div", { key: n.id, className: "rounded-lg border p-3", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } }, confirmDeleteNoteId === n.id ? (React.createElement("div", { className: "flex flex-col gap-2" },
                    React.createElement("p", { style: { ...fontStyle, color: COLORS.ink }, className: "text-xs" },
                        "Delete \"",
                        n.title,
                        "\" permanently?"),
                    React.createElement("div", { className: "flex gap-2" },
                        React.createElement("button", { onClick: () => deleteNote(n.id), style: { backgroundColor: COLORS.red, ...fontStyle }, className: "flex-1 rounded-lg text-white text-xs font-bold py-2" }, "Yes, Delete"),
                        React.createElement("button", { onClick: () => setConfirmDeleteNoteId(null), style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-xs font-bold py-2" }, "Cancel")))) : (React.createElement("div", { className: "flex items-center justify-between gap-2" },
                    React.createElement("span", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-bold flex-1 truncate" }, n.title),
                    n.contentType === 'html' && (React.createElement("span", { style: { ...monoStyle, color: COLORS.ink, backgroundColor: COLORS.neutralBg }, className: "text-xs rounded-full px-2 py-0.5 shrink-0" }, "HTML")),
                    React.createElement("button", { onClick: () => { if (n.contentType === 'rich') { setSelectedDeckId(n.deckId); setSelectedNoteId(n.id); setView('noteRead'); } else { beginEditNote(n); setEditZoneLevel('noteEdit'); } }, style: { color: COLORS.ink }, className: "p-1 shrink-0" },
                        React.createElement(Pencil, { size: 14 })),
                    React.createElement("button", { onClick: () => setConfirmDeleteNoteId(n.id), style: { color: COLORS.red }, className: "p-1 shrink-0" },
                        React.createElement(Trash2, { size: 14 }))))))),
                filteredNotes.length === 0 && (React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs text-center py-4" }, "No notes match.")))));
        // =====================================================================
        // SECTION: EDIT ZONE — NOTE EDIT  (search: SECTION: EDIT ZONE NOTE EDIT)
        // Title + Markdown body editor. Updates modifiedAt but leaves the note's
        // level/due schedule untouched — same "edit doesn't reset progress"
        // philosophy as card edits.
        // =====================================================================
    }
    else if (view === 'editZone' && editZoneLevel === 'noteEdit') {
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => { cancelEditNote(); setEditZoneLevel('notes'); }, title: "Edit Note" }),
            React.createElement("input", { type: "text", value: editingNoteTitleDraft, onChange: (e) => setEditingNoteTitleDraft(e.target.value), style: { ...fontStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 px-3 py-2 text-sm focus:outline-none focus:ring-2" }),
            React.createElement("textarea", { value: editingNoteBodyDraft, onChange: (e) => setEditingNoteBodyDraft(e.target.value), rows: 14, style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 p-3 text-xs leading-relaxed focus:outline-none focus:ring-2" }),
            React.createElement("div", { className: "flex gap-2" },
                React.createElement("button", { onClick: () => { saveEditNote(); setEditZoneLevel('notes'); }, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "flex-1 rounded-xl py-3 text-white font-bold" }, "Save"),
                React.createElement("button", { onClick: () => { cancelEditNote(); setEditZoneLevel('notes'); }, style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "flex-1 rounded-xl border-2 py-3 font-bold" }, "Cancel"))));
        // =====================================================================
        // SECTION: EDIT ZONE — CARDS  (search: SECTION: EDIT ZONE CARDS)
        // Third level — cards inside one deck. Pencil opens the raw $/@ text
        // editor (see FUNCTION: IMPORT TEXT PARSER for the syntax rules).
        // =====================================================================
    }
    else if (view === 'editZone' && editZoneLevel === 'cards') {
        const zoneDeck = decks.find((d) => d.id === editZoneDeckId);
        // [Separate card sets — 2026-12-07] Edit Zone lists both sets for the deck, MCQ cards first
        // then Writing cards (each Writing card carries a small WRITING badge). Editing a card
        // uses that card's own format — see saveEditCard.
        const deckCardsHere = [
            ...cards.filter((c) => c.deckId === editZoneDeckId && cardMode(c) === 'mcq'),
            ...cards.filter((c) => c.deckId === editZoneDeckId && cardMode(c) === 'writing'),
// [Long Answer + AI] Edit Zone lists long cards too.
            ...cards.filter((c) => c.deckId === editZoneDeckId && cardMode(c) === 'long'),
        ];
        const q = editZoneQuery.trim().toLowerCase();
        const filteredCards = deckCardsHere.filter((c) => !q || c.question.toLowerCase().includes(q));
        content = (React.createElement("div", { className: "flex flex-col gap-3" },
            React.createElement(BackHeader, { colors: COLORS, onBack: () => { setEditZoneLevel('decks'); setEditZoneQuery(''); setEditingCardId(null); setConfirmDeleteCardId(null); }, title: zoneDeck ? zoneDeck.name : 'Cards' }),
            editZoneNotice && (React.createElement("div", { className: "rounded-lg border-2 px-3 py-2", style: { borderColor: COLORS.mustard, backgroundColor: COLORS.mustardBg } },
                React.createElement("span", { style: { ...monoStyle, color: COLORS.mustardText }, className: "text-xs" }, editZoneNotice))),
            React.createElement("div", { className: "relative" },
                React.createElement(Search, { size: 14, style: { color: COLORS.inkFaint }, className: "absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" }),
                React.createElement("input", { type: "text", value: editZoneQuery, onChange: (e) => setEditZoneQuery(e.target.value), placeholder: "Search cards\u2026", style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 pl-8 pr-3 py-2 text-sm focus:outline-none focus:ring-2" })),
            React.createElement("div", { className: "flex flex-col gap-3 max-h-[32rem] overflow-y-auto" },
                filteredCards.map((c, i) => (React.createElement("div", { key: c.id, className: "rounded-xl border-2 px-4 py-3", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } }, editingCardId === c.id ? (React.createElement("div", { className: "flex flex-col gap-2" },
                    React.createElement("textarea", { value: editingCardDraft, onChange: (e) => setEditingCardDraft(e.target.value), rows: 6, style: { ...monoStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 p-2 text-xs focus:outline-none focus:ring-2" }),
                    editingCardError && (React.createElement("p", { style: { ...monoStyle, color: COLORS.red }, className: "text-xs" }, editingCardError)),
                    React.createElement("div", { className: "flex gap-2" },
                        React.createElement("button", { onClick: saveEditCard, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "flex-1 rounded-lg text-white text-xs font-bold py-2" }, "Save"),
                        React.createElement("button", { onClick: cancelEditCard, style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-xs font-bold py-2" }, "Cancel")))) : confirmDeleteCardId === c.id ? (React.createElement("div", { className: "flex flex-col gap-2" },
                    React.createElement("p", { style: { ...fontStyle, color: COLORS.ink }, className: "text-xs" }, "Delete this card permanently?"),
                    React.createElement("div", { className: "flex gap-2" },
                        React.createElement("button", { onClick: () => deleteSingleCard(c.id), style: { backgroundColor: COLORS.red, ...fontStyle }, className: "flex-1 rounded-lg text-white text-xs font-bold py-2" }, "Yes, Delete"),
                        React.createElement("button", { onClick: () => setConfirmDeleteCardId(null), style: { borderColor: COLORS.rule, color: COLORS.ink, ...fontStyle }, className: "flex-1 rounded-lg border-2 text-xs font-bold py-2" }, "Cancel")))) : (React.createElement(React.Fragment, null,
                    React.createElement("div", { className: "flex items-start justify-between gap-2" },
                        React.createElement("div", { style: { ...fontStyle, color: COLORS.ink }, className: "text-sm font-medium flex-1" },
                            React.createElement("span", { style: { ...monoStyle, color: COLORS.ink }, className: "mr-1" },
                                i + 1,
                                "."),
                            cardPhase(c) && (React.createElement("span", { style: { ...monoStyle, color: COLORS.cardsAccent, backgroundColor: COLORS.cardsAccentBg }, className: "text-xs rounded-full px-2 py-0.5 mr-1.5" }, phaseBadgeLabel(c))),
                            React.createElement(MathText, { text: c.question })),
                        React.createElement("div", { className: "flex gap-1 shrink-0" },
                            React.createElement("button", { onClick: () => beginEditCard(c), style: { color: COLORS.ink }, className: "p-1" },
                                React.createElement(Pencil, { size: 14 })),
                            React.createElement("button", { onClick: () => setConfirmDeleteCardId(c.id), style: { color: COLORS.red }, className: "p-1" },
                                React.createElement(Trash2, { size: 14 })))),
                    React.createElement(MathText, { text: c.correctAnswer, style: { ...fontStyle, color: COLORS.green }, className: "text-sm font-bold mt-1 block" }),
                    c.hint && (React.createElement("div", { style: { ...fontStyle, color: COLORS.mustard }, className: "text-xs mt-1 italic" },
                        "Hint: ",
                        React.createElement(MathText, { text: c.hint }))),
                    c.solution && (React.createElement("div", { style: { ...fontStyle, color: COLORS.solution }, className: "text-xs mt-1 italic" },
                        "Solution: ",
                        React.createElement(MathText, { text: c.solution })))))))),
                filteredCards.length === 0 && (React.createElement("p", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs text-center py-4" }, "No cards match.")))));
        // =====================================================================
        // SECTION: PRACTICE MCQ SCREEN  (search: SECTION: PRACTICE MCQ SCREEN)
        // [Previous change — Cards Writing Mode] The same screen also runs Writing Mode. Where MCQ
        // shows A/B/C/D options, a Writing card shows writingEl instead: an "Oops!" banner after a
        // wrong try, a text box (Enter or Check submits — handleWriteSubmit), and after 3 wrong
        // tries the correct answer + explanation with a Next button. The hint eye icon works the
        // same for both. [2026-12-07] isWritingCard now comes from the CARD's own mode (not from
        // writeMode), so a Writing card always gets the typing box and an MCQ card always gets
        // options, whatever screen the session was started from.
        // The question card, A/B/C/D options, hint reveal, cycle/round/allClear
        // checkpoint screens. Correct/wrong flash colors: COLORS.flashGreenBg /
        // COLORS.flashRedBg. Option spacing: the "gap-3" className below.
        // If the card has a #solution, a correct answer swaps the options block for
        // the solution + a "Continue" button (showSolutionReveal) instead of
        // auto-advancing — see FUNCTION: ANSWERING AN MCQ. During a Flashcards Race
        // (raceActive) this never happens — see handleOptionClick's raceActive branch —
        // and a countdown + "End Race" bar (EFFECT: RACE COUNTDOWN TIMER) sits above
        // everything else. cycleComplete/roundComplete are never reached during a race
        // (see handleRaceAdvance) — a race always lands on allClear directly.
        // Redesigned 2026-07-20: chrome only, per the design mandate — flash/shake/
        // race-urgent colors and the hint-toggle mechanism are untouched. Top progress
        // bar thickened slightly (h-1 → h-1.5) for more "how far am I" weight without
        // becoming a distraction. Question card frame gained shadow-sm. Option buttons'
        // rest state gained shadow-sm + a desktop-only hover lift (lg:hover:-translate-y
        // + shadow-md, guarded to only apply before an answer is picked) and tap
        // feedback (active:scale) — same lift/press language as Home's deck tiles and
        // Deck Choice's choiceTile(), not a new motif. Header back/hint-toggle buttons
        // gained the same tap feedback treatment.
        // =====================================================================
    }
    else if (view === 'practice') {
        if (phase === 'question' && currentCard) {
            const progress = cycleOrder.length ? (cardPos / cycleOrder.length) * 100 : 0;
            const raceUrgent = raceActive && raceSecondsLeft <= 10;
            const answered = flashCorrectIdx !== null || flashWrongIdx !== null;
            const isWritingCard = !forceMcq && isTypingCard(currentCard); // [2026-12-22] typing only in the Writing phase / Learned / old Writing cards
            const cardPhaseNow = cardPhase(currentCard);
            const writingEl = isWritingCard ? (React.createElement("div", { className: "flex flex-col gap-3" },
                writeRevealed ? (React.createElement("div", { className: "flex flex-col gap-3" },
                    React.createElement("div", { className: "relative pr-12 rounded-xl border-2 px-4 py-3 shadow-sm", style: { borderColor: COLORS.green, backgroundColor: COLORS.greenBg } },
                        React.createElement("div", { style: { ...monoStyle, color: COLORS.green }, className: "text-xs uppercase tracking-widest mb-1" }, "Correct answer"),
                        React.createElement(MathText, { text: currentCard.correctAnswer, style: { ...fontStyle, color: COLORS.ink }, className: "text-sm leading-relaxed block" }), React.createElement(Speak, { key: currentCard.correctAnswer, text: currentCard.correctAnswer, color: COLORS.accent })),
                    currentCard.solution && (React.createElement("div", { className: "rounded-xl border-2 px-4 py-3 shadow-sm", style: { borderColor: COLORS.solution, backgroundColor: COLORS.solutionBg } },
                        React.createElement("div", { style: { ...monoStyle, color: COLORS.solutionText }, className: "text-xs uppercase tracking-widest mb-1" }, "Solution"),
                        React.createElement(MathText, { text: currentCard.solution, style: { ...fontStyle, color: COLORS.solutionText }, className: "text-sm leading-relaxed block" }))),
                    React.createElement("button", { onClick: continueAfterSolution, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "w-full rounded-xl py-3 text-white font-bold tracking-wide transition-transform duration-200 active:scale-[0.98]" }, nextButtonLabel())))
                    : (React.createElement(React.Fragment, null,
                        writeWrongCount > 0 && (React.createElement("div", { className: "rounded-xl border-2 px-4 py-2.5 text-sm font-bold", style: { ...fontStyle, borderColor: COLORS.red, backgroundColor: COLORS.flashRedBg, color: COLORS.red } }, writeWrongCount === 1 ? "Oops! That's not right \u2014 write the correct answer again." : "Oops! Still not right \u2014 last try.")),
                        React.createElement("input", { key: currentCard.id, ref: writeInputRef, autoFocus: true, type: "text", value: writeInput, readOnly: answered, onChange: (e) => setWriteInput(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter')
                                handleWriteSubmit(); }, autoComplete: "off", autoCorrect: "off", autoCapitalize: "off", spellCheck: false, placeholder: "Type your answer\u2026", style: {
                                ...fontStyle,
                                color: COLORS.ink,
                                borderColor: flashWrongIdx !== null ? COLORS.red : flashCorrectIdx !== null ? COLORS.green : COLORS.rule,
                                backgroundColor: flashWrongIdx !== null ? COLORS.flashRedBg : flashCorrectIdx !== null ? COLORS.flashGreenBg : COLORS.card,
                            }, className: `w-full rounded-xl border-2 px-4 py-3 text-sm shadow-sm focus:outline-none focus:ring-2 transition-colors duration-150 ${flashWrongIdx !== null ? 'animate-shake' : ''}` }),
                        React.createElement("button", { onClick: handleWriteSubmit, disabled: !writeInput.trim() || answered, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "w-full rounded-xl py-3 text-white font-bold tracking-wide disabled:opacity-60 transition-transform duration-200 active:scale-[0.98]" }, "Check"))))) : null;
            content = (React.createElement("div", { className: "flex flex-col gap-4" },
                raceActive && (React.createElement("div", { className: "flex justify-between items-center rounded-xl border-2 px-3 py-2 shadow-sm transition-colors duration-200", style: { borderColor: raceUrgent ? COLORS.red : COLORS.rule, backgroundColor: raceUrgent ? COLORS.redBg : COLORS.card } },
                    React.createElement("span", { style: { ...monoStyle, color: raceUrgent ? COLORS.red : COLORS.ink }, className: "text-base font-bold tracking-widest" }, formatRaceTime(raceSecondsLeft)),
                    React.createElement("button", { onClick: endRace, style: { borderColor: COLORS.red, color: COLORS.red, ...fontStyle }, className: "rounded-lg border-2 px-3 py-1 text-xs font-bold transition-transform duration-150 active:scale-95" }, "End Race"))),
                React.createElement("div", { className: "flex justify-between items-center" },
                    React.createElement("button", { onClick: exitPractice, "aria-label": "Back", style: { color: COLORS.inkFaint }, className: "p-1 rounded-full transition-transform duration-150 active:scale-90" },
                        React.createElement(ChevronLeft, { size: 20 })),
                    React.createElement("div", { className: "flex-1 min-w-0 px-2" },
                        React.createElement("h2", { style: { color: COLORS.ink }, className: "text-2xl font-bold leading-tight" }, (selectedDeck && selectedDeck.name) || sessionLabel || 'Review'),
                        React.createElement("div", { style: { color: COLORS.inkFaint }, className: "text-sm" },
                            raceActive ? 'Race' : `Cycle ${cycleIndex + 1} of ${cycles.length}`, ", question ", cardPos + 1, " of ", cycleOrder.length)),
                    currentCard.hint ? (React.createElement("button", { onClick: () => { hintUsedRef.current = true; setShowHint((h) => !h); }, "aria-label": "Show or hide hint", style: { color: COLORS.mustard }, className: "p-1 rounded-full transition-transform duration-150 active:scale-90" }, showHint ? React.createElement(EyeOff, { size: 20 }) : React.createElement(Eye, { size: 20 }))) : React.createElement("div", { style: { width: 28 } })),
                React.createElement("div", { className: "w-full h-1.5 rounded-full overflow-hidden", style: { backgroundColor: COLORS.rule } },
                    React.createElement("div", { className: "h-full rounded-full transition-all duration-300", style: { width: `${progress}%`, backgroundColor: COLORS.accent, color: COLORS.onAccent } })),
                React.createElement("div", { className: "relative rounded-2xl border-2 px-5 pt-12 pb-7 shadow-sm", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
                    cardPhaseNow && (React.createElement("span", { style: { ...monoStyle, color: COLORS.cardsAccent, backgroundColor: COLORS.cardsAccentBg }, className: "inline-block text-xs rounded-full px-2 py-0.5 mb-3" }, phaseBadgeLabel(currentCard))),
                    React.createElement(MathText, { text: currentCard.question, style: { ...fontStyle, color: COLORS.ink }, className: "text-base leading-relaxed font-medium block" }),
                    React.createElement(Speak, { key: `q-${currentCard.id}-${showHint}-${showSolutionReveal}`, color: COLORS.accent, text: say(currentCard.question, showHint && currentCard.hint && `Hint: ${currentCard.hint}`, !isWritingCard && !showSolutionReveal ? lettered(currentOptions.map((o) => o.text)) : []) }),
                    showHint && currentCard.hint && (React.createElement("div", { className: "mt-3 rounded-lg border border-dashed px-3 py-2 text-xs", style: { ...fontStyle, borderColor: COLORS.mustard, backgroundColor: COLORS.mustardBg, color: COLORS.mustardText, transform: 'rotate(-0.5deg)' } },
                        React.createElement(MathText, { text: currentCard.hint })))),
                showSolutionReveal ? (React.createElement("div", { className: "flex flex-col gap-3" },
                    React.createElement("div", { className: "relative pr-12 rounded-xl border-2 px-4 py-3 shadow-sm", style: { borderColor: COLORS.solution, backgroundColor: COLORS.solutionBg } },
                        React.createElement("div", { style: { ...monoStyle, color: COLORS.solutionText }, className: "text-xs uppercase tracking-widest mb-1" }, "Solution"),
                        React.createElement(MathText, { text: currentCard.solution, style: { ...fontStyle, color: COLORS.solutionText }, className: "text-sm leading-relaxed block" }), React.createElement(Speak, { key: `why-${currentCard.id}`, color: COLORS.accent, text: `Explanation: ${currentCard.solution}` })),
                    React.createElement("button", { onClick: continueAfterSolution, style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "w-full rounded-xl py-3 text-white font-bold tracking-wide transition-transform duration-200 active:scale-[0.98]" }, nextButtonLabel()))) : isWritingCard ? writingEl : (React.createElement("div", { className: "flex flex-col gap-3" }, wrongPicks.length > 0 && React.createElement("div", { role: "status", className: "text-sm font-bold", style: { color: COLORS.red } }, "Wrong, try again"), currentOptions.map((opt, i) => {
                    const isWrong = flashWrongIdx === i || wrongPicks.includes(i);
                    const isRight = flashCorrectIdx === i;
                    return (React.createElement(React.Fragment, { key: i },
                    React.createElement("button", { onClick: () => handleOptionClick(i), disabled: flashCorrectIdx !== null || (raceActive && flashWrongIdx !== null), className: `w-full text-left rounded-xl border-2 px-4 py-3 flex items-center gap-3 shadow-sm transition-all duration-150 focus:outline-none focus:ring-2 active:scale-[0.98] ${!answered ? 'lg:hover:-translate-y-0.5 lg:hover:shadow-md' : ''} ${isWrong ? 'animate-shake' : ''}`, style: {
                            borderColor: isWrong ? COLORS.red : isRight ? COLORS.green : COLORS.rule,
                            backgroundColor: isWrong ? COLORS.flashRedBg : isRight ? COLORS.flashGreenBg : COLORS.card,
                            opacity: wrongPicks.includes(i) ? 0.65 : 1,
                        } },
                        React.createElement(MathText, { text: opt.text, style: { ...fontStyle, color: COLORS.ink }, className: "text-base" })),
                    // Why this pick is wrong. Stays up with the marked option. Not in Race (it moves on at once).
                    !raceActive && opt.why && wrongPicks.includes(i) && (React.createElement("div", { role: "status", className: "rounded-xl border-2 border-dashed px-4 py-2", style: { borderColor: COLORS.red, backgroundColor: COLORS.card } },
                        React.createElement(MathText, { text: opt.why, style: { ...fontStyle, color: COLORS.ink }, className: "text-sm leading-relaxed block whitespace-pre-wrap" })))));
                })))));
        }
        else if (phase === 'cycleComplete') {
            content = (React.createElement(StampScreen, { colors: COLORS, tone: "navy", title: `CYCLE ${String(cycleIndex + 1).padStart(2, '0')} CLEARED`, subtitle: missedSet.size > 0 ? `${missedSet.size} flagged for review so far` : 'clean run so far', buttonLabel: `Continue to Cycle ${cycleIndex + 2}`, onContinue: continueToNextCycle }));
        }
        else if (phase === 'roundComplete') {
            content = (React.createElement(StampScreen, { colors: COLORS, tone: "mustard", title: `ROUND ${roundNumber} COMPLETE`, subtitle: `${missedSet.size} card${missedSet.size !== 1 ? 's' : ''} flagged for review`, buttonLabel: "Start Review", onContinue: startReviewRound }));
        }
        else if (phase === 'flagged') {
            content = (React.createElement("div", { className: "flex flex-col gap-4" },
                React.createElement(BackHeader, { colors: COLORS, onBack: exitPractice, title: "Review Flagged Cards" }),
                React.createElement(LearnSession, { cards: flaggedIds.map((id) => cards.find((c) => c.id === id)).filter(Boolean), onFinish: () => setPhase('allClear'), colors: COLORS, fontStyle, MathText, shuffle, normalize: normalizeAnswer })));
        }
        else if (phase === 'allClear') {
            // [2026-12-22] Banner for Writing-Mode cards that changed phase this session.
            const movedBannerEl = (sessionMoves.toWriting + sessionMoves.learned > 0) ? (React.createElement("div", { className: "rounded-xl border-2 px-4 py-3 mb-3 text-sm font-bold", style: { ...fontStyle, borderColor: COLORS.green, backgroundColor: COLORS.greenBg, color: COLORS.green } },
                sessionMoves.toWriting > 0 && React.createElement("div", null, `${sessionMoves.toWriting} card${sessionMoves.toWriting !== 1 ? 's' : ''} moved to the Writing phase`),
                sessionMoves.learned > 0 && React.createElement("div", null, `${sessionMoves.learned} card${sessionMoves.learned !== 1 ? 's' : ''} moved to Learned`))) : null;
            content = (React.createElement(React.Fragment, null, movedBannerEl, React.createElement(SessionSummaryScreen, { colors: COLORS, cards: cards, sessionPoolIds: sessionPoolIds, sessionResults: sessionResults, sessionAffectsProgress: sessionAffectsProgress, raceMode: raceActive, onDone: exitPractice })));
        }
    }
    // ===== SECTION: DESKTOP LAYOUT (search: SECTION: DESKTOP LAYOUT) =====
    // Below lg (1024px) the app is untouched: the original single centered card,
    // widened slightly at md for tablets. At lg+ a persistent sidebar (brand, Home/
    // Settings nav, New Deck, dark mode, Drive status) sits to the left and the
    // canvas to its right renders each screen in one of two treatments — a wide,
    // no-cap dashboard (Home only, for its stat tiles + deck grid) or a centered
    // "stage" panel sized to the screen's content (lists/forms get more room than
    // focused tasks like practice/flip/import). Edit stageWideViews to move a
    // screen between the two stage widths; mobile markup and behavior are unchanged.
    const isHomeView = view === 'home';
// [Long Answer + AI] 'long' uses the wide desktop layout.
    const stageWideViews = ['noteRead', 'long', 'deck', 'deckChoice', 'notes', 'editZone', 'sheet', 'settings', 'backup'];
    const stageMaxWidth = isHomeView ? 'lg:max-w-6xl' : 'lg:max-w-4xl';
    const stagePanelClass = '';
    const stagePanelStyle = {};
    const isSettingsFamily = ['settings', 'editZone', 'backup'].includes(view);
    // sidebarEl: the lg+ desktop nav rail — brand/Home/Settings/New Deck, a live
    // Decks/Due mini-dashboard, dark mode toggle, and Drive status. Hidden below
    // lg (see its own "hidden lg:flex" className) so mobile/tablet render nothing
    // extra here at all.
    const sidebarEl = (React.createElement("aside", { style: { backgroundColor: COLORS.navBg, borderColor: COLORS.rule }, className: sidebarHidden ? "hidden" : "hidden lg:flex lg:flex-col lg:w-72 lg:shrink-0 lg:h-screen lg:sticky lg:top-0 lg:px-6 lg:py-8 lg:gap-6 lg:border-r-2 lg:overflow-y-auto" },
        React.createElement("div", { className: "flex items-center justify-between gap-1" },
        React.createElement("div", { onClick: goHome, className: "flex items-center gap-2 cursor-pointer min-w-0" },
            React.createElement("div", { className: "w-9 h-9 rounded-xl flex items-center justify-center shrink-0", style: { backgroundColor: COLORS.accent, color: COLORS.onAccent } }, React.createElement(Layers, { size: 18, color: COLORS.onAccent })),
            React.createElement("span", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: COLORS.navInk }, className: "text-lg font-bold tracking-tight" }, "Flashcard Drill")),
        React.createElement("button", { onClick: toggleSidebar, title: "Hide sidebar", "aria-label": "Hide sidebar", className: "p-1.5 rounded-lg shrink-0", style: { color: COLORS.navInk } }, React.createElement(PanelLeft, { size: 18 }))),
        React.createElement("nav", { className: "flex flex-col gap-1" },
            React.createElement("button", { onClick: goHome, style: { ...fontStyle, color: !isSettingsFamily ? COLORS.onAccent : COLORS.navInk, backgroundColor: !isSettingsFamily ? COLORS.accent : 'transparent' }, className: "w-full text-left rounded-lg px-3 py-2.5 font-bold text-sm flex items-center gap-2.5" }, React.createElement(HomeIcon, { size: 16 }), "Home"),
            React.createElement("button", { onClick: () => setView('settings'), style: { ...fontStyle, color: isSettingsFamily ? COLORS.onAccent : COLORS.navInk, backgroundColor: isSettingsFamily ? COLORS.accent : 'transparent' }, className: "w-full text-left rounded-lg px-3 py-2.5 font-bold text-sm flex items-center gap-2.5" }, React.createElement(SettingsIcon, { size: 16 }), "Settings"),
            React.createElement("button", { onClick: () => setView('newDeck'), style: { borderColor: COLORS.rule, color: COLORS.navInk, ...fontStyle }, className: "w-full text-left rounded-lg px-3 py-2.5 font-bold text-sm flex items-center gap-2.5 border-2 mt-1" }, React.createElement(Plus, { size: 16 }), "New Deck")),
        (view === 'practice' && phase === 'flagged') ? (React.createElement("div", { className: "rounded-lg px-3 py-2", style: { backgroundColor: COLORS.mustardBg } }, React.createElement("span", { style: { ...monoStyle, color: COLORS.mustardText }, className: "text-xs font-bold" }, "In session \u00B7 Flagged review"))) : null,
        React.createElement("div", { className: "flex-1" }),
        React.createElement("div", { className: "grid grid-cols-2 gap-2" },
            React.createElement("div", { className: "rounded-lg px-2.5 py-2", style: { backgroundColor: COLORS.neutralBg } }, React.createElement("div", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs uppercase tracking-wide" }, "Decks"), React.createElement("div", { style: { ...fontStyle, color: COLORS.ink }, className: "text-base font-bold" }, decks.length)),
            !isHomeView && React.createElement("div", { className: "rounded-lg px-2.5 py-2", style: { backgroundColor: totalDue > 0 ? COLORS.mustardBg : COLORS.neutralBg } }, React.createElement("div", { style: { ...monoStyle, color: COLORS.inkFaint }, className: "text-xs uppercase tracking-wide" }, "Due"), React.createElement("div", { style: { ...fontStyle, color: totalDue > 0 ? COLORS.mustard : COLORS.ink }, className: "text-base font-bold" }, totalDue))),
        React.createElement("div", { className: "flex items-center justify-between rounded-lg px-3 py-2 border-2", style: { borderColor: COLORS.rule } },
            React.createElement("span", { style: { ...fontStyle, color: COLORS.navInk }, className: "text-xs font-bold flex items-center gap-2" }, darkMode ? React.createElement(Moon, { size: 14 }) : React.createElement(Sun, { size: 14 }), darkMode ? "Dark Mode" : "Light Mode"),
            React.createElement("button", { onClick: () => persistDarkMode(!darkMode), style: { backgroundColor: darkMode ? COLORS.ink : COLORS.rule }, className: "w-11 h-6 rounded-full relative transition-colors shrink-0" }, React.createElement("span", { className: "absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all", style: { left: darkMode ? '20px' : '2px' } }))),
        !googleSignedIn ? (React.createElement("button", { onClick: handleGoogleSignIn, disabled: driveBusy, style: { borderColor: COLORS.rule, color: COLORS.navInk, ...fontStyle }, className: "w-full rounded-lg border-2 text-xs font-bold py-2 flex items-center justify-center gap-2 disabled:opacity-50" }, React.createElement(Cloud, { size: 13 }), driveBusy ? 'Connecting…' : 'Continue with Google')) : (React.createElement("div", { className: "w-full rounded-lg border-2 text-xs py-2 flex items-center justify-center gap-1", style: { borderColor: COLORS.rule, color: COLORS.navInk, ...monoStyle } }, React.createElement(Check, { size: 12 }), googleEmail || 'Signed in'))));
    // fallbackEl: shown if `content` never got assigned above (unknown/stale `view`).
    const fallbackEl = (React.createElement("div", { className: "flex flex-col gap-3" },
        React.createElement("p", { style: { ...fontStyle, color: COLORS.inkFaint }, className: "text-sm" }, "That screen isn't available anymore."),
        React.createElement("button", { onClick: () => setView('home'), style: { backgroundColor: COLORS.accent, color: COLORS.onAccent, ...fontStyle }, className: "w-full rounded-xl py-3 text-white font-bold" }, "Back to Home")));
    // mobileHeaderEl: title + right-side slot, shown below lg only (sidebar carries
    // branding at lg+; round number surfaces in the sidebar's session badge there).
    // Right slot is the Settings gear on Home (top-right corner, replaces the old
    // bottom-of-Home Settings button) or the round-number badge during practice —
    // the two conditions are mutually exclusive so they share the one slot.
    const mobileHeaderEl = (React.createElement("div", { className: "flex items-center justify-between mb-5 lg:hidden rounded-xl px-3 py-2", style: { backgroundColor: COLORS.navBg } },
        React.createElement("span", { onClick: goHome, style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: COLORS.navInk, cursor: 'pointer' }, className: "text-lg font-bold tracking-tight" }, "Flashcard Drill"),
        isHomeView ? (React.createElement("button", { onClick: () => setView('settings'), "aria-label": "Settings", style: { color: COLORS.navInk }, className: "p-2 -mr-2 rounded-lg transition-transform active:scale-90" }, React.createElement(SettingsIcon, { size: 20 }))) : (React.createElement("span", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: COLORS.navInk }, className: "text-xs" }, roundNumber > 1 && view === 'practice' ? `rd.${roundNumber}` : ''))));
    // canvasEl: the panel to the right of sidebarEl at lg+ (full-bleed below lg,
    // where it's just the familiar single centered card).
    const canvasEl = (React.createElement("div", { style: { backgroundColor: COLORS.paper, borderColor: COLORS.rule }, className: "w-full max-w-sm md:max-w-lg lg:max-w-none min-h-screen md:min-h-0 md:rounded-2xl md:border-2 md:shadow-2xl lg:rounded-none lg:border-0 lg:shadow-none lg:flex-1 lg:flex lg:justify-center lg:overflow-y-auto lg:px-12 lg:py-12" },
        React.createElement("div", { className: `w-full max-w-sm mx-auto px-5 py-6 lg:mx-0 lg:w-full lg:px-0 lg:py-0 lg:self-start ${stageMaxWidth}` },
            mobileHeaderEl,
            React.createElement("div", { className: stagePanelClass, style: stagePanelStyle }, content || fallbackEl))));
    return (React.createElement("div", { style: { backgroundColor: COLORS.rule }, className: "w-full min-h-screen flex justify-center md:items-start md:py-10 lg:justify-start lg:items-stretch lg:py-0" },
        React.createElement("style", null, `
        @import url('https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Space+Mono:wght@400;700&display=swap');
        :root { --fd-rule: ${COLORS.rule}; color-scheme: ${darkMode ? 'dark' : 'light'}; }
        /* [2026-12-27] dark text on coloured buttons at night; larger small text */
        ${darkMode ? 'button.text-white:not(:disabled):not([aria-label="Exit immersive view"]) { color: #0C1B1E !important; } .fd-doc a { color: #4FAFAD !important; }' : ''}
        .text-xs { font-size: 0.8125rem !important; }
        body { background: ${COLORS.paper}; }
        @keyframes shake {
          10%, 90% { transform: translateX(-2px); }
          20%, 80% { transform: translateX(3px); }
          30%, 50%, 70% { transform: translateX(-5px); }
          40%, 60% { transform: translateX(5px); }
        }
        .animate-shake { animation: shake 0.4s ease-in-out; }
        @keyframes stampIn {
          0% { opacity: 0; transform: scale(1.5) rotate(10deg); }
          100% { opacity: 1; transform: scale(1) rotate(-4deg); }
        }
        .stamp-el { animation: stampIn 0.45s cubic-bezier(0.34, 1.56, 0.64, 1); }
        .done-bar { transition: transform 0.3s ease, opacity 0.3s ease; }
        @keyframes ringFill {
          from { stroke-dashoffset: var(--ring-from); }
          to { stroke-dashoffset: var(--ring-to); }
        }
        .ring-progress {
          animation: ringFill 0.9s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
          transform: rotate(-90deg);
          transform-origin: 60px 60px;
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-shake, .stamp-el { animation: none !important; }
          .done-bar { transition: none !important; }
          .ring-progress { animation: none !important; stroke-dashoffset: var(--ring-to) !important; }
        }
        .note-markdown { font-family: 'Atkinson Hyperlegible', sans-serif; color: ${COLORS.ink}; line-height: 1.6; }
        .note-markdown h1, .note-markdown h2, .note-markdown h3 {
          font-weight: 700; margin-top: 1.1em; margin-bottom: 0.4em; color: ${COLORS.ink};
        }
        .note-markdown h1 { font-size: 1.3em; }
        .note-markdown h2 { font-size: 1.15em; }
        .note-markdown h3 { font-size: 1.05em; }
        .note-markdown p { margin: 0.6em 0; }
        .note-markdown ul, .note-markdown ol { margin: 0.6em 0; padding-left: 1.4em; }
        .note-markdown li { margin: 0.25em 0; }
        .note-markdown strong { font-weight: 700; }
        .note-markdown em { font-style: italic; }
        .note-markdown blockquote {
          border-left: 3px solid ${COLORS.mustard}; margin: 0.7em 0; padding: 0.3em 0.9em;
          color: ${COLORS.inkFaint}; font-style: italic;
        }
        .note-markdown code {
          font-family: 'Space Mono', monospace; font-size: 0.9em; background: ${COLORS.neutralBg};
          padding: 0.1em 0.35em; border-radius: 4px;
        }
        .note-markdown pre {
          font-family: 'Space Mono', monospace; font-size: 0.85em; background: ${COLORS.neutralBg};
          padding: 0.8em; border-radius: 8px; overflow-x: auto; margin: 0.7em 0;
        }
        .note-markdown pre code { background: none; padding: 0; }
        .note-markdown a { color: ${COLORS.accent}; text-decoration: underline; }
        .note-markdown hr { border: none; border-top: 1px solid ${COLORS.rule}; margin: 1em 0; }
        .note-markdown .note-table-wrap {
          max-width: 100%;
          overflow-x: auto !important;
          -webkit-overflow-scrolling: touch;
          margin: 0.7em 0;
          cursor: grab;
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .note-markdown table {
          min-width: max-content;   /* lets column widths follow real content needs
                                        (up to each cell's max-width) instead of
                                        shrinking to fit the wrapper. Safe here because
                                        the WRAPPER, not the table, owns overflow-x —
                                        the table is free to grow past it and get
                                        scrolled, instead of growing and having nothing
                                        left to scroll (that was the actual bug). */
          border-collapse: collapse;
          font-size: 0.9em;
          table-layout: auto;
        }
        .note-markdown .note-table-wrap::-webkit-scrollbar { height: 6px; }
        .note-markdown .note-table-wrap::-webkit-scrollbar-track { background: transparent; }
        .note-markdown .note-table-wrap::-webkit-scrollbar-thumb { background: transparent; border-radius: 3px; }
        .note-markdown .note-table-wrap.fd-scrolling { scrollbar-width: thin; scrollbar-color: ${COLORS.inkFaint} transparent; }
        .note-markdown .note-table-wrap.fd-scrolling::-webkit-scrollbar-thumb { background: ${COLORS.inkFaint}; }
        .note-markdown .note-table-wrap.fd-dragging { cursor: grabbing; user-select: none; -webkit-user-select: none; }
        .note-markdown th, .note-markdown td {
          border: 1px solid ${COLORS.rule}; padding: 0.35em 0.6em;
          min-width: 60px; max-width: 300px; white-space: normal;
          text-align: left;
          /* Deliberately NO word-break/overflow-wrap: those make the browser treat a
             column's minimum width as a single character, which defeats the auto
             table-layout algorithm's "let it overflow" behavior — every column gets
             crushed to fit the screen instead. Without them, a column's floor is its
             longest whole word, so the table correctly overflows and scrolls once
             columns' natural widths exceed the screen, rather than mid-word wrapping.
             min-width:60px only stops a 1-2 char column collapsing to near-zero — it's
             deliberately small so it never competes with the table's own
             min-width:max-content for space; do not raise this to "fix" narrow
             columns, that reintroduces the uniform-collapse bug (see CONTEXT.md). */
        }
        .note-markdown .katex-inline, .note-markdown .katex { color: ${COLORS.ink}; }
      `),
        sidebarEl,
        sidebarHidden && React.createElement("button", { onClick: toggleSidebar, title: "Show sidebar", "aria-label": "Show sidebar", className: "hidden lg:block fixed top-3 left-3 z-20 p-2 rounded-lg border-2 shadow", style: { backgroundColor: COLORS.card, borderColor: COLORS.rule, color: COLORS.ink } }, React.createElement(PanelLeft, { size: 18 })),
        canvasEl));
}
// ===== COMPONENT: MATH RENDERING (search: COMPONENT MATH RENDERING) =====
// MathText: drop-in replacement for showing raw question/answer/option text.
// Scans for [...] regions and renders them as real LaTeX via KaTeX; everything
// outside brackets is shown as plain text, unchanged. Used everywhere card
// text is displayed — practice questions/options, Flip, Sheet, Edit Zone.
// If KaTeX can't parse an expression (a typo in the LaTeX), it shows the
// broken bit in red instead of crashing — see throwOnError: false below.
function MathText({ text, className, style }) {
    const parts = React.useMemo(() => {
        if (!text)
            return [];
        const regions = findMathRegions(text);
        const out = [];
        let lastIndex = 0;
        let key = 0;
        regions.forEach((r) => {
            if (r.start > lastIndex) {
                out.push({ type: 'text', key: key++, value: text.slice(lastIndex, r.start) });
            }
            const inner = text.slice(r.start + 1, r.end - 1);
            let html;
            try {
                html = katex.renderToString(inner, { throwOnError: false, displayMode: false, output: 'html' });
            }
            catch (e) {
                html = text.slice(r.start, r.end);
            }
            out.push({ type: 'math', key: key++, html });
            lastIndex = r.end;
        });
        if (lastIndex < text.length)
            out.push({ type: 'text', key: key++, value: text.slice(lastIndex) });
        return out;
    }, [text]);
    return (React.createElement("span", { className: className, style: style }, parts.map((p) => p.type === 'math' ? (React.createElement("span", { key: p.key, className: "katex-inline", dangerouslySetInnerHTML: { __html: p.html } })) : (React.createElement(React.Fragment, { key: p.key }, p.value)))));
}
// NoteBody: renders a note's full Markdown+math content (see renderNoteHtml
// above). className/style style the wrapping container; the actual look of
// headings/lists/bold/etc comes from the .note-markdown CSS block injected
// once at the app root (search: SECTION: APP FRAME).
// Every rendered <table> is wrapped in a .note-table-wrap div by renderNoteHtml;
// the WRAPPER (not the table) is the scroll/overflow element, so the table itself
// stays a native <table> free to grow past the wrapper via min-width:max-content.
// Tables get extra JS wiring here (not doable in pure CSS): the scrollbar is
// hidden by default and only fades in while actively scrolling (.fd-scrolling,
// toggled off 700ms after the last scroll event), and click-drag-anywhere
// panning on desktop (mobile already gets native touch panning for free from
// overflow-x:auto). Dragging is skipped entirely when a wrapper doesn't overflow,
// so normal text selection still works on tables that already fit.
function NoteBody({ text, className, style }) {
    const html = React.useMemo(() => renderNoteHtml(text), [text]);
    const containerRef = useRef(null);
    useEffect(() => {
        const container = containerRef.current;
        if (!container)
            return;
        const wraps = Array.from(container.querySelectorAll('.note-table-wrap'));
        const cleanups = [];
        wraps.forEach((wrap) => {
            let isDown = false;
            let startX = 0;
            let startScrollLeft = 0;
            let hideTimer = null;
            const showScrollbar = () => {
                wrap.classList.add('fd-scrolling');
                if (hideTimer)
                    clearTimeout(hideTimer);
                hideTimer = setTimeout(() => wrap.classList.remove('fd-scrolling'), 700);
            };
            const onScroll = () => showScrollbar();
            const onMouseMove = (e) => {
                if (!isDown)
                    return;
                wrap.scrollLeft = startScrollLeft - (e.pageX - startX);
                e.preventDefault();
            };
            const endDrag = () => {
                if (!isDown)
                    return;
                isDown = false;
                wrap.classList.remove('fd-dragging');
            };
            const onMouseDown = (e) => {
                if (wrap.scrollWidth <= wrap.clientWidth)
                    return; // nothing to scroll — leave normal text selection alone
                isDown = true;
                startX = e.pageX;
                startScrollLeft = wrap.scrollLeft;
                wrap.classList.add('fd-dragging');
                e.preventDefault();
            };
            wrap.addEventListener('scroll', onScroll, { passive: true });
            wrap.addEventListener('mousedown', onMouseDown);
            window.addEventListener('mousemove', onMouseMove);
            window.addEventListener('mouseup', endDrag);
            cleanups.push(() => {
                wrap.removeEventListener('scroll', onScroll);
                wrap.removeEventListener('mousedown', onMouseDown);
                window.removeEventListener('mousemove', onMouseMove);
                window.removeEventListener('mouseup', endDrag);
                if (hideTimer)
                    clearTimeout(hideTimer);
            });
        });
        return () => cleanups.forEach((fn) => fn());
    }, [html]);
    return React.createElement("div", { ref: containerRef, className: `note-markdown ${className || ''}`, style: style, dangerouslySetInnerHTML: { __html: html } });
}
// HtmlNoteFrame: renders an imported .html note with real interactivity, sized
// to its OWN content height instead of a fixed box — so the app's page scrolls
// together with the note instead of a nested inner scrollbar. Requires
// allow-same-origin (alongside allow-scripts) so this component can measure
// the iframe's inner document height; a ResizeObserver keeps that height in
// sync live, since interacting with the note (e.g. expanding something) can
// change its height after the initial load.
function HtmlNoteFrame({ html }) {
    const iframeRef = useRef(null);
    const [height, setHeight] = useState(300);
    useEffect(() => {
        const iframe = iframeRef.current;
        if (!iframe)
            return;
        let observer;
        const attach = () => {
            try {
                const doc = iframe.contentWindow.document;
                const measure = () => setHeight(Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight));
                measure();
                observer = new iframe.contentWindow.ResizeObserver(measure);
                observer.observe(doc.body);
            }
            catch (e) {
                // Cross-origin or blocked — fall back to the default height above.
            }
        };
        iframe.addEventListener('load', attach);
        return () => {
            iframe.removeEventListener('load', attach);
            if (observer)
                observer.disconnect();
        };
    }, [html]);
    return (React.createElement("iframe", { ref: iframeRef, title: "note", srcDoc: html, sandbox: "allow-scripts allow-forms allow-same-origin", scrolling: "no", style: { width: '100%', height: height + 'px', border: 'none', display: 'block', backgroundColor: '#fff' } }));
}
function BackHeader({ onBack, title, colors: COLORS }) {
    return (React.createElement("div", { className: "flex items-center gap-2 mb-1" },
        React.createElement("button", { "aria-label": "Back", onClick: onBack, style: { color: COLORS.inkFaint }, className: "p-1" },
            React.createElement(ChevronLeft, { size: 20 })),
        React.createElement("span", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: COLORS.ink }, className: "font-bold" }, title)));
}
// PracticeOrderSelect: the "Practice Order" dropdown — styled like the Notes sort
// dropdown (Deck > Notes). Used in three places: the Deck screen (deck-level,
// auto-saved to Drive via updateDeckPracticeOrder), and the Practice by Difficulty /
// Practice All entry screens (ephemeral raceOrderChoice, never saved — see SECTION:
// FLASHCARDS RACE ENTRY SCREENS). 'random' is the default everywhere it's used.
function PracticeOrderSelect({ colors: COLORS, fontStyle, value, onChange }) {
    return (React.createElement("select", { value: value, onChange: (e) => onChange(e.target.value), style: { ...fontStyle, borderColor: COLORS.rule, backgroundColor: COLORS.card, color: COLORS.ink }, className: "w-full rounded-lg border-2 px-2 py-2 text-xs focus:outline-none focus:ring-2" },
        React.createElement("option", { value: "random" }, "Random Order"),
        React.createElement("option", { value: "new" }, "New Cards First"),
        React.createElement("option", { value: "old" }, "Old Cards First"),
        React.createElement("option", { value: "difficult" }, "Difficult Cards First")));
}
function StampScreen({ tone, title, subtitle, buttonLabel, onContinue, colors: COLORS }) {
    const toneColor = tone === 'green' ? COLORS.green : tone === 'mustard' ? COLORS.mustard : COLORS.accent;
    const toneBg = tone === 'green' ? COLORS.greenBg : tone === 'mustard' ? COLORS.mustardBg : COLORS.neutralBg;
    // tone-matched icon reinforces the postmark's meaning at a glance: mustard (round
    // complete, cards flagged for review) gets a warning triangle, navy (clean cycle/
    // deck-complete) gets a check — same Check/AlertTriangle already imported and used
    // for Drive notice tones (Home screen, Backup screen).
    const ToneIcon = tone === 'mustard' ? AlertTriangle : Check;
    return (React.createElement("div", { className: "flex flex-col items-center justify-center gap-7 py-16" },
        React.createElement("div", { className: "stamp-el rounded-lg px-7 py-6 text-center flex flex-col items-center gap-2 shadow-sm", style: { border: `4px double ${toneColor}`, backgroundColor: toneBg, transform: 'rotate(-4deg)' } },
            React.createElement(ToneIcon, { size: 20, style: { color: toneColor } }),
            React.createElement("div", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: toneColor }, className: "text-xl font-bold tracking-wide" }, title),
            React.createElement("div", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: toneColor }, className: "text-xs mt-1" }, subtitle)),
        React.createElement("button", { onClick: onContinue, style: { backgroundColor: toneColor, fontFamily: "'Atkinson Hyperlegible', sans-serif" }, className: "w-full max-w-xs rounded-xl py-3 text-white font-bold tracking-wide transition-transform duration-200 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-offset-2" }, buttonLabel)));
}
// ===== SECTION: SESSION SUMMARY SCREEN (search: SECTION: SESSION SUMMARY) =====
// Shown in place of the old bare "ALL CLEAR" stamp once phase reaches 'allClear' (the
// session is genuinely done — no cards left flagged for review). Reads sessionPoolIds
// (every card id shown this session) + sessionResults (built in handleOptionClick,
// FUNCTION: ANSWERING AN MCQ) to show, per card, the time from when its question
// appeared to its final correct answer, plus which of the four difficulty tiers
// (Strong/Good/Weak/Incorrect — same tiers as Practice by Difficulty) it landed in.
// A card missing from sessionResults falls back to "Good" with a blank time rather
// than crashing the summary — UNLESS raceMode is true, in which case a missing result
// means the card was never reached before the race ended (time-up or "End Race") and
// it falls back to the 'neverReached' tier ("Never Fought") instead — see startRace's
// comment and endRace above for how a race gets here with cards unanswered.
//
// sessionAffectsProgress (passed straight through from the session that just ended)
// gates the "next reviews rescheduled" claim in the ALL CLEAR banner — only Review Due
// sessions actually reschedule anything; Practice All · MCQ, Practice by Difficulty,
// and Flashcards Race are all read-only, so the banner just states the card count for
// those (raceMode implies sessionAffectsProgress=false, but doesn't change the banner
// further — see startRace).
//
// raceMode swaps the tiers array for the Winners/Potential Winners/Losers/The Dead/
// Never Fought renaming (Strong/Good/Weak/Incorrect/neverReached under the hood —
// same keys, same colors for the first four) but changes nothing else: same sticky
// tile row, same filtering, same per-card layout, same Done button behavior.
//
// Interactivity: tapping a tier tile filters the list below to just that tier (tap
// again to clear); the tier tile row is `position: sticky` (own opaque background,
// pinned to the top of the screen while the list scrolls beneath it) — the ALL CLEAR
// banner is NOT sticky and scrolls away normally so the card list gets full page
// space. Each card row shows the correct answer directly under the question (always
// visible, not a toggle) plus independent hint/solution reveal toggle buttons (if the
// card has those fields) — useful for a card that graduated on the first try and
// therefore never paused on the in-practice solution screen (see FUNCTION: ANSWERING
// AN MCQ) — and, for Flashcards Race, the ONLY place Solution/Explanation is ever
// shown, since a race never pauses for it mid-session. Tier colors (tiles + per-card
// pills): Strong=green, Good=COLORS.incorrect, Weak=mustard, Incorrect=red — this
// mapping is shared with Practice by Difficulty's tiers array (SECTION: DIFFICULTY
// TIERS); the two are kept in sync deliberately, so edit both together if this ever
// changes. neverReached (race-only) uses inkFaint/neutralBg — deliberately muted,
// distinct from the other four.
//
// The Done button lives in a `position: fixed` bar pinned to the bottom of the
// screen (`.done-bar`, left/width measured from the card column) instead of the in-flow
// page — a `useEffect` scroll listener compares each scroll event's window.scrollY
// against the previous one: scrolling down hides the bar, scrolling up (or being
// within 16px of the top) shows it, both via a CSS transform/opacity transition
// (`.done-bar` in the root style block) rather than unmounting, so it's always
// smooth. An `h-24` spacer after the card list reserves room so the fixed bar never
// covers the last card.
//
// Redesigned 2026-07-20: the sticky tier-tile row and the fixed Done bar keep their
// exact positioning/z-index/scroll behavior — only fill/border/type changed, plus a
// thin per-tile progress bar (counts[t.key]/items.length, same track/fill language as
// everywhere else) under each tile's label+count row; tap-to-filter and the dim/active
// opacity toggle are byte-for-byte the same logic as before. Per-card rows gained
// shadow-sm and their Hint/Solution toggle pills gained press feedback (active:scale) —
// the one interactivity addition explicitly in scope here. The ALL CLEAR banner (not
// part of the sticky row, scrolls away normally) got the same tone-icon-in-stamp
// treatment as StampScreen above, for visual consistency between the two.
function SessionSummaryScreen({ colors: COLORS, cards, sessionPoolIds, sessionResults, sessionAffectsProgress, raceMode, onDone }) {
    const [filterTier, setFilterTier] = useState(null);
    const [openHints, setOpenHints] = useState(() => new Set());
    const [openSolutions, setOpenSolutions] = useState(() => new Set());
    const [doneVisible, setDoneVisible] = useState(true);
    useEffect(() => { play('done'); }, []);
    // chromeInsetPx: how many px of the bottom of the true visible viewport are
    // currently covered by the browser's own UI (address bar / bottom toolbar,
    // on-screen nav gestures, etc). `position:fixed; bottom:0` is anchored to the
    // full layout viewport, not the currently-visible one — on browsers/WebViews
    // whose bottom chrome isn't collapsed, the fixed Done bar can end up rendered
    // underneath that chrome instead of above it ("going out of screen" — see
    // CONTEXT.md, fixed 2026-07-23). visualViewport reports the actually-visible
    // area, so we measure the gap and add it as extra bottom offset.
    const [chromeInsetPx, setChromeInsetPx] = useState(0);
    useEffect(() => {
        const vv = window.visualViewport;
        if (!vv)
            return;
        const updateInset = () => {
            setChromeInsetPx(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
        };
        updateInset();
        // Re-measure a couple of frames later too — right at mount the browser's
        // own chrome (address bar collapsing/expanding after the practice→summary
        // transition) can still be mid-animation, so the very first reading can be
        // stale. Cheap and a no-op if nothing's actually changed.
        const raf1 = requestAnimationFrame(() => {
            updateInset();
            requestAnimationFrame(updateInset);
        });
        vv.addEventListener('resize', updateInset);
        vv.addEventListener('scroll', updateInset);
        return () => {
            cancelAnimationFrame(raf1);
            vv.removeEventListener('resize', updateInset);
            vv.removeEventListener('scroll', updateInset);
        };
    }, []);
    // Land at the top regardless of how far the practice screen had been
    // scrolled — otherwise the tile row's natural (non-stuck) position can
    // already be above the fold on first paint, which is one more way some
    // mobile browsers fail to recognize it as stuck until a later scroll event.
    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);
    // stickyRef + the effect below: some mobile browsers/WebViews only
    // establish position:sticky's pinned behavior on the reflow AFTER the one
    // that first inserts the element — on the very first paint it behaves like
    // a normal block and scrolls away. Any later, unrelated style/layout
    // mutation (e.g. tapping a tile, which changes its border/background)
    // forces that reflow as a side effect, which is why it "starts working"
    // only after interacting with it. Reading layout geometry inside a double
    // rAF forces the same reflow deterministically, right on mount.
    const stickyRef = useRef(null);
    useEffect(() => {
        const el = stickyRef.current;
        if (!el)
            return;
        requestAnimationFrame(() => {
            void el.getBoundingClientRect();
            requestAnimationFrame(() => {
                void el.getBoundingClientRect();
            });
        });
    }, []);
    // The fixed Done bar is positioned against the window, so it copies the card
    // column's left/width (the sidebar shifts the column off the window's centre).
    // Re-measured after every render (sidebar show/hide) and on window resize.
    const columnRef = useRef(null);
    const [barBox, setBarBox] = useState(null);
    const measureColumn = () => {
        const el = columnRef.current;
        if (!el)
            return;
        const { left, width } = el.getBoundingClientRect();
        setBarBox((prev) => (prev && prev.left === left && prev.width === width ? prev : { left, width }));
    };
    useEffect(measureColumn);
    useEffect(() => {
        window.addEventListener('resize', measureColumn);
        return () => window.removeEventListener('resize', measureColumn);
    }, []);
    const lastScrollYRef = useRef(0);
    useEffect(() => {
        lastScrollYRef.current = window.scrollY || 0;
        const handleScroll = () => {
            const currentY = window.scrollY || 0;
            const delta = currentY - lastScrollYRef.current;
            const atBottom = currentY + window.innerHeight >= document.documentElement.scrollHeight - 16;
            if (currentY <= 16 || atBottom) {
                setDoneVisible(true); // always show near the very top or bottom
            }
            else if (delta > 4) {
                setDoneVisible(false); // scrolling down -> hide
            }
            else if (delta < -4) {
                setDoneVisible(true); // scrolling up -> show
            }
            lastScrollYRef.current = currentY;
        };
        handleScroll(); // catch the case where the page loads already at/near the bottom
        window.addEventListener('scroll', handleScroll, { passive: true });
        window.addEventListener('resize', handleScroll, { passive: true });
        return () => {
            window.removeEventListener('scroll', handleScroll);
            window.removeEventListener('resize', handleScroll);
        };
    }, []);
    const toggleHint = (id) => setOpenHints((prev) => {
        const next = new Set(prev);
        if (next.has(id))
            next.delete(id);
        else
            next.add(id);
        return next;
    });
    const toggleSolution = (id) => setOpenSolutions((prev) => {
        const next = new Set(prev);
        if (next.has(id))
            next.delete(id);
        else
            next.add(id);
        return next;
    });
    const tiers = raceMode ? [
        { key: 'strong', label: 'Winners', color: COLORS.green, bg: COLORS.greenBg },
        { key: 'good', label: 'Potential Winners', color: COLORS.incorrect, bg: COLORS.incorrectBg },
        { key: 'weak', label: 'Losers', color: COLORS.mustard, bg: COLORS.mustardBg },
        { key: 'incorrect', label: 'The Dead', color: COLORS.red, bg: COLORS.redBg },
        { key: 'neverReached', label: 'Never Fought', color: COLORS.inkFaint, bg: COLORS.neutralBg },
    ] : [
        { key: 'strong', label: 'Strong Cards', color: COLORS.green, bg: COLORS.greenBg },
        { key: 'good', label: 'Good Cards', color: COLORS.incorrect, bg: COLORS.incorrectBg },
        { key: 'weak', label: 'Weak Cards', color: COLORS.mustard, bg: COLORS.mustardBg },
        { key: 'incorrect', label: 'Incorrect Cards', color: COLORS.red, bg: COLORS.redBg },
    ];
    const items = sessionPoolIds.map((id, index) => {
        const card = cards.find((c) => c.id === id);
        const result = sessionResults[id];
        return {
            id,
            index,
            question: card ? card.question : '(card no longer exists)',
            answer: card ? card.correctAnswer : null,
            hint: card ? card.hint : null,
            solution: card ? card.solution : null,
            elapsedSeconds: result ? result.elapsedSeconds : null,
            outcome: result && result.outcome ? result.outcome : (raceMode ? 'neverReached' : 'good'),
        };
    });
    // [Separate card sets — 2026-12-07] Writing Mode has no timing, so when no card in this
    // session has a time the list is headed "Cards" instead of "Time per card".
    const noTimings = !raceMode && items.length > 0 && items.every((it) => it.elapsedSeconds == null);
    const perCardLabel = noTimings ? 'Cards' : 'Time per card';
    const counts = {};
    tiers.forEach((t) => { counts[t.key] = 0; });
    items.forEach((it) => { counts[it.outcome] = (counts[it.outcome] || 0) + 1; });
    const visibleItems = filterTier ? items.filter((it) => it.outcome === filterTier) : items;
    return (React.createElement("div", { ref: columnRef, className: "flex flex-col gap-4 -mb-4" },
        React.createElement("div", { className: "flex flex-col items-center gap-1 pt-2" },
            React.createElement("div", { className: "stamp-el rounded-lg px-7 py-5 text-center flex flex-col items-center gap-1.5 shadow-sm", style: { border: `4px double ${COLORS.green}`, backgroundColor: COLORS.greenBg, transform: 'rotate(-4deg)' } },
                React.createElement(Check, { size: 18, style: { color: COLORS.green } }),
                React.createElement("div", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: COLORS.green }, className: "text-xl font-bold tracking-wide" }, "ALL CLEAR"),
                React.createElement("div", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: COLORS.green }, className: "text-xs mt-1" }, `${items.length} card${items.length !== 1 ? 's' : ''}${sessionAffectsProgress ? ' \u00B7 next reviews rescheduled' : ''}`))),
        React.createElement("div", { ref: stickyRef, className: "sticky top-0 z-10 py-2", style: { backgroundColor: COLORS.paper, transform: 'translateZ(0)', WebkitTransform: 'translateZ(0)', willChange: 'transform' } },
            React.createElement("div", { className: "grid grid-cols-2 gap-2" }, tiers.map((t) => {
                const active = filterTier === t.key;
                const dimmed = !!filterTier && !active;
                const tierPct = items.length ? Math.round((counts[t.key] / items.length) * 100) : 0;
                return (React.createElement("button", { key: t.key, onClick: () => setFilterTier((prev) => (prev === t.key ? null : t.key)), className: "rounded-xl border-2 px-3 py-2 flex flex-col gap-1.5 transition-all duration-200", style: { borderColor: t.color, backgroundColor: t.bg, opacity: dimmed ? 0.4 : 1, boxShadow: active ? `0 0 0 2px ${t.color}` : 'none' } },
                    React.createElement("div", { className: "flex items-center justify-between" },
                        React.createElement("span", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: t.color }, className: "text-xs font-bold" }, t.label),
                        React.createElement("span", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: t.color }, className: "text-sm font-bold" }, counts[t.key])),
                    React.createElement("div", { className: "h-1 rounded-full overflow-hidden", style: { backgroundColor: COLORS.rule } }, React.createElement("div", { className: "h-full rounded-full transition-all duration-300", style: { width: `${tierPct}%`, backgroundColor: t.color } }))));
            }))),
        React.createElement("div", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: COLORS.inkFaint }, className: "text-xs uppercase tracking-widest" }, filterTier ? `${perCardLabel} \u00B7 ${tiers.find((t) => t.key === filterTier).label}` : perCardLabel),
        React.createElement("div", { className: "flex flex-col gap-2" }, visibleItems.map((it) => {
            const tier = tiers.find((t) => t.key === it.outcome) || tiers[1];
            return (React.createElement("div", { key: it.id, className: "rounded-xl border-2 px-4 py-3.5 shadow-sm", style: { borderColor: COLORS.rule, backgroundColor: COLORS.card } },
                React.createElement("div", { className: "flex items-start justify-between gap-2" },
                    React.createElement("div", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: COLORS.ink }, className: "text-sm font-medium flex-1" },
                        React.createElement("span", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: COLORS.ink }, className: "mr-1" },
                            it.index + 1,
                            "."),
                        React.createElement(MathText, { text: it.question })),
                    React.createElement("span", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: COLORS.inkFaint }, className: "text-xs shrink-0" }, it.elapsedSeconds != null ? `${it.elapsedSeconds.toFixed(1)}s` : '\u2014')),
                it.answer ? (React.createElement("div", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: COLORS.green }, className: "text-xs mt-1 pl-4" },
                    React.createElement("span", { className: "font-bold" }, "A: "),
                    React.createElement(MathText, { text: it.answer }))) : null,
                React.createElement("div", { className: "flex items-center gap-1.5 flex-wrap mt-1.5" },
                    React.createElement("span", { style: { fontFamily: "'Atkinson Hyperlegible', sans-serif", color: tier.color, backgroundColor: tier.bg }, className: "inline-block text-xs font-bold px-2 py-0.5 rounded-full" }, tier.label),
                    it.hint ? (React.createElement("button", { key: "hintBtn", onClick: () => toggleHint(it.id), style: { borderColor: COLORS.mustard, color: COLORS.mustard }, className: "inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full border transition-transform duration-150 active:scale-90" },
                        openHints.has(it.id) ? React.createElement(EyeOff, { size: 10 }) : React.createElement(Eye, { size: 10 }),
                        "Hint")) : null,
                    it.solution ? (React.createElement("button", { key: "solutionBtn", onClick: () => toggleSolution(it.id), style: { borderColor: COLORS.solution, color: COLORS.solution }, className: "inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full border transition-transform duration-150 active:scale-90" },
                        openSolutions.has(it.id) ? React.createElement(EyeOff, { size: 10 }) : React.createElement(Eye, { size: 10 }),
                        "Solution")) : null),
                openHints.has(it.id) && it.hint ? (React.createElement("div", { className: "mt-2 rounded-lg border border-dashed px-3 py-2 text-xs", style: { borderColor: COLORS.mustard, backgroundColor: COLORS.mustardBg, color: COLORS.mustardText } },
                    React.createElement(MathText, { text: it.hint }))) : null,
                openSolutions.has(it.id) && it.solution ? (React.createElement("div", { className: "mt-2 rounded-lg border-2 px-3 py-2 text-xs", style: { borderColor: COLORS.solution, backgroundColor: COLORS.solutionBg, color: COLORS.solutionText } },
                    React.createElement(MathText, { text: it.solution }))) : null));
        })),
        React.createElement("div", { className: "h-24", "aria-hidden": "true" }),
        React.createElement("div", { className: "fixed z-20 pointer-events-none", style: { left: barBox ? barBox.left : 0, width: barBox ? barBox.width : '100%', bottom: `${chromeInsetPx}px` } },
            React.createElement("div", { className: "done-bar w-full pointer-events-auto", style: {
                    backgroundColor: COLORS.paper,
                    borderTop: `2px solid ${COLORS.rule}`,
                    boxShadow: '0 -6px 16px -4px rgba(0,0,0,0.12)',
                    transform: doneVisible ? 'translateY(0)' : 'translateY(150%)',
                    opacity: doneVisible ? 1 : 0,
                } },
                React.createElement("div", { className: "w-full pt-3", style: { paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' } },
                    React.createElement("button", { onClick: onDone, style: { backgroundColor: COLORS.green, fontFamily: "'Atkinson Hyperlegible', sans-serif" }, className: "w-full rounded-xl py-3 text-white font-bold tracking-wide flex items-center justify-center gap-2" },
                        React.createElement(Check, { size: 16 }),
                        "Done"))))));
}
