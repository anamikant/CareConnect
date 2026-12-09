import { describe, expect, it, vi } from 'vitest';
import { randomToken } from '../../src/core/utils/crypto.js';
import { createMailer } from '../../src/infra/mail/index.js';

const MAILPIT_API = process.env.MAILPIT_API_URL ?? 'http://127.0.0.1:8025';

/** MAIL_DRIVER=smtp against Mailpit from docker compose (acceptance check for T0.3). */
describe.skipIf(process.env.MAILPIT_API_URL === 'off')('smtp driver with Mailpit', () => {
  it('delivers an OTP email that shows up in Mailpit', async () => {
    const mailer = await createMailer({
      driver: 'smtp',
      smtpHost: process.env.SMTP_HOST || '127.0.0.1',
      smtpPort: Number(process.env.SMTP_PORT || 1025),
      from: 'CareConnect <no-reply@careconnect.local>',
    });
    const to = `otp-${randomToken(6)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')}@test.careconnect.local`;
    try {
      await mailer.send({ to, template: 'otp', data: { code: '482915', purpose: 'register' } });
    } finally {
      await mailer.close();
    }

    const found = await vi.waitFor(
      async () => {
        const res = await fetch(
          `${MAILPIT_API}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`,
        );
        const body = await res.json();
        expect(body.messages?.length).toBe(1);
        return body.messages[0];
      },
      { timeout: 5000, interval: 200 },
    );
    expect(found.Subject).toContain('482915');
  });
});
