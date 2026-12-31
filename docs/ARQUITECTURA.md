# Arquitectura de TallerLab

TallerLab comparte una API y una base entre talleres. El navegador entra por la web;
la API aplica permisos, reglas de negocio y aislamiento de datos.

## Mapa general

Cada flecha sale de un import, una llamada o una configuración del repositorio. Las flechas entre
módulos apuntan de quien usa hacia lo usado.

```mermaid
flowchart TB
  subgraph web["Web (Next.js)"]
    pantallas["Pantallas"]
    proxy["Proxy /api"]
  end
  subgraph api["API (NestJS)"]
    subgraph modulos["Módulos"]
      identidad["identidad"]
      clientes["clientes"]
      agenda["agenda"]
      ordenes["ordenes"]
      inventario["inventario"]
      catalogos["catalogos"]
      comisiones["comisiones"]
      tiempos["tiempos"]
      ingresos["ingresos"]
      configuracion["configuracion"]
      notificaciones["notificaciones"]
      bot["bot"]
      mantenimiento["mantenimiento"]
      cobros["cobros"]
      plataforma["plataforma"]
    end
    compartido["shared: taller, RLS, outbox, sesión"]
  end
  subgraph datos["Datos"]
    pg[("Postgres")]
    s3["Fotos y archivos (SeaweedFS, S3)"]
  end
  subgraph externos["Servicio de emuladores"]
    correo["Correo"]
    pagosim["PagoSim"]
    telegram["Telegram"]
    whatsapp["WhatsApp"]
    push["Push del navegador"]
    turnstile["Captcha"]
  end

  pantallas -->|"llama /api"| proxy
  proxy -->|"reenvía con X-Taller"| modulos
  modulos -->|"usan"| compartido
  agenda -->|"alta de invitado"| clientes
  agenda -->|"tarea diaria"| mantenimiento
  cobros -->|"tarea diaria"| mantenimiento
  bot -->|"citas"| agenda
  bot -->|"estado y repuestos"| ordenes
  bot -->|"mensajes"| notificaciones
  tiempos -->|"horario"| agenda
  comisiones -->|"importa"| ordenes
  ordenes -->|"envía avisos"| notificaciones
  notificaciones -->|"importa"| identidad
  plataforma -->|"bahías y paquetes"| configuracion
  plataforma -->|"personal"| identidad
  plataforma -->|"plantillas"| notificaciones

  compartido -->|"Prisma"| pg
  compartido -->|"guarda y lee"| s3
  compartido -->|"envía correo"| correo
  compartido -->|"verifica token"| turnstile
  pantallas -->|"tokeniza tarjeta"| pagosim
  cobros -->|"cobra y consulta"| pagosim
  pagosim -->|"confirmación"| proxy
  notificaciones -->|"envía"| telegram
  notificaciones -->|"envía"| whatsapp
  notificaciones -->|"envía"| push
  telegram -->|"webhook"| proxy
  whatsapp -->|"webhook"| notificaciones


  classDef codigo fill:#1f6feb,stroke:#0b3d91,color:#ffffff
  classDef dato fill:#1a7f37,stroke:#0f4d21,color:#ffffff
  classDef externo fill:#8250df,stroke:#512a97,color:#ffffff
  class pantallas,proxy,compartido,identidad,clientes,agenda,ordenes,inventario,catalogos,comisiones,tiempos,ingresos,configuracion,notificaciones,bot,mantenimiento,cobros,plataforma codigo
  class pg,s3 dato
  class correo,pagosim,telegram,whatsapp,push,turnstile externo

```

| Parte             | Qué hace                                                      | Código                                              |
| ----------------- | ------------------------------------------------------------- | --------------------------------------------------- |
| Web               | Pantallas de taller, cliente, enlaces y plataforma            | [apps/web/src](../apps/web/src)                     |
| Módulos de la API | Reglas de negocio y rutas (ver abajo)                         | [apps/api/src/modules](../apps/api/src/modules)     |
| Compartido        | Taller de la petición, RLS, outbox, sesión, correo y archivos | [apps/api/src/shared](../apps/api/src/shared)       |
| Datos             | Esquema y migraciones                                         | [apps/api/prisma](../apps/api/prisma)               |
| Contratos         | Esquemas que comparten web y API                              | [packages/contracts/src](../packages/contracts/src) |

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

