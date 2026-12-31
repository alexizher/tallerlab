# Fichas técnicas

El taller consulta aceite, bujía, llantas, kit de arrastre, torques y mantenimiento por modelo. Las
fichas están en `apps/api/src/modules/catalogos/fichas/modelos.ts`.

Las marcas, los modelos, las referencias y las medidas son inventados. No sirven para reparar un
vehículo. Tampoco existen los manuales que citan.

## Qué se llena con ellas

- Cotizar y agregar repuestos: nombre, marca, vida y el motivo del cambio.
- Recepción: la revisión que corresponde al kilometraje y la que sigue.
- Paquetes: la lista de trabajos de una revisión.
- Inventario: nombre y vida de lo que usan las motos que atiende el taller. Si dos modelos no
  coinciden en el intervalo, la vida queda vacía.

## Dos formas de plan

`cadaKm` se lee de dos maneras:

- Con tabla (`revisiones`): es la columna de la revisión y un trabajo se repite en varias. Solo estas
  fichas arman un plan por kilometraje.
- Sin tabla (`intervalos`): dice cada cuánto se hace el trabajo. La pantalla no señala una revisión.

## Casos de borde a propósito

| Modelo                   | Qué permite probar                                        |
| ------------------------ | --------------------------------------------------------- |
| MXT BRS 125              | Sin tabla de revisiones ni kit de arrastre                |
| MXT Brinco 50            | Trabajos con intervalo propio dentro de la tabla          |
| Nativa Alteza 125        | Scooter de correa: no ofrece kit                          |
| Nativa NRE 300           | Un solo cambio después de la revisión de despegue         |
| Vicuna MQX 125           | Dos medidas de llanta según la versión y kit sin datos    |
| Kuntur KTZ 250           | Dos aceites posibles                                      |
| QRM Duque 200            | DOT 5.1, que no se puede confundir con DOT 5              |
| Rodar Centella NS 160 FI | Tareas escritas como nota, que no se ofrecen como trabajo |

Para agregar un modelo, añade un elemento a `MODELOS_FICTICIOS` y corre `make pruebas-unitarias`. La
API valida las fichas con el contrato `fichaTecnica` al arrancar.
