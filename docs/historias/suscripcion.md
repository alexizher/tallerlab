# Suscripción del taller

La secuencia está en [Flujos](../diagramas/flujos.md#pago-de-la-suscripción).

## HU-SUS-01: Ver mi plan y estado

Como administración quiero saber precio, cobertura y próxima renovación antes de pagar.

- Dada una prueba, cuando abro Suscripción, entonces veo precio, cobertura y fecha de renovación.
- Dado un precio especial o una gratuidad, cuando abro Suscripción, entonces se muestran.
- Dado el historial, cuando lo abro, entonces solo salen cobros de mi taller, por páginas.
- Dado que no hay cobros, cuando lo abro, entonces dice "Todavía no hay pagos registrados". Sin prueba.
- Dado que no soy `ADMIN`, cuando entro, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/suscripcion/page.tsx`; `GET /cobros/configuracion`,
`GET /cobros/historial`; `apps/api/test/checkout-suscripcion.int-spec.ts`,
`apps/e2e/tests/suscripcion-panel.spec.ts`.

## HU-SUS-02: Pagar y activar

Como administración quiero pagar con tarjeta para seguir usando el taller.

- Dado que no acepto la renovación, cuando pago, entonces se rechaza.
- Dado que PagoSim no responde al preparar, cuando intento, entonces no se envía la tarjeta.
- Dado un pago sin confirmar, cuando inicio otro, entonces se impide; dos envíos a la vez hacen un cobro.
- Dada una tarjeta rechazada, cuando vuelvo, entonces no queda como guardada.
- Dado un taller exento, cuando pago, entonces se rechaza. Sin prueba.
- Dado un pago aprobado, cuando se aplica, entonces suma un mes después del ya pagado y no levanta una suspensión.
- Dada una respuesta en modo pruebas donde se esperaba cobro real, cuando llega, entonces no activa la cuenta.

Dónde está: `apps/web/src/app/(taller)/taller/suscripcion/page.tsx`; `POST /cobros/preparar`,
`POST /cobros/checkout`, `GET /cobros/estado/:bill`;
`apps/api/test/checkout-suscripcion.int-spec.ts`, `apps/api/test/cobro-duplicado.int-spec.ts`,
`apps/api/src/modules/cobros/infrastructure/checkout-suscripcion.spec.ts`.

## HU-SUS-03: Confirmar lo que dice la pasarela

Como plataforma necesito validar la confirmación de PagoSim para no activar pagos falsos.

- Dada una firma incorrecta, cuando llega, entonces no consulta ni cambia el cobro.
- Dada otra factura, monto o modo de prueba, cuando llega, entonces no aplica el pago.
- Dada una confirmación repetida, cuando llega, entonces aplica la cobertura una sola vez.
- Dado un pago pendiente sin confirmación, cuando corre la revisión periódica, entonces lo consulta.

Dónde está: sin pantalla; `GET /plataforma/cobros/confirmacion`,
`POST /plataforma/cobros/confirmacion`; `apps/api/test/confirmacion-cobro.int-spec.ts`.

## HU-SUS-04: Renovación automática

Como administración quiero que se cobre sola para no perder el acceso.

- Dado un periodo pagado, cuando faltan tres días, entonces cobra, aplica un periodo y manda recibo.
- Dado un rechazo, cuando ocurre, entonces reintenta a 1 y 3 días; al agotar, el perfil queda `EN_MORA`.
- Dado que cancelo la renovación, cuando sigue vigente lo pagado, entonces el acceso continúa. Sin prueba.
- Dado un perfil antiguo sin IP cifrada, cuando corre la tarea, entonces no intenta cobrar.
- Dado un cobro próximo o una tarjeta que estará vencida, cuando corre la tarea, entonces avisa una vez.

Dónde está: `apps/web/src/app/(taller)/taller/suscripcion/page.tsx`;
`POST /cobros/cancelar-renovacion`, `POST /cobros/activar-renovacion`;
`apps/api/test/renovacion-suscripcion.int-spec.ts`,
`apps/api/test/recordatorios-renovacion.int-spec.ts`.

## HU-SUS-05: Quedar en solo lectura

Como plataforma quiero limitar las escrituras cuando vence, sin perder los datos del taller.

- Dado que no hay prueba ni periodo vigente, cuando alguien escribe, entonces responde 403 `TALLER_SOLO_LECTURA`.
- Dado solo lectura, cuando consulto, entonces las lecturas funcionan.
- Dada una orden ya abierta, cuando la muevo, cobro, entrego o subo comprobante, entonces se permite.
- Dado el inicio de sesión o el enlace público del vehículo, cuando se usan, entonces no se bloquean.
- Dado el panel en solo lectura, cuando entro, entonces hay una banda con el acceso a pagar.

Dónde está: `apps/web/src/components/taller/banda-solo-lectura.tsx`; todas las rutas de
escritura; `apps/api/test/solo-lectura.int-spec.ts`, `apps/e2e/tests/suscripcion.spec.ts`.

## HU-SUS-06: Recibir avisos de suscripción

Como administración quiero correos de prueba, vencimiento y pago para actuar a tiempo.

- Dado que faltan 3 días (o 2 si se perdió la corrida) o 1, cuando corre la tarea, entonces llega cada aviso una sola vez.
- Dado que venció sin pago, cuando corre la tarea, entonces avisa hasta siete días después.
- Dado un taller exento o cubierto, cuando corre la tarea, entonces no recibe nada.
- Dado que el correo falla, cuando vuelve a correr, entonces se reintenta.
- Dado el primer pago aprobado, cuando se avisa, entonces llega la bienvenida; las renovaciones, un aviso corto.

Dónde está: correo y Telegram, sin ruta propia; `apps/api/test/avisos-suscripcion.int-spec.ts`,
`apps/api/test/avisos-pago.int-spec.ts`.
