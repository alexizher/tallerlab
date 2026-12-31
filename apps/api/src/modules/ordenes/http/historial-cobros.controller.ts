import { Controller, Get, Header, NotFoundException, Query } from '@nestjs/common';
import {
  type ConsultaHistorialCobros,
  consultaHistorialCobros,
  type HistorialCobros,
} from '@tallerlab/contracts';
import { Roles } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { ConsultarHistorialCobros } from '../application/consultar-historial-cobros.js';

@Controller('historial-cobros')
export class HistorialCobrosController {
  constructor(private readonly historial: ConsultarHistorialCobros) {}

  @Get()
  @Roles('ADMIN', 'RECEPCION', 'MECANICO')
  @Header('Cache-Control', 'no-store')
  async consultar(
    @Query(new ZodValidationPipe(consultaHistorialCobros)) consulta: ConsultaHistorialCobros,
  ): Promise<HistorialCobros> {
    const resultado = await this.historial.ejecutar(consulta);
    if (!resultado.ok) throw new NotFoundException('Ese vehículo no existe.');
    return resultado.value;
  }
}
