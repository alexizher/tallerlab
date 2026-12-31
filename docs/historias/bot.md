# Bot de Telegram

El chat entra por `POST /notificaciones/telegram/webhook`. No tiene pantalla en la web.

## HU-BOT-01: Vincular mi cuenta

Como cliente quiero vincular mi Telegram para hacer trámites desde el chat.

- Dado mi correo, cuando pido vincularme, entonces llega un enlace y al abrirlo queda vinculado.
- Dada mi placa, cuando la doy, entonces el enlace va al correo registrado sin mostrarlo.
- Dado un correo que no existe, cuando lo doy, entonces responde igual y no guarda correo ni chat.
- Dado que ya pedí 3 enlaces en una hora, cuando pido otro, entonces no lo manda.
- Dada una cuenta sin ficha de cliente, cuando usa el bot, entonces explica por qué y cómo cambiarla.

Dónde está: chat de Telegram; `POST /notificaciones/telegram/webhook`;
`apps/api/test/bot-telegram.int-spec.ts`.

## HU-BOT-02: Reservar desde el chat

Como persona quiero que el bot me lleve a la página de reserva de mi taller.

- Dado el enlace de un taller, cuando lo abro, entonces solo ofrece ese.
- Dados varios talleres, cuando no dije cuál, entonces pregunta.
- Dado un taller suspendido, inexistente o en solo lectura, cuando lo pido, entonces lo explica y no abre nada.
- Dado un texto muy largo o de letras sueltas, cuando lo envío, entonces no busca en la base.

Dónde está: `apps/web/src/app/(cliente)/reservar/page.tsx` (destino);
`GET /notificaciones/telegram/reservas`; `apps/api/test/telegram-reservas.int-spec.ts`,
`apps/e2e/tests/reservar-telegram.spec.ts`.

## HU-BOT-03: Consultar estado y decidir repuestos

Como cliente vinculado quiero ver mis órdenes y decidir repuestos desde el chat.

- Dadas órdenes en varios talleres, cuando pido estado, entonces las muestra; un taller suspendido no se consulta.
- Dado un repuesto, cuando apruebo, entonces pide confirmar el valor.
- Dado que cambió el precio, cuando toco un botón viejo, entonces muestra el nuevo sin aprobar.
- Dado pago anticipado, cuando apruebo, entonces manda a la página de la orden.
- Dado un botón de otra persona, cuando lo toco, entonces no hace nada.

Dónde está: chat de Telegram; `POST /notificaciones/telegram/webhook`;
`apps/api/test/bot-telegram.int-spec.ts`.

## HU-BOT-04: Manejar mis citas desde el chat

Como cliente quiero ver, confirmar, mover o cancelar citas sin abrir la web.

- Dada mi cita, cuando cambio la hora, entonces se borra la confirmación anterior.
- Dada mi cita, cuando la cancelo, entonces el cupo queda libre.
- Dada una cita que el taller canceló, cuando confirmo, entonces no la revive.
- Dado el taller en solo lectura, cuando intento un cambio, entonces no cambia nada.

Dónde está: chat de Telegram; `POST /notificaciones/telegram/webhook`;
`apps/api/test/bot-telegram.int-spec.ts`.

## HU-BOT-05: Buscar talleres cercanos

Como persona quiero compartir mi ubicación para encontrar talleres cerca.

- Dada mi ubicación, cuando la comparto, entonces ordena por distancia y deja fuera los lejanos o sin ubicación.
- Dado que soy `ADMIN`, cuando publico o quito la ubicación de mi taller, entonces solo yo puedo.

Dónde está: `apps/web/src/app/(taller)/taller/configuracion/ubicacion/page.tsx`;
`PATCH /configuracion`; `apps/api/test/bot-telegram.int-spec.ts`, `apps/e2e/tests/ubicacion.spec.ts`.
