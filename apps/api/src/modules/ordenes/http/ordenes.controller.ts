import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  type HttpException,
  NotFoundException,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Post,
  ServiceUnavailableException,
  Put,
  Query,
  Patch,
  UploadedFile,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { AnyFilesInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import {
  ajusteVidaRepuesto,
  type AjusteVidaRepuesto,
  type AjusteRegreso,
  ajusteRegreso,
  type RegresoServicio,
  type VidaRepuestoOrden,
  asignarMecanico,
  type ConsultaEntregadas,
  consultaEntregadas,
  type OrdenEntregada,
  type MecanicoAsignable,
  type OrdenEnTablero,
  respuestaEncuesta,
  MAX_FOTOS_PROPUESTA,
  nuevaPropuesta,
  nuevoRepuestoOrden,
  type PropuestaRepuesto,
  recepcionMoto,
  type ReciboOrden,
  registrarDevolucion,
  registrarPago,
  type ResumenOrden,
  type ResumenPagos,
  transicionOrden,
  type Pagina,
} from '@tallerlab/contracts';
import type { z } from 'zod';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { VidaRepuestos } from '../application/vida-repuestos.js';
import { CambiarEstadoOrden } from '../application/cambiar-estado-orden.js';
import { ResponderEncuesta } from '../application/responder-encuesta.js';
import { AsignarMecanico } from '../application/asignar-mecanico.js';
import { ListarOrdenes } from '../application/listar-ordenes.js';
import { ConsultarPropuestas } from '../application/consultar-propuestas.js';
import { CierreOrden } from '../application/cierre-orden.js';
import { DevolverSaldo } from '../application/devolver-saldo.js';
import { ProponerRepuesto } from '../application/proponer-repuesto.js';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import {
  PermitidoEnSoloLectura,
  Roles,
  UsuarioActual,
} from '../../../shared/infrastructure/auth/decoradores.js';
import { MAX_BYTES_IMAGEN } from '../../../shared/infrastructure/imagenes.js';
import { ConsultarOrden } from '../application/consultar-orden.js';
import { ConsultarRecibo } from '../application/consultar-recibo.js';
import { RecibirMoto } from '../application/recibir-moto.js';

/** Subir un comprobante es pesado (se procesa la imagen): pocas veces por minuto. */
const LIMITE_SUBIDA_COMPROBANTE = { default: { ttl: 60_000, limit: 5 } };

const MAX_ARCHIVOS = 21;

const MENSAJES: Record<string, () => HttpException> = {
  NO_EXISTE: () => new NotFoundException('No existe'),
  PROHIBIDO: () => new ForbiddenException('Esta orden no es de tu vehículo'),
  REPUESTO_NO_EXISTE: () =>
    new BadRequestException('Ese repuesto no está en el inventario del taller'),
  MOTO_NO_EXISTE: () => new NotFoundException('Ese vehículo no existe'),
  RESERVA_NO_VALIDA: () => new ConflictException('La reserva no está activa o es de otro vehículo'),
  COTIZACION_NO_CONVERTIBLE: () =>
    new ConflictException('La cotización no está aceptada para este vehículo o ya se convirtió.'),
  PAQUETE_NO_DISPONIBLE: () => new BadRequestException('Ese servicio no está disponible'),
  NIVEL_INVALIDO: () => new BadRequestException('Revisa el nivel de gasolina'),
  KM_MENOR_AL_REGISTRADO: () =>
    new BadRequestException('El kilometraje no puede ser menor al último registrado'),
  DANO_SIN_FOTO: () => new BadRequestException('Cada daño necesita su foto'),
  FOTO_SIN_PUNTO: () => new BadRequestException('Hay una foto sin punto del checklist'),
  VERSION_DESACTUALIZADA: () =>
    new ConflictException('Otra persona cambió esta orden. Recarga para ver el estado actual.'),
  TRANSICION_INVALIDA: () =>
    new ConflictException('La orden no puede pasar a ese estado desde el actual'),
  SIN_FOTOS: () => new BadRequestException('Adjunta al menos una foto de la evidencia'),
  DEMASIADAS_FOTOS: () =>
    new BadRequestException(`Máximo ${MAX_FOTOS_PROPUESTA} fotos por repuesto`),
  NO_ESTA_LISTA: () => new ConflictException('La orden todavía no está lista para pagar'),
  FALTA_COMPROBANTE: () =>
    new ConflictException('Para registrar un pago Bre-B, el cliente primero sube el comprobante'),
  STOCK_INSUFICIENTE: () =>
    new ConflictException(
      'Falta stock de un repuesto. Registra la entrada o un ajuste y reintenta.',
    ),
  FIRMA_INVALIDA: () => new BadRequestException('Falta la firma del cliente'),
  IMAGEN_MUY_GRANDE: () => new PayloadTooLargeException('Una foto pesa más de 5 MB'),
  NO_ES_IMAGEN: () => new BadRequestException('Uno de los archivos no es una imagen'),
  NO_ENTREGADA: () => new ConflictException('La encuesta se responde cuando recibes el vehículo'),
  YA_RESPONDIDA: () => new ConflictException('Ya calificaste esta orden'),
  ESTRELLAS_INVALIDAS: () => new BadRequestException('Califica de 1 a 5 estrellas'),
  MECANICO_NO_VALIDO: () => new BadRequestException('Ese usuario no es un mecánico activo'),
  ORDEN_CERRADA: () => new ConflictException('La orden ya está cerrada'),
  VALOR_INVALIDO: () => new BadRequestException('El valor a devolver debe ser mayor que cero'),
  SIN_SALDO_A_FAVOR: () => new ConflictException('Esta orden no tiene saldo a favor del cliente'),
  SUPERA_SALDO_A_FAVOR: () =>
    new ConflictException('No puedes devolver más de lo que hay a favor del cliente'),
  OCUPADO: () => new ServiceUnavailableException('La orden está muy ocupada. Intenta de nuevo.'),
};

function errorHttp(error: string): HttpException {
  const crear = MENSAJES[error];
  if (!crear) throw new Error(`Error sin traducción HTTP: ${error}`);
  return crear();
}

@Controller('ordenes')
export class OrdenesController {
  constructor(
    private readonly recibir: RecibirMoto,
    private readonly vidas: VidaRepuestos,
    private readonly consultar: ConsultarOrden,
    private readonly cambiarEstado: CambiarEstadoOrden,
    private readonly listar: ListarOrdenes,
    private readonly proponer: ProponerRepuesto,
    private readonly consultarPropuestas: ConsultarPropuestas,
    private readonly cierre: CierreOrden,
    private readonly devolver: DevolverSaldo,
    private readonly encuesta: ResponderEncuesta,
    private readonly asignar: AsignarMecanico,
    private readonly recibos: ConsultarRecibo,
  ) {}

  /** Mecánicos que el admin puede asignar. Va antes de ':id' para que no lo tome como orden. */
  @Get('mecanicos')
  @Roles('ADMIN')
  async mecanicos(): Promise<MecanicoAsignable[]> {
    return [...(await this.asignar.mecanicos())];
  }

  /** Historial de entregadas. Va antes de ':id' para que no lo tome como orden. */
  @Get('entregadas')
  @Roles('ADMIN', 'RECEPCION')
  entregadas(
    @Query(new ZodValidationPipe(consultaEntregadas)) consulta: ConsultaEntregadas,
  ): Promise<Pagina<OrdenEntregada>> {
    return this.listar.entregadas(consulta);
  }

  @Patch(':id/mecanico')
  @Roles('ADMIN')
  async asignarMecanico(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(asignarMecanico)) dto: z.infer<typeof asignarMecanico>,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<ResumenOrden> {
    const resultado = await this.asignar.ejecutar({ ordenId: id, ...dto });
    if (!resultado.ok) throw errorHttp(resultado.error);
    return this.resumenDe(actor, id);
  }

  /** El cliente sube la captura o el PDF de su transferencia, en el campo "comprobante". */
  @Put(':id/comprobante')
  @PermitidoEnSoloLectura()
  @HttpCode(204)
  @Throttle(LIMITE_SUBIDA_COMPROBANTE)
  @UseInterceptors(
    FileInterceptor('comprobante', { limits: { fileSize: MAX_BYTES_IMAGEN, files: 1 } }),
  )
  async subirComprobante(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UploadedFile() archivo: Express.Multer.File | undefined,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    if (!archivo) throw new BadRequestException('Adjunta el comprobante en el campo "comprobante"');
    const resultado = await this.cierre.subirComprobante(actor, id, archivo.buffer);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  @Get(':id/comprobante')
  @Header('Cache-Control', 'private, max-age=300')
  // Lo sube el cliente: si es un PDF, que no corra nada en el origen de la app.
  @Header('Content-Security-Policy', "sandbox; default-src 'none'")
  async comprobante(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<StreamableFile> {
    const resultado = await this.cierre.leerComprobante(actor, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    const { bytes, contentType } = resultado.value;
    return new StreamableFile(bytes, {
      type: contentType,
      disposition:
        contentType === 'application/pdf' ? 'attachment; filename="comprobante.pdf"' : 'inline',
    });
  }

  /** Opcional: el cliente califica la orden después de recibir la moto. */
  @Post(':id/encuesta')
  @Roles('CLIENTE')
  async responderEncuesta(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(respuestaEncuesta)) dto: z.infer<typeof respuestaEncuesta>,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<ResumenOrden> {
    const resultado = await this.encuesta.ejecutar(actor, id, dto);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return this.resumenDe(actor, id);
  }

  /** Lo pagado y el saldo de la orden: personal y dueño. */
  @Get(':id/pagos')
  async pagos(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<ResumenPagos> {
    const resultado = await this.cierre.pagos(actor, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Post(':id/pago')
  @PermitidoEnSoloLectura()
  @Roles('ADMIN', 'RECEPCION')
  async pagar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(registrarPago)) dto: z.infer<typeof registrarPago>,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<ResumenOrden> {
    const resultado = await this.cierre.registrarPago(actor, id, dto);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return this.resumenDe(actor, id);
  }

  /** Mostrador deja constancia del saldo a favor que devolvió al cliente. Devuelve los pagos al día. */
  @Post(':id/devolucion')
  @PermitidoEnSoloLectura()
  @Roles('ADMIN', 'RECEPCION')
  async devolverSaldo(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(registrarDevolucion)) dto: z.infer<typeof registrarDevolucion>,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<ResumenPagos> {
    const resultado = await this.devolver.ejecutar(actor, id, dto);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  /** Multipart: "firma" (imagen) y "version". */
  @Post(':id/entrega')
  @PermitidoEnSoloLectura()
  @Roles('ADMIN', 'RECEPCION')
  @UseInterceptors(FileInterceptor('firma', { limits: { fileSize: MAX_BYTES_IMAGEN, files: 1 } }))
  async entregar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UploadedFile() firma: Express.Multer.File | undefined,
    @Body('version') version: unknown,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<ResumenOrden> {
    if (!firma) throw errorHttp('FIRMA_INVALIDA');
    const resultado = await this.cierre.entregar(actor, id, firma.buffer, Number(version));
    if (!resultado.ok) throw errorHttp(resultado.error);
    return this.resumenDe(actor, id);
  }

  private async resumenDe(actor: UsuarioAutenticado, id: string): Promise<ResumenOrden> {
    const resumen = await this.consultar.resumen(actor, id);
    if (!resumen.ok) throw errorHttp(resumen.error);
    return resumen.value;
  }

  @Post(':id/repuestos')
  @Roles('ADMIN', 'MECANICO')
  async agregarRepuesto(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() cuerpo: unknown,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<ResumenOrden> {
    const datos = nuevoRepuestoOrden.safeParse(cuerpo);
    if (!datos.success) throw new BadRequestException(datos.error.issues.map((i) => i.message));
    const resultado = await this.proponer.agregarAOrden(actor, id, datos.data);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return this.resumenDe(actor, id);
  }

  /** Multipart: "datos" (JSON) y de 1 a 6 fotos en "foto_<i>". */
  @Post(':id/propuestas')
  @Roles('ADMIN', 'MECANICO')
  @UseInterceptors(
    AnyFilesInterceptor({ limits: { fileSize: MAX_BYTES_IMAGEN, files: MAX_FOTOS_PROPUESTA + 1 } }),
  )
  async proponerRepuesto(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body('datos') datosJson: unknown,
    @UploadedFiles() archivos: Express.Multer.File[] = [],
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<{ id: string }> {
    const datos = nuevaPropuesta.safeParse(parsearJson(datosJson));
    if (!datos.success) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Datos inválidos',
        campos: datos.error.issues.map((i) => i.path.join('.')),
      });
    }
    const fotos = archivos.filter((a) => /^foto_\d+$/.test(a.fieldname)).map((a) => a.buffer);
    const resultado = await this.proponer.ejecutar(actor, id, datos.data, fotos);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return { id: resultado.value };
  }

  @Get(':id/propuestas')
  async propuestas(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<PropuestaRepuesto[]> {
    const resultado = await this.consultarPropuestas.listar(actor, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return [...resultado.value];
  }

  @Get(':id/propuestas/:propuestaId/fotos/:indice')
  @Header('Cache-Control', 'private, max-age=300')
  async fotoPropuesta(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('propuestaId', new ParseUUIDPipe()) propuestaId: string,
    @Param('indice', new ParseIntPipe()) indice: number,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<StreamableFile> {
    const resultado = await this.consultarPropuestas.foto(actor, id, propuestaId, indice);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return new StreamableFile(resultado.value.bytes, { type: resultado.value.contentType });
  }

  /** Tablero del taller (el mecánico solo ve las suyas), o las órdenes abiertas del cliente. */
  @Get()
  async tablero(@UsuarioActual() actor: UsuarioAutenticado): Promise<OrdenEnTablero[]> {
    return [...(await this.listar.ejecutar(actor))];
  }

  @Post(':id/transiciones')
  @PermitidoEnSoloLectura()
  @Roles('ADMIN', 'RECEPCION', 'MECANICO')
  async transicion(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(transicionOrden)) dto: z.infer<typeof transicionOrden>,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<ResumenOrden> {
    const cambio = await this.cambiarEstado.ejecutar({ actor, ordenId: id, ...dto });
    if (!cambio.ok) throw errorHttp(cambio.error);
    const resumen = await this.consultar.resumen(actor, id);
    if (!resumen.ok) throw errorHttp(resumen.error);
    return resumen.value;
  }

  /** Multipart: "datos" (JSON), "firma" (imagen) y "foto_<i>" por punto del checklist. */
  @Post('recepcion')
  @HttpCode(201)
  @Roles('ADMIN', 'RECEPCION')
  @UseInterceptors(
    AnyFilesInterceptor({ limits: { fileSize: MAX_BYTES_IMAGEN, files: MAX_ARCHIVOS } }),
  )
  async recepcion(
    @Body('datos') datosJson: unknown,
    @UsuarioActual() actor: UsuarioAutenticado,
    @UploadedFiles() archivos: Express.Multer.File[] = [],
  ): Promise<{ id: string; numero: number }> {
    const datos = recepcionMoto.safeParse(parsearJson(datosJson));
    if (!datos.success) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Datos inválidos',
        campos: datos.error.issues.map((i) => i.path.join('.')),
      });
    }
    const firma = archivos.find((a) => a.fieldname === 'firma');
    if (!firma) throw errorHttp('FIRMA_INVALIDA');
    const fotos = new Map<number, Buffer>();
    for (const archivo of archivos) {
      const indice = /^foto_(\d+)$/.exec(archivo.fieldname)?.[1];
      if (indice !== undefined) fotos.set(Number(indice), archivo.buffer);
    }

    const resultado = await this.recibir.ejecutar(actor, datos.data, {
      firma: firma.buffer,
      fotos,
    });
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Get(':id/repuestos/vida')
  @Roles('ADMIN', 'MECANICO', 'RECEPCION')
  async vidasRepuestos(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<readonly VidaRepuestoOrden[]> {
    const resultado = await this.vidas.listar(actor, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Put(':id/repuestos/:lineaId/vida')
  @HttpCode(204)
  @Roles('ADMIN', 'MECANICO')
  async guardarVida(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('lineaId', new ParseUUIDPipe()) lineaId: string,
    @Body(new ZodValidationPipe(ajusteVidaRepuesto)) dto: AjusteVidaRepuesto,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.vidas.guardar(actor, id, lineaId, dto);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  /** Cuándo debe volver el vehículo por cada servicio. */
  @Get(':id/servicios/regreso')
  @Roles('ADMIN', 'MECANICO', 'RECEPCION')
  async regresosServicios(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<readonly RegresoServicio[]> {
    const resultado = await this.vidas.listarRegresos(actor, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Put(':id/servicios/:lineaId/regreso')
  @HttpCode(204)
  @Roles('ADMIN', 'MECANICO')
  async guardarRegreso(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('lineaId', new ParseUUIDPipe()) lineaId: string,
    @Body(new ZodValidationPipe(ajusteRegreso)) dto: AjusteRegreso,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.vidas.guardarRegreso(actor, id, lineaId, dto);
    if (!resultado.ok) throw errorHttp(resultado.error);
  }

  @Get(':id')
  async resumen(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<ResumenOrden> {
    const resultado = await this.consultar.resumen(actor, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  /** Recibo de la orden entregada, para pantalla, tirilla o PDF. */
  @Get(':id/recibo')
  async recibo(
    @Param('id', new ParseUUIDPipe()) id: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<ReciboOrden> {
    const resultado = await this.recibos.paraUsuario(actor, id);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Get(':id/firma')
  @Header('Cache-Control', 'private, max-age=300')
  firma(@Param('id', new ParseUUIDPipe()) id: string, @UsuarioActual() actor: UsuarioAutenticado) {
    return this.archivo(actor, id, 'firma');
  }

  @Get(':id/checklist/:indice/foto')
  @Header('Cache-Control', 'private, max-age=300')
  foto(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('indice', new ParseIntPipe()) indice: number,
    @UsuarioActual() actor: UsuarioAutenticado,
  ) {
    return this.archivo(actor, id, indice);
  }

  private async archivo(
    actor: UsuarioAutenticado,
    id: string,
    cual: 'firma' | number,
  ): Promise<StreamableFile> {
    const resultado = await this.consultar.archivo(actor, id, cual);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return new StreamableFile(resultado.value.bytes, { type: resultado.value.contentType });
  }
}

function parsearJson(valor: unknown): unknown {
  if (typeof valor !== 'string') return undefined;
  try {
    return JSON.parse(valor);
  } catch {
    return undefined;
  }
}
