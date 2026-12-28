import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  type HttpException,
  NotFoundException,
  Param,
  PayloadTooLargeException,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { PagoEnEnlace } from '@tallerlab/contracts';
import {
  PermitidoEnSoloLectura,
  Publico,
} from '../../../shared/infrastructure/auth/decoradores.js';
import { MAX_BYTES_IMAGEN } from '../../../shared/infrastructure/imagenes.js';
import { PagoPorEnlace } from '../application/pago-por-enlace.js';

/** Igual que la vista del enlace: público, así que no debe servir para probar tokens. */
const LIMITE_ENLACE = { default: { ttl: 60_000, limit: 30 } };
const NO_EXISTE = () => new NotFoundException('Este enlace ya no funciona');

const MENSAJES: Record<string, () => HttpException> = {
  NO_EXISTE,
  PROHIBIDO: NO_EXISTE,
  NO_ESTA_LISTA: () => new ConflictException('Tu vehículo todavía no está listo para pagar'),
  IMAGEN_MUY_GRANDE: () => new PayloadTooLargeException('El comprobante pesa más de 5 MB'),
  NO_ES_IMAGEN: () => new BadRequestException('Sube una imagen o un PDF del comprobante'),
};

function errorHttp(error: string): HttpException {
  const crear = MENSAJES[error];
  if (!crear) throw new Error(`Error sin traducción HTTP: ${error}`);
  return crear();
}

@Controller('publico/motos/:token/pago')
@Publico()
@PermitidoEnSoloLectura()
@Throttle(LIMITE_ENLACE)
export class PagoPorEnlaceController {
  constructor(private readonly pago: PagoPorEnlace) {}

  /** La orden lista para pagar, o vacío si no hay ninguna. */
  @Get()
  async pendiente(@Param('token') token: string): Promise<PagoEnEnlace | null> {
    const resultado = await this.pago.pendiente(token);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Put('comprobante')
  @HttpCode(204)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @UseInterceptors(
    FileInterceptor('comprobante', { limits: { fileSize: MAX_BYTES_IMAGEN, files: 1 } }),
  )
  async subirComprobante(
    @Param('token') token: string,
    @UploadedFile() archivo: Express.Multer.File | undefined,
  ): Promise<void> {
    if (!archivo) throw new BadRequestException('Adjunta el comprobante en el campo "comprobante"');
    const resultado = await this.pago.subirComprobante(token, archivo.buffer);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }
}
