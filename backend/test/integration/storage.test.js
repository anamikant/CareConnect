import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildKey } from '../../src/infra/storage/index.js';
import { createFileToken, verifyFileToken } from '../../src/infra/storage/local.js';
import { buildTestApp } from '../helpers/app.js';
import { PNG } from '../helpers/files.js';

describe('local storage driver', () => {
  let ctx;
  beforeAll(() => {
    ctx = buildTestApp();
  });
  afterAll(() => ctx.close());

  it('puts, gets, signs and deletes objects', async () => {
    const { storage } = ctx;
    const key = buildKey('profile-photos', 7, 'png');
    expect(key).toMatch(/^profile-photos\/7\/[0-9a-f-]{36}\.png$/);
    await storage.put(key, PNG, 'image/png');
    expect(Buffer.compare(await storage.get(key), PNG)).toBe(0);

    const url = await storage.getSignedUrl(key, 60);
    expect(url).toMatch(/^\/api\/v1\/files\/signed\//);
    const res = await request(ctx.app).get(url);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(Buffer.compare(res.body, PNG)).toBe(0);

    await storage.delete(key);
    expect(await storage.get(key)).toBeNull();
    expect((await request(ctx.app).get(url)).status).toBe(404);
  });

  it('rejects an expired signed URL', async () => {
    const key = buildKey('verification', 9, 'png');
    await ctx.storage.put(key, PNG);
    const past = Math.floor(Date.now() / 1000) - 1;
    const token = createFileToken(ctx.env.storage.fileUrlSecret, key, past);
    const res = await request(ctx.app).get(`/api/v1/files/signed/${token}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(verifyFileToken(ctx.env.storage.fileUrlSecret, token)).toBeNull();
  });

  it('rejects a tampered signed URL', async () => {
    const key = buildKey('verification', 9, 'png');
    await ctx.storage.put(key, PNG);
    const url = await ctx.storage.getSignedUrl(key, 60);
    const token = url.split('/').pop();
    const [payload, sig] = token.split('.');
    // Point the payload at another key, keep the old signature.
    const forged = Buffer.from(
      JSON.stringify({ k: 'verification/1/x.png', e: Math.floor(Date.now() / 1000) + 60 }),
    ).toString('base64url');
    const flipped = sig.slice(0, -1) + (sig.endsWith('0') ? '1' : '0');
    for (const bad of [`${forged}.${sig}`, `${payload}.${flipped}`, payload, `${token}.x`]) {
      expect((await request(ctx.app).get(`/api/v1/files/signed/${bad}`)).status).toBe(404);
    }
    expect(verifyFileToken('another-secret-another-secret-123', token)).toBeNull();
  });

  it('refuses keys that could escape the storage root', async () => {
    for (const key of ['../etc/passwd', 'a/../../b.png', '/abs/x.png', 'UP/1/x.png', 'a']) {
      await expect(ctx.storage.put(key, PNG)).rejects.toThrow(/Invalid storage key/);
    }
  });
});
