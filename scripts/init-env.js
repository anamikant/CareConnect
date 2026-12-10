#!/usr/bin/env node
/**
 * `npm run env:init`: creates backend/.env from backend/.env.example for local development, with a
 * fresh random value for every empty secret. An existing backend/.env is never touched.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const example = join(root, 'backend', '.env.example');
const target = join(root, 'backend', '.env');
const SECRETS = ['JWT_ACCESS_SECRET', 'REGISTRATION_TOKEN_SECRET', 'OTP_PEPPER', 'FILE_URL_SECRET'];

if (existsSync(target)) {
  console.log('env:init: backend/.env already exists, left unchanged');
  process.exit(0);
}

const content = readFileSync(example, 'utf8').replace(
  new RegExp(`^(${SECRETS.join('|')})=$`, 'gm'),
  (_line, key) => `${key}=${randomBytes(48).toString('base64url')}`,
);
writeFileSync(target, content, { mode: 0o600 });
console.log('env:init: wrote backend/.env with new random secrets (never commit it)');
