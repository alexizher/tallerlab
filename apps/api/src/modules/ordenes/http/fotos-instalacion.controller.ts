import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  type HttpException,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Put,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { type FotosInstalacion, momentoFoto, type MomentoFoto } from '@tallerlab/contracts';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { MAX_BYTES_IMAGEN } from '../../../shared/infrastructure/imagenes.js';
import {
  type ErrorFotoInstalacion,
  GestionarFotosInstalacion,
} from '../application/fotos-instalacion.js';

/** Procesar una imagen es pesado. Alcanza para las dos fotos de varios repuestos seguidos. */
const LIMITE_SUBIDA = { default: { ttl: 60_000, limit: 20 } };

const MENSAJES: Record<ErrorFotoInstalacion, () => HttpException> = {
  NO_EXISTE: () => new NotFoundException('Esa foto o ese repuesto no existe'),
  PROHIBIDO: () => new ForbiddenException('No tienes acceso a esta orden'),
  ORDEN_CERRADA: () =>
    new ConflictException('La orden ya está cerrada: las fotos quedan como respaldo'),
  IMAGEN_MUY_GRANDE: () => new PayloadTooLargeException('La foto pesa más de 5 MB'),
  NO_ES_IMAGEN: () => new BadRequestException('El archivo no es una imagen'),
};

@Controller('ordenes/:id/repuestos')
export class FotosInstalacionController {
  constructor(private readonly gestion: GestionarFotosInstalacion) {}

  /** Los repuestos de la orden con las fotos que tengan: personal y dueño. */
  @Get('fotos')
  async listar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<readonly FotosInstalacion[]> {
    const resultado = await this.gestion.listar(actor, id);
    if (!resultado.ok) throw MENSAJES[resultado.error]();
    return resultado.value;
  }

  @Get(':lineaId/fotos/:momento')
  @Header('Cache-Control', 'private, max-age=300')
  async leer(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('lineaId', new ParseUUIDPipe()) lineaId: string,
    @Param('momento', new ZodValidationPipe(momentoFoto)) momento: MomentoFoto,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<StreamableFile> {
    const resultado = await this.gestion.leer(actor, id, lineaId, momento);
    if (!resultado.ok) throw MENSAJES[resultado.error]();
    return new StreamableFile(resultado.value.bytes, { type: resultado.value.contentType });
  }

  /** Multipart con la imagen en el campo "foto". Si ya había una, la reemplaza. */
  @Put(':lineaId/fotos/:momento')
  @HttpCode(204)
  @Roles('ADMIN', 'MECANICO')
  @Throttle(LIMITE_SUBIDA)
  @UseInterceptors(FileInterceptor('foto', { limits: { fileSize: MAX_BYTES_IMAGEN, files: 1 } }))
  async guardar(
    @Param('id', new ParseUUIDPipe()) ordenId: string,
    @Param('lineaId', new ParseUUIDPipe()) lineaId: string,
    @Param('momento', new ZodValidationPipe(momentoFoto)) momento: MomentoFoto,
    @UploadedFile() archivo: Express.Multer.File | undefined,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    if (!archivo) throw new BadRequestException('Adjunta la imagen en el campo "foto"');
    const resultado = await this.gestion.guardar(
      actor,
      { ordenId, lineaId, momento },
      archivo.buffer,
    );
    if (!resultado.ok) throw MENSAJES[resultado.error]();
  }
}
