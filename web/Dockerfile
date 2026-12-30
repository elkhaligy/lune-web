# syntax=docker/dockerfile:1

# 1. Build the static Vite SPA (lint + tests + typecheck + bundle)
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
ARG VITE_API_URL=
ENV VITE_API_URL=$VITE_API_URL
RUN npm run lint && npm test && npm run build
# What /version.json reports. A local build is not a release.
ARG VERSION=0.0.0-dev
ARG GIT_SHA=
RUN printf '{"version":"%s","commit":"%s"}\n' "$VERSION" "$GIT_SHA" > dist/version.json

# 2. Serve statically as non-root with SPA fallback for Spotify /callback
FROM nginxinc/nginx-unprivileged:stable-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/ || exit 1
