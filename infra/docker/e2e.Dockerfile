# Corredor de las pruebas E2E. Se ejecuta en la red aislada de Compose:
#   docker run --network tallerlab-dev_default -e E2E_URL=http://taller-demo.web:3001 \
#     -e DATABASE_URL=postgresql://tallerlab:tallerlab@db:5432/tallerlab tallerlab-e2e
FROM mcr.microsoft.com/playwright:v1.64.1-noble
# La imagen de Playwright no trae corepack.
RUN npm install -g pnpm@11.9.0
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter "@tallerlab/e2e..."
WORKDIR /repo/apps/e2e
CMD ["pnpm", "exec", "playwright", "test"]
