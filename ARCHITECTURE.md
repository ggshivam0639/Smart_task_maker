# Smart Task Maker — Architecture & Build Plan

Status: living architecture doc. Phases 1–10 and Parts 11–13 are implemented, tested and documented: the delivery package (API/database docs, screenshots, requirement report), the UI/UX redesign, and the brand identity, typography and intent-aware Assistant work live in `docs/`, `client/src/`, `client/public/` and `server/src/services/ai/`.
Environment: Node 26, npm 11, local MongoDB service (Windows).

---

## 1. Shape of the repo

Monorepo with npm workspaces, two deployables, one install.

```
smart-task-maker/
  package.json          # workspaces: client, server; dev = concurrently
  .gitignore
  ARCHITECTURE.md
  README.md             # setup, features, limitations, screenshots
  docs/
    API_DOCUMENTATION.md
    DATABASE_SCHEMA.md
    REQUIREMENT_COMPLETION_REPORT.md
    PHASE10_AUDIT_CHECKLIST.md
    screenshots/        # 53 genuine app captures + 44 brand showcase sheet
  server/
    .env.example        # env template (real .env is ignored)
    src/
      config/           env.js (Zod-validated), db.js
      models/           User, Task, Note, Document, Folder, Habit, HabitLog, FocusSession, AiConversation
      middleware/       auth, validate, error, notFound, csrf, aiRateLimit
      validation/       auth.schema.js, task.schema.js, ...
      services/         auth, task, note, document, folder, productivity, stats, ai/
      controllers/      thin: parse -> service -> respond
      routes/           auth, tasks, notes, documents, folders, habits, focus, stats, ai
      utils/            ApiError, dates.js, text.js
      app.js            express app (exported, no listen)
      index.js          listen
    tests/              Vitest + Supertest against local stm_test
  client/
    public/
      brand/            # original STM logo suite (SVG + PNG lockups/symbols/sidebar)
      favicon.svg, favicon.ico, favicon-*.png, apple-touch-icon.png
    src/
      components/       ui/ (shadcn style), layout/, common/, task/, note/, document/, ai/, calendar/, productivity/, dashboard/
      context/          AuthContext
      hooks/            TanStack Query hooks + useAutosave, useDebounce, useTheme, useHealth
      lib/              api client, query client, navigation, schemas, feature helpers
      pages/            route components
      App.jsx           route table
    tests/              Vitest + RTL
```

Why two packages and not one: frontend and backend must stay separable for evaluation and deployment. Why workspaces: `npm install` at root installs both, one lockfile, no `cd`-ing.

## 2. Decisions that shape everything

