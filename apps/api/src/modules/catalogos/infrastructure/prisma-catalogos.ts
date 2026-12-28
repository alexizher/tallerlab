import { Inject, Injectable } from '@nestjs/common';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { KitDelTaller } from '../domain/kit-arrastre.js';
import { normalizarCodigo } from '../domain/lector-catalogo.js';
import type {
  CatalogoGuardado,
  CatalogosRepositorio,
  PiezaConInventario,
} from '../domain/puertos.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

@Injectable()
export class PrismaCatalogos implements CatalogosRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  moto(motoId: string): Promise<{ placa: string; marca: string; modelo: string } | null> {
    return this.prisma.moto.findUnique({
      where: { id: motoId },
      select: { placa: true, marca: true, modelo: true },
    });
  }

  async deMarca(marca: string): Promise<CatalogoGuardado[]> {
    const filas = await this.prisma.catalogoPartes.findMany({
      where: { marca: { equals: marca.trim(), mode: 'insensitive' } },
      select: { id: true, marca: true, modelo: true, _count: { select: { piezas: true } } },
    });
    return filas.map(({ _count, ...c }) => ({ ...c, piezas: _count.piezas }));
  }

  async piezas(catalogoId: string): Promise<PiezaConInventario[] | null> {
    const catalogo = await this.prisma.catalogoPartes.findUnique({
      where: { id: catalogoId },
      select: {
        piezas: {
          orderBy: { orden: 'asc' },
          select: {
            sistema: true,
            ref: true,
            codigo: true,
            codigoNormal: true,
            descripcion: true,
            cantidad: true,
          },
        },
      },
    });
    if (!catalogo) return null;
    const repuestos = await this.repuestosPorCodigo(catalogo.piezas.map((p) => p.codigoNormal));
    return catalogo.piezas.map(({ codigoNormal, ...p }) => ({
      ...p,
      repuesto: repuestos.get(codigoNormal) ?? null,
    }));
  }

  /**
   * El SKU del inventario se compara sin guiones ni espacios, igual que el código del catálogo.
   * Se trae el inventario completo: un taller tiene cientos de repuestos, no miles.
   */
  private async repuestosPorCodigo(codigos: readonly string[]) {
    const buscados = new Set(codigos);
    const filas = await this.prisma.repuesto.findMany({
      select: {
        id: true,
        sku: true,
        nombre: true,
        precioVenta: true,
        stock: true,
        vidaKm: true,
        vidaDias: true,
      },
    });
    return new Map(
      filas
        .filter((r) => buscados.has(normalizarCodigo(r.sku)))
        .map((r) => [
          normalizarCodigo(r.sku),
          {
            id: r.id,
            nombre: r.nombre,
            precioVenta: Number(r.precioVenta),
            stock: Number(r.stock),
            vidaKm: r.vidaKm,
            vidaDias: r.vidaDias,
          },
        ]),
    );
  }

  async kitsDelTaller(fichaIds: readonly string[]): Promise<Map<string, KitDelTaller>> {
    const filas = await this.prisma.kitArrastreTaller.findMany({
      where: { fichaId: { in: [...fichaIds] } },
    });
    return new Map(
      filas.map((f) => [
        f.fichaId,
        { paso: f.paso, eslabones: f.eslabones, pinon: f.pinon, corona: f.corona },
      ]),
    );
  }

  async guardarKit(fichaId: string, kit: KitDelTaller, usuarioId: string): Promise<void> {
    const datos = { ...kit, actualizadoPorId: usuarioId };
    const tallerId = ContextoTaller.actual();
    await this.prisma.kitArrastreTaller.upsert({
      where: { tallerId_fichaId: { tallerId, fichaId } },
      create: { tallerId, fichaId, ...datos },
      update: datos,
    });
  }
}
