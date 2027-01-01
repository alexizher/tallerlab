# Inventario y compras

Todo el módulo exige la función `INVENTARIO` del plan: sin ella la API responde 403
`PLAN_SIN_FUNCION`.

## HU-INV-01: Consultar y crear repuestos

Como administración quiero tener el catálogo de repuestos para saber qué hay y a cuánto se vende.

- Dado un SKU o código repetido en el taller, cuando guardo, entonces se rechaza.
- Dado un código adicional, cuando busco por él, entonces aparece el repuesto; no puede ser de dos.
- Dado que soy mecánico, cuando consulto, entonces no veo el costo.
- Dado un taller sin repuestos, cuando abro el inventario, entonces dice "Todavía no hay repuestos". Sin prueba.
- Dada una búsqueda sin resultados, cuando busco, entonces dice que no hay repuestos con ese dato. Sin prueba.
- Dado un plan sin inventario, cuando entro, entonces responde 403.
- Dado que no soy `ADMIN`, cuando cambio códigos, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/inventario/page.tsx`; `GET /inventario/repuestos`,
`GET /inventario/repuestos/lista`, `POST /inventario/repuestos`,
`PATCH /inventario/repuestos/:id/vida`, `POST /inventario/repuestos/:id/codigos`,
`DELETE /inventario/repuestos/:id/codigos`; `apps/api/test/inventario.int-spec.ts`,
`apps/api/test/codigos-repuesto.int-spec.ts`, `apps/api/test/limites-plan.int-spec.ts`.

## HU-INV-02: Cargar el inventario desde un archivo

Como administración quiero subir un CSV para no crear los repuestos uno por uno.

- Dado un archivo, cuando simulo, entonces veo el resumen sin guardar.
- Dado que confirmo, cuando importo, entonces crea y luego ajusta al conteo.
- Dado un código repetido, cuando importo, entonces no guarda nada.
- Dado que no soy `ADMIN`, cuando cargo, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/inventario/page.tsx`; `POST /inventario/importar`;
`apps/api/test/inventario.int-spec.ts`.

## HU-INV-03: Mover existencias y ver el kardex

Como recepción quiero registrar entradas y ver movimientos para cuadrar el stock.

- Dada una entrada, cuando la registro, entonces recalcula el costo promedio y queda en el kardex.
- Dado un ajuste (solo `ADMIN`) con motivo, cuando lo hago, entonces queda auditado.
- Dado un movimiento que dejaría stock negativo, cuando lo guardo, entonces se rechaza.
- Dado un stock que cruza el mínimo, cuando pasa, entonces sale un evento de stock bajo.
- Dado que soy mecánico, cuando registro compras, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/inventario/page.tsx`;
`GET /inventario/repuestos/:id/kardex`, `POST /inventario/repuestos/:id/entradas`,
`POST /inventario/repuestos/:id/ajustes`; `apps/api/test/inventario.int-spec.ts`.

## HU-INV-04: Registrar compras a proveedores

Como recepción quiero guardar las facturas de compra para saber qué debo y qué entró.

- Dada una factura válida, cuando la registro, entonces mueve el stock con el costo de cada línea.
- Dado el mismo proveedor y número, cuando la repito, entonces se rechaza. Sin prueba.
- Dada una factura pendiente, cuando la marco pagada, entonces cambia de estado.
- Dado un adjunto que no existe, cuando lo abro, entonces responde 404. Sin prueba.
- Dado un filtro sin facturas, cuando lo aplico, entonces dice "No hay facturas con ese estado". Sin prueba.
- Dado que soy mecánico, cuando entro, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/inventario/compras/page.tsx`;
`POST /inventario/compras`, `GET /inventario/compras`, `PATCH /inventario/compras/:id/pago`,
`GET /inventario/proveedores`, `POST /inventario/proveedores`; `apps/e2e/tests/taller.spec.ts`,
`apps/api/test/inventario.int-spec.ts`.

## HU-INV-05: Preparar el pedido sugerido

Como recepción quiero saber qué pedir y a quién para reponer antes de quedarme sin piezas.

- Dado un repuesto bajo el mínimo, cuando abro el pedido sugerido, entonces aparece con su último proveedor.
- Dado uno sin proveedor de compra, cuando lo veo, entonces dice "Sin proveedor de compra registrado". Sin prueba.
- Dado el correo del proveedor, cuando lo guardo, entonces queda para el pedido. Sin prueba.

Dónde está: `apps/web/src/app/(taller)/taller/inventario/compras/page.tsx`;
`GET /inventario/compras/pedido-sugerido`, `PATCH /inventario/proveedores/:id/correo`;
`apps/api/test/inventario.int-spec.ts`, `apps/e2e/tests/taller.spec.ts`.
