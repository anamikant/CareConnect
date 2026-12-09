import os from 'node:os';
import path from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { defineConfig } from 'vitest/config';

// Local values from backend/.env (if any); CI provides its own environment.
loadDotenv({ quiet: true });

const DEV_SECRET = 'test-secret-value-that-is-at-least-32-characters-long';

/** Test defaults match docker-compose.yml; real environment variables take precedence. */
const testEnv = {
  DB_HOST: '127.0.0.1',
  DB_PORT: '3306',
  DB_USER: 'careconnect_app',
  DB_PASSWORD: 'app_dev_password',
  DB_MIGRATION_USER: 'careconnect_migrator',
  DB_MIGRATION_PASSWORD: 'migrator_dev_password',
  DB_TEST_NAME: 'careconnect_test',
  JWT_ACCESS_SECRET: DEV_SECRET,
  REGISTRATION_TOKEN_SECRET: DEV_SECRET,
  OTP_PEPPER: DEV_SECRET,
  FILE_URL_SECRET: DEV_SECRET,
  ...Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== '')),
  NODE_ENV: 'test',
  LOCAL_STORAGE_DIR: path.join(os.tmpdir(), 'careconnect-test-storage'),
  LOG_LEVEL: 'silent',
  // Fast hashing and generous limits in tests; rate-limit tests override these.
  BCRYPT_ROUNDS: '4',
  RATE_LIMIT_AUTH_PER_MIN: '100000',
  RATE_LIMIT_API_PER_MIN: '100000',
  MAIL_DRIVER: 'console',
  CORS_ORIGINS: 'http://localhost:5173',
};

export default defineConfig({
  test: {
    environment: 'node',
    env: testEnv,
    globalSetup: ['./test/globalSetup.js'],
    setupFiles: ['./test/setup.js'],
    // Test files share one MySQL database and truncate it between files, so they run one by one.
    fileParallelism: false,
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});
