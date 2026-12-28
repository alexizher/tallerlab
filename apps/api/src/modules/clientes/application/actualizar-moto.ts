import { Inject, Injectable } from '@nestjs/common';
import {
  RELOJ,
  type Reloj,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import {
  type CambiosMoto,
  completarMotor,
  type ErrorDatosMoto,
  kmPermitido,
  soloDefinidos,
  validarDatosMoto,
} from '../domain/datos-moto.js';
import type { MotoVista } from '../domain/moto.js';
import { Placa } from '../domain/placa.js';
import { MOTO_REPOSITORIO, type MotoRepositorio } from '../domain/puertos.js';
import { type ErrorAccesoMoto, ObtenerMoto } from './obtener-moto.js';

export type ErrorActualizarMoto =
  ErrorAccesoMoto | ErrorDatosMoto | 'PLACA_INVALIDA' | 'KM_MENOR_AL_REGISTRADO';

@Injectable()
export class ActualizarMoto {
  constructor(
    @Inject(MOTO_REPOSITORIO) private readonly motos: MotoRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
    private readonly obtener: ObtenerMoto,
  ) {}

  async ejecutar(
    actor: UsuarioAutenticado,
    motoId: string,
    pedidos: CambiosMoto,
  ): Promise<Result<MotoVista, ErrorActualizarMoto>> {
    const moto = await this.obtener.ejecutar(actor, motoId);
    if (!moto.ok) return moto;
    const ahora = this.reloj.ahora();
    const placa = Placa.crear(moto.value.placa);
    if (!placa.ok) return placa;
    const cambios = completarMotor(pedidos, moto.value);
    const datos = validarDatosMoto(cambios, ahora, placa.value.tipo);
    if (!datos.ok) return datos;

    const { kmActual, ...resto } = soloDefinidos(cambios);
    if (kmActual === undefined || kmActual === moto.value.kmActual) {
      return Result.ok(await this.motos.actualizar(motoId, resto));
    }
    if (!kmPermitido(moto.value.kmActual, kmActual)) return Result.fail('KM_MENOR_AL_REGISTRADO');
    return Result.ok(
      await this.motos.actualizar(motoId, { ...resto, kmActual, kmActualEn: ahora }),
    );
  }
}
