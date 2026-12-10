import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';

const SECRET = 'x'.repeat(32);
const base = {
  DB_USER: 'app',
  JWT_ACCESS_SECRET: SECRET,
  REGISTRATION_TOKEN_SECRET: SECRET,
  OTP_PEPPER: SECRET,
  FILE_URL_SECRET: SECRET,
};

describe('loadEnv', () => {
  it('applies defaults and returns a frozen, structured config', () => {
    const env = loadEnv({ ...base, CORS_ORIGINS: 'http://localhost:5173, https://app.example' });
    expect(env.port).toBe(5000);
    expect(env.db.database).toBe('careconnect');
    expect(env.db.migrationUser).toBe('app');
    expect(env.corsOrigins).toEqual(['http://localhost:5173', 'https://app.example']);
    expect(env.rules.requireSeekerVerification).toBe(true);
    expect(Object.isFrozen(env.db)).toBe(true);
  });

  it('uses the test database when NODE_ENV=test', () => {
    expect(loadEnv({ ...base, NODE_ENV: 'test' }).db.database).toBe('careconnect_test');
  });

  it('fails fast, listing every problem without echoing values', () => {
    let error;
    try {
      loadEnv({
        JWT_ACCESS_SECRET: 'short-secret-value',
        PORT: 'abc',
        CORS_ORIGINS: 'http://a.com/x',
      });
    } catch (err) {
      error = err;
    }
    expect(error.code).toBe('INVALID_ENV');
    for (const key of ['JWT_ACCESS_SECRET', 'OTP_PEPPER', 'DB_USER', 'PORT', 'CORS_ORIGINS']) {
      expect(error.message).toContain(key);
    }
    expect(error.message).not.toContain('short-secret-value');
  });

  it('treats empty strings as unset and checks driver requirements', () => {
    expect(() => loadEnv({ ...base, OTP_PEPPER: '' })).toThrow(/OTP_PEPPER/);
    expect(() => loadEnv({ ...base, STORAGE_DRIVER: 's3' })).toThrow(/S3_BUCKET/);
    expect(() => loadEnv({ ...base, REQUIRE_SEEKER_VERIFICATION: 'yes' })).toThrow();
  });

  it('parses TRUST_PROXY and refuses "true"', () => {
    expect(loadEnv(base).trustProxy).toBe(false);
    expect(loadEnv({ ...base, TRUST_PROXY: '1' }).trustProxy).toBe(1);
    expect(loadEnv({ ...base, TRUST_PROXY: 'loopback, 10.0.0.0/8' }).trustProxy).toBe(
      'loopback, 10.0.0.0/8',
    );
    expect(() => loadEnv({ ...base, TRUST_PROXY: 'true' })).toThrow(/TRUST_PROXY/);
    expect(() => loadEnv({ ...base, TRUST_PROXY: '1; rm' })).toThrow(/TRUST_PROXY/);
  });
});
