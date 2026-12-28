# Imagen de la API. Se construye desde la raíz del monorepo:
#   docker build -f infra/docker/api.Dockerfile .
FROM public.ecr.aws/docker/library/node:24-alpine AS base
ENV npm_config_store_dir=/pnpm/store
RUN corepack enable
WORKDIR /repo

FROM base AS build
# Primero solo el lockfile: la descarga de dependencias queda en su propia capa y
# el store de pnpm se reutiliza entre builds aunque cambie el código.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm fetch
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm install --offline --frozen-lockfile --filter @tallerlab/api...
RUN pnpm --filter "@tallerlab/api..." build
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm --filter @tallerlab/api deploy --prod --legacy /out

FROM public.ecr.aws/docker/library/node:24-alpine AS runtime
# Aplica el parche de Alpine para CVE-2026-124747 aunque la imagen base todavía no lo incluya.
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client
# npm y corepack no se usan al correr y traen sus propias vulnerabilidades.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
  /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
ARG APP_VERSION=dev
ARG GIT_COMMIT=local
ENV NODE_ENV=production PORT=3000 APP_VERSION=$APP_VERSION GIT_COMMIT=$GIT_COMMIT
WORKDIR /app
COPY --from=build --chown=node:node /out ./
COPY --from=build --chown=node:node /repo/apps/api/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1
# Las migraciones son compatibles hacia atrás, se aplican al arrancar.
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && node dist/main.js"]
