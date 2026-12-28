import { ConflictException } from '@nestjs/common';
import { errorHttp } from './errores.js';

describe('errorHttp', () => {
  it('traduce errores conocidos y falla con los desconocidos', () => {
    expect(errorHttp('PLACA_DUPLICADA')).toBeInstanceOf(ConflictException);
    expect(() => errorHttp('INVENTADO')).toThrow('Error sin traducción HTTP: INVENTADO');
  });
});
