# Rutas de la API

260 rutas. Desde la web llevan el prefijo `/api`; directo a la API (puerto 3000), no.
Las rutas de un taller necesitan la cabecera `X-Taller` con su subdominio. La web la pone sola.
"Con sesión" acepta a cualquier usuario autenticado; el caso de uso puede restringir más.

## dias-cerrados

[Código](../apps/api/src/modules/agenda/http/dias-cerrados.controller.ts)

| Método | Ruta                    | Acceso                     |
| ------ | ----------------------- | -------------------------- |
| GET    | `/dias-cerrados`        | Pública                    |
| POST   | `/dias-cerrados`        | ADMIN, RECEPCION, MECANICO |
| DELETE | `/dias-cerrados/:fecha` | ADMIN, RECEPCION, MECANICO |

## reserva-invitado

[Código](../apps/api/src/modules/agenda/http/reserva-invitado.controller.ts)

| Método | Ruta                           | Acceso  |
| ------ | ------------------------------ | ------- |
| POST   | `/reservas/invitado`           | Pública |
| POST   | `/reservas/invitado/confirmar` | Pública |

## reservas

[Código](../apps/api/src/modules/agenda/http/reservas.controller.ts)

| Método | Ruta                         | Acceso                    |
| ------ | ---------------------------- | ------------------------- |
| GET    | `/reservas/dias-disponibles` | Pública                   |
| GET    | `/reservas/disponibilidad`   | Pública                   |
| GET    | `/reservas`                  | Con sesión                |
| POST   | `/reservas`                  | ADMIN, RECEPCION, CLIENTE |
| POST   | `/reservas/:id/cancelar`     | ADMIN, RECEPCION, CLIENTE |
| PATCH  | `/reservas/:id`              | ADMIN, RECEPCION, CLIENTE |

## webhook-telegram

[Código](../apps/api/src/modules/bot/http/webhook-telegram.controller.ts)

| Método | Ruta                               | Acceso  |
| ------ | ---------------------------------- | ------- |
| POST   | `/notificaciones/telegram/webhook` | Pública |

## catalogos

[Código](../apps/api/src/modules/catalogos/http/catalogos.controller.ts)

| Método | Ruta                              | Acceso                     |
| ------ | --------------------------------- | -------------------------- |
| GET    | `/catalogos`                      | ADMIN, RECEPCION, MECANICO |
| GET    | `/catalogos/piezas`               | ADMIN, RECEPCION, MECANICO |
| GET    | `/catalogos/fichas`               | ADMIN, RECEPCION, MECANICO |
| GET    | `/catalogos/fichas/moto`          | ADMIN, RECEPCION, MECANICO |
| GET    | `/catalogos/fichas/moto/piezas`   | ADMIN, RECEPCION, MECANICO |
| GET    | `/catalogos/fichas/taller/piezas` | ADMIN                      |
| GET    | `/catalogos/fichas/:id/piezas`    | ADMIN, RECEPCION, MECANICO |
| GET    | `/catalogos/fichas/:id`           | ADMIN, RECEPCION, MECANICO |
| PUT    | `/catalogos/fichas/:id/kit`       | ADMIN, MECANICO            |
| GET    | `/catalogos/:id/sistemas`         | ADMIN, RECEPCION, MECANICO |

## clientes

[Código](../apps/api/src/modules/clientes/http/clientes.controller.ts)

