import { Inject, Injectable } from '@nestjs/common';
import type {
  Compra,
  DetalleCompra,
  FiltroCompras,
  NuevaCompra,
  PedidosSugeridos,
} from '@tallerlab/contracts';
import { Prisma } from '../../../generated/prisma/client.js';
import { Result, StockInsuficienteError } from '../../../shared/domain/index.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import { moverStock } from '../../../shared/inventario/mover-stock.js';
import { OutboxWriter } from '../../../shared/outbox/index.js';
import type { ComprasRepositorio, ErrorCompra } from '../domain/compras.js';

const TAMANO_PAGINA = 50;
const INCLUIR = {
  proveedor: { select: { id: true, nombre: true } },
  pagadaPor: { select: { nombre: true, email: true } },
  lineas: {
    orderBy: { posicion: 'asc' },
    include: { repuesto: { select: { sku: true, nombre: true } } },
  },
} satisfies Prisma.CompraInclude;
type Fila = Prisma.CompraGetPayload<{ include: typeof INCLUIR }>;

const dia = (fecha: Date): string => fecha.toISOString().slice(0, 10);

function resumir(fila: Fila): Compra {
  const total = fila.lineas.reduce(
    (valor, linea) => valor.plus(linea.cantidad.times(linea.costoUnitario)),
    new Prisma.Decimal(0),
  );
  return {
    id: fila.id,
    numero: fila.numero,
    proveedor: fila.proveedor,
    fecha: dia(fila.fecha),
    venceEl: fila.venceEl && dia(fila.venceEl),
    estado: fila.estado,
    pagadaEn: fila.pagadaEn?.toISOString() ?? null,
    pagadaPor: fila.pagadaPor?.nombre ?? fila.pagadaPor?.email ?? null,
    total: total.toDecimalPlaces(2).toNumber(),
    tieneArchivo: fila.archivoKey !== null,
  };
}

function detallar(fila: Fila): DetalleCompra {
  return {
    ...resumir(fila),
    lineas: fila.lineas.map((l) => ({
      repuestoId: l.repuestoId,
      ...l.repuesto,
      cantidad: Number(l.cantidad),
      costoUnitario: Number(l.costoUnitario),
    })),
  };
}

type Reposicion = PedidosSugeridos['sinProveedor'][number];
interface FilaReposicion extends Reposicion {
  proveedorId: string | null;
  proveedorNombre: string | null;
  proveedorCorreo: string | null;
}

@Injectable()
export class PrismaCompras implements ComprasRepositorio {
  constructor(
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
    private readonly outbox: OutboxWriter,
  ) {}

