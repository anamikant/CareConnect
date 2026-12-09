import { renderTemplate } from './templates.js';

/**
 * Mail adapter (plan A4): `send({ to, template, data })` with the drivers
 * - `console`: development and tests; keeps the last messages in `outbox` and prints them
 *   (development only, so OTPs can be read without a mail server);
 * - `smtp`: nodemailer (Mailpit on :1025 in development);
 * - `ses`: Amazon SES v2.
 * Recipient addresses are never logged (plan §8.2).
 */

const OUTBOX_SIZE = 50;

function consoleDriver({ print }) {
  const outbox = [];
  return {
    name: 'console',
    outbox,
    async deliver(message) {
      outbox.push({ ...message, sentAt: new Date() });
      if (outbox.length > OUTBOX_SIZE) outbox.shift();
      if (print) {
        process.stdout.write(
          `\n--- mail (console driver) ---\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n-----------------------------\n`,
        );
      }
    },
    async close() {},
  };
}

async function smtpDriver({ smtpHost: host, smtpPort: port }) {
  const { default: nodemailer } = await import('nodemailer');
  const transport = nodemailer.createTransport({ host, port, secure: port === 465 });
  return {
    name: 'smtp',
    async deliver({ from, to, subject, text, html }) {
      await transport.sendMail({ from, to, subject, text, html });
    },
    async close() {
      transport.close();
    },
  };
}

async function sesDriver({ region }) {
  const { SESv2Client, SendEmailCommand } = await import('@aws-sdk/client-sesv2');
  const client = new SESv2Client({ region });
  return {
    name: 'ses',
    async deliver({ from, to, subject, text, html }) {
      await client.send(
        new SendEmailCommand({
          FromEmailAddress: from,
          Destination: { ToAddresses: [to] },
          Content: {
            Simple: {
              Subject: { Data: subject, Charset: 'UTF-8' },
              Body: {
                Text: { Data: text, Charset: 'UTF-8' },
                Html: { Data: html, Charset: 'UTF-8' },
              },
            },
          },
        }),
      );
    },
    async close() {
      client.destroy();
    },
  };
}

/** Synchronous console mailer (tests and development). */
export function createConsoleMailer(config, { logger, print = false } = {}) {
  return wrap(consoleDriver({ print }), config, logger);
}

/**
 * @param {object} config `env.mail` plus `region` (from `env.aws`).
 * @param {object} [options]
 * @param {import('pino').Logger} [options.logger]
 * @param {boolean} [options.print] Console driver: print messages to stdout.
 */
export async function createMailer(config, { logger, print = false } = {}) {
  if (config.driver === 'smtp') return wrap(await smtpDriver(config), config, logger);
  if (config.driver === 'ses') return wrap(await sesDriver(config), config, logger);
  return createConsoleMailer(config, { logger, print });
}

function wrap(driver, config, logger) {
  return {
    driver: driver.name,
    /** Console driver only: the last messages sent (tests read OTPs from here). */
    outbox: driver.outbox,
    /**
     * @param {{ to: string, template: string, data?: object }} message
     */
    async send({ to, template, data = {} }) {
      const rendered = renderTemplate(template, data);
      await driver.deliver({ from: config.from, to, template, ...rendered });
      logger?.info({ template, driver: driver.name }, 'mail sent');
    },
    close: () => driver.close(),
  };
}
