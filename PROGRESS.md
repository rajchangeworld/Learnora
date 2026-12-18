# Learnora — Development Progress

Legend: ✅ done and tested · 🟡 done, needs local verification · ⬜ not started

## Phase 1 — Architecture & Setup
- ✅ Requirements analysis and architecture (`docs/ARCHITECTURE.md`)
- ✅ Monorepo layout: `frontend/`, `backend/`, `docs/`
- ✅ Backend: Express 5 + TypeScript, validated env config, MongoDB connection, graceful shutdown
- ✅ Security baseline: helmet, CORS allow-list, rate limiting, body size limits, no `x-powered-by`
- ✅ Centralised validation (Zod) and error envelope; Mongoose errors mapped to clean 4xx
- ✅ Shared content sub-schemas: source/licence, workflow (draft → review → verified → published → archived), verification
- ✅ Models: Jurisdiction, Medium, Board (with indexes)
- ✅ Public APIs: boards (filter, search, paginate), board detail, board classes, jurisdictions, mediums
- ✅ Idempotent reference seed: 28 states + 8 UTs + national, 13 mediums, CBSE/CISCE/NIOS (pending verification)
- ✅ Unit + HTTP tests (20 passing)
- 🟡 MongoDB integration tests (10) — written; need a MongoDB to run (see README)
- ✅ Frontend: Vite + React + TS + Tailwind 4, design tokens, Inter
- ✅ UI kit: Button, Card, Badge, Container/SectionHeading, Skeleton, EmptyState, ErrorState, Logo
- ✅ Routing with lazy-loaded pages, public layout, responsive navbar with mobile menu, footer, skip link
- ✅ Homepage with live board data, skeletons, error and empty states
- ✅ Explore Boards (category tabs, debounced search, state directory, pagination) and Board detail (breadcrumbs, classes by stage, honest "coming soon" notice)
- ✅ Honest placeholder pages for later-phase routes; 404 page
- ✅ `robots.txt` blocks private areas; per-page titles and descriptions

## Phase 2 — Authentication & onboarding
- ✅ Theme (later replaced by the dark black & grey theme in Phase 10)
- ✅ User model (minimal data: name, email, age group, guardian email, study preferences)
- ✅ Role → permission map; `requireAuth` and `requirePermission` middleware
- ✅ Register, login, logout, `GET /auth/me`
- ✅ Rotating refresh-token cookie with reuse detection; login lockout after 5 failures
- ✅ Forgot / reset password (one-time, 30 min, signs out all sessions)
- ✅ Guardian consent for under-18 accounts: email link, approve/decline page, resend
- ✅ Onboarding wizard: board → state (skipped for State Boards) → class → session → medium → stream (11–12)
- ✅ Server-side check that class, medium, stream and state match what the board offers
- ✅ Protected routes (`RequireAuth`, `RequireOnboarded`, `GuestOnly`), safe post-login redirect
- ✅ Silent session restore on page load; automatic token refresh on 401
- ✅ Student layout, dashboard (age-adapted greeting, setup summary, honest content status, consent banner)
- ✅ Profile (edit name) and Settings (change preferences, change password, delete account)
- ✅ Unit + HTTP tests: 43 passing (tokens, passwords, permissions, sessions, preference rules, auth pipeline)
- 🟡 MongoDB integration tests: 19 written (full auth flows), need a local MongoDB to run
- 🟡 Real email provider (currently logs emails to the server console)
- ⬜ Admin-side user management (Phase 8)

## Phase 3 — Education architecture
- ✅ AcademicSession, Subject (board + class + streams), SyllabusVersion (subject + session + medium), Unit, Chapter, Topic
- ✅ Browse APIs: sessions, subjects (incl. `/classes/:level/subjects`), chapters by syllabus, chapter detail with breadcrumb and prev/next
- ✅ Student scope derived from saved preferences; "My subjects" with per-subject progress
- ✅ Subject page grouped by unit with progress icons and honest "content coming soon"

