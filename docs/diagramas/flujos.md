# Flujos

## Estados de una orden

Fuente: [estados-orden.ts](../../apps/api/src/modules/ordenes/domain/estados-orden.ts).

```mermaid
stateDiagram-v2
  [*] --> RECIBIDA: recepción
  RESERVADA --> RECIBIDA: recibir
  RECIBIDA --> EN_DIAGNOSTICO: diagnosticar
  EN_DIAGNOSTICO --> EN_REPARACION: iniciar reparación
  EN_DIAGNOSTICO --> ESPERANDO_APROBACION: proponer
  EN_REPARACION --> ESPERANDO_APROBACION: proponer
  ESPERANDO_APROBACION --> EN_REPARACION: decidido con stock
  ESPERANDO_APROBACION --> ESPERANDO_REPUESTO: falta la pieza
  ESPERANDO_REPUESTO --> EN_REPARACION: llega la pieza o se inicia
  EN_REPARACION --> CONTROL_CALIDAD: enviar a control
  CONTROL_CALIDAD --> EN_REPARACION: devolver
  CONTROL_CALIDAD --> LISTA_PARA_ENTREGA: finalizar
  LISTA_PARA_ENTREGA --> PAGADA: registrar pago
  PAGADA --> ENTREGADA: entregar con firma
  RESERVADA --> CANCELADA: cancelar
  RECIBIDA --> CANCELADA: cancelar
  EN_DIAGNOSTICO --> CANCELADA: cancelar
  ENTREGADA --> [*]
  CANCELADA --> [*]
```

`RESERVADA` existe en el dominio, pero la recepción crea la orden directo en `RECIBIDA`.
Corregir una propuesta aprobada de forma que exija otra decisión devuelve a
`ESPERANDO_APROBACION` cualquier orden que no esté pagada, entregada ni cancelada. El mecánico
no cancela.

## Reserva

Con cuenta. Fuentes: [crear-reserva.ts](../../apps/api/src/modules/agenda/application/crear-reserva.ts)
y [asignar-bahia.ts](../../apps/api/src/modules/agenda/application/asignar-bahia.ts).

```mermaid
sequenceDiagram
  actor C as Cliente
  participant W as Web
  participant A as API agenda
  participant D as Postgres
  participant O as Outbox
  participant N as Notificaciones
  C->>W: escoge servicio y día
  W->>A: GET /reservas/disponibilidad
  A-->>W: horas libres
  C->>W: confirma la hora
  W->>A: POST /reservas
  A->>A: valida dueño, horario, día y anticipación
  A->>D: guarda reserva y evento en la misma transacción
  alt la bahía se ocupó
    D-->>A: rechaza el solape
    A->>D: prueba la siguiente bahía
  end
  A-->>W: id de la reserva o SIN_CUPO
  O->>N: agenda.reserva_creada
  N-->>C: aviso por los canales activos
```

Sin cuenta, `POST /reservas/invitado` solo guarda una solicitud y manda un correo. La ficha, el
vehículo y la reserva se crean con `POST /reservas/invitado/confirmar`.

## Cotización y aprobación

```mermaid
sequenceDiagram
  actor R as Recepción
  actor M as Mecánico
  actor C as Cliente
  participant A as API ordenes
  participant D as Postgres
  R->>A: POST /cotizaciones
  A->>D: guarda líneas y enlace
  R->>A: POST /cotizaciones/:id/enviar
  A-->>C: correo o WhatsApp
  C->>A: POST /cotizaciones/enlace/:token
  A->>D: ACEPTADA o RECHAZADA
  R->>A: POST /ordenes/recepcion con la cotización
  A->>D: crea la orden y marca CONVERTIDA
  M->>A: POST /ordenes/:id/propuestas con fotos
  A->>D: orden en ESPERANDO_APROBACION
  C->>A: decisión (cuenta, enlace o Telegram)
  alt exige pago anticipado
    C->>A: sube comprobante
    R->>A: confirma el anticipo
  end
  A->>D: si aprueba y no quedan pendientes, EN_REPARACION o ESPERANDO_REPUESTO
```

## Pago de la suscripción

Fuentes: [checkout](../../apps/api/src/modules/cobros/infrastructure/checkout-suscripcion.ts),
[confirmación](../../apps/api/src/modules/cobros/infrastructure/confirmar-pagosim.ts) y
[programador](../../apps/api/src/modules/cobros/infrastructure/programador-cobros.ts).

```mermaid
sequenceDiagram
  actor Adm as Administración
  participant W as Navegador
  participant A as API cobros
  participant E as PagoSim
  participant D as Postgres
  Adm->>W: datos de la tarjeta
  W->>A: POST /cobros/preparar
  W->>E: tokeniza la tarjeta
  W->>A: POST /cobros/checkout con el token
  A->>E: registra la tarjeta
  A->>D: cobro PENDIENTE
  A->>E: cobra
  E-->>A: respuesta
  A->>D: resuelve si es definitiva
  E->>A: confirmación firmada (por la web)
  A->>E: consulta la transacción
  A->>D: periodo_pagado una sola vez
  loop cada 10 minutos
    A->>E: consulta los pendientes
  end
  loop una vez al día, desde las 07:00
    A->>E: cobra las renovaciones que tocan
  end
```
