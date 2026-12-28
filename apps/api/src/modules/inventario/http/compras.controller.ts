import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  PayloadTooLargeException,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { filtroCompras, nuevaCompra, type FiltroCompras } from '@tallerlab/contracts';
import { type UsuarioAutenticado, MAX_BYTES_IMAGEN } from '../../../shared/domain/index.js';
import { Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { RequiereFuncion } from '../../../shared/infrastructure/http/limites-plan.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { Compras } from '../application/compras.js';
import { COMPRAS, type ComprasRepositorio } from '../domain/compras.js';

const uuid = new ParseUUIDPipe();
const ERRORES = {
  PROVEEDOR_NO_EXISTE: () => new NotFoundException('Ese proveedor no existe'),
  REPUESTO_NO_EXISTE: () => new NotFoundException('Un repuesto de la factura no existe'),
  FACTURA_DUPLICADA: () =>
    new ConflictException('Ya se registró ese número de factura para este proveedor'),
  IMAGEN_MUY_GRANDE: () => new PayloadTooLargeException('El adjunto supera 5 MB'),
  NO_ES_IMAGEN: () => new BadRequestException('Adjunta una imagen o un PDF de la factura'),
};

function leerDatos(texto: unknown): unknown {
  if (typeof texto !== 'string') throw new BadRequestException('Envía los datos de la factura');
  try {
    return JSON.parse(texto);
  } catch {
    throw new BadRequestException('Los datos de la factura no tienen un formato válido');
  }
}

@Controller('inventario/compras')
@RequiereFuncion('INVENTARIO')
@Roles('ADMIN', 'RECEPCION')
export class ComprasController {
  constructor(
    private readonly compras: Compras,
    @Inject(COMPRAS) private readonly repo: ComprasRepositorio,
  ) {}

  @Post()
  @UseInterceptors(FileInterceptor('archivo', { limits: { files: 1, fileSize: MAX_BYTES_IMAGEN } }))
  async registrar(
    @Body('datos') datos: unknown,
    @UploadedFile() archivo: Express.Multer.File | undefined,
    @UsuarioActual() actor: UsuarioAutenticado,
  ) {
    const entrada = nuevaCompra.safeParse(leerDatos(datos));
    if (!entrada.success) {
      throw new BadRequestException(
        entrada.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      );
    }
    const resultado = await this.compras.registrar(actor.id, entrada.data, archivo?.buffer);
    if (!resultado.ok) throw ERRORES[resultado.error]();
    return resultado.value;
  }

  @Get()
  listar(@Query(new ZodValidationPipe(filtroCompras)) filtro: FiltroCompras) {
    return this.repo.listar(filtro);
  }

  @Get('pedido-sugerido')
  pedidos() {
    return this.repo.pedidos();
  }

  @Get(':id')
  async buscar(@Param('id', uuid) id: string) {
    const encontrada = await this.repo.buscar(id);
    if (!encontrada) throw new NotFoundException('Esa factura no existe');
    return encontrada;
  }

  @Get(':id/archivo')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async abrirArchivo(@Param('id', uuid) id: string) {
    const archivo = await this.compras.abrirArchivo(id);
    if (!archivo) throw new NotFoundException('No hay un adjunto para esa factura');
    const extension = archivo.contentType === 'application/pdf' ? 'pdf' : 'webp';
    return new StreamableFile(archivo.bytes, {
      type: archivo.contentType,
      disposition: `attachment; filename="factura.${extension}"`,
    });
  }

  @Patch(':id/pago')
  async pagar(@Param('id', uuid) id: string, @UsuarioActual() actor: UsuarioAutenticado) {
    const encontrada = await this.repo.pagar(id, actor.id);
    if (!encontrada) throw new NotFoundException('Esa factura no existe');
    return encontrada;
  }
}
