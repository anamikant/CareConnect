import 'dotenv/config';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 5000);

const server = createApp().listen(port, () => {
  console.log(`CareConnect API listening on http://localhost:${port}`);
});

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
