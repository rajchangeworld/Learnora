# Learnora — Architecture

> Your Learning Journey Starts Here.

This document is the source of truth for how Learnora is put together. It covers the
system shape, folder layout, data model, API surface, design system, roadmap and the
main technical risks. Update it when a decision changes.

---

## 1. Product in one paragraph

Learnora is a school learning and exam-prep platform for Indian students in Classes 1–12
across CBSE, CISCE, State Boards and other recognised boards. Students pick their board,
state, medium, class and session once; every page after that is filtered to exactly
their syllabus. Admins run a CMS where every content item moves through a review
workflow and carries its source and licence, so nothing unverified is ever shown as
official. The architecture supports all of India on day one; content is rolled out
board by board.

---

## 2. System overview

```
┌──────────────────────────┐        HTTPS / JSON        ┌───────────────────────────┐
│  frontend/ (React SPA)   │  ───────────────────────▶  │  backend/ (Express API)   │
│  Vite · TS · Tailwind    │   /api/*  (Bearer JWT)     │  TS · Zod · Mongoose      │
│  React Router            │  ◀───────────────────────  │  RBAC · rate limits       │
└──────────────────────────┘                            └──────┬─────────────┬──────┘
                                                               │             │
                                                     ┌─────────▼───┐  ┌──────▼────────┐
                                                     │  MongoDB    │  │ File storage  │
                                                     │  (Atlas)    │  │ local → S3/R2 │
                                                     └─────────────┘  └───────────────┘
```

Key decisions and why:

| Decision | Reason |
|---|---|
| Separate `frontend/` and `backend/` packages | Independent deploys; the same API will later serve a React Native app. |
| REST, versionable under `/api` | Simple to cache, test and document; fits the module list in the spec. |
| Modular monolith on the backend (`src/modules/<name>`) | One deployable, but each module (education, content, exams, news…) owns its model, schema, service and routes, so it can be split out later if needed. |
| Zod for every request body/query | One place for validation; types are inferred from schemas, so routes and validation can't drift apart. |
| Database-driven education hierarchy | Boards, states, mediums, sessions and syllabi are rows, not code. Adding a state board is admin work, not a deploy. |
| One `StudyMaterial` collection with a `kind` field | Detailed/short/revision notes, worksheets, formula sheets, diagrams and PDFs share 90% of their fields (hierarchy refs, source, licence, workflow). A discriminator avoids 11 near-identical collections. |
| Content workflow on every content model | `draft → under_review → verified → published → archived`. Public APIs only ever return `published`. |
| Server-authoritative exam engine | Timer, scoring and answer keys live on the server. The client never receives correct answers before submission. |
| Storage behind an interface | `LocalStorage` in development, `S3Storage` (S3 / Cloudflare R2) in production, without touching callers. |
| MongoDB text indexes for search first | Zero extra infrastructure. Swap in Atlas Search or Meilisearch once content volume demands it. |

---

## 3. Folder structure

