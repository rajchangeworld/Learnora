# Deploying Learnora

## 1. What you need
| Piece | Suggested (cheap to start) |
|---|---|
| Database | MongoDB Atlas (M0 free → M10 when you have real traffic) |
| API | Render / Railway / Fly.io / any VPS with Node 20+ |
| Frontend | Vercel / Netlify / Cloudflare Pages (static) |
| File storage | Local disk is fine for one server. With more than one API instance, move to S3 / Cloudflare R2 (`backend/src/lib/storage.ts` → implement `Storage`). |
| Email | Amazon SES / Resend / any SMTP. Implement `Mailer` in `backend/src/lib/mailer.ts` and call `setMailer()` in `server.ts`. Until then emails only print to the API log. |

## 2. Backend
```bash
cd backend
npm ci
npm run build
NODE_ENV=production node dist/server.js
```
Environment (see `.env.example`):

| Variable | Production value |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | given by your host |
| `MONGODB_URI` | Atlas connection string |
| `CORS_ORIGINS` | your frontend origin, e.g. `https://learnora.in` |
| `APP_URL` | same frontend origin (used in email links and the sitemap) |
| `JWT_ACCESS_SECRET` | 48+ random bytes, never reused, never committed |
| `UPLOAD_DIR` | persistent disk path (if using local storage) |

After the first deploy:
```bash
npm run seed                         # states/UTs, languages, national boards
npm run make-admin -- you@domain.in  # after registering on the website
```
Never run `npm run seed:demo` in production (it refuses to).

### Cookies across domains
The refresh cookie is `SameSite=Lax`. Serve the API from the **same site** as the frontend (e.g. `learnora.in` + `api.learnora.in`) and it works as is. If they must be on different sites, change `sameSite` to `'none'` in `auth.routes.ts` (requires HTTPS).

### Reverse proxy
`app.set('trust proxy', 1)` assumes exactly one proxy in front (Render, Railway, Nginx). Adjust if you have more, otherwise rate limiting sees the wrong IP.

## 3. Frontend
```bash
cd frontend
npm ci
VITE_API_URL=https://api.learnora.in npm run build   # outputs dist/
```
Configure the host to serve `index.html` for unknown paths (SPA fallback). Proxy or redirect `/sitemap.xml` to the API's `/sitemap.xml`. `public/robots.txt` already blocks private areas.

## 4. Pre-launch checklist
- [ ] Integration tests pass against a real MongoDB (`npm test` in `backend/`)
- [ ] `JWT_ACCESS_SECRET` set and unique; `.env` files not in git
- [ ] HTTPS everywhere; HSTS on (helmet sets it)
- [ ] Real email provider configured and tested (password reset + parent approval)
- [ ] Privacy policy and terms written **and reviewed by a lawyer** against India's DPDP Act, 2023 and its Rules (verifiable parental consent, data minimisation, no tracking or targeted ads for children, deletion on request)
- [ ] Data deletion job: permanently delete `deletion_requested` accounts after the grace period (30 days)
- [ ] Backups enabled in Atlas
- [ ] Error monitoring (Sentry or similar) wired into `lib/logger.ts`
- [ ] At least one board has verified, published content before you announce it as "live"
