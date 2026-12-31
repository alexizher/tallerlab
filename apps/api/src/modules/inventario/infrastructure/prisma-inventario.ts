import { Inject, Injectable } from '@nestjs/common';
import {
  type AjusteInventario,
  type CrearProveedor,
  type CrearRepuesto,
  type EntradaCompra,
  type FilaInventario,
  type ResultadoImportacion,
  MAX_CODIGOS_REPUESTO,
  type MovimientoKardex,
  type Proveedor,
  type RepuestoInventario,
  type VidaRepuesto,
  type ConsultaRepuestos,
  type Pagina,
} from '@tallerlab/contracts';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { OutboxWriter } from '../../../shared/outbox/index.js';
import { paginaCon, Result, StockInsuficienteError, tramo } from '../../../shared/domain/index.js';
import { moverStock } from '../../../shared/inventario/mover-stock.js';
import { planearImportacion } from '../domain/importacion.js';
import type { ErrorCodigo, ErrorInventario, InventarioRepositorio } from '../domain/puertos.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

const MOTIVO_CARGA = 'Carga de inventario';
/** Una carga de cientos de repuestos tarda más que el límite por defecto de 5 s. */
const TIEMPO_CARGA_MS = 60_000;

/** Con cada repuesto van sus códigos adicionales, en el orden en que se agregaron. */
const CON_CODIGOS = {
  codigos: { select: { codigo: true }, orderBy: [{ creadoEn: 'asc' }, { codigo: 'asc' }] },
} satisfies Prisma.RepuestoInclude;

interface FilaRepuesto {
  codigos: readonly { codigo: string }[];
  id: string;
  sku: string;
  nombre: string;
  marca: string | null;
  costoPromedio: Prisma.Decimal;
  precioVenta: Prisma.Decimal;
  stock: Prisma.Decimal;
  stockMinimo: Prisma.Decimal;
  vidaKm: number | null;
  vidaDias: number | null;
}

function aRepuesto(r: FilaRepuesto): RepuestoInventario {
  const stock = Number(r.stock);
  const stockMinimo = Number(r.stockMinimo);
  return {
    id: r.id,
    sku: r.sku,
    codigos: r.codigos.map(({ codigo }) => codigo),
    nombre: r.nombre,
    marca: r.marca,
    costoPromedio: Number(r.costoPromedio),
    precioVenta: Number(r.precioVenta),
    stock,
    stockMinimo,
    bajoMinimo: stockMinimo > 0 && stock <= stockMinimo,
    vidaKm: r.vidaKm,
    vidaDias: r.vidaDias,
  };
}

const MAX_BUSQUEDA = 200;

function porCodigoONombre(busqueda: string | undefined): Prisma.RepuestoWhereInput {
  const q = busqueda?.trim();
  if (!q) return {};
  return {
    OR: [
      { sku: { equals: q } },
      { codigos: { some: { codigo: q } } },
      { nombre: { contains: q, mode: 'insensitive' } },
    ],
  };
}

/**
 * El SKU y los códigos adicionales viven en tablas distintas: con este turno por taller, dos
 * peticiones a la vez no dejan el mismo código en dos repuestos. Dura lo que la transacción.
 */
async function turnoDeCodigos(tx: Prisma.TransactionClient): Promise<void> {
  const turno = `codigos:${ContextoTaller.actual()}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${turno}, 0))`;
}

/** El repuesto que ya usa ese código, como SKU o como adicional. */
function conCodigo(
  tx: Prisma.TransactionClient,
  codigo: string,
): Promise<{ nombre: string } | null> {
  return tx.repuesto.findFirst({
    where: { OR: [{ sku: codigo }, { codigos: { some: { codigo } } }] },
    select: { nombre: true },
  });
}

@Injectable()
export class PrismaInventario implements InventarioRepositorio {
  constructor(
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
    private readonly outbox: OutboxWriter,
  ) {}

  /** Busca por un código exacto (SKU o adicional) o por nombre. */
  async listar(busqueda?: string): Promise<RepuestoInventario[]> {
    const filas = await this.prisma.repuesto.findMany({
      where: porCodigoONombre(busqueda),
      include: CON_CODIGOS,
      orderBy: { nombre: 'asc' },
      take: MAX_BUSQUEDA,
    });
    return filas.map(aRepuesto);
  }

  async pagina({ q, pagina }: ConsultaRepuestos): Promise<Pagina<RepuestoInventario>> {
    const where = porCodigoONombre(q);
    const total = await this.prisma.repuesto.count({ where });
    const filas = await this.prisma.repuesto.findMany({
      where,
      include: CON_CODIGOS,
      orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
      ...tramo(pagina),
    });
    return paginaCon(filas.map(aRepuesto), pagina, total);
  }