| Decision | Choice | Why |
|---|---|---|
| Session | JWT in **httpOnly + SameSite=Lax cookie**, 7 days, no refresh token | Spec says never expose tokens. Cookie + same-origin proxy removes CORS and token-in-JS entirely. Cut: refresh rotation, device list. |
| Dev origin | Vite proxies `/api` → `http://localhost:4000` | Cookies are same-origin in dev, so the auth setup is the same in dev and prod. No CORS middleware needed at all. |
| Ownership | Every personal model has `userId: ObjectId` (indexed). Every query filters `{ _id, userId: req.user.id }`. `userId` is never read from the request body. | Requirement 8/9. One rule, no exceptions, easy to grep. |
| Response shape | `{ data }` on success, `{ error: { code, message, details? } }` on failure | Central error handler; client throws one predictable error type. |
| Validation | Zod schema per endpoint in `server/validation`, applied by `validate({ body, params, query })` | Trust boundary. Same schemas also express the contract for the client. |
| Autosave | `useAutosave(value, savedValue, onSave)` — 800 ms debounce, compares normalised JSON, serialises saves through a queue and flushes dirty text on unmount behind any in-flight request | A debounce alone loses the last keystrokes on navigation; queued saves stop a stale response from marking newer edits saved. |
| Page loading | Route-level `React.lazy` + `Suspense`; tests preload page chunks in setup | Keeps TipTap/Turndown and Recharts out of the initial download while tests stay deterministic. |
| Folders | Own `Folder` model shared by notes and documents; deleting one detaches both first | Losing notes or documents because a folder was removed is data loss. |
| AI writes | **AI never mutates data.** `/api/ai/chat` returns text or a validated list of *proposals*; the client shows a confirm dialog and applies them through normal CRUD endpoints (`POST /tasks`, `/tasks/:id/subtasks`, `/notes`, `/documents`). | Requirement "never modify user data without confirmation" becomes structural, not a promise. Applying is sequential, not transactional. |
| AI provider | `services/ai/provider.js` interface + `openai-compatible` impl + `stub` impl (no key needed). Optional `AI_REASONING_EFFORT` (`none`/`low`/`medium`/`high`) is forwarded as `reasoning_effort` for endpoints that support it (e.g. Ollama thinking models). Outputs are requested as JSON and validated with Zod (`services/ai/outputs.js`) before anything is stored. `providerStatus()`/`GET /api/ai/status` report `demo`, `unconfigured` or `live` to the signed-in UI without credentials; upstream HTTP errors become `AI_PROVIDER_ERROR` with safe guidance only. | App runs and demos offline; swapping model = one env var (`AI_PROVIDER`), and grammar/summarization work live against a local Ollama endpoint. Bad output → `AI_INVALID_OUTPUT` without saving anything. Grammar and summarization are live-only: demo or keyless providers return `503 AI_NOT_CONFIGURED`, and an unchanged grammar result is `502 AI_UNCHANGED`. The Assistant banner never presents stub output as a live model. |
| AI context | Narrow read-only tools in `services/ai/context.js` + owned-record lookups, all filtered by the authenticated `userId`; Ask selects context by classified intent (see next row) | The model never gets database access; foreign ids return 404. Feature and general Ask questions receive no workspace records at all. |
| AI Ask intent routing | Deterministic server-side `classifyIntent` (`services/ai/intent.js`) runs before context selection: feature questions use the server-owned catalog of 15 implemented STM features (`services/ai/features.js`, including Smart Task Maker, Avatar Gallery and Settings), workspace questions call `loadWorkspaceAnswer` with only the matching scope, general questions send no workspace data, create requests route to task/note/document proposals, inline writing requests with text route to grammar/summarize with a style (`services/ai/variants.js`), missing writing text asks for it, unsupported mutations get an honest limitation reply, ambiguous requests ask one clarifying question | The model answers the actual question instead of receiving an unconditional workspace snapshot; feature answers work on an empty workspace and never fabricate charts or counts. Grammar and summary results are stored as structured `{ kind: 'text', label, text, original, variant }` so the UI renders them separately with copy/original/replace actions. Stub and OpenAI-compatible providers receive the same prompt/data shape (`services/ai/prompts.js`). |
| Avatar gallery | Profile stores an optional gallery id from the server-owned allowlist (`services/avatars.js`, 16 ids) or `null` for the initials default; the shared `Avatar` component renders the matching local SVG from `client/public/avatars/` and falls back to initials if it cannot load | No URL schemes, uploads or external hosts, and no image copies in MongoDB; the choice persists by id and appears in Settings and the topbar profile menu. |
| Backgrounds | Fixed local SVG artwork in `client/public/backgrounds/` (`login-light/dark`, `workspace-light/dark`) rendered by `.auth-backdrop` and `.app-backdrop`, `cover`/centre/no-repeat with a theme-matched colour fallback; decorative, `aria-hidden`, pointer-events-none, no animation | Gives login a richer art-directed surface and the workspace quieter continuity without network images, JavaScript, motion or readability loss; scales from desktop to mobile. |
| AI limits | Per-user in-memory request window (20 per 60 s) and daily cap (200), configurable hard timeout (`AI_TIMEOUT_MS`, default 20 s, max 120 s; raised locally for CPU Ollama), 800-token output cap, `Retry-After` on 429 | Keeps a runaway client from burning provider credit. shortcut: counts reset on restart and are per process. |
| AI history | Last 10 messages (1500 chars each) sent back as history; conversations keep their last 100 messages plus cumulative token usage | Bounds prompt size and stored thread length. |
| Reminders | Queried on demand (`reminders.at <= now && !sentAt`), surfaced in the notification panel | No scheduler process, no server state, nothing to leak or restart. |
| Charts | Recharts, data computed server-side from real tasks/activities | "No fake statistics." |
| Day boundaries | The browser computes "today"/"overdue"/"upcoming" windows and sends `from`/`to`/`tz`; the server buckets with that same timezone. The weekly report matches a coarse UTC window (±1–2 days) and relies on timezone bucketing, never on computing local midnight | The server must never guess the user's clock. Bucketing in a different zone than the window is how a "today" bar disappears; computing local midnight breaks in zones whose DST changes at 00:00 (fixed in Phase 9). |
| Task status & priority patches | `PATCH /tasks/:id` rejects `status` (only `/tasks/:id/status` changes it) and resyncs `priorityRank` whenever `priority` changes | Keeps `completedAt`, recurrence spawning and priority sorting consistent without relying on document hooks that `findOneAndUpdate` skips. |
| Timezone validation | Register/profile and stats endpoints accept IANA names only (`isValidTimeZone`, mirrored on the client); offsets and unknown names → 400 | Bad zone names fail at the boundary instead of silently producing wrong day buckets. |
| Uniqueness races | Folder and habit names use case-insensitive unique collation indexes (`strength: 2`); services pre-check for a clear 409 and also translate duplicate-key errors | The pre-check gives the friendly message; the index closes the concurrent-create race. |
| PDF export | TipTap HTML (sanitized) → print-friendly page in a new window + `window.print()` | Zero dependencies. Cut: server-side PDF renderer (Puppeteer). |
| Focus timer | Browser countdown persisted in `localStorage` (`stm_focus_timer`); only a session that finishes while the page is open is posted to `/api/focus/sessions`. A timer that expired while the tab was closed resets on load. | Server never stores partial or unverified time; reloads keep a running timer without double-logging a finished one. |
| Habit check-ins | One row per `{ habitId, date }` (unique index) keyed by the browser's local `YYYY-MM-DD`; toggling is an idempotent upsert/delete | Date strings match the browser's week strip and avoid UTC-midnight drift. Deleting a habit cascades its logs. |
| Weekly report | One aggregation in the requested IANA timezone (`$dateToString` for task/focus instants, local date range for habit logs); gap-filled days, ≤ 32-day window | Reuses the day-boundary rule above; archived tasks and other users are excluded everywhere. |
| Markdown export | Turndown converts the same TipTap HTML client-side; title exported as leading H1 | One converter, no second stored format. Cut: server-side export endpoint. |
| Images in documents | URL insert (and local blob for unsaved) | Cut: file upload/storage. |
| Auth extras | No email verification, no password reset, no admin, no sharing | Cut: no mailer, and all are explicitly out of scope for a single-tenant personal workspace. |