| Método | Ruta                             | Acceso           |
| ------ | -------------------------------- | ---------------- |
| GET    | `/clientes`                      | ADMIN, RECEPCION |
| GET    | `/clientes/lista`                | ADMIN, RECEPCION |
| GET    | `/clientes/yo`                   | CLIENTE          |
| PATCH  | `/clientes/yo`                   | CLIENTE          |
| GET    | `/clientes/yo/historial`         | CLIENTE          |
| PATCH  | `/clientes/yo/avisos`            | CLIENTE          |
| GET    | `/clientes/yo/exportar`          | CLIENTE          |
| POST   | `/clientes/yo/solicitar-borrado` | CLIENTE          |
| POST   | `/clientes`                      | ADMIN, RECEPCION |
| GET    | `/clientes/solicitudes-borrado`  | ADMIN            |
| POST   | `/clientes/:id/borrar-datos`     | ADMIN            |
| POST   | `/clientes/:id/archivar`         | ADMIN            |
| POST   | `/clientes/:id/mostrar`          | ADMIN            |
| DELETE | `/clientes/:id`                  | ADMIN            |
| PATCH  | `/clientes/:id`                  | ADMIN, RECEPCION |
| GET    | `/clientes/:id`                  | ADMIN, RECEPCION |
| GET    | `/clientes/:id/motos`            | ADMIN, RECEPCION |
| POST   | `/clientes/:id/motos`            | ADMIN, RECEPCION |

## enlace-publico

[Código](../apps/api/src/modules/clientes/http/enlace-publico.controller.ts)

| Método | Ruta                    | Acceso  |
| ------ | ----------------------- | ------- |
| GET    | `/publico/motos/:token` | Pública |

## motos

[Código](../apps/api/src/modules/clientes/http/motos.controller.ts)

| Método | Ruta                          | Acceso                              |
| ------ | ----------------------------- | ----------------------------------- |
| GET    | `/motos/modelos/publicos`     | Pública                             |
| GET    | `/motos/modelos`              | ADMIN, RECEPCION, MECANICO, CLIENTE |
| GET    | `/motos`                      | CLIENTE                             |
| POST   | `/motos`                      | CLIENTE                             |
| GET    | `/motos/buscar`               | ADMIN, RECEPCION, MECANICO          |
| GET    | `/motos/:id/garantias`        | ADMIN, RECEPCION, MECANICO          |
| GET    | `/motos/:id/cambios-anotados` | ADMIN, RECEPCION, MECANICO          |
| POST   | `/motos/:id/enlace`           | ADMIN, RECEPCION                    |
| GET    | `/motos/:id`                  | Con sesión                          |
| PATCH  | `/motos/:id`                  | Con sesión                          |
| DELETE | `/motos/:id`                  | Con sesión                          |
| POST   | `/motos/:id/dueno`            | ADMIN, RECEPCION                    |

## cobros

[Código](../apps/api/src/modules/cobros/http/cobros.controller.ts)

| Método | Ruta                          | Acceso |
| ------ | ----------------------------- | ------ |
| GET    | `/cobros/configuracion`       | ADMIN  |
| GET    | `/cobros/historial`           | ADMIN  |
| POST   | `/cobros/cancelar-renovacion` | ADMIN  |
| POST   | `/cobros/activar-renovacion`  | ADMIN  |
| POST   | `/cobros/preparar`            | ADMIN  |
| POST   | `/cobros/checkout`            | ADMIN  |
| GET    | `/cobros/estado/:bill`        | ADMIN  |

## confirmacion-pagosim

[Código](../apps/api/src/modules/cobros/http/confirmacion-pagosim.controller.ts)

| Método | Ruta                              | Acceso  |
| ------ | --------------------------------- | ------- |
| POST   | `/plataforma/cobros/confirmacion` | Pública |
| GET    | `/plataforma/cobros/confirmacion` | Pública |

## comisiones

[Código](../apps/api/src/modules/comisiones/http/comisiones.controller.ts)

| Método | Ruta                                           | Acceso           |
| ------ | ---------------------------------------------- | ---------------- |
| GET    | `/comisiones`                                  | ADMIN, MECANICO  |
| GET    | `/comisiones/csv`                              | ADMIN, MECANICO  |
| POST   | `/comisiones/liquidar`                         | ADMIN            |
| GET    | `/comisiones/tarifas`                          | ADMIN            |
| PUT    | `/comisiones/tarifas/:mecanicoId`              | ADMIN            |
| GET    | `/comisiones/mecanicos`                        | ADMIN, RECEPCION |
| GET    | `/comisiones/ordenes/:ordenId`                 | ADMIN, RECEPCION |
| PUT    | `/comisiones/ordenes/:ordenId/lineas/:lineaId` | ADMIN, RECEPCION |

