import { Inject, Injectable } from '@nestjs/common';
import { horario, type Horario, type VehiculosAtendidos } from '@tallerlab/contracts';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type {
  CambiosConfiguracion,
  ConfiguracionRepositorio,
  DatosConfiguracion,
} from '../domain/puertos.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

/** La configuración es una fila por taller. */
export const NOMBRE_INICIAL = 'Mi taller';

@Injectable()
export class PrismaConfiguracionRepositorio implements ConfiguracionRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  tallerActualId(): string {
    return ContextoTaller.actual();
  }

  async obtener(): Promise<DatosConfiguracion> {
    const tallerId = ContextoTaller.actual();
    const fila = await this.prisma.configuracionTaller.findUnique({ where: { tallerId } });
    return fila ? aDatos(fila) : vacia();
  }

  async guardar({ ubicacion, ...cambios }: CambiosConfiguracion): Promise<DatosConfiguracion> {
    const columnas = {
      ...cambios,
      ...(ubicacion !== undefined && {
        latitud: ubicacion?.latitud ?? null,
        longitud: ubicacion?.longitud ?? null,
      }),
    };
    const data = Object.fromEntries(
      Object.entries(columnas).filter(([, v]) => v !== undefined),
    ) as Prisma.ConfiguracionTallerUpdateInput;
    const tallerId = ContextoTaller.actual();
    const fila = await this.prisma.configuracionTaller.upsert({
      where: { tallerId },
      create: {
        nombre: NOMBRE_INICIAL,
        ...data,
        taller: { connect: { id: tallerId } },
      } as Prisma.ConfiguracionTallerCreateInput,
      update: data,
    });
    return aDatos(fila);
  }
}

function vacia(): DatosConfiguracion {
  return {
    nombre: NOMBRE_INICIAL,
    vehiculos: 'MOTOS',
    nit: null,
    razonSocial: null,
    correoContacto: null,
    llaveBreb: null,
    banco: null,
    direccion: null,
    whatsapp: null,
    horario: null,
    qrBrebKey: null,
    logoKey: null,
    colorPrimario: null,
    colorSecundario: null,
    ingresoTitulo: null,
    ingresoTexto: null,
    resenaUrl: null,
    ubicacion: null,
  };
}

function aDatos(fila: {
  nombre: string;
  vehiculos: VehiculosAtendidos;
  nit: string | null;
  razonSocial: string | null;
  correoContacto: string | null;
  llaveBreb: string | null;
  banco: string | null;
  direccion: string | null;
  whatsapp: string | null;
  horario: Prisma.JsonValue;
  qrBrebKey: string | null;
  logoKey: string | null;
  colorPrimario: string | null;
  colorSecundario: string | null;
  ingresoTitulo: string | null;
  ingresoTexto: string | null;
  resenaUrl: string | null;
  latitud: number | null;
  longitud: number | null;
}): DatosConfiguracion {
  const leido = horario.safeParse(fila.horario);
  const valido: Horario | null = leido.success ? leido.data : null;
  return {
    nombre: fila.nombre,
    vehiculos: fila.vehiculos,
    nit: fila.nit,
    razonSocial: fila.razonSocial,
    correoContacto: fila.correoContacto,
    llaveBreb: fila.llaveBreb,
    banco: fila.banco,
    direccion: fila.direccion,
    whatsapp: fila.whatsapp,
    horario: valido,
    qrBrebKey: fila.qrBrebKey,
    logoKey: fila.logoKey,
    colorPrimario: fila.colorPrimario,
    colorSecundario: fila.colorSecundario,
    ingresoTitulo: fila.ingresoTitulo,
    ingresoTexto: fila.ingresoTexto,
    resenaUrl: fila.resenaUrl,
    ubicacion:
      fila.latitud === null || fila.longitud === null
        ? null
        : { latitud: fila.latitud, longitud: fila.longitud },
  };
}
