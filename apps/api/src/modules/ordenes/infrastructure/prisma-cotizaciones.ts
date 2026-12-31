import { randomBytes } from 'node:crypto';
import {
  lineasCotizacion,
  type CotizacionPublica,
  type CotizacionTaller,
  type EstadoCotizacion,
  type DecisionCotizacion,
  type NuevaCotizacion,
  type ConsultaCotizaciones,
} from '@tallerlab/contracts';
import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import {
  CIFRADOR,
  type Cifrador,
  hashDeTokenEnlace,
  tokenEnlaceValido,
  Result,
  paginaCon,
  tramo,
} from '../../../shared/domain/index.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import type {
  CotizacionesRepositorio,
  ErrorCotizacion,
} from '../domain/cotizaciones-repositorio.js';
import {
  estadoCotizacion,
  MAX_TOTAL_COTIZACION,
  totalCotizacion,
  venceCotizacion,
} from '../domain/cotizacion.js';

const moto = {
  select: {
    id: true,
    placa: true,
    kmActual: true,
    motor: true,
    marca: true,
    modelo: true,
    clienteId: true,
    cliente: { select: { archivadoEn: true, borradoAtendidoEn: true } },
  },
} satisfies Prisma.MotoDefaultArgs;
type Fila = Prisma.CotizacionGetPayload<{ include: { moto: typeof moto } }>;

function titularVigente(fila: Pick<Fila, 'clienteId' | 'moto'>): boolean {
  const { cliente } = fila.moto;
  return (
    fila.clienteId === fila.moto.clienteId && !cliente.archivadoEn && !cliente.borradoAtendidoEn
  );
}

function vistaPublica(fila: Fila, ahora: Date): CotizacionPublica {
  return {
    vehiculo: `${fila.moto.marca} ${fila.moto.modelo}`,
    estado: estadoCotizacion(fila.estado, fila.venceEn, ahora),
    venceEn: fila.venceEn.toISOString(),
    notas: fila.notas,
    total: fila.total.toNumber(),
    lineas: lineasCotizacion.parse(fila.lineas).map((linea) => ({
      tipo: linea.tipo,
      descripcion: linea.descripcion,
      cantidad: linea.cantidad,
      precioUnitario: linea.precioUnitario,
      ...(linea.tipo === 'REPUESTO' ? { procedencia: linea.procedencia } : {}),
    })),
  };
}

function filtroEstado(
  estado: EstadoCotizacion | undefined,
  ahora: Date,
): Prisma.CotizacionWhereInput {
  if (!estado) return {};
  if (estado === 'VENCIDA') return { estado: 'ENVIADA', venceEn: { lte: ahora } };
  if (estado === 'ENVIADA') return { estado, venceEn: { gt: ahora } };
  return { estado };
}

@Injectable()
export class PrismaCotizaciones implements CotizacionesRepositorio {
  constructor(
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
  ) {}

  async crear(
    datos: NuevaCotizacion,
    ahora: Date,
  ): Promise<Result<CotizacionTaller, ErrorCotizacion>> {
    const total = totalCotizacion(datos.lineas);
    if (total > MAX_TOTAL_COTIZACION) return Result.fail('TOTAL_INVALIDO');
    return this.prisma.$transaction(async (tx) => {
      const vehiculo = await tx.moto.findFirst({
        where: { id: datos.motoId, cliente: { archivadoEn: null, borradoAtendidoEn: null } },
        select: { id: true, clienteId: true },
      });
      if (!vehiculo) return Result.fail('MOTO_NO_EXISTE');
      const repuestos = [
        ...new Set(
          datos.lineas.flatMap((linea) =>
            linea.tipo === 'REPUESTO' && linea.repuestoId ? [linea.repuestoId] : [],
          ),
        ),
      ];
      const encontrados = await tx.repuesto.count({ where: { id: { in: repuestos } } });
      if (encontrados !== repuestos.length) return Result.fail('REPUESTO_NO_EXISTE');
      const token = randomBytes(24).toString('base64url');
      const fila = await tx.cotizacion.create({
        data: {
          tallerId: ContextoTaller.actual(),
          motoId: datos.motoId,
          clienteId: vehiculo.clienteId,
          notas: datos.notas || null,
          total,
          creadaEn: ahora,
          venceEn: venceCotizacion(ahora, datos.vigenciaDias),
          lineas: datos.lineas,
          enlaceHash: hashDeTokenEnlace(token),
          enlaceCifrado: this.cifrador.cifrar(token),
        },
        include: { moto },
      });
      return Result.ok(this.vistaTaller(fila, ahora));
    });
  }

