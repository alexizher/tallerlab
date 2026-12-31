# Casos manuales de referencia

Resueltos sobre el taller de demostración recién creado (`make limpiar`, `make todo`, `make demo`). El
taller abre todos los días de 06:00 a 22:00 y tiene dos bahías.

## Reservas (seguimiento 1)

| Código | Regla | Caso                             | Pasos y datos                                                       | Resultado esperado                                |
| ------ | ----- | -------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------- |
| CP-01  | RN-01 | Primer y último cupo             | Mañana, Revisión general (60 min)                                   | Primero 06:00, último 21:00                       |
| CP-02  | RN-01 | Último cupo de un servicio corto | Mañana, Cambio de aceite (30 min)                                   | Último 21:30                                      |
| CP-03  | RN-01 | Anticipación                     | Hoy, como cliente                                                   | El primer cupo empieza dentro de 60 minutos o más |
| CP-04  | RN-01 | Día cerrado                      | Recepción cierra una fecha en Días cerrados. El cliente la consulta | La fecha no ofrece cupos                          |
| CP-05  | RN-02 | Segunda bahía                    | Dos reservas a la misma hora, con motos distintas                   | Las dos se aceptan                                |
| CP-06  | RN-02 | Sin bahías                       | Una tercera reserva a esa hora                                      | El cupo ya no aparece                             |
| CP-07  | RN-02 | Citas seguidas                   | Con las dos bahías ocupadas de 10:00 a 11:00, buscar 11:00          | El cupo de las 11:00 aparece                      |
| CP-08  | RN-03 | Cancelar a tiempo                | Cliente cancela una reserva de mañana                               | Queda cancelada y el cupo se libera               |
| CP-09  | RN-03 | Cancelar tarde                   | Cliente cancela una reserva que empieza en 90 minutos               | Se rechaza y la reserva sigue activa              |
| CP-10  | RN-03 | El personal cancela tarde        | Recepción cancela la reserva de CP-09                               | Se acepta                                         |

Para RN-03 los límites son 119, 120 y 121 minutos: no, sí y sí. A mano el instante exacto casi no se
puede repetir. Es un buen ejemplo de caso que conviene automatizar.

## Acceso y placa (seguimiento 1)

| Código | Regla | Caso                   | Pasos y datos                                      | Resultado esperado                        |
| ------ | ----- | ---------------------- | -------------------------------------------------- | ----------------------------------------- |
| CP-11  | RN-04 | Código correcto        | `marcela@correo.example`, código de la bandeja     | Entra a Mi vehículo                       |
| CP-12  | RN-04 | Código usado           | Repetir el código de CP-11 en otra ventana privada | Se rechaza                                |
| CP-13  | RN-04 | Código vencido         | Esperar 10 minutos                                 | Se rechaza y permite pedir otro           |
| CP-14  | RN-05 | Bloqueo                | Cinco códigos errados y luego el correcto          | El correcto se rechaza                    |
| CP-15  | RN-06 | Placas válidas de moto | `ABC12D`, `abc-12d`, `ABC 12`                      | Se aceptan. Las dos primeras son la misma |
| CP-16  | RN-06 | Placas inválidas       | `AB123`, `ABCD12`, `ABC1234`, vacía                | Se rechazan con el formato esperado       |

## Ciclo de la orden (seguimiento 2)

