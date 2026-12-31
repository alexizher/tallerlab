export { ApiError, createApiClient, type ApiClient } from './api-client.js';
export { healthResponse, type HealthResponse } from './health.js';
export {
  CABECERA_PETICION,
  CABECERA_VISITA,
  eventoWeb,
  type EventoWeb,
  rutaSinDatos,
  sinDigitos,
  textoSinDatos,
} from './registro.js';
export {
  MIN_CLAVE,
  ROLES,
  ROLES_PERSONAL_NUEVO,
  ROLES_MEMBRESIA,
  rolMembresia,
  type RolMembresia,
  cambiarActivo,
  cambiarRol,
  definirClave,
  nuevoPersonal,
  personal,
  loginPersonal,
  registroCliente,
  rol,
  sesion,
  olvideClave,
  solicitarOtp,
  verificarOtp,
  verificarEnlace,
  type VerificarEnlace,
  type CambiarActivo,
  type CambiarRol,
  type DefinirClave,
  type LoginPersonal,
  type NuevoPersonal,
  type Personal,
  type RegistroCliente,
  type Rol,
  type Sesion,
  type OlvideClave,
  type SolicitarOtp,
  type VerificarOtp,
} from './identidad.js';
export {
  actualizarMoto,
  crearMoto,
  modeloMoto,
  modeloSugerido,
  type ModeloMoto,
  type ModeloSugerido,
  enlaceMoto,
  moto,
  vistaPublicaMoto,
  type ActualizarMoto,
  type CrearMoto,
  type EnlaceMoto,
  type Moto,
  type VistaPublicaMoto,
} from './motos.js';
export {
  atiende,
  cilindrajeValido,
  describirMotor,
  ejemploPlaca,
  MENSAJE_CILINDRAJE,
  MENSAJE_PLACA,
  motorizacionValida,
  NOMBRE_MOTOR,
  NOMBRE_VEHICULOS,
  normalizarPlaca,
  RANGO_CILINDRAJE,
  tipoDeVehiculo,
  tipoMotor,
  tipoUnico,
  tipoVehiculo,
  vehiculosAtendidos,
  type Motorizacion,
  type TipoMotor,
  type TipoVehiculo,
  type VehiculosAtendidos,
} from './vehiculos.js';
export {
  actualizarPerfil,
  editarClienteTaller,
  type EditarClienteTaller,
  cambiarDuenoMoto,
  type CambiarDuenoMoto,
  crearClienteMostrador,
  perfilCliente,
  type ActualizarPerfil,
  type CrearClienteMostrador,
  type PerfilCliente,
  type AvisosCliente,
  avisosCliente,
  type ExportacionCliente,
  exportacionCliente,
  type HistorialCliente,
  historialCliente,
  type OrdenDelCliente,
  ordenDelCliente,
  clienteEnTaller,
  fichaClienteTaller,
  garantiaMoto,
  type GarantiaMoto,
  type ClienteEnTaller,
  type FichaClienteTaller,
  solicitudBorrado,
  type SolicitudBorrado,
} from './clientes.js';
export {
  actualizarBahia,
  whatsappTaller,
  actualizarConfiguracion,
  actualizarPaquete,
  bahia,
  configuracionTaller,
  datosPagoTaller,
  vitrinaTaller,
  type UbicacionTaller,
  ubicacionTaller,
  type VitrinaTaller,
  type DatosPagoTaller,
  crearBahia,
  crearPaquete,
  diaHorario,
  cambiarHorario,
  horario,
  llaveBreb,
  enlaceResenas,
  paqueteServicio,
  type ActualizarConfiguracion,
  type ActualizarPaquete,
  type Bahia,
  type ConfiguracionTaller,
  type CrearPaquete,
  type DiaHorario,
  type Horario,
  type PaqueteServicio,
} from './configuracion.js';
export {
  cerrarDia,
  diaCerrado,
  type CerrarDia,
  type DiaCerrado,
  consultaDiasDisponibles,
  consultaDisponibilidad,
  consultaReservas,
  crearReserva,
  cupo,
  origenReserva,
  type OrigenReserva,
  reprogramarReserva,
  reserva,
  confirmarReservaInvitado,
  MENSAJE_SOLICITUD_INVITADA,
  reservaInvitado,
  reservaInvitadoCreada,
  solicitudInvitadaRecibida,
  type ConfirmarReservaInvitado,
  type SolicitudInvitadaRecibida,
  type CrearReserva,
  type Cupo,
  type Reserva,
  type ReservaInvitado,
  type ReservaInvitadoCreada,
} from './reservas.js';
export {
  anticipoRecepcion,
  type AnticipoRecepcion,
  MEDIOS_RECEPCION,
  METODOS_DEVOLUCION,
  METODOS_PAGO,
  NOTA_DEVOLUCION_MAX,
  registrarDevolucion,
  type RegistrarDevolucion,
  TIPOS_PAGO,
  metodoPago,
  pagoRegistrado,
  resumenPagos,
  type PagoRegistrado,
  type ResumenPagos,
  TIPOS_PROPUESTA,
  referenciaPago,
  registrarPago,
  MAX_FOTOS_PROPUESTA,
  decisionPropuesta,
  correccionPropuesta,
  type CorreccionPropuesta,
  propuestaEnEnlace,
  pagoEnEnlace,
  type PagoEnEnlace,
  type PropuestaEnEnlace,
  nuevaPropuesta,
  nuevoRepuestoOrden,
  type NuevoRepuestoOrden,
  propuestaRepuesto,
  type NuevaPropuesta,
  type PropuestaRepuesto,
  ACCIONES_ORDEN,
  COMENTARIO_ENCUESTA_MAX,
  respuestaEncuesta,
  type RespuestaEncuesta,
  encuestaPorEnlace,
  type EncuestaPorEnlace,
  encuestaRespondida,
  type EncuestaRespondida,
  resumenCalificaciones,
  type ResumenCalificaciones,
  consultaCalificaciones,
  type ConsultaCalificaciones,
  asignarMecanico,
  confirmacionAnticipo,
  rechazoComprobante,
  conceptoDePago,
  mecanicoAsignable,
  type MecanicoAsignable,
  ordenEnTablero,
  ordenEntregada,
  type OrdenEntregada,
  entregadasPaginadas,
  consultaEntregadas,
  type ConsultaEntregadas,
  pasoHistorial,
  transicionOrden,
  type AccionOrden,
  type OrdenEnTablero,
  type PasoHistorial,
  ESTADOS_CHECKLIST,
  ESTADO_ORDEN,
  ESTADOS_ORDEN,
  NIVELES_GASOLINA,
  nivelValido,
  itemChecklist,
  motoEncontrada,
  recepcionMoto,
  resumenOrden,
  type MotoEncontrada,
  type RecepcionMoto,
  type ResumenOrden,
  fallaConocida,
  nuevaFallaConocida,
  type FallaConocida,
  type NuevaFallaConocida,
} from './ordenes.js';
export {
  esEndpointPushPermitido,
  canalesAviso,
  suscripcionPush,
  type CanalesAviso,
  type SuscripcionPushDto,
} from './notificaciones.js';
export * from './inventario.js';
export * from './ingresos.js';
export {
  MAX_FILAS_IMPORTACION,
  PLANTILLA_INVENTARIO,
  filaInventario,
  importarInventario,
  leerCsvInventario,
  leerNumero,
  resultadoImportacion,
  type ErrorFila,
  type FilaInventario,
  type ImportarInventario,
  type ResultadoImportacion,
} from './importar-inventario.js';
export * from './catalogos.js';
export * from './fichas.js';
export * from './historial-cobros.js';

