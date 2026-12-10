import { describe, expect, it } from 'vitest';
import { originCheck } from '../../src/core/middleware/originCheck.js';

function run(method, headers) {
  const req = { method, get: (name) => headers[name.toLowerCase()] };
  let result = 'not-called';
  originCheck(['https://app.example'])(req, {}, (err) => {
    result = err ? err.code : 'next';
  });
  return result;
}

describe('originCheck', () => {
  it('ignores safe methods', () => {
    expect(run('GET', { origin: 'https://evil.example' })).toBe('next');
    expect(run('OPTIONS', { origin: 'https://evil.example' })).toBe('next');
  });

  it('allows a listed Origin and a listed Referer', () => {
    expect(run('POST', { origin: 'https://app.example' })).toBe('next');
    expect(run('PATCH', { referer: 'https://app.example/bookings/1' })).toBe('next');
  });

  it('blocks unlisted, null and malformed sources on state-changing methods', () => {
    expect(run('POST', { origin: 'https://evil.example' })).toBe('CSRF_ORIGIN_MISMATCH');
    expect(run('DELETE', { origin: 'null' })).toBe('CSRF_ORIGIN_MISMATCH');
    expect(run('PUT', { referer: 'not a url' })).toBe('CSRF_ORIGIN_MISMATCH');
    expect(run('POST', { referer: 'https://app.example.evil.com/x' })).toBe('CSRF_ORIGIN_MISMATCH');
  });

  it('prefers Origin over Referer', () => {
    expect(run('POST', { origin: 'https://evil.example', referer: 'https://app.example/' })).toBe(
      'CSRF_ORIGIN_MISMATCH',
    );
  });

  it('allows non-browser clients that send neither header', () => {
    expect(run('POST', {})).toBe('next');
  });
});
