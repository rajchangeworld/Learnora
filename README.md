# Learnora

**Your Learning Journey Starts Here.**

Learnora is a school learning and exam preparation platform for students in Classes 1–12 across CBSE, CISCE, State Boards and other recognised Indian boards.

- Architecture, data model, API plan, design system and risks: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Build checklist: [`PROGRESS.md`](PROGRESS.md)
- Deployment: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)

## Stack

| | |
|---|---|
| Frontend | React 19, Vite, TypeScript, Tailwind CSS 4, React Router 7, Lucide, marked + DOMPurify |
| Backend | Node.js 20+, Express 5, TypeScript, Zod, Mongoose 9 |
| Database | MongoDB 6+ (local or Atlas) |

## Getting started

### Prerequisites
- Node.js 20 or newer
- MongoDB running locally (`mongodb://127.0.0.1:27017`) or a MongoDB Atlas connection string

### 1. Backend

```bash
cd backend
cp .env.example .env          # then edit MONGODB_URI if needed
npm install
npm run seed                  # states/UTs, mediums, national boards (safe to re-run)
npm run dev                   # http://localhost:5000
```

Check it: `curl http://localhost:5000/api/health` and `curl http://localhost:5000/api/boards`.

### 2. Frontend

```bash
cd frontend
cp .env.example .env          # leave VITE_API_URL empty for local dev
npm install
npm run dev                   # http://localhost:5173 (proxies /api to :5000)
```

## Scripts

| Backend | |
|---|---|
| `npm run dev` | Start API with hot reload |
| `npm run build` / `npm start` | Compile to `dist/` and run |
| `npm run typecheck` | Type-check only |
| `npm test` | Unit, HTTP and MongoDB integration tests |
| `npm run seed` | Upsert reference data (states/UTs, languages, national boards) |
| `npm run seed:demo` | Add **sample** CBSE Class 10 Science content to try every feature (`-- --remove` to delete it) |
| `npm run make-admin -- <email> [role]` | Give an existing account a staff role (default `super_admin`) |

| Frontend | |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Type-check and production build to `dist/` |
| `npm run preview` | Serve the production build |

### Tests and MongoDB
The integration suites (`backend/tests/*.integration.test.ts`) use `mongodb-memory-server`, which downloads a `mongod` binary the first time it runs. To use your own database instead:

```bash
MONGODB_TEST_URI=mongodb://127.0.0.1:27017/learnora-test npm test
```

If neither is available, those suites are skipped and the other tests still run.

## Try everything locally (5 minutes)
1. Start MongoDB, then in `backend/`: `npm run seed && npm run seed:demo && npm run dev`.
2. In `frontend/`: `npm run dev` and open http://localhost:5173.
3. Register a student (choose **18 or older** to skip parent approval, or **Under 18** to see it).
4. Onboard with **CBSE · Class 10 · English · current session** — that's where the sample content lives.
5. Explore: My subjects → chapter → notes, important questions, chapter test, results, performance, planner, doubts.
6. Register a second account and run `npm run make-admin -- that@email.com`. Sign in to reach **/admin**: create content, move it through review → verified → published, check written answers, answer doubts.

All sample items are labelled **Sample content** in the UI. There are no sample papers or news, because those must always come from official sources.

## Trying the sign-up flow locally
1. Register at http://localhost:5173/register. Choose **Under 18** to see the parent approval flow.
2. Emails aren't sent in development. They are printed in the **backend terminal**, including the
   approval and password-reset links. Open the link to continue.
3. Finish onboarding to reach the dashboard.

## API overview
Full list in `docs/ARCHITECTURE.md` §5. Highlights:

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/register · login · refresh · logout · forgot-password · reset-password · guardian-consent`, `GET /api/auth/me` |
| Browse | `GET /api/boards`, `/boards/:id/classes`, `/boards/:id/sessions`, `/subjects`, `/classes/:level/subjects`, `/subjects/:id/chapters`, `/chapters/:id`, `/chapters/:id/important-questions` |
| Content | `GET /api/materials`, `/notes`, `/notes/:id`, `/videos`, `/videos/:id`, `/papers`, `/papers/:id`, `/announcements`, `/search` |
| Exams | `GET /api/tests`, `/tests/:id`, `POST /tests/:id/start`, `PATCH /attempts/:id/responses`, `POST /tests/:id/submit`, `GET /tests/attempts`, `/tests/attempts/:id/result` |
| Student | `GET /api/student/dashboard · progress · analytics · bookmarks · study-plan · daily-quiz · subjects`, `PUT /student/preferences · progress/:chapterId`, notifications, doubts |
| Admin | `/api/admin/<resource>` CRUD + `/:id/transition` + `/:id/versions` for boards, jurisdictions, mediums, sessions, subjects, syllabi, units, chapters, topics, materials, videos, papers, questions, tests, announcements; plus users, uploads, import, verification-queue, reports, activity, settings, evaluations |
| SEO | `GET /sitemap.xml` |

Every response is either `{ data, meta? }` or `{ error: { code, message, details? } }`.

## Content principles
- Seeded data is **structural** (states, languages, national board names). It is not educational content.
- Seeded boards start as `availability: coming_soon` with `verification.status: pending`. An admin confirms the details and switches a board to `live` only after verified content is published.
- State boards are added through the admin CMS with their official sources, not hard-coded.
- Nothing is labelled official unless its source is the board itself.

## Deployment
See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). Short version:
- Backend: any Node host (Render, Railway, Fly, a VPS). Set `NODE_ENV=production`, `MONGODB_URI`, `CORS_ORIGINS` and the JWT secrets.
- Frontend: static hosting (Vercel, Netlify, Cloudflare Pages). Set `VITE_API_URL` to the API origin and configure SPA fallback to `index.html`.
- Never commit `.env` files.
