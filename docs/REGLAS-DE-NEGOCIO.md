# Reglas de negocio

Lo que el sistema debe hacer. Cada regla tiene un código para citarla en los casos de prueba, los
reportes de defectos y los nombres de las pruebas. Si la aplicación se comporta distinto a lo que
dice aquí, es un defecto.

Las horas son de Colombia (UTC-5) y los valores, pesos colombianos.

## Reservas

### RN-01 Cupos del día

- Sin turnos fijos, los cupos arrancan cada 30 minutos desde la apertura.
- Un cupo existe si el servicio termina a la hora de cierre o antes.
- Si el taller definió turnos, los cupos son esas horas.
- Un día cerrado no tiene cupos.
- El cliente reserva con 60 minutos de anticipación o más. Con 60 exactos, se acepta.

Ejemplo: abre 08:00, cierra 10:00 y el servicio dura 60 minutos. Cupos: 08:00, 08:30 y 09:00.

### RN-02 Bahías

- Una bahía atiende un vehículo a la vez. Un cupo se ofrece si hay al menos una bahía libre.
- Dos citas seguidas no se cruzan: si una termina a las 11:00, la bahía recibe otra a las 11:00.

### RN-03 Cancelar o reprogramar

- El cliente puede hacerlo si faltan 120 minutos o más. Con 120 exactos, se acepta.
- El personal del taller puede hacerlo a cualquier hora.
- Solo cambia una reserva activa. Al reprogramar se borra la confirmación anterior.

## Acceso

### RN-04 Vigencia del código

El código de seis dígitos que llega al correo vale 10 minutos. En el instante exacto en que se
cumplen, ya no sirve. Tampoco sirve por segunda vez.

### RN-05 Intentos

Después de 5 intentos fallidos el código queda bloqueado, aunque el siguiente sea el correcto.

## Vehículos y recepción

### RN-06 Placa

| Tipo  | Formato                      | Ejemplos          |
| ----- | ---------------------------- | ----------------- |
| Moto  | 3 letras, 2 números, 1 letra | `ABC12D`, `ABC12` |
| Carro | 3 letras, 3 números          | `ABC123`          |

La letra final de la moto es opcional. Se ignoran mayúsculas, espacios y guiones: `abc-12d` equivale
a `ABC12D`.

### RN-07 Recibir el vehículo

- La recepción exige la firma del cliente.
- Cada punto de la revisión marcado con daño lleva al menos una foto.
- El kilometraje no puede ser menor que el último registrado.
- Debe haber una reserva, un paquete o una falla reportada.
- Reciben administración y recepción. El mecánico no.

## Órdenes

### RN-08 Estados

| Desde                | Acción                | Hacia                                      |
| -------------------- | --------------------- | ------------------------------------------ |
| RESERVADA            | Recibir               | RECIBIDA                                   |
| RECIBIDA             | Empezar diagnóstico   | EN_DIAGNOSTICO                             |
| EN_DIAGNOSTICO       | Iniciar reparación    | EN_REPARACION                              |
| EN_DIAGNOSTICO       | Proponer repuesto     | ESPERANDO_APROBACION                       |
| EN_REPARACION        | Proponer repuesto     | ESPERANDO_APROBACION                       |
| ESPERANDO_APROBACION | El cliente decide     | EN_REPARACION o ESPERANDO_REPUESTO (RN-09) |
| ESPERANDO_REPUESTO   | Iniciar reparación    | EN_REPARACION                              |
| EN_REPARACION        | Enviar a control      | CONTROL_CALIDAD                            |
| CONTROL_CALIDAD      | Devolver a reparación | EN_REPARACION                              |
| CONTROL_CALIDAD      | Finalizar             | LISTA_PARA_ENTREGA                         |
| LISTA_PARA_ENTREGA   | Registrar pago        | PAGADA                                     |
| PAGADA               | Entregar              | ENTREGADA                                  |

RESERVADA, RECIBIDA y EN_DIAGNOSTICO se pueden cancelar. Cualquier otra combinación se rechaza y la
orden conserva su estado. ENTREGADA y CANCELADA son finales.

### RN-09 Repuestos propuestos

- Una propuesta se decide una vez: aprobada o rechazada.
- Si exige pago anticipado, al aprobarla queda esperando el pago. Pasa a aprobada cuando el taller
  confirma un comprobante.
