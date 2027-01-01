# Configuración del taller

## HU-CFG-01: Datos, marca y ubicación

Como administración quiero poner nombre, logo, colores y ubicación para que la página sea mía.

- Dado un taller nuevo, cuando abro configuración, entonces los valores están vacíos.
- Dado un archivo que no es imagen, cuando lo subo como logo, entonces se rechaza.
- Dado un enlace de reseñas que no es de Google, cuando lo guardo, entonces se rechaza.
- Dados textos de ingreso, cuando los guardo, entonces se ven sin sesión y puedo quitarlos.
- Dada una visita sin sesión, cuando abre la vitrina, entonces ve dirección, WhatsApp y horario y nada más.
- Dado que no soy `ADMIN`, cuando cambio datos o logo, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/configuracion/marca/page.tsx`,
`apps/web/src/app/(taller)/taller/configuracion/ubicacion/page.tsx`; `GET /configuracion`,
`PATCH /configuracion`, `PUT /configuracion/logo`, `DELETE /configuracion/logo`,
`GET /configuracion/vitrina`; `apps/api/test/configuracion.int-spec.ts`,
`apps/e2e/tests/ubicacion.spec.ts`.

## HU-CFG-02: Horario, bahías y vehículos que atiendo

Como administración quiero definir cuándo y dónde se atiende para que las reservas cuadren.

- Dado un horario con turnos, cuando un cliente reserva, entonces solo ve esas horas que terminan antes del cierre.
- Dadas bahías, cuando creo o renombro, entonces los nombres no se repiten.
- Dado el tope del plan, cuando creo otra bahía, entonces responde 403 `LIMITE_DEL_PLAN`.
- Dada la elección de motos, carros o ambos, cuando la guardo, entonces rige la página pública.
- Dado un mecánico, cuando cambia el horario, entonces se permite.

Dónde está: `apps/web/src/app/(taller)/taller/configuracion/horario/page.tsx`,
`apps/web/src/app/(taller)/taller/configuracion/bahias/page.tsx`,
`apps/web/src/app/(taller)/taller/configuracion/vehiculos/page.tsx`; `PUT /configuracion/horario`,
`GET /bahias`, `POST /bahias`, `PATCH /bahias/:id`; `apps/api/test/configuracion.int-spec.ts`,
`apps/api/test/vehiculos-carros.int-spec.ts`, `apps/api/test/permisos-mecanico.int-spec.ts`,
`apps/api/src/modules/agenda/domain/agenda.spec.ts`.

## HU-CFG-03: Paquetes de servicio

Como administración o mecánico quiero armar paquetes para que la reserva y la orden traigan precios.

- Dado un paquete con repuestos, cuando lo guardo, entonces los clientes ven los activos.
- Dado un repuesto inexistente, cuando lo guardo, entonces se rechaza.
- Dado un kilometraje y una lista de revisión, cuando los edito, entonces quedan guardados.
- Dado que soy recepción, cuando creo o edito, entonces no se permite. Sin prueba.

Dónde está: `apps/web/src/app/(taller)/taller/configuracion/paquetes/page.tsx`; `GET /paquetes`,
`POST /paquetes`, `PATCH /paquetes/:id`, `GET /paquetes/publicos`;
`apps/api/test/configuracion.int-spec.ts`, `apps/e2e/tests/autocompletar.spec.ts`.

## HU-CFG-04: Datos para que me paguen

Como administración quiero guardar la llave Bre-B y el QR para que el cliente transfiera.

- Dada una llave inválida, cuando guardo, entonces se rechaza.
- Dado un QR, cuando lo subo, entonces se guarda limpio y se ve también sin sesión.
- Dado que soy mecánico, cuando cambio los datos de pago, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/configuracion/pagos/page.tsx`; `PUT /configuracion/qr`,
`GET /configuracion/qr`, `GET /configuracion/pago`; `apps/api/test/configuracion.int-spec.ts`,
`apps/api/test/permisos-mecanico.int-spec.ts`.

## HU-CFG-05: Primeros pasos

Como administración quiero una lista de lo que falta para dejar el taller listo.

- Dado un taller nuevo, cuando abro Empezar, entonces no hay pasos hechos, aunque otro taller sí los tenga.
- Dado que recibo un vehículo o guardo horario, servicios, pago o equipo, cuando vuelvo, entonces ese paso está marcado.
- Dado un paso omitido, cuando después lo hago, entonces sale como hecho.
- Dado que no soy `ADMIN`, cuando veo u omito, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/empezar/page.tsx`;
`GET /configuracion/primeros-pasos`, `POST /configuracion/primeros-pasos/omitir`;
`apps/api/test/primeros-pasos.int-spec.ts`, `apps/e2e/tests/primer-ingreso.spec.ts`.

## HU-CFG-06: Personalizar los correos

Como administración quiero cambiar asunto y texto de los avisos para hablar como mi taller.

- Dada una plantilla, cuando la edito y previsualizo, entonces veo el resultado antes de guardar.
- Dada una plantilla cambiada, cuando la restauro, entonces vuelve el texto original.
- Dado otro taller, cuando recibe avisos, entonces usa sus propios textos.
- Dado el taller en solo lectura, cuando previsualizo, entonces se permite. Sin prueba.
- Dado que no soy `ADMIN`, cuando entro a las plantillas, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/configuracion/correo/page.tsx`;
`GET /configuracion/plantillas-correo`, `PUT /configuracion/plantillas-correo/:clave`,
`DELETE /configuracion/plantillas-correo/:clave`,
`POST /configuracion/plantillas-correo/:clave/vista-previa`;
`apps/api/test/segundo-plano-talleres.int-spec.ts`, `apps/e2e/tests/taller.spec.ts`.
