# syntax=docker/dockerfile:1

# ── Build ────────────────────────────────────────────────────────────────
FROM node:26-slim AS build
WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN npm ci

COPY . .
# Placeholders so the build can validate env vars; real values come at runtime.
RUN DATABASE_URL=/tmp/build.db ORIGIN=http://localhost BETTER_AUTH_SECRET=build-only \
    npx svelte-kit sync && \
    DATABASE_URL=/tmp/build.db ORIGIN=http://localhost BETTER_AUTH_SECRET=build-only \
    npm run build

# ── Runtime ──────────────────────────────────────────────────────────────
# adapter-node bundles all (dev)dependencies into build/, so no node_modules needed.
FROM node:26-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    DATABASE_URL=/data/planner.db \
    MIGRATIONS_DIR=/app/drizzle \
    BODY_SIZE_LIMIT=4M

COPY --from=build --chown=node:node /app/build ./build
COPY --from=build --chown=node:node /app/drizzle ./drizzle
COPY --from=build --chown=node:node /app/package.json ./package.json

RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/login').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "build"]
