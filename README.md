# Smart Task Maker (STM)

> Plan smarter. Work better. Achieve more.

An AI-powered personal productivity workspace: tasks, notes, documents, calendar, focus tracking and a backend-mediated AI assistant — one private workspace per user.

**Status:** All 13 parts complete — the full-stack productivity workspace, core product fixes, the UI/UX redesign, and an original brand identity with a single-family typography system and an intent-aware Assistant — plus a hardening pass adding honest AI provider status, live-only grammar/summary styles, art-directed local background artwork and a built-in avatar gallery, with genuine screenshots. See [Roadmap](#roadmap).

---

## Stack

| Layer | Choice |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS v4, shadcn/ui conventions, Lucide React, TanStack Query, React Router, React Hook Form, date-fns, Recharts |
| Backend | Node.js, Express 5, Mongoose, Zod, JWT (httpOnly cookie), bcryptjs, Helmet, express-rate-limit |
| Database | MongoDB |
| Editor / charts | TipTap, Recharts, react-markdown, Turndown |
| Testing | Vitest, React Testing Library, Supertest |

## Requirements

- Node.js 20+ (developed on Node 26)
- MongoDB 7+ running locally at `mongodb://127.0.0.1:27017`
  - Windows: `winget install --exact MongoDB.Server`, or the MSI from mongodb.com/try/download/community
  - Verify: `Get-Service MongoDB` (Windows) / `mongosh --eval "db.runCommand({ping:1})"`

## Install

```bash
npm install
```

Installs both workspaces (`client/`, `server/`) with one lockfile.

## Environment

```bash
cp server/.env.example server/.env
```

Then set `JWT_SECRET` to at least 32 random characters:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

| Variable | Purpose |
|---|---|
| `NODE_ENV` | `development` \| `test` \| `production` |
| `PORT` | API port, default `4000` |
| `MONGODB_URI` | App database |
| `MONGODB_URI_TEST` | Database used by the test suite (wiped between runs) |
| `JWT_SECRET` | Signing key, minimum 32 chars; server refuses to boot otherwise |
| `JWT_EXPIRES_IN` | Session lifetime, default `7d` |
| `AI_PROVIDER` | `stub` (default, deterministic, no key) or `openai-compatible` |
| `AI_BASE_URL` / `AI_MODEL` | OpenAI-style endpoint base URL and model name, e.g. `https://api.openai.com/v1`, `gpt-4o-mini` (or local Ollama `http://127.0.0.1:11434/v1`, `qwen2.5:3b`) |
| `AI_API_KEY` | Server-side provider key; never exposed to the browser. Required for `openai-compatible` (use any non-empty placeholder such as `ollama-local` for a local Ollama server) |
| `AI_REASONING_EFFORT` | Optional: `none` \| `low` \| `medium` \| `high`. Set `none` on endpoints that support it (e.g. Ollama thinking models) to skip reasoning tokens; leave unset for OpenAI `gpt-4o-mini` |
| `AI_TIMEOUT_MS` / `AI_MAX_OUTPUT_TOKENS` | Per-call hard timeout (default 20000) and output token cap (default 800) |
| `AI_RATE_LIMIT_MAX` / `AI_RATE_LIMIT_WINDOW_MS` / `AI_DAILY_LIMIT` | Per-user assistant limits: 20 requests / 60 s window, 200 per UTC day |

The client needs no secrets. Vite proxies `/api` to the API, so the browser sees a single origin. Without `AI_PROVIDER=openai-compatible` and `AI_API_KEY`, the server runs in **demo mode** with the built-in `stub` provider; the Assistant header calls `GET /api/ai/status` and says plainly whether it is in demo, unconfigured or live mode. Changing `.env` requires an API restart. For a local, key-free live provider: pull a model with Ollama (`ollama pull qwen2.5:3b`), set `AI_PROVIDER=openai-compatible`, `AI_BASE_URL=http://127.0.0.1:11434/v1`, `AI_API_KEY=ollama-local`, `AI_MODEL=qwen2.5:3b`, `AI_REASONING_EFFORT=none` and `AI_TIMEOUT_MS=120000` (CPU generation can take 25-50 s; raise the cap if needed), then restart the API while Ollama is running.

## Run

```bash
npm run dev
```

| Service | URL |
|---|---|
| Web | http://localhost:5173 |
| API | http://localhost:4000 |
| Health check | http://localhost:4000/api/health |

The topbar shows a live **API connected / API offline** badge driven by that endpoint, so a broken proxy or dead backend is visible immediately.

## Scripts

| Command | Effect |
|---|---|
| `npm run dev` | API + web together |
| `npm run dev:server` | API only (`node --watch`) |
| `npm run dev:client` | Web only |
| `npm run build` | Production build of the web app |
| `npm test` | Backend then frontend test suites |
| `npm test -w server` | Backend only |
| `npm test -w client` | Frontend only |

## Structure

```
server/src/
  config/        env.js (Zod-validated), db.js
  middleware/    auth, validate, error, notFound
  models/        Mongoose schemas
  validation/    Zod request schemas
  services/      business logic (incl. services/ai/: intent classifier, feature catalog, scoped context tools, prompts, providers, validated outputs)
  controllers/   HTTP adapters
  routes/        routers
  utils/         ApiError, dates, text
  app.js         Express app (no listen)
  index.js       boot + graceful shutdown

client/src/
  components/    ui/ (shadcn style), layout/, common/, task/, ai/, calendar/, productivity/, feature components
  hooks/         useHealth, useTheme, useTasks, useStats, useNotes, useDocuments, useAi, useProductivity, useAutosave, useDebounce
  lib/           api client, query client, navigation, ai config, tasks/productivity helpers, utils
  pages/         route components (incl. Assistant.jsx, Calendar.jsx, Productivity.jsx)
  App.jsx        route table
```

## Authentication

| Endpoint | Notes |
|---|---|
| `POST /api/auth/register` | 201, starts a session; duplicate email → 409 |
| `POST /api/auth/login` | Same message for unknown email and wrong password |
| `POST /api/auth/logout` | 204, clears the cookie |
| `GET /api/auth/me` | Current user from the signed cookie only |
| `PATCH /api/auth/profile` | Name, timezone (valid IANA name), avatar gallery id (`orbit`…`sky`, or `null` for initials); identity fields rejected |
| `PATCH /api/auth/password` | Requires the current password |

- **Timezones** are validated as IANA names (`Asia/Kolkata`, `UTC`); unknown names and raw offsets such as `+05:00` are rejected with 400 at register/profile and at the stats endpoints.
- The JWT lives in an **httpOnly, SameSite=Lax** cookie (`stm_token`, 7 days). No token is reachable from JavaScript.
- **CSRF:** a readable `stm_csrf` cookie plus an `x-csrf-token` header on every non-GET request. The API client sends it automatically.
- **Rate limit:** 10 login/register attempts per IP per 15 minutes (`AUTH_RATE_LIMIT_MAX` overrides it).
- The authenticated user is always resolved from the cookie; `req.body.userId` and `_id` are ignored or rejected.

## Dashboard

The dashboard shows only numbers derived from your own tasks: due today, overdue, next 7 days, total completed, plus a 7-day completion trend. Archived tasks are excluded everywhere.

| Endpoint | Notes |
|---|---|
| `GET /api/stats/summary` | Counters and a gap-filled completion trend. Query: `from`, `to` (ISO instants), `tz` (IANA name, default UTC), `days` (1–30, default 7). |

- The **client** decides what "today" means and sends the window plus its own timezone, so the counters match the user's clock, not the server's.
- The trend always ends on the last day of the window, even on a day with no completions.
- The notification bell uses the same task endpoints (`overdue` and `due-later-today` windows), so it never invents alerts.

## Notes

Three columns: filters on the left, the list in the middle, the editor on the right. Every change autosaves 800 ms after you stop typing; leaving the page flushes anything still pending.

| Endpoint | Notes |
|---|---|
| `GET /api/notes` | Query: `q` (title, content, tags), `folderId` (`none` = unfiled), `tag`, `archived`, `limit`. Pinned first, then newest edit. |
| `POST /api/notes` | `title`, `content`, `folderId`, `tags`, `pinned`. Tags are lowercased and de-duplicated (max 10). |
| `GET/PATCH/DELETE /api/notes/:id` | Full note operations. Unknown fields are dropped. |
| `PATCH /api/notes/:id/archive` | `{ archived: boolean }` |
| `GET /api/notes/tags` | Distinct tags on your non-archived notes. |
| `GET/POST /api/folders` | List (alphabetical) and create. Duplicate names are rejected case-insensitively (409). |
| `PATCH/DELETE /api/folders/:id` | Rename and delete. Deleting a folder never deletes notes — they move to Unfiled. |

- Note content is stored as markdown and rendered through `react-markdown`; raw HTML in a note is escaped, not executed.
- A folder id in a note's body must belong to the same user, otherwise the request is a 404.
- Tag normalisation happens twice on purpose: in Zod at the API and in the editor's comparison value, so autosave never sees a "change" it already saved.

## Documents

Same three-column workspace as notes, with a TipTap rich-text editor in place of the markdown box. Notes and documents share folders, so one sidebar component drives both.

| Endpoint | Notes |
|---|---|
| `GET /api/documents` | Query: `q` (title + visible text), `folderId` (`none` = unfiled), `archived`, `limit`. Newest edit first. |
| `POST /api/documents` | `title`, `contentHtml`, `folderId`. Blank fields default to empty. |
| `GET/PATCH/DELETE /api/documents/:id` | Full document operations. `PATCH` rejects an empty body and unknown keys (400). |
| `PATCH /api/documents/:id/archive` | `{ archived: boolean }` |
| `PATCH/DELETE /api/folders/:id` | Deleting a folder detaches its notes **and** documents — both survive in Unfiled. |

- Content is stored as TipTap HTML (`contentHtml`) for lossless round-trips. The server derives a plain-text `contentText` on every create/update and searches only that plus the title, so markup names like `strong` or `h2` never match.
- The editor toolbar covers bold, italic, underline, strikethrough, H1–H3, bullet and numbered lists, quote, code block, divider, undo and redo.
- New documents can start blank or from a template (meeting notes, project brief, weekly plan). Template HTML is posted as the initial content; nothing template-specific is stored.
- Autosave reuses the notes pattern (`useAutosave`, 800 ms, flush on leave) with an editor-owned server baseline. An empty TipTap editor reports `<p></p>`; that is normalised to `''` so opening a blank document does not trigger a save.
- Word count is computed live in the editor from the visible text, and shown on each list card. Nothing is stored.
- **Markdown export** converts the current draft to Markdown with Turndown (title as leading `#` heading) and downloads `<title>.md`.
- **PDF export** writes a sanitized, print-styled copy of the current draft into a new window and opens the browser's print dialog (choose "Save as PDF"). Scripts, event handlers, embedded frames and `javascript:` links are stripped before writing; a blocked pop-up shows a toast instead.

## AI Assistant

`/assistant` is a four-mode assistant backed only by the server. Every reply is stored in a conversation you can reopen or delete. Ask mode classifies the request on the server before choosing context, so it answers the actual question instead of dumping a workspace snapshot.

| Mode | Actions | Returns |
|---|---|---|
| **Ask** | Ask | Intent-routed Markdown answer: STM feature docs, only the scoped own workspace data needed, or general knowledge; create-task/note/document requests return proposals |
| **Write** | Note, Document, Grammar, Summarize | Note/document drafts as proposals; grammar correction and summaries as separate text results with selectable styles (4 grammar styles, 5 summary styles) and Copy / Replace original / Show original / Clear actions |
| **Plan** | Extract tasks, Break down, Schedule | Task proposals from a message, subtask proposals for a task, or a 09:00–18:00 suggested schedule |
| **Workspace** | Search, Notes → tasks | Up to 5 own matches per type (task, note, document), or task proposals from actionable lines in notes |

**Ask intent handling** (`services/ai/intent.js`, deterministic, server-side, before any context load):

| Intent | Examples | Context supplied |
|---|---|---|
| Feature question | `What is Smart Task Maker?`, `What is the Productivity section?`, `How do avatars work?`, `How does Settings work?` | One matching entry from the server-owned catalog of the 15 implemented features (`services/ai/features.js`) — no workspace query, so it works on an empty workspace |
| Workspace question | `How many open tasks do I have?`, `Which tasks are due tomorrow?`, `Find my Java notes.`, `Summarize my notes.` | Only the matching scope: task counts, open/due-today/due-tomorrow/overdue/completed tasks, note/document search, or the latest 5 owned notes for a notes summary (`loadWorkspaceAnswer`), always filtered by the signed-in user |
| General knowledge | `What is React?`, `Explain Python`, `What is Productivity?` (as a concept) | No workspace data at all |
| Writing request | `Correct my grammar: i has a apple`, `Summarize this paragraph: …`, `Make this message professional`, `Rewrite this in simple English: …` | The supplied text only; with text it routes to grammar/summarize with the chosen style, without text it asks for the text |
| Action request | `Create a task for tomorrow.`, `Remind me to call Sam.`, `Create a note…`, `Create a document…` | Routes through the existing task/note/document proposal flows; nothing is saved until confirmation |
| Unsupported action | `Mark my rent task as completed.`, `Delete…`, `Move…`, `Rename…` | Honest limitation reply plus where to do it in STM; never claims a change |
| Ambiguous | Unclear or open-ended input | One short clarification question |

The same intent-scoped input goes to both the stub and OpenAI-compatible providers, so Ask answers the same way whichever provider is configured. Feature answers use only catalog text and never invent charts or statistics. The stub provider gives deterministic answers; the `openai-compatible` provider uses the intent-specific system prompt (`services/ai/prompts.js`).

| Endpoint | Notes |
|---|---|
| `GET /api/ai/status` | Safe provider status for the signed-in user: `provider`, `mode` (`demo`/`unconfigured`/`live`), `live`, `model`, `missing`, `message`, `setup`; never exposes the key or base URL. The Assistant header labels demo mode, missing configuration or live mode. |
| `POST /api/ai/chat` | Strict body `{ mode, action, message?, variant?, conversationId?, noteId?, taskId?, noteIds?, dayFrom?, dayTo?, date? }`; rate-limited per user. |
| `GET /api/ai/conversations` | Your last 50 conversations, newest first. |
| `GET/DELETE /api/ai/conversations/:id` | Full thread (messages, results, proposals, usage) or delete it. |
| `POST /api/ai/conversations/:id/proposals/:proposalId/apply` | Marks a confirmed proposal applied (idempotent). |

**Grammar and summary styles:**

| Action | Styles (`variant`) | Output |
|---|---|---|
| Grammar | `basic` **Basic Correction** (default), `professional` **Professional**, `natural` **Natural**, `simple` **Simple English** | Corrected text only, stored as `result { kind: 'text', label: 'Corrected text', text, original, variant }`; shown separately, copyable, original viewable, placeable back into the composer |
| Summarize | `short` **Short Summary** (default, 2–3 sentences), `detailed` **Detailed Summary**, `bullets` **Bullet Summary**, `simple` **Simple Summary**, `academic` **Academic Summary** | Summary text only, stored as `result { kind: 'text', label: 'Summary', text, original, variant }`; no outside facts added; empty input or an empty note is rejected with 400 |

- **Grammar and summarization are live-only.** With the default `stub` provider, or `openai-compatible` without a key, these two actions return `503 AI_NOT_CONFIGURED` with setup guidance instead of a fabricated or unchanged reply. If a live provider returns the input unchanged, grammar returns `502 AI_UNCHANGED`. The other demo actions — intent routing, task/note/document proposals, Ask feature/workspace answers and the Ask notes summary — still work with the stub.
- **Nothing changes without confirmation.** The assistant only answers or returns *proposals* (`create_tasks`, `add_subtasks`, `create_note`, `create_document`). The client shows a confirm dialog, then applies them through the normal CRUD endpoints (`POST /api/tasks`, `/tasks/:id/subtasks`, `/notes`, `/documents`), so ordinary validation and ownership checks run. Applying is sequential, not transactional: if an item fails partway, earlier items stay created and the proposal remains unapplied.
- **Scoped tools, not database access.** The model sees only server-prepared context filtered by the signed-in user. Ask feature and general questions send no workspace records at all; workspace questions send just the classified scope (open tasks, note/document titles and excerpts, counts). The other modes use their own narrow lookups (workspace search, selected notes, day-window tasks). A foreign `conversationId`, `noteId`, `taskId` or `noteIds` entry returns 404. Nothing from another user appears in responses.
- **Provider boundary.** `services/ai/provider.js` wraps one interface: `stub` (default, deterministic, no key) or `openai-compatible` (OpenAI, OpenRouter, Groq, local Ollama... via `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, and optional `AI_REASONING_EFFORT`). The provider is asked for JSON; every output is validated with Zod before anything is stored. Bad output → `502 AI_INVALID_OUTPUT`; provider error → `502 AI_UNAVAILABLE`; upstream HTTP error → `502 AI_PROVIDER_ERROR` with safe guidance (401/403 → check `AI_API_KEY`, 404 → check `AI_BASE_URL`/`AI_MODEL`, 429 → rate-limited, other → HTTP status, never the upstream body or key); timeout → `504 AI_TIMEOUT`; missing key on `openai-compatible` → `503 AI_NOT_CONFIGURED`. The key stays on the server. `GET /api/ai/status` reports `demo`, `unconfigured` or `live` without any credential, and the Assistant banner states which one is active; the thread's **Demo provider** badge stays for stub replies. Grammar correction and summarization are live-only: demo or keyless providers get `503 AI_NOT_CONFIGURED`, never fabricated output.
- **Conversations** keep the last 100 messages; the last 10 messages (1500 chars each) are sent back as history. The title is taken from the first message (≤60 chars). Cumulative token usage is recorded per conversation. AI-generated document HTML is sanitized on the server and stripped again in the preview card.
- **Limits** (per user, in-memory): 20 requests per 60 s window and 200 per UTC day by default; 429 responses include `Retry-After`. Counts reset on restart and are per process.
- **Stub limitations (Demo provider):** deterministic rules, not a language model. Deadline extraction understands `today`, `tonight` (20:00), `tomorrow`, `next week`, `in N days/weeks`, ISO dates and weekday names, resolved to 17:00 local in your profile timezone (unless noted); priority comes from words like `urgent`/`asap`/`high`/`important`/`low`/`someday`. Arbitrary clock times ("at 3pm") are ignored. Feature answers come verbatim from the STM feature catalog; workspace answers are templated from the scoped data; general knowledge answers come from a small deterministic built-in set, so anything outside it gets an honest "I can only answer general questions in demo mode" reply. `notes_to_tasks` scans `- [ ]` checkboxes, `todo:`/`task:` lines and imperative-verb sentences (max 20, de-duplicated), skipping `[x]` items, headings and narrative. Schedule blocks are 45–60 minutes between 09:00 and 18:00 with 15-minute gaps and a 12:00–13:00 lunch skip, urgent/high first. Note and document drafts are generic templates. Replies are labelled **Demo provider** in the thread. Use `AI_PROVIDER=openai-compatible` for open-ended general answers. Grammar correction and summarization are live-only and return `503 AI_NOT_CONFIGURED` from the stub.
- **Live-only writing:** grammar correction and summarization are never answered by the stub. Both send mode-specific instructions from `services/ai/prompts.js` (4 grammar modes, 5 summary modes) to the configured `openai-compatible` provider as the plain text (no "Operation" framing that small models echo), validate the JSON result and reject unchanged grammar output (`502 AI_UNCHANGED`). Verified live against a local Ollama `qwen2.5:3b` provider for all 4 grammar and 5 summary styles; a remote OpenAI-compatible provider behaves the same way, and the path is also covered by mocked-provider tests.
- **Ask limitations:** supported actions from Ask are creating tasks, notes and documents as proposals. Changing the status of an existing task, moving, renaming, archiving or deleting existing items is not supported from chat and gets an honest reply. Workspace answers list at most 15 items (with a total count where relevant); task window questions use your profile timezone.

## Calendar

`/calendar` shows your task deadlines in the browser's local time. Three views share one toolbar: **Day**, **Week** (Monday–Sunday) and **Month** (a Monday-first grid, up to 3 tasks per day plus a "+N more" link). Clicking a task opens the usual details/edit dialogs; **New task** opens the task form. A reminders panel lists the next 7 days of open tasks.

| Endpoint | Notes |
|---|---|
| `GET /api/tasks?dueFrom&dueTo&sort=dueDate&dir=asc&limit=200` | Every calendar view reuses the task list endpoint with the visible window as ISO instants; no separate calendar API. |

- Day view is the standard task list for that day, so empty/loading/error states and task actions behave the same everywhere.
- The reminders panel uses `status=pending,in_progress`, `dueFrom=now`, `dueTo=now+7 days`, `limit=10`, sorted by due date.
- Month-view days outside the current month are dimmed but still clickable; clicking a day switches to Day view for that date.

## Productivity

`/productivity` combines a focus timer, a habit tracker and a weekly report, all computed from your own data.

| Endpoint | Notes |
|---|---|
| `GET /api/habits?from&to` | Habits sorted by creation with their check-in dates (optionally filtered to a local-date range). |
| `POST /api/habits` | `{ name }` (trimmed, 1–80 chars). Duplicate names per user are rejected case-insensitively (409). |
| `DELETE /api/habits/:id` | Deletes the habit and cascades its check-in logs (204). |
| `PATCH /api/habits/:id/checkins` | `{ date: "YYYY-MM-DD", done: boolean }`; idempotent upsert/delete. |
| `POST /api/focus/sessions` | `{ minutes: 1–180 integer }`; logs a completed session with `endedAt = now` (201). |
| `GET /api/stats/report?from&to&tz` | `from`/`to` local dates (`YYYY-MM-DD`, required), inclusive span ≤ 32 days, `tz` IANA name. Returns `{ from, to, tz, totals, days[] }`, one gap-filled bucket per local day with `tasksCompleted`, `tasksCreated`, `focusMinutes`, `focusSessions`, `habitsChecked`. |

- **Focus timer:** presets 15/25/45/60 minutes, Start/Pause/Resume/Reset. State persists in `localStorage` (`stm_focus_timer`) so a reload keeps a running countdown. Only a timer that reaches zero while the page is open posts a session; a timer that expired while the tab was closed resets instead of logging, so sessions are never double-counted.
- **Habits:** a Mon–Sun week strip per habit; clicking a day toggles that check-in. Deleting a habit asks for confirmation and warns that check-in history goes with it.
- **Weekly report:** previous/this/next week navigation, total tiles (tasks completed, tasks created, focus time in hours/minutes with session count, habit check-ins) and Recharts bar charts for tasks completed and focus minutes per day. The client sends its IANA timezone (`Intl.DateTimeFormat().resolvedOptions().timeZone`); the server buckets task `completedAt`, task `createdAt` and focus `endedAt` by that timezone and matches habit logs by local date string. Archived tasks are excluded from both completed and created counts; other users' data never appears. Deleting a habit's logs or completing a task updates the report on next fetch.
- Changing or deleting a task invalidates the report query along with tasks and dashboard stats, so the report does not go stale.

## Brand identity & typography

- **Logo:** the original STM mark combines three ordered task bullets, a bold rising checkmark, a short lower-right task pill and an amber signal dot on a deep indigo rounded tile — no brain, robot, circuit or emoji glyph. The wordmark "Smart Task Maker" is Plus Jakarta Sans ExtraBold outlined to SVG paths.
- **Assets:** `client/public/brand/` holds SVG and PNG exports: full primary lockup (light, dark background, inverse for brand surfaces), mono symbol, 512/180/32/16 px symbols, expanded and collapsed sidebar lockups. `client/public/` holds `favicon.svg`, `favicon-16x16.png`, `favicon-32x32.png`, multi-size `favicon.ico` (16/32/48) and `apple-touch-icon.png` (180 px, opaque). `docs/screenshots/44-brand-identity.png` is an asset showcase sheet, not app UI.
- **Placements:** logo lockups and symbol are used in the expanded/collapsed sidebar, auth pages (inverse lockup on the indigo brand aside), mobile topbar, loading screen and browser tab/app icons.
- **Palette:** indigo-violet primary (`oklch(0.47 0.19 280)` light, `oklch(0.75 0.135 280)` dark), violet-tinted neutrals, deep indigo brand/auth surface (`--brand-surface` with white text) and explicit semantic `--success`, `--warning`, `--info`, `--destructive` tokens in both themes. Mark tokens `--brand-mark`, `--brand-on-mark` and `--brand-dot` keep the logo legible on light, dark and single-color surfaces.
- **Typography:** **Plus Jakarta Sans** variable (400–800) is the only family, loaded in `client/index.html` and exposed as `--font-sans` and `--font-display`; buttons, inputs, nav, dialogs, forms, notifications and all 12 modules inherit it. Page headings 1.8rem (2rem md) / 700–800, dashboard greeting 2.25rem / 700, stat values 1.75rem / 700, editor titles 1.75rem / 700, body 14px, labels/buttons 12–14px semibold, minimum rendered UI text 12px.
- **Accessibility & contrast:** a live browser audit across 13 app pages × 2 themes × 6 widths (1440/1024/834/768/390/360) plus login and register found 0 horizontal overflow, exactly one visible `h1` per page, 0 unlabeled interactive controls, 0 rendered text below 12px, loaded Plus Jakarta Sans, and a visible 2px focus ring on the skip link and nav. 18/18 token contrast pairs pass in each theme (text ≥ 4.5:1, logo signal dot as a graphic ≥ 3:1).
- **Profile avatar (Settings → Profile):** a built-in gallery of 16 local SVG avatars — minimal geometric, modern illustrated and abstract styles such as Orbit, Ripple, Ember, Prism, Nova, Kai, Mira, Leo, Sage, Dune, Bloom, Atlas, Lumen, Echo, Ivy and Sky — plus a default initials avatar. **Change Avatar** opens the gallery, selecting a tile previews it, and **Save avatar** stores only the gallery id on your profile; **Cancel** discards the selection and **Reset to default** returns to initials. The choice survives refresh and sign-in, appears in Settings and the topbar profile menu, and is scoped to your own account. There is no URL field, upload or image copy in MongoDB; the shared `Avatar` component renders the local SVG and falls back to initials if it cannot load.
- **Backgrounds:** art-directed local SVG artwork in `client/public/backgrounds/` (`login-light.svg`, `login-dark.svg`, `workspace-light.svg`, `workspace-dark.svg`) rendered by fixed `.auth-backdrop` and `.app-backdrop` layers (`aria-hidden`, pointer-events-none, behind content, no animation). The login piece is richer — layered indigo/violet waves, amber light and fine linework behind the brand panel and card; every authenticated module uses the quieter workspace piece with soft colour transitions that keep cards and text readable. Both are `cover`/centre/no-repeat with a theme-matched background colour fallback, responsive from desktop to mobile, and reduced-motion safe.

## Conventions

- **Responses:** `{ data }` on success, `{ error: { code, message, details? } }` on failure. The client throws a typed `ApiError`.
- **Ownership:** every personal document carries `userId`; every query filters by the authenticated user. A user id is never read from the request body.
- **Errors:** thrown from services as `ApiError`; one handler in `middleware/error.js` shapes them. Express 5 forwards async rejections, so no wrapper is needed.
- **Cookies:** JWT in an httpOnly, SameSite=Lax cookie. No token ever reaches JavaScript.
- **Validation:** Zod schemas at every trust boundary, shared shape with React Hook Form on the client.

## Security & QA audit

Phase 9 reviewed the server middleware, config, models, routes and services plus the client auth context, hooks and editors, and added regression tests for every fix. Current suites: **158 server tests / 9 files** and **108 client tests / 16 files**; `npm run build -w client` succeeds. Part 13 added 38 AI intent/context tests in `server/tests/ai.test.js`; the later AI/avatar/background pass added provider-status, live-only and mocked-live grammar/summary mode, avatar gallery and backdrop tests (server `ai.test.js`, `auth.test.js`; client `assistant.test.jsx`, `settings.test.jsx`, shell tests). `stats.test.js` now windows its fixtures on UTC day bounds and mirrors the profile avatar as a gallery id or `null`.

| Area | Finding | Resolution |
|---|---|---|
| Task integrity | `PATCH /api/tasks/:id` accepted `status`, which could desync `completedAt` and skip recurrence spawning. Patching `priority` left `priorityRank` stale. Creating an already-completed task left `completedAt` null. | Status is now rejected on general PATCH (400) and only changed via `/api/tasks/:id/status`; priority patches resync `priorityRank`; created-completed tasks get `completedAt`. |
| Report timezones | Local-midnight boundary math was wrong in zones whose DST change happens at 00:00 (e.g. `America/Santiago`), shifting an hour of the previous day into the range. | `GET /api/stats/report` matches a coarse UTC window (±1–2 days), buckets with `$dateToString` in the requested timezone, and ignores buckets outside the requested dates. Regression test covers Santiago 2026-09-05..07. |
| Timezone validation | Register/profile accepted any 1–64 character string, and stats accepted raw offsets like `+05:00`. | IANA-name validation (server + mirrored client schema) with tests; stats endpoints reject offset strings with 400. |
| Autosave races | A stale in-flight save could clear the dirty flag for newer edits, and an unmount flush could race an in-flight PATCH. | Saves are serialized through a promise queue; stale completions keep the new edits dirty/pending; unmount flush runs after the in-flight request. Covered by deferred-save hook tests. |
| Focus timer | The countdown effect depended on the recreated mutation object, rebuilding the interval each render. | Mutation is read through a ref; effect only depends on timer state. |
| Cache freshness | Applying an AI proposal invalidated tasks/notes/documents/stats but not the weekly report. | `['report']` added to the invalidation list. |
| Duplicate races | Folder/habit name uniqueness was pre-checked only, so two concurrent creates could both pass. | Case-insensitive unique collation indexes on `{ userId, name }`; duplicate-key races map to the specific 409 message. |
| Oversized bodies | Bodies over the 1 MB limit fell through the error handler to 500. | Mapped to structured `413 PAYLOAD_TOO_LARGE`. |
| AI daily limit | Daily 429 lacked the `Retry-After` header documented for limits. | `Retry-After` set to seconds until the next UTC day. |
| Indexes | Calendar date windows and report date ranges lacked matching compound indexes. | Added `{ userId, archivedAt, dueDate }`, `{ userId, archivedAt, completedAt }`, `{ userId, archivedAt, createdAt }`. |
| Initial bundle | Every page (TipTap, Recharts, Turndown) was in one 1.69 MB JS chunk. | Route-level `React.lazy` + `Suspense`: entry is now ~646 kB minified (~202 kB gzip); Documents (~421 kB) and chart code (~410 kB) load on demand. Vite still warns that the shared entry exceeds 500 kB — accepted. |

**Re-verified live (23/23 checks):** timezone validation, task PATCH/creation rules, cross-user 404s, 413 handling, case-insensitive duplicate 409s, Santiago DST report bucketing, Bob's report isolation, and Vite serving the lazy-loaded routes/modules. Test data was removed afterwards.

**Accepted limitations and deliberate cuts:**

- Applying an AI proposal is sequential, not a database transaction: if a later item fails, earlier items stay created and the proposal stays unapplied until retried.
- AI limits are in-memory per process and reset on restart; auth throttling is per IP. Both are fine for one server process; move to a shared store to scale horizontally.
- Sessions are stateless JWTs: changing the password reissues the current session but does not revoke other existing sessions.
- List endpoints (`/tasks`, `/notes`, `/documents`) return full records up to their limits (100 default, 200 max); there is no cursor pagination. Only the caller's own records are ever read.
- No `/notes/:id` or `/documents/:id` deep links; notes and documents are edited in place. No habit rename UI (folders rename via API only). No uploads, server-side PDF, email verification, password reset, sharing, collaboration or admin dashboard.
- The shared entry bundle remains above Vite's 500 kB warning threshold (~646 kB minified / 202 kB gzip); further vendor chunk tuning is a possible optimisation, not a blocker.
- Assistant Ask mode supports read-only questions and proposals to create tasks, notes or documents. Changing the status of an existing task, moving, renaming, archiving or deleting existing items is not supported from chat and receives an honest reply. In the default stub provider, general-knowledge answers cover a small built-in set; grammar correction and summarization are **live-only** and return `503 AI_NOT_CONFIGURED` until `AI_PROVIDER=openai-compatible` and `AI_API_KEY` are set. The live path was verified end-to-end against a local Ollama `qwen2.5:3b` model (all 4 grammar and 5 summary styles); on a CPU-only machine each call takes roughly 25-50 s and needs the raised `AI_TIMEOUT_MS`, while a GPU or hosted provider is much faster. Model output quality still depends on the chosen model.
- The repository ships no live provider configuration (see `server/.env.example`, default `stub`). This local workspace's ignored `server/.env` is configured for local Ollama at `http://127.0.0.1:11434/v1` with `qwen2.5:3b`; grammar and summarization work while the Ollama service is running and the API is restarted with that env. Without Ollama the server returns `502 AI_PROVIDER_ERROR`/`AI_UNAVAILABLE` with setup guidance, never a fake result.

## Roadmap

- [x] **1. Foundation** — monorepo, Express + Mongo bootstrap, design tokens, app shell, API client, health check, tests
- [x] **2. Authentication & security** — register/login/logout, httpOnly cookie session, CSRF, rate limiting, profile, password change, guarded routes
- [x] **3. Task engine** — CRUD, subtasks, priority/status/due date, search, filters, sorting, archive, recurrence, list and board views
- [x] **4. Application shell & pages** — collapsible sidebar, topbar search, global quick add, notification bell, profile menu, dashboard with real counters and a 7-day trend, My Day / All Tasks / Board / Upcoming / Completed / Archived views
- [x] **5. Notes** — markdown notes, folders, tags, pin, archive, search, debounced autosave with flush on leave
- [x] **6. Document studio** — TipTap rich-text editor, shared folders, templates, autosave, live word count, Markdown and print-to-PDF export, full-text search over visible text
- [x] **7. AI assistant** — backend-only provider boundary (stub + openai-compatible), Ask/Write/Plan/Workspace modes, scoped context tools, validated JSON outputs, proposals applied only after confirm via CRUD endpoints, conversation history, token usage, per-user limits
- [x] **8. Calendar & productivity** — day/week/month calendar of deadlines, 7-day reminders panel, focus timer with completed-session logging, habit tracker with idempotent check-ins, weekly report with timezone-correct daily buckets and charts
- [x] **9. Security & QA audit** — ownership/auth/CSRF review, task integrity, DST-midnight report fix, IANA timezone validation, serialized autosave queue, duplicate/unique races, 413/429 handling, indexes, route-level code splitting, regression tests and live re-verification
- [x] **10. Delivery package** — API documentation, database schema documentation, genuine screenshots, README/GitHub preparation, requirement-by-requirement completion report, final verification
- [x] **11. Correctness & interaction fixes** — date-only due dates (shared deadline helpers, local end-of-day overdue), AI natural-language deadline parsing, six-card dashboard summary, HTML5 board drag-and-drop, query invalidation for affected caches
- [x] **12. UI/UX redesign** — semantic tokens, shared primitives and tooltip, grouped sidebar with mobile drawer, refined dashboard/tasks/notes/documents/assistant/calendar/productivity/auth screens, responsive states and accessibility polish; its visual language was superseded by Part 13
- [x] **13. Brand identity, typography & intent-aware Assistant** — original STM logo suite (primary/compact/inverse/sidebar/favicon/app icons), indigo-violet light/dark tokens with AA contrast fixes, Plus Jakarta Sans hierarchy with 12px minimum text, and server-side Assistant intent routing (feature catalog, scoped workspace queries, general knowledge, confirm-first create proposals, honest unsupported-action replies) with 38 new AI tests, 11 new screenshots and a live accessibility audit
- [x] **14. Live-only writing, local artwork & avatar gallery** — grammar and summarization now require a configured live provider with distinct prompts for all 4 grammar and 5 summary modes, no stub or unchanged-output success; hand-authored local SVG artwork behind login and workspace pages in both themes and all breakpoints; the Avatar URL field is removed in favour of a 16-avatar built-in gallery with preview, Save, Cancel and Reset to default persisted by id, with regression tests and 17 fresh screenshots

## Docs

- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — system design, data model, decisions, phase plan
- [`docs/API_DOCUMENTATION.md`](./docs/API_DOCUMENTATION.md) — every implemented endpoint: method, auth, params/body, responses, errors, validation
- [`docs/DATABASE_SCHEMA.md`](./docs/DATABASE_SCHEMA.md) — all 9 collections, fields, indexes, ownership rules, cascades
- [`docs/REQUIREMENT_COMPLETION_REPORT.md`](./docs/REQUIREMENT_COMPLETION_REPORT.md) — assignment requirements mapped to evidence with an explicit status each
- [`docs/PHASE10_AUDIT_CHECKLIST.md`](./docs/PHASE10_AUDIT_CHECKLIST.md) — pre-delivery audit of what existed vs what was missing
- [`docs/screenshots/`](./docs/screenshots/) — 61 PNG files: 60 genuine app captures (dark/light themes, desktop/tablet/mobile, dialogs, dropdowns, collapsed sidebar, Assistant intent addendum, and the follow-up local artwork / live-only AI / avatar gallery captures 55–71) plus `44-brand-identity.png`, a brand asset showcase sheet

## Screenshots

Genuine captures from the running app after the Part 13 brand, typography and Assistant changes (temporary seeded demo accounts, removed afterwards; the separate `part13.empty@example.com` account used for screenshot 41 is also removed). Primary views are dark theme at 1440 px; additional captures cover every module view, dialogs, light theme, 390 px mobile layouts, 834 px tablet layouts, Assistant intent behavior and an empty workspace. `44-brand-identity.png` is a brand asset showcase sheet, not app UI. Screenshots 55–71 are a fresh follow-up capture pass from a temporary `part15.capture@example.com` account (removed with its records afterwards) showing the local login and workspace artwork in both themes and at desktop/tablet/mobile widths, the honest live-only AI errors, and the avatar gallery from current avatar through selection, save, topbar menu and reset to default.

| Screen | Preview |
|---|---|
| Login | ![Login](./docs/screenshots/01-login.png) |
| Register | ![Register](./docs/screenshots/02-register.png) |
| Dashboard | ![Dashboard](./docs/screenshots/03-dashboard.png) |
| Tasks | ![Tasks](./docs/screenshots/04-tasks.png) |
| Board | ![Board](./docs/screenshots/05-board.png) |
| Notes | ![Notes](./docs/screenshots/06-notes.png) |
| Document Studio | ![Documents](./docs/screenshots/07-documents.png) |
| AI Assistant | ![Assistant](./docs/screenshots/08-assistant.png) |
| Calendar | ![Calendar](./docs/screenshots/09-calendar.png) |
| Productivity | ![Productivity](./docs/screenshots/10-productivity.png) |
| Settings | ![Settings](./docs/screenshots/11-settings.png) |

### Module views and interactive states (dark, 1440 px)

| Screen | Preview |
|---|---|
| My Day | ![My Day](./docs/screenshots/12-my-day.png) |
| Upcoming | ![Upcoming](./docs/screenshots/13-upcoming.png) |
| Completed | ![Completed](./docs/screenshots/14-completed.png) |
| Archived | ![Archived](./docs/screenshots/15-archived.png) |
| Task form dialog | ![Task form](./docs/screenshots/16-task-form.png) |
| Task details dialog | ![Task details](./docs/screenshots/17-task-details.png) |
| Notifications menu | ![Notifications](./docs/screenshots/18-notifications.png) |
| Profile menu | ![Profile menu](./docs/screenshots/19-profile-menu.png) |
| Collapsed sidebar | ![Collapsed sidebar](./docs/screenshots/20-sidebar-collapsed.png) |

### Light theme (1440 px)

| Screen | Preview |
|---|---|
| Dashboard | ![Light dashboard](./docs/screenshots/21-light-dashboard.png) |
| Tasks | ![Light tasks](./docs/screenshots/22-light-tasks.png) |
| Notes | ![Light notes](./docs/screenshots/23-light-notes.png) |
| Assistant | ![Light assistant](./docs/screenshots/24-light-assistant.png) |
| Calendar | ![Light calendar](./docs/screenshots/25-light-calendar.png) |

### Mobile (390 × 844, dark)

| Screen | Preview |
|---|---|
| Dashboard | ![Mobile dashboard](./docs/screenshots/26-mobile-dashboard.png) |
| Tasks | ![Mobile tasks](./docs/screenshots/27-mobile-tasks.png) |
| Notes | ![Mobile notes](./docs/screenshots/28-mobile-notes.png) |
| Navigation drawer | ![Mobile navigation](./docs/screenshots/29-mobile-nav.png) |
| Assistant | ![Mobile assistant](./docs/screenshots/30-mobile-assistant.png) |
| Login | ![Mobile login](./docs/screenshots/31-mobile-login.png) |
| Task form | ![Mobile task form](./docs/screenshots/32-mobile-task-form.png) |

### Assistant intents, empty workspace, tablet & brand (Part 13)

| Screen | Preview |
|---|---|
| Feature answer — "What is the Productivity section?" (dark) | ![Assistant feature answer](./docs/screenshots/33-assistant-feature-answer.png) |
| Workspace answer — open task count (dark) | ![Assistant workspace count](./docs/screenshots/34-assistant-workspace-count.png) |
| Workspace answer — tasks due tomorrow (dark) | ![Assistant tasks due tomorrow](./docs/screenshots/35-assistant-tasks-tomorrow.png) |
| Workspace answer — find Java notes (dark) | ![Assistant notes search](./docs/screenshots/36-assistant-notes-search.png) |
| General knowledge — "What is React?" (dark) | ![Assistant general answer](./docs/screenshots/37-assistant-general-answer.png) |
| Action proposal — "Create a task for tomorrow." (dark) | ![Assistant action proposal](./docs/screenshots/38-assistant-action-proposal.png) |
| Unsupported action — honest limitation reply (dark) | ![Assistant unsupported action](./docs/screenshots/39-assistant-unsupported-action.png) |
| Feature answer (light) | ![Light assistant feature answer](./docs/screenshots/40-light-assistant-feature.png) |
| Feature answer on an empty workspace (dark) | ![Empty workspace feature answer](./docs/screenshots/41-empty-workspace-feature.png) |
| Tablet dashboard (834 × 1112, light) | ![Tablet dashboard](./docs/screenshots/42-tablet-dashboard.png) |
| Tablet tasks (834 × 1112, dark) | ![Tablet tasks](./docs/screenshots/43-tablet-tasks.png) |
| Brand identity showcase sheet (not app UI) | ![Brand identity sheet](./docs/screenshots/44-brand-identity.png) |

### Follow-up: local artwork, live-only AI & avatar gallery

| Screen | Preview |
|---|---|
| Login artwork, light theme | ![Login artwork light](./docs/screenshots/55-login-artwork-light.png) |
| Login artwork, dark theme | ![Login artwork dark](./docs/screenshots/56-login-artwork-dark.png) |
| Login artwork, 390 px mobile | ![Login artwork mobile](./docs/screenshots/57-login-artwork-mobile.png) |
| Workspace artwork — dark dashboard | ![Workspace artwork dark dashboard](./docs/screenshots/58-workspace-artwork-dashboard-dark.png) |
| Workspace artwork — light dashboard | ![Workspace artwork light dashboard](./docs/screenshots/59-workspace-artwork-dashboard-light.png) |
| Workspace artwork — light tasks | ![Workspace artwork light tasks](./docs/screenshots/60-workspace-artwork-tasks-light.png) |
| Workspace artwork — 834 px tablet tasks | ![Workspace artwork tablet tasks](./docs/screenshots/61-workspace-artwork-tasks-light-tablet.png) |
| Workspace artwork — 390 px mobile tasks (dark) | ![Workspace artwork mobile tasks](./docs/screenshots/62-workspace-artwork-tasks-dark-mobile.png) |
| Assistant — honest demo-mode provider status | ![Assistant provider status](./docs/screenshots/63-assistant-provider-status.png) |
| Grammar — live provider required (503, no fake result) | ![Grammar live required](./docs/screenshots/64-assistant-grammar-live-required.png) |
| Summarize — live provider required (503, no fake result) | ![Summary live required](./docs/screenshots/65-assistant-summary-live-required.png) |
| Settings — current avatar | ![Settings current avatar](./docs/screenshots/66-settings-avatar-current.png) |
| Settings — built-in avatar gallery | ![Settings avatar gallery](./docs/screenshots/67-settings-avatar-gallery.png) |
| Settings — selected avatar preview | ![Settings avatar selected](./docs/screenshots/68-settings-avatar-selected-preview.png) |
| Settings — avatar saved | ![Settings avatar saved](./docs/screenshots/69-settings-avatar-saved.png) |
| Saved avatar in the topbar profile menu | ![Profile menu avatar](./docs/screenshots/70-profile-menu-saved-avatar.png) |
| Settings — reset to default initials avatar | ![Settings default avatar](./docs/screenshots/71-settings-avatar-default.png) |

## GitHub submission

The repository is prepared locally but has not been published. To publish it:

```bash
git init
git add .
git commit -m "Smart Task Maker: full-stack personal productivity app"
git branch -M main
git remote add origin https://github.com/<your-username>/smart-task-maker.git
git push -u origin main
```

Before pushing, confirm `server/.env` is not staged (`git status`); only `server/.env.example` should be tracked. Make the repository public (or add the reviewer as a collaborator) and submit the repository URL.
