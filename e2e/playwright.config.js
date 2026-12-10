import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end test of the whole platform flow (plan T6.1, PDF §18). Starts the API on :5187 against
 * the test database (migrated first) and the web app on :5188, with mail going to Mailpit so the
 * test can read one-time codes. Needs `docker compose up -d` (MySQL + Mailpit).
 */
const API_PORT = 5187;
const WEB_PORT = 5188;
const WEB_URL = `http://localhost:${WEB_PORT}`;

// Non-secret values for a throwaway e2e run; real secrets are never used here.
export const E2E_ENV = {
  NODE_ENV: 'development',
  PORT: String(API_PORT),
  APP_URL: WEB_URL,
  CORS_ORIGINS: WEB_URL,
  LOG_LEVEL: 'warn',
  DB_HOST: process.env.DB_HOST ?? '127.0.0.1',
  DB_PORT: process.env.DB_PORT ?? '3306',
  DB_NAME: process.env.E2E_DB_NAME ?? 'careconnect_test',
  DB_USER: process.env.DB_USER ?? 'careconnect_app',
  DB_PASSWORD: process.env.DB_PASSWORD ?? 'app_dev_password',
  DB_MIGRATION_USER: process.env.DB_MIGRATION_USER ?? 'careconnect_migrator',
  DB_MIGRATION_PASSWORD: process.env.DB_MIGRATION_PASSWORD ?? 'migrator_dev_password',
  JWT_ACCESS_SECRET: 'e2e-access-secret-0123456789abcdef0123456789',
  REGISTRATION_TOKEN_SECRET: 'e2e-registration-secret-0123456789abcdef012345',
  OTP_PEPPER: 'e2e-otp-pepper-0123456789abcdef0123456789abcd',
  FILE_URL_SECRET: 'e2e-file-url-secret-0123456789abcdef0123456789',
  BCRYPT_ROUNDS: '4',
  RATE_LIMIT_AUTH_PER_MIN: '1000',
  MAIL_DRIVER: 'smtp',
  SMTP_HOST: process.env.SMTP_HOST ?? '127.0.0.1',
  SMTP_PORT: process.env.SMTP_PORT ?? '1025',
  STORAGE_DRIVER: 'local',
  LOCAL_STORAGE_DIR: './storage-e2e',
  CACHE_DRIVER: 'memory',
  FACE_MATCH_DRIVER: 'none',
  GEOCODING_DRIVER: 'none',
};

export default defineConfig({
  testDir: '.',
  timeout: 180_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './global-setup.js',
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
    ...devices['Desktop Chrome'],
  },
  webServer: [
    {
      command:
        'npm run db:migrate -w @careconnect/backend && npm run start -w @careconnect/backend',
      cwd: '..',
      url: `http://localhost:${API_PORT}/healthz`,
      env: E2E_ENV,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `npm run dev -w @careconnect/frontend -- --port ${WEB_PORT}`,
      cwd: '..',
      url: WEB_URL,
      env: { VITE_API_PROXY_TARGET: `http://localhost:${API_PORT}` },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
