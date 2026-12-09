import bcrypt from 'bcryptjs';

/**
 * bcrypt password hashing (plan §8.1). `verifyPassword` still runs bcrypt against a dummy hash
 * when there is no user, so response timing does not reveal whether an email is registered.
 */

const dummyHashes = new Map();

export function hashPassword(password, rounds) {
  return bcrypt.hash(password, rounds);
}

function dummyHash(rounds) {
  if (!dummyHashes.has(rounds)) {
    dummyHashes.set(rounds, bcrypt.hashSync('dummy-password-for-timing', rounds));
  }
  return dummyHashes.get(rounds);
}

/**
 * @param {string} password
 * @param {string | null | undefined} hash The stored hash, or nothing when the user is unknown.
 * @param {number} rounds Cost used for the dummy comparison.
 */
export async function verifyPassword(password, hash, rounds) {
  if (!hash) {
    await bcrypt.compare(password, dummyHash(rounds));
    return false;
  }
  return bcrypt.compare(password, hash);
}

/** A hash nobody knows the password for (admin accounts awaiting their OTP setup). */
export async function unusablePasswordHash(rounds, randomValue) {
  return bcrypt.hash(randomValue, rounds);
}
