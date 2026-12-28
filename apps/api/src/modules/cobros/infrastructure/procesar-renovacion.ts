import { encolarTelegramCobros } from './encolar-telegram-cobros.js';
import { correoDeRenovacion } from '../domain/correos-cobros.js';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  ENVIADOR_CORREO,
  type EnviadorCorreo,
  CIFRADOR,
  type Cifrador,
} from '../../../shared/domain/index.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { terminosDelSiguienteCobro } from '../../../shared/infrastructure/taller/catalogo-planes.js';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import {
  PASARELA_PAGO,
  type PasarelaPago,
  type ResultadoPasarela,
} from '../domain/pasarela-pago.js';
import { URL_SUSCRIPCION, type UrlSuscripcion } from '../domain/avisos-suscripcion.js';
import { despuesDeFallo, fechaDeRenovacion, siguientePeriodo } from '../domain/reglas-cobro.js';
import { aplicarPago } from './aplicar-pago.js';
import { tieneGratuidad } from '../../../shared/domain/estado-taller.js';

const ESTADOS_TERMINALES = new Set(['APROBADO', 'RECHAZADO', 'FALLIDO']);

@Injectable()
export class ProcesarRenovacion {
  private readonly logger = new Logger(ProcesarRenovacion.name);

  constructor(
    private readonly prisma: PrismaPlataforma,
    @Inject(PASARELA_PAGO) private readonly pasarela: PasarelaPago,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(ENVIADOR_CORREO) private readonly correo: EnviadorCorreo,
    @Inject(ENV) private readonly env: Env,
    @Inject(URL_SUSCRIPCION) private readonly urlSuscripcion: UrlSuscripcion,
  ) {}

  async ejecutar(tallerId: string, ahora: Date): Promise<void> {
    if (this.env.PAYMENTS_PROVIDER !== 'pagosim') return;
    const taller = await this.prisma.taller.findUnique({
      where: { id: tallerId },
      select: {
        estado: true,
        exentoCobro: true,
        gratisHasta: true,
        pruebaHasta: true,
        slug: true,
      },
    });
    if (!taller || taller.estado === 'SUSPENDIDO') return;

    const perfil = await this.prisma.perfilCobro.findUnique({ where: { tallerId } });
    if (!perfil || perfil.estado === 'CANCELADO' || !perfil.renovacionAuto) return;
    if (!perfil.ipCifrada) {
      this.logger.warn(`Renovación omitida para ${tallerId}: falta la IP cifrada del perfil`);
      return;
    }

    const cobertura = await this.prisma.periodoPagado.findFirst({
      where: { tallerId },
      orderBy: { fin: 'desc' },
      select: { fin: true },
    });
    if (!cobertura) return;

    const inicioPeriodo = cobertura.fin;
    const ultimoIntento = await this.prisma.cobro.findFirst({
      where: { tallerId, periodoInicio: { gte: inicioPeriodo } },
      orderBy: [{ periodoInicio: 'desc' }, { intento: 'desc' }],
      select: {
        id: true,
        bill: true,
        estado: true,
        intento: true,
        periodoInicio: true,
        periodoFin: true,
        plan: true,
        valorCop: true,
        condiciones: true,
        refPagoSim: true,
        proximoReintento: true,
      },
    });

    if (ultimoIntento?.estado === 'PENDIENTE') {
      if (ultimoIntento.refPagoSim) {
        const resultado = await this.pasarela.consultar(ultimoIntento.refPagoSim);
        if (this.coincide(resultado, ultimoIntento.bill, ultimoIntento.valorCop)) {
          await this.resolver(tallerId, taller.slug, perfil.email, ultimoIntento, resultado, ahora);
        }
      }
      return;
    }

    if (tieneGratuidad(taller, ahora) || (taller.pruebaHasta && taller.pruebaHasta > ahora)) return;
    if (ultimoIntento) {
      if (ultimoIntento.estado === 'APROBADO') return;
      if (!ultimoIntento.proximoReintento || ultimoIntento.proximoReintento > ahora) return;
    } else if (fechaDeRenovacion(cobertura.fin) > ahora) {
      return;
    }

    const periodo = ultimoIntento
      ? { inicio: ultimoIntento.periodoInicio, fin: ultimoIntento.periodoFin }
      : siguientePeriodo(cobertura.fin > ahora ? cobertura.fin : null, ahora);
    const intento = (ultimoIntento?.intento ?? 0) + 1;
    const bill = `TLB-${tallerId.slice(0, 8)}-${randomUUID()}`;
    const cobroId = randomUUID();
    const cobro = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM taller WHERE id = ${tallerId}::uuid FOR UPDATE`;
      const condiciones = await tx.taller.findUnique({
        where: { id: tallerId },
        select: {
          estado: true,
          exentoCobro: true,
          gratisHasta: true,
          pruebaHasta: true,
          plan: true,
          planSiguiente: true,
          precioMensualEspecialCop: true,
        },
      });
      if (
        !condiciones ||
        condiciones.estado === 'SUSPENDIDO' ||
        tieneGratuidad(condiciones, ahora) ||
        (condiciones.pruebaHasta && condiciones.pruebaHasta > ahora)
      )
        return null;

      const vigente = await tx.cobro.findFirst({
        where: { tallerId, periodoInicio: { gte: inicioPeriodo } },
        orderBy: [{ periodoInicio: 'desc' }, { intento: 'desc' }],
        select: { id: true, estado: true },
      });
      if (vigente?.id !== ultimoIntento?.id || vigente?.estado !== ultimoIntento?.estado)
        return null;
      // Un reintento repite el plan y el importe del intento que falló.
      const terminos = ultimoIntento ?? (await terminosDelSiguienteCobro(tx, condiciones));
      return tx.cobro.create({
        data: {
          id: cobroId,
          tallerId,
          periodoInicio: periodo.inicio,
          periodoFin: periodo.fin,
          plan: terminos.plan,
          valorCop: terminos.valorCop,
          ...(terminos.condiciones === null ? {} : { condiciones: terminos.condiciones }),
          intento,
          bill,
        },
        select: { plan: true, valorCop: true },
      });
    });
    if (!cobro) return;
    const { plan, valorCop } = cobro;

    let resultado: ResultadoPasarela;
    try {
      resultado = await this.pasarela.cobrar({
        tokenTarjeta: this.cifrador.descifrar(perfil.tokenCifrado),
        clienteId: perfil.pagosimClienteId,
        tipoDocumento: perfil.tipoDocumento,
        documento: this.cifrador.descifrar(perfil.documentoCifrado),
        nombre: perfil.nombre,
        apellido: perfil.apellido,
        email: perfil.email,
        bill,
        descripcion: `Renovación TallerLab ${plan}`,
        valorCop,
        ip: this.cifrador.descifrar(perfil.ipCifrada),
        tallerId,
        cobroId,
        urlRespuesta: new URL('/suscripcion', this.env.PAYMENTS_PUBLIC_BASE_URL!).href,
      });
    } catch (error) {
      this.logger.error(
        `No se pudo iniciar la renovación ${bill}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return;
    }

