import cors from 'cors';
import helmet from 'helmet';
import { ForbiddenError } from '../errors/index.js';

/** Secure default headers. The API serves JSON only, so the CSP can deny everything. */
export function securityHeaders() {
  return helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'same-site' },
  });
}

/**
 * CORS limited to the allowlist, with credentials (plan §8.2). A request without an Origin header
 * (same-origin GET, server-to-server, curl) passes; a request from an unlisted origin is rejected
 * with 403 instead of silently getting no CORS headers. CORS is never treated as authentication.
 * @param {string[]} allowedOrigins
 */
export function corsAllowlist(allowedOrigins) {
  const allowed = new Set(allowedOrigins);
  return cors({
    origin(origin, callback) {
      if (!origin || allowed.has(origin)) return callback(null, true);
      return callback(new ForbiddenError('Origin not allowed', { code: 'ORIGIN_NOT_ALLOWED' }));
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-Request-Id', 'Last-Event-ID'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  });
}
