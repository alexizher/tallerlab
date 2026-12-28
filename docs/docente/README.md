# Guía del docente

Este repositorio es la versión completa. De aquí salen la copia que reciben los estudiantes, el
resultado esperado de cada actividad y los errores para evaluar si sus pruebas sirven.

No lo compartas con los estudiantes antes de cerrar el curso: tiene las respuestas. La copia que genera
`make version-estudiantes` no incluye esta carpeta, las herramientas ni el historial de Git.

| Documento                                   | Contenido                                     |
| ------------------------------------------- | --------------------------------------------- |
| [Resultado esperado](RESULTADO-ESPERADO.md) | Pruebas de referencia por regla y por entrega |
| [Casos manuales](CASOS-MANUALES.md)         | Casos resueltos para los seguimientos         |
| [Defectos](DEFECTOS.md)                     | Los doce errores que se pueden sembrar        |
| [Rúbricas](RUBRICAS.md)                     | Propuesta de calificación                     |

## Preparar el curso

Necesitas Node 24 y pnpm 11 en tu equipo (`corepack enable`), además de Podman o Docker.

1. Levanta el sistema con el [README](../../README.md) y recorre una orden completa.
2. Ajusta los [enunciados](../estudiantes/README.md): alcance, fechas y mínimos de cobertura.
3. Genera la copia de los estudiantes y crea con ella un repositorio nuevo.

## Generar la versión con faltantes

```sh
make version-estudiantes DESTINO=../tallerlab-estudiantes
cd ../tallerlab-estudiantes
git init -b main && git add -A && git commit -m "chore: versión inicial"
```

El comando toma los archivos versionados y retira las pruebas que el grupo debe escribir. Deja cinco
de muestra, una por suite. También quita el mínimo de cobertura de la API, que sin pruebas fallaría.

| Opción             | Efecto                                                                        |
| ------------------ | ----------------------------------------------------------------------------- |
| `ENTREGA=1`        | Retira solo las pruebas del back. Con `2`, las del front; con `3`, los flujos |
| `DEFECTOS=D05,D08` | Siembra esos errores en el código de la aplicación                            |
| `DEFECTOS=todos`   | Siembra los doce                                                              |

Tres formas de usarlo:

- **Un repositorio para el curso.** Sin `ENTREGA`: faltan las pruebas de las tres entregas.
- **Un repositorio por entrega.** Con `ENTREGA=2`, el grupo recibe resueltas las del back.
- **Un ambiente con errores para los seguimientos manuales.** Con `DEFECTOS`, el grupo tiene algo que
  encontrar. Escoge los que se ven en pantalla según la tabla de [defectos](DEFECTOS.md).

Los errores sembrados quedan a la vista en el código, sin marcas. Si los estudiantes no deben leerlo,
comparte solo el ambiente en funcionamiento.

## Comparar una entrega con la versión completa

### Con errores sembrados

```sh
cd ../entrega-grupo-1 && make instalar && cd -
make evaluar REPO=../entrega-grupo-1
```

Pone los doce errores uno por uno en la copia del grupo, corre sus pruebas unitarias y dice cuáles
detectaron. Al terminar deja cada archivo como estaba. En esta versión el resultado es 12 de 12.

- Las pruebas del grupo deben pasar antes de empezar. Si alguna falla, el comando lo dice y se detiene.
- El código de la aplicación debe ser el original en los puntos evaluados. Si el grupo recibió una
  copia con errores, copia sus pruebas sobre una sin ellos.
- `node herramientas/evaluar.mjs --repo <ruta> --defectos D01,D05` limita la lista.
- `--integracion` suma las pruebas con base de datos. Es más lento y requiere `make preparar-pruebas`.

La evaluación ejecuta código de los estudiantes en tu equipo. Hazla en una máquina virtual o con un
usuario sin acceso a tus archivos.

### Con la cobertura

Compara el reporte del grupo con los valores de [resultado esperado](RESULTADO-ESPERADO.md). Úsala junto
con la evaluación por errores: la cobertura muestra qué se ejecutó y los errores, qué se comprobó.

### Con las pruebas de referencia

```sh
git diff --no-index --stat apps/api/src ../entrega-grupo-1/apps/api/src
```

Muestra qué pruebas agregó el grupo y si tocó el código de la aplicación. Una prueba distinta a la de
referencia puede ser igual de buena. Lo que cuenta es la regla que comprueba.

## Calendario propuesto para 16 semanas

| Semana  | Actividad                                                            |
| ------- | -------------------------------------------------------------------- |
| 1 y 2   | Instalación, recorrido del sistema y lectura de reglas               |
| 3       | Seguimiento 1: diseño de casos                                       |
| 4 y 5   | Seguimiento 2: ejecución y reporte. Conviene un ambiente con errores |
| 6 y 7   | Entrega 1: back                                                      |
| 8       | Seguimiento 3: cobertura del back                                    |
| 9 a 11  | Entrega 2: front                                                     |
| 12      | Seguimiento 4: cobertura del front                                   |
| 13 y 14 | Entrega 3: flujos completos                                          |
| 15 y 16 | Seguimiento 5: regresión y cierre                                    |

## Cambiar el material

- **Reglas o código.** Si cambias una regla, actualiza `docs/REGLAS-DE-NEGOCIO.md` y su prueba.
- **Errores nuevos.** Agrégalos a `defectos.json`. `buscar` debe aparecer una sola vez en el archivo.
  Comprueba que la suite completa los detecta con `make evaluar`.
- **Pruebas de muestra.** La lista `EJEMPLOS` está en `herramientas/version-estudiantes.mjs`.
- **Rutas de la API.** `make listar-api` actualiza `docs/API.md`.
