# CareConnect API image (Express 5). Build from the repository root:
#   docker build -f docker/api.Dockerfile -t careconnect-api .
# Configuration comes only from environment variables (see backend/.env.example); nothing secret
# is baked in. The same image runs migrations: `node node_modules/knex/bin/cli.js ... migrate:latest`
# (wrapped as `npm run db:migrate`), connecting as DB_MIGRATION_USER.

ARG NODE_VERSION=22

# 1. Production dependencies of the backend and the shared package only (no frontend, no tooling).
FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
# npm nests version-conflicted packages under the workspace folders; make sure both exist to copy.
RUN npm ci --omit=dev --workspace @careconnect/backend --include-workspace-root=false \
  && mkdir -p backend/node_modules shared/node_modules \
  && npm cache clean --force

# 2. Runtime: non-root, read-only code, writable storage directory for STORAGE_DRIVER=local.
FROM node:${NODE_VERSION}-alpine AS runtime
ENV NODE_ENV=production \
    PORT=5000 \
    LOCAL_STORAGE_DIR=/app/backend/storage
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/backend/node_modules ./backend/node_modules
COPY --from=deps /app/shared/node_modules ./shared/node_modules
COPY package.json ./
COPY shared/package.json shared/
COPY shared/src shared/src
COPY backend/package.json backend/knexfile.js backend/
COPY backend/src backend/src
COPY backend/migrations backend/migrations
COPY backend/scripts backend/scripts
RUN mkdir -p backend/storage && chown node:node backend/storage

USER node
WORKDIR /app/backend
EXPOSE 5000
# Liveness only: /healthz never touches MySQL. Orchestrators should use /readyz for readiness.
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/healthz" || exit 1
# node is PID 1 and handles SIGTERM itself (graceful shutdown in src/lifecycle.js).
CMD ["node", "src/server.js"]
