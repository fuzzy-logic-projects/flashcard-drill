# Flashcard Drill — CONTEXT

React flashcards (MCQ + Writing) with spaced repetition, plain rich-text Notes and optional Google Drive backup. No build step. Cloudflare Worker + static assets; every GitHub push redeploys. Hard refresh after deploy (Ctrl+Shift+R).

## Files
- `public/index.html`: Tailwind/KaTeX CDN, import map (esm.sh), `window.storage` → localStorage shim (never remove: storage errors are swallowed).
- `public/FlashcardDrill.compiled.js`: the app, one component, `view` string picks the screen. `grep "SECTION:\|FUNCTION:"` for outline.
- `public/day.js`: study day (device local time, chosen start hour, default 4), `progress()` (today's done/total), `blend()`, `DayStart` setting.
- `public/NoteEditor.js`: note editor; also exports `ImmersiveView` (full-screen read-only overlay) and holds the colour `PALETTE` (Google Docs grid).
- `worker/index.js`: `/api/auth/{login,callback,token,logout}`; refresh token in KV `FLASHDRILL_SESSIONS` (HttpOnly session cookie). Secret `GOOGLE_CLIENT_SECRET` in dashboard; `GOOGLE_CLIENT_ID` in `wrangler.toml`.

## Data
- Deck: `{id,name,category,createdAt,strongOffsetSec?,goodOffsetSec?,practiceOrder?}`; order `new|old|difficult|random` (default).
- Card: `{id,deckId,mode?,phase?,question,correctAnswer,distractors[3],hint?,solution?,distractorSolutions?,createdAt,updatedAt?,sr:{level,due},difficulty,reviewedDay?,missedDay?}`; difficulty `strong|good|weak|incorrect`.
- Note: `{id,deckId,title,body,contentType:'rich'|'markdown'|'html',bgColor?,createdAt,modifiedAt,updatedAt?}`. Old `sr` unused.
- Settings: `{cycleSize}`; Drive `settings.json` adds `dayStart:{h,at}` (newest `at` wins; read Drive before writing).
- Keys: `flashdrill:v2:{decks,cards,notes,settings,fontSize,darkMode,sidebarHidden,backupMeta,driveTokenCache}`; day start in `flashdrill_day_start`.

## Cards
- MCQ and Writing are separate sets that never mix. Read with `cardMode(card)` (absent = `mcq`) and `cardPhase(card)` (old Writing card without phase = `writing`). `writeMode` picks the set; filter every deck list by mode.
- Home due/Review All = MCQ only; Writing is reviewed inside a deck.
- Ring ("x/y Reviewed"), heading total and bars show today only (MCQ + Writing + Long); done = no longer due. "Review All Due" stays MCQ only.
- Wrong MCQ picks stay marked; keys 1-4 answer.
- Phases: Writing `mcq→writing→learned`; MCQ `→learned` (`due=LEARNED_DUE`).
- Levels: `LEVEL_DAYS=[1,2,4,7,15,30,60]`; over 7 clamps. incorrect −1 (not at top), weak same, good +1, strong +2 if new level <60d else +1. Non-miss at top leaves phase. Writing `mcq` phase tops at L5.
- Only Review Due saves progress; a miss applies once per session. Race, Practice All, by Difficulty, Flip, Sheet, Learned are read-only.
- MCQ tier: answer time vs 0.4s/word. Writing: try 1/2/3/fail = strong/good/weak/incorrect; ignores case, extra spaces, one trailing punctuation.
- Sessions split into `cycleSize` cycles; misses are flagged and reviewed once after the last cycle (see Flagged review).
- Think Time resets MCQ cards only, skips learned.
- Import syntax (both modes): `$question`, `@answer`, three `@wrong`, optional `@hint`, `#` lines: 0, 1 (answer → `solution`) or 4 (+ one per wrong option, in order → `distractorSolutions[3]`); an unprefixed line continues the `#` above. A picked wrong option shows its explanation (not in Race). Long cards unchanged. Replace affects same mode only.

## Stats and bulk delete (2026-12-28)
- `public/stats.js`: `logReview` writes `card.log={day:[reviews,misses]}` (90 days, Review Due only, syncs with the card); `Stats` is the per-deck, per-mode dashboard.
- `public/history.js`: one row per Review Due answer. Queue in `flashdrill_history_queue` until uploaded to Drive `history-{device}-{YYYY-MM}.json`; Break it down and CSV read Drive + queue. Delete buttons never remove history.
- `public/manage.js`: Settings `DeleteSets` removes a deck's Notes, Writing or Long cards. No auto-backup, no tombstones (an older Drive copy can restore them).

## Sounds (2026-12-28)
- `public/sound.js`: `play('correct'|'wrong'|'done')`, Web Audio, no files. Played on MCQ pick, Writing check, session summary, Long marking finished.
- Settings: per effect on/off, volume (0-200%), and choice. Right: Slow float (default), Harp flick, Soft dream harp. Wrong: Buzz. Finished: Sparkle shower (default), Level up, Grand ta-da.
- Stored in `flashdrill_sound` (per device, not synced).

## Flip Through (2026-12-29)
- `public/FlipCard.js`: centred 3D flip card; tap flips both ways. Front: question, Show hint, Show options (shuffled once, only if the card has wrong options). Back: answer, Show explanation (`solution`). Buttons must `stopPropagation`.

## Learn Latest Cards (2026-12-29)
- MCQ and Writing imports get `latest:true` and `sr.due=LEARNED_DUE`. Every study list, sheet, race and Think Time reset must skip `latest`.
- `public/LearnLatest.js` (`view==='learn'`, `LearnSession`): each phase covers ALL cards before the next. (1) judge each option with explanations; (2) FlipCard; (3) typing, asked once, optional.
- Phases 1 and 2 lock for 0.4s/word of the question (min 2s). The lock is invisible: never show a countdown.
- All cards lose `latest` together at the end of the session (`sr=defaultSr()`, due today); leaving early restarts from phase 1. No history or level changes.

## Flagged review (2026-12-31)
- Replaces the quiz-style review rounds: `phase==='flagged'` renders `LearnSession` on the flagged cards (judge options, flip, optional typing), then the session summary.
- Applies to every session that flags cards (Review Due MCQ/Writing, Practice All, Difficulty, Learned). Not Race or Long.
- No scheduling, history or result changes (the miss was already recorded). Cards without wrong options skip phase 1.

## Gemini (`public/gemini.js`)
- Long cards: `mode:'long'`, `distractors:[]`; `$q @answer [@hint] #explanation`. Own screen (`view==='long'`): answers all cycles (`cycleSize`), marks everything at the end, no review rounds; has Sheet, Flip, By Difficulty (5 tiers).
- Marking: Decisions API `gemini-decision-1`, 0-4 score ×25. ≥95 Strong +2, ≥75 Good +1, ≥50 Weak 0, >10 Poor −1, else Incorrect −1. Good/Strong at L7 → learned. Only Review Due saves.
- Notes: `gemini-3.6-flash`. `NoteAI`: Study With AI chat, Ask AI (edits in place, one-step undo), Ask AI on selected text (rich notes only). Card-to-note button creates a new note.
- API key: localStorage `flashdrill_gemini_key` (+ `_at`), synced to its own Drive file `gemini-key.json` (newest wins; on sign-in, Save, opening Settings, sign-out). Never in settings or downloaded backups; removed locally on sign-out.

## Notes
- No spaced repetition. **Add Note** creates in the open deck; **From File** imports `.md/.html`.
- Editor uses contentEditable + `execCommand`; autosave 500ms; Drive backup on close.
- Markdown is read-only until **Edit** converts it (math becomes source); HTML stays read-only (sandboxed iframe).
- **Immersive view** (all note types): only the note, no edits; exit with ✕ or Esc. Rich notes show a snapshot of the editor, which is `inert` behind it. Markdown/HTML use `immersive` state in the app. Checkboxes can't be toggled; links open in a new tab.
- Text, highlight and page colours use a preset swatch popover plus a Custom picker.
- Missing: comments, tables, find/replace, collaboration, version history.

## Drive backup
- Files: `decks.json`, `settings.json`, `deck-{id}-cards.json`, `deck-{id}-notes.json`; upload only the changed `scope`. Practice uploads on exit.
- Merge: decks by category+name; cards by mode+question; rich notes by id, other notes by title; newest `updatedAt` wins.
- `decks.json`: merge with Drive before writing; `deletedDeckIds` tombstones deletions. Deletions don't auto-backup.
- Live sync (2027-01-01, `public/sync.js`): runs 2s after a change, on focus/leave/reconnect and every 30s. Merges by id (newest wins); deletions are tombstones in `sync-deleted.json`; per-device state in `flashdrill:v2:sync`. Remote changes apply only on list screens, never mid-practice or while editing. Scoped `driveBackupNow` uploads are no-ops (except settings).
- Sign-in: auto restore/merge; asks only when both sides have unique decks. Sign-out backs up, then wipes local data.
- All token requests go through `requestDriveToken` (shared mutex, timeout); pass a fresh token explicitly, not from state.

## UI and traps
- Theme: Peacock (teal), Atkinson Hyperlegible, bold outline (CSS in `index.html`). Sidebar uses `navBg`/`navInk`; text on accent uses `onAccent`. A white note page is shown in the card colour.
- Users are night owls: soft dark palette, dark text on coloured buttons; follows device theme until chosen.
- Desktop `lg:` sidebar (can be hidden; floating button brings it back), mobile header. Wide views: `noteRead,deck,deckChoice,notes,editZone,sheet,settings,backup`.
- Keep difficulty `tiers` arrays in sync (Good uses `COLORS.incorrect`); keep Cards (blue)/Notes (violet) accents consistent.
- Keep WCAG AA contrast.
- Session summary Done bar is `fixed` but takes left/width from the card column (`columnRef`); don't centre it on the window.
- Flex shrinking needs `min-w-0`. No `overflow` on app outer panel (breaks sticky).
- Note tables: `.note-table-wrap` scrolls, table is `min-width:max-content`; no word-break on cells.
- Replacing a `view` branch: stop at the next `else if`.

## Testing
`node --check` (as `.mjs`) is not enough: run ESLint `no-undef`, bundle with esbuild, click every screen in jsdom with seeded cards. Untested: Race, editor formatting/shortcuts/print, Drive sync.

## Read aloud (2026-12-30)
- `public/speak.js`: `Speak({text,color})` speaker button and `VoiceSetting` (Settings). Used on practice (MCQ/Writing), Sheet, FlipCard, Learn Latest and Long cards. Reads the visible side only.
- Gemini `gemini-3.8-flash-tts` with the saved API key; free tier is reported at about 100 requests/day. Clips cached per voice+text in IndexedDB `flashdrill_tts` (per device, no size cap yet).
- Settings "Read with": AI voice (default) or Device voice (never calls Gemini).
- In AI mode, no key, error or limit: falls back to `speechSynthesis`, with the reason shown under the button.
- 8 voices, speed, backup voice stored in `flashdrill_voice` (not synced). LaTeX is only roughly converted to words.
- Never put `Speak` inside another `<button>`.
- Speaker sits top right (parent is `relative`). It reads what is visible: question, shown hint, options as "Option A: …", shown explanation (`say`, `lettered`).

## Android app
- WebView shell (separate source zip) that loads the live site, so web deploys reach it with no rebuild. Native changes need a new APK signed with the same key.
- `public/native.js`: inside the app only, provides `speechSynthesis` (native TTS) and saves blob downloads. Bridge: `window.AndroidApp` (daily reminder control is in `speak.js`).
- Sign-in runs in the browser: `/api/auth/login?app=<sha256>` → `flashcarddrill://auth` → `/api/auth/handoff`.
