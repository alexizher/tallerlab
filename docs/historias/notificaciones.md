# Avisos y mantenimiento

Los avisos salen de eventos guardados en la tabla `outbox`. Se envían por push, correo, WhatsApp
o Telegram según lo que la persona tenga activo.

## HU-NOT-01: Enterarme de lo que pasa con mi vehículo

Como cliente quiero avisos de cita, avance, repuestos, pago y entrega para no llamar a preguntar.

- Dado un evento, cuando se procesa dos veces, entonces avisa una sola.
- Dado un canal apagado en mi perfil, cuando llega un aviso, entonces no lo usa.
- Dado WhatsApp fuera de la ventana de 24 horas o sin cupo del plan, cuando hay un aviso, entonces sale por los demás canales.
- Dado que un canal falla, cuando se reintenta, entonces solo se repite ese.
- Dados propuestas y pagos pendientes, cuando miro la campana, entonces cuenta cada uno sin duplicar canales.
- Dado que no hay pendientes, cuando la abro, entonces dice "No tienes pendientes". Sin prueba.
- Dado que leo avisos, cuando quedan acciones pendientes, entonces se conservan hasta resolverlas.
- Dada una suscripción push hacia un servicio interno, cuando la registro, entonces se rechaza.

Dónde está: `apps/web/src/app/(cliente)/mi-moto/page.tsx`; `GET /notificaciones/pendientes`,
`POST /notificaciones/pendientes/leidos`, `POST /notificaciones/push/suscripciones`,
`DELETE /notificaciones/push/suscripciones`, `GET /notificaciones/canales`;
`apps/api/test/notificaciones.int-spec.ts`, `apps/api/test/pendientes.int-spec.ts`,
`apps/api/test/outbox.int-spec.ts`, `apps/e2e/tests/campana-pendientes.spec.ts`,
`apps/api/src/modules/notificaciones/application/servicio-notificaciones.spec.ts`.

## HU-NOT-02: Recibir avisos internos por Telegram

Como personal quiero activar Telegram para enterarme sin estar mirando el panel.

- Dado un bot configurado, cuando lo activo, entonces queda vinculado y puedo desactivarlo; sin bot no aparece "Avisos".
- Dada una orden asignada o una decisión del cliente, cuando ocurre, entonces le llega a quien la lleva.
- Dado que cambio la contraseña, cuando se guarda, entonces se quita el vínculo.
- Dado un chat bloqueado, cuando falla el envío, entonces se desactiva.

Dónde está: `apps/web/src/app/(taller)/taller/avisos/page.tsx`; `GET /notificaciones/telegram`,
`POST /notificaciones/telegram/vincular`, `DELETE /notificaciones/telegram`;
`apps/api/test/telegram.int-spec.ts`, `apps/api/test/bot-telegram.int-spec.ts`,
`apps/e2e/tests/telegram.spec.ts`.

## HU-NOT-03: Avisar a la administración

Como administración quiero saber de stock bajo, calificaciones bajas y anticipos por revisar.

- Dado un stock que baja del mínimo, cuando pasa, entonces se avisa a administración. Sin prueba del aviso.
- Dada una nota de 3 o menos, cuando llega, entonces hay un solo aviso.
- Dado un comprobante de anticipo, cuando lo suben, entonces mostrador recibe aviso.
- Dado el webhook de WhatsApp sin firma o con firma falsa, cuando llega, entonces se rechaza.

Dónde está: correo, push y Telegram; `POST /notificaciones/whatsapp/webhook`;
`apps/api/test/encuesta.int-spec.ts`, `apps/api/test/anticipo-propuesta.int-spec.ts`,
`apps/api/test/notificaciones.int-spec.ts`.

## HU-MAN-01: Recordarme el mantenimiento

Como cliente quiero avisos de cambio de piezas, SOAT y técnico-mecánica antes de que venzan.

- Dada una pieza con vida por km o días, cuando faltan 15 días o queda el 10 % de los km, entonces avisa.
- Dado un SOAT o técnico-mecánica a 30, 15 o 3 días, cuando corre la tarea, entonces avisa una vez por umbral.
- Dado un regreso por un servicio, cuando falta una semana o llega el día, entonces avisa.
- Dado un repuesto avisado hace menos de 7 días, cuando corre la tarea, entonces no repite.
- Dado un repuesto reemplazado o datos borrados, cuando corre la tarea, entonces no avisa.
- Dado un plan sin `RECORDATORIOS_KM`, cuando corre la tarea, entonces no genera recordatorios por km.
- Dadas las 7:00 de Colombia, cuando corre la tarea, entonces es una vez al día y salta talleres suspendidos.

Dónde está: sin pantalla ni ruta, corre dentro de la API;
`apps/api/test/mantenimiento.int-spec.ts`, `apps/api/test/limites-plan.int-spec.ts`,
`apps/api/src/modules/mantenimiento/domain/predictivo.spec.ts`,
`apps/api/test/segundo-plano-talleres.int-spec.ts`.
