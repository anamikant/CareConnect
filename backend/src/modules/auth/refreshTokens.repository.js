/** All SQL for `refresh_tokens` (plan §6.3). Tokens are stored as SHA-256 hashes only. */
export function createRefreshTokensRepository(db) {
  const q = (trx) => (trx ?? db)('refresh_tokens');

  return {
    insert(row, trx) {
      return q(trx).insert(row);
    },

    findByHashForUpdate(tokenHash, trx) {
      return q(trx).where({ token_hash: tokenHash }).forUpdate().first();
    },

    findByHash(tokenHash, trx) {
      return q(trx).where({ token_hash: tokenHash }).first();
    },

    markRotated(id, replacedByHash, trx) {
      return q(trx)
        .where({ id })
        .update({ revoked_at: new Date(), replaced_by_hash: replacedByHash });
    },

    revokeFamily(familyId, trx) {
      return q(trx)
        .where({ family_id: familyId })
        .whereNull('revoked_at')
        .update({ revoked_at: new Date() });
    },

    revokeAllForUser(userId, trx) {
      return q(trx)
        .where({ user_id: userId })
        .whereNull('revoked_at')
        .update({ revoked_at: new Date() });
    },

    countActiveForUser(userId, trx) {
      return q(trx)
        .where({ user_id: userId })
        .whereNull('revoked_at')
        .where('expires_at', '>', new Date())
        .count({ n: '*' })
        .first()
        .then((row) => Number(row.n));
    },

    /** Deletes up to `limit` tokens that expired more than a day ago. */
    async purge(limit, now = new Date()) {
      const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const [result] = await db.raw('DELETE FROM refresh_tokens WHERE expires_at < ? LIMIT ?', [
        dayAgo,
        limit,
      ]);
      return result.affectedRows;
    },
  };
}
