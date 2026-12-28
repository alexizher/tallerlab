# Seguimientos

Los documentos usan las [plantillas](PLANTILLAS.md) y van en `docs/grupo/`.

## Seguimiento 1

**Diseño de casos manuales.** Reservas, acceso y placa: RN-01 a RN-06.

- Clases de equivalencia y valores límite para la anticipación (RN-01), el plazo para cancelar
  (RN-03), la vigencia del código (RN-04) y la placa (RN-06).
- Mínimo 15 casos con precondición, pasos, datos y resultado esperado.
- Al menos un tercio son casos negativos.

Entrega: `seguimiento-1.md`. En esta actividad los casos se diseñan; se ejecutan en la siguiente.

## Seguimiento 2

**Ejecución manual y reporte de defectos.** Los casos del seguimiento 1 más el ciclo de una orden:
RN-07 a RN-11.

- Tabla de transición de estados de RN-08 y al menos 10 casos derivados de ella.
- Ejecución con el resultado de cada caso y evidencia de los que fallan.
- Una sesión exploratoria de 45 minutos sobre recepción, con sus notas.
- Un reporte por defecto encontrado.

Entrega: `seguimiento-2.md`, con las evidencias en `docs/grupo/evidencias/`.

## Seguimiento 3

**Cobertura del back.** Parte de las pruebas de la entrega 1.

- Cobertura de `src/modules/agenda/domain` y `src/modules/ordenes/domain`, antes y después.
- Grafo de flujo de `CodigoOtp.intentar`, su complejidad ciclomática y los caminos independientes.
- Pruebas nuevas para las ramas sin cubrir. Si una no se puede cubrir, explica por qué.
- Un ejemplo propio de una prueba que sube la cobertura y no detecta un error.

Entrega: `seguimiento-3.md` y las pruebas nuevas.

## Seguimiento 4

**Cobertura del front.** Parte de las pruebas de la entrega 2.

- Cobertura de `apps/web/src/lib`, antes y después.
- Tabla de decisión del estado del taller (RN-17) y las pruebas que salen de ella.
- Tres archivos con poca cobertura, ordenados por riesgo, con la razón del orden.

Entrega: `seguimiento-4.md` y las pruebas nuevas.

## Seguimiento 5

**Regresión manual y cobertura final.**

- Selección de máximo 20 casos de regresión, con el criterio usado para escogerlos.
- Ejecución completa en celular y escritorio.
- Lista de lo que conviene seguir probando a mano y por qué.
- Cobertura final de la API y del front, comparada con la inicial.
- Prueba de las pruebas: introduce 5 errores en el código, uno por vez, y anota si la suite los
  detecta. Devuelve el código a su estado original.

Entrega: `seguimiento-5.md`, con una conclusión: ¿publicarías esta versión? Apóyala en tus resultados.
