# Agenda y reservas

La secuencia está en [Flujos](../diagramas/flujos.md#reserva).

## HU-AGE-01: Reservar con mi cuenta

Como cliente quiero escoger día y hora para llevar mi vehículo al taller.

- Dado un horario, una bahía libre y un paquete activo, cuando reservo, entonces queda la cita y sale el evento de aviso.
- Dado que no sé qué tiene el vehículo, cuando reservo sin paquete, entonces es una revisión de una hora con lo que escribí.
- Dado que ya tengo una reserva activa para ese vehículo, cuando pido otra, entonces se rechaza.
- Dadas dos peticiones al último cupo, cuando llegan a la vez, entonces solo queda una.
- Dado un domingo, un festivo o un día cerrado, cuando pido cupo, entonces no hay horas.
- Dada una hora a menos de 60 minutos, cuando reservo, entonces se rechaza.
- Dado un taller sin horario o sin bahías activas, cuando abro la agenda, entonces avisa en vez de mostrar un día vacío.
- Dado un vehículo ajeno, cuando reservo, entonces responde prohibido.
- Dado un taller en solo lectura, cuando reservo, entonces responde 403 `TALLER_SOLO_LECTURA`. Sin prueba para esta ruta.

Dónde está: `apps/web/src/app/(cliente)/reservar/page.tsx`; `GET /reservas/dias-disponibles`,
`GET /reservas/disponibilidad`, `POST /reservas`; `apps/api/test/agenda.int-spec.ts`,
`apps/e2e/tests/cliente.spec.ts`.

## HU-AGE-02: Reservar sin cuenta

Como persona sin cuenta quiero pedir turno con mi correo y placa para reservar sin registrarme antes.

- Dado el formulario, cuando lo envío, entonces no se crea usuario ni reserva, solo llega un correo para confirmar.
- Dado un correo nuevo, de cliente, de personal o una placa ajena, cuando envío, entonces la respuesta es la misma.
- Dadas más de 3 solicitudes por correo en 30 minutos, cuando pido otra, entonces responde igual y no manda correo.
- Dado el enlace, cuando lo confirmo, entonces se crean ficha, vehículo y reserva; un segundo clic no duplica.
- Dado un enlace vencido, alterado o de otro taller, cuando lo abro, entonces no crea nada.
- Dado que la hora se ocupó o la placa es de otra persona, cuando confirmo, entonces me dice el conflicto.
- Dado el captcha encendido, cuando falta el token, entonces se rechaza.

Dónde está: `apps/web/src/app/(cliente)/reservar/confirmar/page.tsx`; `POST /reservas/invitado`,
`POST /reservas/invitado/confirmar`; `apps/api/test/reserva-invitado.int-spec.ts`,
`apps/api/test/turnstile.int-spec.ts`, `apps/e2e/tests/cliente.spec.ts`.

## HU-AGE-03: Cambiar o cancelar mi cita

Como cliente quiero mover o cancelar mi cita para ajustarla a mi día.

- Dado que faltan 2 horas o más, cuando cancelo o cambio, entonces se acepta.
- Dado que faltan menos, cuando lo intento, entonces se rechaza.
- Dada una hora llena o fuera de horario, cuando cambio, entonces se rechaza.
- Dada una cita que pasó sin que entrara el vehículo, cuando se revisa la agenda, entonces queda como "No llegó" y no bloquea otra.

Dónde está: `apps/web/src/app/(cliente)/mi-moto/page.tsx`; `GET /reservas`,
`PATCH /reservas/:id`, `POST /reservas/:id/cancelar`; `apps/api/test/agenda.int-spec.ts`.

## HU-AGE-04: Ver y agendar desde el taller

Como recepción quiero ver el calendario y agendar o cambiar citas para organizar el día.

- Dado el personal, cuando lista las reservas, entonces ve todas; un cliente ve las suyas.
- Dado que soy recepción o administración, cuando cambio o cancelo una cita, entonces no hay límite de 2 horas.
- Dado un día cerrado, cuando el taller agenda, entonces se permite.
- Dado que soy mecánico, cuando abro la agenda, entonces la veo pero no creo, cambio ni cancelo.
- Dado un origen Telegram, cuando veo la agenda, entonces la cita aparece marcada.
- Dado un día sin citas, cuando abro el calendario, entonces dice "Sin reservas". Sin prueba.

Dónde está: `apps/web/src/app/(taller)/taller/reservas/page.tsx`; `GET /reservas`, `POST /reservas`,
`PATCH /reservas/:id`; `apps/api/test/agenda.int-spec.ts`,
`apps/api/test/permisos-mecanico.int-spec.ts`, `apps/e2e/tests/reservar-telegram.spec.ts`.

## HU-AGE-05: Cerrar días

Como personal del taller quiero cerrar un día para que ningún cliente reserve cuando no atendemos.

- Dado un festivo de Colombia o un domingo, cuando se consulta, entonces ya está cerrado sin configurar.
- Dado un día que bloqueo, cuando un cliente pide cupo, entonces no hay.
- Dado un día que reabro, cuando consulto, entonces vuelve a tener cupos.
- Dado el personal (incluido mecánico), cuando cierra o abre un día, entonces se permite.
- Dado un cliente, cuando intenta cerrar un día, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/dias-cerrados/page.tsx`; `GET /dias-cerrados`,
`POST /dias-cerrados`, `DELETE /dias-cerrados/:fecha`; `apps/api/test/agenda.int-spec.ts`,
`apps/api/src/modules/agenda/domain/festivos.spec.ts`.

## HU-AGE-06: Recordar la cita del día siguiente

Como cliente con Telegram quiero un recordatorio con botones para confirmar, cambiar o cancelar.

- Dado que mi cita es mañana, cuando corre la tarea, entonces llega un solo recordatorio.
- Dado que confirmo, cuando la cita sigue igual, entonces queda confirmada; si cambia de hora, la confirmación se borra.
- Dado que faltan menos de 2 horas, cuando cancelo por el bot, entonces no deja.
- Dado que no tengo Telegram, cuando llega el día, entonces este recordatorio no sale por otro canal. Sin prueba.

Dónde está: chat de Telegram; `POST /notificaciones/telegram/webhook`;
`apps/api/test/bot-telegram.int-spec.ts`.
