import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  type AgregarModelo,
  agregarModelo,
  type GuardarModelo,
  guardarModelo,
  type ModeloEscrito,
  modeloEscrito,
  type ModelosPanel,
} from '@tallerlab/contracts';
import { Publico } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import {
  MODELOS_PLATAFORMA,
  type ModelosPlataforma,
  type ResultadoModelo,
} from '../domain/modelos-plataforma.js';
import { AdministradorPlataforma, PanelPlataformaGuard } from './panel-plataforma.guard.js';

@Controller('plataforma/admin/modelos')
@Publico()
@UseGuards(PanelPlataformaGuard)
export class PanelModelosController {
  constructor(@Inject(MODELOS_PLATAFORMA) private readonly modelos: ModelosPlataforma) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  leer(): Promise<ModelosPanel> {
    return this.modelos.panel();
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  async agregar(
    @Body(new ZodValidationPipe(agregarModelo)) modelo: AgregarModelo,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<ModelosPanel> {
    return this.responder(await this.modelos.agregar(modelo, usuarioId));
  }

  @Post('descartar')
  @Header('Cache-Control', 'no-store')
  async descartar(
    @Body(new ZodValidationPipe(modeloEscrito)) escrito: ModeloEscrito,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<ModelosPanel> {
    await this.modelos.descartar(escrito, usuarioId);
    return this.modelos.panel();
  }

  @Put(':id')
  @Header('Cache-Control', 'no-store')
  async corregir(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(guardarModelo)) modelo: GuardarModelo,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<ModelosPanel> {
    return this.responder(await this.modelos.corregir(id, modelo, usuarioId));
  }

  @Delete(':id')
  @Header('Cache-Control', 'no-store')
  async quitar(
    @Param('id', ParseUUIDPipe) id: string,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<ModelosPanel> {
    return this.responder(await this.modelos.quitar(id, usuarioId));
  }

  private responder(resultado: ResultadoModelo): Promise<ModelosPanel> {
    if (resultado === 'NO_EXISTE') throw new NotFoundException('Ese modelo ya no está en la lista');
    if (resultado === 'REPETIDO') throw new ConflictException('Ese modelo ya está en la lista');
    return this.modelos.panel();
  }
}
