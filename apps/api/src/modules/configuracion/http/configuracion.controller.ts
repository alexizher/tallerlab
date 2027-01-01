import {
  BadRequestException,
  Delete,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Patch,
  Post,
  Put,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  cambiarHorario,
  type ActualizarConfiguracion,
  actualizarConfiguracion,
  type ConfiguracionTaller as Vista,
  type DatosPagoTaller,
  type OmitirPasos,
  omitirPasos,
  type PrimerosPasos as VistaPrimerosPasos,
  puedeRecibirReservas,
  type VitrinaTaller,
} from '@tallerlab/contracts';
import type { z } from 'zod';
import { Publico, Roles } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { MAX_BYTES_IMAGEN } from '../../../shared/infrastructure/imagenes.js';
import { Bahias } from '../application/bahias.js';
import { PrimerosPasos } from '../application/primeros-pasos.js';
import { ConfiguracionTaller } from '../application/configuracion-taller.js';
import { errorHttp } from './errores.js';

@Controller('configuracion')
export class ConfiguracionController {
  constructor(
    private readonly configuracion: ConfiguracionTaller,
    private readonly bahias: Bahias,
    private readonly primerosPasos: PrimerosPasos,
  ) {}

  /** Lo que le falta a un taller nuevo para quedar listo. */
  @Get('primeros-pasos')
  @Roles('ADMIN')
  obtenerPrimerosPasos(): Promise<VistaPrimerosPasos> {
    return this.primerosPasos.obtener();
  }

  @Post('primeros-pasos/omitir')
  @HttpCode(200)
  @Roles('ADMIN')
  omitirPrimerosPasos(
    @Body(new ZodValidationPipe(omitirPasos)) { pasos }: OmitirPasos,
  ): Promise<VistaPrimerosPasos> {
    return this.primerosPasos.omitir(pasos);
  }

  /** Cualquier usuario con sesión: el cliente necesita la llave y el banco para pagar. */
  @Get()
  obtener(): Promise<Vista> {
    return this.configuracion.obtener();
  }

  /** Sin sesión, para pagar desde el enlace de la moto: solo llave, banco y si hay QR. */
  @Get('pago')
  @Publico()
  async datosPago(): Promise<DatosPagoTaller> {
    const { llaveBreb, banco, tieneQr } = await this.configuracion.obtener();
    return { llaveBreb, banco, tieneQr };
  }

  /** Sin sesión, para la página de inicio y la política de privacidad. */
  @Get('vitrina')
  @Publico()
  async vitrina(): Promise<VitrinaTaller> {
    const [c, bahias] = await Promise.all([this.configuracion.obtener(), this.bahias.listar()]);
    // Los datos del responsable son públicos por ley: van en la política de privacidad.
    return {
      nombre: c.nombre,
      vehiculos: c.vehiculos,
      razonSocial: c.razonSocial,
      nit: c.nit,
      correoContacto: c.correoContacto,
      direccion: c.direccion,
      whatsapp: c.whatsapp,
      horario: c.horario,
      logoUrl: c.logoUrl,
      colorPrimario: c.colorPrimario,
      colorSecundario: c.colorSecundario,
      ingresoTitulo: c.ingresoTitulo,
      ingresoTexto: c.ingresoTexto,
      recibeReservas: puedeRecibirReservas(c.horario, bahias.filter((b) => b.activa).length),
      recibeBreb: c.tieneQr || c.llaveBreb !== null,
    };
  }

  @Patch()
  @Roles('ADMIN')
  actualizar(
    @Body(new ZodValidationPipe(actualizarConfiguracion)) cambios: ActualizarConfiguracion,
  ): Promise<Vista> {
    return this.configuracion.actualizar(cambios);
  }

  /** El mecánico maneja su agenda: puede cambiar el horario, no los datos del taller. */
  @Put('horario')
  @Roles('ADMIN', 'MECANICO')
  cambiarHorario(
    @Body(new ZodValidationPipe(cambiarHorario)) cuerpo: z.infer<typeof cambiarHorario>,
  ): Promise<Vista> {
    return this.configuracion.actualizar({ horario: cuerpo.horario });
  }

  @Put('qr')
  @Roles('ADMIN')
  @UseInterceptors(FileInterceptor('qr', { limits: { fileSize: MAX_BYTES_IMAGEN, files: 1 } }))
  async subirQr(@UploadedFile() archivo: Express.Multer.File | undefined): Promise<Vista> {
    if (!archivo) throw new BadRequestException('Adjunta la imagen del QR en el campo "qr"');
    const resultado = await this.configuracion.subirQr(archivo.buffer);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Put('logo')
  @Roles('ADMIN')
  @UseInterceptors(FileInterceptor('logo', { limits: { fileSize: MAX_BYTES_IMAGEN, files: 1 } }))
  async subirLogo(@UploadedFile() archivo: Express.Multer.File | undefined): Promise<Vista> {
    if (!archivo) throw new BadRequestException('Adjunta la imagen en el campo "logo"');
    const resultado = await this.configuracion.subirLogo(archivo.buffer);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Delete('logo')
  @Roles('ADMIN')
  borrarLogo(): Promise<Vista> {
    return this.configuracion.borrarLogo();
  }

  @Get('logo')
  @Publico()
  @Header('Cache-Control', 'public, max-age=60')
  async leerLogo(): Promise<StreamableFile> {
    const logo = await this.configuracion.leerLogo();
    if (!logo) throw new NotFoundException('El taller todavía no ha subido el logo');
    return new StreamableFile(logo.bytes, { type: logo.contentType });
  }

  /** Público: el QR del banco es para que cualquiera le pague al taller. */
  @Get('qr')
  @Publico()
  @Header('Cache-Control', 'public, max-age=300')
  async leerQr(): Promise<StreamableFile> {
    const qr = await this.configuracion.leerQr();
    if (!qr) throw new NotFoundException('El taller todavía no ha subido el QR de Bre-B');
    return new StreamableFile(qr.bytes, { type: qr.contentType });
  }
}
