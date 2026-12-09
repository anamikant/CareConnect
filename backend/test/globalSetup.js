import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAdminDb, testEnv } from './helpers/db.js';

const migrationsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations');

/** Brings careconnect_test to the latest migration once, before any test file runs. */
export default async function setup() {
  const env = testEnv({ NODE_ENV: 'test' });
  const admin = createAdminDb(env);
  try {
    await admin.migrate.latest({ directory: migrationsDir, loadExtensions: ['.js'] });
  } catch (err) {
    throw new Error(
      `Could not migrate ${env.db.database}. Is MySQL running (docker compose up -d)? ${err.message}`,
      { cause: err },
    );
  } finally {
    await admin.destroy();
  }
}
