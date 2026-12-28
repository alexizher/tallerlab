import { encolarTelegramCobros } from './encolar-telegram-cobros.js';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ENVIADOR_CORREO, type EnviadorCorreo } from '../../../shared/domain/index.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import {
  AVISOS_SUSCRIPCION_REPOSITORIO,
  type AvisosSuscripcionRepositorio,
  URL_SUSCRIPCION,
  type UrlSuscripcion,
} from '../domain/avisos-suscripcion.js';
import { avisosDePago, VENTANA_AVISOS_MS } from '../domain/avisos-pago.js';
import { correoDePago } from '../domain/correos-cobros.js';
import { tieneGratuidad } from '../../../shared/domain/estado-taller.js';

const ESTADOS_SIN_RESOLVER: readonly string[] = ['PENDIENTE', 'RECHAZADO', 'FALLIDO'];

/**
 * Revisa también fuera del horario de renovación. Las marcas son independientes por canal.
 * Entrega como máximo una vez: la marca se guarda antes de enviar y se borra si el envío falla,
 * así que un timeout del SMTP con el correo ya entregado puede producir un duplicado.
 */
@Injectable()
export class EnviarAvisosPago {
  private readonly logger = new Logger(EnviarAvisosPago.name);

  constructor(
    private readonly prisma: PrismaPlataforma,
    @Inject(AVISOS_SUSCRIPCION_REPOSITORIO) private readonly talleres: AvisosSuscripcionRepositorio,
    @Inject(ENVIADOR_CORREO) private readonly correo: EnviadorCorreo,
    @Inject(ENV) private readonly env: Env,
    @Inject(URL_SUSCRIPCION) private readonly url: UrlSuscripcion,
  ) {}

  async ejecutar(tallerId: string, ahora: Date): Promise<void> {
    const taller = await this.talleres.taller(tallerId);
    if (!taller || tieneGratuidad(taller, ahora) || taller.estado === 'SUSPENDIDO') return;
    const cobros = await this.prisma.cobro.findMany({
      where: {
        tallerId,
        creadoEn: { gte: new Date(ahora.getTime() - VENTANA_AVISOS_MS) },
        estado: { in: ['PENDIENTE', 'RECHAZADO', 'FALLIDO'] },
      },
      orderBy: { creadoEn: 'asc' },
      include: { avisos: { select: { tipo: true, canal: true } } },
    });
    for (const cobro of cobros) {
      // Un pago posterior puede haber resuelto la cobertura de un intento anterior.
      const cubierto = await this.prisma.periodoPagado.findFirst({
        where: { tallerId, inicio: { lte: cobro.periodoInicio }, fin: { gte: cobro.periodoFin } },
        select: { id: true },
      });
      if (cubierto) continue;
      for (const canal of ['TALLER', 'PLATAFORMA', 'TELEGRAM'] as const) {
        if (canal === 'TELEGRAM' && !this.env.TELEGRAM_BOT_TOKEN) continue;
        const enviados = cobro.avisos
          .filter((aviso) => aviso.canal === canal)
          .map((aviso) => aviso.tipo);
        for (const tipo of avisosDePago(
          cobro.estado,
          Boolean(cobro.refPagoSim),
          cobro.creadoEn,
          ahora,
          enviados,
        )) {
          const para =
            canal === 'PLATAFORMA' ? this.env.CORREO_AVISOS_PLATAFORMA : taller.correoAdmin;
          const marca = `COBRO:${cobro.id}:${tipo}:${canal}`;
          if (canal !== 'TELEGRAM' && !para) {
            this.logger.warn(`Aviso ${marca} omitido: sin correo de destino`);
            continue;
          }
          const contenido = correoDePago(
            tipo,
            {
              nombre: taller.nombre,
              bill: cobro.bill,
              enlace: this.url(taller.slug),
              razon: cobro.razon,
              proximoReintento:
                cobro.proximoReintento && cobro.proximoReintento > ahora
                  ? cobro.proximoReintento
                  : null,
            },
            canal === 'PLATAFORMA',
          );
          const agregado = await this.prisma.$transaction(async (tx) => {
            // Un webhook pudo resolver el cobro mientras se recorría el bucle.
            const actual = await tx.cobro.findUnique({
              where: { id: cobro.id },
              select: { estado: true },
            });
            if (!actual || !ESTADOS_SIN_RESOLVER.includes(actual.estado)) return 'RESUELTO';
            const { count } = await tx.avisoCobro.createMany({
              data: [{ cobroId: cobro.id, tipo, canal }],
              skipDuplicates: true,
            });
            if (count !== 1) return 'DUPLICADO';
            if (canal === 'TELEGRAM')
              await encolarTelegramCobros(tx, tallerId, cobro.id, contenido);
            return 'AGREGADO';
          });
          if (agregado === 'RESUELTO') break;
          if (agregado !== 'AGREGADO' || canal === 'TELEGRAM' || !para) continue;
          try {
            await this.correo.enviar({ para, ...contenido });
          } catch (error) {
            await this.prisma.avisoCobro.deleteMany({ where: { cobroId: cobro.id, tipo, canal } });
            this.logger.error(
              `No se pudo enviar ${marca}: ${error instanceof Error ? error.message : String(error)}`,
            );
          }
        }
      }
    }
  }
}
