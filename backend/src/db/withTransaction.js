/**
 * Runs `fn(trx)` inside a transaction (plan A2).
 *
 * If `outerTrx` is given, `fn` joins that transaction instead of opening a new one, so services
 * can call each other and still commit or roll back as one unit. Otherwise a new transaction is
 * committed when `fn` resolves and rolled back when it throws.
 *
 * @template T
 * @param {import('knex').Knex} db
 * @param {(trx: import('knex').Knex.Transaction) => Promise<T>} fn
 * @param {import('knex').Knex.Transaction} [outerTrx]
 * @returns {Promise<T>}
 */
export async function withTransaction(db, fn, outerTrx) {
  if (outerTrx) return fn(outerTrx);
  return db.transaction((trx) => fn(trx));
}
