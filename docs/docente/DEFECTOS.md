# Defectos para sembrar

Cada defecto cambia una condición y rompe una regla. La definición exacta está en
[defectos.json](defectos.json).

| Código | Regla | Síntoma                                                               | Se ve a mano |
| ------ | ----- | --------------------------------------------------------------------- | ------------ |
| D01    | RN-03 | El cliente no puede cancelar cuando faltan exactamente 2 horas        | Difícil      |
| D02    | RN-02 | Una cita de 10:00 a 11:00 bloquea la misma bahía para la de las 11:00 | Sí           |
| D03    | RN-05 | El código de acceso admite un intento de más                          | Sí           |
| D04    | RN-04 | El código sirve en el instante exacto en que vence                    | No           |
| D05    | RN-10 | Devolver un anticipo aumenta lo pagado                                | Sí           |
| D06    | RN-09 | Con existencias exactas, la orden queda esperando el repuesto         | Sí           |
| D07    | RN-09 | Aprobar un repuesto disponible deja la orden esperándolo, y al revés  | Sí           |
| D08    | RN-12 | Registrar un egreso sube el efectivo esperado                         | Sí           |
| D09    | RN-15 | No hay aviso el mismo día en que vence el SOAT                        | No           |
| D10    | RN-16 | El taller supera por uno el tope de bahías o usuarios de su plan      | Sí           |
| D11    | RN-19 | La portada dice "Probar 14 día gratis"                                | Sí           |
| D12    | RN-18 | El tercer cobro se intenta 2 días después del segundo fallo, y no 3   | No           |

## Combinaciones sugeridas

- **Seguimiento 2:** `D02,D03,D05,D06`. Cubren reservas, acceso y órdenes.
- **Seguimiento 5:** `D05,D08,D11`. Dos de dinero y uno de texto.
- **Entregas:** ninguno. Se usan después, con `make evaluar`.

D06 y D07 no van juntos en un ambiente manual: D07 oculta el efecto de D06.

## Cómo verlos en pantalla

- **D02:** en Configuración deja una sola bahía. Reserva un servicio de 60 minutos a las 10:00 y busca
  el cupo de las 11:00.
- **D03:** pide un código en `/ingresar`, escribe cinco errados y luego el correcto. Debe rechazarlo.
- **D05:** cancela una orden con anticipo de 30.000 y registra una devolución de 10.000. A favor deben
  quedar 20.000.
- **D06:** propón un Kit de arrastre del inventario. El taller de demostración tiene justo uno. Al
  aprobarlo, la orden debe volver a reparación.
- **D08:** abre la caja con 100.000 y registra un egreso de 20.000. El esperado en efectivo es 80.000.
- **D10:** registra un taller con el plan Básico y crea bahías hasta el tope.
- **D11:** abre http://localhost:3001 y lee el botón principal.
