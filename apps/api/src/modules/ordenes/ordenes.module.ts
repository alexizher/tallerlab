import { ServicioNotificaciones } from '../notificaciones/application/servicio-notificaciones.js';
import {
  REGISTRO_NOTIFICACIONES,
  type RegistroNotificaciones,
} from '../notificaciones/domain/puertos.js';
import { NotificacionesModule } from '../notificaciones/notificaciones.module.js';
import { CompartirCotizacion } from './application/compartir-cotizacion.js';
import {
  AVISAR_COTIZACION,
  COTIZACIONES_REPOSITORIO,
  type AvisarCotizacion,
} from './domain/cotizaciones-repositorio.js';
import { CotizacionesController } from './http/cotizaciones.controller.js';
import { PrismaCotizaciones } from './infrastructure/prisma-cotizaciones.js';
import { CambiarFotosPropuesta, GuardarFotosPropuesta } from './application/fotos-propuesta.js';
import { GestionarFotosInstalacion } from './application/fotos-instalacion.js';
import { FOTOS_INSTALACION } from './domain/fotos-instalacion.js';
import { FotosInstalacionController } from './http/fotos-instalacion.controller.js';
import { PrismaFotosInstalacion } from './infrastructure/prisma-fotos-instalacion.js';
import { RegresosController } from './http/regresos.controller.js';
import { VidaRepuestos } from './application/vida-repuestos.js';
import { VIDA_REPUESTOS } from './domain/vida-repuestos.js';
import { PrismaVidaRepuestos } from './infrastructure/prisma-vida-repuestos.js';
import { Module } from '@nestjs/common';
import { ConsultarCalificaciones } from './application/consultar-calificaciones.js';
import {
  CalificacionesController,
  EncuestaPorEnlaceController,
} from './http/calificaciones.controller.js';
import { PrismaCalificaciones } from './infrastructure/prisma-calificaciones.js';
import { ConsultarHistorialCobros } from './application/consultar-historial-cobros.js';
import { HISTORIAL_COBROS } from './domain/historial-cobros.js';
import { HistorialCobrosController } from './http/historial-cobros.controller.js';
import { PrismaHistorialCobros } from './infrastructure/prisma-historial-cobros.js';
import { FallasConocidas } from './application/fallas-conocidas.js';
import { FallasConocidasController } from './http/fallas-conocidas.controller.js';
import { PrismaFallasConocidas } from './infrastructure/prisma-fallas-conocidas.js';
import { CambiarEstadoOrden } from './application/cambiar-estado-orden.js';
import { ResponderEncuesta } from './application/responder-encuesta.js';
import { AsignarMecanico } from './application/asignar-mecanico.js';
import { ListarOrdenes } from './application/listar-ordenes.js';
import { ConsultarOrden } from './application/consultar-orden.js';
import { RecibirMoto } from './application/recibir-moto.js';
import { CierreOrden } from './application/cierre-orden.js';
import {
  CALIFICACIONES_REPOSITORIO,
  CIERRE_REPOSITORIO,
  DATOS_PARA_RECEPCION,
  ENLACES_DE_ORDENES,
  FALLAS_CONOCIDAS,
  ORDEN_REPOSITORIO,
  PROPUESTA_REPOSITORIO,
  RECIBO_REPOSITORIO,
} from './domain/puertos.js';
import { DevolverSaldo } from './application/devolver-saldo.js';
import { PrismaCierreRepositorio } from './infrastructure/prisma-cierre.repositorio.js';
import { ConsultarPropuestas } from './application/consultar-propuestas.js';
import { ProponerRepuesto } from './application/proponer-repuesto.js';
import { CorregirPropuesta } from './application/corregir-propuesta.js';
import { AnticipoPropuesta } from './application/anticipo-propuesta.js';
import { RecibirPiezaCliente } from './application/recibir-pieza-cliente.js';
import { ResolverPropuesta } from './application/resolver-propuesta.js';
import { PropuestasController } from './http/propuestas.controller.js';
import { PropuestasPorEnlaceController } from './http/propuestas-por-enlace.controller.js';
import { PropuestasPorEnlace } from './application/propuestas-por-enlace.js';
import { PagoPorEnlace } from './application/pago-por-enlace.js';
import { PagoPorEnlaceController } from './http/pago-por-enlace.controller.js';
import { ConsultarRecibo } from './application/consultar-recibo.js';
import { ReciboPorEnlaceController } from './http/recibo-por-enlace.controller.js';
import { PrismaRecibo } from './infrastructure/prisma-recibo.js';
import { PrismaEnlacesDeOrdenes } from './infrastructure/prisma-enlaces-de-ordenes.js';
import { PrismaPropuestaRepositorio } from './infrastructure/prisma-propuesta.repositorio.js';
import { OrdenesController } from './http/ordenes.controller.js';
import { PrismaDatosRecepcion } from './infrastructure/prisma-datos-recepcion.js';
import { PrismaOrdenRepositorio } from './infrastructure/prisma-orden.repositorio.js';