## bahias

[Código](../apps/api/src/modules/configuracion/http/bahias.controller.ts)

| Método | Ruta          | Acceso                     |
| ------ | ------------- | -------------------------- |
| GET    | `/bahias`     | ADMIN, RECEPCION, MECANICO |
| POST   | `/bahias`     | ADMIN                      |
| PATCH  | `/bahias/:id` | ADMIN                      |

## configuracion

[Código](../apps/api/src/modules/configuracion/http/configuracion.controller.ts)

| Método | Ruta                                   | Acceso          |
| ------ | -------------------------------------- | --------------- |
| GET    | `/configuracion/primeros-pasos`        | ADMIN           |
| POST   | `/configuracion/primeros-pasos/omitir` | ADMIN           |
| GET    | `/configuracion`                       | Con sesión      |
| GET    | `/configuracion/pago`                  | Pública         |
| GET    | `/configuracion/vitrina`               | Pública         |
| PATCH  | `/configuracion`                       | ADMIN           |
| PUT    | `/configuracion/horario`               | ADMIN, MECANICO |
| PUT    | `/configuracion/qr`                    | ADMIN           |
| PUT    | `/configuracion/logo`                  | ADMIN           |
| DELETE | `/configuracion/logo`                  | ADMIN           |
| GET    | `/configuracion/logo`                  | Pública         |
| GET    | `/configuracion/qr`                    | Pública         |

## paquetes

[Código](../apps/api/src/modules/configuracion/http/paquetes.controller.ts)

| Método | Ruta                 | Acceso          |
| ------ | -------------------- | --------------- |
| GET    | `/paquetes/publicos` | Pública         |
| GET    | `/paquetes`          | Con sesión      |
| POST   | `/paquetes`          | ADMIN, MECANICO |
| PATCH  | `/paquetes/:id`      | ADMIN, MECANICO |

## auth

[Código](../apps/api/src/modules/identidad/http/auth.controller.ts)

| Método | Ruta                  | Acceso  |
| ------ | --------------------- | ------- |
| POST   | `/auth/registro`      | Pública |
| POST   | `/auth/otp/solicitar` | Pública |
| POST   | `/auth/otp/verificar` | Pública |
| POST   | `/auth/enlace`        | Pública |
| POST   | `/auth/login`         | Pública |
| POST   | `/auth/clave`         | Pública |
| POST   | `/auth/olvide-clave`  | Pública |
| POST   | `/auth/refresh`       | Pública |
| POST   | `/auth/logout`        | Pública |

## usuarios

[Código](../apps/api/src/modules/identidad/http/usuarios.controller.ts)

| Método | Ruta                         | Acceso |
| ------ | ---------------------------- | ------ |
| GET    | `/usuarios/personal`         | ADMIN  |
| POST   | `/usuarios/personal`         | ADMIN  |
| PATCH  | `/usuarios/:id/activo`       | ADMIN  |
| POST   | `/usuarios/:id/enlace-clave` | ADMIN  |
| PATCH  | `/usuarios/:id/rol`          | ADMIN  |

## caja

[Código](../apps/api/src/modules/ingresos/http/caja.controller.ts)

| Método | Ruta                         | Acceso           |
| ------ | ---------------------------- | ---------------- |
| GET    | `/ingresos/caja`             | ADMIN, RECEPCION |
| POST   | `/ingresos/caja`             | ADMIN, RECEPCION |
| POST   | `/ingresos/caja/:id/egresos` | ADMIN, RECEPCION |
| POST   | `/ingresos/caja/:id/cerrar`  | ADMIN, RECEPCION |
| POST   | `/ingresos/caja/:id/reabrir` | ADMIN            |

## ingresos

[Código](../apps/api/src/modules/ingresos/http/ingresos.controller.ts)

