import express from 'express';

/**
 * Builds the Express application without listening, so tests can drive it with supertest.
 * T0.2 replaces this placeholder with the full middleware chain and module routers.
 */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/healthz', (_req, res) => {
    res.json({ data: { status: 'ok' } });
  });

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  return app;
}
