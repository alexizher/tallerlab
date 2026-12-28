import { Inject, Injectable } from '@nestjs/common';
import { Result } from '../../../shared/domain/index.js';
import { cierreFijo, diasCerrados, type DiaCerradoVista } from '../domain/dias-cerrados.js';
import {
  DATOS_AGENDA,
  type DatosAgenda,
  DIAS_CERRADOS,
  type DiasCerradosRepositorio,
} from '../domain/puertos.js';

const MAX_DIAS = 400;
const DIA_MS = 86_400_000;

function fechasEntre(desde: string, hasta: string): string[] {
  const inicio = Date.parse(desde);
  const dias = Math.min(Math.floor((Date.parse(hasta) - inicio) / DIA_MS) + 1, MAX_DIAS);
  return Array.from({ length: Math.max(dias, 0) }, (_, i) =>
    new Date(inicio + i * DIA_MS).toISOString().slice(0, 10),
  );
}

/** Motivo de cierre de una fecha, sea fijo o bloqueado por el taller. */
export async function motivoCierre(datos: DatosAgenda, fecha: string): Promise<string | null> {
  return cierreFijo(fecha) ?? (await datos.diasBloqueados(fecha, fecha)).get(fecha) ?? null;
}

@Injectable()
export class DiasCerrados {
  constructor(
    @Inject(DATOS_AGENDA) private readonly datos: DatosAgenda,
    @Inject(DIAS_CERRADOS) private readonly repositorio: DiasCerradosRepositorio,
  ) {}

  async listar(desde: string, hasta: string): Promise<DiaCerradoVista[]> {
    return diasCerrados(fechasEntre(desde, hasta), await this.datos.diasBloqueados(desde, hasta));
  }

  async cerrar(fecha: string, motivo: string): Promise<Result<void, 'CIERRE_FIJO'>> {
    if (cierreFijo(fecha)) return Result.fail('CIERRE_FIJO');
    await this.repositorio.cerrar(fecha, motivo);
    return Result.ok(undefined);
  }

  abrir(fecha: string): Promise<void> {
    return this.repositorio.abrir(fecha);
  }
}
