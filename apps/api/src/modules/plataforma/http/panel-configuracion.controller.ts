import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  type ActualizarConfiguracion,
  actualizarConfiguracion,
  cambiarHorario,
  type ClavePlantillaCorreo,
  clavePlantillaCorreo,
  type ConfiguracionTaller as Vista,
  motivoPanel,
  type TextoPlantillaCorreo,
  textoPlantillaCorreo,
} from '@tallerlab/contracts';
import type { z } from 'zod';
import type { ErrorImagen, Result } from '../../../shared/domain/index.js';
import { Publico } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { MAX_BYTES_IMAGEN } from '../../../shared/infrastructure/imagenes.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import { UrlAppTaller } from '../../../shared/infrastructure/taller/url-app-taller.js';
import { ConfiguracionTaller, errorHttp } from '../../configuracion/index.js';
import { PlantillasCorreo } from '../../notificaciones/index.js';
import { AdministradorPlataforma, PanelPlataformaGuard } from './panel-plataforma.guard.js';
import { SoporteTaller } from './soporte-taller.js';

const RUTA = 'plataforma/admin/talleres/:id/configuracion';
const imagen = (campo: string) =>
  UseInterceptors(FileInterceptor(campo, { limits: { fileSize: MAX_BYTES_IMAGEN, files: 1 } }));
const Motivo = () => Query(new ZodValidationPipe(motivoPanel));
type ConMotivo = z.infer<typeof motivoPanel>;

const VARIABLE_INVALIDA =
  'Usa únicamente las variables permitidas y escríbelas entre dos pares de llaves.';

/** El logo del taller es público, igual que en su propio subdominio. */
@Controller(RUTA)
@Publico()
export class LogoTallerPanelController {
  constructor(private readonly configuracion: ConfiguracionTaller) {}