| Método | Ruta            | Acceso |
| ------ | --------------- | ------ |
| GET    | `/ingresos`     | ADMIN  |
| GET    | `/ingresos/csv` | ADMIN  |

## compras

[Código](../apps/api/src/modules/inventario/http/compras.controller.ts)

| Método | Ruta                                  | Acceso           |
| ------ | ------------------------------------- | ---------------- |
| POST   | `/inventario/compras`                 | ADMIN, RECEPCION |
| GET    | `/inventario/compras`                 | ADMIN, RECEPCION |
| GET    | `/inventario/compras/pedido-sugerido` | ADMIN, RECEPCION |
| GET    | `/inventario/compras/:id`             | ADMIN, RECEPCION |
| GET    | `/inventario/compras/:id/archivo`     | ADMIN, RECEPCION |
| PATCH  | `/inventario/compras/:id/pago`        | ADMIN, RECEPCION |

## inventario

[Código](../apps/api/src/modules/inventario/http/inventario.controller.ts)

| Método | Ruta                                 | Acceso                     |
| ------ | ------------------------------------ | -------------------------- |
| GET    | `/inventario/repuestos`              | ADMIN, RECEPCION, MECANICO |
| GET    | `/inventario/repuestos/lista`        | ADMIN, RECEPCION, MECANICO |
| POST   | `/inventario/repuestos`              | ADMIN                      |
| PATCH  | `/inventario/repuestos/:id/vida`     | ADMIN                      |
| POST   | `/inventario/repuestos/:id/codigos`  | ADMIN                      |
| DELETE | `/inventario/repuestos/:id/codigos`  | ADMIN                      |
| GET    | `/inventario/repuestos/:id/kardex`   | ADMIN, RECEPCION           |
| POST   | `/inventario/repuestos/:id/entradas` | ADMIN, RECEPCION           |
| POST   | `/inventario/repuestos/:id/ajustes`  | ADMIN                      |
| POST   | `/inventario/importar`               | ADMIN                      |
| GET    | `/inventario/proveedores`            | ADMIN, RECEPCION           |
| PATCH  | `/inventario/proveedores/:id/correo` | ADMIN, RECEPCION           |
| POST   | `/inventario/proveedores`            | ADMIN, RECEPCION           |

## notificaciones

[Código](../apps/api/src/modules/notificaciones/http/notificaciones.controller.ts)

| Método | Ruta                                 | Acceso     |
| ------ | ------------------------------------ | ---------- |
| GET    | `/notificaciones/pendientes`         | CLIENTE    |
| GET    | `/notificaciones/pendientes/app`     | Pública    |
| POST   | `/notificaciones/pendientes/leidos`  | CLIENTE    |
| GET    | `/notificaciones/canales`            | Con sesión |
| POST   | `/notificaciones/push/suscripciones` | Con sesión |
| DELETE | `/notificaciones/push/suscripciones` | Con sesión |
| GET    | `/notificaciones/whatsapp/webhook`   | Pública    |
| POST   | `/notificaciones/whatsapp/webhook`   | Pública    |

## plantillas-correo

[Código](../apps/api/src/modules/notificaciones/http/plantillas-correo.controller.ts)

| Método | Ruta                                                   | Acceso |
| ------ | ------------------------------------------------------ | ------ |
| GET    | `/configuracion/plantillas-correo`                     | ADMIN  |
| PUT    | `/configuracion/plantillas-correo/:clave`              | ADMIN  |
| DELETE | `/configuracion/plantillas-correo/:clave`              | ADMIN  |
| POST   | `/configuracion/plantillas-correo/:clave/vista-previa` | ADMIN  |

## telegram

[Código](../apps/api/src/modules/notificaciones/http/telegram.controller.ts)

| Método | Ruta                                | Acceso                     |
| ------ | ----------------------------------- | -------------------------- |
| GET    | `/notificaciones/telegram`          | Con sesión                 |
| GET    | `/notificaciones/telegram/reservas` | ADMIN, RECEPCION, MECANICO |
| POST   | `/notificaciones/telegram/vincular` | Con sesión                 |
| DELETE | `/notificaciones/telegram`          | Con sesión                 |

