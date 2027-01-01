import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Inject,
} from '@nestjs/common';
import {
  type ActualizarMoto as ActualizarMotoDto,
  type CambiarDuenoMoto as CambiarDuenoMotoDto,
  cambiarDuenoMoto,
  actualizarMoto,
  type CrearMoto,
  crearMoto,
  type Moto,
  type MotoEncontrada,
  type CambioAnotado,
  type GarantiaMoto,
  type EnlaceMoto as EnlaceMotoDto,
} from '@tallerlab/contracts';
import type { ModeloSugerido } from '@tallerlab/contracts';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Publico, Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { ActualizarMoto } from '../application/actualizar-moto.js';
import { ModelosMoto } from '../application/modelos-moto.js';
import { EnlaceMoto } from '../application/enlace-moto.js';
import { CambiarDuenoMoto } from '../application/cambiar-dueno-moto.js';
import { EliminarMoto } from '../application/eliminar-moto.js';
import { ListarMotos } from '../application/listar-motos.js';
import { GarantiasMoto } from '../application/garantias-moto.js';
import { ObtenerMoto } from '../application/obtener-moto.js';
import { RegistrarMoto } from '../application/registrar-moto.js';
import { Placa } from '../domain/placa.js';
import { MOTO_REPOSITORIO, type MotoRepositorio } from '../domain/puertos.js';
import { errorHttp } from './errores.js';
import { aMoto } from './vistas.js';

const uuid = new ParseUUIDPipe();

@Controller('motos')
export class MotosController {
  constructor(
    private readonly obtener: ObtenerMoto,
    private readonly listar: ListarMotos,
    private readonly registrar: RegistrarMoto,
    private readonly actualizar: ActualizarMoto,
    private readonly eliminar: EliminarMoto,
    private readonly cambiarDueno: CambiarDuenoMoto,
    @Inject(MOTO_REPOSITORIO) private readonly motos: MotoRepositorio,
    private readonly garantias: GarantiasMoto,
    private readonly enlace: EnlaceMoto,
    private readonly modelos: ModelosMoto,
  ) {}

  /** Para reservar sin cuenta. Es un catálogo sin datos de clientes ni del taller. Va antes de :id. */
  @Get('modelos/publicos')
  @Publico()
  @Header('Cache-Control', 'public, max-age=3600')
  listarModelosPublicos(): Promise<readonly ModeloSugerido[]> {
    return this.modelos.publicos();
  }

  /** Sugerencias para el formulario de moto. Va antes de :id. */
  @Get('modelos')
  @Roles('ADMIN', 'RECEPCION', 'MECANICO', 'CLIENTE')
  listarModelos(): Promise<ModeloSugerido[]> {
    return this.modelos.listar();
  }

  @Get()
  @Roles('CLIENTE')
  async misMotos(@UsuarioActual() usuario: UsuarioAutenticado): Promise<Moto[]> {
    return (await this.listar.delUsuario(usuario.id)).map(aMoto);
  }

  @Post()
  @Roles('CLIENTE')
  async registrarMia(
    @Body(new ZodValidationPipe(crearMoto)) { placa, ...datos }: CrearMoto & { placa: string },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<Moto> {
    const resultado = await this.registrar.ejecutar({
      actor: usuario,
      placa,
      datos: { ...datos, anio: datos.anio ?? null },
    });
    if (!resultado.ok) throw errorHttp(resultado.error);
    return aMoto(resultado.value);
  }

  /** Recepción busca la moto que llega sin reserva. Va antes de :id. */
  @Get('buscar')
  @Roles('ADMIN', 'RECEPCION', 'MECANICO')
  async buscar(@Query('placa') placaCruda: string | undefined): Promise<MotoEncontrada> {
    const placa = Placa.crear(placaCruda ?? '');
    if (!placa.ok) throw errorHttp('PLACA_INVALIDA');
    const moto = await this.motos.buscarPorPlaca(placa.value.valor);
    if (!moto) throw errorHttp('NO_EXISTE');
    return { ...aMoto(moto), cliente: moto.cliente };
  }

  @Get(':id/garantias')
  @Roles('ADMIN', 'RECEPCION', 'MECANICO')
  async garantiasVigentes(@Param('id', uuid) id: string): Promise<GarantiaMoto[]> {
    const resultado = await this.garantias.consultar(id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Get(':id/cambios-anotados')
  @Roles('ADMIN', 'RECEPCION', 'MECANICO')
  async cambiosAnotados(@Param('id', uuid) id: string): Promise<CambioAnotado[]> {
    const resultado = await this.garantias.cambiosAnotados(id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Post(':id/enlace')
  @HttpCode(200)
  @Roles('ADMIN', 'RECEPCION')
  async generarEnlace(
    @Param('id', uuid) id: string,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<EnlaceMotoDto> {
    const resultado = await this.enlace.generar(usuario, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return { token: resultado.value };
  }

  @Get(':id')
  async obtenerMoto(
    @Param('id', uuid) id: string,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<Moto> {
    const resultado = await this.obtener.ejecutar(usuario, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return aMoto(resultado.value);
  }

  @Patch(':id')
  async actualizarMoto(
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(actualizarMoto)) cambios: ActualizarMotoDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<Moto> {
    const resultado = await this.actualizar.ejecutar(usuario, id, cambios);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return aMoto(resultado.value);
  }

  @Delete(':id')
  @HttpCode(204)
  async eliminarMoto(
    @Param('id', uuid) id: string,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.eliminar.ejecutar(usuario, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  @Post(':id/dueno')
  @HttpCode(200)
  @Roles('ADMIN', 'RECEPCION')
  async pasarAOtroCliente(
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(cambiarDuenoMoto)) dto: CambiarDuenoMotoDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<Moto> {
    const resultado = await this.cambiarDueno.ejecutar(usuario, id, dto.clienteId);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return aMoto(resultado.value);
  }
}
