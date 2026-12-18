import 'dotenv/config';
import { z } from 'zod';

/**
 * All environment variables are validated once at boot.
 * The app refuses to start with a missing or malformed value instead of
 * failing later in a random request.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  /** Public URL of the frontend, used in email links. */
  APP_URL: z.string().url().default('http://localhost:5173'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  /** Access token lifetime in minutes. */
  JWT_ACCESS_TTL_MIN: z.coerce.number().int().min(1).max(60).default(15),
  /** Refresh token lifetime in days. */
  REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse({
    ...process.env,
    // Tests run without a .env file; give them a harmless default.
    MONGODB_URI:
      process.env.MONGODB_URI ??
      (process.env.NODE_ENV === 'test' ? 'mongodb://127.0.0.1:27017/learnora-test' : undefined),
    JWT_ACCESS_SECRET:
      process.env.JWT_ACCESS_SECRET ??
      (process.env.NODE_ENV === 'test' ? 'test-only-secret-test-only-secret-0000' : undefined),
    BCRYPT_ROUNDS: process.env.BCRYPT_ROUNDS ?? (process.env.NODE_ENV === 'test' ? '10' : undefined),
  });
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  • ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return parsed.data;
}

export const env = loadEnv();
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
