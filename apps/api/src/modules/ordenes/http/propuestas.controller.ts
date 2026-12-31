import { CambiarFotosPropuesta } from '../application/fotos-propuesta.js';
import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  type HttpException,
  NotFoundException,
  Param,
  Res,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Post,
  Patch,
  Put,
  ServiceUnavailableException,
  StreamableFile,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor, AnyFilesInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import {
  MAX_FOTOS_PROPUESTA,
  confirmacionAnticipo,
  correccionPropuesta,
  decisionPropuesta,
  rechazoComprobante,
  type CorreccionPropuesta,
} from '@tallerlab/contracts';
import type { z } from 'zod';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { MAX_BYTES_IMAGEN } from '../../../shared/infrastructure/imagenes.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { AnticipoPropuesta } from '../application/anticipo-propuesta.js';
import { RecibirPiezaCliente } from '../application/recibir-pieza-cliente.js';
import { ResolverPropuesta } from '../application/resolver-propuesta.js';
import { CorregirPropuesta } from '../application/corregir-propuesta.js';

const MENSAJES: Record<string, () => HttpException> = {
  SIN_FOTOS: () => new BadRequestException('Adjunta al menos una foto'),
  DEMASIADAS_FOTOS: () => new BadRequestException('Máximo seis fotos'),
  COMPROBANTE_PENDIENTE: () =>
    new ConflictException(
      'El cliente ya subió el comprobante. Revisa el anticipo antes de editar.',
    ),
  NO_EXISTE: () => new NotFoundException('Esa propuesta no existe'),
  PROHIBIDO: () => new ForbiddenException('Esta propuesta no es de tu vehículo'),
  YA_RESUELTA: () => new ConflictException('Esta propuesta ya fue decidida'),
  PRECIO_CAMBIO: () =>
    new ConflictException(
      'El taller cambió esta propuesta. Revisa el valor nuevo antes de aprobar.',
    ),
  ORDEN_CERRADA: () =>
    new ConflictException('La orden está pagada o cerrada, o los pagos superan el nuevo total'),
  PIEZA_CLIENTE_SIN_COBRO: () => new BadRequestException('La pieza del cliente tiene precio cero'),
  NO_LA_TRAE_EL_CLIENTE: () => new BadRequestException('Esta pieza no la trae el cliente'),
  PIEZA_YA_RECIBIDA: () => new ConflictException('Esta pieza ya está en el taller'),
  FALTA_MOTIVO: () => new BadRequestException('Explica por qué hace falta el repuesto'),
  NO_ESPERA_PAGO: () => new ConflictException('Esta propuesta no está esperando un pago'),
  FALTA_COMPROBANTE: () =>
    new ConflictException('El cliente todavía no subió el comprobante del anticipo'),
  COMPROBANTE_CAMBIO: () => new ConflictException('El comprobante cambió, revísalo de nuevo'),
  IMAGEN_MUY_GRANDE: () => new PayloadTooLargeException('El comprobante pesa más de 5 MB'),
  NO_ES_IMAGEN: () => new BadRequestException('Sube una imagen o un PDF del comprobante'),
  OCUPADO: () => new ServiceUnavailableException('La orden está muy ocupada. Intenta de nuevo.'),
};

@Controller('propuestas')
export class PropuestasController {
  constructor(
    private readonly resolver: ResolverPropuesta,
    private readonly anticipo: AnticipoPropuesta,
    private readonly corregir: CorregirPropuesta,
    private readonly fotos: CambiarFotosPropuesta,
    private readonly recibirPieza: RecibirPiezaCliente,
  ) {}

  @Post(':id/decision')
  @HttpCode(204)
  async decidir(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(decisionPropuesta)) dto: z.infer<typeof decisionPropuesta>,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.resolver.ejecutar(actor, id, dto.aprobar, false, dto.totalVisto);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  /** Mostrador marca que el cliente entregó la pieza que trae él. */
  @Post(':id/pieza-recibida')
  @HttpCode(204)
  @Roles('ADMIN', 'RECEPCION')
  async recibir(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.recibirPieza.ejecutar(actor, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  @Patch(':id')
  @HttpCode(204)
  @Roles('ADMIN', 'MECANICO')
  async editar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(correccionPropuesta)) cambios: CorreccionPropuesta,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.corregir.editar(actor, id, cambios);
    if (!resultado.ok) throw errorHttpPersonal(resultado.error);
  }

  @Put(':id/fotos')
  @Roles('ADMIN', 'MECANICO')
  @HttpCode(204)
  @UseInterceptors(
    AnyFilesInterceptor({ limits: { fileSize: MAX_BYTES_IMAGEN, files: MAX_FOTOS_PROPUESTA } }),
  )
  async cambiarFotos(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UploadedFiles() archivos: Express.Multer.File[] = [],
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.fotos.ejecutar(
      actor,
      id,
      archivos.map((f) => f.buffer),
    );
    if (!resultado.ok) throw errorHttpPersonal(resultado.error);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles('ADMIN')
  async retirar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.corregir.retirar(actor, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  /** El dueño con cuenta sube el comprobante del anticipo, en el campo "comprobante". */
  @Put(':id/comprobante')
  @Roles('CLIENTE')
  @HttpCode(204)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @UseInterceptors(
    FileInterceptor('comprobante', { limits: { fileSize: MAX_BYTES_IMAGEN, files: 1 } }),
  )
  async subirComprobante(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UploadedFile() archivo: Express.Multer.File | undefined,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    if (!archivo) throw new BadRequestException('Adjunta el comprobante en el campo "comprobante"');
    const resultado = await this.anticipo.subirComprobanteDelDueno(actor, id, archivo.buffer);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  @Get(':id/comprobante')
  async comprobante(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const resultado = await this.anticipo.leerComprobante(actor, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    const { bytes, contentType, clave } = resultado.value;
    // La clave identifica el archivo que mostrador revisó: se devuelve al confirmar.
    res.setHeader('X-Comprobante-Key', clave);
    return new StreamableFile(bytes, {
      type: contentType,
      disposition:
        contentType === 'application/pdf' ? 'attachment; filename="comprobante.pdf"' : 'inline',
    });
  }

  @Post(':id/anticipo/confirmar')
  @HttpCode(204)
  async confirmar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(confirmacionAnticipo)) dto: z.infer<typeof confirmacionAnticipo>,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.anticipo.confirmar(actor, id, dto);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  @Post(':id/anticipo/rechazar-comprobante')
  @HttpCode(204)
  async rechazarComprobante(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(rechazoComprobante)) dto: z.infer<typeof rechazoComprobante>,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.anticipo.rechazarComprobante(actor, id, dto.comprobanteKey);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  @Post(':id/anticipo/cancelar')
  @HttpCode(204)
  async cancelar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.anticipo.cancelar(actor, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }
}

function errorHttp(error: string): HttpException {
  const crear = MENSAJES[error];
  if (!crear) throw new Error(`Error sin traducción HTTP: ${error}`);
  return crear();
}

function errorHttpPersonal(error: string): HttpException {
  if (error === 'PRECIO_CAMBIO')
    return new ConflictException(
      'Alguien cambió este repuesto mientras lo editabas. Recarga y vuelve a intentar.',
    );
  if (error === 'PROHIBIDO') return new ForbiddenException('No estás asignado a esta orden.');
  return errorHttp(error);
}
