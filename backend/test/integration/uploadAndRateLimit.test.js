import { Router } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ok } from '../../src/core/http/index.js';
import { rateLimit, upload } from '../../src/core/middleware/index.js';
import { buildTestApp } from '../helpers/app.js';
import { EXE, JPEG, PDF, PNG } from '../helpers/files.js';

describe('upload middleware and rate limiter', () => {
  let ctx;
  beforeAll(() => {
    ctx = buildTestApp({
      mountRoutes: (router, deps) => {
        const r = Router();
        r.post(
          '/upload',
          ...upload(
            { photo: { kinds: ['image'], required: true }, doc: { kinds: ['image', 'pdf'] } },
            { maxBytes: 1024 },
          ),
          (req, res) =>
            ok(res, {
              files: Object.fromEntries(
                Object.entries(req.uploads).map(([k, v]) => [k, { mime: v.mime, ext: v.ext }]),
              ),
              body: req.body,
            }),
        );
        r.get(
          '/limited',
          rateLimit({ cache: deps.cache, name: 'test', max: 3, windowSeconds: 60 }),
          (_req, res) => ok(res, { fine: true }),
        );
        router.use(r);
      },
    });
  });
  afterAll(() => ctx.close());

  const post = () => request(ctx.app).post('/api/v1/upload');

  it('accepts real images and PDFs by magic bytes', async () => {
    const res = await post()
      .field('note', 'hello')
      .attach('photo', PNG, { filename: 'me.png', contentType: 'image/png' })
      .attach('doc', PDF, { filename: 'id.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(200);
    expect(res.body.data.files).toEqual({
      photo: { mime: 'image/png', ext: 'png' },
      doc: { mime: 'application/pdf', ext: 'pdf' },
    });
    expect(res.body.data.body).toEqual({ note: 'hello' });

    const jpeg = await post().attach('photo', JPEG, { filename: 'x.bin' });
    expect(jpeg.status).toBe(200);
    expect(jpeg.body.data.files.photo.mime).toBe('image/jpeg');
  });

  it('rejects an .exe renamed to .jpg, whatever the declared type', async () => {
    const res = await post().attach('photo', EXE, {
      filename: 'photo.jpg',
      contentType: 'image/jpeg',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].path).toBe('files.photo');
  });

  it('rejects a PDF where only images are allowed, and a missing required file', async () => {
    const res = await post().attach('photo', PDF, { filename: 'a.pdf' });
    expect(res.status).toBe(400);
    const missing = await post().field('x', '1');
    expect(missing.status).toBe(400);
    expect(missing.body.error.details[0].message).toMatch(/required/);
  });

  it('rejects oversized files and unexpected fields', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(2048)]);
    const res = await post().attach('photo', big, { filename: 'big.png' });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
    const extra = await post().attach('other', PNG, { filename: 'a.png' });
    expect(extra.status).toBe(400);
    expect(extra.body.error.code).toBe('INVALID_UPLOAD');
  });

  it('limits requests per window and reports Retry-After', async () => {
    for (let i = 0; i < 3; i += 1) {
      expect((await request(ctx.app).get('/api/v1/limited')).status).toBe(200);
    }
    const res = await request(ctx.app).get('/api/v1/limited');
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });
});