```
learnora/
├── README.md
├── PROGRESS.md                  # development checklist
├── docs/ARCHITECTURE.md         # this file
├── backend/
│   ├── .env.example
│   ├── src/
│   │   ├── server.ts            # boot: connect DB, start HTTP, graceful shutdown
│   │   ├── app.ts               # express app factory (used by tests too)
│   │   ├── config/env.ts        # validated environment (Zod)
│   │   ├── config/db.ts         # mongoose connection
│   │   ├── lib/                 # ApiError, asyncHandler, pagination, logger, storage
│   │   ├── middleware/          # validate, errorHandler, notFound, auth, rbac, rateLimit
│   │   ├── shared/              # reusable mongoose sub-schemas (workflow, source)
│   │   ├── modules/
│   │   │   ├── education/       # Board, Jurisdiction, Medium, Session, Subject, Syllabus…
│   │   │   ├── auth/            # (Phase 2) register, login, reset, refresh
│   │   │   ├── users/           # (Phase 2) profile, preferences, guardian consent
│   │   │   ├── content/         # (Phase 4) StudyMaterial, Video, Bookmark
│   │   │   ├── papers/          # (Phase 5) QuestionPaper
│   │   │   ├── exams/           # (Phase 6) Question, Test, TestAttempt, grading
│   │   │   ├── news/            # (Phase 7) Announcement
│   │   │   ├── admin/           # (Phase 8) CMS, ContentVersion, AdminActivity
│   │   │   └── engagement/      # (Phase 9) StudyPlan, Doubt, Notification, search
│   │   └── scripts/seed.ts      # reference data (boards, states/UTs, mediums)
│   └── tests/
└── frontend/
    ├── index.html
    ├── src/
    │   ├── main.tsx
    │   ├── app/router.tsx        # all routes, lazy-loaded pages
    │   ├── styles/index.css      # Tailwind + design tokens
    │   ├── lib/api.ts            # typed fetch client, error normalisation
    │   ├── lib/useApi.ts         # small data-fetching hook
    │   ├── components/ui/        # Button, Card, Badge, Skeleton, EmptyState, Container…
    │   ├── components/layout/    # PublicLayout, Navbar, Footer, (StudentLayout, AdminLayout)
    │   ├── features/<feature>/   # feature-specific components + hooks
    │   └── pages/                # route-level screens
    └── public/                   # robots.txt, favicon
```

Each backend module follows the same shape:

```
modules/education/
├── board.model.ts        # mongoose schema + indexes
├── education.schemas.ts  # zod request schemas
├── education.service.ts  # queries / business rules (no req/res)
├── education.routes.ts   # express router: validate → service → respond
```

---

## 4. Data model

### 4.1 Education hierarchy

The spec lists Country → Board → State → Medium → Class → Session → Subject → Syllabus →
Unit → Chapter → Topic → Material. Several of those are *filters* rather than parents,
so they are modelled as references on a single anchor — the **SyllabusVersion** —
instead of eleven nested collections.

```
Jurisdiction (state / UT / national)
     ▲
     │ jurisdiction
Board ──────────────┬──────────────┬───────────────────────┐
  │ board           │ board        │ board                 │
AcademicSession   Subject ◀───── (board, classLevel, stream, code)
  │                 │
  └──────┐   ┌──────┘
         ▼   ▼
     SyllabusVersion  (subject + session + medium, sourceUrl, status)
            │
          Unit  (optional grouping, ordered)
            │
         Chapter (syllabusVersion, unit?, order, slug)
            │
          Topic  (chapter, order)
            │
   StudyMaterial / Video / Question / Test  (refs chapter, topic?)
```

Why this shape:

* **Chapters can never mix between boards.** A chapter belongs to exactly one
  SyllabusVersion, which belongs to exactly one board's subject, session and medium.
* **Syllabus changes are versions, not edits.** When CBSE revises a syllabus for a new
  session, admins clone the previous SyllabusVersion and edit it; past test attempts
  still point to the chapters they were taken against.
* **Medium is part of the syllabus, not the subject.** A Maharashtra board subject in
  Marathi and English medium has two SyllabusVersions with independently translated
  chapters, which is how the boards actually publish them.
* `ClassLevel` is a number 1–12 (plus `stream` for 11–12), not a collection; the set of
  classes a board offers lives on `Board.classes`.

### 4.2 Collections

