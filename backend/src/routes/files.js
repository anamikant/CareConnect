import { Router } from 'express';
import { NotFoundError } from '../core/errors/index.js';
import { mimeForKey } from '../infra/storage/index.js';

/**
 * `GET /files/signed/:token`: serves a file from local storage when the HMAC token is authentic
 * and unexpired (development stand-in for S3 pre-signed URLs, plan A9). Any problem is a plain 404
 * so tokens cannot be probed.
 */
export function signedFilesRouter({ storage }) {
  const router = Router();
  router.get('/files/signed/:token', async (req, res) => {
    const key = storage.resolveToken(req.params.token);
    const body = key ? await storage.get(key) : null;
    if (!body) throw new NotFoundError('File not found');
    res.setHeader('Content-Type', mimeForKey(key));
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    return res.status(200).send(body);
  });
  return router;
}
