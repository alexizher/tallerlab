import { Inject, Injectable } from '@nestjs/common';
import type { ExportacionCliente, HistorialCliente } from '@tallerlab/contracts';
import { fechaColombia, RELOJ, type Reloj, Result } from '../../../shared/domain/index.js';
import { garantiasVigentes } from '../domain/garantias.js';
import {
  CLIENTE_REPOSITORIO,
  type ClienteRepositorio,
  HISTORIAL_CLIENTE,
  type HistorialClienteRepositorio,
  type RepuestoInstaladoVista,
} from '../domain/puertos.js';
import { PerfilCliente } from './perfil-cliente.js';

const iso = (fecha: Date | null): string | null => fecha && fecha.toISOString();

/** Lo que el cliente puede consultar y llevarse. Todo se filtra por su propio id. */
@Injectable()
export class DatosCliente {
  constructor(
    @Inject(CLIENTE_REPOSITORIO) private readonly clientes: ClienteRepositorio,
    @Inject(HISTORIAL_CLIENTE) private readonly historial: HistorialClienteRepositorio,
    @Inject(RELOJ) private readonly reloj: Reloj,
    private readonly perfil: PerfilCliente,
  ) {}

  async consultar(usuarioId: string): Promise<Result<HistorialCliente, 'CLIENTE_NO_EXISTE'>> {
    const cliente = await this.clientes.buscarPorUsuario(usuarioId);
    if (!cliente) return Result.fail('CLIENTE_NO_EXISTE');
    const [ordenes, instalados] = await Promise.all([
      this.historial.ordenes(cliente.id),
      this.historial.instalados(cliente.id),
    ]);
    return Result.ok({
      ordenes,
      repuestosInstalados: instalados.map(aRepuesto),
      garantiasVigentes: garantiasVigentes(instalados, fechaColombia(this.reloj.ahora())),
    });
  }

  async exportar(usuarioId: string): Promise<Result<ExportacionCliente, 'CLIENTE_NO_EXISTE'>> {
    const cliente = await this.clientes.buscarPorUsuario(usuarioId);
    if (!cliente) return Result.fail('CLIENTE_NO_EXISTE');
    const [motos, reservas, ordenes, instalados, notificaciones] = await Promise.all([
      this.historial.motos(cliente.id),
      this.historial.reservas(cliente.id),
      this.historial.ordenes(cliente.id),
      this.historial.instalados(cliente.id),
      this.historial.notificaciones(cliente.usuarioId),
    ]);
    return Result.ok({
      exportadoEn: this.reloj.ahora().toISOString(),
      cliente: {
        ...this.perfil.aPerfil(cliente),
        aceptaTratamientoDatosEn: cliente.aceptaTratamientoEn.toISOString(),
      },
      motos,
      reservas,
      ordenes,
      repuestosInstalados: instalados.map(aRepuesto),
      notificaciones,
    });
  }
}

function aRepuesto(r: RepuestoInstaladoVista): HistorialCliente['repuestosInstalados'][number] {
  return {
    id: r.id,
    nombre: r.nombre,
    marca: r.marca,
    procedencia: r.procedencia,
    placa: r.placa,
    instaladoEn: r.instaladoEn.toISOString(),
    kmInstalacion: r.kmInstalacion,
    proximoCambio: r.proximoCambio ?? null,
    garantiaHasta: r.garantiaHasta,
    reemplazadoEn: iso(r.reemplazadoEn),
    instalacion: r.instalacion ?? null,
  };
}