## 3. Data model

```
User            _id, name, email (unique, lowercase), passwordHash, avatar (gallery id | null), timezone, createdAt, updatedAt
Task            userId, title, description, priority(low|medium|high|urgent), priorityRank, status(pending|in_progress|completed),
                dueDate | null, completedAt | null, subtasks[{ _id, title, done }],
                recurrence{ freq(none|daily|weekly|monthly), interval, until } | null, archivedAt | null, timestamps
Note            userId, title, content (markdown), folderId | null, tags[] (lowercase, unique, max 10), pinned, archivedAt | null, timestamps
Document        userId, title, contentHtml (TipTap HTML), contentText (server-derived plain text),
                folderId | null, archivedAt | null, timestamps
Folder          userId, name (unique per user, case-insensitive), timestamps   # shared by notes and documents
Habit           userId, name (trimmed, max 80, unique per user case-insensitively), timestamps
HabitLog        userId, habitId, date ('YYYY-MM-DD' local date), timestamps      # unique { habitId, date }; cascades on habit delete
FocusSession    userId, minutes (1–180 integer), endedAt, timestamps            # only completed sessions
AiConversation  userId, title, mode(ask|write|plan|workspace),
                messages[{ _id, role(user|assistant), mode, action, content, result, provider,
                           proposals[{ id, type(create_tasks|add_subtasks|create_note|create_document),
                                       label, data, appliedAt | null }], createdAt }],
                usage{ promptTokens, completionTokens, totalTokens }, timestamps
```

Subtasks and proposals are embedded: they are always read with their parent, never queried alone. Folders are shared between notes and documents; deleting one detaches both.

Computed, never stored: dashboard counters, completion streak, completion trend, weekly productivity report. Calendar views reuse the task list endpoint with a due-date window; no separate calendar storage.

## 4. API surface (`/api`)

