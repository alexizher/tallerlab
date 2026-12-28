import { Inject, Injectable } from '@nestjs/common';
import { Result } from '../../../shared/domain/index.js';
import { ARCHIVO_CLIENTES, type ArchivoClientesRepositorio } from '../domain/puertos.js';

/**
 * El admin quita de la lista a un cliente (el dueño del taller, uno de prueba) sin
 * perder su historial, y elimina del todo al que nunca tuvo motos.
 */
@Injectable()
export class ArchivoClientes {
  constructor(@Inject(ARCHIVO_CLIENTES) private readonly archivo: ArchivoClientesRepositorio) {}

  async archivar(
    clienteId: string,
    archivado: boolean,
    adminId: string,
  ): Promise<Result<void, 'CLIENTE_NO_EXISTE'>> {
    const hecho = await this.archivo.archivar(clienteId, archivado, adminId);
    return hecho ? Result.ok(undefined) : Result.fail('CLIENTE_NO_EXISTE');
  }

  async eliminar(
    clienteId: string,
    adminId: string,
  ): Promise<
    Result<
      void,
      'CLIENTE_NO_EXISTE' | 'CLIENTE_CON_MOTOS' | 'CLIENTE_CON_COTIZACIONES' | 'CLIENTE_ES_PERSONAL'
    >
  > {
    const resultado = await this.archivo.eliminar(clienteId, adminId);
    if (resultado === 'NO_EXISTE') return Result.fail('CLIENTE_NO_EXISTE');
    if (resultado === 'TIENE_MOTOS') return Result.fail('CLIENTE_CON_MOTOS');
    if (resultado === 'TIENE_COTIZACIONES') return Result.fail('CLIENTE_CON_COTIZACIONES');
    if (resultado === 'ES_PERSONAL') return Result.fail('CLIENTE_ES_PERSONAL');
    return Result.ok(undefined);
  }
}