| Model | Key fields | Important indexes |
|---|---|---|
| **Jurisdiction** | `name`, `code` (e.g. `MH`), `type` (`national`/`state`/`union_territory`), `slug` | `code` unique, `slug` unique |
| **Board** | `name`, `abbreviation`, `slug`, `category` (`central`/`state`/`other`), `jurisdiction`→, `officialWebsite`, `classes[]`, `mediums[]`→, `streams[]`, `availability` (`live`/`coming_soon`/`hidden`), `examPattern` (free-form), `verification` | `slug` unique, `{category, availability}`, `jurisdiction` |
| **Medium** | `name` (English), `nativeName`, `code` (ISO 639-1 e.g. `hi`), `script` | `code` unique |
| **AcademicSession** | `board`→, `label` (`2025-26`), `startDate`, `endDate`, `isCurrent` | `{board, label}` unique |
| **Subject** | `board`→, `name`, `code`, `classLevel`, `stream?`, `isElective`, `icon` | `{board, classLevel, code}` unique |
| **SyllabusVersion** | `subject`→, `session`→, `medium`→, `title`, `sourceUrl`, `notes`, `workflow` | `{subject, session, medium}` unique |
| **Unit** | `syllabusVersion`→, `title`, `order` | `{syllabusVersion, order}` |
| **Chapter** | `syllabusVersion`→, `unit?`→, `title`, `slug`, `order`, `summary`, `contentStats` (cached counts) | `{syllabusVersion, order}`, `{syllabusVersion, slug}` unique |
| **Topic** | `chapter`→, `title`, `order` | `{chapter, order}` |
| **User** | `name`, `email`, `passwordHash` (`select:false`), `role`, `status`, `dob?`/`ageBand`, `guardian{email, consentAt}` , `preferences{board, jurisdiction, medium, classLevel, session, stream, subjects[]}` | `email` unique |
| **Role** | `key`, `permissions[]` | `key` unique |
| **StudyMaterial** | `kind` (`detailed_notes`/`short_notes`/`revision_notes`/`definitions`/`important_questions`/`qna`/`worksheet`/`formula_sheet`/`diagram`/`pdf`), `chapter`→, `topic?`→, `title`, `body` (sanitised rich text / blocks), `file?`, `source`, `workflow`, `access` (`free`/`premium`) | `{chapter, kind, workflow.status}`, text(`title`, `body`) |
| **Video** | `youtubeId`, `playlistId?`, `title`, `description`, `chapter`→, `topic?`, `medium`→, `source`, `workflow` | `{chapter, workflow.status}` |
| **QuestionPaper** | `board`→, `subject`→, `classLevel`, `year`, `examType` (`board`/`sample`/`compartment`/`practice`), `medium`→, `file`, `solutionFile?`, `markingSchemeFile?`, `isOfficial`, `source`, `lastVerifiedAt`, `workflow` | `{board, classLevel, subject, year}` |
| **Question** | `type` (`single`/`multiple`/`true_false`/`fill_blank`/`match`/`short`/`long`/`numerical`), `stem`, `options[]`, `answer` (**`select:false`**), `explanation` (`select:false`), `marks`, `difficulty`, `chapter`→, `topic?`, `tags`, `source`, `workflow` | `{chapter, type}`, `{topic}` |
| **Test** | `title`, `category` (`topic`/`chapter`/`subject`/`full`/`daily`/`weekly`/`mock`/`pyq`), `scope` (refs), `sections[{title, questions[{question→, marks, negativeMarks}]}]`, `durationMinutes`, `shuffle`, `maxAttempts`, `access`, `workflow` | `{category, scope.subject}` |
| **TestAttempt** | `test`→, `user`→, `status` (`in_progress`/`submitted`/`auto_submitted`/`evaluated`), `startedAt`, `deadlineAt`, `submittedAt`, `questionOrder[]`, `responses[{question, value, markedForReview, savedAt}]`, `result{total, obtained, correct, incorrect, unattempted, byTopic[], byChapter[]}`, `pendingManualReview` | `{user, test, status}`, `{user, createdAt}` |
| **Announcement** | `title`, `summary` (own words, never a copied article), `board`→, `category`, `publishedAt`, `officialUrl` (required), `attachmentUrl?`, `verification{status, checkedAt, checkedBy}`, `workflow` | `{board, category, publishedAt}` |
| **Bookmark** | `user`→, `targetType`, `targetId` | `{user, targetType, targetId}` unique |
| **ChapterProgress** | `user`→, `chapter`→, `status` (`not_started`/`in_progress`/`completed`), `lastViewedAt` | `{user, chapter}` unique |
| **StudyPlan / StudyTask** | plan per user + dated tasks referencing chapters | `{user, date}` |
| **Doubt / DoubtReply** | question text + context refs; replies by teachers/admins | `{status, createdAt}`, `{user}` |
| **Notification** | `user`→ (or broadcast audience), `type`, `title`, `link`, `readAt` | `{user, readAt, createdAt}` |
| **ContentVersion** | `entityType`, `entityId`, `version`, `snapshot`, `changedBy`, `changeNote` | `{entityType, entityId, version}` unique |
| **AdminActivity** | `actor`→, `action`, `entityType`, `entityId`, `meta`, `ip` | `{actor, createdAt}`, TTL optional |

