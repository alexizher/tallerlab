# Resultado esperado

Lo que tiene la versión completa y sirve de referencia para comparar.

## Cifras

| Medida                               | Valor                                                  |
| ------------------------------------ | ------------------------------------------------------ |
| Pruebas de la API                    | 1.198: 564 unitarias y 634 de integración              |
| Pruebas de contratos                 | 94                                                     |
| Pruebas del front                    | 152                                                    |
| Pruebas de los emuladores            | 14                                                     |
| Recorridos de Playwright             | 61                                                     |
| Cobertura de la API                  | 94,8 % de líneas, 83,9 % de ramas, 94,6 % de funciones |
| Cobertura de `apps/web/src/lib`      | 55,3 % de líneas, 67,3 % de ramas, 48,1 % de funciones |
| Defectos detectados (`make evaluar`) | 12 de 12                                               |

La cobertura del front es más baja porque buena parte de esa carpeta usa funciones del navegador, que
recorre Playwright y no cuenta en esta medida. Da material para el seguimiento 4.

Cobertura de las carpetas de reglas de la API, con unitarias e integración:

| Carpeta                 | Líneas | Ramas  |
| ----------------------- | ------ | ------ |
| `agenda/domain`         | 100 %  | 97,1 % |
| `catalogos/domain`      | 100 %  | 87,9 % |
| `clientes/domain`       | 97,2 % | 95,1 % |
| `ingresos/domain`       | 100 %  | 93,1 % |
| `notificaciones/domain` | 99,1 % | 95 %   |
| `ordenes/domain`        | 98,2 % | 94,3 % |
| `plataforma/domain`     | 100 %  | 86 %   |
| `shared/domain`         | 100 %  | 95,6 % |

Las de `cobros`, `identidad`, `inventario` y `mantenimiento` no aparecen porque el reporte omite las
que están al 100 %. Solo con unitarias, `agenda/domain` queda en 92,5 % de líneas y 85,3 % de ramas.

## Pruebas de referencia por regla

Rutas de las unitarias desde `apps/api/src/modules`; las de integración, desde `apps/api/test`.

| Regla | Unitarias                                                         | Integración o recorrido                                                                                                              |
| ----- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| RN-01 | `agenda/domain/agenda.spec.ts`                                    | `agenda.int-spec.ts`, e2e `cliente.spec.ts`                                                                                          |
| RN-02 | `agenda/domain/agenda.spec.ts`                                    | `agenda.int-spec.ts`                                                                                                                 |
| RN-03 | `agenda/domain/agenda.spec.ts`                                    | `agenda.int-spec.ts`, e2e `cliente.spec.ts`                                                                                          |
| RN-04 | `identidad/domain/identidad.spec.ts`                              | `identidad.int-spec.ts`, e2e `acceso-correo.spec.ts`                                                                                 |
| RN-05 | `identidad/domain/identidad.spec.ts`                              | `identidad.int-spec.ts`                                                                                                              |
| RN-06 | `clientes/domain/clientes.spec.ts`, contratos `vehiculos.spec.ts` | `clientes.int-spec.ts`, `vehiculos-carros.int-spec.ts`                                                                               |
| RN-07 | Contratos `ordenes.spec.ts`                                       | `recepcion.int-spec.ts`, e2e `taller.spec.ts`                                                                                        |
| RN-08 | `ordenes/domain/estados-orden.spec.ts`                            | `estados-orden.int-spec.ts`, e2e `taller.spec.ts`                                                                                    |
| RN-09 | `ordenes/domain/propuesta.spec.ts`                                | `propuestas.int-spec.ts`, `anticipo-propuesta.int-spec.ts`                                                                           |
| RN-10 | `ordenes/domain/saldo.spec.ts`                                    | `devolucion.int-spec.ts`                                                                                                             |
| RN-11 | `ordenes/application/consultar-recibo.spec.ts`                    | `cierre.int-spec.ts`, e2e `taller.spec.ts`                                                                                           |
| RN-12 | `ingresos/domain/conciliacion.spec.ts`                            | `caja-diaria.int-spec.ts`, e2e `caja.spec.ts`                                                                                        |
| RN-13 | `ordenes/domain/encuesta.spec.ts`                                 | `encuesta.int-spec.ts`, e2e `calificar.spec.ts`                                                                                      |
| RN-14 | `mantenimiento/domain/predictivo.spec.ts`                         | `mantenimiento.int-spec.ts`                                                                                                          |
| RN-15 | `mantenimiento/domain/predictivo.spec.ts`                         | `mantenimiento.int-spec.ts`                                                                                                          |
| RN-16 | `apps/api/src/shared/domain/plan.spec.ts`                         | `limites-plan.int-spec.ts`                                                                                                           |
| RN-17 | `apps/api/src/shared/domain/estado-taller.spec.ts`                | `solo-lectura.int-spec.ts`, e2e `suscripcion.spec.ts`                                                                                |
| RN-18 | `cobros/domain/reglas-cobro.spec.ts`                              | `renovacion-suscripcion.int-spec.ts`                                                                                                 |
| RN-19 | `apps/web/src/lib/contenido-landing.spec.ts`                      | e2e `landing.spec.ts`                                                                                                                |
| RN-20 | `apps/web/src/lib/proxy-api.spec.ts`                              | `aislamiento-repositorios.int-spec.ts`, `permisos-mecanico.int-spec.ts`, `enlace-moto-vence.int-spec.ts`, e2e `multi-taller.spec.ts` |

## Por entrega

**Entrega 1.** Las pruebas de `apps/api` y `packages/contracts`. No se espera que un grupo llegue a esa
cantidad: con el alcance del enunciado, entre 60 y 120 casos bien escogidos bastan.

**Entrega 2.** Las de `apps/web/src` y cinco recorridos de pantalla en `apps/e2e/tests`: `landing`,
`controles-escritorio`, `instalar-perfil`, `sesion-estable` y `comprobante-previa`. `sesion-estable` es el
mejor ejemplo de pantalla probada con respuestas interceptadas.

**Entrega 3.** El resto de `apps/e2e/tests`:

| Flujo del enunciado        | Referencia                                                                |
| -------------------------- | ------------------------------------------------------------------------- |
| De la reserva a la entrega | `taller.spec.ts`, primera prueba                                          |
| Cliente nuevo              | `cliente.spec.ts`. El código leído de la bandeja, en `emuladores.spec.ts` |
| Caja del día               | `caja.spec.ts`                                                            |
| Suscripción                | `emuladores.spec.ts`: tarjeta rechazada, aprobada y pago pendiente        |
| Dos talleres               | `multi-taller.spec.ts`                                                    |
| Falla provocada            | `emuladores.spec.ts`: el correo responde 500 y el cliente reintenta       |

`multi-taller.spec.ts` queda en la copia de los estudiantes como muestra. Si prefieres que ese flujo
sea evaluable, cámbiala en la lista `EJEMPLOS`.