    if (!this.coincide(resultado, bill, valorCop)) {
      this.logger.warn(`Respuesta sin conciliar para renovación ${bill}`);
      return;
    }
    await this.resolver(
      tallerId,
      taller.slug,
      perfil.email,
      {
        id: cobroId,
        bill,
        estado: 'PENDIENTE',
        intento,
      },
      resultado,
      ahora,
    );
  }

  private coincide(resultado: ResultadoPasarela, bill: string, valorCop: number): boolean {
    return (
      resultado.estado !== 'DESCONOCIDO' &&
      resultado.bill === bill &&
      Number(resultado.monto) === valorCop &&
      resultado.moneda === 'COP' &&
      resultado.prueba === this.env.PAGOSIM_TEST &&
      (resultado.estado === 'PENDIENTE' ||
        (Boolean(resultado.refPagoSim) && Boolean(resultado.transaccionId)))
    );
  }

  private async resolver(
    tallerId: string,
    slug: string,
    email: string,
    cobro: {
      id: string;
      bill: string;
      estado: string;
      intento: number;
    },
    resultado: ResultadoPasarela,
    ahora: Date,
  ): Promise<void> {
    if (resultado.estado === 'DESCONOCIDO') return;
    const terminal = ESTADOS_TERMINALES.has(resultado.estado) ? resultado.estado : 'PENDIENTE';
    const despues =
      terminal === 'RECHAZADO' || terminal === 'FALLIDO'
        ? despuesDeFallo(cobro.intento, ahora)
        : null;
    const correo = correoDeRenovacion(cobro.bill, this.urlSuscripcion(slug));
    const actualizado = await this.prisma.$transaction(async (tx) => {
      const cambio = await tx.cobro.updateMany({
        where: { id: cobro.id, estado: 'PENDIENTE' },
        data: {
          razon: resultado.razon ?? null,
          estado: terminal,
          refPagoSim: resultado.refPagoSim,
          transaccionId: resultado.transaccionId,
          revisarDesde: terminal === 'PENDIENTE' ? ahora : null,
          aplicadoEn: terminal === 'APROBADO' ? ahora : null,
          proximoReintento: despues?.proximoReintento ?? null,
        },
      });
      if (cambio.count === 1 && terminal === 'APROBADO') {
        await aplicarPago(tx, tallerId, cobro.id);
        await tx.perfilCobro.update({ where: { tallerId }, data: { estado: 'ACTIVO' } });
        if (this.env.TELEGRAM_BOT_TOKEN)
          await encolarTelegramCobros(tx, tallerId, cobro.id, correo);
      } else if (cambio.count === 1 && despues?.tipo === 'EN_MORA') {
        await tx.perfilCobro.update({ where: { tallerId }, data: { estado: 'EN_MORA' } });
      }
      return cambio.count;
    });

    if (actualizado !== 1) return;
    if (terminal === 'APROBADO') {
      await this.avisar(email, correo.asunto, correo.texto);
    }
  }

  private async avisar(para: string, asunto: string, texto: string): Promise<void> {
    try {
      await this.correo.enviar({ para, asunto, texto });
    } catch (error) {
      this.logger.error(
        `No se pudo enviar el aviso de cobro a ${para}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
