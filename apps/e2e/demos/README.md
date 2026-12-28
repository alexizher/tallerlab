# Videos de la landing

Graba los demos de `apps/web/public/demos` recorriendo la aplicación con un taller ficticio.
Hay que repetirlo cuando cambie una de las pantallas que salen.

Necesita `ffmpeg` con `libx264` y `libwebp`, y el entorno local levantado con almacenamiento de
fotos (`infra/compose.dev.yml`). Usa un subdominio nuevo en cada corrida: la siembra crea sus
propios clientes y órdenes.

```bash
cd apps/e2e
E2E_URL=http://demos1.localhost:3001 pnpm exec playwright test -c playwright.demos.config.ts
```

Agrega `-g aprobacion` para grabar uno solo. Tarda unos cinco minutos: la siembra espera a que
se libere el límite de peticiones por minuto de la API.
