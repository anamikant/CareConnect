import { describe, expect, it } from 'vitest';
import {
  BadRequestError,
  ConflictError,
  ServiceUnavailableError,
} from '../../src/core/errors/index.js';
import {
  generateOtp,
  hmacSha256,
  randomToken,
  safeEqual,
  sha256,
} from '../../src/core/utils/crypto.js';
import {
  bookingTotal,
  multiplyMinor,
  paiseToRupees,
  rupeesToPaise,
} from '../../src/core/utils/money.js';
import { mapMysqlError } from '../../src/core/utils/mysqlErrors.js';
import {
  decodeCursor,
  encodeCursor,
  offsetFor,
  offsetMeta,
  toKeysetPage,
} from '../../src/core/utils/pagination.js';
import { addHours, daysBetween, isExpired, toDateOnly } from '../../src/core/utils/time.js';

describe('pagination', () => {
  it('round-trips a keyset cursor', () => {
    const key = { createdAt: new Date('2026-12-10T10:20:30.123Z'), id: 42 };
    expect(decodeCursor(encodeCursor(key))).toEqual(key);
    expect(decodeCursor(undefined)).toBeNull();
  });

  it('rejects malformed or tampered cursors with 400', () => {
    const bad = [
      'not-base64-json',
      Buffer.from('{"t":"nope","i":1}').toString('base64url'),
      Buffer.from('{"t":"2026-01-01T00:00:00Z","i":-1}').toString('base64url'),
      Buffer.from('{"t":"2026-01-01T00:00:00Z","i":"1"}').toString('base64url'),
    ];
    for (const cursor of bad) {
      expect(() => decodeCursor(cursor)).toThrow(BadRequestError);
    }
  });

  it('builds a page from limit + 1 rows', () => {
    const rows = [3, 2, 1].map((id) => ({ id, created_at: new Date(Date.UTC(2026, 0, id)) }));
    const page = toKeysetPage(rows, 2);
    expect(page.items.map((r) => r.id)).toEqual([3, 2]);
    expect(decodeCursor(page.nextCursor)).toEqual({ createdAt: rows[1].created_at, id: 2 });
    expect(toKeysetPage(rows, 3).nextCursor).toBeNull();
  });

  it('computes offsets and meta', () => {
    expect(offsetFor({ page: 3, limit: 20 })).toBe(40);
    expect(offsetMeta({ page: 2, limit: 20, total: 41 })).toEqual({
      page: 2,
      limit: 20,
      total: 41,
      totalPages: 3,
      hasMore: true,
    });
    expect(offsetMeta({ page: 1, limit: 20, total: 0 }).totalPages).toBe(1);
  });
});

describe('money', () => {
  it('computes booking totals on integers', () => {
    expect(bookingTotal({ hourlyRate: 45_050, hoursPerDay: 8, durationDays: 30 })).toBe(10_812_000);
  });

  it('rejects fractions, negatives and overflow', () => {
    expect(() => multiplyMinor(1.5, 2)).toThrow(RangeError);
    expect(() => multiplyMinor(100, -1)).toThrow(RangeError);
    expect(() => multiplyMinor(4_000_000_000, 2)).toThrow(RangeError);
  });

  it('converts rupees and paise without float errors', () => {
    expect(rupeesToPaise('450.10')).toBe(45_010);
    expect(rupeesToPaise(0.29)).toBe(29);
    expect(rupeesToPaise('12')).toBe(1200);
    expect(() => rupeesToPaise('1.234')).toThrow(RangeError);
    expect(() => rupeesToPaise('-5')).toThrow(RangeError);
    expect(paiseToRupees(45_005)).toBe('450.05');
  });
});

describe('time', () => {
  it('handles expiry and UTC dates', () => {
    const base = new Date('2026-12-10T23:30:00Z');
    expect(toDateOnly(addHours(base, 1))).toBe('2026-12-11');
    expect(isExpired(base, base)).toBe(true);
    expect(isExpired(addHours(base, 1), base)).toBe(false);
    expect(daysBetween('2026-12-10', '2027-01-09')).toBe(30);
  });
});

describe('crypto', () => {
  it('generates zero-padded numeric OTPs', () => {
    for (let i = 0; i < 200; i += 1) expect(generateOtp()).toMatch(/^\d{6}$/);
  });

  it('hashes and compares safely', () => {
    expect(sha256('abc')).toHaveLength(64);
    expect(hmacSha256('pepper', '123456')).not.toBe(hmacSha256('other', '123456'));
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(safeEqual('abc', undefined)).toBe(false);
    expect(randomToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});

describe('mapMysqlError', () => {
  const dbError = (code) =>
    Object.assign(new Error('raw sql message'), { code, sqlState: '23000' });

  it('maps constraint errors to safe API errors', () => {
    expect(mapMysqlError(dbError('ER_DUP_ENTRY'))).toBeInstanceOf(ConflictError);
    expect(mapMysqlError(dbError('ER_ROW_IS_REFERENCED_2')).status).toBe(409);
    expect(mapMysqlError(dbError('ER_NO_REFERENCED_ROW_2')).status).toBe(400);
    expect(mapMysqlError(dbError('ER_CHECK_CONSTRAINT_VIOLATED')).status).toBe(400);
    expect(mapMysqlError(dbError('ER_LOCK_DEADLOCK')).code).toBe('CONCURRENT_UPDATE');
    expect(mapMysqlError(dbError('ER_DUP_ENTRY')).message).not.toContain('raw sql');
  });

  it('maps connection failures to 503 and ignores other errors', () => {
    expect(mapMysqlError(Object.assign(new Error(), { code: 'ECONNREFUSED' }))).toBeInstanceOf(
      ServiceUnavailableError,
    );
    expect(mapMysqlError(new Error('plain'))).toBeNull();
    expect(mapMysqlError(dbError('ER_PARSE_ERROR'))).toBeNull();
  });
});
