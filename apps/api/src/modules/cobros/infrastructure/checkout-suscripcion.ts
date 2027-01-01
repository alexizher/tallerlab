import {
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { CIFRADOR, type Cifrador, RELOJ, type Reloj } from '../../../shared/domain/index.js';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import { terminosDelSiguienteCobro } from '../../../shared/infrastructure/taller/catalogo-planes.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { ErrorPasarela, PASARELA_PAGO, type PasarelaPago } from '../domain/pasarela-pago.js';
import { MOTIVO_MODO_PRUEBAS, modoCoincide, sinPagoDePrueba } from '../domain/modo-de-pago.js';
import type {
  ConfirmacionPagoSim,
  EntradaCheckout,
  EstadoPagoSuscripcion,
  ServicioCheckoutSuscripcion,
} from '../domain/checkout.js';
import { verificarYAplicar } from './confirmar-pagosim.js';
import { configuracionDe, historialDe } from './consultas-suscripcion.js';
import { periodoPorPagar } from './periodo-por-pagar.js';
import { registrarCobro } from './registro-cobros.js';
import { resolverCobro } from './resolver-cobro.js';
import { tieneGratuidad } from '../../../shared/domain/estado-taller.js';

/** Pagos que se consultan en PagoSim en cada revisión periódica. */
const MAXIMO_POR_REVISION = 50;

interface CobroPorConciliar {
  readonly id: string;
  readonly tallerId: string;
  readonly bill: string;
  readonly estado: EstadoPagoSuscripcion;
  readonly valorCop: number;
  readonly refPagoSim: string | null;
}

@Injectable()
export class CheckoutSuscripcion implements ServicioCheckoutSuscripcion {
  private readonly logger = new Logger(CheckoutSuscripcion.name);

  constructor(
    private readonly prisma: PrismaPlataforma,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(PASARELA_PAGO) private readonly pasarela: PasarelaPago,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(ENV) private readonly env: Env,
  ) {}

  configuracion(tallerId: string) {
    const { prisma, env, pruebaEsperada } = this;
    return configuracionDe({ prisma, env, pruebaEsperada, ahora: this.reloj.ahora() }, tallerId);
  }

  historial(tallerId: string, cursor?: string) {
    return historialDe(this.prisma, tallerId, cursor);
  }

  async cancelarRenovacion(tallerId: string): Promise<void> {
    await this.prisma.perfilCobro.updateMany({
      where: { tallerId, renovacionAuto: true },
      data: { renovacionAuto: false },
    });
  }

  async activarRenovacion(tallerId: string): Promise<void> {
    await this.prisma.perfilCobro.updateMany({
      where: { tallerId, estado: { not: 'CANCELADO' } },
      data: { renovacionAuto: true },
    });
  }

  async estado(tallerId: string, bill: string) {
    const cobro = await this.prisma.cobro.findFirst({
      where: { tallerId, bill },
      select: {
        id: true,
        tallerId: true,
        bill: true,
        estado: true,
        plan: true,
        valorCop: true,
        periodoInicio: true,
        periodoFin: true,
        refPagoSim: true,
        transaccionId: true,
      },
    });
    if (!cobro) throw new NotFoundException('No se encontró ese cobro.');

    return { ...cobro, estado: await this.conciliar(cobro) };
  }

  async conciliarPendientes(): Promise<void> {
    if (this.env.PAYMENTS_PROVIDER !== 'pagosim') return;
    const pendientes = await this.prisma.cobro.findMany({
      where: { estado: 'PENDIENTE', refPagoSim: { not: null } },
      orderBy: { revisarDesde: { sort: 'asc', nulls: 'first' } },
      take: MAXIMO_POR_REVISION,
      select: {
        id: true,
        tallerId: true,
        bill: true,
        estado: true,
        valorCop: true,
        refPagoSim: true,
      },
    });
    for (const cobro of pendientes) {
      try {
        // Pasa al final de la fila: uno que no se resuelve no deja sin turno a los demás.
        await this.prisma.cobro.updateMany({
          where: { id: cobro.id, estado: 'PENDIENTE' },
          data: { revisarDesde: this.reloj.ahora() },
        });
        await this.conciliar(cobro);
      } catch (error) {
        this.logger.error(
          `Revisión del pago ${cobro.bill}: ${error instanceof Error ? error.stack : String(error)}`,
        );
      }
    }
  }

  private get pruebaEsperada(): boolean {
    return this.env.PAGOSIM_TEST ?? this.env.NODE_ENV !== 'production';
  }

  /** Consulta en PagoSim un cobro pendiente y aplica el resultado definitivo, si ya lo hay. */
  private async conciliar(cobro: CobroPorConciliar): Promise<EstadoPagoSuscripcion> {
    if (
      cobro.estado !== 'PENDIENTE' ||
      !cobro.refPagoSim ||
      this.env.PAYMENTS_PROVIDER !== 'pagosim'
    ) {
      return cobro.estado;
    }
    const resultado = sinPagoDePrueba(
      await this.pasarela.consultar(cobro.refPagoSim),
      this.pruebaEsperada,
    );
    // El número de transacción no se compara: PagoSim lo cambia al resolver un pago retenido.
    const verificado =
      resultado.bill === cobro.bill &&
      Number(resultado.monto) === cobro.valorCop &&
      resultado.moneda === 'COP' &&
      resultado.refPagoSim === cobro.refPagoSim &&
      Boolean(resultado.transaccionId) &&
      modoCoincide(resultado, this.pruebaEsperada);
    const { estado } = resultado;
    if (!verificado || estado === 'PENDIENTE' || estado === 'DESCONOCIDO') return cobro.estado;
    return resolverCobro(
      this.prisma,
      cobro.id,
      cobro.tallerId,
      {
        razon: resultado.razon ?? null,
        estado,
        refPagoSim: resultado.refPagoSim,
        transaccionId: resultado.transaccionId,
        tardia: true,
      },
      this.reloj.ahora(),
    );
  }

  async confirmarPagoSim(confirmacion: ConfirmacionPagoSim): Promise<void> {
    const { bill } = confirmacion;
    try {
      const { prisma, env, pasarela, reloj } = this;
      await verificarYAplicar({ prisma, env, pasarela, reloj }, confirmacion);
    } catch (error) {
      registrarCobro('confirmacion-rechazada', {
        bill,
        motivo: error instanceof HttpException ? error.message : 'Error interno',
      });
      throw error;
    }
  }

  async preparar(tallerId: string): Promise<void> {
    try {
      await this.pasarela.preparar();
    } catch (error) {
      if (!(error instanceof ErrorPasarela)) throw error;
      const { slug } = await this.prisma.taller.findUniqueOrThrow({
        where: { id: tallerId },
        select: { slug: true },
      });
      registrarCobro('sin-conexion', { bill: 'sin factura', taller: slug, motivo: error.message });
      throw new ServiceUnavailableException(
        'No hay conexión con PagoSim en este momento. Intenta en unos minutos.',
      );
    }
  }

  /**
   * Cada pago registra su tarjeta en PagoSim, que reutiliza el cliente si el correo ya existe.
   * El cobro lleva su propio token y no depende de la tarjeta predeterminada de ese cliente.
   */
  private async registrarTarjeta(taller: string, entrada: EntradaCheckout) {
    try {
      return await this.pasarela.crearCliente({
        tokenTarjeta: entrada.tokenTarjeta,
        nombre: entrada.nombre,
        apellido: entrada.apellido,
        email: entrada.email,
        contacto: entrada.contacto,
      });
    } catch (error) {
      if (!(error instanceof ErrorPasarela)) throw error;
      const motivo = [error.message, error.razon].filter(Boolean).join(': ');
      registrarCobro('tarjeta-no-registrada', { bill: 'sin factura', taller, motivo });
      throw new ConflictException(
        'PagoSim no pudo registrar la tarjeta. No se hizo ningún cobro. No repitas el pago enseguida.',
      );
    }
  }

  async ejecutar(entrada: EntradaCheckout) {
    const ahora = this.reloj.ahora();
    const taller = await this.prisma.taller.findUniqueOrThrow({
      where: { id: entrada.tallerId },
      select: {
        id: true,
        slug: true,
        plan: true,
        pruebaHasta: true,
        exentoCobro: true,
        gratisHasta: true,
        precioMensualEspecialCop: true,
      },
    });
    if (tieneGratuidad(taller, ahora))
      throw new ConflictException('Este taller está exento de cobro.');
    await this.conciliarPendiente(taller.id);

    // Antes de tocar la tarjeta. Se repite con el taller bloqueado, al crear el cobro.
    await periodoPorPagar(this.prisma, entrada, taller.pruebaHasta, ahora);
    const { clienteId, ...enPasarela } = await this.registrarTarjeta(taller.slug, entrada);
    const tarjeta = {
      marca: enPasarela.marca ?? entrada.tarjeta?.marca ?? null,
      ultimosCuatro: enPasarela.ultimosCuatro ?? entrada.tarjeta?.ultimosCuatro ?? null,
    };
    const bill = `TLB-${taller.id.slice(0, 8)}-${randomUUID()}`;
    const cobroId = randomUUID();

    const { periodo, plan, valorCop } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM taller WHERE id = ${taller.id}::uuid FOR UPDATE`;
      const condiciones = await tx.taller.findUniqueOrThrow({
        where: { id: taller.id },
        select: {
          plan: true,
          planSiguiente: true,
          pruebaHasta: true,
          exentoCobro: true,
          gratisHasta: true,
          precioMensualEspecialCop: true,
        },
      });
      if (tieneGratuidad(condiciones, ahora)) {
        throw new ConflictException('Este taller está exento de cobro.');
      }
      const periodo = await periodoPorPagar(tx, entrada, condiciones.pruebaHasta, ahora);
      const terminos = await terminosDelSiguienteCobro(tx, condiciones);
      const { plan, valorCop } = terminos;
      const intento =
        (await tx.cobro.count({ where: { tallerId: taller.id, periodoInicio: periodo.inicio } })) +
        1;
      await tx.perfilCobro.upsert({
        where: { tallerId: taller.id },
        create: {
          tallerId: taller.id,
          pagosimClienteId: clienteId,
          tokenCifrado: this.cifrador.cifrar(entrada.tokenTarjeta),
          marca: tarjeta.marca,
          ultimosCuatro: tarjeta.ultimosCuatro,
          tarjetaVence: entrada.tarjeta?.vence ?? null,
          nombre: entrada.nombre,
          apellido: entrada.apellido,
          email: entrada.email,
          tipoDocumento: entrada.tipoDocumento,
          documentoCifrado: this.cifrador.cifrar(entrada.documento),
          ipCifrada: this.cifrador.cifrar(entrada.ip),
          contactoCifrado: this.cifrador.cifrar(JSON.stringify(entrada.contacto)),
        },
        update: {
          pagosimClienteId: clienteId,
          tokenCifrado: this.cifrador.cifrar(entrada.tokenTarjeta),
          marca: tarjeta.marca,
          ultimosCuatro: tarjeta.ultimosCuatro,
          tarjetaVence: entrada.tarjeta?.vence ?? null,
          nombre: entrada.nombre,
          apellido: entrada.apellido,
          email: entrada.email,
          tipoDocumento: entrada.tipoDocumento,
          documentoCifrado: this.cifrador.cifrar(entrada.documento),
          ipCifrada: this.cifrador.cifrar(entrada.ip),
          contactoCifrado: this.cifrador.cifrar(JSON.stringify(entrada.contacto)),
          estado: 'ACTIVO',
          renovacionAuto: true,
        },
      });
      await tx.cobro.create({
        data: {
          id: cobroId,
          tallerId: taller.id,
          periodoInicio: periodo.inicio,
          periodoFin: periodo.fin,
          plan,
          creadoEn: ahora,
          valorCop,
          condiciones: terminos.condiciones,
          intento,
          bill,
        },
      });
      return { periodo, plan, valorCop };
    });

    registrarCobro('iniciado', { bill, taller: taller.slug, valorCop });
    let resultado;
    try {
      resultado = await this.pasarela.cobrar({
        tokenTarjeta: entrada.tokenTarjeta,
        clienteId,
        valorCop,
        bill,
        descripcion: `Suscripción TallerLab ${plan}, taller ${taller.slug}`,
        ip: entrada.ip,
        tallerId: taller.id,
        cobroId,
        urlRespuesta: entrada.urlRespuesta,
        nombre: entrada.nombre,
        apellido: entrada.apellido,
        email: entrada.email,
        tipoDocumento: entrada.tipoDocumento,
        documento: entrada.documento,
        contacto: entrada.contacto,
      });
    } catch {
      resultado = {
        estado: 'DESCONOCIDO' as const,
        refPagoSim: null,
        transaccionId: null,
        bill: null,
        monto: null,
        moneda: null,
        prueba: null,
      };
    }

    const verificado =
      resultado.estado === 'APROBADO' &&
      resultado.bill === bill &&
      Number(resultado.monto) === valorCop &&
      resultado.moneda === 'COP' &&
      resultado.prueba ===
        (this.env.PAYMENTS_PROVIDER === 'pagosim' ? this.env.PAGOSIM_TEST : true);
    registrarCobro('respuesta-pasarela', {
      bill,
      taller: taller.slug,
      estado: resultado.estado,
      refPagoSim: resultado.refPagoSim,
      prueba: resultado.prueba,
      verificado,
    });
    const { estado: leido, razon } =
      this.env.PAYMENTS_PROVIDER === 'pagosim'
        ? sinPagoDePrueba(resultado, this.pruebaEsperada)
        : resultado;
    const estado =
      leido === 'APROBADO' && !verificado
        ? 'PENDIENTE'
        : leido === 'APROBADO'
          ? 'APROBADO'
          : leido === 'RECHAZADO'
            ? 'RECHAZADO'
            : leido === 'FALLIDO'
              ? 'FALLIDO'
              : 'PENDIENTE';
    const estadoActual = await resolverCobro(
      this.prisma,
      cobroId,
      taller.id,
      {
        estado,
        razon: razon ?? null,
        refPagoSim: resultado.refPagoSim,
        transaccionId: resultado.transaccionId,
        tardia: false,
      },
      ahora,
    );
    if (estadoActual === 'PENDIENTE') {
      return { estado: 'PENDIENTE' as const, bill, plan, valorCop, tarjeta };
    }
    if (razon === MOTIVO_MODO_PRUEBAS)
      throw new ConflictException(
        'PagoSim procesó el pago en modo pruebas. No hubo cobro y la cuenta no se activó.',
      );
    if (estadoActual !== 'APROBADO')
      throw new ConflictException(
        'PagoSim rechazó el pago. No lo repitas enseguida: varios intentos seguidos parecen sospechosos.',
      );
    return { estado: 'APROBADO' as const, bill, plan, valorCop, periodoFin: periodo.fin, tarjeta };
  }

  /** Un pago anterior sin resolver se consulta en PagoSim antes de aceptar otro. */
  private async conciliarPendiente(tallerId: string): Promise<void> {
    const pendiente = await this.prisma.cobro.findFirst({
      where: { tallerId, estado: 'PENDIENTE', refPagoSim: { not: null } },
      orderBy: { creadoEn: 'desc' },
      select: { bill: true },
    });
    if (pendiente) await this.estado(tallerId, pendiente.bill);
  }
}