## calificaciones

[Código](../apps/api/src/modules/ordenes/http/calificaciones.controller.ts)

| Método | Ruta                        | Acceso  |
| ------ | --------------------------- | ------- |
| GET    | `/calificaciones`           | ADMIN   |
| GET    | `/publico/encuestas/:token` | Pública |
| POST   | `/publico/encuestas/:token` | Pública |

## cotizaciones

[Código](../apps/api/src/modules/ordenes/http/cotizaciones.controller.ts)

| Método | Ruta                          | Acceso           |
| ------ | ----------------------------- | ---------------- |
| POST   | `/cotizaciones`               | ADMIN, RECEPCION |
| GET    | `/cotizaciones`               | ADMIN, RECEPCION |
| GET    | `/cotizaciones/enlace/:token` | Pública          |
| POST   | `/cotizaciones/enlace/:token` | Pública          |
| GET    | `/cotizaciones/:id`           | ADMIN, RECEPCION |
| POST   | `/cotizaciones/:id/enviar`    | ADMIN, RECEPCION |

## fallas-conocidas

[Código](../apps/api/src/modules/ordenes/http/fallas-conocidas.controller.ts)

| Método | Ruta                | Acceso                     |
| ------ | ------------------- | -------------------------- |
| GET    | `/fallas-conocidas` | ADMIN, RECEPCION, MECANICO |
| POST   | `/fallas-conocidas` | ADMIN, MECANICO            |

## fotos-instalacion

[Código](../apps/api/src/modules/ordenes/http/fotos-instalacion.controller.ts)

| Método | Ruta                                             | Acceso          |
| ------ | ------------------------------------------------ | --------------- |
| GET    | `/ordenes/:id/repuestos/fotos`                   | Con sesión      |
| GET    | `/ordenes/:id/repuestos/:lineaId/fotos/:momento` | Con sesión      |
| PUT    | `/ordenes/:id/repuestos/:lineaId/fotos/:momento` | ADMIN, MECANICO |

## historial-cobros

[Código](../apps/api/src/modules/ordenes/http/historial-cobros.controller.ts)

| Método | Ruta                | Acceso                     |
| ------ | ------------------- | -------------------------- |
| GET    | `/historial-cobros` | ADMIN, RECEPCION, MECANICO |

## ordenes

[Código](../apps/api/src/modules/ordenes/http/ordenes.controller.ts)

| Método | Ruta                                                 | Acceso                     |
| ------ | ---------------------------------------------------- | -------------------------- |
| GET    | `/ordenes/mecanicos`                                 | ADMIN                      |
| GET    | `/ordenes/entregadas`                                | ADMIN, RECEPCION           |
| PATCH  | `/ordenes/:id/mecanico`                              | ADMIN                      |
| PUT    | `/ordenes/:id/comprobante`                           | Con sesión                 |
| GET    | `/ordenes/:id/comprobante`                           | Con sesión                 |
| POST   | `/ordenes/:id/encuesta`                              | CLIENTE                    |
| GET    | `/ordenes/:id/pagos`                                 | Con sesión                 |
| POST   | `/ordenes/:id/pago`                                  | ADMIN, RECEPCION           |
| POST   | `/ordenes/:id/devolucion`                            | ADMIN, RECEPCION           |
| POST   | `/ordenes/:id/entrega`                               | ADMIN, RECEPCION           |
| POST   | `/ordenes/:id/repuestos`                             | ADMIN, MECANICO            |
| POST   | `/ordenes/:id/propuestas`                            | ADMIN, MECANICO            |
| GET    | `/ordenes/:id/propuestas`                            | Con sesión                 |
| GET    | `/ordenes/:id/propuestas/:propuestaId/fotos/:indice` | Con sesión                 |
| GET    | `/ordenes`                                           | Con sesión                 |
| POST   | `/ordenes/:id/transiciones`                          | ADMIN, RECEPCION, MECANICO |
| POST   | `/ordenes/recepcion`                                 | ADMIN, RECEPCION           |
| GET    | `/ordenes/:id/repuestos/vida`                        | ADMIN, MECANICO, RECEPCION |
| PUT    | `/ordenes/:id/repuestos/:lineaId/vida`               | ADMIN, MECANICO            |
| GET    | `/ordenes/:id/servicios/regreso`                     | ADMIN, MECANICO, RECEPCION |
| PUT    | `/ordenes/:id/servicios/:lineaId/regreso`            | ADMIN, MECANICO            |
| GET    | `/ordenes/:id`                                       | Con sesión                 |
| GET    | `/ordenes/:id/recibo`                                | Con sesión                 |
| GET    | `/ordenes/:id/firma`                                 | Con sesión                 |
| GET    | `/ordenes/:id/checklist/:indice/foto`                | Con sesión                 |

