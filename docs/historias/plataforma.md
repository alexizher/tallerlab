# Plataforma

El panel tiene su propia sesión, separada de la de los talleres.

## HU-PLA-01: Registrar mi taller

Como dueño de un taller quiero crear mi cuenta y subdominio para empezar la prueba.

- Dado un slug reservado o mal formado, cuando lo envío, entonces se rechaza; si está tomado, 409 `SLUG_NO_DISPONIBLE`.
- Dado el formulario, cuando lo envío, entonces llega un código y el taller solo se crea al confirmarlo.
- Dado un código vencido o cinco intentos errados, cuando confirmo, entonces no se crea.
- Dadas dos confirmaciones del mismo registro, cuando llegan, entonces se crea un solo taller.
- Dados demasiados registros por correo o por IP, cuando pido otro, entonces se limita.
- Dada una cuenta que ya existe, cuando registro un taller, entonces conserva su contraseña y nombre.

Dónde está: `apps/web/src/app/(cliente)/registro/page.tsx` (en el dominio raíz);
`GET /plataforma/slug-disponible`, `GET /plataforma/planes`, `POST /plataforma/registro`,
`POST /plataforma/registro/confirmar`; `apps/api/test/registro-taller.int-spec.ts`,
`apps/e2e/tests/registro.spec.ts`.

## HU-PLA-02: Ingresar al panel y manejar su equipo

Como administración de la plataforma quiero mi sesión y la de mi equipo para operar el SaaS.

- Dado correo y contraseña correctos, cuando entro, entonces recargar conserva la sesión y salir la cierra en el servidor.
- Dada una invitación, cuando pongo la contraseña, entonces entro.
- Dado un enlace de personal de un taller, cuando lo uso en el panel, entonces no sirve.
- Dado que intento quitar mi acceso o el de la cuenta principal, cuando lo envío, entonces no se permite.
- Dado que quitan el acceso a alguien, cuando hace otra petición, entonces su sesión y su soporte en talleres ya no sirven.

Dónde está: `apps/web/src/app/plataforma/admin/page.tsx`, `apps/web/src/app/plataforma/clave/page.tsx`;
`POST /plataforma/admin/sesion`, `GET /plataforma/admin/usuarios`, `POST /plataforma/admin/usuarios`,
`POST /plataforma/admin/clave`; `apps/api/test/panel-plataforma.int-spec.ts`,
`apps/api/test/panel-usuarios.int-spec.ts`, `apps/e2e/tests/sesion-plataforma.spec.ts`.

## HU-PLA-03: Ver talleres e intervenir

Como administración de la plataforma quiero ver y ajustar un taller para atender casos.

- Dado un filtro sin resultados, cuando lo aplico, entonces dice "No hay talleres con esos filtros". Sin prueba.
- Dada una acción con motivo (prueba, gratuidad, precio, acceso, plan, límites), cuando la aplico, entonces queda en el historial.
- Dada una acción que no corresponde a la vigencia o un taller inexistente, cuando la envío, entonces se rechaza.
- Dado el detalle de un taller, cuando lo abro, entonces no muestra datos de la tarjeta.
- Dado el historial de cobros, avisos o cambios, cuando lo abro, entonces va por páginas y solo del taller.

Dónde está: `apps/web/src/app/plataforma/admin/page.tsx`; `GET /plataforma/admin/talleres`,
`GET /plataforma/admin/talleres/:id`, `POST /plataforma/admin/talleres/:id/acciones`,
`GET /plataforma/admin/talleres/:id/historial/cobros`;
`apps/api/test/panel-catalogo.int-spec.ts`, `apps/api/test/panel-historial.int-spec.ts`,
`apps/e2e/tests/panel-plataforma.spec.ts`.

## HU-PLA-04: Dar soporte a la configuración de un taller

Como administración de la plataforma quiero corregir configuración, bahías, paquetes y personal.

- Dado un cambio de configuración, cuando lo guardo, entonces usa las mismas validaciones del taller y queda auditado.
- Dado el tope del plan, cuando creo bahías o personal, entonces se respeta.
- Dado el id de otro taller, cuando lo uso, entonces no se alcanza su información.
- Dada una invitación pendiente, cuando la reenvío, entonces solo va a personal de ese taller.

Dónde está: `apps/web/src/app/plataforma/admin/page.tsx`;
`PATCH /plataforma/admin/talleres/:id/configuracion`, `GET /plataforma/admin/talleres/:id/bahias`,
`GET /plataforma/admin/talleres/:id/paquetes`,
`GET /plataforma/admin/talleres/:id/usuarios/personal`,
`POST /plataforma/admin/talleres/:id/invitaciones`; `apps/api/test/panel-catalogo.int-spec.ts`,
`apps/e2e/tests/panel-plataforma.spec.ts`.

## HU-PLA-05: Editar planes y condiciones de prueba

Como administración de la plataforma quiero cambiar precios y límites sin desplegar.

- Dado un cambio de catálogo, cuando lo guardo, entonces llega a la web pública y queda antes y después.
- Dado un periodo ya pagado, cuando el catálogo cambia, entonces conserva sus límites.
- Dado un cobro en curso, cuando cambia el plan, entonces conserva su importe.
- Dado que no tengo sesión de plataforma, cuando entro, entonces no se permite.

Dónde está: `apps/web/src/app/plataforma/admin/page.tsx`; `GET /plataforma/admin/catalogo`,
`PUT /plataforma/admin/catalogo/planes/:plan`, `PUT /plataforma/admin/catalogo/prueba`;
`apps/api/test/panel-catalogo.int-spec.ts`.

## HU-PLA-06: Aprobar modelos escritos por los talleres

Como administración de la plataforma quiero revisar los modelos nuevos para mejorar las sugerencias.

- Dados nombres escritos por talleres, cuando los veo, entonces salen agrupados sin placas, clientes ni talleres.
- Dado que apruebo o corrijo uno, cuando se guarda, entonces se sugiere en los demás; el descartado no vuelve.
- Dado un duplicado con otras mayúsculas, cuando lo creo, entonces se rechaza.
- Dado que no hay pendientes, cuando entro, entonces dice "No hay modelos por aprobar". Sin prueba.

Dónde está: `apps/web/src/app/plataforma/admin/page.tsx`; `GET /plataforma/admin/modelos`,
`POST /plataforma/admin/modelos`, `PUT /plataforma/admin/modelos/:id`,
`DELETE /plataforma/admin/modelos/:id`; `apps/api/test/panel-modelos.int-spec.ts`.

## HU-PLA-07: Vender desde la portada

Como visitante quiero ver planes y demostraciones para decidir si registro mi taller.

- Dado el dominio raíz, cuando lo abro, entonces muestra planes y deja elegir uno.
- Dado un subdominio, cuando lo abro, entonces muestra la portada del taller.
- Dados los buscadores, cuando rastrean, entonces no entran a los enlaces privados.

Dónde está: `apps/web/src/app/page.tsx`; `GET /plataforma/planes`; `apps/e2e/tests/landing.spec.ts`.