@Module({
  imports: [NotificacionesModule],
  exports: [AsignarMecanico, ListarOrdenes, ConsultarOrden, ConsultarPropuestas, ResolverPropuesta],
  controllers: [
    CotizacionesController,
    OrdenesController,
    RegresosController,
    FotosInstalacionController,
    PropuestasController,
    PropuestasPorEnlaceController,
    PagoPorEnlaceController,
    ReciboPorEnlaceController,
    FallasConocidasController,
    HistorialCobrosController,
    CalificacionesController,
    EncuestaPorEnlaceController,
  ],
  providers: [
    CompartirCotizacion,
    {
      provide: AVISAR_COTIZACION,
      inject: [ServicioNotificaciones, REGISTRO_NOTIFICACIONES],
      useFactory: (
        notificaciones: ServicioNotificaciones,
        registro: RegistroNotificaciones,
      ): AvisarCotizacion => ({
        async enviar(cotizacion, canal, destinatario) {
          await notificaciones.notificar(
            cotizacion.id,
            'ordenes.cotizacion',
            {
              ...destinatario,
              suscripcionesPush: [],
              avisos: {
                PUSH: false,
                CORREO: canal === 'CORREO' && destinatario.avisos.CORREO,
                WHATSAPP: canal === 'WHATSAPP' && destinatario.avisos.WHATSAPP,
                TELEGRAM: false,
              },
            },
            {
              titulo: 'Tu cotización está lista',
              cuerpo: `Consulta el precio y responde a la cotización para tu ${cotizacion.vehiculo}.`,
              ruta: `/cotizacion/${cotizacion.token}`,
            },
          );
          return registro.yaEnviada(cotizacion.id, canal, destinatario.usuarioId);
        },
      }),
    },
    { provide: COTIZACIONES_REPOSITORIO, useClass: PrismaCotizaciones },
    GestionarFotosInstalacion,
    { provide: FOTOS_INSTALACION, useClass: PrismaFotosInstalacion },
    VidaRepuestos,
    { provide: VIDA_REPUESTOS, useClass: PrismaVidaRepuestos },
    { provide: ORDEN_REPOSITORIO, useClass: PrismaOrdenRepositorio },
    { provide: DATOS_PARA_RECEPCION, useClass: PrismaDatosRecepcion },
    { provide: PROPUESTA_REPOSITORIO, useClass: PrismaPropuestaRepositorio },
    { provide: CIERRE_REPOSITORIO, useClass: PrismaCierreRepositorio },
    { provide: FALLAS_CONOCIDAS, useClass: PrismaFallasConocidas },
    { provide: HISTORIAL_COBROS, useClass: PrismaHistorialCobros },
    { provide: ENLACES_DE_ORDENES, useClass: PrismaEnlacesDeOrdenes },
    { provide: RECIBO_REPOSITORIO, useClass: PrismaRecibo },
    { provide: CALIFICACIONES_REPOSITORIO, useClass: PrismaCalificaciones },
    ConsultarCalificaciones,
    ConsultarRecibo,
    PropuestasPorEnlace,
    PagoPorEnlace,
    FallasConocidas,
    ConsultarHistorialCobros,
    CierreOrden,
    DevolverSaldo,
    ProponerRepuesto,
    CambiarFotosPropuesta,
    GuardarFotosPropuesta,
    CorregirPropuesta,
    RecibirPiezaCliente,
    ResolverPropuesta,
    AnticipoPropuesta,
    ConsultarPropuestas,
    RecibirMoto,
    ConsultarOrden,
    CambiarEstadoOrden,
    ListarOrdenes,
    ResponderEncuesta,
    AsignarMecanico,
  ],
})
export class OrdenesModule {}
