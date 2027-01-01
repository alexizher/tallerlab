import { Inject, Injectable } from '@nestjs/common';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { VehiculoDeFicha } from '../domain/fichas.js';
import type { KitDelTaller } from '../domain/kit-arrastre.js';
import { normalizarCodigo } from '../domain/lector-catalogo.js';
import type {
  CatalogoGuardado,
  CatalogosRepositorio,
  PiezaConInventario,
} from '../domain/puertos.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

/** El cliente escribe marca y modelo a mano: basta con los que más atiende el taller. */
const MAX_MODELOS = 200;

@Injectable()
export class PrismaCatalogos implements CatalogosRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  moto(motoId: string): Promise<VehiculoDeFicha | null> {
    return this.prisma.moto.findUnique({
      where: { id: motoId },
      select: {
        placa: true,
        marca: true,
        modelo: true,
        anio: true,
        cilindraje: true,
        motor: true,
      },
    });
  }

  async modelosDelTaller(): Promise<VehiculoDeFicha[]> {
    const grupos = await this.prisma.moto.groupBy({
      by: ['marca', 'modelo', 'anio', 'cilindraje', 'motor'],
      _count: { id: true },
      _max: { placa: true },
      orderBy: [{ _count: { id: 'desc' } }, { marca: 'asc' }, { modelo: 'asc' }],
      take: MAX_MODELOS,
    });
    return grupos.map(({ _count, _max, ...vehiculo }) => ({
      ...vehiculo,
      placa: _max.placa ?? '',
    }));
  }

  async nombresDeInventario(): Promise<string[]> {
    const filas = await this.prisma.repuesto.findMany({ select: { nombre: true } });
    return filas.map((r) => r.nombre);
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

  /** Un mismo código sale en varios catálogos: vale la descripción que más se repite. */
  async piezaPorCodigo(codigo: string): Promise<{ codigo: string; descripcion: string } | null> {
    const codigoNormal = normalizarCodigo(codigo);
    if (!codigoNormal) return null;
    const [masUsada] = await this.prisma.piezaCatalogo.groupBy({
      by: ['codigo', 'descripcion'],
      where: { codigoNormal },
      _count: { id: true },
      orderBy: [{ _count: { id: 'desc' } }, { descripcion: 'asc' }, { codigo: 'asc' }],
      take: 1,
    });
    return masUsada ? { codigo: masUsada.codigo, descripcion: masUsada.descripcion } : null;
  }

  /**
   * Los códigos del inventario se comparan sin guiones ni espacios, igual que los del catálogo.
   * Si el código es el SKU de un repuesto y el adicional de otro, vale el SKU.
   * Se trae el inventario completo: un taller tiene cientos de repuestos, no miles.
   */
  private async repuestosPorCodigo(codigos: readonly string[]) {
    const buscados = new Set(codigos);
    const filas = await this.prisma.repuesto.findMany({
      select: {
        id: true,
        sku: true,
        codigos: { select: { codigo: true } },
        nombre: true,
        precioVenta: true,
        stock: true,
        vidaKm: true,
        vidaDias: true,
      },
    });
    const porCodigo = [
      ...filas.flatMap((r) => r.codigos.map(({ codigo }) => ({ codigo, r }))),
      ...filas.map((r) => ({ codigo: r.sku, r })),
    ];
    return new Map(
      porCodigo
        .map(({ codigo, r }) => ({ codigo: normalizarCodigo(codigo), r }))
        .filter(({ codigo }) => buscados.has(codigo))
        .map(({ codigo, r }) => [
          codigo,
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
