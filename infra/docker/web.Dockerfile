# Imagen del front para el entorno local o para hospedarlo en un servidor propio.
#   docker build -f infra/docker/web.Dockerfile .
FROM public.ecr.aws/docker/library/node:24-alpine AS base
ENV npm_config_store_dir=/pnpm/store
RUN corepack enable
WORKDIR /repo

FROM base AS build
ENV NEXT_TELEMETRY_DISABLED=1
# Primero solo el lockfile: la descarga de dependencias queda en su propia capa y
# el store de pnpm se reutiliza entre builds aunque cambie el código.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm fetch
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm install --offline --frozen-lockfile --filter @tallerlab/web...
RUN pnpm --filter "@tallerlab/web..." build

FROM public.ecr.aws/docker/library/node:24-alpine AS runtime
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client
# npm y corepack no se usan al correr y traen sus propias vulnerabilidades.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
  /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
# El proxy de /api (src/lib/proxy-api.ts) lee la URL de la API al correr.
ARG API_URL=http://api:3000
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3001 HOSTNAME=0.0.0.0 API_URL=$API_URL
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:3001/ >/dev/null || exit 1
CMD ["node", "apps/web/server.js"]
