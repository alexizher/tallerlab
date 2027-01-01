# Fichas técnicas

El taller consulta aceite, bujía, llantas, kit de arrastre, torques y mantenimiento por modelo. Las
fichas están en `apps/api/src/modules/catalogos/fichas/modelos.ts`.

Las marcas, los modelos, las referencias y las medidas son inventados. No sirven para reparar un
vehículo. Tampoco existen los manuales que citan.

## Qué se llena con ellas

- Cotizar y agregar repuestos: nombre, marca, vida y el motivo del cambio.
- Recepción: la revisión que corresponde al kilometraje y la que sigue.
- Paquetes: la lista de trabajos de una revisión.
- Inventario: nombre y vida de lo que usan los vehículos que atiende el taller. Si dos modelos no
  coinciden en el intervalo, la vida queda vacía.

## Dos formas de plan

`cadaKm` se lee de dos maneras:

- Con tabla (`revisiones`): es la columna de la revisión y un trabajo se repite en varias. Solo estas
  fichas arman un plan por kilometraje.
- Sin tabla (`intervalos`): dice cada cuánto se hace el trabajo. La pantalla no señala una revisión.

## Carros

Están en `apps/api/src/modules/catalogos/fichas/carros.ts`. Un mismo nombre cubre varias generaciones
y motores, así que cada ficha lleva `aplica`: años, cilindraje y motor.

- Si con los datos del vehículo queda una ficha, llena la cotización. Si quedan varias, el taller escoge
  y no se llena nada solo.
- El año y el cilindraje de los extremos cuentan. Un dato que falta no descarta la ficha.
- "Cada cuánto" del aceite manda sobre los saltos de la tabla. Si el manual admite varias viscosidades,
  se ofrecen todas.
- No llevan kit de arrastre: la API responde 404 si se intenta guardar uno.

| Carro               | Qué permite probar                                              |
| ------------------- | --------------------------------------------------------------- |
| Kora Pica           | Tres fichas que se separan por año y cilindraje                 |
| Cordillera Onice    | Sin año ni cilindraje quedan dos. El turbo admite dos aceites   |
| Hidalga Tunal 2.0   | Gasolina y diésel con el mismo cilindraje                       |
| Mareva 2            | Un modelo que es un número. El aceite va antes que la revisión  |
| Valderrama Gola 1.6 | Sin plan ni viscosidad: solo la norma y un aceite de emergencia |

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
