# Documentación de TallerLab

TallerLab es un sistema para talleres de motos y carros, preparado para la materia Pruebas de
software. Cubre el trabajo completo de un taller: el cliente reserva, el mecánico propone repuestos,
el cliente los aprueba, el taller cobra, entrega y cuadra la caja.

Corre completo en un equipo y no pide cuentas ni llaves. Los datos, las marcas y las medidas son
inventados. Los servicios externos son un [emulador](EMULADORES.md) local.

## Orden de lectura

| Paso | Documento                                        | Qué responde                                       |
| ---- | ------------------------------------------------ | -------------------------------------------------- |
| 1    | [README](../README.md)                           | Cómo se levanta y con qué usuarios se entra        |
| 2    | [Reglas de negocio](REGLAS-DE-NEGOCIO.md)        | Lo que el sistema debe hacer: 28 reglas con código |
| 3    | [Historias de usuario](historias/README.md)      | Qué hace cada persona, con criterios de aceptación |
| 4    | [Arquitectura](ARQUITECTURA.md)                  | Módulos, capas, aislamiento entre talleres         |
| 5    | [Flujos](diagramas/flujos.md)                    | Estados de una orden, reserva, cotización y pago   |
| 6    | [Modelo de datos](diagramas/modelo-de-datos.md)  | Tablas y relaciones, por área                      |
| 7    | [Guía de pruebas](PRUEBAS.md)                    | Suites, herramientas y cómo escribir una prueba    |
| 8    | [Entregas y seguimientos](estudiantes/README.md) | Enunciados del curso y plantillas                  |

De consulta: [rutas de la API](API.md), [emuladores](EMULADORES.md) y [fichas técnicas](FICHAS.md).

## Qué permite practicar

| Tema de la materia             | Dónde se practica                                                            |
| ------------------------------ | ---------------------------------------------------------------------------- |
| Valores límite y equivalencias | RN-01 a RN-06: anticipación, vencimiento de un código, formato de placa      |
| Tablas de decisión             | RN-17: estado del taller según pagos, prueba y suspensión                    |
| Transición de estados          | RN-08 y el [diagrama de una orden](diagramas/flujos.md#estados-de-una-orden) |
| Pruebas unitarias              | Carpetas `domain` de la API, sin base de datos ni red                        |
| Pruebas de integración         | API con PostgreSQL real: permisos, concurrencia y aislamiento entre talleres |
| Pruebas de punta a punta       | Recorridos en navegador con Playwright                                       |
| Fallas de terceros             | El emulador responde errores, demoras y pagos rechazados cuando se le pide   |
| Cobertura                      | Reportes de la API y del front                                               |
| Pruebas manuales               | Diseño de casos, ejecución y reporte de defectos, con plantillas             |

## Tecnología

NestJS y Prisma sobre PostgreSQL en la API, Next.js en el front, Zod para los contratos, Vitest y
Supertest para las pruebas y Playwright para los recorridos. Se levanta con Podman o Docker.

## Preguntas para validar el material

1. ¿El alcance de las tres entregas cabe en el semestre y en el tamaño de los grupos?
2. ¿Las herramientas coinciden con las del curso, o hace falta un ejemplo en otra?
3. ¿Los equipos de la sala cumplen los requisitos: 6 GB libres y Podman o Docker?
4. ¿Falta algún tema del programa, como pruebas de rendimiento o de seguridad?
5. ¿Los mínimos de cobertura de los enunciados son los que se van a exigir?
