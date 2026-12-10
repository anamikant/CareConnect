import { z } from 'zod';

/**
 * Validated configuration (plan §9.1). `loadEnv()` parses the environment once and throws a
 * single error listing every problem, so the server fails fast at startup instead of failing
 * later on first use. Nothing secret has a fallback value (fixes D6).
 */

const bool = (fallback) =>
  z
    .enum(['true', 'false'])
    .default(fallback ? 'true' : 'false')
    .transform((value) => value === 'true');

const int = (fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) =>
  z.coerce.number().int().min(min).max(max).default(fallback);

const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined));

const secret = z
  .string({ error: 'is required' })
  .min(32, 'must be at least 32 characters (generate one with crypto.randomBytes(48))');

const origins = z
  .string()
  .default('http://localhost:5173')
  .transform((value, ctx) => {
    const list = value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    for (const item of list) {
      let parsed;
      try {
        parsed = new URL(item);
      } catch {
        parsed = null;
      }
      if (!parsed || parsed.origin !== item) {
        ctx.addIssue({ code: 'custom', message: `"${item}" is not an origin like https://host` });
      }
    }
    return list;
  });

/**
 * Express `trust proxy`: "false" (default, the API is reached directly), a hop count such as "1"
 * (one load balancer or nginx in front), or a comma list of trusted addresses or subnets
 * ("loopback, 10.0.0.0/8"). "true" is refused: it trusts any X-Forwarded-For, so a client could
 * choose its own IP and get around the per-IP rate limits.
 */
const trustProxy = z
  .string()
  .trim()
  .default('false')
  .transform((value, ctx) => {
    if (value === 'false') return false;
    if (/^\d{1,2}$/.test(value)) return Number(value);
    if (value === 'true' || !/^[\w.:/,\s-]+$/.test(value)) {
      ctx.addIssue({
        code: 'custom',
        message: 'use false, a hop count (e.g. 1) or a list of trusted addresses/subnets',
      });
    }
    return value;
  });

/** "minLat,minLng,maxLat,maxLng" → object (defaults to India's bounding box). */
const bounds = z
  .string()
  .default('6.4,68.1,37.6,97.4')
  .transform((value, ctx) => {
    const parts = value.split(',').map((item) => Number(item.trim()));
    const [minLat, minLng, maxLat, maxLng] = parts;
    const valid =
      parts.length === 4 &&
      parts.every(Number.isFinite) &&
      minLat < maxLat &&
      minLng < maxLng &&
      minLat >= -90 &&
      maxLat <= 90 &&
      minLng >= -180 &&
      maxLng <= 180;
    if (!valid) ctx.addIssue({ code: 'custom', message: 'use "minLat,minLng,maxLat,maxLng"' });
    return { minLat, minLng, maxLat, maxLng };
  });

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: int(5000, { min: 1, max: 65535 }),
  APP_URL: z.url().default('http://localhost:5173'),
  CORS_ORIGINS: origins,
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  TRUST_PROXY: trustProxy,

  DB_HOST: z.string().trim().min(1).default('127.0.0.1'),
  DB_PORT: int(3306, { min: 1, max: 65535 }),
  DB_USER: z.string().trim().min(1, 'is required'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().trim().min(1).default('careconnect'),
  DB_TEST_NAME: z.string().trim().min(1).default('careconnect_test'),
  DB_MIGRATION_USER: optionalString,
  DB_MIGRATION_PASSWORD: optionalString,
  DB_SSL: bool(false),
  DB_POOL_MAX: int(10, { min: 1, max: 100 }),

  JWT_ACCESS_SECRET: secret,
  REFRESH_TOKEN_TTL_DAYS: int(7, { min: 1, max: 90 }),
  REGISTRATION_TOKEN_SECRET: secret,
  OTP_PEPPER: secret,
  FILE_URL_SECRET: secret,
  COOKIE_DOMAIN: optionalString,
  BCRYPT_ROUNDS: int(12, { min: 4, max: 15 }),
  RATE_LIMIT_AUTH_PER_MIN: int(10, { min: 1, max: 100_000 }),
  RATE_LIMIT_API_PER_MIN: int(300, { min: 1, max: 100_000 }),

  MAIL_DRIVER: z.enum(['console', 'smtp', 'ses']).default('console'),
  SMTP_HOST: z.string().trim().default('127.0.0.1'),
  SMTP_PORT: int(1025, { min: 1, max: 65535 }),
  MAIL_FROM: z.string().trim().default('CareConnect <no-reply@careconnect.local>'),
  AWS_REGION: z.string().trim().default('ap-south-1'),

  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  S3_BUCKET: optionalString,
  LOCAL_STORAGE_DIR: z.string().trim().default('./storage'),

  CACHE_DRIVER: z.enum(['memory', 'redis']).default('memory'),
  REDIS_URL: z.string().trim().default('redis://127.0.0.1:6380'),

  FACE_MATCH_DRIVER: z.enum(['none', 'rekognition']).default('none'),
  GEOCODING_DRIVER: z.enum(['none', 'google']).default('none'),
  GOOGLE_MAPS_SERVER_KEY: optionalString,
  GEO_BOUNDS: bounds,

  CARE_REQUEST_TTL_HOURS: int(24, { min: 1, max: 24 * 14 }),
  MAX_OPEN_REQUESTS_PER_SEEKER: int(10, { min: 1, max: 1000 }),
  REQUIRE_SEEKER_VERIFICATION: bool(true),
  VERIFICATION_FILE_RETENTION_DAYS: int(90, { min: 1, max: 3650 }),
  SEARCH_MAX_RADIUS_KM: int(100, { min: 1, max: 500 }),
});

