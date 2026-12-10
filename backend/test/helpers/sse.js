import http from 'node:http';
import request from 'supertest';
import { ALLOWED_ORIGIN } from './app.js';

/** Signs in and returns a `Cookie` header value carrying the access token. */
export async function accessCookie(ctx, email, password) {
  const res = await request(ctx.app)
    .post('/api/v1/auth/login')
    .set('Origin', ALLOWED_ORIGIN)
    .send({ email, password })
    .expect(200);
  return res.headers['set-cookie'].map((c) => c.split(';')[0]).join('; ');
}

function parse(block) {
  const event = { event: 'message', data: '' };
  for (const line of block.split('\n')) {
    if (line.startsWith(':')) return { event: 'comment' };
    const [field, ...rest] = line.split(':');
    const value = rest.join(':').replace(/^ /, '');
    if (field === 'id') event.id = Number(value);
    else if (field === 'event') event.event = value;
    else if (field === 'data') event.data += value;
    else if (field === 'retry') event.retry = Number(value);
  }
  if (event.data) {
    try {
      event.data = JSON.parse(event.data);
    } catch {
      // Keep text.
    }
  }
  return event;
}

/**
 * Opens `GET /notifications/stream` on a listening server and collects parsed events.
 * @returns {Promise<{ status: number, headers: object, events: object[], next: Function, close: Function }>}
 */
export function openStream(baseUrl, cookie, lastEventId) {
  return new Promise((resolve, reject) => {
    const headers = { Cookie: cookie, Accept: 'text/event-stream' };
    if (lastEventId) headers['Last-Event-ID'] = String(lastEventId);
    const req = http.get(`${baseUrl}/api/v1/notifications/stream`, { headers }, (res) => {
      const events = [];
      let buffer = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        buffer += chunk;
        let index;
        while ((index = buffer.indexOf('\n\n')) >= 0) {
          events.push(parse(buffer.slice(0, index)));
          buffer = buffer.slice(index + 2);
        }
      });
      /** Resolves with the first collected event matching `predicate` (polls for up to 2 s). */
      async function next(predicate, timeoutMs = 2000) {
        const started = Date.now();
        while (Date.now() - started < timeoutMs) {
          const found = events.find(predicate);
          if (found) return found;
          await new Promise((r) => setTimeout(r, 10));
        }
        throw new Error('no matching event');
      }
      resolve({
        status: res.statusCode,
        headers: res.headers,
        events,
        next,
        close: () => req.destroy(),
      });
    });
    req.on('error', reject);
  });
}
