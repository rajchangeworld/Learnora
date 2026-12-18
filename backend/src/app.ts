import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env, isTest } from './config/env.js';
import { isDatabaseReady } from './config/db.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { educationRouter } from './modules/education/education.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { studentRouter } from './modules/engagement/student.routes.js';
import { examRouter } from './modules/exams/exam.routes.js';
import { learningRouter } from './modules/learning/learning.routes.js';
import { seoRouter } from './modules/learning/seo.routes.js';
import { UPLOAD_DIR } from './lib/storage.js';

/** Builds the Express app without starting a server (tests import this). */
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind one reverse proxy (Render/Railway/Nginx)

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => {
        // Allow same-origin / server-to-server (no Origin header) and listed origins.
        if (!origin || env.CORS_ORIGINS.includes(origin)) return cb(null, true);
        cb(null, false);
      },
      credentials: true,
    }),
  );
  app.use(compression());
  // Larger bodies only for admins (CSV import, long notes).
  app.use('/api/admin', express.json({ limit: '6mb' }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());
  if (!isTest) app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));

  app.get('/api/health', (_req, res) => {
    const db = isDatabaseReady() ? 'up' : 'down';
    res.status(db === 'up' ? 200 : 503).json({
      data: { status: db === 'up' ? 'ok' : 'degraded', database: db, uptime: Math.round(process.uptime()) },
    });
  });

  // Uploaded files: served as downloads-safe static files, never executed.
  app.use(
    '/uploads',
    express.static(UPLOAD_DIR, {
      index: false,
      dotfiles: 'deny',
      fallthrough: false,
      setHeaders: (res) => {
        res.set('X-Content-Type-Options', 'nosniff');
        res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
        res.set('Cross-Origin-Resource-Policy', 'cross-origin');
        res.set('Cache-Control', 'public, max-age=86400');
      },
    }),
  );
  app.use(seoRouter);

  app.use('/api', apiLimiter);
  app.use('/api/auth', authRouter);
  app.use('/api', educationRouter);
  app.use('/api', usersRouter);
  app.use('/api', learningRouter);
  app.use('/api', examRouter);
  app.use('/api', studentRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
