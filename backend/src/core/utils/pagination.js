import { BadRequestError } from '../errors/index.js';

/**
 * Pagination helpers (plan A16).
 * - Keyset: plain lists order by `(created_at, id)` and page with an opaque cursor.
 * - Offset: geo search orders by distance and pages with `?page=`.
 */

/** @param {{ createdAt: Date, id: number }} row */
export function encodeCursor({ createdAt, id }) {
  const time = createdAt instanceof Date ? createdAt : new Date(createdAt);
  if (Number.isNaN(time.getTime()) || !Number.isSafeInteger(id) || id <= 0) {
    throw new TypeError('A cursor needs a valid createdAt and a positive integer id');
  }
  return Buffer.from(JSON.stringify({ t: time.toISOString(), i: id })).toString('base64url');
}

/**
 * @param {string | undefined} cursor
 * @returns {{ createdAt: Date, id: number } | null} null when no cursor was given.
 * @throws {BadRequestError} When the cursor is malformed or tampered with.
 */
export function decodeCursor(cursor) {
  if (cursor === undefined || cursor === null || cursor === '') return null;
  const invalid = () => new BadRequestError('The cursor is invalid', { code: 'INVALID_CURSOR' });
  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(String(cursor), 'base64url').toString('utf8'));
  } catch {
    throw invalid();
  }
  const createdAt = new Date(parsed?.t);
  const id = parsed?.i;
  if (typeof parsed?.t !== 'string' || Number.isNaN(createdAt.getTime())) throw invalid();
  if (!Number.isSafeInteger(id) || id <= 0) throw invalid();
  return { createdAt, id };
}

const KEYSET_SQL = {
  desc: '(?? < ? OR (?? = ? AND ?? < ?))',
  asc: '(?? > ? OR (?? = ? AND ?? > ?))',
};

/**
 * Adds keyset ordering, the "after cursor" condition and `LIMIT limit + 1` to a Knex query.
 * Pass the result to `toKeysetPage` with the same limit.
 *
 * @param {import('knex').Knex.QueryBuilder} query
 * @param {object} options
 * @param {string | undefined} options.cursor Raw `?cursor=` value.
 * @param {number} options.limit Page size.
 * @param {'asc' | 'desc'} [options.direction] Newest first by default.
 * @param {string} [options.createdAtColumn]
 * @param {string} [options.idColumn]
 */
export function applyKeyset(query, options) {
  const {
    cursor,
    limit,
    direction = 'desc',
    createdAtColumn = 'created_at',
    idColumn = 'id',
  } = options;
  if (direction !== 'asc' && direction !== 'desc') throw new TypeError('Invalid direction');
  const after = decodeCursor(cursor);
  if (after) {
    query.whereRaw(KEYSET_SQL[direction], [
      createdAtColumn,
      after.createdAt,
      createdAtColumn,
      after.createdAt,
      idColumn,
      after.id,
    ]);
  }
  return query
    .orderBy(createdAtColumn, direction)
    .orderBy(idColumn, direction)
    .limit(limit + 1);
}

/**
 * Turns `limit + 1` fetched rows into a page.
 * @param {Array<object>} rows
 * @param {number} limit
 * @param {(row: object) => { createdAt: Date, id: number }} [keyOf] Reads the cursor key of a row.
 * @returns {{ items: Array<object>, nextCursor: string | null }}
 */
export function toKeysetPage(
  rows,
  limit,
  keyOf = (row) => ({ createdAt: row.created_at, id: row.id }),
) {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? encodeCursor(keyOf(items[items.length - 1])) : null;
  return { items, nextCursor };
}

/** `?page=` (1-based) and `?limit=` → SQL offset. */
export function offsetFor({ page = 1, limit }) {
  return (page - 1) * limit;
}

/** Meta block for offset-paged responses. */
export function offsetMeta({ page = 1, limit, total }) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return { page, limit, total, totalPages, hasMore: page < totalPages };
}
