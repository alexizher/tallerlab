# Entregas y seguimientos

El curso tiene tres entregas de automatización y cinco seguimientos. Los seguimientos preparan la
entrega que sigue. Este es el orden propuesto; las fechas y los porcentajes los define tu docente.

| Orden | Actividad                                      | Tema                               |
| ----- | ---------------------------------------------- | ---------------------------------- |
| 1     | [Seguimiento 1](SEGUIMIENTOS.md#seguimiento-1) | Diseño de casos manuales           |
| 2     | [Seguimiento 2](SEGUIMIENTOS.md#seguimiento-2) | Ejecución y reporte de defectos    |
| 3     | [Entrega 1](ENTREGA-1-BACK.md)                 | Automatización del back            |
| 4     | [Seguimiento 3](SEGUIMIENTOS.md#seguimiento-3) | Cobertura del back                 |
| 5     | [Entrega 2](ENTREGA-2-FRONT.md)                | Automatización del front           |
| 6     | [Seguimiento 4](SEGUIMIENTOS.md#seguimiento-4) | Cobertura del front                |
| 7     | [Entrega 3](ENTREGA-3-COMPLETA.md)             | Automatización de punta a punta    |
| 8     | [Seguimiento 5](SEGUIMIENTOS.md#seguimiento-5) | Regresión manual y cobertura final |

## Antes de empezar

1. Levanta el sistema con el [README](../../README.md) y entra con los tres roles.
2. Lee las [reglas de negocio](../REGLAS-DE-NEGOCIO.md). Son la referencia de lo correcto.
3. Corre `make pruebas-unitarias` y abre una de las pruebas de muestra.

## Pruebas de muestra

- API, unitaria: `apps/api/src/modules/clientes/domain/moto.spec.ts`
- API, integración: `apps/api/test/health.int-spec.ts`
- Contratos: `packages/contracts/src/vehiculos.spec.ts`
- Front: `apps/web/src/lib/formato.spec.ts`
- Punta a punta: `apps/e2e/tests/multi-taller.spec.ts`

## Cómo entregar

- Una rama por actividad y commits pequeños: `test: cubre la cancelación de reservas (RN-03)`.
- No cambies el código de la aplicación para que una prueba pase. Si encuentras un defecto, deja la
  prueba que lo demuestra y [repórtalo](PLANTILLAS.md#reporte-de-defecto).
- `make calidad` debe terminar sin errores.
- Los documentos van en `docs/grupo/`, con las [plantillas](PLANTILLAS.md).
