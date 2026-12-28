# Entrega 1: automatización del back

Automatiza las reglas del back con pruebas unitarias y de integración.

## Alcance

Unitarias, junto al archivo que prueban:

| Archivo en `apps/api/src/modules`    | Reglas       |
| ------------------------------------ | ------------ |
| `agenda/domain/cupos.ts`             | RN-01, RN-02 |
| `agenda/domain/reserva.ts`           | RN-03        |
| `identidad/domain/codigo-otp.ts`     | RN-04, RN-05 |
| `clientes/domain/placa.ts`           | RN-06        |
| `ordenes/domain/estados-orden.ts`    | RN-08        |
| `ordenes/domain/propuesta.ts`        | RN-09        |
| `ordenes/domain/saldo.ts`            | RN-10        |
| `ingresos/domain/conciliacion.ts`    | RN-12        |
| `mantenimiento/domain/predictivo.ts` | RN-14, RN-15 |
| `cobros/domain/reglas-cobro.ts`      | RN-18        |

`apps/api/src/shared/domain/plan.ts` corresponde a RN-16 y `estado-taller.ts`, en la misma carpeta, a
RN-17.

Integración, en `apps/api/test`:

1. Clientes: crear, consultar y rechazar datos inválidos.
2. Reservas: crear una, impedir el cruce en la misma bahía y cancelarla.
3. Permisos: una ruta por rol que responda 200, una con 403 y una sin sesión con 401.
4. Aislamiento: el personal de un taller no lee ni cambia un registro de otro (RN-20).

## Requisitos

- Cada regla del alcance tiene su caso válido, uno inválido y los límites que apliquen.
- La máquina de estados se prueba con una tabla: transiciones permitidas y prohibidas.
- Las de integración revisan el código HTTP, el cuerpo y, si hubo cambio, lo que quedó guardado.
- Cobertura mínima en las carpetas `domain` del alcance: 80 % de líneas y 75 % de ramas.
- Las pruebas pasan dos veces seguidas y en cualquier orden.

## Qué se entrega

- Las pruebas, en la rama `entrega-1`.
- `docs/grupo/entrega-1.md`, con la [matriz de trazabilidad](PLANTILLAS.md#matriz-de-trazabilidad),
  el resultado de la ejecución y los defectos encontrados.

## Cómo comprobarla

```sh
make pruebas-unitarias
make pruebas-api
make cobertura-modulo S=src/modules/agenda/domain
```
