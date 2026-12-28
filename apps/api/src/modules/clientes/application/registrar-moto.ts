import { Inject, Injectable } from '@nestjs/common';
import { atiende } from '@tallerlab/contracts';
import {
  RELOJ,
  type Reloj,
  Result,
  type UsuarioAutenticado,
  VEHICULOS_TALLER,
  type VehiculosTaller,
} from '../../../shared/domain/index.js';
import { type DatosMoto, type ErrorDatosMoto, validarDatosMoto } from '../domain/datos-moto.js';
import type { MotoVista } from '../domain/moto.js';
import { Placa } from '../domain/placa.js';
import {
  CLIENTE_REPOSITORIO,
  type ClienteRepositorio,
  MOTO_REPOSITORIO,
  type MotoRepositorio,
  PlacaDuplicadaError,
} from '../domain/puertos.js';

export type ErrorRegistrarMoto =
  | ErrorDatosMoto
  | 'PLACA_INVALIDA'
  | 'PLACA_DUPLICADA'
  | 'TIPO_NO_ATENDIDO'
  | 'CLIENTE_NO_EXISTE'
  | 'PROHIBIDO';

export interface RegistrarMotoEntrada {
  readonly actor: UsuarioAutenticado;
  /** Solo para recepción y admin; un cliente siempre registra a su nombre. */
  readonly clienteId?: string;
  readonly placa: string;
  readonly datos: DatosMoto;
}

@Injectable()
export class RegistrarMoto {
  constructor(
    @Inject(MOTO_REPOSITORIO) private readonly motos: MotoRepositorio,
    @Inject(CLIENTE_REPOSITORIO) private readonly clientes: ClienteRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(VEHICULOS_TALLER) private readonly vehiculos: VehiculosTaller,
  ) {}

  async ejecutar(entrada: RegistrarMotoEntrada): Promise<Result<MotoVista, ErrorRegistrarMoto>> {
    const clienteId = await this.clienteDestino(entrada);
    if (!clienteId.ok) return clienteId;

    const ahora = this.reloj.ahora();
    const placa = Placa.crear(entrada.placa);
    if (!placa.ok) return placa;
    if (!atiende(await this.vehiculos.atendidos(), placa.value.tipo)) {
      return Result.fail('TIPO_NO_ATENDIDO');
    }
    const datos = validarDatosMoto(entrada.datos, ahora, placa.value.tipo);
    if (!datos.ok) return datos;
    if (await this.motos.existePlaca(placa.value.valor)) return Result.fail('PLACA_DUPLICADA');

    try {
      const moto = await this.motos.crear({
        ...entrada.datos,
        clienteId: clienteId.value,
        placa: placa.value.valor,
        kmActualEn: ahora,
      });
      return Result.ok(moto);
    } catch (error) {
      if (error instanceof PlacaDuplicadaError) return Result.fail('PLACA_DUPLICADA');
      throw error;
    }
  }

  private async clienteDestino(
    entrada: RegistrarMotoEntrada,
  ): Promise<Result<string, 'CLIENTE_NO_EXISTE' | 'PROHIBIDO'>> {
    const { actor } = entrada;
    if (actor.rol === 'CLIENTE') {
      const propio = await this.clientes.buscarPorUsuario(actor.id);
      return propio ? Result.ok(propio.id) : Result.fail('CLIENTE_NO_EXISTE');
    }
    if (actor.rol === 'MECANICO') return Result.fail('PROHIBIDO');
    if (!entrada.clienteId) return Result.fail('CLIENTE_NO_EXISTE');
    const cliente = await this.clientes.buscarPorId(entrada.clienteId);
    return cliente ? Result.ok(cliente.id) : Result.fail('CLIENTE_NO_EXISTE');
  }
}
