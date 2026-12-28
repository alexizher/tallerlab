import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  type HttpException,
  NotFoundException,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Post,
  Put,
  ServiceUnavailableException,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { decisionPropuesta, type PropuestaEnEnlace } from '@tallerlab/contracts';
import type { z } from 'zod';
import {
  PermitidoEnSoloLectura,
  Publico,
} from '../../../shared/infrastructure/auth/decoradores.js';
import { MAX_BYTES_IMAGEN } from '../../../shared/infrastructure/imagenes.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { PropuestasPorEnlace } from '../application/propuestas-por-enlace.js';

/** Igual que la vista del enlace: público, así que no debe servir para probar tokens. */
const LIMITE_ENLACE = { default: { ttl: 60_000, limit: 30 } };

const MENSAJES: Record<string, () => HttpException> = {
  NO_EXISTE: () => new NotFoundException('Este enlace o este repuesto ya no existe'),
  PROHIBIDO: () => new NotFoundException('Este enlace o este repuesto ya no existe'),
  YA_RESUELTA: () => new ConflictException('Este repuesto ya fue decidido'),
  PRECIO_CAMBIO: () =>
    new ConflictException(
      'El taller cambió este repuesto. Revisa el valor nuevo antes de aprobar.',
    ),
  NO_ESPERA_PAGO: () => new ConflictException('Este repuesto no está esperando un pago'),
  IMAGEN_MUY_GRANDE: () => new PayloadTooLargeException('El comprobante pesa más de 5 MB'),
  NO_ES_IMAGEN: () => new BadRequestException('Sube una imagen o un PDF del comprobante'),
  OCUPADO: () => new ServiceUnavailableException('La orden está muy ocupada. Intenta de nuevo.'),
};

function errorHttp(error: string): HttpException {
  const crear = MENSAJES[error];
  if (!crear) throw new Error(`Error sin traducción HTTP: ${error}`);
  return crear();
}

@Controller('publico/motos/:token/propuestas')
@Publico()
@PermitidoEnSoloLectura()
@Throttle(LIMITE_ENLACE)
export class PropuestasPorEnlaceController {
  constructor(private readonly propuestas: PropuestasPorEnlace) {}

  @Get()
  async listar(@Param('token') token: string): Promise<readonly PropuestaEnEnlace[]> {
    const resultado = await this.propuestas.listar(token);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Get(':id/fotos/:indice')
  async foto(
    @Param('token') token: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('indice', ParseIntPipe) indice: number,
  ): Promise<StreamableFile> {
    const resultado = await this.propuestas.foto(token, id, indice);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return new StreamableFile(resultado.value.bytes, { type: resultado.value.contentType });
  }

  @Post(':id/decision')
  @HttpCode(204)
  async decidir(
    @Param('token') token: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(decisionPropuesta)) dto: z.infer<typeof decisionPropuesta>,
  ): Promise<void> {
    const resultado = await this.propuestas.decidir(token, id, dto.aprobar, dto.totalVisto);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  /** Comprobante del anticipo, en el campo "comprobante". Reemplaza el anterior. */
  @Put(':id/comprobante')
  @HttpCode(204)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @UseInterceptors(
    FileInterceptor('comprobante', { limits: { fileSize: MAX_BYTES_IMAGEN, files: 1 } }),
  )
  async subirComprobante(
    @Param('token') token: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @UploadedFile() archivo: Express.Multer.File | undefined,
  ): Promise<void> {
    if (!archivo) throw new BadRequestException('Adjunta el comprobante en el campo "comprobante"');
    const resultado = await this.propuestas.subirComprobante(token, id, archivo.buffer);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }
}
