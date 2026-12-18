# Smart Task Maker — API Documentation

This document describes the API that is actually implemented in `server/src/`. Every route below is mounted under `/api` in `server/src/app.js`; no endpoint is documented speculatively.

- **Base path:** `/api`
- **Default local API origin:** `http://localhost:4000`
- **Development web origin:** `http://localhost:5173` (Vite proxies `/api` to the API so cookies are same-origin)
- **Content type:** `application/json` for request and response bodies (except `204` responses)
- **Request body limit:** 1 MB; larger bodies return `413 PAYLOAD_TOO_LARGE`

## 1. Conventions

### Response envelope

Success responses use `{ "data": ... }`. Most resources are wrapped by name (for example `{ "data": { "task": {...} } }`); the exact shape is listed per endpoint.

Error responses use:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable explanation",
    "details": { "field": ["Optional field errors"] }
  }
}
```

`details` is present for Zod validation failures and some service errors.

### Authentication and sessions

- Protected endpoints require the `stm_token` cookie: a JWT signed by the server (default 7-day expiry, `JWT_EXPIRES_IN`).
- The token cookie is `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` when `NODE_ENV=production`.
- `POST /api/auth/register` and `POST /api/auth/login` set the cookie. `POST /api/auth/logout` clears it; changing the password reissues it for the current session.
- The authenticated user is always loaded from the cookie (`req.user`). User ids, `userId` or ownership fields in request bodies are never trusted.
- Authenticated requests from User B using a resource id owned by User A receive `404 NOT_FOUND` (the same response as a missing id), never the foreign resource.
- Sessions are stateless JWTs: there is no server-side session list or token revocation store.

### CSRF

All non-safe requests (`POST`, `PATCH`, `PUT`, `DELETE`) must pass double-submit CSRF protection, including `/api/auth/register`, `/api/auth/login` and `/api/auth/logout`.

1. Make any safe request (for example `GET /api/health`). If no `stm_csrf` cookie exists, the server sets one (`HttpOnly=false`, `SameSite=Lax`, 7-day max-age).
2. Send the cookie value in the `x-csrf-token` request header on every non-safe request.
3. Missing or mismatched header → `403 FORBIDDEN` (`Invalid or missing CSRF token`).

### Common error responses

| HTTP | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Zod validation failure (`details` has field errors), malformed JSON (`Malformed JSON body`), invalid timezone, or service-level rule violation |
| 401 | `UNAUTHORIZED` | Missing, expired, or invalid session cookie |
| 401 | `INVALID_CREDENTIALS` | `POST /api/auth/login` with unknown email or wrong password (same message for both) |
| 403 | `FORBIDDEN` | Invalid/missing CSRF token |
| 404 | `NOT_FOUND` | Missing record or a record owned by another user; unknown API route |
| 409 | `CONFLICT` | Duplicate email, folder name or habit name |
| 413 | `PAYLOAD_TOO_LARGE` | JSON body larger than 1 MB |
| 429 | `RATE_LIMITED` | Auth limiter on register/login, or AI limiter on chat |
| 500 | `INTERNAL_ERROR` | Unexpected server failure |
| 502 | `AI_UNAVAILABLE` / `AI_INVALID_OUTPUT` / `AI_PROVIDER_ERROR` / `AI_UNCHANGED` | AI provider request failed or timed out, provider returned unparsable/invalid JSON, the upstream endpoint answered with an HTTP error (`AI_PROVIDER_ERROR` carries safe guidance only, never the key or upstream body), or a grammar correction returned the input unchanged (`AI_UNCHANGED`) |
| 503 | `AI_NOT_CONFIGURED` | `AI_PROVIDER=openai-compatible` without `AI_API_KEY`, or `grammar`/`summarize` requested while the active provider is the demo stub |
| 504 | `AI_TIMEOUT` | AI provider exceeded `AI_TIMEOUT_MS` |

Unknown routes return `404` with `{ "error": { "code": "NOT_FOUND", "message": "Route <METHOD> <url> not found" } }`.

### Validation notes

- All schemas live in `server/src/validation/*.schema.js` and are enforced by `server/src/middleware/validate.js` before controllers run.
- `date` values are JS-parsable date/time strings (the client sends ISO instants).
- Local-date-only fields use strict `YYYY-MM-DD` calendar dates and reject impossible dates (for example `2026-02-30`).
- Mongo ObjectIds must be 24 hexadecimal characters.
- Unknown body keys: strict schemas reject them with `400`; non-strict schemas strip them. This is called out per endpoint where relevant.

---

## 2. Health

### `GET /api/health`

- **Auth:** none. **CSRF:** not required for GET (but this is a convenient call to obtain the `stm_csrf` cookie).
- **Request:** no params or body.
- **Success:** `200`

```json
{
  "data": {
    "status": "ok",
    "env": "development",
    "time": "2026-12-16T13:27:29.969Z"
  }
}
```

---

## 3. Authentication

Router: `server/src/routes/auth.routes.js`. `POST /register` and `POST /login` are protected by an IP-based rate limiter: 10 attempts per 15 minutes by default (`AUTH_RATE_LIMIT_MAX` can override the limit), returning `429 RATE_LIMITED` with `Too many attempts, try again later`.

### `POST /api/auth/register`

- **Auth:** none. **CSRF:** required.
- **Body:**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | trimmed, 2–80 characters |
| `email` | string | yes | trimmed, valid email, lowercased |
| `password` | string | yes | 8–72 characters |
| `timezone` | string | no | 1–64 chars, valid IANA timezone name (for example `Asia/Kolkata`); offset strings such as `+05:30` are rejected |

- **Success:** `201`, sets `stm_token` cookie, returns `{ "data": { "user": User } }` (never includes `passwordHash`).
- **Errors:** `400 VALIDATION_ERROR`; `409 CONFLICT` (`An account with this email already exists`); `429 RATE_LIMITED`.
- **Notes:** `User` is safe-serialized (`_id`, `name`, `email`, optional `avatar` gallery id or `null`, `timezone`, `createdAt`, `updatedAt`).

### `POST /api/auth/login`

- **Auth:** none. **CSRF:** required.
- **Body:** `email` (trimmed, valid email, lowercased) and `password` (1–72 chars), both required.
- **Success:** `200`, sets `stm_token` cookie, returns `{ "data": { "user": User } }`.
- **Errors:** `400 VALIDATION_ERROR`; `401 INVALID_CREDENTIALS` (`Invalid email or password`) for either unknown email or wrong password; `429 RATE_LIMITED`.

### `POST /api/auth/logout`

- **Auth:** not required. **CSRF:** required.
- **Request:** no body.
- **Success:** `204` with empty body; clears the `stm_token` cookie.
- **Errors:** `403 FORBIDDEN` if CSRF is missing/invalid.

### `GET /api/auth/me`

- **Auth:** required. **CSRF:** not applicable.
- **Success:** `200` → `{ "data": { "user": User } }` for the cookie's user.
- **Errors:** `401 UNAUTHORIZED` if the cookie is missing, invalid/expired, or the user no longer exists.

### `PATCH /api/auth/profile`

- **Auth:** required. **CSRF:** required.
- **Body (strict; unknown keys rejected with 400):**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | no | trimmed, 2–80 characters |
| `avatar` | enum or `null` | no | one of the 16 built-in gallery ids (`orbit`, `ripple`, `ember`, `prism`, `nova`, `kai`, `mira`, `leo`, `sage`, `dune`, `bloom`, `atlas`, `lumen`, `echo`, `ivy`, `sky`) to pick a local SVG avatar, or `null` to reset to the initials default. URLs, unknown ids, non-strings and the removed `avatarUrl` field are rejected with 400 |
| `timezone` | string | no | 1–64 chars, valid IANA timezone name |

Any subset may be sent. Email and password are not accepted here.
- **Success:** `200` → `{ "data": { "user": User } }` with updated fields.
- **Errors:** `400 VALIDATION_ERROR`; `401 UNAUTHORIZED`.

### `PATCH /api/auth/password`

- **Auth:** required. **CSRF:** required.
- **Body:**

| Field | Type | Required | Rules |
|---|---|---|---|
| `currentPassword` | string | yes | 1–72 chars |
| `newPassword` | string | yes | 8–72 chars; must differ from `currentPassword` |

- **Success:** `200` → `{ "data": { "user": User } }`; reissues the `stm_token` cookie so the current session stays signed in.
- **Errors:** `400 VALIDATION_ERROR` (including `Current password is incorrect` with `details.currentPassword`); `401 UNAUTHORIZED`.
- **Note:** existing sessions on other devices are not revoked.

---

## 4. Tasks

Router: `server/src/routes/task.routes.js` — all routes require auth and CSRF on non-GET. Task records contain `_id`, `userId`, `title`, `description`, `priority`, `priorityRank`, `status`, `dueDate`, `hasDueTime`, `completedAt`, `archivedAt`, `subtasks`, `recurrence`, `recurrenceSource`, `createdAt`, `updatedAt`.

Enums: `priority` = `low | medium | high | urgent`; `status` = `pending | in_progress | completed`; recurrence `freq` = `none | daily | weekly | monthly`.

### `GET /api/tasks`

- **Query parameters:**

| Param | Type | Required | Rules |
|---|---|---|---|
| `q` | string | no | trimmed, max 100; case-insensitive regex over `title` and `description` (regex characters escaped) |
| `status` | CSV string | no | comma-separated valid statuses, at least one (e.g. `pending,in_progress`) |
| `priority` | CSV string | no | comma-separated valid priorities, at least one |
| `dueFrom` | date string | no | sets `dueDate >= dueFrom` |
| `dueTo` | date string | no | sets `dueDate <= dueTo` |
| `archived` | `"true"` / `"false"` | no | `true` returns archived tasks (`archivedAt != null`); otherwise non-archived only |
| `sort` | enum | no | `dueDate`, `createdAt`, `updatedAt`, `priority`, `title` (default `createdAt`) |
| `dir` | `asc` / `desc` | no | default `desc`, except `sort=dueDate` defaults to `asc`; undated tasks sort last for due-date sorts |
| `limit` | integer | no | 1–200, default 100 |

- **Success:** `200` → `{ "data": { "tasks": [Task] } }`, filtered to the authenticated user only.
- **Errors:** `400 VALIDATION_ERROR`; `401`; `403` CSRF not applicable.

### `POST /api/tasks`

- **Body:**

| Field | Type | Required | Rules |
|---|---|---|---|
| `title` | string | yes | trimmed, 1–200 chars |
| `description` | string | no | trimmed, max 5000 chars |
| `priority` | enum | no | default `medium`; `priorityRank` is kept in sync |
| `status` | enum | no | default `pending`; if created `completed`, `completedAt` is set to now |
| `dueDate` | date string or `null` | no | ISO instant; date-only deadlines are stored at the end of the selected local day |
| `hasDueTime` | boolean | no | `false` marks a date-only deadline; defaults to `true` (and resets to `true` when a deadline is set without it, `false` when `dueDate` is `null`) |
| `subtasks` | array | no | max 50 items, each `{ title: trimmed 1–200 }` |
| `recurrence` | object or `null` | no | `{ freq?: enum (default none), interval?: int 1–30 (default 1), until?: date|null }` |

- **Success:** `201` → `{ "data": { "task": Task } }`.
- **Errors:** `400 VALIDATION_ERROR`; `401`.

### `GET /api/tasks/:id`

- **Params:** `id` ObjectId.
- **Success:** `200` → `{ "data": { "task": Task } }`.
- **Errors:** `400 VALIDATION_ERROR` (bad id); `404 NOT_FOUND` if missing or owned by another user.

### `PATCH /api/tasks/:id`

- **Body:** strict partial of the create fields **without `status`**. Unknown keys and `status` are rejected with `400`. At least one field must be provided. `null` is allowed for `dueDate` and `recurrence`.
- **Behavior:** updating `priority` resyncs `priorityRank`. Status must be changed through `PATCH /api/tasks/:id/status`. `hasDueTime` follows the same deadline rules as on create.
- **Success:** `200` → `{ "data": { "task": Task } }`.
- **Errors:** `400 VALIDATION_ERROR`; `401`; `404 NOT_FOUND`.

### `DELETE /api/tasks/:id`

- **Success:** `204` empty body. Deletes only the caller's task; subtasks are embedded and go with it.
- **Errors:** `400`; `401`; `404 NOT_FOUND`.

### `PATCH /api/tasks/:id/status`

- **Body:** `{ "status": "pending" | "in_progress" | "completed" }` (required; unknown keys stripped).
- **Behavior:** sets `status` and sets `completedAt` to now when completed, otherwise `null`. When a task transitions from a non-completed status to `completed` and has an active recurrence, the server creates the next occurrence once (`spawned` is that task or `null`). No further spawn if `recurrence.until` is exceeded or a child already exists.
- **Success:** `200` → `{ "data": { "task": Task, "spawned": Task | null } }`.
- **Errors:** `400`; `401`; `404 NOT_FOUND`.

### `PATCH /api/tasks/:id/archive`

- **Body:** `{ "archived": boolean }` (required).
- **Behavior:** sets `archivedAt` to now or `null`.
- **Success:** `200` → `{ "data": { "task": Task } }`.
- **Errors:** `400`; `401`; `404`.

### `POST /api/tasks/:id/subtasks`

- **Body:** `{ "title": string }` required, trimmed 1–200 chars.
- **Success:** `201` → `{ "data": { "task": Task } }` (the updated parent).
- **Errors:** `400`; `401`; `404` (task not found or not owned).

### `PATCH /api/tasks/:id/subtasks/:subtaskId`

- **Params:** `id` ObjectId, `subtaskId` ObjectId.
- **Body:** `{ "title"?: string (trimmed 1–200), "done"?: boolean }`; at least one key required. Unknown keys stripped.
- **Success:** `200` → `{ "data": { "task": Task } }`.
- **Errors:** `400`; `401`; `404 NOT_FOUND` for missing/foreign task or missing subtask.

### `DELETE /api/tasks/:id/subtasks/:subtaskId`

- **Params:** `id`, `subtaskId` ObjectIds.
- **Success:** `200` → `{ "data": { "task": Task } }` (the updated parent, not `204`).
- **Errors:** `400`; `401`; `404`.

---

## 5. Statistics

Router: `server/src/routes/stats.routes.js` — auth required; read-only (`GET`). Every aggregate filters by the authenticated `userId` and excludes archived tasks.

### `GET /api/stats/summary`

- **Query parameters:**

| Param | Type | Required | Rules |
|---|---|---|---|
| `from` | date string | no | start of the "today" window; defaults to server-local start of today |
| `to` | date string | no | end of the "today" window; defaults to server-local end of today |
| `tz` | IANA timezone | no | default `UTC`; invalid/unrecognized or offset strings → `400` |
| `days` | integer | no | 1–30, default 7; length of the completion trend |

- **Success:** `200`

```json
{
  "data": {
    "total": 12,
    "open": 4,
    "pending": 3,
    "inProgress": 1,
    "completed": 7,
    "overdue": 1,
    "dueToday": 2,
    "upcoming": 3,
    "trend": [
      { "date": "2026-12-10", "completed": 0 },
      { "date": "2026-12-11", "completed": 2 }
    ]
  }
}
```

- **Semantics:** `total` = non-archived tasks; `open` = non-archived tasks with status `pending` or `in_progress`; `pending` and `inProgress` split that open count by status; `overdue` = open tasks with `dueDate < now` (date-only deadlines count only after their local day ends; completed tasks are never overdue); `dueToday` = non-archived tasks with `dueDate` within `[from, to]`; `upcoming` = open tasks with `dueDate` within `[now, now + 7 days]`; `trend` has `days` gap-filled entries keyed by local date in `tz`, ending on the `to` day.
- **Errors:** `400 VALIDATION_ERROR` (including invalid `tz`); `401`.

### `GET /api/stats/report`

- **Query parameters (required):** `from` and `to` as `YYYY-MM-DD` local calendar dates, `from <= to`, inclusive span at most 32 days (difference ≤ 31 days); optional `tz` IANA timezone (default `UTC`; invalid → `400`).
- **Success:** `200`

```json
{
  "data": {
    "from": "2026-12-09",
    "to": "2026-12-15",
    "tz": "Asia/Kolkata",
    "totals": {
      "tasksCompleted": 4,
      "tasksCreated": 6,
      "focusMinutes": 75,
      "focusSessions": 2,
      "habitsChecked": 5
    },
    "days": [
      {
        "date": "2026-12-09",
        "tasksCompleted": 1,
        "tasksCreated": 2,
        "focusMinutes": 25,
        "focusSessions": 1,
        "habitsChecked": 1
      }
    ]
  }
}
```

- **Semantics:** one gap-filled bucket per local date from `from` through `to`. Task instants (`completedAt`, `createdAt`) and focus session `endedAt` are bucketed in `tz`; habit check-ins match the `date` string range. Archived tasks are excluded; other users' data never appears.
- **Errors:** `400 VALIDATION_ERROR` (missing/invalid dates, range > 32 days, invalid `tz`); `401`.

---

## 6. Notes

Router: `server/src/routes/note.routes.js` — auth required. Note fields: `_id`, `userId`, `title`, `content` (Markdown), `folderId` (ObjectId or `null`), `tags` (lowercase unique strings), `pinned` (boolean), `archivedAt`, `createdAt`, `updatedAt`.

### `GET /api/notes`

- **Query:** `q` (trimmed max 100; case-insensitive regex over `title`, `content`, `tags`), `folderId` (ObjectId or the literal `none` to select notes with `folderId: null`), `tag` (trimmed max 30; matched lowercased), `archived` (`true`/`false`; default non-archived), `limit` (1–200, default 100).
- **Ordering:** pinned notes first, then newest `updatedAt`.
- **Success:** `200` → `{ "data": { "notes": [Note] } }`.
- **Errors:** `400`; `401`.

### `GET /api/notes/tags`

- **Success:** `200` → `{ "data": { "tags": ["work", "ideas"] } }` — distinct tags on the caller's non-archived notes, sorted alphabetically.
- **Errors:** `401`.

### `POST /api/notes`

- **Body (non-strict; unknown keys stripped):**

| Field | Type | Required | Rules |
|---|---|---|---|
| `title` | string | no | trimmed, max 200, default `""` |
| `content` | string | no | max 100,000, default `""` |
| `folderId` | ObjectId or `null` | no | must exist and be owned by the caller, otherwise `404` |
| `tags` | string[] | no | max 10; each trimmed 1–30; lowercased and de-duplicated |
| `pinned` | boolean | no | default `false` |

- **Success:** `201` → `{ "data": { "note": Note } }`.
- **Errors:** `400`; `401`; `404` (`Folder not found` for a foreign/missing folder).

### `GET /api/notes/:id`

- **Params:** `id` ObjectId.
- **Success:** `200` → `{ "data": { "note": Note } }`.
- **Errors:** `400`; `401`; `404 NOT_FOUND`.

### `PATCH /api/notes/:id`

- **Body:** strict partial of the create fields; at least one key required; unknown keys rejected with `400`. `folderId: null` moves the note to Unfiled. When `folderId` is provided, ownership is checked.
- **Success:** `200` → `{ "data": { "note": Note } }`.
- **Errors:** `400`; `401`; `404` (note or folder).

### `DELETE /api/notes/:id`

- **Success:** `204` empty body.
- **Errors:** `400`; `401`; `404`.

### `PATCH /api/notes/:id/archive`

- **Body:** `{ "archived": boolean }` required.
- **Behavior:** sets `archivedAt` to now or `null`.
- **Success:** `200` → `{ "data": { "note": Note } }`.
- **Errors:** `400`; `401`; `404`.

---

## 7. Folders

Router: `server/src/routes/folder.routes.js` — auth required. One `Folder` collection is shared by notes and documents. Folder fields: `_id`, `userId`, `name`, `createdAt`, `updatedAt`. Names are unique per user case-insensitively (`{ userId, name }` unique index with strength-2 collation); duplicates return `409 CONFLICT` (`A folder with that name already exists`).

### `GET /api/folders`

- **Success:** `200` → `{ "data": { "folders": [Folder] } }`, sorted alphabetically by name (case-insensitive locale compare).
- **Errors:** `401`.

### `POST /api/folders`

- **Body:** `{ "name": string }` required, trimmed 1–60 chars.
- **Success:** `201` → `{ "data": { "folder": Folder } }`.
- **Errors:** `400`; `401`; `409`.

### `PATCH /api/folders/:id`

- **Params:** `id` ObjectId. **Body:** `{ "name": string }` required, trimmed 1–60 chars.
- **Success:** `200` → `{ "data": { "folder": Folder } }`.
- **Errors:** `400`; `401`; `404`; `409` (another folder of the same user already has that name).

### `DELETE /api/folders/:id`

- **Success:** `204` empty body.
- **Behavior:** first detaches the caller's notes and documents whose `folderId` matches (sets `folderId: null`), then deletes the folder. Notes and documents always survive; they become Unfiled.
- **Errors:** `400`; `401`; `404`.

---

## 8. Documents

Router: `server/src/routes/document.routes.js` — auth required. Document fields: `_id`, `userId`, `title`, `contentHtml` (TipTap HTML), `contentText` (server-derived plain text used for search), `folderId`, `archivedAt`, `createdAt`, `updatedAt`.

### `GET /api/documents`

- **Query:** `q` (trimmed max 100; case-insensitive regex over `title` and server-derived `contentText`), `folderId` (ObjectId or `none`), `archived` (`true`/`false`), `limit` (1–200, default 100).
- **Ordering:** newest `updatedAt` first.
- **Success:** `200` → `{ "data": { "documents": [Document] } }`.
- **Errors:** `400`; `401`.

### `POST /api/documents`

- **Body (non-strict; unknown keys stripped):**

| Field | Type | Required | Rules |
|---|---|---|---|
| `title` | string | no | trimmed, max 200, default `""` |
| `contentHtml` | string | no | max 500,000 chars, default `""` |
| `folderId` | ObjectId or `null` | no | must exist and be owned by the caller, otherwise `404` |

- **Behavior:** `contentText` is always derived on the server from `contentHtml`; it is never accepted from the client.
- **Success:** `201` → `{ "data": { "document": Document } }`.
- **Errors:** `400`; `401`; `404` (folder).

### `GET /api/documents/:id`

- **Success:** `200` → `{ "data": { "document": Document } }`.
- **Errors:** `400`; `401`; `404`.

### `PATCH /api/documents/:id`

- **Body:** strict partial of the create fields; at least one key required; unknown keys rejected with `400`. If `contentHtml` is present, `contentText` is recomputed.
- **Success:** `200` → `{ "data": { "document": Document } }`.
- **Errors:** `400`; `401`; `404` (document or folder).

### `DELETE /api/documents/:id`

- **Success:** `204` empty body.
- **Errors:** `400`; `401`; `404`.

### `PATCH /api/documents/:id/archive`

- **Body:** `{ "archived": boolean }` required.
- **Success:** `200` → `{ "data": { "document": Document } }`.
- **Errors:** `400`; `401`; `404`.

---

## 9. Habits

Router: `server/src/routes/habits.routes.js` — auth required. Habits have `userId`, `name`, timestamps; check-ins are separate `HabitLog` rows `{ userId, habitId, date: "YYYY-MM-DD" }` with a unique `{ habitId, date }` index. Habit names are unique per user case-insensitively; duplicates return `409 CONFLICT` (`A habit with that name already exists`).

### `GET /api/habits`

- **Query:** optional `from` and `to` strict `YYYY-MM-DD`; if both are given, `from <= to`.
- **Success:** `200` → `{ "data": { "habits": [HabitWithCheckins] } }`, ordered by creation (`createdAt` ascending). Each item is:

```json
{
  "_id": "...",
  "name": "Read 20 minutes",
  "createdAt": "2026-12-01T10:00:00.000Z",
  "updatedAt": "2026-12-01T10:00:00.000Z",
  "checkins": ["2026-12-15", "2026-12-16"]
}
```

`checkins` only includes dates within `from`/`to` when a range is supplied.
- **Errors:** `400`; `401`.

### `POST /api/habits`

- **Body (strict):** `{ "name": string }` required, trimmed 1–80 chars.
- **Success:** `201` → `{ "data": { "habit": Habit } }`.
- **Errors:** `400`; `401`; `409`.

### `DELETE /api/habits/:id`

- **Params:** `id` ObjectId.
- **Behavior:** deletes the caller's habit and then deletes all of its `HabitLog` check-ins (cascade); both are scoped by `userId`.
- **Success:** `204` empty body.
- **Errors:** `400`; `401`; `404`.

### `PATCH /api/habits/:id/checkins`

- **Params:** `id` ObjectId. **Body (strict):** `{ "date": "YYYY-MM-DD", "done": boolean }`, both required; date must be a real calendar date.
- **Behavior:** verifies the habit belongs to the caller (`404` otherwise). `done: true` idempotently upserts one log for that date (the unique index absorbs duplicate-key races); `done: false` deletes the log for that date if present.
- **Success:** `200` → `{ "data": { "habitId": "...", "date": "2026-12-16", "done": true } }`.
- **Errors:** `400`; `401`; `404`.

---

## 10. Focus sessions

Router: `server/src/routes/focus.routes.js` — auth required. `FocusSession` fields: `_id`, `userId`, `minutes`, `endedAt`, `createdAt`, `updatedAt`.

### `POST /api/focus/sessions`

- **Body (strict):** `{ "minutes": integer }` required, 1–180; unknown keys rejected.
- **Behavior:** stores a completed session for the authenticated user with `endedAt = now`.
- **Success:** `201` → `{ "data": { "session": FocusSession } }`.
- **Errors:** `400`; `401`.

There is no endpoint to list, edit or delete focus sessions; they are read only through `GET /api/stats/report`.

---

## 11. AI Assistant

Router: `server/src/routes/ai.routes.js` — all routes require auth; non-GET routes require CSRF. AI output is validated with Zod before storage. **No endpoint here modifies tasks, notes or documents.** Chat returns text and/or proposals that the client applies through the normal CRUD endpoints only after explicit user confirmation.

`POST /api/ai/chat` is additionally rate-limited per user by an in-memory limiter: default 20 requests per 60-second window and 200 requests per UTC day (`AI_RATE_LIMIT_MAX`, `AI_RATE_LIMIT_WINDOW_MS`, `AI_DAILY_LIMIT`). Exceeding either returns `429 RATE_LIMITED` with a `Retry-After` header in seconds (daily limit resets at 00:00 UTC). Counts reset on server restart and are per process.

**Ask-mode intent routing (`mode=ask`, `action=ask`):** the server classifies the message before selecting context (`server/src/services/ai/intent.js`). Feature questions use only the server-owned catalog of the 15 implemented features (`features.js`: Smart Task Maker overview, Avatar Gallery, Settings and the 12 module features), so they need no workspace data and work on an empty workspace. Workspace questions load only the matching scope (`loadWorkspaceAnswer`): open-task count, up to 15 open/today/tomorrow/overdue/completed tasks, note/document search results, or the latest 5 owned notes for `Summarize my notes.` General questions receive no workspace data. Create-task, create-note and create-document requests return the normal confirm-first proposals. Free-text writing requests such as `Correct my grammar: …` or `Summarize this paragraph: …` route to the grammar/summarize flow; a writing request without text asks for the text instead of guessing. Requests to change the status of an existing task or to move, rename, archive, restore or delete existing items are not supported from chat and receive an honest limitation reply. Ambiguous messages receive one clarification question. Stub and OpenAI-compatible providers receive the same intent-specific system prompt and scoped input. Inline writing requests that route to grammar/summarize follow the live-only rule below.

**Grammar and summary styles (`variant`):** `grammar` accepts `basic` (Basic Correction, default), `professional`, `natural`, `simple` (Simple English). `summarize` accepts `short` (Short Summary, default), `detailed`, `bullets` (Bullet Summary), `simple` (Simple Summary), `academic` (Academic Summary). `variant` is rejected with 400 for any other action. Grammar/summary replies store a structured text result (`result: { kind: "text", label: "Corrected text" | "Summary", text, original, variant }`) in addition to `content`, so the client can render the result separately, copy it, toggle the original, or place it back in the composer. An empty summary source returns `400 VALIDATION_ERROR` (`Provide text or a note to summarize`). **Live-only:** grammar and summarize are sent to the configured provider only when it is live (`AI_PROVIDER=openai-compatible` with `AI_API_KEY`); with the stub or a keyless provider the endpoint returns `503 AI_NOT_CONFIGURED` before calling the provider or saving a conversation. A grammar result identical to the input (after trimming) is rejected with `502 AI_UNCHANGED` and nothing is stored. All 4 grammar modes and 5 summary modes send distinct mode instructions (`services/ai/prompts.js`).

### `GET /api/ai/status`

- **Auth:** required. **CSRF:** not applicable.
- **Success:** `200` → `{ "data": { "status": { "provider", "mode", "live", "model", "missing", "message", "setup" } } }`.
  - `provider`: `stub` or `openai-compatible`.
  - `mode`: `demo` (`AI_PROVIDER=stub`, the default), `unconfigured` (`openai-compatible` without `AI_API_KEY`), or `live` (`openai-compatible` with a key).
  - `live`: boolean; `model`: configured model name (or `null` for stub); `missing`: env names still needed; `message` / `setup`: safe user-facing explanation.
  - Never includes `AI_API_KEY`, `AI_BASE_URL` or any credential.
- **Errors:** `401 UNAUTHORIZED`.

### `POST /api/ai/chat`

- **Body (strict; unknown keys rejected):**

| Field | Type | Required | Rules |
|---|---|---|---|
| `mode` | enum | yes | `ask`, `write`, `plan`, `workspace` |
| `action` | enum | yes | must belong to `mode` (see table) |
| `message` | string | conditional | trimmed, max 4000; required for actions not listed as optional below |
| `variant` | enum | no | output style for `grammar` (`basic`, `professional`, `natural`, `simple`) or `summarize` (`short`, `detailed`, `bullets`, `simple`, `academic`); defaults to the first style; invalid for the action → `400` |
| `conversationId` | ObjectId | no | continue an existing conversation owned by the caller; foreign/missing → `404` |
| `noteId` | ObjectId | no | note owned by caller; used by `summarize` |
| `taskId` | ObjectId | no | task owned by caller; used by `breakdown`; foreign/missing → `404` |
| `noteIds` | ObjectId[] | no | 1–10 owned notes; used by `notes_to_tasks`; any foreign/missing → `404` |
| `dayFrom` | date string | no | optional window passed to `schedule` task loading |
| `dayTo` | date string | no | must be after `dayFrom` if both are present |
| `date` | string | no | strict `YYYY-MM-DD`; schedule day, defaults to today in the user's timezone |

**Mode → action mapping and message rules:**

| Mode | Actions | Optional message? |
|---|---|---|
| `ask` | `ask` | no |
| `write` | `note`, `document`, `grammar`, `summarize` | `summarize` optional only when `noteId` is supplied |
| `plan` | `tasks`, `breakdown`, `schedule` | `breakdown` optional only when `taskId` is supplied; `schedule` always optional |
| `workspace` | `search`, `notes_to_tasks` | `notes_to_tasks` always optional (uses latest 15 non-archived notes when no `noteIds`) |

Additional service rules: `notes_to_tasks` with no available notes returns `400 VALIDATION_ERROR` (`No notes available to convert. Create a note first.`). `summarize` with no message and no non-empty `noteId` content returns `400 VALIDATION_ERROR` (`Provide text or a note to summarize`). An invalid `date` returns `400`. A mismatch between `variant` and `action` returns `400`.

- **Behavior:** in `ask` mode, intent is classified first and only the intent-scoped input is prepared (see Ask-mode intent routing above); other modes run their own narrow read-only lookups. Inline writing requests in `ask` mode that carry text are routed to `grammar` or `summarize` with the matching action stored on the assistant message. The server sends server-built context/history to the configured provider (`stub` default, or `openai-compatible`), validates the provider's JSON output and proposal payloads, appends the user and assistant messages to the conversation (new conversation if `conversationId` is omitted), keeps at most the latest 100 messages, accumulates `usage`, and returns the saved conversation. The last 10 messages (up to 1500 chars each) are sent back as history. The title comes from the first user message (≤60 chars). Grammar and summarize results use `{ kind: "text", label, text, original, variant }`; summary source is capped at 12,000 characters of input context.
- **Proposal types and `data` shapes:** `create_tasks` `{ tasks: [{ title, description, priority, dueDate|null, subtasks: [{ title }], sourceNoteTitle? }] }`; `add_subtasks` `{ taskId, taskTitle, subtasks: [string] }`; `create_note` `{ title, content }`; `create_document` `{ title, contentHtml }` (sanitized). Proposal objects carry `{ id, type, label, data, appliedAt: null }`.
- **Success:** `200` → `{ "data": { "conversation": AiConversation } }`.
- **Errors:** `400 VALIDATION_ERROR`; `401`; `403`; `404 NOT_FOUND` (foreign/missing conversation, note, task or picked notes); `429 RATE_LIMITED` (`Retry-After`); `502 AI_INVALID_OUTPUT`, `AI_UNAVAILABLE`, `AI_PROVIDER_ERROR` or `AI_UNCHANGED` (grammar); `503 AI_NOT_CONFIGURED` (including grammar/summarize on the stub); `504 AI_TIMEOUT`.

### `GET /api/ai/conversations`

- **Success:** `200` → `{ "data": { "conversations": [{ "_id", "title", "mode", "usage", "createdAt", "updatedAt" }] } }` — the caller's latest 50 conversations, newest `updatedAt` first.
- **Errors:** `401`.

### `GET /api/ai/conversations/:id`

- **Params:** `id` ObjectId.
- **Success:** `200` → `{ "data": { "conversation": AiConversation } }` (full thread with messages, results, proposals and usage).
- **Errors:** `400`; `401`; `404 NOT_FOUND` if missing or owned by another user.

### `DELETE /api/ai/conversations/:id`

- **Params:** `id` ObjectId.
- **Success:** `204` empty body. Does not affect tasks, notes or documents already applied from the conversation.
- **Errors:** `400`; `401`; `404`.

### `POST /api/ai/conversations/:id/proposals/:proposalId/apply`

- **Params:** `id` ObjectId; `proposalId` string 1–100 chars (the UUID generated by the server).
- **Request body:** none.
- **Behavior:** marks the proposal's `appliedAt` after the client has applied it through normal CRUD endpoints. Idempotent: calling it again for an already-applied proposal returns the conversation unchanged. Returns `404 NOT_FOUND` if the conversation or proposal is not found for the caller.
- **Success:** `200` → `{ "data": { "conversation": AiConversation } }`.
- **Errors:** `400`; `401`; `404`.
- **Limitation:** applying a proposal is sequential on the client and not transactional; a failure partway leaves earlier items created and the proposal unapplied.

---

## 12. Route index (implemented)

| Method | Path | Auth |
|---|---|---|
| GET | `/api/health` | public |
| POST | `/api/auth/register` | public (rate-limited) |
| POST | `/api/auth/login` | public (rate-limited) |
| POST | `/api/auth/logout` | public |
| GET | `/api/auth/me` | required |
| PATCH | `/api/auth/profile` | required |
| PATCH | `/api/auth/password` | required |
| GET | `/api/tasks` | required |
| POST | `/api/tasks` | required |
| GET | `/api/tasks/:id` | required |
| PATCH | `/api/tasks/:id` | required |
| DELETE | `/api/tasks/:id` | required |
| PATCH | `/api/tasks/:id/status` | required |
| PATCH | `/api/tasks/:id/archive` | required |
| POST | `/api/tasks/:id/subtasks` | required |
| PATCH | `/api/tasks/:id/subtasks/:subtaskId` | required |
| DELETE | `/api/tasks/:id/subtasks/:subtaskId` | required |
| GET | `/api/stats/summary` | required |
| GET | `/api/stats/report` | required |
| GET | `/api/notes` | required |
| POST | `/api/notes` | required |
| GET | `/api/notes/tags` | required |
| GET | `/api/notes/:id` | required |
| PATCH | `/api/notes/:id` | required |
| DELETE | `/api/notes/:id` | required |
| PATCH | `/api/notes/:id/archive` | required |
| GET | `/api/folders` | required |
| POST | `/api/folders` | required |
| PATCH | `/api/folders/:id` | required |
| DELETE | `/api/folders/:id` | required |
| GET | `/api/documents` | required |
| POST | `/api/documents` | required |
| GET | `/api/documents/:id` | required |
| PATCH | `/api/documents/:id` | required |
| DELETE | `/api/documents/:id` | required |
| PATCH | `/api/documents/:id/archive` | required |
| GET | `/api/habits` | required |
| POST | `/api/habits` | required |
| DELETE | `/api/habits/:id` | required |
| PATCH | `/api/habits/:id/checkins` | required |
| POST | `/api/focus/sessions` | required |
| GET | `/api/ai/status` | required |
| POST | `/api/ai/chat` | required (AI rate limit) |
| GET | `/api/ai/conversations` | required |
| GET | `/api/ai/conversations/:id` | required |
| DELETE | `/api/ai/conversations/:id` | required |
| POST | `/api/ai/conversations/:id/proposals/:proposalId/apply` | required |

Every non-`GET` route above also requires the CSRF header described in §1.
