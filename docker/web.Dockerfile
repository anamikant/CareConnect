# CareConnect web image: the Vite build served by nginx, with /api proxied to the API.
# Build from the repository root:
#   docker build -f docker/web.Dockerfile -t careconnect-web .
# VITE_* values are compiled into the bundle, so they are build arguments, never secrets. The Google
# Maps browser key is public by design (restrict it by HTTP referrer in the Google Cloud console),
# so the SecretsUsedInArgOrEnv build warning about it is expected.
# API_UPSTREAM (runtime env, default api:5000) is where nginx sends /api requests.

ARG NODE_VERSION=22

# 1. Build the static bundle.
FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace @careconnect/frontend --include-workspace-root=false
COPY shared/src shared/src
COPY frontend frontend
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_GOOGLE_MAPS_BROWSER_KEY=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_GOOGLE_MAPS_BROWSER_KEY=${VITE_GOOGLE_MAPS_BROWSER_KEY}
RUN npm run build --workspace @careconnect/frontend

# 2. Serve it. The official image renders /etc/nginx/templates/*.template with envsubst at start.
FROM nginx:1.27-alpine AS runtime
ENV API_UPSTREAM=api:5000 \
    NGINX_ENVSUBST_FILTER=^API_UPSTREAM$
COPY docker/web/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/nginx-health || exit 1
