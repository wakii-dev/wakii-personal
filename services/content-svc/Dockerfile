# content-svc — multi-stage per platform/conventions/01-dockerfile-pattern.md.
# Lockfile: LOCAL pnpm-lock.yaml (this directory, pnpm install --ignore-workspace) because
# build context = services/content-svc — the root workspace lockfile is outside the context
# (pattern exams-svc/pdf-svc).
# Healthcheck is NOT declared here (conventions/01 rule 4) — single source of truth:
# platform/docker-compose.yml.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile

FROM deps AS build
COPY tsconfig.json ./
COPY src ./src
RUN pnpm exec tsc -p tsconfig.json

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# boot migration đọc dist/db/migrations (server.ts resolve cạnh server.js) — SQL
# không qua tsc, copy thẳng (pattern exams-svc:62 / pdf-svc:24)
COPY src/db/migrations ./dist/db/migrations
COPY package.json ./
USER node
EXPOSE 8084
CMD ["node", "dist/server.js"]
