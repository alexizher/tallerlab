# Caja, comisiones y reportes

## HU-CAJ-01: Abrir y cerrar la caja del día

Como recepción quiero abrir la caja, anotar egresos y cerrarla para cuadrar la plata.

- Dada una fecha sin caja, cuando la abro con base, entonces queda abierta.
- Dada una fecha ya abierta, cuando la abro otra vez, entonces se rechaza.
- Dada una fecha futura, cuando la abro, entonces se rechaza. Sin prueba.
- Dada una caja abierta, cuando registro un egreso, entonces cuenta; en una cerrada se rechaza.
- Dado el cierre, cuando digo lo contado, entonces se concilia con anticipos, pagos, devoluciones y egresos por día de Bogotá.
- Dada una caja cerrada, cuando la administración la reabre con motivo, entonces queda auditado; recepción no puede.
- Dado un rango sin cajas, cuando lo consulto, entonces dice "No hay cajas registradas en este rango". Sin prueba.
- Dado un plan sin `CAJA_COMPLETA`, cuando entro, entonces responde 403 `PLAN_SIN_FUNCION`. Sin prueba.

Dónde está: `apps/web/src/app/(taller)/taller/caja/page.tsx`; `GET /ingresos/caja`,
`POST /ingresos/caja`, `POST /ingresos/caja/:id/egresos`, `POST /ingresos/caja/:id/cerrar`,
`POST /ingresos/caja/:id/reabrir`; `apps/api/test/caja-diaria.int-spec.ts`,
`apps/e2e/tests/caja.spec.ts`.

## HU-REP-01: Ver los ingresos

Como administración quiero un reporte por rango para saber cuánto se cobró.

- Dado un rango, cuando consulto, entonces un anticipo cuenta el día que entró y la venta en el mes del cierre.
- Dado un plan sin caja completa, cuando consulto, entonces veo el resumen sin el detalle de movimientos.
- Dado que descargo, cuando pido CSV, entonces trae el mismo reporte.
- Dado que no soy `ADMIN` o el rango es inválido, cuando consulto, entonces se rechaza.

Dónde está: `apps/web/src/app/(taller)/taller/ingresos/page.tsx`; `GET /ingresos`,
`GET /ingresos/csv`; `apps/api/test/ingresos.int-spec.ts`, `apps/api/test/limites-plan.int-spec.ts`.

## HU-REP-02: Ver calificaciones y tiempos

Como administración quiero promedios y comentarios para mejorar el servicio.

- Dado un rango con respuestas, cuando consulto, entonces hay promedio general, por mecánico y comentarios, solo de mi taller.
- Dado un rango sin respuestas, cuando consulto, entonces el promedio es vacío y dice que nadie calificó.
- Dado el historial de estados, cuando abro tiempos, entonces veo horas promedio por etapa y mecánico.
- Dado menos de 5 órdenes en una etapa, cuando se calcula, entonces no marca demoras ni sugiere fecha.
- Dada una orden, cuando mostrador la abre, entonces ve una entrega sugerida; el mecánico no.
- Dado que no soy `ADMIN`, cuando abro calificaciones o el reporte de tiempos, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/calificaciones/page.tsx`,
`apps/web/src/app/(taller)/taller/tiempos/page.tsx`; `GET /calificaciones`, `GET /tiempos`,
`GET /tiempos/ordenes/:id/entrega`; `apps/api/test/encuesta.int-spec.ts`,
`apps/api/test/tiempos.int-spec.ts`.

## HU-COM-01: Consultar y liquidar comisiones

Como administración quiero fijar tarifas y liquidar; como mecánico, ver lo mío.

- Dado un mecánico, cuando consulta el mes, entonces solo ve sus comisiones.
- Dada una tarifa por porcentaje (hasta 100) o fija, cuando la guarda la administración, entonces rige para el cálculo.
- Dado un mes ya liquidado, cuando lo liquido otra vez, entonces se rechaza.
- Dado un mes en curso, cuando lo liquido, entonces se rechaza. Sin prueba.
- Dado un mes liquidado, cuando cambian datos, entonces la liquidación queda congelada.
- Dada la devolución de un excedente o del anticipo de una orden cancelada, cuando se calcula, entonces no le descuenta al mecánico.
- Dado un mes sin movimientos, cuando lo consulto, entonces dice "No hay movimientos en este mes". Sin prueba.
- Dada una orden cerrada, cuando recepción asigna el mecánico de una línea de mano de obra, entonces se rechaza.

Dónde está: `apps/web/src/app/(taller)/taller/comisiones/page.tsx`; `GET /comisiones`,
`GET /comisiones/csv`, `POST /comisiones/liquidar`, `PUT /comisiones/tarifas/:mecanicoId`,
`PUT /comisiones/ordenes/:ordenId/lineas/:lineaId`; `apps/api/test/comisiones.int-spec.ts`.