  async cambiarVida(id: string, vida: VidaRepuesto): Promise<RepuestoInventario | null> {
    const datos = {
      ...(vida.vidaKm !== undefined ? { vidaKm: vida.vidaKm } : {}),
      ...(vida.vidaDias !== undefined ? { vidaDias: vida.vidaDias } : {}),
    };
    const { count } = await this.prisma.repuesto.updateMany({ where: { id }, data: datos });
    if (count === 0) return null;
    return this.leer(id);
  }

  private async leer(id: string): Promise<RepuestoInventario> {
    return aRepuesto(
      await this.prisma.repuesto.findUniqueOrThrow({ where: { id }, include: CON_CODIGOS }),
    );
  }

  async agregarCodigo(
    id: string,
    codigo: string,
  ): Promise<Result<RepuestoInventario, ErrorCodigo>> {
    const error = await this.prisma.$transaction(async (tx): Promise<ErrorCodigo | null> => {
      await turnoDeCodigos(tx);
      const repuesto = await tx.repuesto.findUnique({
        where: { id },
        select: { _count: { select: { codigos: true } } },
      });
      if (!repuesto) return { tipo: 'NO_EXISTE' };
      const dueno = await conCodigo(tx, codigo);
      if (dueno) return { tipo: 'CODIGO_EN_USO', nombre: dueno.nombre };
      if (repuesto._count.codigos >= MAX_CODIGOS_REPUESTO) return { tipo: 'MUCHOS_CODIGOS' };
      await tx.codigoRepuesto.create({
        data: { tallerId: ContextoTaller.actual(), repuestoId: id, codigo },
      });
      return null;
    });
    return error ? Result.fail(error) : Result.ok(await this.leer(id));
  }

  async quitarCodigo(id: string, codigo: string): Promise<RepuestoInventario | null> {
    const { count } = await this.prisma.codigoRepuesto.deleteMany({
      where: { repuestoId: id, codigo },
    });
    return count === 0 ? null : this.leer(id);
  }

