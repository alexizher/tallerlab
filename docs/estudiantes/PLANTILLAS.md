# Plantillas

## Caso de prueba

| Campo              | Ejemplo                                                              |
| ------------------ | -------------------------------------------------------------------- |
| Código             | CP-012                                                               |
| Regla              | RN-03                                                                |
| Título             | El cliente no cancela con menos de 2 horas                           |
| Técnica            | Valor límite                                                         |
| Prioridad          | Alta                                                                 |
| Precondición       | Marcela tiene una reserva activa que empieza en 119 minutos          |
| Pasos              | 1. Entrar como Marcela. 2. Abrir Mi vehículo. 3. Cancelar la reserva |
| Datos              | `marcela@correo.example`, moto `KLM42F`                              |
| Resultado esperado | La aplicación explica que ya pasó el plazo. La reserva sigue activa  |
| Resultado obtenido |                                                                      |
| Estado             | Pasa, Falla o Bloqueado                                              |
| Evidencia          |                                                                      |

## Reporte de defecto

| Campo      | Qué escribir                                        |
| ---------- | --------------------------------------------------- |
| Código     | DEF-001                                             |
| Título     | Qué falla y en qué condición, en una frase          |
| Regla      | Código RN que se incumple                           |
| Severidad  | Crítica, alta, media o baja, según el daño          |
| Prioridad  | Alta, media o baja, según la urgencia de corregirlo |
| Ambiente   | Commit, navegador y tamaño de pantalla              |
| Pasos      | Los mínimos para repetirlo, con datos               |
| Esperado   | Lo que dice la regla                                |
| Obtenido   | Lo que hizo la aplicación                           |
| Frecuencia | Cuántas veces de cuántos intentos                   |
| Evidencia  | Captura, traza o registro                           |

## Matriz de trazabilidad

| Regla | Caso o prueba                   | Tipo     | Resultado | Defecto |
| ----- | ------------------------------- | -------- | --------- | ------- |
| RN-02 | `cupos.spec.ts`: citas seguidas | Unitaria | Pasa      |         |
| RN-07 | CP-021                          | Manual   | Falla     | DEF-003 |

Una regla sin fila es una regla sin probar. Déjala escrita con la razón.

## Sesión exploratoria

- **Misión:** qué se explora y qué riesgo se busca.
- **Duración y persona a cargo.**
- **Recorrido:** qué se hizo, con la hora.
- **Hallazgos:** defectos, dudas e ideas para casos nuevos.
- **Sin revisar:** lo que quedó por fuera.

## Informe de cobertura

| Carpeta o archivo           | Líneas antes | Líneas después | Ramas antes | Ramas después |
| --------------------------- | ------------ | -------------- | ----------- | ------------- |
| `src/modules/agenda/domain` |              |                |             |               |

Acompaña la tabla con las ramas que quedan sin cubrir y el riesgo de cada una.
