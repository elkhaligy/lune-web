# syntax=docker/dockerfile:1
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production DATABASE_PATH=/app/data/app.db

COPY package.json package-lock.json ./
# better-sqlite3 ships prebuilt binaries, so nothing needs compiling.
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

COPY drizzle ./drizzle
COPY src ./src

# Mount a persistent volume at /app/data so cached translations survive recreates.
RUN mkdir data && chown node:node data
USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:3000/health || exit 1

CMD ["node", "src/main.ts"]
