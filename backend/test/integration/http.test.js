import { Router } from 'express';
import request from 'supertest';
import { z } from 'zod';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ConflictError } from '../../src/core/errors/index.js';
import { ok } from '../../src/core/http/index.js';
import { validate } from '../../src/core/middleware/index.js';
import { createDb } from '../../src/db/knex.js';
import { ALLOWED_ORIGIN, buildTestApp } from '../helpers/app.js';
import { createAdminDb, testEnv } from '../helpers/db.js';

const itemSchema = {
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: z.object({ sort: z.enum(['newest', 'oldest']).default('newest') }),
  body: z.object({ name: z.string().trim().min(1).max(20), kind: z.enum(['a', 'b']) }),
};

function mountTestRoutes(admin) {
  return (router) => {
    const r = Router();
    r.post('/items/:id', validate(itemSchema), (req, res) => ok(res, req.valid));
    r.get('/boom', () => {
      throw new Error('secret internal detail');
    });
    r.get('/conflict', () => {
      throw new ConflictError('Already done', { code: 'ALREADY_DONE' });
    });
    r.post('/dup', async (_req, res) => {
      await admin.raw('INSERT INTO tmp_dup (email) VALUES (?)', ['a@example.com']);
      await admin.raw('INSERT INTO tmp_dup (email) VALUES (?)', ['a@example.com']);
      ok(res, null);
    });
    router.use('/test', r);
  };
}