- Al aprobar, la orden sigue en reparación si hay existencias suficientes. Tener justo la cantidad
  pedida es suficiente. Si no alcanza, la orden espera el repuesto.
- La mano de obra no pide existencias.
- Una pieza que trae el cliente deja la orden esperando el repuesto hasta que mostrador la marca
  recibida. Si falta otra, la orden sigue esperando.
- Corregir una propuesta aprobada exige aprobarla otra vez si sube el total o cambia la descripción.

### RN-10 Saldo

- Pagado = abonos + anticipos - devoluciones.
- Saldo = total - pagado, sin bajar de cero.
- A favor = pagado - total, sin bajar de cero.
- No se devuelve más de lo que hay a favor.

| Total   | Anticipos | Devoluciones | Saldo  | A favor |
| ------- | --------- | ------------ | ------ | ------- |
| 100.000 | 30.000    | 0            | 70.000 | 0       |
| 100.000 | 120.000   | 0            | 0      | 20.000  |
| 100.000 | 120.000   | 20.000       | 0      | 0       |

### RN-11 Pago y entrega

- Un pago por Bre-B necesita el comprobante del cliente. Efectivo y tarjeta no.
- La referencia de la transferencia es opcional y solo va con Bre-B: de 4 a 40 letras, números o
  guiones.
- El cierre cobra solo el saldo. Si los anticipos cubren la orden, queda pagada sin otro cobro.
- Para entregar, la orden debe estar pagada y el cliente firma.
- La entrega descuenta del inventario. Si no alcanza, no entrega ni descuenta nada.

## Dinero e inventario del taller

### RN-12 Caja diaria

- Efectivo esperado = base + efectivo recibido - egresos.
- Los demás medios se comparan con lo recibido por cada uno.
- Si lo contado difiere de lo esperado en algún medio, el cierre exige una nota.

## Servicio al cliente

### RN-13 Calificación

- El cliente califica de 1 a 5, en enteros, una orden entregada. Lo hace una sola vez.
- El comentario es opcional.
- Una calificación de 3 o menos avisa a administración.

### RN-14 Mantenimiento

- Kilometraje estimado = último registrado + promedio diario x días transcurridos.
- Un repuesto vence por kilómetros o por tiempo, lo que llegue primero.
- Se avisa si faltan 15 días o menos, o si queda el 10 % o menos de la vida en kilómetros.
- El mismo aviso no se repite antes de 7 días.

### RN-15 Documentos

Hay aviso de vencimiento del SOAT y de la revisión técnico-mecánica a 30, 15 y 3 días. Si un día no
corrió la tarea, el siguiente lo alcanza. El día del vencimiento todavía se avisa; después, no.

## Plataforma y suscripción

### RN-16 Límites del plan

Cada plan fija cuántos usuarios activos y bahías puede tener el taller. Al llegar al tope no se crea
otro. Un límite vacío significa que no hay tope.

### RN-17 Estado del taller

Se evalúa en este orden y gana la primera condición que se cumpla:

1. Suspendido a mano: SUSPENDIDO.
2. Acceso fijado por la plataforma: el que se fijó.
3. Exento de cobro o con gratuidad vigente: ACTIVO.
4. Dentro del periodo de prueba: PRUEBA.
5. Con un periodo pagado vigente: ACTIVO.
6. En los demás casos: SOLO_LECTURA.

En el instante exacto en que vence la prueba o el periodo, ya no cuenta. En SOLO_LECTURA el taller
consulta sus datos, pero no crea ni cambia nada, con estas excepciones:

- Iniciar sesión y pagar la suscripción.
- Terminar una orden que ya estaba abierta: avanzarla, cobrarla, recibir su comprobante y entregarla.
- El enlace público del vehículo, con el que el cliente decide repuestos y paga.

Decidir una cotización o calificar desde un enlace sí queda bloqueado.

### RN-18 Reintentos de cobro

- La renovación se cobra tres días antes de que termine el periodo.
- Si el primer cobro falla, se repite 1 día después. Si falla el segundo, 3 días después.
- Al tercer fallo no hay más intentos y el pago queda en mora.
- Un cobro resuelto no cambia de resultado.
- La prueba y la gratuidad vigentes aplazan el cobro automático.
- Un pago manual rechazado no cuenta como intento de la renovación.
- Mientras haya un pago pendiente no se hace otro cobro.
- Una renovación tardía empieza el día del cobro: no cobra días que ya pasaron.

### RN-19 Portada

