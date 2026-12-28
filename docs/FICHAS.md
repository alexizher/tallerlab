# Fichas técnicas

El taller consulta aceite, llantas, kit de arrastre, torques y mantenimiento por modelo. Las fichas
están en `apps/api/src/modules/catalogos/fichas/modelos.ts`.

Las marcas, los modelos y las medidas son inventados. No sirven para reparar un vehículo.

La API valida las fichas con el contrato `fichaTecnica` al arrancar. Algunas vienen sin kit de
arrastre a propósito: permiten probar que el taller complete el dato desde la pantalla.

Para agregar un modelo, añade un elemento a `MODELOS_FICTICIOS` y corre `make pruebas-unitarias`.