/** Cross-field rules: a driver that needs a setting must have it. */
const withDriverRules = schema.superRefine((env, ctx) => {
  const need = (condition, key, message) => {
    if (condition && !env[key]) ctx.addIssue({ code: 'custom', path: [key], message });
  };
  if (env.NODE_ENV === 'production' && env.BCRYPT_ROUNDS < 12) {
    ctx.addIssue({
      code: 'custom',
      path: ['BCRYPT_ROUNDS'],
      message: 'must be at least 12 in production',
    });
  }
  need(env.STORAGE_DRIVER === 's3', 'S3_BUCKET', 'is required when STORAGE_DRIVER=s3');
  need(
    env.GEOCODING_DRIVER === 'google',
    'GOOGLE_MAPS_SERVER_KEY',
    'is required when GEOCODING_DRIVER=google',
  );
});

function toConfig(env) {
  const isTest = env.NODE_ENV === 'test';
  return {
    nodeEnv: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    isTest,
    port: env.PORT,
    appUrl: env.APP_URL,
    corsOrigins: env.CORS_ORIGINS,
    logLevel: env.LOG_LEVEL,
    trustProxy: env.TRUST_PROXY,
    db: {
      host: env.DB_HOST,
      port: env.DB_PORT,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      // The test environment always targets the separate test database.
      database: isTest ? env.DB_TEST_NAME : env.DB_NAME,
      migrationUser: env.DB_MIGRATION_USER ?? env.DB_USER,
      migrationPassword: env.DB_MIGRATION_PASSWORD ?? env.DB_PASSWORD,
      ssl: env.DB_SSL,
      poolMax: env.DB_POOL_MAX,
    },
    auth: {
      jwtAccessSecret: env.JWT_ACCESS_SECRET,
      refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
      registrationTokenSecret: env.REGISTRATION_TOKEN_SECRET,
      otpPepper: env.OTP_PEPPER,
      cookieDomain: env.COOKIE_DOMAIN,
      bcryptRounds: env.BCRYPT_ROUNDS,
    },
    rateLimits: {
      authPerMinute: env.RATE_LIMIT_AUTH_PER_MIN,
      apiPerMinute: env.RATE_LIMIT_API_PER_MIN,
    },
    mail: {
      driver: env.MAIL_DRIVER,
      smtpHost: env.SMTP_HOST,
      smtpPort: env.SMTP_PORT,
      from: env.MAIL_FROM,
    },
    aws: { region: env.AWS_REGION },
    storage: {
      driver: env.STORAGE_DRIVER,
      s3Bucket: env.S3_BUCKET,
      localDir: env.LOCAL_STORAGE_DIR,
      fileUrlSecret: env.FILE_URL_SECRET,
    },
    cache: { driver: env.CACHE_DRIVER, redisUrl: env.REDIS_URL },
    faceMatch: { driver: env.FACE_MATCH_DRIVER },
    geocoding: { driver: env.GEOCODING_DRIVER, googleServerKey: env.GOOGLE_MAPS_SERVER_KEY },
    geoBounds: env.GEO_BOUNDS,
    rules: {
      careRequestTtlHours: env.CARE_REQUEST_TTL_HOURS,
      maxOpenRequestsPerSeeker: env.MAX_OPEN_REQUESTS_PER_SEEKER,
      requireSeekerVerification: env.REQUIRE_SEEKER_VERIFICATION,
      verificationFileRetentionDays: env.VERIFICATION_FILE_RETENTION_DAYS,
      searchMaxRadiusKm: env.SEARCH_MAX_RADIUS_KM,
    },
  };
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

/**
 * Parses and validates the environment.
 * @param {Record<string, string | undefined>} [source] Defaults to `process.env`.
 * @returns {ReturnType<typeof toConfig>} A deeply frozen config object.
 * @throws {Error} Listing every invalid or missing variable (never their values).
 */
export function loadEnv(source = process.env) {
  // Empty strings mean "not set", so defaults apply and required values are reported missing.
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== ''),
  );
  const result = withDriverRules.safeParse(cleaned);
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  - ${issue.path.join('.')}: ${issue.message}`,
    );
    const error = new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
    error.code = 'INVALID_ENV';
    throw error;
  }
  return deepFreeze(toConfig(result.data));
}
