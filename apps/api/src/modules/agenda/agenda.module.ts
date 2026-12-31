import { ProximoDiaAbierto } from './application/proximo-dia-abierto.js';
import { DiasCerrados } from './application/dias-cerrados.js';
import { DiasCerradosController } from './http/dias-cerrados.controller.js';
import { PrismaDiasCerrados } from './infrastructure/prisma-dias-cerrados.js';
import { Module } from '@nestjs/common';
import { MantenimientoModule } from '../mantenimiento/mantenimiento.module.js';
import { RecordarCitas } from './application/recordar-citas.js';
import { ProgramadorCitas } from './infrastructure/programador-citas.js';
import { VEHICULOS_TALLER } from '../../shared/domain/index.js';
import { PrismaVehiculosTaller } from '../../shared/infrastructure/prisma-vehiculos-taller.js';
import { ClientesModule } from '../clientes/clientes.module.js';
import { ConfirmarReservaInvitado } from './application/confirmar-reserva-invitado.js';
import { SolicitarReservaInvitado } from './application/solicitar-reserva-invitado.js';
import { PrismaSolicitudesInvitado } from './infrastructure/prisma-solicitudes-invitado.js';
import { ReservaInvitadoController } from './http/reserva-invitado.controller.js';
import { CorreoReservaInvitado } from './infrastructure/correo-reserva-invitado.js';
import { CambiarReserva } from './application/cambiar-reserva.js';
import { CrearReserva } from './application/crear-reserva.js';
import { ConsultarDisponibilidad } from './application/disponibilidad.js';
import { ListarReservas } from './application/listar-reservas.js';
import {
  AVISO_RESERVA_INVITADO,
  DATOS_AGENDA,
  DIAS_CERRADOS,
  RESERVA_REPOSITORIO,
  SOLICITUDES_INVITADO,
} from './domain/puertos.js';
import { ReservasController } from './http/reservas.controller.js';
import { PrismaDatosAgenda } from './infrastructure/prisma-datos-agenda.js';
import { ReservaCumplidaSuscriptor } from './infrastructure/reserva-cumplida.suscriptor.js';
import { PrismaReservaRepositorio } from './infrastructure/prisma-reserva.repositorio.js';

@Module({
  imports: [ClientesModule, MantenimientoModule],
  exports: [CambiarReserva, ListarReservas, ConsultarDisponibilidad, ProximoDiaAbierto],
  controllers: [ReservasController, ReservaInvitadoController, DiasCerradosController],
  providers: [
    ProximoDiaAbierto,
    { provide: RESERVA_REPOSITORIO, useClass: PrismaReservaRepositorio },
    { provide: VEHICULOS_TALLER, useClass: PrismaVehiculosTaller },
    { provide: DATOS_AGENDA, useClass: PrismaDatosAgenda },
    { provide: DIAS_CERRADOS, useClass: PrismaDiasCerrados },
    DiasCerrados,
    ConsultarDisponibilidad,
    CrearReserva,
    SolicitarReservaInvitado,
    ConfirmarReservaInvitado,
    { provide: SOLICITUDES_INVITADO, useClass: PrismaSolicitudesInvitado },
    { provide: AVISO_RESERVA_INVITADO, useClass: CorreoReservaInvitado },
    CambiarReserva,
    ListarReservas,
    ReservaCumplidaSuscriptor,
    RecordarCitas,
    ProgramadorCitas,
  ],
})
export class AgendaModule {}
