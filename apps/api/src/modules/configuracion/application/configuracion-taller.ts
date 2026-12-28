import { Inject, Injectable } from '@nestjs/common';
import type { ActualizarConfiguracion, ConfiguracionTaller as Vista } from '@tallerlab/contracts';
import {
  ALMACEN,
  type AlmacenArchivos,
  type ArchivoGuardado,
  type ErrorImagen,
  PROCESADOR_IMAGENES,
  type ProcesadorImagenes,
  Result,
} from '../../../shared/domain/index.js';
import {
  CLAVE_QR_BREB,
  CONFIGURACION_REPOSITORIO,
  type ConfiguracionRepositorio,
  type DatosConfiguracion,
} from '../domain/puertos.js';

/** El QR solo necesita verse bien en un celular. */
const LADO_MAXIMO_QR = 1024;

@Injectable()
export class ConfiguracionTaller {
  constructor(
    @Inject(CONFIGURACION_REPOSITORIO) private readonly repositorio: ConfiguracionRepositorio,
    @Inject(ALMACEN) private readonly almacen: AlmacenArchivos,
    @Inject(PROCESADOR_IMAGENES) private readonly imagenes: ProcesadorImagenes,
  ) {}

  async obtener(): Promise<Vista> {
    return aVista(await this.repositorio.obtener());
  }

  async actualizar(cambios: ActualizarConfiguracion): Promise<Vista> {
    return aVista(await this.repositorio.guardar(cambios));
  }

  async subirQr(bytes: Buffer): Promise<Result<Vista, ErrorImagen>> {
    const imagen = await this.imagenes.normalizar(bytes, {
      formato: 'png',
      maxLado: LADO_MAXIMO_QR,
      recortarQr: true,
    });
    if (!imagen.ok) return imagen;
    await this.almacen.guardar(CLAVE_QR_BREB, imagen.value);
    return Result.ok(aVista(await this.repositorio.guardar({ qrBrebKey: CLAVE_QR_BREB })));
  }

  async leerQr(): Promise<ArchivoGuardado | null> {
    const { qrBrebKey } = await this.repositorio.obtener();
    return qrBrebKey ? this.almacen.leer(qrBrebKey) : null;
  }

  async subirLogo(bytes: Buffer): Promise<Result<Vista, ErrorImagen>> {
    const imagen = await this.imagenes.normalizar(bytes, { formato: 'webp', maxLado: 1024 });
    if (!imagen.ok) return imagen;
    const key = `talleres/${this.repositorio.tallerActualId()}/configuracion/logo.webp`;
    await this.almacen.guardar(key, imagen.value);
    return Result.ok(aVista(await this.repositorio.guardar({ logoKey: key })));
  }

  async leerLogo(): Promise<ArchivoGuardado | null> {
    const { logoKey } = await this.repositorio.obtener();
    return logoKey ? this.almacen.leer(logoKey) : null;
  }

  async borrarLogo(): Promise<Vista> {
    const { logoKey } = await this.repositorio.obtener();
    if (logoKey) await this.almacen.borrar(logoKey);
    return aVista(await this.repositorio.guardar({ logoKey: null }));
  }
}

function aVista({ qrBrebKey, logoKey, ...datos }: DatosConfiguracion): Vista {
  return {
    ...datos,
    logoUrl: logoKey ? '/api/configuracion/logo' : null,
    tieneQr: qrBrebKey !== null,
  };
}
