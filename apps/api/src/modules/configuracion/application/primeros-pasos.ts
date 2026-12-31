import { Inject, Injectable } from '@nestjs/common';
import {
  type PasoTaller,
  PASOS_TALLER,
  type PrimerosPasos as Vista,
  puedeRecibirReservas,
} from '@tallerlab/contracts';
import {
  BAHIA_REPOSITORIO,
  type BahiaRepositorio,
  CONFIGURACION_REPOSITORIO,
  type ConfiguracionRepositorio,
  PRIMEROS_PASOS_REPOSITORIO,
  type PrimerosPasosRepositorio,
} from '../domain/puertos.js';

/** Qué le falta a un taller nuevo. Nadie marca los pasos: salen de lo que ya hizo. */
@Injectable()
export class PrimerosPasos {
  constructor(
    @Inject(PRIMEROS_PASOS_REPOSITORIO) private readonly pasos: PrimerosPasosRepositorio,
    @Inject(CONFIGURACION_REPOSITORIO) private readonly configuracion: ConfiguracionRepositorio,
    @Inject(BAHIA_REPOSITORIO) private readonly bahias: BahiaRepositorio,
  ) {}

  async obtener(): Promise<Vista> {
    const [avance, datos, bahiasActivas] = await Promise.all([
      this.pasos.avance(),
      this.configuracion.obtener(),
      this.bahias.contarActivas(),
    ]);
    const hecho: Record<PasoTaller, boolean> = {
      MOTO: avance.ordenes > 0,
      ENLACE: avance.enlaces > 0,
      HORARIO: puedeRecibirReservas(datos.horario, bahiasActivas),
      SERVICIOS: avance.paquetesActivos > 0,
      PAGO: datos.qrBrebKey !== null || datos.llaveBreb !== null,
      EQUIPO: avance.personas > 1,
    };
    return {
      hechos: PASOS_TALLER.filter((p) => hecho[p]),
      omitidos: PASOS_TALLER.filter((p) => !hecho[p] && avance.omitidos.includes(p)),
      vehiculo: avance.vehiculo,
    };
  }

  async omitir(pasos: readonly PasoTaller[]): Promise<Vista> {
    await this.pasos.omitir(pasos);
    return this.obtener();
  }
}
