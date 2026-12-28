import { Result, ValueObject } from '../../../shared/domain/index.js';

const FORMATO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class Email extends ValueObject<{ valor: string }> {
  static crear(crudo: string): Result<Email, 'EMAIL_INVALIDO'> {
    const valor = crudo.trim().toLowerCase();
    if (valor.length > 254 || !FORMATO.test(valor)) return Result.fail('EMAIL_INVALIDO');
    return Result.ok(new Email({ valor }));
  }

  get valor(): string {
    return this.props.valor;
  }
}