```
POST   /auth/register            POST /auth/login           POST /auth/logout       GET /auth/me
PATCH  /auth/profile             PATCH /auth/password

GET    /tasks                    ?q,status,priority,dueFrom,dueTo,archived,sort,dir,limit
POST   /tasks                    GET/PATCH/DELETE /tasks/:id
PATCH  /tasks/:id/status         PATCH /tasks/:id/archive
POST   /tasks/:id/subtasks       PATCH/DELETE /tasks/:id/subtasks/:subtaskId

GET/POST /notes                  GET/PATCH/DELETE /notes/:id       PATCH /notes/:id/archive      GET /notes/tags
GET/POST /folders                PATCH/DELETE /folders/:id         # deleting a folder unfiles its notes and documents

GET/POST /documents              GET/PATCH/DELETE /documents/:id   PATCH /documents/:id/archive
                                 # ?q searches title + server-derived contentText; ?folderId=none lists unfiled

GET/POST /habits                 DELETE /habits/:id                # delete cascades the habit's check-in logs
PATCH  /habits/:id/checkins      # { date: 'YYYY-MM-DD', done } idempotent upsert/delete
POST   /focus/sessions           # { minutes: 1–180 } logs a completed focus session

GET    /stats/summary?from&to&tz&days    # live counters + gap-filled completion trend (no fake stats)
GET    /stats/report?from&to&tz          # per-local-day tasks completed/created, focus minutes/sessions, habits checked (≤ 32 days)

POST   /ai/chat                  GET /ai/conversations             GET/DELETE /ai/conversations/:id
POST   /ai/conversations/:id/proposals/:proposalId/apply           # marks a confirmed proposal applied (idempotent)
```

AI chat modes/actions: `ask`→`ask`; `write`→`note`, `document`, `grammar`, `summarize`; `plan`→`tasks`, `breakdown`, `schedule`; `workspace`→`search`, `notes_to_tasks`. Grammar accepts `variant` `basic` (default)/`professional`/`natural`/`simple`; summarize accepts `short` (default)/`detailed`/`bullets`/`simple`/`academic`; an invalid style for the action is a 400. In Ask mode the server classifies intent before loading context: STM feature questions are answered from the 15-feature catalog (including the STM overview, Avatar Gallery and Settings) and receive no workspace query; workspace questions load only the classified scope (task count, open/today/tomorrow/overdue/completed tasks, note/document search, or latest 5 owned notes for a notes summary); general questions receive no workspace data; create-task/note/document requests return proposals; inline writing requests with text route to grammar/summarize and without text ask for the text; status/move/rename/archive/delete requests return an honest unsupported-action reply. Proposal types: `create_tasks`, `add_subtasks`, `create_note`, `create_document` — Zod-validated on output, ownership re-checked on every id they reference, and applied by the client only after a confirm dialog via the ordinary CRUD endpoints above. Text results are stored as `result: { kind: 'text', label, text, original, variant }`. Grammar and summarization are live-only: the stub or a keyless provider returns `503 AI_NOT_CONFIGURED`, and unchanged grammar output returns `502 AI_UNCHANGED`.

## 5. Frontend

- **Routing:** `/login`, `/register`, then an `AppShell` (collapsible sidebar, topbar, global quick add, notification panel, profile menu) wrapping `/` (Dashboard), `/my-day`, `/assistant`, `/tasks`, `/notes`, `/documents`, `/board`, `/calendar`, `/productivity`, `/upcoming`, `/completed`, `/archived`, `/settings`. Detail dialogs edit tasks; notes and documents are edited in place (no `/notes/:id` or `/documents/:id` deep links yet).
- **State:** TanStack Query for all server state (query keys in `lib/queryKeys.js`), one `AuthContext` for the session, local state for UI. No Redux.
- **Forms:** React Hook Form + Zod resolver, mirroring the server schemas.
- **Theming:** `dark` class on `<html>`, CSS variables in the shadcn convention, persisted to `localStorage` + user profile.
- **Autosave:** `useAutosave(value, save)` — debounce 800 ms, save on blur/unmount, "Saving…/Saved" indicator. One hook used by notes and documents.
- **Design language (Part 13):** original STM mark (ordered task bullets, rising checkmark, task pill, amber signal dot on an indigo tile) with light/dark/inverse/sidebar/mono/favicon variants in `client/public/brand/` and `client/public/`. Palette: deep indigo-violet primary (`oklch(0.47 0.19 280)` light, `oklch(0.75 0.135 280)` dark), violet-tinted neutrals, indigo auth/brand surface with white text, explicit semantic success/warning/info/destructive tokens, hairline borders and no decorative gradients on surfaces. Typography: Plus Jakarta Sans variable 400–800 via `--font-sans`/`--font-display` as the only family, compact display sizes, 14 px body and a 12 px minimum rendered text size. Logo lockups/symbol are wired into sidebar (expanded/collapsed), auth, mobile topbar, loading screen and favicons. Auth pages add the `.auth-backdrop` layer (richer local SVG artwork: layered indigo/violet waves, amber light and fine linework) and authenticated pages use the calmer `.app-backdrop` (quieter local SVG with soft colour transitions); both are decorative, light/dark-aware, animation-free and cover-scaled. The shared `Avatar` component shows a built-in gallery avatar or the initials fallback in Settings and the topbar menu.

