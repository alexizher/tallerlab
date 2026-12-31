# Historias de usuario

Describen lo que hace TallerLab, sacado del código y sus pruebas. No hay historias de trabajo
futuro.

## Cómo leerlas

Cada historia tiene un identificador (`HU-<MODULO>-NN`), la frase Como / quiero / para y criterios
en Dado / Cuando / Entonces. Un criterio marcado como "Sin prueba" está en el código pero no
encontramos una prueba que lo cubra. La búsqueda no fue exhaustiva: antes de escribir esa prueba, mira
si ya existe. "Dónde está" lista la pantalla, la ruta de la API y la prueba.

Las rutas de la API van sin el prefijo `/api` que añade la web. Las pruebas `*.int-spec.ts` usan
Postgres; las de `apps/e2e/tests` recorren el navegador.

Si una historia y una [regla de negocio](../REGLAS-DE-NEGOCIO.md) se contradicen, manda la regla.

## Roles

| Persona                             | Rol en el código                              |
| ----------------------------------- | --------------------------------------------- |
| Administración del taller           | `ADMIN`                                       |
| Recepción (mostrador)               | `RECEPCION`                                   |
| Mecánico                            | `MECANICO`                                    |
| Cliente, con cuenta o con un enlace | `CLIENTE`, o sin sesión                       |
| Administración de la plataforma     | `SUPERADMIN`; en el panel, `ADMIN_PLATAFORMA` |

Un `SUPERADMIN` que entra a un taller actúa como `ADMIN` (soporte) y queda auditado. Los roles
del personal viven en `membresia`, uno por taller.

## Índice por persona

Administración del taller

- [Ingreso y personal](identidad.md): HU-IDE-03 a 06
- [Configuración del taller](configuracion.md): todas
- [Clientes y vehículos](clientes.md): HU-CLI-05 y 06
- [Inventario y compras](inventario.md): todas
- [Caja y reportes](caja-y-reportes.md): todas
- [Suscripción](suscripcion.md): todas
- [Avisos](notificaciones.md): HU-NOT-02 y 03

Recepción

- [Clientes y vehículos](clientes.md): HU-CLI-01 a 04
- [Agenda](agenda.md): HU-AGE-04 y 05
- [Órdenes](ordenes.md): HU-ORD-01, 03 y 05
- [Cotizaciones y repuestos](propuestas-y-cotizaciones.md): HU-COT-01, HU-PRO-03 y 04
- [Cobro y entrega](cobro-y-entrega.md): HU-ENT-01, 02 y 05
- [Inventario y compras](inventario.md): HU-INV-03 a 05
- [Caja y reportes](caja-y-reportes.md): HU-CAJ-01

Mecánico

- [Órdenes](ordenes.md): HU-ORD-02, 03 y 06
- [Cotizaciones y repuestos](propuestas-y-cotizaciones.md): HU-PRO-01
- [Cobro y entrega](cobro-y-entrega.md): HU-ENT-05
- [Catálogos y fichas](catalogos.md): todas
- [Caja y reportes](caja-y-reportes.md): HU-COM-01

Cliente

- [Ingreso](identidad.md): HU-IDE-01 y 02
- [Agenda](agenda.md): HU-AGE-01 a 03 y 06
- [Clientes y vehículos](clientes.md): HU-CLI-07
- [Cotizaciones y repuestos](propuestas-y-cotizaciones.md): HU-COT-02 y HU-PRO-02
- [Cobro y entrega](cobro-y-entrega.md): HU-ENT-03 y 04
- [Avisos](notificaciones.md): HU-NOT-01 y HU-MAN-01
- [Bot de Telegram](bot.md): todas

Administración de la plataforma

- [Plataforma](plataforma.md): HU-PLA-02 a 06

Visitante o dueño de un taller nuevo

- [Plataforma](plataforma.md): HU-PLA-01 y 07
