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
- La mano de obra y las piezas que trae el cliente no piden existencias.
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
consulta sus datos, pero no crea ni cambia nada, salvo iniciar sesión y pagar.

### RN-18 Reintentos de cobro

- La renovación se cobra tres días antes de que termine el periodo.
- Si el primer cobro falla, se repite 1 día después. Si falla el segundo, 3 días después.
- Al tercer fallo no hay más intentos y el pago queda en mora.
- Un cobro resuelto no cambia de resultado.

### RN-19 Portada

El botón principal invita a probar el producto con los días de prueba configurados: "Probar 14 días
gratis". Con un solo día, dice "Probar 1 día gratis".

### RN-20 Aislamiento y permisos

- Cada taller vive en su subdominio y no ve datos de otro, ni con un identificador ajeno.
- Una sesión iniciada en un taller no sirve en otro.
- El cliente ve sus propios vehículos y órdenes.
- El mecánico consulta el inventario sin ver costos y no ve el directorio de clientes.
- El enlace público de un vehículo vence a los 90 días. Generar uno nuevo anula el anterior.
