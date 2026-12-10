/** Fixed limits that are part of the security model (plan §8.2), not deployment settings. */
export const API_PREFIX = '/api/v1';
export const JSON_BODY_LIMIT = '100kb';
export const READINESS_TIMEOUT_MS = 2000;
export const SHUTDOWN_TIMEOUT_MS = 10_000;
export const JOB_BATCH_SIZE = 500;
