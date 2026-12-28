import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from '@nestjs/common';
import {
  type CambiarKitArrastre,
  cambiarKitArrastre,
  type CatalogoPartes,
  type FichaResumen,
  type FichaTecnica,
  type SistemaCatalogo,
} from '@tallerlab/contracts';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { ConsultarCatalogos } from '../application/consultar-catalogos.js';

@Controller('catalogos')
@Roles('ADMIN', 'RECEPCION', 'MECANICO')
export class CatalogosController {
  constructor(private readonly consultar: ConsultarCatalogos) {}

  /** Catálogos de la marca de la moto, el de su modelo primero. */
  @Get()
  async paraMoto(@Query('motoId', new ParseUUIDPipe()) motoId: string): Promise<CatalogoPartes[]> {
    const resultado = await this.consultar.paraMoto(motoId);
    if (!resultado.ok) throw new NotFoundException('Ese vehículo no existe.');
    return resultado.value;
  }

  @Get('fichas')
  fichas(): FichaResumen[] {
    return this.consultar.fichas();
  }

  @Get('fichas/moto')
  async fichasDeMoto(
    @Query('motoId', new ParseUUIDPipe()) motoId: string,
  ): Promise<FichaTecnica[]> {
    const resultado = await this.consultar.fichasDeMoto(motoId);
    if (!resultado.ok) throw new NotFoundException('Ese vehículo no existe.');
    return resultado.value;
  }

  /** Va después de fichas/moto para que "moto" no se tome como id. */
  @Get('fichas/:id')
  async ficha(@Param('id') id: string): Promise<FichaTecnica> {
    const ficha = await this.consultar.ficha(id);
    if (!ficha) throw new NotFoundException('No hay ficha de ese modelo.');
    return ficha;
  }

  /** El mecánico completa o corrige cadena, piñón y corona del modelo. */
  @Put('fichas/:id/kit')
  @Roles('ADMIN', 'MECANICO')
  async guardarKit(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(cambiarKitArrastre)) kit: CambiarKitArrastre,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<FichaTecnica> {
    const resultado = await this.consultar.guardarKit(id, kit, usuario.id);
    if (!resultado.ok) throw new NotFoundException('No hay ficha de ese modelo.');
    return resultado.value;
  }

  @Get(':id/sistemas')
  async sistemas(@Param('id', new ParseUUIDPipe()) id: string): Promise<SistemaCatalogo[]> {
    const resultado = await this.consultar.porSistema(id);
    if (!resultado.ok) throw new NotFoundException('Ese catálogo no existe.');
    return resultado.value;
  }
}