## Mapa de módulos

La columna de dependencias sale de los imports entre carpetas de `apps/api/src/modules`. Todos
usan además `shared`.

| Módulo           | Qué hace                                                      | Depende de                               |
| ---------------- | ------------------------------------------------------------- | ---------------------------------------- |
| `identidad`      | Ingreso, sesiones y personal                                  | ninguno                                  |
| `clientes`       | Fichas, vehículos, enlaces y perfil                           | ninguno                                  |
| `agenda`         | Reservas, cupos, días cerrados                                | clientes, mantenimiento                  |
| `ordenes`        | Órdenes, propuestas, cotizaciones, cobro y entrega, encuestas | notificaciones                           |
| `inventario`     | Repuestos, kardex, compras                                    | ninguno                                  |
| `catalogos`      | Catálogos de partes y fichas técnicas                         | ninguno                                  |
| `comisiones`     | Tarifas y liquidación                                         | ordenes                                  |
| `tiempos`        | Duración por etapa y entrega sugerida                         | agenda                                   |
| `ingresos`       | Caja diaria y reporte de ingresos                             | ninguno                                  |
| `configuracion`  | Datos del taller, horario, bahías, paquetes                   | ninguno                                  |
| `notificaciones` | Push, correo, WhatsApp, Telegram y buzón                      | identidad                                |
| `bot`            | Conversación de Telegram                                      | notificaciones, ordenes, agenda          |
| `mantenimiento`  | Recordatorios y la tarea diaria compartida                    | ninguno                                  |
| `cobros`         | Suscripción del taller con PagoSim                            | mantenimiento                            |
| `plataforma`     | Registro de talleres y panel                                  | configuracion, identidad, notificaciones |

Aparte de los imports, los módulos se enteran unos de otros por eventos en `outbox`. Por ejemplo,
`ordenes.orden_recibida` marca cumplida la reserva (`agenda`) y actualiza el kilometraje
(`clientes`); `inventario.stock_bajo` y los eventos de `ordenes` los consume `notificaciones`.

Más diagramas: [modelo de datos](diagramas/modelo-de-datos.md) y
[flujos](diagramas/flujos.md) (estados de una orden, reserva, cotización y suscripción).

## Dónde corre cada parte

Todo corre en un equipo, un contenedor por servicio. El navegador solo habla con la web y con las
páginas del emulador.

```mermaid
flowchart LR
  navegador["Navegador"] --> web["web · 3001"]
  web -->|"/api"| api["api · 3000"]
  api --> pg[("db · 55433")]
  api -->|"fotos"| s3["storage · 8333"]
  api -->|"correo, mensajes, captcha y pagos"| emuladores["emuladores · 4010"]
  navegador -->|"bandejas, chat y tarjeta"| emuladores
  emuladores -->|"confirmación y webhooks"| api
```

| Si se apaga  | Qué deja de funcionar                   | Dónde mirar                         |
| ------------ | --------------------------------------- | ----------------------------------- |
| `emuladores` | Correos, mensajes, captcha y pagos      | `ultimo_error` en la tabla `outbox` |
| `storage`    | Subir y ver fotos                       | `make logs S=api`                   |
| `db`         | La aplicación completa                  | `make logs S=db`                    |
| `api`        | Las pantallas abren pero no traen datos | `make logs S=api`                   |

## Notificaciones

| Canal    | Servicio                                | Estado y condiciones                                         |
| -------- | --------------------------------------- | ------------------------------------------------------------ |
| Correo   | Emulado, por HTTP                       | En uso                                                       |
| Telegram | Emulado, un bot para toda la plataforma | En uso; la persona lo vincula                                |
| Push     | Emulado                                 | Opcional: exige las claves `VAPID_*` y permiso de la persona |
| WhatsApp | Emulado, con la forma de la Cloud API   | Apagado sin `WHATSAPP_TOKEN`                                 |

```mermaid
flowchart LR
  cambio["Cambio en el taller (orden, repuesto, cita)"] -->|"misma transacción"| cola[("outbox en Postgres")]
  cola -->|"cada 2 s"| api["API: suscriptores"]
  api --> filtro{"¿La persona acepta ese canal?"}
  filtro --> correo["Correo"]
  filtro --> telegram["Telegram"]
  filtro --> push["Push"]
  filtro --> whatsapp["WhatsApp"]
  api -->|"si falla, reintenta"| cola
```