### 4.3 Shared sub-documents

Every content model embeds the same two blocks (`backend/src/shared/`):

```ts
source: {
  kind: 'official' | 'licensed' | 'original' | 'public_resource' | 'sample',
  name: string,            // "CBSE Academic", "Learnora Editorial"
  url?: string,
  license: 'official_public' | 'cc_by' | 'cc_by_sa' | 'licensed' | 'original' | 'unknown',
  isSample: boolean        // true → always labelled "Sample content" in the UI
}
workflow: {
  status: 'draft' | 'under_review' | 'verified' | 'published' | 'archived',
  createdBy, reviewedBy?, verifiedBy?, publishedBy?,
  verifiedAt?, publishedAt?, version: number
}
```

Rules enforced in services, not just the UI:

* Public/student queries add `workflow.status: 'published'` automatically.
* An item cannot move to `published` unless it was `verified`, and `license !== 'unknown'`.
* Only roles with `content:publish` can publish; `content:verify` is separate from authoring.
* Every update writes a `ContentVersion` snapshot and an `AdminActivity` row.

### 4.4 Content availability (no misleading empty sections)

`Chapter.contentStats` caches published counts per kind
(`{detailed_notes: 1, videos: 3, questions: 40, …}`) and is recomputed when content is
published or archived. The UI uses it to show "Notes coming soon" instead of an empty tab,
and boards use `availability: 'coming_soon'` so they appear in the directory honestly
without pretending content exists.

---

## 5. API plan

All responses use one envelope:

```jsonc
// success
{ "data": ..., "meta": { "page": 1, "limit": 20, "total": 134, "totalPages": 7 } }
// error
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid request", "details": [...] } }
```

Lists are paginated (`?page=&limit=`, max 100) and filterable by hierarchy ids.