## pago-por-enlace

[Código](../apps/api/src/modules/ordenes/http/pago-por-enlace.controller.ts)

| Método | Ruta                                     | Acceso  |
| ------ | ---------------------------------------- | ------- |
| GET    | `/publico/motos/:token/pago`             | Pública |
| PUT    | `/publico/motos/:token/pago/comprobante` | Pública |

## propuestas-por-enlace

[Código](../apps/api/src/modules/ordenes/http/propuestas-por-enlace.controller.ts)

| Método | Ruta                                                 | Acceso  |
| ------ | ---------------------------------------------------- | ------- |
| GET    | `/publico/motos/:token/propuestas`                   | Pública |
| GET    | `/publico/motos/:token/propuestas/:id/fotos/:indice` | Pública |
| POST   | `/publico/motos/:token/propuestas/:id/decision`      | Pública |
| PUT    | `/publico/motos/:token/propuestas/:id/comprobante`   | Pública |

## propuestas

[Código](../apps/api/src/modules/ordenes/http/propuestas.controller.ts)

| Método | Ruta                                            | Acceso           |
| ------ | ----------------------------------------------- | ---------------- |
| POST   | `/propuestas/:id/decision`                      | Con sesión       |
| POST   | `/propuestas/:id/pieza-recibida`                | ADMIN, RECEPCION |
| PATCH  | `/propuestas/:id`                               | ADMIN, MECANICO  |
| PUT    | `/propuestas/:id/fotos`                         | ADMIN, MECANICO  |
| DELETE | `/propuestas/:id`                               | ADMIN            |
| PUT    | `/propuestas/:id/comprobante`                   | CLIENTE          |
| GET    | `/propuestas/:id/comprobante`                   | Con sesión       |
| POST   | `/propuestas/:id/anticipo/confirmar`            | Con sesión       |
| POST   | `/propuestas/:id/anticipo/rechazar-comprobante` | Con sesión       |
| POST   | `/propuestas/:id/anticipo/cancelar`             | Con sesión       |

## recibo-por-enlace

[Código](../apps/api/src/modules/ordenes/http/recibo-por-enlace.controller.ts)

| Método | Ruta                                           | Acceso  |
| ------ | ---------------------------------------------- | ------- |
| GET    | `/publico/motos/:token/ordenes/:numero/recibo` | Pública |

## regresos

[Código](../apps/api/src/modules/ordenes/http/regresos.controller.ts)

| Método | Ruta                                     | Acceso                     |
| ------ | ---------------------------------------- | -------------------------- |
| GET    | `/motos/:motoId/regresos`                | ADMIN, RECEPCION, MECANICO |
| POST   | `/motos/:motoId/regresos/:lineaId/hecho` | ADMIN, RECEPCION, MECANICO |

## panel-bahias

[Código](../apps/api/src/modules/plataforma/http/panel-bahias.controller.ts)

