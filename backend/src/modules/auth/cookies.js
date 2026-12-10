import { API_PREFIX } from '../../config/constants.js';
import { ACCESS_TOKEN_TTL_SECONDS } from './tokens.service.js';

/**
 * Session cookies (plan A5, A6): HttpOnly, SameSite=Lax, Secure in production.
 * `cc_at` (access JWT) is sent everywhere; `cc_rt` (refresh token) only to `/api/v1/auth`.
 */
export const ACCESS_COOKIE = 'cc_at';
export const REFRESH_COOKIE = 'cc_rt';
export const REFRESH_COOKIE_PATH = `${API_PREFIX}/auth`;

function base(env) {
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    domain: env.auth.cookieDomain,
  };
}

export function setSessionCookies(res, env, { accessToken, refreshToken }) {
  res.cookie(ACCESS_COOKIE, accessToken, {
    ...base(env),
    path: '/',
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...base(env),
    path: REFRESH_COOKIE_PATH,
    maxAge: env.auth.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookies(res, env) {
  res.clearCookie(ACCESS_COOKIE, { ...base(env), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...base(env), path: REFRESH_COOKIE_PATH });
}

export function requestMeta(req) {
  return { ip: req.ip, userAgent: req.get('user-agent') };
}