El botón principal invita a probar el producto con los días de prueba configurados: "Probar 14 días
gratis". Con un solo día, dice "Probar 1 día gratis".

### RN-20 Aislamiento y permisos

- Cada taller vive en su subdominio y no ve datos de otro, ni con un identificador ajeno.
- Una sesión iniciada en un taller no sirve en otro.
- El cliente ve sus propios vehículos y órdenes.
- El mecánico consulta el inventario sin ver costos y no ve el directorio de clientes.
- El enlace público de un vehículo vence a los 90 días. Generar uno nuevo anula el anterior.

### RN-21 Recordatorios de la suscripción

Los días se cuentan por fecha de Colombia. El día del cobro ya no se avisa.

- Con renovación automática, el aviso sale desde 3 días antes del cobro.
- Si la tarjeta estará vencida ese día, sale desde 7 días antes y reemplaza al anterior. La tarjeta
  sirve hasta el último día del mes impreso.
- Sin renovación automática, sale desde 3 días antes de que termine lo pagado. No sale si una prueba
  o una gratuidad más larga mantiene activo el taller.
- Cada aviso llega una sola vez por fecha, aunque la tarea se repita.

### RN-22 Pago con tarjeta

- El documento se guarda sin puntos ni espacios. El celular tiene 10 números y empieza por 3; el fijo
  es opcional y tiene entre 7 y 10.
- Antes de enviar la tarjeta, la pantalla comprueba que no haya otro pago en curso, que el valor no
  haya cambiado y que haya conexión con la pasarela.
- Después de un rechazo hay que esperar 10 minutos para volver a intentar, aunque sea con otra tarjeta.
- La API recibe la marca, los últimos cuatro números y el vencimiento de la tarjeta, no el número.

### RN-23 Acceso al panel de plataforma

- Un operador crea a otro con nombre y correo, y esa persona fija su contraseña con un enlace.
- Nadie se quita el acceso a sí mismo, ni se le puede quitar a la cuenta principal.
- Al retirar el acceso, la sesión de esa persona deja de servir de inmediato.

## Trabajo del taller

### RN-24 Regreso por un servicio

- Al hacer un servicio, el taller puede anotar en cuántos kilómetros o en cuánto tiempo vuelve el
  vehículo, y si esa visita va sin costo.
- "Sin costo" exige un plazo: kilómetros, tiempo o los dos.
- El regreso queda pendiente al entregar y sale en el recibo.
- Se cierra una sola vez: a mano, o cuando se entrega otra vez el mismo servicio.
- El cliente recibe un aviso una semana antes y otro el día que toca.

### RN-25 Tiempos y órdenes demoradas

- El promedio de una etapa sale de las órdenes del mismo taller que ya pasaron por ella.
- Una orden está demorada si lleva en su etapa más del doble del promedio. Con el doble exacto, no.
- Con menos de 5 órdenes en la etapa no se marca ninguna ni se sugiere fecha de entrega.
- Si la fecha que se iba a sugerir ya pasó, no se sugiere ninguna.
- El reporte es de administración. La entrega sugerida la ven administración y recepción.

### RN-26 Fotos al instalar

- Cada repuesto de la orden admite una foto de la pieza retirada y una de la nueva. Son opcionales.
- Las sube el mecánico de la orden o administración. Subir otra reemplaza la anterior.
- El dueño del vehículo las ve. Después de la entrega ya no cambian.

### RN-27 Códigos de un repuesto

- Un repuesto tiene un SKU y puede tener más códigos, por ejemplo los de barras de otras marcas.
- Un código no puede ser de dos repuestos del mismo taller. En talleres distintos sí se repite.
- Buscar por cualquiera de sus códigos encuentra el repuesto. Solo administración los cambia.

### RN-28 Primeros pasos

- Un taller nuevo ve seis pasos: recibir un vehículo, compartir un enlace, horario, servicios, datos de
  pago y equipo.
- Nadie los marca: cada uno se da por hecho con los datos del taller.
- El horario cuenta si abre al menos un día y hay una bahía activa.
- Un paso omitido que después se hace sale como hecho.

### RN-29 Ficha técnica de un carro

- Se busca por marca, nombre del modelo, año, cilindraje y motor. Los años y cilindrajes extremos cuentan.
- Un dato que el vehículo no tiene registrado no descarta la ficha.
- Con una sola ficha posible, se llena la cotización. Con varias, el taller escoge.
- Una ficha de moto no le sale a un carro, ni al revés.
