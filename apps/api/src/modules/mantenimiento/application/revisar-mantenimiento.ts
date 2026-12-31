import { type ConsultaPlan, PLAN_DEL_TALLER } from '../../../shared/domain/index.js';
import { Inject, Injectable } from '@nestjs/common';
import {
  type AvisoNuevo,
  MANTENIMIENTO_REPOSITORIO,
  type MantenimientoRepositorio,
  type MotoARevisar,
} from '../domain/puertos.js';
import {
  avisoDeDocumento,
  avisoDeRegreso,
  DIAS_PEDIR_KM,
  estadoRepuesto,
  kmEstimado,
  puedeRepetir,
  tocaPedirKm,
} from '../domain/predictivo.js';

const DIA_MS = 86_400_000;

/** Tarea diaria: decide qué avisos tocan hoy y los deja en el outbox. */
@Injectable()
export class RevisarMantenimiento {
  constructor(
    @Inject(MANTENIMIENTO_REPOSITORIO) private readonly repo: MantenimientoRepositorio,
    @Inject(PLAN_DEL_TALLER) private readonly plan: ConsultaPlan,
  ) {}

  async ejecutar(hoy: Date): Promise<number> {
    const pideKm = await this.plan.tiene('RECORDATORIOS_KM');
    const motos = await this.repo.motosARevisar(new Date(hoy.getTime() - DIAS_PEDIR_KM * DIA_MS));
    const ultimos = await this.repo.ultimosAvisos(motos.map((m) => m.id));
    const avisos = motos.flatMap((m) => [
      ...this.deRepuestos(m, hoy, ultimos),
      ...this.deRegresos(m, hoy, ultimos),
      ...this.deDocumentos(m, hoy, ultimos),
      ...(pideKm ? this.deKm(m, hoy, ultimos) : []),
    ]);
    if (avisos.length > 0) await this.repo.registrar(avisos, hoy);
    return avisos.length;
  }

  private deRepuestos(
    moto: MotoARevisar,
    hoy: Date,
    ultimos: ReadonlyMap<string, Date>,
  ): AvisoNuevo[] {
    return moto.instalados.flatMap((i) => {
      const estado = estadoRepuesto(moto, i, i, hoy);
      const clave = `REPUESTO:${i.id}`;
      if (!estado.avisar || !puedeRepetir(ultimos.get(clave) ?? null, hoy)) return [];
      return [
        {
          motoId: moto.id,
          clave,
          tipo: 'REPUESTO' as const,
          detalle: i.repuesto,
          dias: Math.max(0, estado.diasRestantes ?? 0),
        },
      ];
    });
  }

  private deRegresos(
    moto: MotoARevisar,
    hoy: Date,
    ultimos: ReadonlyMap<string, Date>,
  ): AvisoNuevo[] {
    return moto.regresos.flatMap((r) => {
      const estado = estadoRepuesto(moto, r, r, hoy);
      const umbral = avisoDeRegreso(estado);
      const clave = `REGRESO:${r.id}:${umbral}`;
      if (umbral === null || ultimos.has(clave)) return [];
      return [
        {
          motoId: moto.id,
          clave,
          tipo: 'REGRESO' as const,
          detalle: r.sinCosto ? `${r.servicio}, sin costo` : r.servicio,
          dias: umbral === 0 ? 0 : Math.max(1, estado.diasRestantes ?? 1),
        },
      ];
    });
  }

  /** Pide el km real: el aviso lleva el estimado para que el cliente lo compare. */
  private deKm(moto: MotoARevisar, hoy: Date, ultimos: ReadonlyMap<string, Date>): AvisoNuevo[] {
    const clave = `KM:${moto.id}`;
    if (!tocaPedirKm(moto.kmActualEn, ultimos.get(clave) ?? null, hoy)) return [];
    const detalle = String(kmEstimado(moto, hoy));
    return [{ motoId: moto.id, clave, tipo: 'KM', detalle, dias: 0 }];
  }

  private deDocumentos(
    moto: MotoARevisar,
    hoy: Date,
    ultimos: ReadonlyMap<string, Date>,
  ): AvisoNuevo[] {
    const documentos = [
      ['SOAT', moto.venceSoat],
      ['TECNOMECANICA', moto.venceTecnomecanica],
    ] as const;
    return documentos.flatMap(([tipo, vence]) => {
      if (!vence) return [];
      const umbral = avisoDeDocumento(vence, hoy);
      const clave = `${tipo}:${vence}:${umbral}`;
      if (umbral === null || ultimos.has(clave)) return [];
      return [{ motoId: moto.id, clave, tipo, detalle: vence, dias: umbral }];
    });
  }
}