| Código | Regla | Caso                        | Pasos y datos                                      | Resultado esperado                       |
| ------ | ----- | --------------------------- | -------------------------------------------------- | ---------------------------------------- |
| CP-17  | RN-07 | Recepción sin firma         | Recibir `KLM42F` sin firmar                        | No deja recibir                          |
| CP-18  | RN-07 | Daño sin foto               | Marcar daño en Llantas y no adjuntar foto          | No deja recibir y lo explica             |
| CP-19  | RN-07 | Kilometraje menor           | `KLM42F` con 23.399 km                             | Se rechaza                               |
| CP-20  | RN-07 | Kilometraje igual           | `KLM42F` con 23.400 km, firma y revisión           | La orden queda RECIBIDA                  |
| CP-21  | RN-08 | Cancelar en diagnóstico     | Empezar diagnóstico y cancelar                     | La orden queda CANCELADA                 |
| CP-22  | RN-08 | Cancelar en reparación      | Orden en reparación                                | La opción de cancelar no aparece         |
| CP-23  | RN-09 | Existencias exactas         | Proponer un Kit de arrastre (hay 1) y aprobar      | Vuelve a EN_REPARACION                   |
| CP-24  | RN-09 | Sin existencias             | Proponer una Bujía CR7 (hay 0) y aprobar           | Pasa a ESPERANDO_REPUESTO                |
| CP-25  | RN-09 | Rechazo                     | Proponer Pastillas de freno y rechazar             | No suma al total. Vuelve a EN_REPARACION |
| CP-26  | RN-09 | Decidir dos veces           | Abrir el enlace en dos pestañas y aprobar en ambas | La segunda no cambia nada                |
| CP-27  | RN-10 | Anticipo mayor que el total | Total 90.000, anticipo 100.000                     | Saldo 0, a favor 10.000                  |
| CP-28  | RN-10 | Devolver de más             | En CP-27, devolver 10.001                          | Se rechaza                               |
| CP-29  | RN-11 | Bre-B sin comprobante       | Registrar el pago sin comprobante del cliente      | Se rechaza                               |
| CP-30  | RN-11 | Entrega sin pagar           | Orden en LISTA_PARA_ENTREGA                        | No deja entregar                         |

## Regresión (seguimiento 5)

Una selección razonable cubre CP-03, CP-07, CP-09, CP-11, CP-14, CP-20, CP-23, CP-27, CP-29 y estos:

| Código | Regla | Caso                     | Pasos y datos                                                                 | Resultado esperado                                                         |
| ------ | ----- | ------------------------ | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| CP-31  | RN-12 | Caja con egreso          | Base 100.000, egreso 20.000, contar 80.000                                    | Cierra sin pedir nota                                                      |
| CP-32  | RN-12 | Caja con faltante        | Reabrir y contar 79.000                                                       | Pide una nota                                                              |
| CP-33  | RN-13 | Calificación baja        | Calificar 3 una orden entregada                                               | Se guarda y administración recibe un aviso                                 |
| CP-34  | RN-17 | Pago aprobado            | Taller nuevo, tarjeta 4242 4242 4242 4242                                     | El pago queda aprobado con fecha de cobertura                              |
| CP-35  | RN-17 | Pago rechazado           | Taller nuevo, tarjeta 4000 0000 0000 0002                                     | Informa el rechazo y pide esperar 10 minutos                               |
| CP-36  | RN-19 | Portada                  | Abrir http://localhost:3001                                                   | "Probar 14 días gratis"                                                    |
| CP-37  | RN-20 | Costos ocultos           | Entrar como mecánico y abrir Inventario                                       | No muestra costos                                                          |
| CP-38  | RN-22 | Documento con letras     | Pagar con cédula ABC123                                                       | Avisa que solo lleva números y no hay cobro en http://localhost:4010/pagos |
| CP-39  | RN-22 | Reintento inmediato      | Después de CP-35, pagar con 4242 4242 4242 4242                               | Pide esperar y no aparece otro cobro                                       |
| CP-40  | RN-23 | Quitarse el acceso       | En el panel de plataforma, Usuarios, buscar la cuenta propia                  | No ofrece quitarle el acceso                                               |
| CP-41  | RN-24 | Sin costo y sin plazo    | En un servicio, marcar que vuelve sin costo y dejar vacíos los km y el tiempo | Pide escribir en cuánto debe volver                                        |
| CP-42  | RN-26 | Foto después de entregar | Abrir una orden entregada y buscar las fotos de la pieza                      | Se ven y no se pueden cambiar                                              |
| CP-43  | RN-27 | Código repetido          | Agregar a un repuesto un código que ya tiene otro                             | Se rechaza                                                                 |
| CP-44  | RN-28 | Paso omitido             | Taller nuevo: omitir Horario, después guardar un horario con una bahía activa | El paso sale como hecho                                                    |