  async registrar(
    id: string,
    actor: string,
    datos: NuevaCompra,
    archivoKey: string | null,
  ): Promise<Result<DetalleCompra, ErrorCompra>> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const proveedor = await tx.proveedor.findUnique({ where: { id: datos.proveedorId } });
          if (!proveedor) return Result.fail('PROVEEDOR_NO_EXISTE');
          const ids = [...new Set(datos.lineas.map((l) => l.repuestoId))];
          // Antes de insertar líneas: sus claves foráneas también bloquean el repuesto.
          const repuestos = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM repuesto
            WHERE id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})
            ORDER BY id FOR UPDATE
          `;
          if (repuestos.length !== ids.length) {
            return Result.fail('REPUESTO_NO_EXISTE');
          }

          const tallerId = ContextoTaller.actual();
          const pagada = datos.estado === 'PAGADA';
          const fila = await tx.compra.create({
            data: {
              id,
              tallerId,
              archivoKey,
              proveedorId: datos.proveedorId,
              numero: datos.numero,
              fecha: new Date(datos.fecha),
              venceEl: datos.venceEl ? new Date(datos.venceEl) : null,
              estado: datos.estado,
              registradaPorId: actor,
              pagadaPorId: pagada ? actor : null,
              pagadaEn: pagada ? new Date() : null,
              lineas: {
                createMany: {
                  data: datos.lineas.map((l, posicion) => ({ ...l, posicion, tallerId })),
                },
              },
            },
            include: INCLUIR,
          });
          // Dentro de cada repuesto se aplica el costo en el orden de sus líneas.
          const movimientos = [...fila.lineas].sort(
            (a, b) => a.repuestoId.localeCompare(b.repuestoId) || a.posicion - b.posicion,
          );
          for (const linea of movimientos) {
            await moverStock(tx, this.outbox, {
              repuestoId: linea.repuestoId,
              tipo: 'ENTRADA',
              cambio: Number(linea.cantidad),
              costoUnitario: Number(linea.costoUnitario),
              usuarioId: actor,
              motivo: `Factura de compra ${fila.numero}`,
              proveedorId: proveedor.id,
              lineaCompraId: linea.id,
            });
          }
          return Result.ok(detallar(fila));
        },
        { timeout: 15_000 },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return Result.fail('FACTURA_DUPLICADA');
      }
      if (error instanceof StockInsuficienteError) return Result.fail('REPUESTO_NO_EXISTE');
      throw error;
    }
  }

  async listar(filtro: FiltroCompras) {
    const filas = await this.prisma.compra.findMany({
      ...(filtro.estado ? { where: { estado: filtro.estado } } : {}),
      include: INCLUIR,
      orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
      skip: (filtro.pagina - 1) * TAMANO_PAGINA,
      take: TAMANO_PAGINA + 1,
    });
    return {
      compras: filas.slice(0, TAMANO_PAGINA).map(resumir),
      hayMas: filas.length > TAMANO_PAGINA,
    };
  }

  async buscar(id: string) {
    const fila = await this.prisma.compra.findUnique({ where: { id }, include: INCLUIR });
    return fila && detallar(fila);
  }

  async archivo(id: string) {
    const fila = await this.prisma.compra.findUnique({
      where: { id },
      select: { archivoKey: true },
    });
    return fila?.archivoKey ?? null;
  }

  async pagar(id: string, actor: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.compra.updateMany({
        where: { id, estado: 'PENDIENTE' },
        data: { estado: 'PAGADA', pagadaEn: new Date(), pagadaPorId: actor },
      });
      const fila = await tx.compra.findUnique({ where: { id }, include: INCLUIR });
      return fila && detallar(fila);
    });
  }

  async pedidos(): Promise<PedidosSugeridos> {
    const filas = await this.prisma.$queryRaw<FilaReposicion[]>`
      SELECT r.id AS "repuestoId", r.sku, r.nombre, r.stock::float8 AS stock,
             r.stock_minimo::float8 AS minimo, (r.stock_minimo - r.stock)::float8 AS cantidad,
             p.id AS "proveedorId", p.nombre AS "proveedorNombre", p.correo AS "proveedorCorreo"
      FROM repuesto r
      LEFT JOIN LATERAL (
        SELECT m.proveedor_id
        FROM movimiento_inventario m
        LEFT JOIN linea_compra l ON l.id = m.linea_compra_id
        LEFT JOIN compra c ON c.id = l.compra_id
        WHERE m.repuesto_id = r.id AND m.tipo = 'ENTRADA' AND m.proveedor_id IS NOT NULL
        ORDER BY COALESCE(c.fecha, (m.creado_en AT TIME ZONE 'UTC' AT TIME ZONE 'America/Bogota')::date) DESC,
                 m.creado_en DESC, m.id DESC
        LIMIT 1
      ) ultima ON true
      LEFT JOIN proveedor p ON p.id = ultima.proveedor_id
      WHERE r.stock_minimo > 0 AND r.stock < r.stock_minimo
      ORDER BY p.nombre, p.id, r.nombre, r.sku
    `;
    const grupos = new Map<string, PedidosSugeridos['pedidos'][number]>();
    const sinProveedor: Reposicion[] = [];
    for (const { proveedorId, proveedorNombre, proveedorCorreo, ...repuesto } of filas) {
      if (!proveedorId || !proveedorNombre) {
        sinProveedor.push(repuesto);
        continue;
      }
      let grupo = grupos.get(proveedorId);
      if (!grupo) {
        grupo = {
          proveedor: { id: proveedorId, nombre: proveedorNombre, correo: proveedorCorreo },
          repuestos: [],
        };
        grupos.set(proveedorId, grupo);
      }
      grupo.repuestos.push(repuesto);
    }
    return { pedidos: [...grupos.values()], sinProveedor };
  }
}
