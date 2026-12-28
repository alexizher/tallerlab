# Arquitectura de TallerLab

TallerLab comparte una API y una base entre talleres. El navegador entra por la web;
la API aplica permisos, reglas de negocio y aislamiento de datos.

## Capas de la API

![Dependencias del módulo ordenes hacia sus reglas y puertos de dominio.](diagramas/capas.svg)

Dependencias del módulo ordenes hacia sus reglas y puertos de dominio.
Las flechas indican dependencia de código: `OrdenesController` invoca `ConsultarOrden`,
que usa el puerto `OrdenRepositorio`; `PrismaOrdenRepositorio` lo implementa.
`OrdenesModule` une el puerto con su adaptador mediante inyección de dependencias.
El caso de uso devuelve `Result` y comprueba el propietario y el mecánico asignado.
El dominio contiene las entidades y reglas, sin Prisma ni Nest; la capa HTTP valida
entradas y convierte los resultados en respuestas HTTP.

Fuentes: [módulo ordenes](../apps/api/src/modules/ordenes/ordenes.module.ts),
[consulta](../apps/api/src/modules/ordenes/application/consultar-orden.ts) y
[puertos](../apps/api/src/modules/ordenes/domain/puertos.ts).

## Sistema

![Peticiones web, persistencia y servicios externos conectados a la API.](diagramas/sistema.svg)

Peticiones web, persistencia y servicios externos conectados a la API.
Next.js sirve las pantallas y reenvía `/api/*` a NestJS, conservando la respuesta y
las cookies. El proxy obtiene `X-Taller` del subdominio y descarta la cabecera que
envíe el navegador. La API consulta Postgres con Prisma, guarda y lee archivos por
S3. SeaweedFS es el servicio S3 local. El correo, los mensajes, el captcha y los pagos
van al [servicio de emuladores](EMULADORES.md).
Los cobros de suscripción salen hacia PagoSim; su confirmación pública vuelve por
la web hasta la API. El dibujo resume los intercambios, sin representar cada respuesta.

Fuentes: [proxy](../apps/web/src/lib/proxy-api.ts),
[almacenamiento](../apps/api/src/shared/infrastructure/almacen/s3-almacen.ts),
[correo](../apps/api/src/shared/infrastructure/correo.ts),
[confirmación](../apps/api/src/modules/cobros/http/confirmacion-pagosim.controller.ts) y
[Compose](../infra/compose.dev.yml).

## Aislamiento por taller

![Resolución del taller y separación entre acceso con RLS, plataforma y enlace público.](diagramas/multi-taller.svg)

Resolución del taller y separación entre acceso con RLS, plataforma y enlace público.
`ResolverTallerMiddleware` busca el slug en `taller`, rechaza talleres suspendidos y
establece `tallerId` en `ContextoTaller`. `PrismaTaller` conecta como `tallerlab_app`,
sin `BYPASSRLS`, y fija `app.taller_id` dentro de cada transacción. Las tablas de negocio,
como `orden`, tienen `taller_id` y RLS forzado con la política `taller_aislado`.
Las transacciones expuestas por este cliente son interactivas.

`PrismaPlataforma` usa el rol dueño para tablas globales como `taller`, `usuario` y
`membresia`; ESLint restringe sus importaciones. El JWT incluye `tid` y el guard de
sesión comprueba que coincida con el taller de la petición.

La función SQL `taller_de_enlace` devuelve un `taller_id` desde un hash de enlace de
moto aún vigente. Es `SECURITY DEFINER`, pertenece a `tallerlab_enlace` y solo concede
lectura de las columnas necesarias. Ese rol es `NOLOGIN` con `BYPASSRLS`;
`tallerlab_app` tiene permiso de ejecución. La función existe en las migraciones,
pero no hay llamadas a ella en el código TypeScript actual. No representa una
conexión general de la API ni sustituye el aislamiento de las consultas de negocio.

