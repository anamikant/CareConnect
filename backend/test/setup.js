import { beforeAll } from 'vitest';
import { truncateAll } from './helpers/db.js';

// Each test file starts from empty tables.
beforeAll(async () => {
  await truncateAll();
});
