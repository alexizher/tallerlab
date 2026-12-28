import { Inject, Injectable } from '@nestjs/common';
import type { PropuestaEnEnlace } from '@tallerlab/contracts';
import {
  type ArchivoGuardado,
  type ErrorImagen,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import {
  ENLACES_DE_ORDENES,
  type EnlacesDeOrdenes,
  type MotoDelEnlace,
} from '../domain/puertos.js';
import { AnticipoPropuesta, type ErrorAnticipo } from './anticipo-propuesta.js';
import { ConsultarPropuestas } from './consultar-propuestas.js';
import { type ErrorDecision, ResolverPropuesta } from './resolver-propuesta.js';

/**
 * El enlace de la moto es la llave del dueño: quien lo tiene ve y decide los repuestos
 * propuestos como si fuera él, sin cuenta ni correo. El taller puede cambiar el enlace.
 */
@Injectable()
export class PropuestasPorEnlace {
  constructor(
    @Inject(ENLACES_DE_ORDENES) private readonly enlaces: EnlacesDeOrdenes,
    private readonly consultar: ConsultarPropuestas,
    private readonly resolver: ResolverPropuesta,
    private readonly anticipo: AnticipoPropuesta,
  ) {}

  async listar(token: string): Promise<Result<readonly PropuestaEnEnlace[], 'NO_EXISTE'>> {
    const moto = await this.moto(token);
    if (!moto) return Result.fail('NO_EXISTE');
    const lista: PropuestaEnEnlace[] = [];
    for (const orden of moto.ordenesAbiertas) {
      const propuestas = await this.consultar.listar(dueno(moto), orden.id);
      if (propuestas.ok)
        lista.push(...propuestas.value.map((p) => ({ ...p, ordenNumero: orden.numero })));
    }
    return Result.ok(lista);
  }

  async foto(
    token: string,
    propuestaId: string,
    indice: number,
  ): Promise<Result<ArchivoGuardado, 'NO_EXISTE'>> {
    const moto = await this.moto(token);
    if (!moto) return Result.fail('NO_EXISTE');
    for (const orden of moto.ordenesAbiertas) {
      const foto = await this.consultar.foto(dueno(moto), orden.id, propuestaId, indice);
      if (foto.ok) return foto;
    }
    return Result.fail('NO_EXISTE');
  }

  async decidir(
    token: string,
    propuestaId: string,
    aprobar: boolean,
    totalVisto?: number,
  ): Promise<Result<void, ErrorDecision>> {
    const moto = await this.moto(token);
    if (!moto) return Result.fail('NO_EXISTE');
    // Solo las propuestas de las órdenes abiertas de esta moto: el enlace no abre otras.
    if (!(await this.idsDePropuestas(moto)).has(propuestaId)) return Result.fail('NO_EXISTE');
    return this.resolver.ejecutar(dueno(moto), propuestaId, aprobar, true, totalVisto);
  }

  /** El comprobante del anticipo, solo de una propuesta de esta moto: otra responde NO_EXISTE. */
  async subirComprobante(
    token: string,
    propuestaId: string,
    bytes: Buffer,
  ): Promise<Result<void, ErrorAnticipo | ErrorImagen>> {
    const moto = await this.moto(token);
    if (!moto || !(await this.idsDePropuestas(moto)).has(propuestaId))
      return Result.fail('NO_EXISTE');
    return this.anticipo.subirComprobante(propuestaId, bytes);
  }

  private async idsDePropuestas(moto: MotoDelEnlace): Promise<Set<string>> {
    const ids = new Set<string>();
    for (const orden of moto.ordenesAbiertas) {
      const propuestas = await this.consultar.listar(dueno(moto), orden.id);
      if (propuestas.ok) for (const p of propuestas.value) ids.add(p.id);
    }
    return ids;
  }

  private moto(token: string): Promise<MotoDelEnlace | null> {
    return this.enlaces.motoPorToken(token);
  }
}

function dueno(moto: MotoDelEnlace): UsuarioAutenticado {
  return { id: moto.propietarioId, rol: 'CLIENTE', tallerId: moto.tallerId };
}
