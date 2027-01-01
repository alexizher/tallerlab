import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  type ActualizarPerfil,
  actualizarPerfil,
  type AvisosCliente,
  type ClienteEnTaller,
  type FichaClienteTaller,
  avisosCliente,
  type CrearClienteMostrador as CrearClienteDto,
  crearClienteMostrador,
  editarClienteTaller,
  type EditarClienteTaller as EditarClienteDto,
  type CrearMoto,
  crearMoto,
  type HistorialCliente,
  type Moto,
  type PerfilCliente as Perfil,
  type SolicitudBorrado,
  consultaClientes,
  type ConsultaClientes,
  type Pagina,
} from '@tallerlab/contracts';
import { esAdmin, type UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { ArchivoClientes } from '../application/archivo-clientes.js';
import { CrearClienteMostrador } from '../application/crear-cliente-mostrador.js';
import { EditarClienteTaller } from '../application/editar-cliente-taller.js';
import { DirectorioClientes } from '../application/directorio-clientes.js';
import { DatosCliente } from '../application/datos-cliente.js';
import { ListarMotos } from '../application/listar-motos.js';
import { PerfilCliente } from '../application/perfil-cliente.js';
import { RegistrarMoto } from '../application/registrar-moto.js';
import { SolicitudesBorrado } from '../application/solicitudes-borrado.js';
import { errorHttp } from './errores.js';
import { aMoto } from './vistas.js';

const uuid = new ParseUUIDPipe();

@Controller('clientes')
export class ClientesController {
  constructor(
    private readonly perfil: PerfilCliente,
    private readonly crearCliente: CrearClienteMostrador,
    private readonly editarCliente: EditarClienteTaller,
    private readonly datos: DatosCliente,
    private readonly listar: ListarMotos,
    private readonly registrar: RegistrarMoto,
    private readonly directorio: DirectorioClientes,
    private readonly borrados: SolicitudesBorrado,
    private readonly archivo: ArchivoClientes,
  ) {}

  @Get()
  @Roles('ADMIN', 'RECEPCION')
  buscar(
    @Query('q') q: string | undefined,
    @Query('archivados') archivados: string | undefined,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<ClienteEnTaller[]> {
    const verArchivados = archivados === '1';
    if (verArchivados && !esAdmin(usuario)) throw new ForbiddenException();
    return this.directorio.buscar(q ?? '', usuario.rol, verArchivados);
  }

  /** Lista por páginas del panel de clientes. */
  @Get('lista')
  @Roles('ADMIN', 'RECEPCION')
  lista(
    @Query(new ZodValidationPipe(consultaClientes)) consulta: ConsultaClientes,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<Pagina<ClienteEnTaller>> {
    if (consulta.archivados && !esAdmin(usuario)) throw new ForbiddenException();
    return this.directorio.pagina(consulta, usuario.rol);
  }

  @Get('yo')
  @Roles('CLIENTE')
  async miPerfil(@UsuarioActual() usuario: UsuarioAutenticado): Promise<Perfil> {
    const resultado = await this.perfil.obtener(usuario.id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Patch('yo')
  @Roles('CLIENTE')
  async actualizarMiPerfil(
    @Body(new ZodValidationPipe(actualizarPerfil)) cambios: ActualizarPerfil,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<Perfil> {
    const resultado = await this.perfil.actualizar(usuario.id, cambios);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Get('yo/historial')
  @Roles('CLIENTE')
  async miHistorial(@UsuarioActual() usuario: UsuarioAutenticado): Promise<HistorialCliente> {
    const resultado = await this.datos.consultar(usuario.id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Patch('yo/avisos')
  @Roles('CLIENTE')
  async cambiarMisAvisos(
    @Body(new ZodValidationPipe(avisosCliente)) avisos: AvisosCliente,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<Perfil> {
    const resultado = await this.perfil.cambiarAvisos(usuario.id, avisos);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Get('yo/exportar')
  @Roles('CLIENTE')
  async exportarMisDatos(@UsuarioActual() usuario: UsuarioAutenticado): Promise<StreamableFile> {
    const resultado = await this.datos.exportar(usuario.id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return new StreamableFile(Buffer.from(JSON.stringify(resultado.value, null, 2)), {
      type: 'application/json',
      disposition: 'attachment; filename="mis-datos-tallerlab.json"',
    });
  }

  @Post('yo/solicitar-borrado')
  @HttpCode(200)
  @Roles('CLIENTE')
  async solicitarBorrado(@UsuarioActual() usuario: UsuarioAutenticado): Promise<Perfil> {
    const resultado = await this.perfil.solicitarBorrado(usuario.id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Post()
  @Roles('ADMIN', 'RECEPCION')
  async registrarEnMostrador(
    @Body(new ZodValidationPipe(crearClienteMostrador)) dto: CrearClienteDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<Perfil> {
    const resultado = await this.crearCliente.ejecutar(usuario, dto);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Get('solicitudes-borrado')
  @Roles('ADMIN')
  solicitudesBorrado(): Promise<SolicitudBorrado[]> {
    return this.borrados.pendientes();
  }

  /** Borra los datos personales del cliente que lo pidió. No se puede deshacer. */
  @Post(':id/borrar-datos')
  @HttpCode(204)
  @Roles('ADMIN')
  async borrarDatos(
    @Param('id', uuid) id: string,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.borrados.borrar(id, usuario.id);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  /** Lo quita de la lista de clientes. Sus motos y órdenes se conservan. */
  @Post(':id/archivar')
  @HttpCode(204)
  @Roles('ADMIN')
  async archivar(
    @Param('id', uuid) id: string,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.archivo.archivar(id, true, usuario.id);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  @Post(':id/mostrar')
  @HttpCode(204)
  @Roles('ADMIN')
  async mostrar(
    @Param('id', uuid) id: string,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.archivo.archivar(id, false, usuario.id);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  /** Solo clientes sin motos, como uno creado de prueba. No se puede deshacer. */
  @Delete(':id')
  @HttpCode(204)
  @Roles('ADMIN')
  async eliminar(
    @Param('id', uuid) id: string,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.archivo.eliminar(id, usuario.id);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  @Patch(':id')
  @Roles('ADMIN', 'RECEPCION')
  async corregirDatos(
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(editarClienteTaller)) cambios: EditarClienteDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<Perfil> {
    const resultado = await this.editarCliente.ejecutar(usuario, id, cambios);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Get(':id')
  @Roles('ADMIN', 'RECEPCION')
  async ficha(
    @Param('id', uuid) id: string,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<FichaClienteTaller> {
    const resultado = await this.directorio.ficha(id, usuario.rol);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Get(':id/motos')
  @Roles('ADMIN', 'RECEPCION')
  async motosDelCliente(@Param('id', uuid) clienteId: string): Promise<Moto[]> {
    const resultado = await this.listar.delCliente(clienteId);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value.map(aMoto);
  }

  @Post(':id/motos')
  @Roles('ADMIN', 'RECEPCION')
  async registrarMotoDelCliente(
    @Param('id', uuid) clienteId: string,
    @Body(new ZodValidationPipe(crearMoto)) { placa, ...datos }: CrearMoto & { placa: string },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<Moto> {
    const resultado = await this.registrar.ejecutar({
      actor: usuario,
      clienteId,
      placa,
      datos: { ...datos, anio: datos.anio ?? null },
    });
    if (!resultado.ok) throw errorHttp(resultado.error);
    return aMoto(resultado.value);
  }
}
