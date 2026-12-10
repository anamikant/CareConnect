import { ALL_PERMISSIONS } from '@careconnect/shared';
import bcrypt from 'bcryptjs';
import knex from 'knex';
import { E2E_ENV } from './playwright.config.js';

/** Creates a fully privileged admin for the run; tests read its credentials from the env. */
export default async function globalSetup() {
  const db = knex({
    client: 'mysql2',
    connection: {
      host: E2E_ENV.DB_HOST,
      port: Number(E2E_ENV.DB_PORT),
      user: E2E_ENV.DB_USER,
      password: E2E_ENV.DB_PASSWORD,
      database: E2E_ENV.DB_NAME,
    },
  });
  const stamp = Date.now();
  const email = `e2e-admin-${stamp}@careconnect.test`;
  const password = 'e2eAdmin123';
  try {
    const [id] = await db('users').insert({
      email,
      name: 'Esha Admin',
      password_hash: await bcrypt.hash(password, 4),
      role: 'admin',
      email_verified_at: new Date(),
    });
    await db('admin_permissions').insert(
      ALL_PERMISSIONS.map((permission) => ({ user_id: id, permission })),
    );
  } finally {
    await db.destroy();
  }
  process.env.E2E_ADMIN_EMAIL = email;
  process.env.E2E_ADMIN_PASSWORD = password;
  process.env.E2E_STAMP = String(stamp);
}
