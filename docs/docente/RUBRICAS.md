# Rúbricas

Propuesta sobre 100 puntos por actividad. Los niveles dan el 100 %, el 60 % o el 20 % del criterio.

## Entregas

| Criterio                | Puntos | Completo                                       | Parcial                      | Bajo                          |
| ----------------------- | ------ | ---------------------------------------------- | ---------------------------- | ----------------------------- |
| Reglas cubiertas        | 30     | Las del alcance, con casos válidos e inválidos | Faltan hasta un tercio       | Falta más de un tercio        |
| Límites y negativos     | 20     | Valor exacto y vecinos donde aplica            | Solo algunos límites         | Solo el camino feliz          |
| Detección de errores    | 20     | 80 % o más de los defectos que aplican         | Entre 50 % y 79 %            | Menos de 50 %                 |
| Estabilidad             | 15     | Pasa en repeticiones y en otro equipo          | Falla a veces                | Depende del orden o de pausas |
| Trazabilidad y reportes | 15     | Matriz completa y defectos reproducibles       | Matriz o reportes con vacíos | No permite repetir lo hecho   |

La detección se mide con `make evaluar` en las entregas 1 y 2. De los doce defectos, once son del back.
Para el front solo aplica D11, así que en la entrega 2 conviene agregar errores propios. En la entrega 3
siembra D05, D06 y D08 en el ambiente y corre los recorridos del grupo: deben fallar.

## Seguimientos manuales (1, 2 y 5)

| Criterio              | Puntos | Completo                                         | Parcial                       |
| --------------------- | ------ | ------------------------------------------------ | ----------------------------- |
| Técnicas de diseño    | 30     | Clases, límites y transiciones bien aplicadas    | Se nombran pero no se derivan |
| Calidad de los casos  | 25     | Otra persona los ejecuta sin preguntar           | Faltan datos o precondiciones |
| Ejecución y evidencia | 20     | Resultado y evidencia de cada falla              | Evidencia incompleta          |
| Reportes de defecto   | 25     | Reproducibles, con regla y severidad justificada | Reproducibles con ayuda       |

En el seguimiento 1 no hay ejecución ni reportes: reparte esos puntos entre los dos primeros criterios.

## Seguimientos de cobertura (3 y 4)

| Criterio                | Puntos | Completo                                            | Parcial                    |
| ----------------------- | ------ | --------------------------------------------------- | -------------------------- |
| Medición                | 20     | Antes y después, con el comando usado               | Solo un valor              |
| Análisis de ramas       | 30     | Explica cada rama sin cubrir y su riesgo            | Las lista sin explicar     |
| Pruebas nuevas          | 30     | Comprueban resultados y suben ramas                 | Suben líneas sin comprobar |
| Límites de la cobertura | 20     | Ejemplo propio de cobertura que no detecta un error | Lo explica sin ejemplo     |
