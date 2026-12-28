import { ALTA_INVITADO, REGISTRO_AUDITORIA, VEHICULOS_TALLER } from '../../shared/domain/index.js';
import { PrismaRegistroAuditoria } from '../../shared/infrastructure/prisma-registro-auditoria.js';
import { PrismaVehiculosTaller } from '../../shared/infrastructure/prisma-vehiculos-taller.js';
import { ModelosMoto } from './application/modelos-moto.js';
import { PrismaCatalogoModelos } from './infrastructure/prisma-catalogo-modelos.js';
import { Module } from '@nestjs/common';
import { AltaInvitado } from './application/alta-invitado.js';
import { ArchivoClientes } from './application/archivo-clientes.js';
import { PrismaArchivoClientes } from './infrastructure/prisma-archivo-clientes.js';
import { ActualizarMoto } from './application/actualizar-moto.js';
import { DirectorioClientes } from './application/directorio-clientes.js';
import { GarantiasMoto } from './application/garantias-moto.js';
import { DatosCliente } from './application/datos-cliente.js';
import { CrearClienteMostrador } from './application/crear-cliente-mostrador.js';
import { EnlaceMoto } from './application/enlace-moto.js';
import { EditarClienteTaller } from './application/editar-cliente-taller.js';
import { CambiarDuenoMoto } from './application/cambiar-dueno-moto.js';
import { EliminarMoto } from './application/eliminar-moto.js';
import { ListarMotos } from './application/listar-motos.js';
import { ObtenerMoto } from './application/obtener-moto.js';
import { PerfilCliente } from './application/perfil-cliente.js';
import { RegistrarMoto } from './application/registrar-moto.js';
import {
  ARCHIVO_CLIENTES,
  CLIENTE_REPOSITORIO,
  DIRECTORIO_CLIENTES,
  ENLACES_MOTO,
  HISTORIAL_CLIENTE,
  CATALOGO_MODELOS,
  MOTO_REPOSITORIO,
  SOLICITUDES_BORRADO,
} from './domain/puertos.js';
import { SolicitudesBorrado } from './application/solicitudes-borrado.js';
import { PrismaSolicitudesBorrado } from './infrastructure/prisma-solicitudes-borrado.js';
import { PrismaDirectorioClientes } from './infrastructure/prisma-directorio-clientes.js';
import { PrismaEnlacesMoto } from './infrastructure/prisma-enlaces-moto.js';
import { EnlacePublicoController } from './http/enlace-publico.controller.js';
import { ClientesController } from './http/clientes.controller.js';
import { MotosController } from './http/motos.controller.js';
import { PrismaClienteRepositorio } from './infrastructure/prisma-cliente.repositorio.js';
import { PrismaHistorialCliente } from './infrastructure/prisma-historial-cliente.js';
import { KmIngresoSuscriptor } from './infrastructure/km-ingreso.suscriptor.js';
import { PrismaMotoRepositorio } from './infrastructure/prisma-moto.repositorio.js';

@Module({
  controllers: [MotosController, ClientesController, EnlacePublicoController],
  providers: [
    { provide: REGISTRO_AUDITORIA, useClass: PrismaRegistroAuditoria },
    { provide: VEHICULOS_TALLER, useClass: PrismaVehiculosTaller },
    { provide: MOTO_REPOSITORIO, useClass: PrismaMotoRepositorio },
    { provide: CATALOGO_MODELOS, useClass: PrismaCatalogoModelos },
    ModelosMoto,
    { provide: CLIENTE_REPOSITORIO, useClass: PrismaClienteRepositorio },
    { provide: HISTORIAL_CLIENTE, useClass: PrismaHistorialCliente },
    { provide: DIRECTORIO_CLIENTES, useClass: PrismaDirectorioClientes },
    { provide: ENLACES_MOTO, useClass: PrismaEnlacesMoto },
    { provide: SOLICITUDES_BORRADO, useClass: PrismaSolicitudesBorrado },
    SolicitudesBorrado,
    EnlaceMoto,
    DirectorioClientes,
    ArchivoClientes,
    { provide: ARCHIVO_CLIENTES, useClass: PrismaArchivoClientes },
    DatosCliente,
    GarantiasMoto,
    ObtenerMoto,
    ListarMotos,
    RegistrarMoto,
    ActualizarMoto,
    EliminarMoto,
    CambiarDuenoMoto,
    PerfilCliente,
    CrearClienteMostrador,
    AltaInvitado,
    { provide: ALTA_INVITADO, useExisting: AltaInvitado },
    EditarClienteTaller,
    KmIngresoSuscriptor,
  ],
  // La agenda reserva sin cuenta con el alta de la ficha y el enlace de la moto.
  exports: [ALTA_INVITADO],
})
export class ClientesModule {}
