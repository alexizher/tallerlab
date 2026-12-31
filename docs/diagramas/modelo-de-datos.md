# Modelo de datos

Sale de [schema.prisma](../../apps/api/prisma/schema.prisma). Hay una sola base. Las tablas de
negocio llevan `taller_id` con RLS forzado; por eso casi ningún diagrama repite la relación con
`Taller`. Las excepciones son las tablas de plataforma que lista
[la prueba de RLS](../../apps/api/test/rls-catalogo.int-spec.ts): entre ellas `taller`, `usuario`,
`membresia`, las de suscripción, sesiones, `outbox`, `auditoria`, `notificacion` y los catálogos
globales.

## Taller, personas y vehículos

```mermaid
erDiagram
  Taller ||--o{ Membresia : tiene
  Usuario ||--o{ Membresia : trabaja
  Usuario ||--o{ Cliente : "es ficha en"
  Taller ||--o{ Cliente : atiende
  Cliente ||--o{ Moto : posee
  Taller ||--o| ConfiguracionTaller : configura
  Usuario ||--o{ RefreshToken : sesiones
  Usuario ||--o{ CodigoOtp : codigos
  Usuario ||--o{ EnlaceClave : enlaces
```

`Moto` guarda también carros.

## Agenda

```mermaid
erDiagram
  Moto ||--o{ Reserva : agenda
  Bahia ||--o{ Reserva : ocupa
  PaqueteServicio |o--o{ Reserva : pide
  PaqueteServicio ||--o{ PaqueteRepuesto : incluye
  Repuesto ||--o{ PaqueteRepuesto : usa
  Reserva |o--o| Orden : "entra como"
```

Aparte están `DiaCerrado` y `SolicitudInvitado` (reserva sin cuenta a la espera de confirmación).
La base impide dos reservas solapadas en una bahía y dos activas para el mismo vehículo.

## Orden

```mermaid
erDiagram
  Moto ||--o{ Orden : recibe
  Usuario |o--o{ Orden : "mecánico"
  Orden ||--o{ ChecklistIngreso : ingreso
  Orden ||--o{ LineaOrden : cobra
  Orden ||--o{ PropuestaRepuesto : propone
  PropuestaRepuesto |o--o| LineaOrden : "se vuelve"
  PropuestaRepuesto |o--o{ Evidencia : fotos
  LineaOrden ||--o{ FotoInstalacion : fotos
  Orden ||--o{ HistorialEstadoOrden : historial
  Orden ||--o{ Pago : pagos
  Orden |o--o| Cotizacion : "nace de"
  Orden ||--o| EncuestaOrden : califica
  Orden ||--o| EnlaceEncuesta : enlace
```

## Inventario y mantenimiento

```mermaid
erDiagram
  Repuesto ||--o{ CodigoRepuesto : codigos
  Repuesto ||--o{ MovimientoInventario : kardex
  Proveedor |o--o{ MovimientoInventario : origen
  Proveedor ||--o{ Compra : factura
  Compra ||--o{ LineaCompra : detalle
  LineaCompra |o--o| MovimientoInventario : entrada
  Moto ||--o{ RepuestoInstalado : lleva
  Repuesto |o--o{ RepuestoInstalado : pieza
  Orden ||--o{ RepuestoInstalado : instala
  Moto ||--o{ AvisoMantenimiento : avisos
```

## Caja y comisiones

```mermaid
erDiagram
  CajaDiaria ||--o{ EgresoCaja : egresos
  Usuario ||--o{ TarifaComision : tarifa
  Usuario ||--o{ LiquidacionComision : liquida
```

## Suscripción de la plataforma

```mermaid
erDiagram
  Taller ||--o| PerfilCobro : medio
  Taller ||--o{ Cobro : intentos
  Cobro ||--o| PeriodoPagado : cubre
  Cobro ||--o{ AvisoCobro : avisos
  Taller ||--o{ AvisoSuscripcion : prueba
  Taller ||--o{ AvisoRenovacion : renovacion
```

`CatalogoPlan` y `CondicionesPrueba` guardan precios, límites y la prueba inicial.

## Avisos, catálogos y soporte

- Eventos y avisos: `Outbox`, `EventoProcesado`, `Notificacion`, `AvisoCliente`, `SuscripcionPush`,
  `PlantillaCorreo`, `TelegramIntento`, `TelegramLimite`, `TareaDiaria`.
- Catálogos: `CatalogoPartes` con `PiezaCatalogo`, `ModeloMoto`, `ModeloRevisado`,
  `FallaConocida`, `KitArrastreTaller`.
- Plataforma: `RegistroPendiente`, `SesionPlataforma`, `Auditoria`.
