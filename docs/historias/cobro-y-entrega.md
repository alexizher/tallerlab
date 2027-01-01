# Cobro y entrega de la orden

El cobro a los clientes del taller lo registra una persona (transferencia Bre-B, tarjeta,
efectivo u otro medio previsto). No hay pasarela para esto; PagoSim solo cobra la
[suscripción](suscripcion.md).

## HU-ENT-01: Registrar el pago

Como recepción quiero cobrar el saldo de una orden lista para poder entregarla.

- Dada una orden lista con anticipos, cuando cobro, entonces solo se cobra el saldo.
- Dado un saldo cero, cuando la marco pagada, entonces no hay pago de cierre ni comprobante.
- Dado un pago Bre-B sin comprobante del cliente, cuando lo registro, entonces se rechaza; tarjeta no lo pide.
- Dado un rol distinto de `ADMIN` o `RECEPCION`, una versión vieja o una orden que no está lista, cuando cobro, entonces se rechaza.
- Dado un pago registrado, cuando se guarda, entonces queda auditado y se avisa.
- Dada la persona cliente con la orden lista, cuando sube su comprobante (imagen o PDF), entonces recepción lo ve; otro archivo u otra persona se rechazan.

Dónde está: `apps/web/src/app/(taller)/taller/ordenes/[id]/page.tsx`; `POST /ordenes/:id/pago`,
`PUT /ordenes/:id/comprobante`, `GET /ordenes/:id/pagos`; `apps/api/test/cierre.int-spec.ts`,
`apps/e2e/tests/taller.spec.ts`, `apps/e2e/tests/comprobante-previa.spec.ts`.

## HU-ENT-02: Entregar el vehículo

Como recepción quiero entregar con firma para cerrar la orden y activar las garantías.

- Dada una orden pagada y con firma, cuando entrego, entonces queda entregada y las piezas entran con 90 días de garantía.
- Dada una orden sin pagar o sin firma, cuando entrego, entonces se rechaza.
- Dado un repuesto de inventario sin stock, cuando entrego, entonces no entrega ni descuenta nada.
- Dada una pieza del mismo tipo ya instalada, cuando entrego la nueva, entonces reemplaza a la anterior.
- Dada la entrega, cuando se completa, entonces el enlace del vehículo se renueva y sale la encuesta.

Dónde está: `apps/web/src/app/(taller)/taller/ordenes/[id]/page.tsx`; `POST /ordenes/:id/entrega`;
`apps/api/test/cierre.int-spec.ts`, `apps/api/test/encuesta.int-spec.ts`.

## HU-ENT-03: Pagar desde el enlace

Como cliente quiero ver lo que debo y subir el comprobante desde mi enlace para no crear cuenta.

- Dada una orden lista, cuando abro el enlace, entonces veo el total y los datos de pago del taller.
- Dado que no hay orden lista, cuando abro el enlace, entonces no hay nada que pagar.
- Dado un enlace inexistente, vencido o de otro vehículo, cuando lo uso, entonces no veo nada.
- Dadas más de 5 subidas en un minuto, cuando subo otra, entonces se limita.

Dónde está: `apps/web/src/app/m/[token]/page.tsx`; `GET /publico/motos/:token/pago`,
`PUT /publico/motos/:token/pago/comprobante`; `apps/api/test/cierre.int-spec.ts`,
`apps/api/test/enlace-moto-vence.int-spec.ts`.

## HU-ENT-04: Ver el recibo y calificar

Como cliente quiero el recibo y calificar la atención para guardar constancia y opinar.

- Dada una orden entregada, cuando la persona dueña o el personal la abre, entonces ve el recibo; si no está entregada, no hay recibo.
- Dada otra persona cliente u otro taller, cuando pide el recibo, entonces no lo ve.
- Dado el enlace de calificación, cuando respondo de 1 a 5, entonces sirve una vez y vence a los 30 días.
- Dado que ya califiqué con mi cuenta, cuando abro el enlace, entonces ya no sirve.
- Dada una nota de 3 o menos, cuando se envía, entonces avisa a administración una sola vez.
- Dado que no escribo comentario, cuando envío, entonces se acepta.

Dónde está: `apps/web/src/app/calificar/[token]/page.tsx`,
`apps/web/src/app/(cliente)/mi-moto/orden/[id]/page.tsx`; `GET /ordenes/:id/recibo`,
`GET /publico/motos/:token/ordenes/:numero/recibo`, `POST /ordenes/:id/encuesta`,
`POST /publico/encuestas/:token`; `apps/api/test/recibo.int-spec.ts`,
`apps/api/test/encuesta.int-spec.ts`, `apps/e2e/tests/calificar.spec.ts`.

## HU-ENT-05: Devolver saldo a favor y fotos de piezas

Como recepción quiero devolver lo pagado de más, y como mecánico dejar fotos de la pieza vieja y
la nueva.

- Dado saldo a favor, cuando devuelvo todo o parte, entonces queda auditado y resta en la caja del día.
- Dado más de lo que hay a favor, o nada a favor, cuando devuelvo, entonces se rechaza.
- Dado valor cero, tarjeta como medio o nota muy larga, cuando envío, entonces se rechaza.
- Dado que soy mecánico o cliente, cuando devuelvo, entonces no se permite.
- Dada la persona mecánica de la orden o administración, cuando sube las fotos, entonces la persona dueña las ve; tras entregar quedan fijas.

Dónde está: `apps/web/src/app/(taller)/taller/ordenes/[id]/page.tsx`;
`POST /ordenes/:id/devolucion`, `PUT /ordenes/:id/repuestos/:lineaId/fotos/:momento`;
`apps/api/test/devolucion.int-spec.ts`, `apps/api/test/fotos-instalacion.int-spec.ts`,
`apps/e2e/tests/caja.spec.ts`.
