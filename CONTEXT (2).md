# Flashcard Drill — CONTEXT.md

Flashcard app with two **separate** card sets — **Cards MCQ Mode** (tap the
right option) and **Cards Writing Mode** (MCQ phase first, then type the
answer — see "Phases + Learned") — plus spaced
repetition, per-card difficulty tracking, rich-text "notes" mode, optional
Google Drive backup. No build step. Hosted on
**Cloudflare** (a Worker + static assets, deployed from the GitHub repo —
see "Hosting & auth" below); it used to be GitHub Pages-only.

## Files (repo layout)

- **public/index.html** — shell. Tailwind + KaTeX via CDN, import map (React
  18, lucide-react, katex, marked via esm.sh). A plain `<script>` before the
  module script shims `window.storage` with `localStorage` (see
  Persistence).
- **public/FlashcardDrill.compiled.js** (~4,600 lines) — entire app, one
  component, no router (`view` state string picks screen). `grep
  "SECTION:\|FUNCTION:"` for an outline.
- **worker/index.js** — single Worker entry point: the four `/api/auth/*`
  OAuth endpoints, everything else falls through to the static assets.
- **wrangler.toml** — Worker config: `main`, `[assets]` (serves `./public`),
  KV binding `FLASHDRILL_SESSIONS`, var `GOOGLE_CLIENT_ID`.

## Hosting & auth (Cloudflare)

Cloudflare's git integration ("Workers Builds") deploys this repo as a real
Worker (not classic Pages) — so there is no `/functions` folder; routing is
done explicitly in `worker/index.js`. Every push to the GitHub repo
redeploys.

- `GET /api/auth/login` — starts Google OAuth authorization-code flow
  (`access_type=offline` + `prompt=consent` so a refresh token always comes
  back).
- `GET /api/auth/callback` — exchanges the code, stores the refresh token in
  KV (`FLASHDRILL_SESSIONS`) under a random session id set as an HttpOnly
  cookie (400-day max-age).
- `GET /api/auth/token` — mints a fresh Drive access token from the stored
  refresh token. The app calls this instead of talking to Google directly,
  which is what makes "stay signed in" survive any browser closure.
- `POST /api/auth/logout` — revokes the refresh token and deletes the KV
  session.
- Secret `GOOGLE_CLIENT_SECRET` is set in the Cloudflare dashboard (not in
  the repo); `GOOGLE_CLIENT_ID` is in `wrangler.toml`.
- Editing workflow: edit `public/FlashcardDrill.compiled.js` on GitHub (web
  editor, or github.dev via the `.` key for big files) and commit to `main`;
  Cloudflare redeploys automatically. Hard refresh the app afterward
  (Ctrl+Shift+R) to bypass the cached old file. `worker/` and
  `wrangler.toml` only change for auth/hosting work. `CONTEXT.md` is for
  notes only; Cloudflare doesn't use it.
- The old GitHub-Pages-only implicit-flow notes in "Google sign-in
  persistence" below are **historical** — kept for the debugging history,
  but the live sign-in is the Worker flow above. Some code comments still
  say "Pages Functions / `/functions/api/auth/*`"; that now means
  `worker/index.js`.

## Layout: mobile vs desktop (lg: 1024px+)

App Frame (`SECTION: APP FRAME`) renders two layouts off the same `content`,
split by Tailwind `lg:` classes only.

- **Sidebar** (`hidden lg:flex`): brand/Home, Settings nav, New Deck, live
  Decks/Due dashboard, dark mode toggle, Drive status.
- **Mobile header** (`mobileHeaderEl`, `lg:hidden`): brand left; right slot
  is the Settings gear on Home, or the round-number badge during practice
  (mutually exclusive, one slot). Gear is the only mobile entry into
  Settings — no bottom-of-screen Settings button.
- **Canvas**: Home (`isHomeView`) has no width cap/panel framing. Everything
  else gets `stagePanelClass` (same fill as canvas, so screens with their
  own `COLORS.card` elements don't double-box). `stageWideViews` (`deck`,
  `deckChoice`, `notes`, `editZone`, `sheet`, `settings`, `backup`) get
  `lg:max-w-3xl`; rest get `lg:max-w-xl`.
- Visual convention across all screens: thin `readyPct` progress bars under
  stat/count lines, `shadow-sm` + `active:scale-*` tap feedback, 150–300ms
  transitions, tone-matched icon inside `StampScreen`/ALL CLEAR postmarks.
  `BackHeader`/`PracticeOrderSelect` are shared with out-of-scope screens —
  check all call sites before restyling either.
- **Trap**: `node --check` has missed a real paren-mismatch here before.
  `cp file.js file.mjs && node --check file.mjs` (module mode) catches more.
- **Trap**: a flex item needs `min-w-0` to shrink below its content's
  intrinsic width, or it forces horizontal scroll (hit this on Home's stat
  chips). Pattern: `flex-wrap` on the row, `shrink-0 whitespace-nowrap` on
  each chip, `min-w-0` on the sibling text column.