describe('HTTP core', () => {
  let ctx;
  let admin;

  beforeAll(async () => {
    admin = createAdminDb();
    await admin.raw(
      'CREATE TEMPORARY TABLE tmp_dup (id INT AUTO_INCREMENT PRIMARY KEY, email VARCHAR(254) UNIQUE)',
    );
    ctx = buildTestApp({ mountRoutes: mountTestRoutes(admin) });
  });

  afterAll(async () => {
    await ctx.close();
    await admin.destroy();
  });

  describe('health', () => {
    it('GET /healthz reports the process as healthy', async () => {
      const res = await request(ctx.app).get('/healthz');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: { status: 'ok' } });
    });

    it('GET /readyz is 200 when MySQL answers', async () => {
      const res = await request(ctx.app).get('/readyz');
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ status: 'ready', checks: { database: 'ok' } });
    });

    it('GET /readyz is 503 when the database is down', async () => {
      const env = testEnv();
      const deadDb = createDb({ ...env.db, port: 1 }, { acquireTimeoutMs: 1000 });
      const down = buildTestApp({ db: deadDb });
      try {
        const res = await request(down.app).get('/readyz');
        expect(res.status).toBe(503);
        expect(res.body).toEqual({ error: { code: 'NOT_READY', message: 'Not ready' } });
      } finally {
        await down.close();
      }
    });
  });

  describe('error format', () => {
    it('unknown routes return 404 in the standard shape', async () => {
      const res = await request(ctx.app).get('/api/v1/nope');
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
    });

    it('unexpected errors become a generic 500 without internal details', async () => {
      const res = await request(ctx.app).get('/api/v1/test/boom');
      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
      });
      expect(JSON.stringify(res.body)).not.toContain('secret');
    });

    it('AppErrors keep their status and code', async () => {
      const res = await request(ctx.app).get('/api/v1/test/conflict');
      expect(res.status).toBe(409);
      expect(res.body.error).toEqual({ code: 'ALREADY_DONE', message: 'Already done' });
    });

    it('every response carries a request id, and a safe incoming one is kept', async () => {
      const fresh = await request(ctx.app).get('/healthz');
      expect(fresh.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
      const kept = await request(ctx.app).get('/healthz').set('X-Request-Id', 'trace-12345678');
      expect(kept.headers['x-request-id']).toBe('trace-12345678');
      const replaced = await request(ctx.app)
        .get('/healthz')
        .set('X-Request-Id', 'bad id <script>');
      expect(replaced.headers['x-request-id']).not.toBe('bad id <script>');
    });

    it('a MySQL duplicate key maps to 409 without leaking the value', async () => {
      const res = await request(ctx.app).post('/api/v1/test/dup');
      expect(res.status).toBe(409);
      expect(res.body.error).toEqual({ code: 'DUPLICATE', message: 'This record already exists' });
      expect(JSON.stringify(res.body)).not.toContain('a@example.com');
    });
  });

  describe('body parsing', () => {
    it('rejects malformed JSON with 400', async () => {
      const res = await request(ctx.app)
        .post('/api/v1/test/items/1')
        .set('Content-Type', 'application/json')
        .send('{"name":');
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_JSON');
    });

    it('rejects bodies over 100 KB with 413', async () => {
      const res = await request(ctx.app)
        .post('/api/v1/test/items/1')
        .send({ name: 'x', kind: 'a', padding: 'y'.repeat(110 * 1024) });
      expect(res.status).toBe(413);
      expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    });
  });

  describe('validate()', () => {
    it('passes parsed, coerced values and strips unknown keys', async () => {
      const res = await request(ctx.app)
        .post('/api/v1/test/items/42?sort=oldest&extra=1')
        .send({ name: '  Asha ', kind: 'a', role: 'admin' });
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        params: { id: 42 },
        query: { sort: 'oldest' },
        body: { name: 'Asha', kind: 'a' },
      });
    });

    it('rejects invalid params, query and body with field details', async () => {
      const res = await request(ctx.app)
        .post('/api/v1/test/items/abc?sort=random')
        .send({ name: '', kind: 'z' });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      const paths = res.body.error.details.map((d) => d.path).sort();
      expect(paths).toEqual(['body.kind', 'body.name', 'params.id', 'query.sort']);
    });

    it('rejects a missing body', async () => {
      const res = await request(ctx.app).post('/api/v1/test/items/1');
      expect(res.status).toBe(400);
      expect(res.body.error.details.map((d) => d.path).sort()).toEqual(['body.kind', 'body.name']);
    });
  });

  describe('CORS and origin check', () => {
    it('allows a listed origin with credentials', async () => {
      const res = await request(ctx.app).get('/healthz').set('Origin', ALLOWED_ORIGIN);
      expect(res.status).toBe(200);
      expect(res.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });

    it('rejects an unknown origin, including on preflight', async () => {
      const res = await request(ctx.app).get('/healthz').set('Origin', 'https://evil.example');
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('ORIGIN_NOT_ALLOWED');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();

      const preflight = await request(ctx.app)
        .options('/api/v1/test/items/1')
        .set('Origin', 'https://evil.example')
        .set('Access-Control-Request-Method', 'POST');
      expect(preflight.status).toBe(403);
    });

    it('blocks a cross-site POST by Origin before the handler runs', async () => {
      for (const origin of ['https://evil.example', 'null']) {
        const res = await request(ctx.app)
          .post('/api/v1/test/items/1')
          .set('Origin', origin)
          .send({ name: 'x', kind: 'a' });
        expect(res.status).toBe(403);
        expect(res.body.data).toBeUndefined();
      }
    });

    it('blocks a cross-site POST by Referer when Origin is missing', async () => {
      const res = await request(ctx.app)
        .post('/api/v1/test/items/1')
        .set('Referer', 'https://evil.example/page')
        .send({ name: 'x', kind: 'a' });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('CSRF_ORIGIN_MISMATCH');
    });

    it('allows a same-site POST', async () => {
      const res = await request(ctx.app)
        .post('/api/v1/test/items/1')
        .set('Origin', ALLOWED_ORIGIN)
        .send({ name: 'x', kind: 'a' });
      expect(res.status).toBe(200);
    });

    it('sets secure headers', async () => {
      const res = await request(ctx.app).get('/healthz');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['content-security-policy']).toContain("default-src 'none'");
      expect(res.headers['x-powered-by']).toBeUndefined();
    });
  });
});