## 6. Build phases (each ends runnable and tested)

The original plan below is kept for reference. Actual delivery status lives in the README [Roadmap](./README.md#roadmap): phases 1–10 and Parts 11–13 are complete, including the delivery documentation in `docs/`, the visual redesign, and the brand/typography/intent-aware Assistant work.

| Phase | Objective | Acceptance |
|---|---|---|
| 0 | Monorepo, Vite+Tailwind+shadcn shell, Express bootstrap, health check, error handler, env validation, theme toggle, app shell + empty pages | `npm run dev` serves both; `/api/health` 200; dark mode works |
| 1 | Auth: register/login/logout/me, profile, password change, guards, cookie session | Two accounts; cookies set; mutation tests |
| 2 | Tasks core: CRUD, priority/status/due/tags, subtasks, search/filter/sort, list view, Today/Upcoming/Overdue, global quick add | Full task loop; **cross-user isolation tests green** |
| 3 | Tasks extended: board/table/calendar views, archive, recurrence + reminder sweep, dashboard with real counters, notifications | Completing a recurring task spawns the next; dashboard numbers match DB |
| 4 | Notes: CRUD, folders/tags, pin/favorite, autosave, markdown, archive, search | Autosave survives reload; search filters correctly |
| 5 | Documents: TipTap editor, folders, templates, autosave, word count, MD + PDF export, search | Export produces usable files |
| 6 | Calendar (day/week/month), focus timer, productivity charts, weekly summary | Timer logs `FocusSession`; charts read real data |
| 7 | AI: provider abstraction, chat + propose endpoints, assistant UI, contextual actions (break down, summarize, schedule) | Proposals require explicit confirm; stub provider works with no key |
| 8 | QA pass: empty/loading/error states, responsive check, full test run, README, API docs, DB docs, screenshots, `.env.example` | Documented, tested, GitHub-ready |

## 7. Testing

- `server`: Vitest + Supertest against the local `stm_test` database (dropped between runs). Per module: happy path, validation failure, unauthenticated 401, and **user B hitting user A's id → 404** (not 403, so ids aren't discoverable). Current total: 158 tests across 9 files, including the AI intent/context/action tests in `tests/ai.test.js`, provider-status/error-mapping, live-only 503 and unchanged-output rejection tests, mocked-live 4-grammar-mode and 5-summary-mode tests, and profile avatar gallery tests in `tests/auth.test.js`.
- `client`: Vitest + RTL for the pieces with real logic — forms, autosave, filters, quick add parsing, task card actions, Assistant modes/results, Settings avatar gallery workflow and background layers. Current total: 108 tests across 16 files.
- Live UI audit (Part 13): 13 app pages × light/dark × widths 1440/1024/834/768/390/360 plus login/register — zero horizontal overflow, one visible `h1` per page, zero unlabeled interactive controls, zero rendered text below 12 px, Plus Jakarta Sans loaded, visible focus ring, and 18/18 token contrast pairs passing in each theme.

## 8. Open items for you

1. **MongoDB**: Atlas connection string (recommended, nothing to install) or install MongoDB locally.
2. **AI provider + key**: OpenAI, Gemini, or another OpenAI-compatible endpoint. Stub works until you decide.
3. Confirm the cuts in §2 (no email verification, no password reset, no uploads, no server-side PDF) — all are outside the stated scope, but each is a thing a reviewer may look for.