| Método | Ruta                                             | Acceso                          |
| ------ | ------------------------------------------------ | ------------------------------- |
| GET    | `/plataforma/admin/talleres/:id/bahias`          | Administración de la plataforma |
| POST   | `/plataforma/admin/talleres/:id/bahias`          | Administración de la plataforma |
| PATCH  | `/plataforma/admin/talleres/:id/bahias/:bahiaId` | Administración de la plataforma |

## panel-catalogo

[Código](../apps/api/src/modules/plataforma/http/panel-catalogo.controller.ts)

| Método | Ruta                                      | Acceso                          |
| ------ | ----------------------------------------- | ------------------------------- |
| GET    | `/plataforma/admin/catalogo`              | Administración de la plataforma |
| PUT    | `/plataforma/admin/catalogo/planes/:plan` | Administración de la plataforma |
| PUT    | `/plataforma/admin/catalogo/prueba`       | Administración de la plataforma |

## panel-configuracion

[Código](../apps/api/src/modules/plataforma/http/panel-configuracion.controller.ts)

| Método | Ruta                                                                                 | Acceso                          |
| ------ | ------------------------------------------------------------------------------------ | ------------------------------- |
| GET    | `/plataforma/admin/talleres/:id/configuracion/logo`                                  | Pública                         |
| GET    | `/plataforma/admin/talleres/:id/configuracion`                                       | Administración de la plataforma |
| PATCH  | `/plataforma/admin/talleres/:id/configuracion`                                       | Administración de la plataforma |
| PUT    | `/plataforma/admin/talleres/:id/configuracion/horario`                               | Administración de la plataforma |
| PUT    | `/plataforma/admin/talleres/:id/configuracion/logo`                                  | Administración de la plataforma |
| DELETE | `/plataforma/admin/talleres/:id/configuracion/logo`                                  | Administración de la plataforma |
| PUT    | `/plataforma/admin/talleres/:id/configuracion/qr`                                    | Administración de la plataforma |
| GET    | `/plataforma/admin/talleres/:id/configuracion/qr`                                    | Administración de la plataforma |
| GET    | `/plataforma/admin/talleres/:id/configuracion/plantillas-correo`                     | Administración de la plataforma |
| PUT    | `/plataforma/admin/talleres/:id/configuracion/plantillas-correo/:clave`              | Administración de la plataforma |
| DELETE | `/plataforma/admin/talleres/:id/configuracion/plantillas-correo/:clave`              | Administración de la plataforma |
| POST   | `/plataforma/admin/talleres/:id/configuracion/plantillas-correo/:clave/vista-previa` | Administración de la plataforma |

## panel-historial

[Código](../apps/api/src/modules/plataforma/http/panel-historial.controller.ts)

| Método | Ruta                                               | Acceso                          |
| ------ | -------------------------------------------------- | ------------------------------- |
| GET    | `/plataforma/admin/talleres/:id/historial/cobros`  | Administración de la plataforma |
| GET    | `/plataforma/admin/talleres/:id/historial/avisos`  | Administración de la plataforma |
| GET    | `/plataforma/admin/talleres/:id/historial/cambios` | Administración de la plataforma |

## panel-modelos

[Código](../apps/api/src/modules/plataforma/http/panel-modelos.controller.ts)

| Método | Ruta                                  | Acceso                          |
| ------ | ------------------------------------- | ------------------------------- |
| GET    | `/plataforma/admin/modelos`           | Administración de la plataforma |
| POST   | `/plataforma/admin/modelos`           | Administración de la plataforma |
| POST   | `/plataforma/admin/modelos/descartar` | Administración de la plataforma |
| PUT    | `/plataforma/admin/modelos/:id`       | Administración de la plataforma |
| DELETE | `/plataforma/admin/modelos/:id`       | Administración de la plataforma |

## panel-paquetes

[Código](../apps/api/src/modules/plataforma/http/panel-paquetes.controller.ts)