  @Get('logo')
  @Header('Cache-Control', 'public, max-age=60')
  async leerLogo(@Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> {
    const logo = await ContextoTaller.ejecutar(id, () => this.configuracion.leerLogo());
    if (!logo) throw new NotFoundException('El taller todavía no ha subido el logo');
    return new StreamableFile(logo.bytes, { type: logo.contentType });
  }
}

/**
 * La configuración de un taller desde su ficha. Usa los casos de uso del taller, con sus
 * validaciones, y registra el motivo y los valores anteriores y nuevos.
 */
@Controller(RUTA)
@Publico()
@UseGuards(PanelPlataformaGuard)
export class PanelConfiguracionController {
  constructor(
    private readonly configuracion: ConfiguracionTaller,
    private readonly plantillas: PlantillasCorreo,
    private readonly url: UrlAppTaller,
    private readonly soporte: SoporteTaller,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  leer(@Param('id', ParseUUIDPipe) id: string): Promise<Vista> {
    return this.soporte.en(id, async () => vistaPanel(id, await this.configuracion.obtener()));
  }

  @Patch()
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Motivo() { motivo }: ConMotivo,
    @Body(new ZodValidationPipe(actualizarConfiguracion)) cambios: ActualizarConfiguracion,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<Vista> {
    return this.guardar(id, usuarioId, motivo, cambios);
  }

  @Put('horario')
  cambiarHorario(
    @Param('id', ParseUUIDPipe) id: string,
    @Motivo() { motivo }: ConMotivo,
    @Body(new ZodValidationPipe(cambiarHorario)) { horario }: z.infer<typeof cambiarHorario>,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<Vista> {
    return this.guardar(id, usuarioId, motivo, { horario });
  }

  @Put('logo')
  @imagen('logo')
  subirLogo(
    @Param('id', ParseUUIDPipe) id: string,
    @Motivo() { motivo }: ConMotivo,
    @UploadedFile() archivo: Express.Multer.File | undefined,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<Vista> {
    return this.subir(id, usuarioId, motivo, 'logo', archivo, (bytes) =>
      this.configuracion.subirLogo(bytes),
    );
  }

  @Delete('logo')
  borrarLogo(
    @Param('id', ParseUUIDPipe) id: string,
    @Motivo() { motivo }: ConMotivo,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<Vista> {
    return this.soporte.en(id, async () => {
      const vista = await this.configuracion.borrarLogo();
      await this.soporte.registrar(id, usuarioId, 'CAMBIAR_CONFIGURACION', {
        motivo,
        antes: { logo: 'Logo anterior' },
        despues: { logo: null },
      });
      return vistaPanel(id, vista);
    });
  }

  @Put('qr')
  @imagen('qr')
  subirQr(
    @Param('id', ParseUUIDPipe) id: string,
    @Motivo() { motivo }: ConMotivo,
    @UploadedFile() archivo: Express.Multer.File | undefined,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<Vista> {
    return this.subir(id, usuarioId, motivo, 'qr', archivo, (bytes) =>
      this.configuracion.subirQr(bytes),
    );
  }

  @Get('qr')
  @Header('Cache-Control', 'no-store')
  leerQr(@Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> {
    return this.soporte.en(id, async () => {
      const qr = await this.configuracion.leerQr();
      if (!qr) throw new NotFoundException('El taller todavía no ha subido el QR de Bre-B');
      return new StreamableFile(qr.bytes, { type: qr.contentType });
    });
  }

  @Get('plantillas-correo')
  @Header('Cache-Control', 'no-store')
  listarPlantillas(@Param('id', ParseUUIDPipe) id: string) {
    return this.soporte.en(id, () => this.plantillas.listar());
  }

  @Put('plantillas-correo/:clave')
  @HttpCode(204)
  guardarPlantilla(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('clave', new ZodValidationPipe(clavePlantillaCorreo)) clave: ClavePlantillaCorreo,
    @Motivo() { motivo }: ConMotivo,
    @Body(new ZodValidationPipe(textoPlantillaCorreo)) texto: TextoPlantillaCorreo,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<void> {
    return this.soporte.en(id, async () => {
      const antes = await this.plantillaActual(clave);
      const resultado = await this.plantillas.guardar(clave, texto);
      if (!resultado.ok) throw new BadRequestException(VARIABLE_INVALIDA);
      await this.soporte.registrar(id, usuarioId, 'CAMBIAR_PLANTILLA', {
        motivo,
        clave,
        antes,
        despues: texto,
      });
    });
  }

  @Delete('plantillas-correo/:clave')
  @HttpCode(204)
  restaurarPlantilla(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('clave', new ZodValidationPipe(clavePlantillaCorreo)) clave: ClavePlantillaCorreo,
    @Motivo() { motivo }: ConMotivo,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<void> {
    return this.soporte.en(id, async () => {
      const antes = await this.plantillaActual(clave);
      await this.plantillas.restaurar(clave);
      await this.soporte.registrar(id, usuarioId, 'CAMBIAR_PLANTILLA', {
        motivo,
        clave,
        antes,
        despues: null,
      });
    });
  }

  @Post('plantillas-correo/:clave/vista-previa')
  @HttpCode(200)
  previsualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('clave', new ZodValidationPipe(clavePlantillaCorreo)) clave: ClavePlantillaCorreo,
    @Body(new ZodValidationPipe(textoPlantillaCorreo)) texto: TextoPlantillaCorreo,
  ) {
    return this.soporte.en(id, async () => {
      const vista = await this.plantillas.previsualizar(clave, texto, await this.url.base());
      if (!vista.ok) throw new BadRequestException(VARIABLE_INVALIDA);
      return vista.value;
    });
  }

  private guardar(
    id: string,
    usuarioId: string,
    motivo: string,
    cambios: ActualizarConfiguracion,
  ): Promise<Vista> {
    return this.soporte.en(id, async () => {
      const antes = await this.configuracion.obtener();
      const despues = await this.configuracion.actualizar(cambios);
      const campos = Object.keys(cambios) as (keyof ActualizarConfiguracion)[];
      const elegir = (vista: Vista) => Object.fromEntries(campos.map((c) => [c, vista[c]]));
      await this.soporte.registrar(id, usuarioId, 'CAMBIAR_CONFIGURACION', {
        motivo,
        antes: elegir(antes),
        despues: elegir(despues),
      });
      return vistaPanel(id, despues);
    });
  }

  private subir(
    id: string,
    usuarioId: string,
    motivo: string,
    campo: 'logo' | 'qr',
    archivo: Express.Multer.File | undefined,
    guardar: (bytes: Buffer) => Promise<Result<Vista, ErrorImagen>>,
  ): Promise<Vista> {
    if (!archivo) throw new BadRequestException(`Adjunta la imagen en el campo "${campo}"`);
    return this.soporte.en(id, async () => {
      const previa = await this.configuracion.obtener();
      const habia = campo === 'logo' ? previa.logoUrl !== null : previa.tieneQr;
      const resultado = await guardar(archivo.buffer);
      if (!resultado.ok) throw errorHttp(resultado.error);
      await this.soporte.registrar(id, usuarioId, 'CAMBIAR_CONFIGURACION', {
        motivo,
        antes: { [campo]: habia ? 'Imagen anterior' : null },
        despues: { [campo]: 'Imagen nueva' },
      });
      return vistaPanel(id, resultado.value);
    });
  }

  private async plantillaActual(clave: ClavePlantillaCorreo): Promise<TextoPlantillaCorreo | null> {
    return (await this.plantillas.listar()).find((p) => p.clave === clave)?.personalizada ?? null;
  }
}

function vistaPanel(id: string, vista: Vista): Vista {
  return {
    ...vista,
    logoUrl: vista.logoUrl && `/api/${RUTA.replace(':id', id)}/logo`,
  };
}
