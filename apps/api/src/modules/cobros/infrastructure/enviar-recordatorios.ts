import { Inject, Injectable, Logger } from '@nestjs/common';
import { ENVIADOR_CORREO, type EnviadorCorreo } from '../../../shared/domain/index.js';
import { tieneGratuidad } from '../../../shared/domain/estado-taller.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import { terminosDelSiguienteCobro } from '../../../shared/infrastructure/taller/catalogo-planes.js';
import { recordatorioQueToca } from '../domain/avisos-renovacion.js';
import {
  AVISOS_SUSCRIPCION_REPOSITORIO,
  type AvisosSuscripcionRepositorio,
  URL_SUSCRIPCION,
  type UrlSuscripcion,
} from '../domain/avisos-suscripcion.js';
import { correoDeRecordatorio } from '../domain/correos-cobros.js';
import { encolarTelegramCobros } from './encolar-telegram-cobros.js';

/** Recordatorios antes de renovar o terminar la suscripción: uno por fecha, tipo y canal. */
@Injectable()
export class EnviarRecordatorios {
  private readonly logger = new Logger(EnviarRecordatorios.name);

  constructor(
    private readonly prisma: PrismaPlataforma,
    @Inject(AVISOS_SUSCRIPCION_REPOSITORIO) private readonly talleres: AvisosSuscripcionRepositorio,
    @Inject(ENVIADOR_CORREO) private readonly correo: EnviadorCorreo,
    @Inject(ENV) private readonly env: Env,
    @Inject(URL_SUSCRIPCION) private readonly url: UrlSuscripcion,
  ) {}

  async ejecutar(tallerId: string, ahora: Date): Promise<void> {
    const taller = await this.prisma.taller.findUnique({
      where: { id: tallerId },
      select: {
        slug: true,
        nombre: true,
        estado: true,
        exentoCobro: true,
        modoAcceso: true,
        gratisHasta: true,
        pruebaHasta: true,
        plan: true,
        planSiguiente: true,
        precioMensualEspecialCop: true,
        perfilCobro: {
          select: {
            estado: true,
            renovacionAuto: true,
            ipCifrada: true,
            tarjetaVence: true,
            marca: true,
            ultimosCuatro: true,
          },
        },
        periodosPagados: { select: { fin: true }, orderBy: { fin: 'desc' }, take: 1 },
      },
    });
    const pagadoHasta = taller?.periodosPagados[0]?.fin;
    if (!taller || !pagadoHasta || taller.estado === 'SUSPENDIDO') return;
    // Una gratuidad con fecha solo aplaza el cobro; de por vida no hay nada que recordar.
    if (taller.exentoCobro && tieneGratuidad(taller, ahora)) return;

    const perfil = taller.perfilCobro;
    const aviso = recordatorioQueToca(
      {
        pagadoHasta,
        pruebaHasta: taller.pruebaHasta,
        gratisHasta: taller.gratisHasta,
        // Las mismas condiciones con las que `ProcesarRenovacion` cobra.
        renovacionAutomatica: Boolean(
          perfil && perfil.estado !== 'CANCELADO' && perfil.renovacionAuto && perfil.ipCifrada,
        ),
        tarjetaVence: perfil?.tarjetaVence ?? null,
      },
      ahora,
    );
    if (!aviso) return;
    const enCurso = await this.prisma.cobro.count({
      where: { tallerId, estado: 'PENDIENTE', periodoInicio: { gte: pagadoHasta } },
    });
    if (enCurso > 0) return;

    const { valorCop } = await terminosDelSiguienteCobro(this.prisma, taller);
    const contenido = correoDeRecordatorio(aviso, {
      nombre: taller.nombre,
      enlace: this.url(taller.slug),
      valorCop,
      marca: perfil?.marca ?? null,
      ultimosCuatro: perfil?.ultimosCuatro ?? null,
      pagadoHasta,
      pasaASoloLectura: taller.modoAcceso === 'AUTOMATICO',
    });
    const marca = { tallerId, fecha: aviso.fecha, tipo: aviso.tipo };
    if (this.env.TELEGRAM_BOT_TOKEN) await this.porTelegram(marca, contenido);
    await this.porCorreo(marca, contenido);
  }

  /** Un fallo aquí no impide el correo. */
  private async porTelegram(marca: Marca, contenido: Contenido): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.avisoRenovacion.createMany({
          data: [{ ...marca, canal: 'TELEGRAM' }],
          skipDuplicates: true,
        });
        if (count === 1) {
          await encolarTelegramCobros(tx, marca.tallerId, marca.tallerId, contenido);
        }
      });
    } catch (error) {
      this.registrarFallo(marca, 'TELEGRAM', error);
    }
  }

  private async porCorreo(marca: Marca, contenido: Contenido): Promise<void> {
    const para = (await this.talleres.taller(marca.tallerId))?.correoAdmin;
    if (!para) {
      this.logger.warn(`Recordatorio ${marca.tipo} de ${marca.tallerId} sin correo de destino`);
      return;
    }
    const fila = { ...marca, canal: 'TALLER' };
    const { count } = await this.prisma.avisoRenovacion.createMany({
      data: [fila],
      skipDuplicates: true,
    });
    if (count !== 1) return;
    try {
      await this.correo.enviar({ para, ...contenido });
    } catch (error) {
      await this.prisma.avisoRenovacion.deleteMany({ where: fila });
      this.registrarFallo(marca, 'TALLER', error);
    }
  }

  private registrarFallo(marca: Marca, canal: string, error: unknown): void {
    this.logger.error(
      `No se pudo enviar el recordatorio ${marca.tipo} de ${marca.tallerId} (${canal}): ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

interface Marca {
  readonly tallerId: string;
  readonly fecha: Date;
  readonly tipo: string;
}
interface Contenido {
  readonly asunto: string;
  readonly texto: string;
}
