import { Router } from 'express';
import { ForbiddenError } from '../../core/errors/index.js';
import { ok } from '../../core/http/index.js';
import { upload } from '../../core/middleware/index.js';

/**
 * `POST /files/profile-photo` (multipart field `photo`): checks the image by its magic bytes,
 * stores it privately, and hands the key to the caller's profile module, which owns the column.
 * `photoTargets` maps a role to `(userId, key) => Promise<{ previousKey }>`.
 */
export function createFilesRouter({ service, guards, photoTargets }) {
  const router = Router();
  router.post(
    '/files/profile-photo',
    guards.authenticate,
    guards.requireRole('seeker', 'provider'),
    ...upload({ photo: { kinds: ['image'], required: true } }),
    async (req, res) => {
      const setPhoto = photoTargets.get(req.user.role);
      if (!setPhoto) throw new ForbiddenError();
      const key = await service.store('profile-photos', req.user.id, req.uploads.photo);
      try {
        const { previousKey } = await setPhoto(req.user.id, key);
        if (previousKey && previousKey !== key) await service.remove(previousKey);
      } catch (err) {
        await service.remove(key);
        throw err;
      }
      return ok(res, { photoUrl: await service.signedUrl(key) });
    },
  );
  return router;
}