  async listar({ estado, pagina }: ConsultaCotizaciones, ahora: Date) {
    const where = filtroEstado(estado, ahora);
    const total = await this.prisma.cotizacion.count({ where });
    const filas = await this.prisma.cotizacion.findMany({
      where,
      include: { moto },
      orderBy: [{ creadaEn: 'desc' }, { id: 'desc' }],
      ...tramo(pagina),
    });
    return paginaCon(
      filas.map((fila) => this.vistaTaller(fila, ahora)),
      pagina,
      total,
    );
  }

  async detalle(id: string, ahora: Date) {
    const fila = await this.prisma.cotizacion.findUnique({ where: { id }, include: { moto } });
    return fila ? this.vistaTaller(fila, ahora) : null;
  }

  async porEnlace(token: string, ahora: Date) {
    if (!tokenEnlaceValido(token)) return null;
    const fila = await this.prisma.cotizacion.findUnique({
      where: { enlaceHash: hashDeTokenEnlace(token) },
      include: { moto },
    });
    return fila && titularVigente(fila) ? vistaPublica(fila, ahora) : null;
  }

  async decidir(
    token: string,
    decision: DecisionCotizacion,
    ahora: Date,
  ): Promise<Result<CotizacionPublica, ErrorCotizacion>> {
    if (!tokenEnlaceValido(token)) return Result.fail('NO_EXISTE');
    const enlaceHash = hashDeTokenEnlace(token);
    return this.prisma.$transaction(async (tx) => {
      const anterior = await tx.cotizacion.findUnique({ where: { enlaceHash }, include: { moto } });
      if (!anterior || !titularVigente(anterior)) return Result.fail('NO_EXISTE');
      const [fila] = await tx.cotizacion.updateManyAndReturn({
        where: {
          enlaceHash,
          estado: 'ENVIADA',
          venceEn: { gt: ahora },
          moto: {
            clienteId: anterior.clienteId,
            cliente: { archivadoEn: null, borradoAtendidoEn: null },
          },
        },
        data: { estado: decision },
        include: { moto },
      });
      if (fila) return Result.ok(vistaPublica(fila, ahora));
      return Result.fail('YA_RESUELTA');
    });
  }

  async aceptada(id: string, motoId: string) {
    const fila = await this.prisma.cotizacion.findFirst({
      where: { id, motoId, estado: 'ACEPTADA' },
      select: { lineas: true, clienteId: true, moto },
    });
    return fila && titularVigente(fila) ? lineasCotizacion.parse(fila.lineas) : null;
  }

  async destinatario(id: string) {
    const fila = await this.prisma.cotizacion.findUnique({
      where: { id },
      select: {
        clienteId: true,
        moto: {
          select: {
            clienteId: true,
            cliente: { include: { usuario: { select: { email: true } } } },
          },
        },
      },
    });
    if (!fila) return null;
    const cliente = fila.moto.cliente;
    if (fila.clienteId !== fila.moto.clienteId || cliente.archivadoEn || cliente.borradoAtendidoEn)
      return null;
    return {
      usuarioId: cliente.usuarioId,
      email: cliente.usuario.email,
      telefono: cliente.telefonoCifrado ? this.cifrador.descifrar(cliente.telefonoCifrado) : null,
      ultimoMensajeWhatsappEn: cliente.ultimoMensajeWhatsappEn,
      avisos: { CORREO: cliente.avisoCorreo, WHATSAPP: cliente.avisoWhatsapp },
    };
  }

  private vistaTaller(fila: Fila, ahora: Date): CotizacionTaller {
    return {
      ...vistaPublica(fila, ahora),
      id: fila.id,
      token: this.cifrador.descifrar(fila.enlaceCifrado),
      creadaEn: fila.creadaEn.toISOString(),
      ordenId: fila.ordenId,
      moto: {
        id: fila.moto.id,
        placa: fila.moto.placa,
        kmActual: fila.moto.kmActual,
        motor: fila.moto.motor,
      },
      lineas: lineasCotizacion.parse(fila.lineas),
    };
  }
}
