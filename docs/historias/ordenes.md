# Órdenes

Los estados y sus transiciones están dibujados en [Flujos](../diagramas/flujos.md#estados-de-una-orden).

## HU-ORD-01: Recibir un vehículo

Como recepción quiero abrir la orden con el estado del vehículo y la firma para dejar constancia.

- Dada una reserva, cuando recibo, entonces la orden trae las líneas del paquete y la reserva queda cumplida.
- Dado un vehículo sin reserva, cuando escojo un servicio o describo una falla, entonces se abre la orden; sin reserva, paquete ni falla se rechaza.
- Dado un daño sin foto, cuando envío, entonces se rechaza.
- Dado un kilometraje menor al registrado, un archivo que no es imagen o una reserva ya usada, cuando envío, entonces se rechaza.
- Dados dos envíos simultáneos de la misma recepción, cuando llegan, entonces se crea una sola orden.
- Dado un anticipo, cuando recibo, entonces queda como pago de abono.
- Dada una foto, cuando se guarda, entonces se reduce y pierde la ubicación GPS.
- Dado que soy mecánico o cliente, cuando intento recibir, entonces no se permite.
- Dada la red caída, cuando recibo, entonces queda en cola y se envía al volver. Sin prueba.

Dónde está: `apps/web/src/app/(taller)/taller/recepcion/page.tsx`; `POST /ordenes/recepcion`,
`GET /motos/buscar`; `apps/api/test/recepcion.int-spec.ts`.

## HU-ORD-02: Ver el tablero

Como personal quiero ver las órdenes por etapa para saber qué hay en el taller.

- Dado que soy `ADMIN` o `RECEPCION`, cuando abro el tablero, entonces veo todas las abiertas.
- Dado que soy mecánico, cuando lo abro, entonces solo veo las mías.
- Dado que soy mecánico sin órdenes, cuando lo abro, entonces dice que administración me las asigna. Sin prueba.
- Dada una orden cancelada, cuando veo el tablero, entonces no aparece.
- Dado un taller sin vehículos recibidos, cuando entra la administración, entonces ve los primeros pasos.
- Dada una orden que pasa del doble del promedio de su etapa (con 5 o más muestras), cuando miro el tablero, entonces sale "Demorada".

Dónde está: `apps/web/src/app/(taller)/taller/page.tsx`; `GET /ordenes`, `GET /tiempos/demoradas`;
`apps/api/test/estados-orden.int-spec.ts`, `apps/api/test/tiempos.int-spec.ts`,
`apps/e2e/tests/primer-ingreso.spec.ts`.

## HU-ORD-03: Avanzar la orden

Como personal quiero mover la orden de etapa para que se sepa en qué va.

- Dado un estado que permite la acción, cuando la ejecuto, entonces cambia, queda en el historial y sale un evento.
- Dada una acción que el estado no permite, cuando la pido, entonces se rechaza.
- Dada una versión vieja, cuando guardo, entonces se rechaza y nadie pisa el cambio de otra persona.
- Dado que soy mecánico, cuando intento cancelar, entonces no se permite; tampoco muevo órdenes ajenas.
- Dado que soy cliente, cuando intento mover un estado, entonces no se permite.
- Dada una orden inexistente, cuando la pido, entonces responde 404.
- Dada la red caída, cuando cambio de estado, entonces queda guardado en el aparato y se envía al volver.

Dónde está: `apps/web/src/app/(taller)/taller/ordenes/[id]/page.tsx`;
`POST /ordenes/:id/transiciones`; `apps/api/test/estados-orden.int-spec.ts`,
`apps/api/src/modules/ordenes/domain/estados-orden.spec.ts`, `apps/e2e/tests/taller.spec.ts`.

## HU-ORD-04: Asignar mecánico

Como administración quiero asignar la orden a una persona para repartir el trabajo.

- Dada una persona mecánica o administradora activa, cuando la asigno, entonces la orden le aparece.
- Dado el superadmin, cuando listo asignables, entonces no sale.
- Dado que no soy `ADMIN`, cuando asigno, entonces no se permite.
- Dada una orden cancelada, cuando asigno, entonces se rechaza.
- Dado que no hay mecánicos activos, cuando abro la orden, entonces pide agregarlos en Personal. Sin prueba.

Dónde está: `apps/web/src/app/(taller)/taller/ordenes/[id]/page.tsx`; `GET /ordenes/mecanicos`,
`PATCH /ordenes/:id/mecanico`; `apps/api/test/estados-orden.int-spec.ts`.

## HU-ORD-05: Consultar lo entregado

Como recepción quiero buscar vehículos entregados por placa o fecha para revisar una visita.

- Dado un rango, cuando filtro, entonces salen las más recientes primero con su total, en páginas de 20.
- Dada una placa, cuando busco, entonces no importan las mayúsculas.
- Dado un rango inválido, cuando consulto, entonces se rechaza.
- Dado un filtro sin resultados, cuando lo aplico, entonces dice "No hay vehículos entregados con ese filtro".
- Dado que soy mecánico, cuando abro entregadas, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/entregadas/page.tsx`; `GET /ordenes/entregadas`;
`apps/api/test/entregadas.int-spec.ts`, `apps/e2e/tests/taller.spec.ts`.

## HU-ORD-06: Anotar fallas y regresos

Como mecánico quiero guardar lo que ya diagnostiqué y lo que queda pendiente para la próxima visita.

- Dada una falla registrada en un modelo, cuando entra otro igual, entonces recepción la ve.
- Dado un servicio con regreso sin costo, cuando se entrega, entonces queda pendiente, sale en el recibo y se cierra una sola vez.
- Dado el mismo servicio entregado otra vez, cuando se entrega, entonces el pendiente se cierra solo.
- Dado un plazo inválido, una línea ajena, un rol no permitido o una orden cerrada, cuando guardo, entonces se rechaza.
- Dado que soy recepción, cuando intento registrar una falla, entonces no se permite. Sin prueba.

Dónde está: `apps/web/src/app/(taller)/taller/ordenes/[id]/page.tsx`,
`apps/web/src/app/(taller)/taller/recepcion/page.tsx`; `GET /fallas-conocidas`,
`POST /fallas-conocidas`, `PUT /ordenes/:id/servicios/:lineaId/regreso`,
`GET /motos/:motoId/regresos`; `apps/api/test/recepcion.int-spec.ts`,
`apps/api/test/cierre.int-spec.ts`, `apps/e2e/tests/volver-sin-costo.spec.ts`.
