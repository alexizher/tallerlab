import { Inject, Injectable } from '@nestjs/common';
import type { SolicitudBorrado } from '@tallerlab/contracts';
import { CIFRADOR, type Cifrador, Result } from '../../../shared/domain/index.js';
import { SOLICITUDES_BORRADO, type SolicitudesBorradoRepositorio } from '../domain/puertos.js';

/** La administración ve quién pidió borrar sus datos y los borra. */
@Injectable()
export class SolicitudesBorrado {
  constructor(
    @Inject(SOLICITUDES_BORRADO) private readonly solicitudes: SolicitudesBorradoRepositorio,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
  ) {}

  async pendientes(): Promise<SolicitudBorrado[]> {
    const filas = await this.solicitudes.pendientes();
    return filas.map((f) => ({
      clienteId: f.clienteId,
      nombre: f.nombre,
      email: f.email,
      telefono: f.telefonoCifrado ? this.cifrador.descifrar(f.telefonoCifrado) : null,
      placas: [...f.placas],
      solicitadoEn: f.solicitadoEn.toISOString(),
    }));
  }

  async borrar(
    clienteId: string,
    adminId: string,
  ): Promise<Result<void, 'SIN_SOLICITUD_PENDIENTE'>> {
    const hecho = await this.solicitudes.anonimizar(clienteId, adminId, new Date());
    return hecho ? Result.ok(undefined) : Result.fail('SIN_SOLICITUD_PENDIENTE');
  }
}
