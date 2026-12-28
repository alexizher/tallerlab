# Entrega 2: automatización del front

Automatiza la lógica del front y el comportamiento de sus pantallas, sin depender de lo que responda
la API.

## Alcance

Lógica, con Vitest, junto al archivo que prueban en `apps/web/src/lib`:

| Archivo                | Qué revisar                                                     |
| ---------------------- | --------------------------------------------------------------- |
| `contenido-landing.ts` | Texto del botón según los días de prueba (RN-19)                |
| `estados-orden.ts`     | Nombre y orden de los estados que ve el usuario                 |
| `roles.ts`             | Qué secciones ve cada rol                                       |
| `solo-lectura.ts`      | Comportamiento con la suscripción vencida (RN-17)               |
| `cola-sin-conexion.ts` | Guardar cambios sin red y enviarlos al volver                   |
| `proxy-api.ts`         | Taller tomado del subdominio y cabeceras que manda el navegador |

Pantallas, con Playwright, en `apps/e2e/estudiantes`:

1. Entrada del personal: datos correctos, contraseña errada y mostrar u ocultar la contraseña.
2. Reserva sin sesión: las horas se ven y al escoger una se ofrece cómo continuar.
3. Portada: planes visibles y uso correcto en celular y en escritorio.
4. Error de la API: con `page.route`, una respuesta 500 muestra un mensaje y permite reintentar.

## Requisitos

- Las pantallas se prueban al menos en dos tamaños: 412 x 915 y 1280 x 800.
- Los elementos se buscan por rol, etiqueta o texto visible, no por clases de CSS.
- No hay pausas fijas (`waitForTimeout`).
- Cobertura mínima en los seis archivos de lógica: 80 % de líneas y 75 % de ramas.

## Qué se entrega

- Las pruebas, en la rama `entrega-2`.
- `docs/grupo/entrega-2.md`, con la matriz de trazabilidad, los resultados y una captura por pantalla.

## Cómo comprobarla

```sh
make pruebas-web
make cobertura-web
pnpm --filter @tallerlab/e2e exec playwright test --project=estudiantes
```
