import { geocodeQuerySchema, reverseGeocodeQuerySchema } from '@careconnect/shared';
import { Router } from 'express';
import { ok } from '../../core/http/index.js';
import { validate } from '../../core/middleware/index.js';

/** `GET /geo/geocode?address=` and `GET /geo/reverse?lat&lng` with the server-side key. */
export function createGeoRouter({ service, guards }) {
  const router = Router();
  const meta = () => ({ enabled: service.enabled });

  router.get(
    '/geo/geocode',
    guards.authenticate,
    validate({ query: geocodeQuerySchema }),
    async (req, res) => ok(res, await service.geocode(req.valid.query.address), meta()),
  );

  router.get(
    '/geo/reverse',
    guards.authenticate,
    validate({ query: reverseGeocodeQuerySchema }),
    async (req, res) =>
      ok(res, await service.reverse(req.valid.query.lat, req.valid.query.lng), meta()),
  );

  return router;
}
