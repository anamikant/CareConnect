#!/usr/bin/env node
/**
 * Creates the first super admin (plan A8). Usage:
 *   npm run seed:admin -w @careconnect/backend -- --email admin@example.com --name "Asha Rao"
 *
 * The admin is created with an unusable password and receives a password-setup code by email
 * (with MAIL_DRIVER=console it is printed here). They finish at "Forgot password" by entering
 * the code and choosing a password. Running it again for the same admin re-sends a code.
 */
import 'dotenv/config';
import { parseArgs } from 'node:util';
import { emailSchema, nameSchema } from '@careconnect/shared';
import { loadEnv } from '../src/config/env.js';
import { createContainer } from '../src/container.js';
import { randomToken } from '../src/core/utils/crypto.js';
import { unusablePasswordHash } from '../src/core/utils/password.js';
import { createDb } from '../src/db/knex.js';
import { createEventBus } from '../src/events/eventBus.js';
import { createInfra } from '../src/infra/index.js';
import { createLogger } from '../src/infra/logger.js';

function fail(message) {
  console.error(`seed-admin: ${message}`);
  process.exit(1);
}

const { values } = parseArgs({
  options: { email: { type: 'string' }, name: { type: 'string' } },
});
const email = emailSchema.safeParse(values.email ?? '');
const name = nameSchema.safeParse(values.name ?? '');
if (!email.success) fail('pass a valid --email');
if (!name.success) fail('pass --name (2–80 characters)');

const env = loadEnv();
const logger = createLogger({ level: 'warn' });
const db = createDb(env.db);
const infra = await createInfra({ ...env, nodeEnv: 'development' }, { logger });
const { close: _close, ...adapters } = infra;
const container = createContainer({
  env,
  db,
  logger,
  eventBus: createEventBus({ logger }),
  ...adapters,
});
const { users, auth, admins } = container.modules;

try {
  let user = await users.service.findByEmail(email.data);
  if (user && user.role !== 'admin') fail('that email belongs to a non-admin account');
  if (!user) {
    const passwordHash = await unusablePasswordHash(env.auth.bcryptRounds, randomToken(32));
    user = await users.service.create({
      email: email.data,
      name: name.data,
      phone: null,
      passwordHash,
      role: 'admin',
      emailVerifiedAt: null,
    });
    console.log(`seed-admin: created admin #${user.id}`);
  } else {
    console.log(`seed-admin: admin #${user.id} already exists, sending a new setup code`);
  }
  if (admins) await admins.service.grantAllPermissions(user.id);
  await auth.service.forgotPassword(email.data);
  console.log(
    'seed-admin: a password-setup code was sent. Open "Forgot password", enter the code and choose a password.',
  );
} catch (err) {
  fail(err.message);
} finally {
  await infra.close();
  await db.destroy();
}
