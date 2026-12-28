import { normalizarPlaca, tipoDeVehiculo, type TipoVehiculo } from '@tallerlab/contracts';
import { Result, ValueObject } from '../../../shared/domain/index.js';

export class Placa extends ValueObject<{ valor: string; tipo: TipoVehiculo }> {
  static crear(cruda: string): Result<Placa, 'PLACA_INVALIDA'> {
    const valor = normalizarPlaca(cruda);
    const tipo = tipoDeVehiculo(valor);
    return tipo ? Result.ok(new Placa({ valor, tipo })) : Result.fail('PLACA_INVALIDA');
  }

  get valor(): string {
    return this.props.valor;
  }

  get tipo(): TipoVehiculo {
    return this.props.tipo;
  }
}
