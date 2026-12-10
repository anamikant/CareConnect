import { describe, expect, it } from 'vitest';
import {
  ALL_PERMISSIONS,
  EVENT_NAMES,
  PUBLIC_ROLES,
  emailSchema,
  idSchema,
  isPermission,
  latLngSchema,
  moneySchema,
  paginationSchema,
  passwordSchema,
  phoneSchema,
} from '../src/index.js';

describe('idSchema', () => {
  it('coerces numeric strings and rejects non-positive or fractional ids', () => {
    expect(idSchema.parse('42')).toBe(42);
    expect(idSchema.safeParse('0').success).toBe(false);
    expect(idSchema.safeParse('-3').success).toBe(false);
    expect(idSchema.safeParse('1.5').success).toBe(false);
    expect(idSchema.safeParse('abc').success).toBe(false);
  });
});

describe('paginationSchema', () => {
  it('applies the default limit and caps it at 50', () => {
    expect(paginationSchema.parse({})).toEqual({ limit: 20 });
    expect(paginationSchema.safeParse({ limit: '51' }).success).toBe(false);
  });

  it('rejects cursor and page together', () => {
    expect(paginationSchema.safeParse({ cursor: 'abc', page: '2' }).success).toBe(false);
    expect(paginationSchema.parse({ page: '2' })).toEqual({ limit: 20, page: 2 });
  });
});

describe('moneySchema', () => {
  it('accepts whole non-negative paise only', () => {
    expect(moneySchema.parse(150000)).toBe(150000);
    expect(moneySchema.safeParse(10.5).success).toBe(false);
    expect(moneySchema.safeParse(-1).success).toBe(false);
  });
});

describe('latLngSchema', () => {
  it('validates coordinate ranges', () => {
    expect(latLngSchema.parse({ lat: '12.97', lng: '77.59' })).toEqual({ lat: 12.97, lng: 77.59 });
    expect(latLngSchema.safeParse({ lat: 91, lng: 0 }).success).toBe(false);
    expect(latLngSchema.safeParse({ lat: 0, lng: 181 }).success).toBe(false);
  });
});

describe('phoneSchema', () => {
  it('requires E.164 format', () => {
    expect(phoneSchema.parse(' +919876543210 ')).toBe('+919876543210');
    expect(phoneSchema.safeParse('9876543210').success).toBe(false);
  });
});

describe('emailSchema', () => {
  it('trims and lowercases', () => {
    expect(emailSchema.parse('  Asha@Example.COM ')).toBe('asha@example.com');
    expect(emailSchema.safeParse('not-an-email').success).toBe(false);
  });
});

describe('passwordSchema', () => {
  it('needs at least 8 characters with letters and numbers', () => {
    expect(passwordSchema.safeParse('abcdefg1').success).toBe(true);
    expect(passwordSchema.safeParse('abcdefgh').success).toBe(false);
    expect(passwordSchema.safeParse('12345678').success).toBe(false);
    expect(passwordSchema.safeParse('abc1').success).toBe(false);
  });
});

describe('constants', () => {
  it('never offers admin as a public role', () => {
    expect(PUBLIC_ROLES).not.toContain('admin');
  });

  it('exposes the permission and event catalogues', () => {
    expect(ALL_PERMISSIONS).toContain('admins.manage');
    expect(isPermission('verification.review')).toBe(true);
    expect(isPermission('root')).toBe(false);
    expect(new Set(EVENT_NAMES).size).toBe(EVENT_NAMES.length);
  });
});
