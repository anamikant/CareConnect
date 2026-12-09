import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The API is reached through the same origin (/api → :5000), so cookies stay first-party and
// development needs no CORS (plan A6).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:5000' },
    },
  },
  test: {
    environment: 'jsdom',
    css: false,
    setupFiles: ['./src/test/setup.js'],
  },
});