/** Códigos de error de los límites por plan (cuerpo 403: `{ code, message }`). */
export const PLAN_SIN_FUNCION = 'PLAN_SIN_FUNCION';
export const LIMITE_DEL_PLAN = 'LIMITE_DEL_PLAN';
export type ErrorDePlan = typeof PLAN_SIN_FUNCION | typeof LIMITE_DEL_PLAN;

/** El taller no tiene prueba ni periodo pagado: solo consulta (cuerpo 403: `{ code, message }`). */
export const TALLER_SOLO_LECTURA = 'TALLER_SOLO_LECTURA';
export * from './plataforma.js';
export * from './planes.js';

export {
  pendienteCliente,
  resumenPendientes,
  leerAvisosPendientes,
  type ResumenPendientes,
  type PendienteCliente,
} from './pendientes.js';

export {
  unidadVida,
  ajusteVidaRepuesto,
  cambioAnotado,
  vidaRepuestoOrden,
  type AjusteVidaRepuesto,
  type CambioAnotado,
  type VidaRepuestoOrden,
} from './vida-repuestos.js';

export {
  ajusteRegreso,
  regresoPendiente,
  regresoServicio,
  type AjusteRegreso,
  type RegresoPendiente,
  type RegresoServicio,
} from './regreso-servicio.js';

export { esAceiteDeMotor } from './aceite-motor.js';

export { reciboOrden, type ReciboOrden } from './recibo.js';

export {
  procedenciaRepuesto,
  procedenciaDe,
  PROCEDENCIA_REPUESTO,
  faltaPiezaDelCliente,
  GARANTIA_INSTALACION,
  type ProcedenciaRepuesto,
} from './procedencia-repuesto.js';

export {
  clavePlantillaCorreo,
  plantillaCorreo,
  textoPlantillaCorreo,
  vistaPreviaCorreo,
  type ClavePlantillaCorreo,
  type PlantillaCorreo,
  type TextoPlantillaCorreo,
} from './plantillas-correo.js';

export {
  compra,
  detalleCompra,
  estadoCompra,
  filtroCompras,
  listaCompras,
  nuevaCompra,
  pedidosSugeridos,
  type Compra,
  type DetalleCompra,
  type FiltroCompras,
  type NuevaCompra,
  type PedidosSugeridos,
} from './compras.js';
export * from './cotizaciones.js';
export * from './paginas.js';
export {
  clientesPaginados,
  consultaClientes,
  type ConsultaClientes,
  consultaRepuestos,
  type ConsultaRepuestos,
  repuestosPaginados,
} from './listas.js';
export * from './comisiones.js';
export * from './turnstile.js';
export * from './panel-plataforma.js';
export * from './panel-modelos.js';
export * from './telegram.js';
export * from './usuarios-panel.js';
export * from './facturacion-suscripcion.js';
export * from './municipios.js';
export * from './tiempos.js';
export * from './primeros-pasos.js';
export {
  type FotosInstalacion,
  fotosInstalacion,
  type MomentoFoto,
  momentoFoto,
  NOMBRE_MOMENTO,
} from './fotos-instalacion.js';
