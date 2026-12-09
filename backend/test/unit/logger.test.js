import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../../src/infra/logger.js';

describe('logger', () => {
  it('redacts personal data and secrets', () => {
    const lines = [];
    const destination = new Writable({
      write(chunk, _enc, done) {
        lines.push(JSON.parse(chunk.toString()));
        done();
      },
    });
    const logger = createLogger({ level: 'info', destination });
    logger.info(
      {
        email: 'a@b.com',
        user: { phone: '+911234567890', name: 'Asha' },
        body: { data: { password: 'p' } },
      },
      'hello',
    );
    const [line] = lines;
    expect(line.email).toBe('[redacted]');
    expect(line.user.phone).toBe('[redacted]');
    expect(line.user.name).toBe('Asha');
    expect(line.body.data.password).toBe('[redacted]');
  });
});
