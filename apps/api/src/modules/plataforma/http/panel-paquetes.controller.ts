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
import {
  actualizarPaquete,
  crearPaquete,
  motivoPanel,
  type PaqueteServicio,
} from '@tallerlab/contracts';
import type { z } from 'zod';
import { Publico } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { errorHttp, Paquetes } from '../../configuracion/index.js';
import { AdministradorPlataforma, PanelPlataformaGuard } from './panel-plataforma.guard.js';
import { SoporteTaller } from './soporte-taller.js';

type ConMotivo = z.infer<typeof motivoPanel>;

/** Los paquetes de servicio de un taller desde su ficha. */
@Controller('plataforma/admin/talleres/:id/paquetes')
@Publico()
@UseGuards(PanelPlataformaGuard)
export class PanelPaquetesController {
  constructor(
    private readonly paquetes: Paquetes,
    private readonly soporte: SoporteTaller,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  listar(@Param('id', ParseUUIDPipe) id: string): Promise<PaqueteServicio[]> {
    return this.soporte.en(id, () => this.todos());
  }

  @Post()
  crear(
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(motivoPanel)) { motivo }: ConMotivo,
    @Body(new ZodValidationPipe(crearPaquete)) datos: z.infer<typeof crearPaquete>,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<PaqueteServicio> {
    return this.soporte.en(id, async () => {
      const resultado = await this.paquetes.crear(datos);
      if (!resultado.ok) throw errorHttp(resultado.error);
      const despues = aRespuesta(resultado.value);
      await this.soporte.registrar(id, usuarioId, 'CAMBIAR_PAQUETE', {
        motivo,
        antes: null,
        despues: { nombre: despues.nombre, precioManoObra: despues.precioManoObra },
      });
      return despues;
    });
  }

  @Patch(':paqueteId')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('paqueteId', ParseUUIDPipe) paqueteId: string,
    @Query(new ZodValidationPipe(motivoPanel)) { motivo }: ConMotivo,
    @Body(new ZodValidationPipe(actualizarPaquete)) cambios: z.infer<typeof actualizarPaquete>,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<PaqueteServicio> {
    return this.soporte.en(id, async () => {
      const antes = (await this.todos()).find((p) => p.id === paqueteId) ?? null;
      const resultado = await this.paquetes.actualizar(paqueteId, cambios);
      if (!resultado.ok) throw errorHttp(resultado.error);
      const despues = aRespuesta(resultado.value);
      await this.soporte.registrar(id, usuarioId, 'CAMBIAR_PAQUETE', {
        motivo,
        paquete: despues.nombre,
        antes,
        despues,
      });
      return despues;
    });
  }

  private async todos(): Promise<PaqueteServicio[]> {
    return (await this.paquetes.listar(false)).map(aRespuesta);
  }
}

type PaqueteLeido = Awaited<ReturnType<Paquetes['listar']>>[number];

function aRespuesta(p: PaqueteLeido): PaqueteServicio {
  return { ...p, revisiones: [...p.revisiones], repuestos: [...p.repuestos] };
}
