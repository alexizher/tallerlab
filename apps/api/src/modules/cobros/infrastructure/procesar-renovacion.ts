import { Inject, Injectable, Logger } from '@nestjs/common';
import { contactoPagador, type ContactoPagador } from '@tallerlab/contracts';
import { randomUUID } from 'node:crypto';
import { CIFRADOR, type Cifrador } from '../../../shared/domain/index.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { terminosDelSiguienteCobro } from '../../../shared/infrastructure/taller/catalogo-planes.js';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import {
  PASARELA_PAGO,
  type PasarelaPago,
  type ResultadoPasarela,
} from '../domain/pasarela-pago.js';
import { modoCoincide, sinPagoDePrueba } from '../domain/modo-de-pago.js';
import { despuesDeFallo, proximaRenovacion, siguientePeriodo } from '../domain/reglas-cobro.js';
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
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Un contacto ilegible no frena la renovación: se cobra sin él, como en los perfiles viejos. */
  private leerContacto(tallerId: string, cifrado: string | null): ContactoPagador | null {
    if (!cifrado) return null;
    try {
      return contactoPagador.parse(JSON.parse(this.cifrador.descifrar(cifrado)));
    } catch {
      // El mensaje del error puede traer un trozo de la dirección: no se registra.
      this.logger.warn(`No se pudo leer el contacto guardado de ${tallerId}; se cobra sin él`);
      return null;
    }
  }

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
      orderBy: { creadoEn: 'desc' },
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
        creadoEn: true,
      },
    });

    if (ultimoIntento?.estado === 'PENDIENTE') {
      if (ultimoIntento.refPagoSim) {
        const resultado = this.leer(await this.pasarela.consultar(ultimoIntento.refPagoSim));
        if (this.coincide(resultado, ultimoIntento.bill, ultimoIntento.valorCop)) {
          await this.resolver(tallerId, ultimoIntento, resultado, ahora);
        }
      }
      return;
    }

    if (tieneGratuidad(taller, ahora) || (taller.pruebaHasta && taller.pruebaHasta > ahora)) return;
    if (ultimoIntento?.estado === 'APROBADO') return;
    const renovacion = proximaRenovacion(cobertura.fin, taller);
    if (renovacion > ahora) return;
    // Un pago manual que falló antes de la fecha de renovación no la reemplaza.
    const reintento = ultimoIntento && ultimoIntento.creadoEn >= renovacion ? ultimoIntento : null;
    if (reintento && (!reintento.proximoReintento || reintento.proximoReintento > ahora)) return;

    const periodo = reintento
      ? { inicio: reintento.periodoInicio, fin: reintento.periodoFin }
      : siguientePeriodo(cobertura.fin > ahora ? cobertura.fin : null, ahora);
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
        orderBy: { creadoEn: 'desc' },
        select: { id: true, estado: true },
      });
      if (vigente?.id !== ultimoIntento?.id || vigente?.estado !== ultimoIntento?.estado)
        return null;
      const pendiente = await tx.cobro.count({
        where: { tallerId, estado: 'PENDIENTE', periodoInicio: { gte: inicioPeriodo } },
      });
      if (pendiente) return null;
      const anteriores = await tx.cobro.count({
        where: { tallerId, periodoInicio: periodo.inicio },
      });
      // Un reintento repite el plan y el importe del intento que falló.
      const terminos = reintento ?? (await terminosDelSiguienteCobro(tx, condiciones));
      return tx.cobro.create({
        data: {
          id: cobroId,
          tallerId,
          periodoInicio: periodo.inicio,
          periodoFin: periodo.fin,
          plan: terminos.plan,
          valorCop: terminos.valorCop,
          ...(terminos.condiciones === null ? {} : { condiciones: terminos.condiciones }),
          intento: anteriores + 1,
          bill,
          creadoEn: ahora,
        },
        select: { plan: true, valorCop: true, intento: true },
      });
    });
    if (!cobro) return;
    const { plan, valorCop, intento } = cobro;

    let resultado: ResultadoPasarela;
    try {
      const respuesta = await this.pasarela.cobrar({
        tokenTarjeta: this.cifrador.descifrar(perfil.tokenCifrado),
        clienteId: perfil.pagosimClienteId,
        tipoDocumento: perfil.tipoDocumento,
        documento: this.cifrador.descifrar(perfil.documentoCifrado),
        contacto: this.leerContacto(tallerId, perfil.contactoCifrado),
        nombre: perfil.nombre,
        apellido: perfil.apellido,
        email: perfil.email,
        bill,
        descripcion: `Renovación TallerLab ${plan}, taller ${taller.slug}`,
        valorCop,
        ip: this.cifrador.descifrar(perfil.ipCifrada),
        tallerId,
        cobroId,
        urlRespuesta: new URL('/suscripcion', this.env.PAYMENTS_PUBLIC_BASE_URL!).href,
      });
      resultado = this.leer(respuesta);
    } catch (error) {
      this.logger.error(
        `No se pudo iniciar la renovación ${bill}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return;
    }

    // Un rechazo definitivo de la petición no trae factura: PagoSim no creó la transacción.
    const sinTransaccion = resultado.estado === 'FALLIDO' && !resultado.refPagoSim;
    if (!sinTransaccion && !this.coincide(resultado, bill, valorCop)) {
      this.logger.warn(`Respuesta sin conciliar para renovación ${bill}`);
      return;
    }
    await this.resolver(
      tallerId,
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

  private leer(resultado: ResultadoPasarela): ResultadoPasarela {
    return sinPagoDePrueba(resultado, this.env.PAGOSIM_TEST ?? false);
  }

  private coincide(resultado: ResultadoPasarela, bill: string, valorCop: number): boolean {
    return (
      resultado.estado !== 'DESCONOCIDO' &&
      resultado.bill === bill &&
      Number(resultado.monto) === valorCop &&
      resultado.moneda === 'COP' &&
      modoCoincide(resultado, this.env.PAGOSIM_TEST ?? false) &&
      (resultado.estado === 'PENDIENTE' ||
        (Boolean(resultado.refPagoSim) && Boolean(resultado.transaccionId)))
    );
  }

  private async resolver(
    tallerId: string,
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
    await this.prisma.$transaction(async (tx) => {
      const cambio = await tx.cobro.updateMany({
        where: { id: cobro.id, estado: 'PENDIENTE' },
        data: {
          razon: resultado.razon ?? null,
          estado: terminal,
          // Una respuesta sin datos no borra la referencia que ya trajo el webhook.
          ...(resultado.refPagoSim && { refPagoSim: resultado.refPagoSim }),
          ...(resultado.transaccionId && { transaccionId: resultado.transaccionId }),
          revisarDesde: terminal === 'PENDIENTE' ? ahora : null,
          aplicadoEn: terminal === 'APROBADO' ? ahora : null,
          proximoReintento: despues?.proximoReintento ?? null,
        },
      });
      if (cambio.count === 1 && terminal === 'APROBADO') {
        await aplicarPago(tx, tallerId, cobro.id);
        await tx.perfilCobro.update({ where: { tallerId }, data: { estado: 'ACTIVO' } });
      } else if (cambio.count === 1 && despues?.tipo === 'EN_MORA') {
        await tx.perfilCobro.update({ where: { tallerId }, data: { estado: 'EN_MORA' } });
      }
    });
  }
}