## Data model

- **Deck**: `{ id, name, category, createdAt, strongOffsetSec?, goodOffsetSec?, practiceOrder? }`.
  Offsets edited in Settings → Edit Zone. `practiceOrder`
  (`new|old|difficult|random`, default `random`), auto-saved to Drive.
- **Card**: `{ id, deckId, mode?, phase?, question, correctAnswer, distractors: [3], hint?, solution?, createdAt, updatedAt?, sr: { level, due }, difficulty }`.
  `phase` (`'mcq'|'writing'|'learned'`; see "Phases + Learned"); **read it with `cardPhase(card)`** — a Writing card with no `phase`
  (saved before 2026-12-22, `distractors: []`) counts as `'writing'`. `sr.level` indexes `LEVEL_DAYS`; MCQ cards may have `phase:'learned'`.
  `mode` is `'mcq'` or `'writing'`; **absent = `'mcq'`** (every card saved
  before 2026-12-07), so there is no migration. **Always read it with
  `cardMode(card)`, never `card.mode` directly.** `difficulty`:
  `strong|good|weak|incorrect`. Authored as `$question`/`@answer` text — MCQ:
  first `@` correct, next three distractors, optional 5th = hint; Writing:
  same 4–5 `@` format as MCQ since 2026-12-22 — the 3 wrong options are
  mandatory (see "Card syntax").
  `#` lines join into optional `solution` (shown to the user as the
  "explanation" in Writing). Parsed by `parseCards(text, mode)`, inverse
  `cardToRawText()` (works for both modes). `updatedAt` (may be absent on
  cards saved before this field existed) exists solely for Drive merge
  conflict resolution — see Persistence.
- **Note**: `{ id, deckId, title, body, contentType: 'rich'|'markdown'|'html', bgColor?, createdAt, modifiedAt, updatedAt? }`
  — plain documents, no spaced repetition (see "Notes"). Old notes may still carry an unused `sr` field.
- **Settings**: `{ cycleSize }`. Practice order is per-deck; Race has its own
  ephemeral picker.

## Cards MCQ Mode vs Cards Writing Mode (two separate card sets)

Deck Choice (the screen after tapping a deck) has three tiles: **Cards MCQ
Mode** (renamed from "Cards" on 2026-12-07), **Notes**, **Cards Writing
Mode**. The two card tiles each count only their own set. **MCQ cards and
Writing cards never mix** — they are used for different purposes, so nothing
is ever copied or shared between the two sets. Both live in the same `cards`
array / same per-deck Drive `cards.json`, told apart only by `cardMode(card)`.

**How the app knows which set it is in:** `writeMode` state (false = MCQ,
true = Writing). Set by the Deck Choice tiles and by the Home → Import type
chooser; reset to `false` by an effect whenever `view === 'home'`; a second
effect clears `parsedPreview` whenever it flips. `activeCardMode`
(`'mcq'|'writing'`) is derived from it. Every deck-level card list (Deck,
Practice All, Practice by Difficulty, Sheet, Flip, Import) filters with
`cardMode(c) === activeCardMode`. The Practice screen decides MCQ-vs-typing
from the **card itself** — `isTypingCard(card)` (card mode + phase; the local
variable in the screen is still called `isWritingCard`) — not from `writeMode`.

**Where each set is counted/used (2026-12-07):**
- Home ring, hero text, **Review All Due · MCQ**, sidebar "Due" =
  **MCQ only** (`totalDue`). Writing has its own `totalWritingDue`, shown as a
  "N writing due" chip. Writing cards are reviewed only inside a deck.
- Home per-deck tile: pill + progress bar cover the whole deck (both sets);
  the icon line shows MCQ (Layers) and Writing (Pencil) counts separately.
- **Edit Zone**: deck rows show "N MCQ cards · M Writing cards"; the card list
  shows MCQ first, then Writing, with a small WRITING badge. Editing a card
  re-parses it with **its own** mode (MCQ needs 4–5 `@`, Writing needs 1–2);
  a card can't change mode.
- **Think Time** (Edit Zone brain icon, deck or category) resets **MCQ cards
  only** (`cardMode === 'mcq'`). Writing-Mode cards are left alone, including ones
  in their MCQ phase — resetting `sr`/`difficulty` would wipe their phase progress.
- **Import → Replace** only removes the deck's cards of the **same mode**.
  `commitImport` takes the mode from the parsed cards themselves.
- **Drive merge** (`mergeBackups`) identity is `mode + question text`, so an
  MCQ card and a Writing card with the same question stay two cards. Backup
  files needed no change (the `mode` field just rides along).
- Session summary heading says "Cards" instead of "Time per card" when no card
  in the session has a time (i.e. Writing).