Fuentes: [resolución](../apps/api/src/shared/infrastructure/taller/resolver-taller.middleware.ts),
[PrismaTaller](../apps/api/src/shared/infrastructure/prisma/prisma-taller.service.ts),
[PrismaPlataforma](../apps/api/src/shared/infrastructure/prisma/prisma-plataforma.service.ts),
[RLS](../apps/api/prisma/migrations/20261212120000_multi_taller/migration.sql) y
[función de enlace](../apps/api/prisma/migrations/20261216160000_enlace_moto_vence/migration.sql).

## Integración continua

El workflow `CI` corre en GitHub Actions con cada push a `main` y cada pull request. Revisa formato,
lint y tipos, ejecuta las pruebas con PostgreSQL y luego los recorridos de Playwright sobre los mismos
contenedores que usa `make e2e`. Las evidencias de una falla quedan como artefactos de la ejecución.

Fuente: [CI](../.github/workflows/ci.yml).

## Suscripción

![Estados efectivos del taller, cobro con PagoSim y avisos ejecutados dentro de la API.](diagramas/suscripcion.svg)

Estados efectivos del taller, cobro con PagoSim y avisos ejecutados dentro de la API.
`estadoEfectivo` evalúa en este orden: `SUSPENDIDO` manual, `ACTIVO` si está exento,
`PRUEBA` si la prueba sigue vigente, `ACTIVO` si hay periodo pagado vigente y
`SOLO_LECTURA` en los demás casos. Al vencer un periodo pagado sin renovación también
se llega a `SOLO_LECTURA`. Un pago aprobado durante la prueba guarda `taller.estado = ACTIVO` y añade cobertura,
pero el estado efectivo sigue siendo `PRUEBA` hasta su fin; entonces pasa a `ACTIVO`
si el periodo pagado sigue vigente. El límite de vigencia es exclusivo.
El guard bloquea escrituras en solo lectura salvo rutas explícitamente permitidas,
como sesión y cobro; las consultas siguen disponibles.

El checkout inicia el cobro y tokeniza la tarjeta con PagoSim. La confirmación valida
firma, factura, monto, moneda, modo de prueba y transacción canónica antes de aplicar
un `periodo_pagado` una sola vez. La renovación automática empieza tres días antes
del fin del periodo pagado; ante un resultado negativo confirmado, reintenta a uno
y tres días del fallo correspondiente. Tras agotar intentos marca el perfil
`EN_MORA`, que no es un estado del taller. Son campos distintos: `taller.estado`
controla la suspensión manual y participa en el estado efectivo del acceso;
`perfil_cobro.estado` describe el perfil de pago. Un nuevo checkout con el medio de
pago actualiza el perfil a `ACTIVO` antes de resolver el cobro; esto por sí solo no
añade cobertura. Una renovación aprobada también lo deja `ACTIVO` y aplica el periodo
pagado. Tras el tercer fallo no queda otro reintento automático programado.
Cancelar la renovación conserva el acceso
hasta que termine la cobertura pagada.

`ProgramadorCobros` revisa al arrancar y cada diez minutos, sin endpoint de disparo. Con proveedor `pagosim`, desde las 07:00 de Bogotá reclama las
tareas diarias `cobros` y `avisos-suscripcion` en `tarea_diaria`; recorre los talleres
con su contexto. `aviso_suscripcion` evita repetir cada tipo de aviso por taller:
`PRUEBA_3_DIAS` (también a dos días si se perdió una corrida), `PRUEBA_1_DIA` y
`SOLO_LECTURA` al vencer, hasta siete días después. Se envían al primer administrador
activo con correo; se omiten suspendidos, exentos y talleres con cobertura pagada
suficiente. Si falla el envío se borra la marca para poder reintentar.

Fuentes: [estado efectivo](../apps/api/src/shared/domain/estado-taller.ts),
[checkout](../apps/api/src/modules/cobros/infrastructure/checkout-suscripcion.ts),
[renovación](../apps/api/src/modules/cobros/infrastructure/procesar-renovacion.ts),
[reintentos](../apps/api/src/modules/cobros/domain/reglas-cobro.ts),
[programador](../apps/api/src/modules/cobros/infrastructure/programador-cobros.ts) y
[avisos](../apps/api/src/modules/cobros/application/enviar-aviso-suscripcion.ts).
