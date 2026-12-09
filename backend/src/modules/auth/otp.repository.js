/** All SQL for `otp_codes` (plan §6.2). One row per (email, purpose), upserted on each send. */
export function createOtpRepository(db) {
  const q = (trx) => (trx ?? db)('otp_codes');

  return {
    findForUpdate(email, purpose, trx) {
      return q(trx).where({ email, purpose }).forUpdate().first();
    },

    upsert(row, trx) {
      return q(trx)
        .insert(row)
        .onConflict(['email', 'purpose'])
        .merge([
          'code_hash',
          'attempts',
          'send_count',
          'last_sent_at',
          'expires_at',
          'consumed_at',
        ]);
    },

    incrementAttempts(id, trx) {
      return q(trx)
        .where({ id })
        .update({ attempts: db.raw('attempts + 1') });
    },

    consume(id, trx) {
      return q(trx).where({ id }).update({ consumed_at: new Date() });
    },

    /** Deletes up to `limit` rows that are used or expired and outside the send window. */
    async purge(limit, now = new Date()) {
      const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
      const [result] = await db.raw(
        'DELETE FROM otp_codes WHERE last_sent_at < ? AND (consumed_at IS NOT NULL OR expires_at <= ?) LIMIT ?',
        [hourAgo, now, limit],
      );
      return result.affectedRows;
    },
  };
}
