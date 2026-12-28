import { type ArgumentsHost, BadRequestException, HttpException, Logger } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

function hostWithResponse() {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status, locals: {} }) }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  it('devuelve el cuerpo de una HttpException', () => {
    const { host, status, json } = hostWithResponse();

    filter.catch(new BadRequestException('placa inválida'), host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ message: 'placa inválida' }));
  });

  it('envuelve una HttpException con cuerpo de texto', () => {
    const { host, json } = hostWithResponse();

    filter.catch(new HttpException('prohibido', 403), host);

    expect(json).toHaveBeenCalledWith({ statusCode: 403, message: 'prohibido' });
  });

  it('oculta el detalle de errores no controlados', () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { host, status, json } = hostWithResponse();

    filter.catch(new Error('password=1234 en la consulta'), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({ statusCode: 500, message: 'Error interno del servidor' });
  });
});
