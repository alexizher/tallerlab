# Clientes y vehículos

## HU-CLI-01: Registrar un cliente en el mostrador

Como recepción quiero crear al cliente y su vehículo para atenderlo sin que tenga cuenta.

- Dado nombre y celular, cuando guardo sin correo, entonces queda registrado.
- Dado que falta la autorización de datos o el correo ya existe como cliente, cuando guardo, entonces se rechaza.
- Dado un correo con cuenta en otro taller, cuando lo registro, entonces se suma la ficha de este taller y la respuesta es igual.
- Dado el correo de un superadmin, cuando lo registro, entonces no se enlaza como cliente.
- Dado un celular de otro cliente del taller, cuando lo uso, entonces se rechaza.
- Dado que soy mecánico, cuando intento crear o ver clientes, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/clientes/page.tsx`; `POST /clientes`,
`POST /clientes/:id/motos`; `apps/api/test/clientes.int-spec.ts`,
`apps/api/test/clientes-multi-taller.int-spec.ts`, `apps/api/test/clientes-superadmin.int-spec.ts`.

## HU-CLI-02: Buscar y corregir clientes

Como recepción quiero buscar por nombre, placa o celular para atender rápido y corregir errores.

- Dada una búsqueda con resultados, cuando la hago, entonces veo última visita y total gastado, en páginas de 20.
- Dada una búsqueda sin resultados, cuando la hago, entonces dice "No hay clientes con ese dato". Sin prueba.
- Dada una ficha, cuando la abro, entonces veo vehículos e historial; si no existe, 404.
- Dado un dato mal digitado, cuando lo corrijo, entonces queda auditado sin guardar los valores.
- Dado que corrijo el correo, cuando guardo, entonces se desvincula Telegram y se cierran sesiones.
- Dado el taller A, cuando consulto, entonces no salen clientes de B.
- Dado que soy mecánico, cuando abro el directorio, entonces no entro.

Dónde está: `apps/web/src/app/(taller)/taller/clientes/page.tsx`; `GET /clientes`,
`GET /clientes/lista`, `GET /clientes/:id`, `PATCH /clientes/:id`;
`apps/api/test/clientes-taller.int-spec.ts`, `apps/api/test/telegram.int-spec.ts`.

## HU-CLI-03: Pasar un vehículo a su dueño real

Como recepción quiero mover un vehículo a otra persona para corregir un registro.

- Dado un vehículo con historial, cuando cambio de dueño, entonces el historial se conserva y el enlace cambia.
- Dado un cliente inexistente o el mismo dueño, cuando lo intento, entonces no cambia nada.
- Dado que soy mecánico, cuando llamo la ruta, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/clientes/page.tsx`; `POST /motos/:id/dueno`;
`apps/api/test/clientes-taller.int-spec.ts`.

## HU-CLI-04: Compartir el enlace del vehículo

Como recepción quiero generar un enlace para que la persona dueña vea su vehículo sin cuenta.

- Dado un vehículo, cuando genero el enlace, entonces vale 90 días y el anterior deja de servir.
- Dado que abro una orden o la entrego, cuando el vehículo tiene enlace, entonces se renueva a 90 días.
- Dado un enlace vencido, revocado, inventado o de otro taller, cuando lo abro, entonces responde 404.
- Dado un enlace válido, cuando lo abro, entonces veo el estado, puedo pagar, decidir repuestos y ver recibos.
- Dado que soy mecánico, cuando intento generarlo, entonces no se permite.
- Dada la base de datos, cuando se consulta, entonces no está el token en claro.

Dónde está: `apps/web/src/app/m/[token]/page.tsx`; `POST /motos/:id/enlace`,
`GET /publico/motos/:token`; `apps/api/test/enlace-moto.int-spec.ts`,
`apps/api/test/enlace-moto-vence.int-spec.ts`.

## HU-CLI-05: Archivar o eliminar fichas

Como administración del taller quiero limpiar el directorio sin perder historia.

- Dada una ficha, cuando la archivo, entonces sale de la lista y puedo restaurarla con su historial.
- Dada una ficha de prueba de una cuenta exclusiva, cuando la elimino, entonces se borran sus credenciales.
- Dada una cuenta compartida con otro taller, cuando elimino la ficha, entonces conserva la cuenta allá.
- Dado que soy recepción, cuando intento archivar o eliminar, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/clientes/page.tsx`; `POST /clientes/:id/archivar`,
`POST /clientes/:id/mostrar`, `DELETE /clientes/:id`; `apps/api/test/clientes-taller.int-spec.ts`.

## HU-CLI-06: Atender solicitudes de borrado de datos

Como administración del taller quiero ver y atender las solicitudes para cumplir la ley de datos.

- Dada una solicitud, cuando la atiendo, entonces se borran los datos personales y quedan vehículos y órdenes.
- Dado que no soy `ADMIN`, cuando consulto o atiendo, entonces no se permite.
- Dado que no hay solicitudes, cuando entro, entonces no aparece nada pendiente. Sin prueba.

Dónde está: `apps/web/src/app/(taller)/taller/clientes/page.tsx`;
`GET /clientes/solicitudes-borrado`, `POST /clientes/:id/borrar-datos`;
`apps/api/test/perfil-cliente.int-spec.ts`.

## HU-CLI-07: Manejar mis vehículos y mi perfil

Como cliente quiero ver mis vehículos, mi historial y mis datos para tenerlos al día.

- Dado mi vehículo, cuando lo registro, cambio o borro, entonces solo afecto los míos.
- Dada una placa repetida, un kilometraje menor o un dato fuera de rango, cuando guardo, entonces se rechaza.
- Dado un vehículo con historial, cuando lo borro, entonces no se permite.
- Dado que actualizo el kilometraje, cuando guardo, entonces queda la fecha de la lectura.
- Dado un eléctrico, cuando lo registro, entonces no pide cilindraje; los demás sí.
- Dado un tipo de vehículo que el taller no atiende, cuando lo registro, entonces se rechaza.
- Dado mi historial, cuando lo abro, entonces veo órdenes, repuestos y garantías.
- Dado que no tengo órdenes, cuando abro el historial, entonces dice "Todavía no tienes órdenes". Sin prueba.
- Dado que pido exportar, cuando descargo, entonces vienen mis datos y ninguno ajeno.
- Dado que apago un canal, cuando guardo, entonces la preferencia queda guardada.
- Dado que pido borrar mis datos, cuando lo repito, entonces la solicitud se registra una sola vez.

Dónde está: `apps/web/src/app/(cliente)/mi-moto/page.tsx`,
`apps/web/src/app/(cliente)/mi-moto/perfil/page.tsx`; `GET /motos`, `POST /motos`,
`PATCH /motos/:id`, `DELETE /motos/:id`, `GET /clientes/yo`, `GET /clientes/yo/historial`,
`PATCH /clientes/yo/avisos`, `GET /clientes/yo/exportar`, `POST /clientes/yo/solicitar-borrado`;
`apps/api/test/clientes.int-spec.ts`, `apps/api/test/perfil-cliente.int-spec.ts`,
`apps/api/test/vehiculos-carros.int-spec.ts`.
