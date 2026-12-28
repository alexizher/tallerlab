import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { actualizarBahia, type Bahia, crearBahia, motivoPanel } from '@tallerlab/contracts';
import type { z } from 'zod';
import { Publico } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { Bahias, errorHttp } from '../../configuracion/index.js';
import { AdministradorPlataforma, PanelPlataformaGuard } from './panel-plataforma.guard.js';
import { SoporteTaller } from './soporte-taller.js';

type ConMotivo = z.infer<typeof motivoPanel>;

/** Las bahías de un taller desde su ficha, con el tope de su plan. */
@Controller('plataforma/admin/talleres/:id/bahias')
@Publico()
@UseGuards(PanelPlataformaGuard)
export class PanelBahiasController {
  constructor(
    private readonly bahias: Bahias,
    private readonly soporte: SoporteTaller,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  listar(@Param('id', ParseUUIDPipe) id: string): Promise<Bahia[]> {
    return this.soporte.en(id, async () => [...(await this.bahias.listar())]);
  }

  @Post()
  crear(
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(motivoPanel)) { motivo }: ConMotivo,
    @Body(new ZodValidationPipe(crearBahia)) { nombre }: z.infer<typeof crearBahia>,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<Bahia> {
    return this.soporte.en(id, async () => {
      const resultado = await this.bahias.crear(nombre);
      if (!resultado.ok) throw errorHttp(resultado.error);
      await this.registrar(id, usuarioId, motivo, null, resultado.value);
      return resultado.value;
    });
  }

  @Patch(':bahiaId')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('bahiaId', ParseUUIDPipe) bahiaId: string,
    @Query(new ZodValidationPipe(motivoPanel)) { motivo }: ConMotivo,
    @Body(new ZodValidationPipe(actualizarBahia)) cambios: z.infer<typeof actualizarBahia>,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<Bahia> {
    return this.soporte.en(id, async () => {
      const antes = (await this.bahias.listar()).find((b) => b.id === bahiaId) ?? null;
      const resultado = await this.bahias.actualizar(bahiaId, cambios);
      if (!resultado.ok) throw errorHttp(resultado.error);
      await this.registrar(id, usuarioId, motivo, antes, resultado.value);
      return resultado.value;
    });
  }

  private registrar(
    id: string,
    usuarioId: string,
    motivo: string,
    antes: Bahia | null,
    despues: Bahia,
  ): Promise<void> {
    return this.soporte.registrar(id, usuarioId, 'CAMBIAR_BAHIA', {
      motivo,
      antes: antes && visible(antes),
      despues: visible(despues),
    });
  }
}

const visible = ({ nombre, activa }: Bahia) => ({ nombre, activa });
