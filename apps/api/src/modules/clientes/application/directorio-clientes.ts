import { Inject, Injectable } from '@nestjs/common';
import type { ClienteEnTaller, FichaClienteTaller, Rol } from '@tallerlab/contracts';
import { CIFRADOR, type Cifrador, Result } from '../../../shared/domain/index.js';
import { celularBuscado, veContacto } from '../domain/contacto.js';
import {
  type ClienteDirectorio,
  DIRECTORIO_CLIENTES,
  type DirectorioClientesRepositorio,
  HISTORIAL_CLIENTE,
  type HistorialClienteRepositorio,
} from '../domain/puertos.js';

const LIMITE = 50;

/** Listado y ficha de clientes para el personal del taller. */
@Injectable()
export class DirectorioClientes {
  constructor(
    @Inject(DIRECTORIO_CLIENTES) private readonly directorio: DirectorioClientesRepositorio,
    @Inject(HISTORIAL_CLIENTE) private readonly historial: HistorialClienteRepositorio,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
  ) {}

  async buscar(texto: string, rol: Rol, archivados = false): Promise<ClienteEnTaller[]> {
    const limpio = texto.trim().slice(0, 80);
    const celular = celularBuscado(limpio);
    const filas = await this.directorio.buscar(
      limpio,
      celular && this.cifrador.huellaTelefono(celular),
      LIMITE,
      archivados,
    );
    return filas.map((f) => this.resumen(f, rol));
  }

  async ficha(id: string, rol: Rol): Promise<Result<FichaClienteTaller, 'CLIENTE_NO_EXISTE'>> {
    const fila = await this.directorio.porId(id);
    if (!fila) return Result.fail('CLIENTE_NO_EXISTE');
    const [motos, ordenes] = await Promise.all([
      this.historial.motos(id),
      this.historial.ordenes(id),
    ]);
    const ve = veContacto(rol);
    return Result.ok({
      ...this.resumen(fila, rol),
      email: ve ? fila.email : null,
      documento:
        ve && fila.documentoCifrado ? this.cifrador.descifrar(fila.documentoCifrado) : null,
      motos,
      ordenes,
      sePuedeEliminar: !fila.esPersonal && motos.length === 0 && ordenes.length === 0,
    });
  }

  private resumen(f: ClienteDirectorio, rol: Rol): ClienteEnTaller {
    return {
      id: f.id,
      nombre: f.nombre,
      telefono:
        veContacto(rol) && f.telefonoCifrado ? this.cifrador.descifrar(f.telefonoCifrado) : null,
      placas: [...f.placas],
      ultimaVisita: f.ultimaVisita && f.ultimaVisita.toISOString(),
      totalGastado: f.totalGastado,
      archivado: f.archivadoEn !== null,
    };
  }
}