  async crear(dto: CrearRepuesto): Promise<Result<RepuestoInventario, ErrorInventario>> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await turnoDeCodigos(tx);
        if (await conCodigo(tx, dto.sku)) return Result.fail('SKU_DUPLICADO');
        const fila = await tx.repuesto.create({
          data: {
            ...dto,
            tallerId: ContextoTaller.actual(),
            marca: dto.marca ?? null,
            vidaKm: dto.vidaKm ?? null,
            vidaDias: dto.vidaDias ?? null,
          },
          include: CON_CODIGOS,
        });
        return Result.ok(aRepuesto(fila));
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') return Result.fail('SKU_DUPLICADO');
      throw error;
    }
  }

  proveedores(): Promise<Proveedor[]> {
    return this.prisma.proveedor.findMany({
      orderBy: { nombre: 'asc' },
      select: { id: true, nombre: true, nit: true, telefono: true, correo: true },
    });
  }

  async crearProveedor(dto: CrearProveedor): Promise<Proveedor> {
    return this.prisma.proveedor.create({
      data: {
        tallerId: ContextoTaller.actual(),
        nombre: dto.nombre,
        nit: dto.nit ?? null,
        telefono: dto.telefono ?? null,
        correo: dto.correo ?? null,
      },
      select: { id: true, nombre: true, nit: true, telefono: true, correo: true },
    });
  }

  async cambiarCorreoProveedor(id: string, correo: string | null): Promise<boolean> {
    const { count } = await this.prisma.proveedor.updateMany({ where: { id }, data: { correo } });
    return count === 1;
  }

  async entrada(
    usuarioId: string,
    repuestoId: string,
    dto: EntradaCompra,
  ): Promise<Result<void, ErrorInventario>> {
    return this.mover(repuestoId, (tx) =>
      moverStock(tx, this.outbox, {
        repuestoId,
        tipo: 'ENTRADA',
        cambio: dto.cantidad,
        costoUnitario: dto.costoUnitario,
        usuarioId,
        motivo: 'Compra',
        ...(dto.proveedorId ? { proveedorId: dto.proveedorId } : {}),
      }),
    );
  }

  /** Todo ajuste queda en auditoría con su motivo. */
  async ajuste(
    usuarioId: string,
    repuestoId: string,
    dto: AjusteInventario,
  ): Promise<Result<void, ErrorInventario>> {
    return this.mover(repuestoId, async (tx) => {
      await moverStock(tx, this.outbox, {
        repuestoId,
        tipo: 'AJUSTE',
        cambio: dto.cantidad,
        usuarioId,
        motivo: dto.motivo,
      });
      await tx.auditoria.create({
        data: {
          usuarioId,
          accion: 'AJUSTE_INVENTARIO',
          entidad: 'repuesto',
          entidadId: repuestoId,
          datos: { cantidad: dto.cantidad, motivo: dto.motivo },
        },
      });
    });
  }

  async importar(
    usuarioId: string,
    filas: readonly FilaInventario[],
    simular: boolean,
  ): Promise<ResultadoImportacion> {
    return this.prisma.$transaction(
      async (tx): Promise<ResultadoImportacion> => {
        // El plan se hace con el turno tomado: nadie agrega un código mientras se crea el repuesto.
        if (!simular) await turnoDeCodigos(tx);
        const actuales = await tx.repuesto.findMany({
          where: { sku: { in: filas.map((f) => f.sku) } },
          select: { id: true, sku: true, stock: true },
        });
        const adicionales = await tx.codigoRepuesto.findMany({
          where: { codigo: { in: filas.map((f) => f.sku) } },
          select: { codigo: true, repuesto: { select: { nombre: true } } },
        });
        const plan = planearImportacion(
          filas,
          new Map(actuales.map((r) => [r.sku, { id: r.id, stock: Number(r.stock) }])),
          new Map(adicionales.map(({ codigo, repuesto }) => [codigo, repuesto.nombre])),
        );
        const resumen = {
          nuevos: plan.nuevos.length,
          actualizados: plan.actualizados.length,
          errores: [...plan.errores],
        };
        if (simular || plan.errores.length > 0) return { guardado: false, ...resumen };

        for (const f of plan.nuevos) {
          const { id } = await tx.repuesto.create({
            data: {
              tallerId: ContextoTaller.actual(),
              sku: f.sku,
              nombre: f.nombre,
              marca: f.marca ?? null,
              precioVenta: f.precioVenta,
              stockMinimo: f.stockMinimo ?? 0,
            },
          });
          if (f.cantidad) {
            await moverStock(tx, this.outbox, {
              repuestoId: id,
              tipo: 'ENTRADA',
              cambio: f.cantidad,
              costoUnitario: f.costo ?? 0,
              usuarioId,
              motivo: MOTIVO_CARGA,
            });
          }
        }
        const actualizados = [...plan.actualizados].sort((a, b) => a.id.localeCompare(b.id));
        for (const { fila: f, id, cambioStock } of actualizados) {
          await tx.repuesto.update({
            where: { id },
            data: {
              nombre: f.nombre,
              precioVenta: f.precioVenta,
              ...(f.marca === undefined ? {} : { marca: f.marca }),
              ...(f.stockMinimo === undefined ? {} : { stockMinimo: f.stockMinimo }),
            },
          });
          if (cambioStock !== 0) {
            await moverStock(tx, this.outbox, {
              repuestoId: id,
              tipo: 'AJUSTE',
              cambio: cambioStock,
              usuarioId,
              motivo: MOTIVO_CARGA,
            });
          }
        }
        await tx.auditoria.create({
          data: {
            usuarioId,
            accion: 'CARGA_INVENTARIO',
            entidad: 'repuesto',
            datos: { nuevos: resumen.nuevos, actualizados: resumen.actualizados },
          },
        });
        return { guardado: true, ...resumen };
      },
      { timeout: TIEMPO_CARGA_MS },
    );
  }

  async kardex(repuestoId: string): Promise<Result<MovimientoKardex[], ErrorInventario>> {
    const existe = await this.prisma.repuesto.count({ where: { id: repuestoId } });
    if (!existe) return Result.fail('NO_EXISTE');
    const filas = await this.prisma.movimientoInventario.findMany({
      where: { repuestoId },
      orderBy: { creadoEn: 'desc' },
      take: 500,
    });
    return Result.ok(
      filas.map((m) => ({
        id: m.id,
        tipo: m.tipo,
        cantidad: Number(m.cantidad),
        costoUnitario: Number(m.costoUnitario),
        motivo: m.motivo,
        creadoEn: m.creadoEn.toISOString(),
      })),
    );
  }

  private async mover(
    repuestoId: string,
    accion: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<Result<void, ErrorInventario>> {
    if (!(await this.prisma.repuesto.count({ where: { id: repuestoId } }))) {
      return Result.fail('NO_EXISTE');
    }
    try {
      await this.prisma.$transaction(accion);
      return Result.ok(undefined);
    } catch (error) {
      if (error instanceof StockInsuficienteError) return Result.fail('STOCK_INSUFICIENTE');
      throw error;
    }
  }
}
