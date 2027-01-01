# Cotizaciones y repuestos

La secuencia completa está en [Flujos](../diagramas/flujos.md#cotización-y-aprobación). Una
cotización se prepara antes de recibir el vehículo; una propuesta nace dentro de una orden. En
ambas la aplicación sugiere valores y quien hace el trabajo puede escribir otros.

## HU-COT-01: Cotizar antes de recibir

Como recepción quiero preparar y enviar una cotización para que la persona decida antes de venir.

- Dadas líneas válidas (1 a 30) y una vigencia de 1 a 90 días, cuando guardo, entonces queda enviada con un enlace.
- Dado un repuesto de inventario sin identificar, o uno traído por el cliente con precio, cuando guardo, entonces se rechaza.
- Dado un canal sin datos o apagado, cuando envío por correo o WhatsApp, entonces responde canal no disponible. Sin prueba.
- Dada una cotización ya decidida, cuando la reenvío, entonces se rechaza. Sin prueba.
- Dada una cotización aceptada, cuando recibo el vehículo, entonces sus líneas entran a la orden y solo se convierte una vez.
- Dado un estado sin cotizaciones, cuando lo filtro, entonces dice "No hay cotizaciones para este estado". Sin prueba.
- Dado que soy mecánico, cuando entro a cotizaciones, entonces no se permite. Sin prueba.

Dónde está: `apps/web/src/app/(taller)/taller/cotizaciones/page.tsx`; `POST /cotizaciones`,
`GET /cotizaciones`, `GET /cotizaciones/:id`, `POST /cotizaciones/:id/enviar`;
`apps/api/test/cotizaciones.int-spec.ts`, `apps/e2e/tests/cotizaciones.spec.ts`.

## HU-COT-02: Decidir una cotización

Como cliente quiero aceptar o rechazar desde un enlace para no tener que crear cuenta.

- Dada una cotización vigente, cuando acepto o rechazo, entonces queda decidida.
- Dada una ya decidida o vencida, cuando decido, entonces se rechaza.
- Dado un cambio de dueño del vehículo, cuando abro el enlace anterior, entonces no existe.
- Dado un enlace inválido o una ficha archivada, cuando lo abro, entonces no existe. Sin prueba.
- Dado el taller en solo lectura, cuando decido, entonces responde 403. Sin prueba.

Dónde está: `apps/web/src/app/cotizacion/[token]/page.tsx`; `GET /cotizaciones/enlace/:token`,
`POST /cotizaciones/enlace/:token`; `apps/api/test/cotizaciones.int-spec.ts`,
`apps/e2e/tests/cotizaciones.spec.ts`.

## HU-PRO-01: Proponer un repuesto o trabajo

Como mecánico quiero proponer con fotos lo que encontré para que la persona lo apruebe.

- Dada una orden en diagnóstico o reparación, cuando propongo, entonces queda esperando aprobación.
- Dado un repuesto sin fotos o con más de 6, cuando envío, entonces se rechaza; la mano de obra no pide foto.
- Dado un repuesto de inventario que no existe, cuando propongo, entonces se rechaza. Sin prueba.
- Dado que no soy la persona mecánica de la orden ni administración, cuando propongo, entonces no se permite.
- Dada una propuesta pendiente, cuando la edito, entonces queda auditada; quien decide con un precio viejo recibe error.
- Dado que soy administración y retiro la última pendiente, cuando la elimino, entonces se borran sus fotos y la orden sigue.
- Dada una orden pagada, entregada o cancelada, cuando edito una propuesta, entonces se rechaza.

Dónde está: `apps/web/src/app/(taller)/taller/ordenes/[id]/page.tsx`;
`POST /ordenes/:id/propuestas`, `PATCH /propuestas/:id`, `PUT /propuestas/:id/fotos`,
`DELETE /propuestas/:id`; `apps/api/test/propuestas.int-spec.ts`,
`apps/e2e/tests/corregir-propuesta.spec.ts`.

## HU-PRO-02: Aprobar o rechazar un repuesto

Como cliente quiero decidir desde mi cuenta, el enlace o Telegram antes de que me cobren.

- Dada una propuesta con stock, cuando apruebo, entonces entra al total y la orden vuelve a reparación.
- Dada una pieza sin existencias o no registrada, cuando apruebo, entonces la orden queda esperando repuesto.
- Dada una pieza que yo traigo, cuando la recibe mostrador, entonces la orden sigue.
- Dado que rechazo, cuando se guarda, entonces el total no cambia.
- Dadas dos propuestas, cuando decido una, entonces la orden sigue esperando la otra.
- Dada una propuesta ya decidida o de otra persona, cuando decido, entonces se rechaza.
- Dado un enlace de otro vehículo, cuando decido, entonces no se permite.

Dónde está: `apps/web/src/app/(cliente)/mi-moto/orden/[id]/page.tsx`,
`apps/web/src/app/m/[token]/page.tsx`; `POST /propuestas/:id/decision`,
`POST /publico/motos/:token/propuestas/:id/decision`; `apps/api/test/propuestas.int-spec.ts`,
`apps/api/test/bot-telegram.int-spec.ts`, `apps/e2e/tests/taller.spec.ts`.

## HU-PRO-03: Decidir por teléfono y recibir piezas

Como recepción quiero registrar la decisión y la pieza que llegó para no frenar la orden.

- Dado que la persona aprueba por teléfono, cuando lo registro, entonces cuenta como decidida.
- Dado que soy mecánico, cuando intento decidir, entonces no se permite.
- Dada una pieza que no trae el cliente o una orden cerrada, cuando la marco recibida, entonces se rechaza.
- Dadas dos piezas recibidas a la vez, cuando se guardan, entonces la orden queda en reparación.

Dónde está: `apps/web/src/app/(taller)/taller/ordenes/[id]/page.tsx`;
`POST /propuestas/:id/decision`, `POST /propuestas/:id/pieza-recibida`;
`apps/api/test/propuestas.int-spec.ts`.

## HU-PRO-04: Pedir pago anticipado

Como recepción quiero exigir el anticipo de un repuesto para comprarlo sin asumir el riesgo.

- Dado un repuesto con pago anticipado, cuando la persona lo aprueba, entonces no entra a las líneas y la orden sigue esperando.
- Dado que la persona sube el comprobante, cuando lo hace, entonces mostrador recibe aviso; si lo reemplaza, se borra el anterior.
- Dado un comprobante vigente y medio Bre-B, cuando confirmo, entonces se crea un solo pago y se aprueba.
- Dado que falta el comprobante, cambió o el medio es otro, cuando confirmo, entonces se rechaza y no hay pago.
- Dado que rechazo el comprobante, cuando lo hago, entonces se borra y la persona debe subir otro.
- Dado que cancelo por falta de pago, cuando no quedan pendientes, entonces la orden sigue y se avisa.
- Dado que soy mecánico o cliente, cuando confirmo, rechazo o cancelo, entonces no se permite.
- Dadas más de 5 subidas en un minuto, cuando subo otra, entonces se limita. Sin prueba.

Dónde está: `apps/web/src/app/(taller)/taller/ordenes/[id]/page.tsx`,
`apps/web/src/app/m/[token]/page.tsx`; `PUT /propuestas/:id/comprobante`,
`POST /propuestas/:id/anticipo/confirmar`, `POST /propuestas/:id/anticipo/rechazar-comprobante`,
`POST /propuestas/:id/anticipo/cancelar`; `apps/api/test/anticipo-propuesta.int-spec.ts`.
