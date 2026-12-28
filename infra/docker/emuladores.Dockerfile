# Servicios externos emulados. Node 24 ejecuta TypeScript sin compilar y no hay dependencias.
FROM public.ecr.aws/docker/library/node:24-alpine
ENV NODE_ENV=production PORT=4010 HOST=0.0.0.0
WORKDIR /app
COPY --chown=node:node apps/emuladores/package.json ./
COPY --chown=node:node apps/emuladores/src ./src
USER node
EXPOSE 4010
HEALTHCHECK --interval=10s --timeout=3s CMD wget -qO- http://127.0.0.1:4010/health || exit 1
CMD ["node", "src/main.ts"]
