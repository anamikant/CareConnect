import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerCompleteSchema,
  registerStartSchema,
  registerVerifySchema,
  resetPasswordSchema,
} from '@careconnect/shared';
import { Router } from 'express';
import { accepted, created, noContent, ok } from '../../core/http/index.js';
import { rateLimit, validate } from '../../core/middleware/index.js';
import { toSelf } from '../users/index.js';
import { clearSessionCookies, REFRESH_COOKIE, requestMeta, setSessionCookies } from './cookies.js';

/** Auth endpoints (plan §7). Controllers only read validated input, call the service, respond. */
export function createAuthRouter({ service, guards, users, env, cache, loadPermissions }) {
  const router = Router();
  const limited = rateLimit({ cache, name: 'auth', max: env.rateLimits.authPerMinute });
  const body = (schema) => validate({ body: schema });

  async function sessionResponse(res, status, { user, accessToken, refreshToken }) {
    setSessionCookies(res, env, { accessToken, refreshToken });
    const permissions = user.role === 'admin' ? await loadPermissions(user.id) : undefined;
    const send = status === 201 ? created : ok;
    return send(res, { user: toSelf(user, { permissions }) });
  }

  router.post('/auth/register/start', limited, body(registerStartSchema), async (req, res) => {
    await service.registerStart(req.valid.body.email);
    return accepted(res, { message: 'If this email can be used, a code is on its way.' });
  });

  router.post('/auth/register/verify', limited, body(registerVerifySchema), async (req, res) => {
    const { email, code, purpose } = req.valid.body;
    return ok(res, await service.registerVerify(email, code, purpose));
  });

  router.post(
    '/auth/register/complete',
    limited,
    body(registerCompleteSchema),
    async (req, res) => {
      const result = await service.registerComplete(req.valid.body, requestMeta(req));
      return sessionResponse(res, 201, result);
    },
  );

  router.post('/auth/login', limited, body(loginSchema), async (req, res) => {
    const { email, password } = req.valid.body;
    return sessionResponse(res, 200, await service.login(email, password, requestMeta(req)));
  });

  router.post('/auth/refresh', async (req, res) => {
    try {
      const result = await service.refresh(req.cookies?.[REFRESH_COOKIE], requestMeta(req));
      return await sessionResponse(res, 200, result);
    } catch (err) {
      clearSessionCookies(res, env);
      throw err;
    }
  });

  router.post('/auth/logout', async (req, res) => {
    await service.logout(req.cookies?.[REFRESH_COOKIE]);
    clearSessionCookies(res, env);
    return noContent(res);
  });

  router.post('/auth/logout-all', guards.authenticate, async (req, res) => {
    await service.logoutAll(req.user.id);
    clearSessionCookies(res, env);
    return noContent(res);
  });

  router.post('/auth/password/forgot', limited, body(forgotPasswordSchema), async (req, res) => {
    await service.forgotPassword(req.valid.body.email);
    return accepted(res, { message: 'If this email has an account, a code is on its way.' });
  });

  router.post('/auth/password/reset', limited, body(resetPasswordSchema), async (req, res) => {
    await service.resetPassword(req.valid.body);
    clearSessionCookies(res, env);
    return noContent(res);
  });

  router.get('/auth/me', guards.authenticate, async (req, res) => {
    const user = await users.getById(req.user.id);
    const permissions = user.role === 'admin' ? await loadPermissions(user.id) : undefined;
    return ok(res, { user: toSelf(user, { permissions }) });
  });

  // Credential change sits with auth because it replaces the session cookies.
  router.post(
    '/users/me/password',
    guards.authenticate,
    body(changePasswordSchema),
    async (req, res) => {
      const session = await service.changePassword(req.user.id, req.valid.body, requestMeta(req));
      setSessionCookies(res, env, session);
      return noContent(res);
    },
  );

  return router;
}
