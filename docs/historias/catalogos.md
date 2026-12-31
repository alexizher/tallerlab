# Catálogos de partes y fichas técnicas

Hay fichas de motos y de carros, con datos inventados. El cliente no entra a este módulo.

## HU-CAT-01: Consultar la ficha técnica

Como mecánico quiero ver la ficha del modelo para no buscar el manual.

- Dado un modelo con ficha, cuando lo abro en la orden o en Fichas, entonces veo sus datos y puedo buscar las de otros modelos.
- Dado un taller que solo atiende carros o motos, cuando busco, entonces salen las fichas de ese tipo; si atiende ambos, van en secciones aparte.
- Dado un modelo sin ficha, cuando lo abro, entonces dice "No hay ficha técnica de este modelo". Sin prueba.
- Dado un modelo escogido, cuando pido el plan, entonces dice las revisiones por kilometraje.
- Dado que soy cliente, cuando pido catálogos, entonces no se permite.

Dónde está: `apps/web/src/app/(taller)/taller/fichas/page.tsx`; `GET /catalogos/fichas`,
`GET /catalogos/fichas/moto`, `GET /catalogos/fichas/:id`; `apps/api/test/catalogos.int-spec.ts`,
`apps/api/test/vehiculos-carros.int-spec.ts`, `apps/e2e/tests/celular-taller.spec.ts`,
`apps/e2e/tests/carros.spec.ts`.

## HU-CAT-02: Corregir el kit de arrastre

Como mecánico quiero completar el kit de un modelo para que la próxima vez salga bien.

- Dado un kit del manual, cuando completo lo que falta, entonces no borro lo que traía.
- Dado que soy recepción, cuando corrijo, entonces no se permite (solo `ADMIN` y `MECANICO`). Sin prueba.
- Dado otro taller, cuando abre la ficha, entonces no ve mi corrección. Sin prueba.
- Dado un scooter de correa, cuando abro su ficha, entonces no se ofrece kit.
- Dada la ficha de un carro, cuando intento guardar un kit, entonces responde 404.

Dónde está: `apps/web/src/app/(taller)/taller/fichas/page.tsx`; `PUT /catalogos/fichas/:id/kit`;
`apps/api/test/catalogos.int-spec.ts`, `apps/e2e/tests/celular-taller.spec.ts`.

## HU-CAT-03: Buscar partes y proponer inventario

Como personal quiero buscar en el catálogo de partes para cotizar con el código correcto.

- Dada la marca del vehículo, cuando busco, entonces salen primero las de su modelo, agrupadas por sistema.
- Dado un código que coincide con el inventario, cuando veo la pieza, entonces se cruza con el repuesto del taller.
- Dada una marca sin catálogo, cuando busco, entonces dice que no hay catálogo de partes. Sin prueba.
- Dado el inventario, cuando la administración pide piezas de los modelos que atiende, entonces propone las que faltan.
- Dado que no soy `ADMIN`, cuando pido esa propuesta, entonces no se permite. Sin prueba.

Dónde está: `apps/web/src/app/(taller)/taller/ordenes/[id]/page.tsx`,
`apps/web/src/app/(taller)/taller/inventario/page.tsx`; `GET /catalogos`, `GET /catalogos/piezas`,
`GET /catalogos/:id/sistemas`, `GET /catalogos/fichas/taller/piezas`;
`apps/api/test/catalogos.int-spec.ts`, `apps/e2e/tests/autocompletar.spec.ts`.