## Phase 4 — Learning resources
- ✅ StudyMaterial (10 kinds, Markdown + PDF/image file), Video (YouTube id/URL parsing, playlists), Bookmark, ChapterProgress
- ✅ Notes reader with sanitised Markdown (headings, tables, images), in-page search, PDF preview + download, related videos/tests
- ✅ Video player (privacy-enhanced YouTube embed) with related notes/tests/videos
- ✅ Important questions with show/hide answers (practice only)
- ✅ Bookmarks for chapters, notes, videos, papers, questions
- ✅ File uploads with byte-level type checks and storage abstraction

## Phase 5 — Question paper library
- ✅ QuestionPaper with board/state/class/subject/year/type/language, paper + answer key + solutions + marking scheme
- ✅ "Official" only when the source is the board and a verified date is set
- ✅ Filters (defaulting to the student's board and class), year list, preview and downloads

## Phase 6 — Online examination engine
- ✅ Question bank: 8 types with per-type answer validation
- ✅ Tests: 8 categories, mark overrides, shuffle, attempt limits, availability window, daily-quiz date
- ✅ Exam UI: timer synced to server time, palette, save & next, previous, mark for review, clear, submit confirmation
- ✅ Autosave every 5 s + on-device backup; resume after refresh; auto-submit at time-up
- ✅ Server-side grading incl. negative marking and partial credit; answers never sent before submission
- ✅ Results with topic/chapter/subject breakdown, explanations, areas to improve
- ✅ Manual evaluation of written answers by teachers/admins
- ✅ Performance analytics: history, progression chart, accuracy, weak/strong topics

## Phase 7 — Official news
- ✅ Announcements with official URL (required), PDF link, verification status and checked date
- ✅ Publishing blocked until verified against the official site; duplicate URL detection
- ✅ Public news list/detail with summary + link to the original; notifications on publish

## Phase 8 — Admin CMS
- ✅ Generic CRUD for 15 resources with workflow (draft → review → verified → published → archived)
- ✅ Separate permissions to author, verify and publish; role-aware admin navigation
- ✅ Version history and audit log for every change
- ✅ Review queue across all content types
- ✅ CSV bulk import (subjects, chapters + topics, questions) with dry run and row-level errors
- ✅ Users & roles (super admin protects admin accounts), plans, disable accounts
- ✅ Reports overview, platform settings (premium switch, sign-ups on/off)
- ✅ Markdown preview before publishing

## Phase 9 — Advanced features
- ✅ Study planner: month calendar, daily tasks with minutes, daily goal
- ✅ Daily quiz with streaks (India time)
- ✅ Doubt-solving: student questions, teacher replies, status, notifications
- ✅ Global search across subjects, chapters, notes, videos, papers, questions, news — scoped to the student
- ✅ Notification centre with unread badge
- ✅ Personalised dashboard: syllabus ring, continue learning, daily target, results, activity chart, subjects, tests, news, bookmarks, videos
- ⬜ AI doubt assistant (fourth rollout)

## Phase 10 — Testing & launch preparation
- ✅ 65 unit/HTTP tests (grading, streaks, question rules, CSV, uploads, permissions, auth, pipeline)
- 🟡 27 MongoDB integration tests (auth flows; full CMS → exam → results flow) — written, need MongoDB to run
- ✅ Sitemap, robots.txt, per-page titles/descriptions, public SEO pages for chapters, notes, papers, news
- ✅ Dark black & grey theme with accessible contrast, focus rings, keyboard-usable controls
- ✅ Deployment guide and pre-launch checklist (`docs/DEPLOYMENT.md`)
- ⬜ Run integration tests against MongoDB
- ⬜ Real email provider
- ⬜ Scheduled job to purge accounts 30 days after a deletion request
- ⬜ Legal review against India's DPDP Act before public launch; privacy policy and terms

## Polish (after Phase 10)
- ✅ Full-width layout on large screens (no wide empty margins); extra card columns on 2xl screens
- ✅ Responsive check on 320, 360, 375, 390, 414, 768 and 1024 px: no horizontal overflow on any page
- ✅ Original SVG illustrations (`frontend/public/images/`): home hero, how-it-works, stage cards, sign-in panel, dashboard banner, empty states
- ✅ Link-preview image (`og-image.png`) for WhatsApp / social sharing
- ✅ Friendly crash screen instead of a raw error stack
