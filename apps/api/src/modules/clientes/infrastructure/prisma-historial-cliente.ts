import { procedenciaDe } from '@tallerlab/contracts';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import { unidadVida } from '@tallerlab/contracts';
import { proximoCambio } from '../../../shared/domain/vida-instalada.js';
import { nombreInstalado } from '../../../shared/infrastructure/nombre-instalado.js';
import { Inject, Injectable } from '@nestjs/common';
import type { CambioAnotado, ExportacionCliente, OrdenDelCliente } from '@tallerlab/contracts';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { fechaColombia } from '../../../shared/domain/index.js';
import type { HistorialClienteRepositorio, RepuestoInstaladoVista } from '../domain/puertos.js';

const dia = (fecha: Date | null): string | null => fecha && fecha.toISOString().slice(0, 10);

/** Cada consulta parte del dueño de la moto: así ningún dato de otro cliente entra. */
@Injectable()
export class PrismaHistorialCliente implements HistorialClienteRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async motos(clienteId: string): Promise<ExportacionCliente['motos']> {
    const filas = await this.prisma.moto.findMany({
      where: { clienteId },
      orderBy: { placa: 'asc' },
      select: {
        id: true,
        placa: true,
        marca: true,
        modelo: true,
        anio: true,
        motor: true,
        cilindraje: true,
        kmActual: true,
        kmDiario: true,
        venceSoat: true,
        venceTecnomecanica: true,
      },
    });
    return filas.map((m) => ({
      ...m,
      kmDiario: m.kmDiario === null ? null : Number(m.kmDiario),
      venceSoat: dia(m.venceSoat),
      venceTecnomecanica: dia(m.venceTecnomecanica),
    }));
  }

  async reservas(clienteId: string): Promise<ExportacionCliente['reservas']> {
    const filas = await this.prisma.reserva.findMany({
      where: { moto: { clienteId } },
      orderBy: { inicio: 'desc' },
      select: {
        id: true,
        inicio: true,
        estado: true,
        moto: { select: { placa: true } },
        paquete: { select: { nombre: true } },
      },
    });
    return filas.map((r) => ({
      id: r.id,
      placa: r.moto.placa,
      paquete: r.paquete?.nombre ?? 'Revisión',
      inicio: r.inicio.toISOString(),
      estado: r.estado,
    }));
  }

  async ordenes(clienteId: string): Promise<OrdenDelCliente[]> {
    const filas = await this.prisma.orden.findMany({
      where: { moto: { clienteId } },
      orderBy: { creadaEn: 'desc' },
      select: {
        id: true,
        numero: true,
        estado: true,
        creadaEn: true,
        entregadaEn: true,
        total: true,
        moto: { select: { placa: true } },
        lineas: {
          select: {
            descripcion: true,
            cantidad: true,
            precioUnitario: true,
            tipo: true,
            repuestoId: true,
            procedencia: true,
            marca: true,
          },
        },
        pagos: { select: { valor: true, tipo: true, metodo: true, registradoEn: true } },
        encuesta: { select: { ordenId: true } },
      },
    });
    return filas.map((o) => ({
      id: o.id,
      numero: o.numero,
      placa: o.moto.placa,
      estado: o.estado,
      creadaEn: o.creadaEn.toISOString(),
      entregadaEn: o.entregadaEn && o.entregadaEn.toISOString(),
      sinCalificar: o.estado === 'ENTREGADA' && o.encuesta === null,
      total: Number(o.total),
      lineas: o.lineas.map((l) => ({
        descripcion: l.descripcion,
        procedencia: l.tipo === 'REPUESTO' ? procedenciaDe(l) : null,
        marca: l.marca,
        cantidad: Number(l.cantidad),
        precioUnitario: Number(l.precioUnitario),
      })),
      pagos: o.pagos.map((p) => ({
        // Una devolución sale con signo negativo: es plata que volvió al cliente.
        valor: Number(p.valor) * (p.tipo === 'DEVOLUCION' ? -1 : 1),
        metodo: p.metodo,
        registradoEn: p.registradoEn.toISOString(),
      })),
    }));
  }

  async garantiasDeMoto(motoId: string) {
    const [instalados, ordenes] = await Promise.all([
      this.prisma.repuestoInstalado.findMany({
        where: { motoId, garantiaHasta: { not: null }, reemplazadoEn: null },
        select: {
          id: true,
          instaladoEn: true,
          descripcion: true,
          garantiaHasta: true,
          reemplazadoEn: true,
          repuesto: { select: { nombre: true } },
          moto: { select: { placa: true } },
          orden: { select: { numero: true } },
        },
      }),
      this.prisma.orden.findMany({
        where: { motoId, estado: 'ENTREGADA', entregadaEn: { not: null } },
        orderBy: { entregadaEn: 'desc' },
        take: 20,
        select: {
          numero: true,
          entregadaEn: true,
          lineas: { where: { tipo: 'MANO_OBRA' }, select: { descripcion: true } },
        },
      }),
    ]);
    return {
      repuestos: instalados.map((r) => ({
        id: r.id,
        nombre: nombreInstalado(r.descripcion, r.repuesto?.nombre),
        placa: r.moto.placa,
        instaladoEn: r.instaladoEn,
        garantiaHasta: dia(r.garantiaHasta),
        reemplazadoEn: r.reemplazadoEn,
        ordenNumero: r.orden.numero,
      })),
      entregas: ordenes.map((o) => ({
        ordenNumero: o.numero,
        entregadaEl: fechaColombia(o.entregadaEn!),
        trabajos: o.lineas.map((l) => l.descripcion),
      })),
    };
  }

  async cambiosDeMoto(motoId: string): Promise<CambioAnotado[]> {
    const filas = await this.prisma.repuestoInstalado.findMany({
      where: { motoId, reemplazadoEn: null, vidaKm: { not: null } },
      orderBy: { instaladoEn: 'desc' },
      select: {
        descripcion: true,
        marca: true,
        kmInstalacion: true,
        vidaKm: true,
        repuesto: { select: { nombre: true, marca: true } },
      },
    });
    return filas.map((r) => ({
      descripcion: nombreInstalado(r.descripcion, r.repuesto?.nombre),
      marca: r.marca ?? r.repuesto?.marca ?? null,
      kmInstalacion: r.kmInstalacion,
      vidaKm: r.vidaKm!,
    }));
  }

  async instalados(clienteId: string): Promise<RepuestoInstaladoVista[]> {
    const filas = await this.prisma.repuestoInstalado.findMany({
      where: { moto: { clienteId } },
      orderBy: { instaladoEn: 'desc' },
      select: {
        id: true,
        instaladoEn: true,
        descripcion: true,
        kmInstalacion: true,
        repuestoId: true,
        procedencia: true,
        marca: true,
        vidaKm: true,
        vidaTiempo: true,
        vidaUnidad: true,
        garantiaHasta: true,
        reemplazadoEn: true,
        ordenId: true,
        lineaOrden: {
          select: {
            id: true,
            fotosInstalacion: { select: { id: true, momento: true }, orderBy: { momento: 'asc' } },
          },
        },
        repuesto: { select: { nombre: true, marca: true } },
        moto: { select: { placa: true, kmDiario: true } },
      },
    });
    return filas.map((r) => ({
      id: r.id,
      nombre: nombreInstalado(r.descripcion, r.repuesto?.nombre),
      procedencia: procedenciaDe(r),
      marca: r.marca ?? r.repuesto?.marca ?? null,
      placa: r.moto.placa,
      instaladoEn: r.instaladoEn,
      kmInstalacion: r.kmInstalacion,
      instalacion: r.lineaOrden?.fotosInstalacion.length
        ? {
            ordenId: r.ordenId,
            lineaId: r.lineaOrden.id,
            descripcion: nombreInstalado(r.descripcion, r.repuesto?.nombre),
            fotos: r.lineaOrden.fotosInstalacion.map((f) => ({
              momento: f.momento,
              version: f.id,
            })),
          }
        : null,
      proximoCambio: proximoCambio(
        { ...r, vidaUnidad: unidadVida.parse(r.vidaUnidad) },
        r.moto.kmDiario === null ? null : Number(r.moto.kmDiario),
      ),
      garantiaHasta: dia(r.garantiaHasta),
      reemplazadoEn: r.reemplazadoEn,
    }));
  }

  async notificaciones(usuarioId: string): Promise<ExportacionCliente['notificaciones']> {
    const tallerId = ContextoTaller.actual();
    const [filas, buzon] = await Promise.all([
      this.prisma.notificacion.findMany({
        where: { usuarioId, tallerId },
        orderBy: { creadaEn: 'desc' },
        select: { canal: true, tipo: true, enviadaEn: true },
      }),
      this.prisma.avisoCliente.findMany({
        where: { usuarioId, tallerId },
        orderBy: { creadaEn: 'desc' },
        select: { tipo: true, creadaEn: true },
      }),
    ]);
    return [
      ...filas.map((n) => ({
        canal: n.canal,
        tipo: n.tipo,
        enviadaEn: n.enviadaEn?.toISOString() ?? null,
      })),
      ...buzon.map((n) => ({ canal: 'APP', tipo: n.tipo, enviadaEn: n.creadaEn.toISOString() })),
    ];
  }
}