**Writing answer** (`handleWriteSubmit`, `writingEl`): 3 tries, no timing/review rounds; scheduling
as below. Solution pause if >1 try. `normalizeAnswer` ignores case, extra spaces, one trailing
punctuation; spelling exact. No Race on main Writing deck.

**History:** the Writing Mode feature itself was added first (state,
`handleWriteSubmit`, `writingEl`, third Deck Choice tile — but it reused the
MCQ cards). 2026-12-07 then split the card sets, renamed the MCQ tile, gave
Writing its own import format, and fixed Practice All still *showing* a
(dead) Race button in Writing Mode. The same history is written at the top of
`FlashcardDrill.compiled.js` (search `CHANGE LOG — CARDS MODES`).

**Traps (don't reintroduce):**
- Don't filter cards with a bare `c.deckId === id` on any card screen — it
  mixes the two sets. Add `&& cardMode(c) === activeCardMode` (or a fixed mode).
- Don't read `card.mode` directly — old cards have none.
- Don't put Writing cards into `beginSession` from Home (MCQ-only) — an MCQ
  session expects `distractors`.
- `importMode` ('add'/'replace') is not reset between imports — check the radio
  before tapping the import button.

**Testing tip (2026-12-22 phases were verified this way):** pure functions can be run in a Node `vm`
by slicing the source between `FUNCTIONS: MATH BRACKET PROTECTION` and the end of the pure
scheduling functions; the UI flow by bundling and clicking through in jsdom. When counting MCQ option
buttons, select `button` containing `span.w-7` — a plain "starts with A–D" match also hits the
"Check" button. `node --check` alone is not enough. Bundle the file with
`esbuild` (react/react-dom external), mount `FlashcardDrillApp` in `jsdom`
with a `window.storage` shim over `localStorage`, seed old-style cards, and
click through. Note the hidden desktop sidebar's buttons are in the DOM —
find "Back" buttons outside `aside`.

## Phases + Learned (2026-12-22)

- Writing cards: `mcq` → `writing` → `learned`. MCQ cards: (no phase) → `learned`.
- Same rules (`scheduleCard` → `scheduleNextLevel`). Correct (any tier) at top level leaves phase.
  Writing `mcq`: top L5 (15d, `MCQ_PHASE_TOP`; +2 capped) → `writing` L1 due today.
  `writing` / MCQ cards: top L7 (60d) → `learned`.
- Outcome: MCQ options = time tier; typing = try 1/2/3/fail → strong/good/weak/incorrect.
- Miss applies once per session (also in review rounds).
- Learned: `due=LEARNED_DUE` (never due); Think Time skips them.
- UI: Deck → **Learned Cards** (`view:'learned'`, both modes): MCQ, Writing (Writing Mode only),
  Race, Flip, Sheet; all read-only. Learned cards also stay in deck-wide Flip/Sheet/Practice All.
- `forceMcq` = options for typing cards (learned MCQ, Race). Typing = `!forceMcq && isTypingCard(card)`.
  MCQ/Race skip cards without 3 distractors.
- Old data: no migration. Levels >7 clamp to 7. Writing card without `phase` = `writing`.

## Persistence

`window.storage.{get,set,delete,list}(key, shared)` — matches Claude.ai's
artifact storage API, shimmed in `index.html` with a `localStorage` backend,
keyed `flashdrill_storage:{priv|shared}:{key}`. Always called with
`shared=false`. **Trap**: every call site swallows storage errors, so if the
shim `<script>` is ever removed, the app still *appears* to work for that
session but nothing survives a reload (shipped broken like this once already).

Keys: `flashdrill:v2:{decks,cards,notes,settings}`, `flashdrill:v2:fontSize`,
`flashdrill:v2:darkMode`, `flashdrill:v2:backupMeta`, `flashdrill:v2:driveTokenCache`.
`backupMeta` also carries `deckSync` — per-deck `{cardsModifiedTime,
notesModifiedTime}` — mirrored into `deckSyncMetaRef` on load; see "Fixed
2026-07-23c" below.

Manual sign-out (`handleGoogleSignOut`, `FUNCTIONS: GOOGLE DRIVE CONNECTION`)
wipes *all* of the above via `window.storage.list('', false)` + delete-each
(not a hardcoded key list, so future keys get wiped too). Runs one last
silent `driveBackupNow(true, {full:true})` first, then `revoke()`s the
token. Never deletes the Drive-side backup files, so a later sign-in can
restore from them. Sets `driveSignedOutByUser: true` before the wipe as a
fallback in case the wipe itself only partly succeeds.

Google Drive backup (OAuth, `GOOGLE_CLIENT_ID` near file top) writes to the
app-data folder as **one small file per deck** rather than one blob:
`decks.json`, `settings.json`, and per deck `deck-{id}-cards.json` +
`deck-{id}-notes.json` (notes file only created if that deck has notes).
`triggerAutoBackup`/`driveBackupNow` take a `scope` describing exactly which
files a change touched (`{decks:true}`, `{cards:true,deckId}`,
`{notes:true,deckId}`, or `{full:true}` for every file) — see "Fixed
2026-07-23c" below for why. `mergeBackups` matches decks by `category+name`;
on a duplicate card (same **mode + question**) or note title, `mergeByRecency` keeps whichever
side's `updatedAt` (falls back to `modifiedAt`, then `createdAt`) is more
recent — not "Drive always wins." `updatedAt` is stamped on every real card
change (level/difficulty change in practice, think-time resets, manual
edits, import) and every real note change (manual edit, import);
it's separate from notes' pre-existing `modifiedAt`, which still only
tracks content edits (drives the "Modified Recently First" sort and is left
). The old single `flashdrill-backup.json` is kept around
purely as a one-time migration source (see below) and dormant safety net —
nothing writes to it anymore.

**`syncAfterSignIn`** (`FUNCTION: RESTORE ON SIGN-IN`) decides automatic vs.
ask-first at sign-in by deck-set comparison (`deckKey`, not content):
- No local decks yet → silent full restore from Drive (fetches every deck's
  `cards.json`/`notes.json`).
- Local decks exist, and at most one side has a deck (`category+name`) the
  other lacks → merge automatically (`mergeBackups` + push the result back
  to Drive as a `{full:true}` backup), no prompt. Covers identical deck sets
  and either side having pure additions the other doesn't conflict with. A
  deck's `cards.json`/`notes.json` is only re-fetched here if Drive's
  `modifiedTime` for that file is newer than what `deckSyncMetaRef` recorded
  last time (or the deck's never been seen) — decks unchanged since the last
  sync are skipped entirely.
- Both sides have a deck the other lacks (a genuine two-way conflict, since
  picking either side alone drops something real) → show the Keep & Merge /
  Rewrite prompt (`signInSyncPrompt`) instead of touching anything
  automatically. Every Drive deck's cards/notes are prefetched before
  showing the prompt so picking either button needs no further round trip.

Deleting a whole deck deliberately skips auto-backup (same as every other
deletion — see `FUNCTIONS: EDIT ZONE`), so that deck's own Drive files would
otherwise never get cleaned up once storage is sharded per deck.
`cleanupOrphanedDeckFiles` handles this as part of sign-in reconciliation
(auto-merge, and both Keep & Merge / Rewrite) instead: compares the file
listing against the surviving deck set and deletes any `deck-*-cards.json`/
`deck-*-notes.json` left over for a deck that's gone.

## Google sign-in persistence (Drive backup) — HISTORICAL (pre-Cloudflare)

The notes below describe the old GIS implicit-flow setup (~1hr token, no
refresh token, no backend). Superseded by the Worker auth-code flow — see
"Hosting & auth (Cloudflare)". Kept for debugging history only.

- `tryReuseCachedDriveToken()` — reuses `driveTokenCache` (`{token,expiresAt}`)
  if unexpired. No Google call — the only layer that's genuinely silent.
- `attemptSilentSignIn()` (`FUNCTION: STAY SIGNED IN`) — `prompt:'none'` +
  optional `login_hint:googleEmail`. Runs when the cache is stale. No-ops
  only on `driveSignedOutByUser`.
- `FUNCTION: BACKGROUND TOKEN REFRESH` — 45-min interval re-running
  `attemptSilentSignIn()` while signed in.
- `driveBackupNow`'s `attemptUpload` — one silent retry before surfacing a
  "Drive backup failed" notice.
- `FUNCTION: ONLINE RECONNECT SIGN-IN` — retries sign-in immediately on the
  browser's `online` event, so a mid-session offline stretch doesn't have to
  wait for the 45-min interval.

`googleEmail` is only a `login_hint`, not a sign-in requirement — captured
via `captureGoogleEmailIfMissing(token)` after any successful token, so one
failed capture self-heals instead of permanently blocking silent reauth.
Same field also gates the manual button's consent prompt (`googleEmail` ?
skip full consent : show it), so a repeat manual sign-in is just an account
picker.

**Confirmed by testing (2026-07-22): silent reauth does not survive a >1hr
browser closure, full stop.** Google's callback is simply never invoked —
no token, no error. FedCM (`use_fedcm_for_prompt:true`, still set) made no
difference. Matches Google's own guidance that a token past expiry needs a
real click. "Continue with Google" reappearing after a long closure is
expected, not a bug — no further client-side fix exists. True invisible
sign-in across any closure needs a backend (auth-code flow, real refresh
token) — scoped but not built.

**Fixed 2026-07-23: double sign-in prompt + unnecessary "One moment please"
flash for logged-out/first-time loads.** Both traced to the same root cause:
the mount effect fires `attemptSilentSignIn()` automatically, in the
background, any time the cached token is stale — including for a browser
that has never signed in at all, where `prompt:'none'` is guaranteed to
fail but still visibly calls into Google first (that's Google's own UI in
the "One moment please" card, not the app's). If the user tapped "Continue
with Google" while that background call was still in flight, both calls hit
the *same* `tokenClientRef` token client, which only has one mutable
`.callback` slot — the second call silently clobbered the first's callback,
and Google ran the OAuth flow twice, showing the account picker/consent
screen back-to-back.
- Added `hasSignedInBefore` (persisted in `backupMeta`, separate from
  `googleEmail` on purpose — see the note above it — so it can't be broken
  by a single failed userinfo fetch). Set `true` only on a real explicit
  sign-in success; `attemptSilentSignIn` now no-ops immediately unless it's
  `true`, skipping the pointless Google round-trip (and its visible flash)
  for anyone who's never actually signed in. Returning users with a stale
  cache still get the brief silent check, same as before — this only skips
  it when there's provably nothing to reuse.
- Added `pendingSilentSignInRef`: `attemptSilentSignIn` publishes its
  in-flight promise there; `requestDriveToken` (for a non-silent call)
  awaits it first instead of firing a second `requestAccessToken()` on the
  same client. If the silent attempt already succeeded, the explicit call
  resolves immediately with that token — no second prompt at all.

**Fixed 2026-07-23b: double sign-in prompt, remaining case.** The above only
made explicit calls wait on a silent one — not the reverse. A silent check
starting *second* (mount racing a fast manual tap, or the 45-min refresh /
online-reconnect firing while the user is mid-tap) still fired its own
`requestAccessToken()` and clobbered the explicit call's `.callback`, so
Google reran the OAuth flow — account picker/consent shown twice even though
the user already completed it once. Moved the mutex into `requestDriveToken`
itself as `pendingTokenRequestRef`, checked/published by *every* caller
(silent or explicit) before touching the client — whichever call arrives
first wins, the other awaits and reuses its result. `attemptSilentSignIn` no
longer needs its own ref; the shared mutex dedupes it too. Also: since
confirmed silent-reauth can drop the callback entirely and hang forever (see
above), only the silent path is now wrapped in an 8s timeout so a hung
silent check can't wedge a real explicit tap behind it indefinitely.

**Fixed 2026-07-24: double sign-in on reconnect, unnecessary "One moment
please" on every reopen with an expired token, and Log Out sometimes
hanging on Google's screen instead of completing.** Three separate bugs,
same neighborhood:
- **Double sign-in / consent shown twice.** `syncAfterSignIn`'s auto-merge
  branch calls `driveBackupNow(...)` synchronously, in the same tick as
  `handleGoogleSignIn`'s own `setDriveAccessToken(token)` a few lines
  above it — before React has re-rendered. `driveBackupNow` read the
  token from `driveAccessToken` state, which in that closure was still
  the *pre-sign-in* value (often null), so it thought there was nothing
  to use and fired a second, non-silent `requestDriveToken()` — popping
  the account picker/consent screen again right after the user had just
  finished it. `driveBackupNow` now takes an optional `overrideToken`
  param; `syncAfterSignIn` passes the just-obtained `token` through
  explicitly instead of trusting state to have caught up.
- **"One moment please" flashing on every reopen with a dead token.**
  Confirmed 2026-07-22 (see above) that `prompt:'none'` hangs with no
  callback ever firing once the browser's been closed long enough — but
  the mount effect fired `attemptSilentSignIn()` unconditionally whenever
  the cached token was expired, regardless of how long it had been dead.
  Added `SILENT_REAUTH_SKIP_AFTER_MS`: `tryReuseCachedDriveToken` now
  reports how stale a dead token is, and both the mount effect and the
  online-reconnect effect skip the automatic silent attempt entirely once
  that exceeds the threshold — straight to "Continue with Google" instead
  of a doomed round trip. A token only briefly stale (background refresh
  just hasn't ticked yet) still gets the quick silent try, same as before.
- **Log Out sometimes not completing.** `requestDriveToken`'s shared mutex
  only time-boxed the *owning* caller's own 8s wait — it never canceled
  the underlying `client.requestAccessToken()` call itself, which (per
  the same confirmed hang above) can sit forever with the client's one
  `.callback` slot still claimed. A second caller that joined the mutex
  mid-flight — e.g. `handleGoogleSignOut`'s last-chance backup, retrying
  after its own token turned out expired — awaited that same dangling
  promise directly and could hang indefinitely, leaving Log Out stuck
  looking like Google's own screen. Joining callers now race the same
  8s timeout too, so they fall through to their own attempt instead of
  hanging. `handleGoogleSignOut` also now wraps its whole pre-sign-out
  backup in a 10s `Promise.race` and resets its busy state in a
  `finally`, so sign-out's local wipe always runs on a bounded clock
  regardless of what Drive does.
- Also added: Log Out (both entry points — Settings and Backup & Restore's
  "Sign out" link) now asks for confirmation first and shows a spinner +
  "Logging out…" while `handleGoogleSignOut` runs, via new `confirmSignOut`
  / `signOutBusy` state.

**Fixed 2026-07-23c: unbounded Drive backup growth.** Every auto-backup —
one card's difficulty changing, one note's rating, exiting a practice
session — re-uploaded the *entire* dataset (every deck's cards and notes,
plus decks/settings) as a single `flashdrill-backup.json`, no matter how
small the actual change. Cost and payload size grew with total data, not
with what changed, and every write raced every other write over the same
one file. Rearchitected storage into one file per deck (`decks.json`,
`settings.json`, `deck-{id}-cards.json`, `deck-{id}-notes.json` — see
"Google Drive backup" above); `driveBackupNow`/`triggerAutoBackup` now take
a `scope` naming exactly which files a change touched, so a card edit
rewrites only that one deck's `cards.json`. First sign-in after this change
migrates the old single file into the new layout automatically
(`migrateLegacyDriveBackupIfNeeded`) and leaves the original in place as a
safety net. `driveFileIdCacheRef` caches filename→id for the session (one
`files.list` at sign-in instead of a lookup before every single write) and
`deckSyncMetaRef` records each file's last-seen `modifiedTime` so a sign-in
merge only re-fetches a deck's files when Drive's copy actually changed.

**Fixed 2026-07-24b: decks created in two concurrent sessions could silently
disappear.** `decks.json` is the one Drive file that's a shared manifest
rather than sharded per deck — every other file (`cards.json`/`notes.json`)
is scoped to one deck, so two sessions editing different decks never
collide, but any `scope.decks`/`scope.full` write of `decks.json` was a
blind overwrite of Drive's copy with just that browser's own local `decks`
state. Confirmed by testing: create deck A in one browser, deck B in
another, sign both out — whichever session's write landed last on Drive won
outright, and the other session's deck vanished from the manifest even
though nothing was ever deleted. `buildMergedDecksForUpload` now runs before
every `decks.json` upload: fetch Drive's current copy, keep local's version
of any deck id both sides have (this session's edit is the freshest thing
known about it), and union in any deck id Drive has that this session
doesn't — so a deck created independently elsewhere is preserved instead of
dropped. Falls back to local-only on a fetch failure so the write still
goes through. This does mean a plain local-only overwrite can no longer be
the mechanism that lands a deletion on Drive (a deleted deck would just get
merged back in from Drive's copy), so `deleteDeck`/`deleteCategory` now
also record the deck id(s) into `deletedDeckIdsRef` (persisted in
`backupMeta.deletedDeckIds`, same pattern as `deckSync`) — `decks.json`
writes exclude any Drive-side deck id in that tombstone list, and prune a
tombstone once it's confirmed gone from Drive's own copy. Deletion still
only reaches Drive on the next auto/full backup from the session that
deleted it (unchanged from before — see "Deleting a whole deck" above);
what's fixed is that this no longer requires the local write to be blind.

## Spaced repetition (cards, both sets)

Cards only. `LEVEL_DAYS=[1,2,4,7,15,30,60]`.
`scheduleNextLevel`, `HIGH_LEVEL_DAYS=60`:

| Outcome | L1–6 | L7 |
|---|---|---|
| incorrect | −1 (min 1) | same |
| weak | same | leaves phase |
| good | +1 | leaves phase |
| strong | +2 if new level <60d, else +1 | leaves phase |

Only Review Due saves. Retries after a miss don't reschedule.

## Difficulty tagging (cards)

(MCQ cards, and Writing-Mode cards while in their MCQ phase, are tagged by time.
Writing/Learned cards are tagged by *which try* was right, not by time — see
"Cards MCQ Mode vs Cards Writing Mode". The *schedule* of a Writing-Mode card never
uses the time tag — see "Phases + Learned".)

`classifyDifficulty(card, elapsedSeconds, deck)` times a correct answer
against a reading-time budget (`0.4s/word`) → `strong|good|weak`. Only
applies if answered correctly without ever being missed this session; a miss
immediately persists `difficulty:'incorrect'` + the `incorrect` level rule (see Spaced repetition). Untagged
defaults to "Good" in Practice by Difficulty's 4 tiles.

## Backup timing

`practiceDirtyRef` tracks "answered something this session";
`flushPracticeBackupIfNeeded()` fires the Drive upload only on exiting
practice, never per-answer, scoped to just the practiced deck's
`cards.json` (practice is always confined to one open deck — `selectedDeckId`).
Settings' Back Up Now does a `{full:true}` backup of every file on demand.
Only set inside `sessionAffectsProgress` branches, so Flashcards Race never
triggers a backup.

Options-regeneration effect reads `cardsRef.current` (not a `cards` dep) so a
local miss-persist isn't treated as "new question" (would reshuffle
options/reset timer mid-retry).

## Practice session mechanics (MCQ)

(Writing Mode reuses the same session/cycle machinery but answers on the
card itself — see "Cards MCQ Mode vs Cards Writing Mode". It never creates a
`missedSet`, so no review rounds.)

- Session = `sessionPoolIds`, split into **cycles** of `cycleSize`
  (`startRound`→`chunkArray`), explicit `order` param falling back to
  `sessionOrder` state (set once per session).
- First-attempt miss → `missedSet` (round) + `sessionEverMissed` (session).
  Non-empty `missedSet` after a round starts a **review round**
  (`startReviewRound`); repeats until clean (`allClear`).
- **Review Due**, **Flip Through**, **View as Sheet** live on the Deck screen
  using the deck's `practiceOrder`. **Practice All·MCQ**/**Practice by
  Difficulty** (read-only) live under **Flashcards Race**.

## Flashcards Race

Read-only, fully ephemeral — nothing writes to storage/Drive, order dropdown
resets to `random` every visit. Entry: Deck screen → Normal Practice
(ordinary `beginSession`) or Race (`goToRaceSetup`→`raceSetup`→`startRace`).
Engine: one pass through the pool, no cycle chunking/reshuffle, real-time
countdown, one attempt per card (no retries, no review rounds). Ends on
timeout, "End Race", or pool exhausted. `SessionSummaryScreen`'s `raceMode`
prop relabels tiers (Winners/Potential Winners/Losers/The Dead) and adds a
**Never Fought** tile for cards with no `sessionResults` entry.

## Card syntax / solution reveal / session summary

**MCQ** (Import into Cards MCQ Mode):
```
$question
@answer
@wrong_option
@wrong_option
@wrong_option
@hint          (optional)
#solution      (optional, independent of hint; multiple # lines join)
```
`parseCards(text)` / `parseCards(text,'mcq')` requires exactly 4 or 5 `@`
lines; `#` lines don't count.

**Writing** (Import into Cards Writing Mode — CHANGED 2026-12-22; before that it was
`$` + 1–2 `@` with no wrong options):
```
$question
@answer
@wrong_option   (required)
@wrong_option   (required)
@wrong_option   (required)
@hint           (optional)
#explanation    (optional; multiple # lines join)
```
**Distractors are mandatory.** `parseCards(text,'writing')` requires exactly 4 or 5 `@`
lines, a non-empty answer and 3 non-blank wrong options. The old 1–2 `@` format now
gives a "needs 4 or 5 … Writing cards need wrong options" error. Cards are saved with
`mode:'writing'`, `phase:'mcq'`, `distractors:[3]`, `sr` level 1 due today (`commitImport`).
The only place 1–2 `@` still parses is the Edit Zone for an *old* Writing card that has no
wrong options (`parseCards(text,'writing',{allowLegacyNoOptions:true})`). The Import screen
shows the matching help text and placeholder (`SAMPLE_TEXT` vs `SAMPLE_WRITING_TEXT`).

A card with a `solution`, answered correctly after being missed earlier this
session, pauses on a solution screen instead of auto-advancing; a clean
first-try correct always auto-advances. Never happens in a Race.

`sessionResults` (`{elapsedSeconds, outcome}` per card) builds on every
correct answer, and in a race every wrong answer too. Tier colors are shared
with Practice by Difficulty's tile picker (`SECTION: DIFFICULTY TIERS`) —
**keep both `tiers` arrays in sync**: Strong=green, Good=`COLORS.incorrect`,
Weak=mustard, Incorrect=red (`incorrect`/`incorrectBg` token name is a stale
holdover — it colors Good now).

**Layout**: tier tile row is `position: sticky` — app frame's outer panel
must have no `overflow` set or sticky breaks. Done button is
`position:fixed` (`.done-bar`), hides on scroll-down. `h-24` spacer after the
list keeps it off the last card.

**Fixed 2026-07-23: Done button rendering off-screen on mobile.**
`position:fixed;bottom:0` is anchored to the layout viewport, not whatever
part of it the browser currently has visible — on browsers/WebViews that
don't collapse their own bottom chrome (address bar, tab strip, etc), the
Done bar was rendering underneath that chrome instead of above it, off the
bottom of the visible screen. Fixed by tracking `window.visualViewport`
(`resize`/`scroll`) and adding the measured gap between `window.innerHeight`
and the visible viewport as an inline `bottom` offset (`chromeInsetPx`),
overriding the `bottom-0` class whenever chrome is intruding. No-op (0px)
whenever the browser's chrome isn't covering anything, so normal
Chrome/Safari behavior is unchanged.

**Fixed 2026-07-23b: tier tile row not sticky until first interaction (Done
button pushed off-screen as a side effect).** No `overflow` was set on any
mobile-width ancestor — a genuine mobile-browser quirk instead: some
browsers/WebViews only establish `position:sticky`'s pinned behavior on the
reflow *after* the one that first inserts the element, so on first paint it
behaves like a normal block and scrolls away; any later unrelated
style/layout mutation (e.g. tapping a tile, which restyles its
border/background) forces that reflow as a side effect, which is why it
"started working" only after interacting with it. Three changes: (1) the
sticky element no longer doubles as the grid container — grid now lives on
an inner wrapper, since sticky+grid on one box is a known trigger for this
bug class in some engines; (2) `transform:translateZ(0)` +
`willChange:'transform'` on the sticky wrapper forces its own compositing
layer, the standard fix for this bug; (3) a mount effect reads
`getBoundingClientRect()` inside a double `requestAnimationFrame` to force
the missing reflow deterministically instead of leaving it to chance. Also
resets `window.scrollTo(0,0)` on mount (the tile row's un-stuck natural
position could already be above the fold if the practice screen had been
scrolled) and re-measures `chromeInsetPx` a couple of frames after mount
(the browser's own chrome can still be mid-animation on the very first
reading right after the practice→summary transition).

## Editing

Settings → Edit Zone: Categories → Decks → Cards CRUD (both card sets, see
above), plus a separate Notes list. Deletions skip auto-backup; most other edits trigger
`triggerAutoBackup` if signed in.

Settings screen has a **Log Out** button at the bottom, below Danger Zone —
calls `handleGoogleSignOut`, disabled when `!googleSignedIn`. Same
destructive local wipe as the Backup & Restore screen's "Sign out" link
(see Persistence) — just a second entry point, not a separate login system
(the app has none of its own).

## Import flow

Cards import (`view:'import'`) and Notes import (`view:'noteImport'`) are
reached either from Home's **Import** button (via `importChoice` type
chooser first: **Cards MCQ Mode / Cards Writing Mode / Notes** →
Write/Upload or Paste/Upload — picking a Cards option sets `writeMode`, which
decides which card set the cards are saved into; the text format is the same for both
since 2026-12-22, but Writing cards are saved with `phase:'mcq'`) or per-deck
**Import More** (cards) or **From File** (notes); Notes **Add Note** skips import and opens the editor. `importOrigin`
(`'home'|'deck'`) tracks which path was taken so Back returns correctly.
Nothing is saved on any chooser screen. `createDeck()` lands on `deckChoice`
(Cards/Notes picker).

## Cards/Notes identity colors

`COLORS.cardsAccent`/`cardsAccentBg` (blue) and `COLORS.notesAccent`/
`notesAccentBg` (violet) — used on Deck Choice tiles, Home's per-deck
card/note count line, and the Import type chooser. Both card sets (MCQ and
Writing) share the blue accent; Writing is told apart by the Pencil icon. **Keep all three call
sites in sync** if the palette changes.

## Color palette — WCAG AA

`accent`/`mustardText` used instead of `mustard` for text/fill (`mustard`
fails AA as text/fill). MCQ answer-badge letters are always `ink` (border
carries right/wrong via red/green). Dark-mode `accent`/`solution`/
`incorrect`/`cardsAccent` are muted, hue-matched repaints — not literal hex
like `card`/`ink`/`mustard`/`red`/`green`, which still are.

## Notes Markdown table rendering

`renderNoteHtml` wraps every rendered `<table>` in
`<div class="note-table-wrap">` (regex on marked's bare `<table>` output).
**The wrapper owns scroll**: `max-width:100%`, `overflow-x:auto!important`,
`.fd-scrolling`/`.fd-dragging` classes. `.note-markdown table` itself only
has `min-width:max-content` + `table-layout:auto` — no `display:block`, no
`overflow-x`. `th`/`td`: `min-width:60px`, `max-width:300px`,
`text-align:left`, no `word-break`/`overflow-wrap`. `NoteBody`'s scroll/drag
effect queries `.note-table-wrap`, not `table`.

**Traps (don't reintroduce)**:
- `min-width:max-content` + `overflow-x:auto` on the *same* element breaks
  scrolling — must be two elements: wrapper scrolls, table grows past it.
- Uniform `min-width` on every `th`/`td` looks reasonable but is wrong —
  once floors exceed the container, every column collapses to that floor
  regardless of content. Use small per-cell `min-width` (60px) + `max-width`
  cap + table-level `min-width:max-content` instead.
- No `word-break`/`overflow-wrap` on `th`/`td` is deliberate — either one
  crushes every column to fit the screen instead of letting the table scroll.
- No `text-align` on `th`/`td` → browser default centers headers.

## Notes (changed 2026-12-26)

No spaced repetition, due counts or ratings for notes; this overrides any older text.

- Editor: `public/NoteEditor.js` (contentEditable + `document.execCommand`, no new library). Deploy it with the compiled file.
- Deck > Notes > **Add Note** creates an `Untitled note` in that deck only (`addNote`).
- Autosave after 500ms (`saveNote`); Drive backup once, when the editor closes.
- Markdown notes are read-only until **Edit** converts them to `rich` (math becomes plain source). HTML notes stay read-only.
- Not built: comments, tables, find/replace, collaboration, version history.
- Tested only in jsdom with `execCommand` stubbed (add, type, back, save). Formatting, shortcuts, print and Drive sync are untested.
