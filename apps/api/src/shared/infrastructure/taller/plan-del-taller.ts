import { Inject, Injectable } from '@nestjs/common';
import type { ConsultaPlan, Funcion, LimitesPlan } from '../../domain/plan.js';
import { RELOJ, type Reloj } from '../../domain/reloj.js';
import { PrismaPlataforma } from '../prisma/prisma-plataforma.service.js';
import { condicionesEnUso, leerCatalogo, limitesDelTaller } from './catalogo-planes.js';
import { ContextoTaller } from './contexto-taller.js';

/** Límites del taller del contexto: periodo pagado o catálogo, más sus ajustes. */
@Injectable()
export class PlanDelTaller implements ConsultaPlan {
  constructor(
    private readonly prisma: PrismaPlataforma,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async actual(): Promise<LimitesPlan> {
    const ahora = this.reloj.ahora();
    const [taller, catalogo] = await Promise.all([
      this.prisma.taller.findUniqueOrThrow({
        where: { id: ContextoTaller.actual() },
        select: {
          plan: true,
          planSiguiente: true,
          ajustesPlan: true,
          periodosPagados: {
            where: { inicio: { lte: ahora }, fin: { gt: ahora } },
            orderBy: { fin: 'desc' },
            take: 1,
            select: { condiciones: true },
          },
        },
      }),
      leerCatalogo(this.prisma),
    ]);
    const enUso = condicionesEnUso(taller, taller.periodosPagados[0] ?? null, catalogo);
    return limitesDelTaller(enUso, taller.ajustesPlan).efectivos;
  }

  async tiene(funcion: Funcion): Promise<boolean> {
    return (await this.actual()).funciones.includes(funcion);
  }
}