| Método | Ruta                                                 | Acceso                          |
| ------ | ---------------------------------------------------- | ------------------------------- |
| GET    | `/plataforma/admin/talleres/:id/paquetes`            | Administración de la plataforma |
| POST   | `/plataforma/admin/talleres/:id/paquetes`            | Administración de la plataforma |
| PATCH  | `/plataforma/admin/talleres/:id/paquetes/:paqueteId` | Administración de la plataforma |

## panel-personal

[Código](../apps/api/src/modules/plataforma/http/panel-personal.controller.ts)

| Método | Ruta                                                              | Acceso                          |
| ------ | ----------------------------------------------------------------- | ------------------------------- |
| GET    | `/plataforma/admin/talleres/:id/usuarios/personal`                | Administración de la plataforma |
| POST   | `/plataforma/admin/talleres/:id/usuarios/personal`                | Administración de la plataforma |
| PATCH  | `/plataforma/admin/talleres/:id/usuarios/:usuarioId/activo`       | Administración de la plataforma |
| PATCH  | `/plataforma/admin/talleres/:id/usuarios/:usuarioId/rol`          | Administración de la plataforma |
| POST   | `/plataforma/admin/talleres/:id/usuarios/:usuarioId/enlace-clave` | Administración de la plataforma |

## panel-plataforma

[Código](../apps/api/src/modules/plataforma/http/panel-plataforma.controller.ts)

| Método | Ruta                                          | Acceso                          |
| ------ | --------------------------------------------- | ------------------------------- |
| POST   | `/plataforma/admin/sesion`                    | Pública                         |
| POST   | `/plataforma/admin/sesion/renovar`            | Pública                         |
| POST   | `/plataforma/admin/sesion/salir`              | Pública                         |
| GET    | `/plataforma/admin/talleres`                  | Administración de la plataforma |
| GET    | `/plataforma/admin/talleres/:id`              | Administración de la plataforma |
| POST   | `/plataforma/admin/talleres/:id/acciones`     | Administración de la plataforma |
| POST   | `/plataforma/admin/talleres/:id/invitaciones` | Administración de la plataforma |

## panel-usuarios

[Código](../apps/api/src/modules/plataforma/http/panel-usuarios.controller.ts)

| Método | Ruta                                          | Acceso                          |
| ------ | --------------------------------------------- | ------------------------------- |
| GET    | `/plataforma/admin/usuarios`                  | Administración de la plataforma |
| POST   | `/plataforma/admin/usuarios`                  | Administración de la plataforma |
| PATCH  | `/plataforma/admin/usuarios/:id/activo`       | Administración de la plataforma |
| POST   | `/plataforma/admin/usuarios/:id/enlace-clave` | Administración de la plataforma |
| POST   | `/plataforma/admin/clave`                     | Pública                         |

## plataforma

[Código](../apps/api/src/modules/plataforma/http/plataforma.controller.ts)

| Método | Ruta                             | Acceso  |
| ------ | -------------------------------- | ------- |
| GET    | `/plataforma/planes`             | Pública |
| GET    | `/plataforma/catalogo`           | Pública |
| GET    | `/plataforma/slug-disponible`    | Pública |
| POST   | `/plataforma/registro`           | Pública |
| POST   | `/plataforma/registro/confirmar` | Pública |

## tiempos

[Código](../apps/api/src/modules/tiempos/http/tiempos.controller.ts)

| Método | Ruta                           | Acceso                     |
| ------ | ------------------------------ | -------------------------- |
| GET    | `/tiempos`                     | ADMIN                      |
| GET    | `/tiempos/demoradas`           | ADMIN, RECEPCION, MECANICO |
| GET    | `/tiempos/ordenes/:id/entrega` | ADMIN, RECEPCION           |

## health

[Código](../apps/api/src/shared/infrastructure/http/health.controller.ts)

| Método | Ruta      | Acceso  |
| ------ | --------- | ------- |
| GET    | `/health` | Pública |

## registro

[Código](../apps/api/src/shared/infrastructure/http/registro.controller.ts)

| Método | Ruta        | Acceso  |
| ------ | ----------- | ------- |
| POST   | `/registro` | Pública |