Un aviso sale por cada canal que la persona tenga activo. Los enlaces de un solo uso, como la
encuesta, van por un único canal. WhatsApp solo se usa en las 24 horas
siguientes a un mensaje de la persona y mientras quede cupo en el plan del taller.

Los códigos de ingreso y otros correos de la cuenta no pasan por esta tabla de canales.

Fuentes: [servicio](../apps/api/src/modules/notificaciones/application/servicio-notificaciones.ts) y
[canales](../apps/api/src/modules/notificaciones/infrastructure/canal-correo.ts).

## Sistema

![Peticiones web, persistencia y servicios externos conectados a la API.](diagramas/sistema.svg)

Peticiones web, persistencia y servicios externos conectados a la API.
Next.js sirve las pantallas y reenvía `/api/*` a NestJS, conservando la respuesta y
las cookies. El proxy obtiene `X-Taller` del subdominio y descarta la cabecera que
envíe el navegador. La API consulta Postgres con Prisma, guarda y lee archivos por
S3. SeaweedFS es el servicio S3 local. El correo, los mensajes, el captcha y los pagos
van al [servicio de emuladores](EMULADORES.md).
Los cobros de suscripción salen hacia PagoSim; su confirmación pública vuelve por
la web hasta la API. El navegador también habla con PagoSim para tokenizar la tarjeta.
La API envía avisos por Telegram, WhatsApp y Web Push, recibe sus webhooks de Telegram y
WhatsApp, y valida formularios con el captcha. El dibujo no muestra esos
intercambios; el [mapa general](#mapa-general) sí.

Fuentes: [proxy](../apps/web/src/lib/proxy-api.ts),
[almacenamiento](../apps/api/src/shared/infrastructure/almacen/s3-almacen.ts),
[correo](../apps/api/src/shared/infrastructure/correo.ts),
[confirmación](../apps/api/src/modules/cobros/http/confirmacion-pagosim.controller.ts) y
[Compose](../infra/compose.dev.yml).

## Mensajes entre módulos

No hay un manejador de mensajes aparte (RabbitMQ, Kafka, Redis). La cola es la tabla `outbox` de
Postgres:

- El evento se guarda en la misma transacción que el cambio. Si el cambio se deshace, no sale aviso.
- Cada 2 segundos la API toma hasta 20 eventos con `FOR UPDATE SKIP LOCKED`, así dos copias de la API
  no toman el mismo.
- Un fallo se reintenta hasta 10 veces, con esperas de 30 segundos a una hora. `evento_procesado`
  evita repetir lo que un suscriptor ya completó. Lo que agota los intentos queda en `fallido_en`.

El techo es de unos 10 eventos por segundo, y baja si un proveedor responde lento, porque el lote va
en fila. Si los avisos se atrasan, primero conviene separar el envío en otro proceso y atender varios
eventos a la vez. Un manejador aparte se justifica cuando otros sistemas necesiten leer los eventos o
Postgres no dé abasto.

Fuentes: [despachador](../apps/api/src/shared/outbox/outbox.dispatcher.ts) y
[revisión periódica](../apps/api/src/shared/outbox/outbox.poller.ts).

## Aislamiento por taller

![Resolución del taller y separación entre acceso con RLS, plataforma y enlace público.](diagramas/multi-taller.svg)

Resolución del taller y separación entre acceso con RLS, plataforma y enlace público.
`ResolverTallerMiddleware` busca el slug en `taller`, rechaza talleres suspendidos y
establece `tallerId` en `ContextoTaller`. `PrismaTaller` conecta como `tallerlab_app`,
sin `BYPASSRLS`, y fija `app.taller_id` dentro de cada transacción. Las tablas de negocio,
como `orden`, tienen `taller_id` y RLS forzado con la política `taller_aislado`.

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
`estadoEfectivo` evalúa en este orden: `SUSPENDIDO` manual; el `modoAcceso` que fije la
plataforma (`SOLO_LECTURA` o `ACTIVO`, por encima de fechas y pagos); `ACTIVO` si está exento
o con gratuidad vigente (`gratisHasta`); `PRUEBA` si la prueba sigue vigente, `ACTIVO` si hay periodo pagado vigente y
`SOLO_LECTURA` en los demás casos. Al vencer un periodo pagado sin renovación también
se llega a `SOLO_LECTURA`. Un pago aprobado durante la prueba guarda `taller.estado = ACTIVO` y añade cobertura,
pero el estado efectivo sigue siendo `PRUEBA` hasta su fin; entonces pasa a `ACTIVO`
si el periodo pagado sigue vigente. El límite de vigencia es exclusivo.
El guard bloquea escrituras en solo lectura salvo rutas marcadas, como sesión, cobro, avanzar,
cobrar y entregar una orden, y los enlaces de la moto; las consultas siguen disponibles.
Decidir una cotización o responder una encuesta por enlace no están marcados y se bloquean.

El navegador tokeniza la tarjeta con el script de PagoSim y la API registra la tarjeta e inicia
el cobro. La confirmación valida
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

`ProgramadorCobros` revisa al arrancar y cada diez minutos, sin endpoint de disparo. En cada revisión consulta en PagoSim los pagos pendientes y envía los
avisos de pago. Otro temporizador busca cada minuto pagos recién aprobados sin avisar: el
primer pago del taller recibe la bienvenida y las renovaciones, un aviso corto. La marca en
`aviso_cobro` evita repetirlos y viaja al servicio de correo como `Idempotency-Key`.

Con proveedor `pagosim`, desde las 07:00 de Bogotá reclama las
tareas diarias `cobros` y `avisos-suscripcion` en `tarea_diaria`; recorre los talleres
con su contexto. `aviso_suscripcion` evita repetir cada tipo de aviso por taller:
`PRUEBA_3_DIAS` (también a dos días si se perdió una corrida), `PRUEBA_1_DIA` y
`SOLO_LECTURA` al vencer, hasta siete días después. Se envían al primer administrador
activo con correo; se omiten suspendidos, exentos y talleres con cobertura pagada
suficiente. Si falla el envío se borra la marca para poder reintentar. Los recordatorios
avisan tres días antes de renovar o de terminar, y siete días antes si la tarjeta estará vencida.

`CorreoHttp` envía cada correo en texto y en HTML. `htmlDeTexto` arma el HTML desde el
texto y solo oculta la dirección tras una etiqueta en enlaces del propio dominio.

Los talleres con un periodo pagado reciben los recordatorios de RN-21. `aviso_renovacion` guarda la
fecha anunciada, el tipo y el canal: si el cobro se aplaza, se vuelve a avisar.

Fuentes: [estado efectivo](../apps/api/src/shared/domain/estado-taller.ts),
[checkout](../apps/api/src/modules/cobros/infrastructure/checkout-suscripcion.ts),
[renovación](../apps/api/src/modules/cobros/infrastructure/procesar-renovacion.ts),
[reintentos](../apps/api/src/modules/cobros/domain/reglas-cobro.ts),
[programador](../apps/api/src/modules/cobros/infrastructure/programador-cobros.ts),
[avisos de pago](../apps/api/src/modules/cobros/infrastructure/enviar-avisos-pago.ts),
[avisos de prueba](../apps/api/src/modules/cobros/application/enviar-aviso-suscripcion.ts) y
[textos](../apps/api/src/modules/cobros/domain/correos-cobros.ts).

## Tiempos por etapa

El módulo `tiempos` calcula, con el historial de estados de las órdenes, cuántas horas dura en
promedio cada etapa, por taller y por mecánico. El reporte es solo para `ADMIN`. El tablero marca
como demorada la orden que lleva en su etapa más del doble del promedio, y recepción ve una
entrega sugerida. Con menos de cinco órdenes en una etapa no marca ni sugiere nada.

Fuentes: [reglas](../apps/api/src/modules/tiempos/domain/tiempos.ts) y
[consultas](../apps/api/src/modules/tiempos/infrastructure/prisma-tiempos.ts).

## Listas por páginas

Clientes, inventario, cotizaciones, entregadas y los historiales del panel de plataforma piden la
página a la API, con el total; las listas del taller traen 20 filas.
El contrato común es `paginaDe`, en `packages/contracts`. Caja, comisiones y comentarios
traen el periodo completo y lo reparten en el navegador con `usePaginas`.

Fuentes: [contrato](../packages/contracts/src/paginas.ts) y
[componente](../apps/web/src/components/paginacion.tsx).
