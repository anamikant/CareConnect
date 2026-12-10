import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { registerUser } from '../helpers/auth.js';
import { EXE, PDF, PNG } from '../helpers/files.js';

/**
 * Upload fuzzing against the real profile-photo endpoint (plan T6.1). Only real images pass the
 * magic-byte check; whatever the client claims about name or type is ignored, and the stored
 * key never contains the client's file name.
 */
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const HTML = Buffer.from('<!doctype html><script>alert(1)</script>');
const GIF = Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'binary');
const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, ...Buffer.alloc(60)]);

describe('upload fuzzing', () => {
  let ctx;
  let member;
  beforeAll(async () => {
    ctx = buildTestApp();
    member = await registerUser(ctx, { role: 'seeker' });
  });
  afterAll(() => ctx.close());

  const upload = (buffer, filename = 'photo.png', contentType = 'image/png') =>
    member.agent
      .post('/api/v1/files/profile-photo')
      .attach('photo', buffer, { filename, contentType });

  it('rejects every non-image payload whatever it claims to be', async () => {
    const payloads = {
      svg: SVG,
      html: HTML,
      gif: GIF,
      zip: ZIP,
      exe: EXE,
      pdf: PDF,
      empty: Buffer.alloc(0),
      oneByte: Buffer.from([0x89]),
      truncatedPng: PNG.subarray(0, 4),
    };
    for (let i = 0; i < 25; i += 1) payloads[`random${i}`] = randomBytes(16 + i * 40);
    const accepted = [];
    for (const [name, buffer] of Object.entries(payloads)) {
      const res = await upload(buffer);
      if (res.status < 400 || res.status >= 500) accepted.push(`${name} → ${res.status}`);
    }
    expect(accepted).toEqual([]);
  });

  it('ignores hostile file names and stores under a server-made key', async () => {
    const res = await upload(PNG, '../../../etc/passwd.png', 'text/html');
    expect(res.status).toBe(200);
    const row = await ctx.db('seeker_profiles').where({ user_id: member.user.id }).first();
    expect(row.photo_key).toMatch(
      new RegExp(`^profile-photos/${member.user.id}/[0-9a-f-]{36}\\.png$`),
    );
  });

  it('refuses a second file in the same field and oversized bodies', async () => {
    const twice = await member.agent
      .post('/api/v1/files/profile-photo')
      .attach('photo', PNG, { filename: 'a.png' })
      .attach('photo', PNG, { filename: 'b.png' });
    expect(twice.status).toBeGreaterThanOrEqual(400);
    expect(twice.status).toBeLessThan(500);
    const huge = await upload(Buffer.concat([PNG, Buffer.alloc(6 * 1024 * 1024)]));
    expect(huge.status).toBe(413);
  });
});