| Module | Endpoints | Access |
|---|---|---|
| Health | `GET /api/health` | public |
| Auth | `POST /api/auth/register`, `/login`, `/logout`, `/refresh`, `/forgot-password`, `/reset-password`, `GET /api/auth/me` | public / authed |
| Reference | `GET /api/jurisdictions`, `GET /api/mediums` | public |
| Education | `GET /api/boards`, `GET /api/boards/:idOrSlug`, `GET /api/boards/:id/classes`, `GET /api/boards/:id/sessions`, `GET /api/classes/:level/subjects?board=&session=&medium=`, `GET /api/subjects/:id/chapters?session=&medium=`, `GET /api/chapters/:id` (incl. breadcrumb, prev/next, availability) | public (published only) |
| Materials | `GET /api/materials`, `GET /api/notes`, `GET /api/notes/:id`, `GET /api/videos`, `GET /api/papers` | public / premium-gated |
| Exams | `GET /api/tests`, `GET /api/tests/:id`, `POST /api/tests/:id/start`, `GET /api/attempts/:id` (resume), `PATCH /api/attempts/:id/responses` (autosave), `POST /api/tests/:id/submit`, `GET /api/tests/attempts`, `GET /api/tests/attempts/:id/result`, `GET /api/student/daily-quiz` | student |
| Evaluation | `GET /api/admin/evaluations`, `POST /api/admin/attempts/:id/evaluate` | `attempts:evaluate` |
| Student | `GET /api/student/dashboard`, `/progress`, `PUT /api/student/progress/:chapterId`, `GET/POST/DELETE /api/student/bookmarks`, `GET/PUT /api/student/study-plan`, `PUT /api/student/preferences` | student (own data only) |
| News | `GET /api/announcements` | public |
| Search | `GET /api/search?q=&type=` (scoped to the user's board/class/medium) | public / authed |
| Doubts | `GET/POST /api/doubts`, `POST /api/doubts/:id/replies` | student / teacher |
| Admin | `/api/admin/<resource>` CRUD, `POST /api/admin/<resource>/:id/transition` (workflow), `POST /api/admin/import/:resource` (CSV), `GET /api/admin/reports/*` | RBAC per permission |

Exam engine flow:

```
POST /tests/:id/start   → creates TestAttempt{startedAt, deadlineAt = now + duration}
                          returns questions WITHOUT answer/explanation
PATCH /attempts/:id/responses (debounced autosave, also localStorage backup on client)
                          rejected if now > deadlineAt + grace or status ≠ in_progress
POST /tests/:id/submit  → idempotent; grades objective types with pure functions,
                          flags short/long for manual review, freezes the attempt
GET  /attempts/:id/result → only after submission; now includes answers + explanations
```

Unsubmitted attempts past their deadline are auto-submitted lazily on next read and by a
periodic sweep.

---

## 6. Auth, roles and privacy

* **Passwords**: bcrypt (cost 12), 8–72 chars with a letter and a number. 5 failed logins lock
  the account for 15 minutes. Unknown email and wrong password give the same message.
* **Tokens**: short-lived access JWT (15 min, HS256) sent as a Bearer header and held only in
  memory on the client. Rotating opaque refresh token in an `httpOnly`, `SameSite=Lax` cookie
  scoped to `/api/auth`, stored as a SHA-256 hash. Each login is a token *family*; replaying a
  used refresh token revokes the whole family.
* **Revocation**: password change/reset revokes every refresh token, and `requireAuth` rejects
  access tokens issued before `passwordChangedAt`. Disabled and closed accounts are blocked on
  every request, not only at login.
* **One-time links** (password reset 30 min, guardian consent 7 days) are random tokens stored
  hashed and cleared after use.
* **Email** goes through a `Mailer` interface. Development prints emails (with links) to the
  server log; plug in SES/Resend/SMTP for production.
* **Roles**: `student`, `teacher`, `content_editor`, `reviewer`, `admin`, `super_admin`.
  Routes check *permissions* (`content:create`, `content:verify`, `content:publish`,
  `users:manage`, …), not role names, so roles can be re-mixed without code changes.
* **Children's data**: most users are under 18. India's Digital Personal Data Protection
  Act, 2023 requires verifiable parental consent before processing a child's personal
  data and restricts tracking and targeted advertising aimed at children. Design
  consequences:
  * Registration asks only "under 18 or 18+" (no date of birth). Under-18 accounts give a
    guardian email and start as `pending_guardian_consent`. The guardian gets a link to a page
    that says what is stored and what never happens, and can approve or decline. Declining
    closes the account and schedules deletion. While pending, the student can sign in and
    finish onboarding; feature gating for pending accounts is decided with the legal review.
  * Collect the minimum: no phone, address, photo or school name unless a feature needs it.
  * No third-party ad or behavioural tracking scripts; analytics are first-party and
    aggregate.
  * Account deletion request flow with a grace period, plus data export.
  * **Get a legal review against the DPDP Act and its Rules before public launch.**
* Rate limits: strict on auth routes, moderate on the API, plus request body size limits.
* Uploads: MIME + magic-byte check, extension allow-list (`pdf`, `png`, `jpg`, `webp`),
  size caps, random file names, never served from the API origin's root.

---

## 7. Design system

**Identity — dark, black & grey.** A calm, focused dark UI for long study sessions: near-black
page, layered grey surfaces, one warm amber accent for highlights and selection, green for
progress and "verified". Primary actions are light buttons on dark (high contrast). The dotted
*learning path* motif from Phase 1 stays on the home page.

| Token | Value | Use |
|---|---|---|
| `canvas` | `#0B0B0C` | page background |
| `surface` | `#131316` | cards, sidebars |
| `raised` | `#1C1C20` | inputs, hover, nested panels |
| `line` | `#2A2A30` | borders, dividers |
| `fg` | `#F4F4F5` | headings, primary buttons (bg) |
| `ink` | `#D9D9DE` | body text |
| `muted` | `#9898A3` | secondary text |
| `brand` (amber) | `#F5A524`; text-safe `600 #F7B54A`, `700 #FAC975`; tinted backgrounds `50/100` | accent, links, selection, focus |
| `leaf` | `#3DBE84` (+ tints) | progress, correct, verified, published |
| `warn` / `danger` | `#F2B84B` / `#F47A80` | warnings, errors, incorrect |

All tokens live in `frontend/src/styles/index.css`; components never use raw colours, so the
theme can change in one place. `color-scheme: dark` makes native controls match.

* **Type**: Inter Variable (self-hosted). Scale: 12 / 14 / 16 / 18 / 20 / 24 / 30 / 36 / 48 /
  60. Headings use tight tracking (`-0.02em`), body 16px / 1.6.
* **Spacing**: 4px grid. Cards `p-5`/`p-6`; sections `py-16`/`py-24`.
* **Radius**: `8px` inputs, `12px` buttons, `16px` cards, `24px` feature panels.
* **Elevation**: `shadow-card` (very soft, 1–2px) at rest; `shadow-raised` on hover only.
* **Motion**: 150–200 ms ease-out on hover/focus; respects `prefers-reduced-motion`.
* **Focus**: always-visible 2px indigo ring with offset — keyboard users matter.
* **Age adaptation** (driven by `preferences.classLevel`, same brand):
  * *Foundation (1–5)*: larger tap targets (48px), 18px base text, illustrated subject
    tiles, simple words ("Let's learn!").
  * *Middle (6–8)*: default density, visual cards, quiz-first chapter view.
  * *Senior (9–12)*: compact, analytics-heavy dashboard, exam countdowns, PYQ shortcuts.

Core components: `Button`, `Card`, `Badge`, `Container`, `Section`, `Skeleton`,
`EmptyState`, `ErrorState`, `Breadcrumbs`, `Tabs`, `Input`, `Select`, `Modal`, `Toast`,
`ProgressRing`, `StatusPill` (workflow status), `SourceTag` (official / sample label).

---

## 8. Roadmap

| Phase | Scope | Exit criteria |
|---|---|---|
| **1 — Setup** ✅ | Repo, both apps, env validation, DB connection, error/validation pipeline, security middleware, Board/Jurisdiction/Medium models, reference seed, design system, routing, public homepage fed by `/api/boards` | Builds, typechecks, tests pass, homepage renders live board data |
| **2 — Auth** ✅ | User/Role models, register/login/refresh/logout, forgot/reset (email via provider abstraction), guardian consent, onboarding wizard, protected routes, profile/settings | Auth test suite; student cannot reach admin APIs |
| **3 — Education** ✅ | Session, Subject, SyllabusVersion, Unit, Chapter, Topic models + public browse APIs + admin CRUD; Board → Class → Subject → Chapter pages with breadcrumbs, prev/next | Correct subjects/chapters per board/session/medium |
| **4 — Resources** ✅ | StudyMaterial, Video, Bookmark, ChapterProgress, storage abstraction, PDF viewer, notes reader | Notes/PDFs/videos open; bookmarks persist |
| **5 — Papers** ✅ | QuestionPaper library with filters, previews, downloads, source/verification badges | Filters work; official label only when verified |
| **6 — Exams** ✅ | Question bank, Test builder, exam UI (palette, timer, review), autosave, grading, results, manual review, analytics | Grading unit tests; answers never leak pre-submit |
| **7 — News** ✅ | Announcements, source management, verification workflow, notifications | Every item has an official URL and checked date |
| **8 — CMS** ✅ | Full admin panel, workflow transitions, version history, CSV import, roles & permissions | Editors can't publish; history recorded |
| **9 — Advanced** ✅ | Study planner, daily quiz + streaks, doubts, global search, recommendations, notification centre | Search respects board/class/medium |
| **10 — Launch** ✅ | Test pass, performance, security review, SEO (sitemap, meta, robots), deployment docs | Checklist in PROGRESS.md complete |

Pilot content after Phase 10: CBSE Classes 9–12, English + Hindi where verified.

---

## 9. Dependencies

Kept deliberately small.

**Backend**: `express`, `mongoose`, `zod`, `helmet`, `cors`, `express-rate-limit`,
`compression`, `morgan`, `dotenv`. Later: `bcryptjs`, `jsonwebtoken`, `multer`,
`cookie-parser`, `sanitize-html`, an email provider SDK, `@aws-sdk/client-s3`.
Dev: `typescript`, `tsx`, `vitest`, `supertest`, `mongodb-memory-server`.

**Frontend**: `react`, `react-dom`, `react-router-dom`, `lucide-react`,
`@fontsource-variable/inter`. Tailwind via `@tailwindcss/vite`. Later: `recharts` (analytics),
`react-pdf` or the browser's native PDF viewer in an `<iframe>`, `react-hook-form` + `zod`.
No global state library until there is a real need; auth/preferences live in a React context.

---

## 10. Technical risks

| Risk | Impact | Mitigation |
|---|---|---|
| **Content supply** — the hard part isn't code, it's verified notes, papers and tests for thousands of chapters | Empty platform at launch | Controlled rollout (CBSE 9–12 first); `contentStats` + `coming_soon` keep the UI honest; CSV import for bulk authoring |
| **Copyright** — NCERT/board textbooks and many "free notes" are not free to re-host | Legal takedowns | `source.license` required before publishing; link to official PDFs instead of re-hosting when licence is unclear; announcements are summaries + link |
| **Child data protection (DPDP Act)** | Regulatory | Guardian consent, data minimisation, no ad tracking, deletion flow, legal review pre-launch |
| **Exam integrity** | Cheating, lost work | Server-side timer and grading, answers `select:false`, idempotent submit, autosave + local backup |
| **Hierarchy complexity** — boards differ (streams, mediums, revised syllabi) | Wrong chapters shown | SyllabusVersion as the single anchor; unique compound indexes; tests per board shape |
| **Multilingual content** — Devanagari and other scripts | Broken rendering, search misses | Inter for Latin + Noto Sans fallbacks per script; per-medium text indexes or Atlas Search language analysers later |
| **Scale** | Slow lists, costly queries | Pagination everywhere, compound indexes, lean queries, CDN for files, cache hot reference data |
| **New tool majors** (Express 5, Tailwind 4, TS 7, Mongoose 9) | Ecosystem gaps | All pinned in lockfiles; typecheck + build in CI; downgrade path is minor |


---

## 11. Implementation notes (Phases 3–10)

* **Generic CMS** — `backend/src/lib/crud.ts` turns one `ResourceConfig` into list / get / create /
  update / delete / transition / versions endpoints with permission checks, Zod validation, a
  `ContentVersion` snapshot on every change and an `AdminActivity` audit row. All 15 content types
  are declared in `modules/admin/resources.ts`; the frontend mirrors them in
  `features/admin/resourceConfig.ts` and renders forms generically.
* **Publishing rules enforced on the server**: publish requires prior verification, a known
  licence, and type-specific checks (notes need text or a file; tests need only published
  questions; papers marked official need an official source and a verified date; news must be
  checked against the official URL; duplicate news URLs are rejected). Editing verified/published
  content sends it back to review unless the editor can publish.
* **Exam engine** — `modules/exams/grading.ts` is pure and unit-tested (8 question types,
  negative marking, partial credit for matching, IST-based daily streaks). Attempts are resumed
  instead of duplicated, autosave rejects answers after deadline + 30 s grace, submission is
  idempotent and race-safe, unfinished attempts auto-submit lazily, results are only readable
  after submission and only by the owner or an evaluator.
* **Student scope** — `modules/learning/scope.ts` derives what a student may see from their saved
  board, class, stream, medium and session; search and dashboards use it.
* **Notifications** — broadcast to an audience (board / class) with a single insert; read state is
  one `notificationsSeenAt` timestamp per user.
* **Uploads** — type detected from file bytes (PDF/PNG/JPEG/WebP only), random names, 20 MB cap,
  served with `nosniff` and a sandboxing CSP.
* **Sample data** — `npm run seed:demo` adds clearly labelled sample content for local testing and
  removes it with `--remove`; it refuses to run in production and never creates papers or news.
