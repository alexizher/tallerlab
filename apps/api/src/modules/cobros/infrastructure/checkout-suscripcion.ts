import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { CIFRADOR, type Cifrador, RELOJ, type Reloj } from '../../../shared/domain/index.js';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import {
  condicionesEnUso,
  leerCatalogo,
  leerCondiciones,
  terminosDelSiguienteCobro,
} from '../../../shared/infrastructure/taller/catalogo-planes.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { PASARELA_PAGO, type PasarelaPago } from '../domain/pasarela-pago.js';
import { fechaDeRenovacion, siguientePeriodo } from '../domain/reglas-cobro.js';
import type {
  ConfirmacionPagoSim,
  EntradaCheckout,
  EstadoPagoSuscripcion,
  ServicioCheckoutSuscripcion,
} from '../domain/checkout.js';
import { aplicarPago } from './aplicar-pago.js';
import { validarFirmaPagoSim } from './pagosim/firma.js';
import { tieneGratuidad } from '../../../shared/domain/estado-taller.js';

@Injectable()
export class CheckoutSuscripcion implements ServicioCheckoutSuscripcion {
  constructor(
    private readonly prisma: PrismaPlataforma,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(PASARELA_PAGO) private readonly pasarela: PasarelaPago,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async configuracion(tallerId: string) {
    const ahora = this.reloj.ahora();
    const [taller, perfil, ultimoPeriodo, vigente, catalogo] = await Promise.all([
      this.prisma.taller.findUniqueOrThrow({
        where: { id: tallerId },
        select: {
          plan: true,
          planSiguiente: true,
          pruebaHasta: true,
          precioMensualEspecialCop: true,
          gratisHasta: true,
          exentoCobro: true,
        },
      }),
      this.prisma.perfilCobro.findUnique({
        where: { tallerId },
        select: { renovacionAuto: true, marca: true, ultimosCuatro: true },
      }),
      this.prisma.periodoPagado.findFirst({
        where: { tallerId },
        orderBy: { fin: 'desc' },
        select: { inicio: true, fin: true },
      }),
      this.prisma.periodoPagado.findFirst({
        where: { tallerId, inicio: { lte: ahora }, fin: { gt: ahora } },
        orderBy: { fin: 'desc' },
        select: { condiciones: true },
      }),
      leerCatalogo(this.prisma),
    ]);
    const enUso = condicionesEnUso(taller, vigente, catalogo);
    const siguiente = await terminosDelSiguienteCobro(this.prisma, taller);
    const coberturaHasta = [taller.pruebaHasta, ultimoPeriodo?.fin]
      .filter((fecha): fecha is Date => fecha !== null && fecha !== undefined)
      .reduce<Date | null>((maximo, fecha) => (!maximo || fecha > maximo ? fecha : maximo), null);
    const periodoSiguiente = siguientePeriodo(coberturaHasta, ahora);
    return {
      proveedor: this.env.PAYMENTS_PROVIDER,
      llavePublica: this.env.PAYMENTS_PROVIDER === 'pagosim' ? this.env.PAGOSIM_PUBLIC_KEY! : null,
      prueba: this.env.PAGOSIM_TEST ?? this.env.NODE_ENV !== 'production',
      plan: siguiente.plan,
      planNombre: siguiente.condiciones.nombre,
      planActual: enUso.plan,
      planActualNombre: enUso.nombre,
      valorCop: siguiente.valorCop,
      exentoCobro: tieneGratuidad(taller, ahora),
      gratisHasta: taller.gratisHasta,
      renovacionAuto: perfil?.renovacionAuto ?? false,
      tienePerfil: Boolean(perfil),
      tarjeta: perfil ? { marca: perfil.marca, ultimosCuatro: perfil.ultimosCuatro } : null,
      pruebaHasta: taller.pruebaHasta,
      coberturaHasta,
      periodoPagadoDesde: ultimoPeriodo?.inicio ?? null,
      periodoPagadoHasta: ultimoPeriodo?.fin ?? null,
      periodoInicioSiguiente: periodoSiguiente.inicio,
      periodoFinSiguiente: periodoSiguiente.fin,
      proximaFechaCobro:
        perfil?.renovacionAuto && ultimoPeriodo && !taller.exentoCobro
          ? new Date(
              Math.max(
                fechaDeRenovacion(ultimoPeriodo.fin).getTime(),
                taller.pruebaHasta?.getTime() ?? 0,
                taller.gratisHasta?.getTime() ?? 0,
              ),
            )
          : null,
      proximoCobroSiPagaHoy: fechaDeRenovacion(periodoSiguiente.fin),
    };
  }

  async historial(tallerId: string, cursor?: string) {
    if (cursor) {
      const perteneceAlTaller = await this.prisma.cobro.findFirst({
        where: { id: cursor, tallerId },
        select: { id: true },
      });
      if (!perteneceAlTaller)
        throw new BadRequestException('El cursor no pertenece a este taller.');
    }

    const resultados = await this.prisma.cobro.findMany({
      where: { tallerId },
      orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: 21,
      select: {
        id: true,
        bill: true,
        estado: true,
        plan: true,
        valorCop: true,
        condiciones: true,
        creadoEn: true,
        periodo: { select: { inicio: true, fin: true } },
      },
    });
    const hayMas = resultados.length > 20;
    const pagina = resultados.slice(0, 20);
    const catalogo = await leerCatalogo(this.prisma);
    return {
      cobros: pagina.map(({ id: _id, condiciones, ...cobro }) => {
        // Asignar un plan "desde ahora" cambia los límites del cobro en curso, no lo que se cobró.
        const cobrado = leerCondiciones(condiciones);
        return {
          ...cobro,
          planNombre:
            (cobrado?.plan === cobro.plan ? cobrado.nombre : null) ??
            catalogo.find(({ plan }) => plan === cobro.plan)?.nombre ??
            cobro.plan,
        };
      }),
      siguienteCursor: hayMas ? (pagina.at(-1)?.id ?? null) : null,
    };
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
    let cobro = await this.prisma.cobro.findFirst({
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

    if (
      cobro.estado === 'PENDIENTE' &&
      cobro.refPagoSim &&
      this.env.PAYMENTS_PROVIDER === 'pagosim'
    ) {
      const resultado = await this.pasarela.consultar(cobro.refPagoSim);
      const modoPruebaEsperado = this.env.PAGOSIM_TEST ?? this.env.NODE_ENV !== 'production';
      const verificado =
        resultado.bill === cobro.bill &&
        Number(resultado.monto) === cobro.valorCop &&
        resultado.moneda === 'COP' &&
        resultado.refPagoSim === cobro.refPagoSim &&
        Boolean(resultado.transaccionId) &&
        (!cobro.transaccionId || resultado.transaccionId === cobro.transaccionId) &&
        resultado.prueba === modoPruebaEsperado;
      const terminal =
        resultado.estado === 'APROBADO' ||
        resultado.estado === 'RECHAZADO' ||
        resultado.estado === 'FALLIDO';

      if (verificado && terminal) {
        const estadoActual = await this.resolverCobro(
          cobro.id,
          tallerId,
          {
            razon: resultado.razon ?? null,
            estado: resultado.estado,
            refPagoSim: resultado.refPagoSim,
            transaccionId: resultado.transaccionId,
          },
          this.reloj.ahora(),
        );
        cobro = {
          ...cobro,
          estado: estadoActual,
          transaccionId: resultado.transaccionId,
        };
      }
    }

    return cobro;
  }

  async confirmarPagoSim(confirmacion: ConfirmacionPagoSim): Promise<void> {
    if (this.env.PAYMENTS_PROVIDER !== 'pagosim') {
      throw new NotFoundException('No hay confirmaciones PagoSim habilitadas.');
    }
    const custId = this.env.PAGOSIM_P_CUST_ID_CLIENTE;
    const pKey = this.env.PAGOSIM_P_KEY;
    if (confirmacion.prueba !== this.env.PAGOSIM_TEST) {
      throw new BadRequestException('El modo de prueba de la confirmación no coincide.');
    }
    if (
      !custId ||
      !pKey ||
      !validarFirmaPagoSim(
        custId,
        pKey,
        {
          x_ref_pagosim: confirmacion.refPagoSim,
          x_transaction_id: confirmacion.transaccionId,
          x_amount: confirmacion.monto,
          x_currency_code: confirmacion.moneda,
        },
        confirmacion.firma,
      )
    ) {
      throw new BadRequestException('La firma de la confirmación PagoSim no es válida.');
    }

    const cobro = await this.prisma.cobro.findUnique({
      where: { bill: confirmacion.bill },
      select: {
        id: true,
        tallerId: true,
        periodoInicio: true,
        periodoFin: true,
        plan: true,
        valorCop: true,
        estado: true,
        refPagoSim: true,
        transaccionId: true,
      },
    });
    if (!cobro) throw new NotFoundException('No existe el cobro de esa factura.');
    if (Number(confirmacion.monto) !== cobro.valorCop || confirmacion.moneda !== 'COP') {
      throw new BadRequestException('El monto o la moneda de la confirmación no coincide.');
    }
    if (
      (cobro.refPagoSim && cobro.refPagoSim !== confirmacion.refPagoSim) ||
      (cobro.transaccionId && cobro.transaccionId !== confirmacion.transaccionId)
    ) {
      throw new ConflictException('La factura ya está asociada a otra transacción.');
    }

    const resultado = await this.pasarela.consultar(confirmacion.refPagoSim);
    if (resultado.estado === 'DESCONOCIDO') {
      throw new ServiceUnavailableException('PagoSim aún no permite verificar la transacción.');
    }
    const pruebaEsperada = this.env.PAGOSIM_TEST;
    if (
      resultado.bill !== confirmacion.bill ||
      Number(resultado.monto) !== cobro.valorCop ||
      resultado.moneda !== 'COP' ||
      resultado.refPagoSim !== confirmacion.refPagoSim ||
      resultado.transaccionId !== confirmacion.transaccionId ||
      resultado.prueba !== pruebaEsperada
    ) {
      throw new BadRequestException('Los datos consultados a PagoSim no coinciden con el cobro.');
    }

    const ahora = this.reloj.ahora();
    const estado = resultado.estado;
    const terminal =
      estado === 'APROBADO' || estado === 'RECHAZADO' || estado === 'FALLIDO'
        ? estado
        : 'PENDIENTE';
    await this.resolverCobro(
      cobro.id,
      cobro.tallerId,
      {
        razon: resultado.razon ?? null,
        estado: terminal,
        refPagoSim: confirmacion.refPagoSim,
        transaccionId: confirmacion.transaccionId,
      },
      ahora,
    );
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

    const perfilActual = await this.prisma.perfilCobro.findUnique({
      where: { tallerId: taller.id },
    });
    const cliente = perfilActual
      ? {
          clienteId: perfilActual.pagosimClienteId,
          tarjeta: await this.pasarela.agregarTarjeta(
            perfilActual.pagosimClienteId,
            entrada.tokenTarjeta,
          ),
        }
      : await this.pasarela.crearCliente({
          tokenTarjeta: entrada.tokenTarjeta,
          nombre: `${entrada.nombre} ${entrada.apellido}`.trim(),
          email: entrada.email,
        });
    const tarjeta = 'tarjeta' in cliente ? cliente.tarjeta : cliente;
    const clienteId = cliente.clienteId;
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
      const ultimoPeriodo = await tx.periodoPagado.findFirst({
        where: { tallerId: taller.id },
        orderBy: { fin: 'desc' },
        select: { fin: true },
      });
      const cobertura = [ultimoPeriodo?.fin, condiciones.pruebaHasta]
        .filter((fecha): fecha is Date => fecha !== null && fecha !== undefined)
        .reduce<Date | null>((maximo, fecha) => (!maximo || fecha > maximo ? fecha : maximo), null);
      const periodo = siguientePeriodo(cobertura, ahora);
      const terminos = await terminosDelSiguienteCobro(tx, condiciones);
      const { plan, valorCop } = terminos;
      const enCurso = await tx.cobro.findFirst({
        where: {
          tallerId: taller.id,
          periodoInicio: periodo.inicio,
          estado: { in: ['PENDIENTE', 'APROBADO'] },
        },
        select: { id: true },
      });
      if (enCurso) throw new ConflictException('Ya existe un cobro para este periodo.');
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
          nombre: entrada.nombre,
          apellido: entrada.apellido,
          email: entrada.email,
          tipoDocumento: entrada.tipoDocumento,
          documentoCifrado: this.cifrador.cifrar(entrada.documento),
          ipCifrada: this.cifrador.cifrar(entrada.ip),
        },
        update: {
          tokenCifrado: this.cifrador.cifrar(entrada.tokenTarjeta),
          marca: tarjeta.marca,
          ultimosCuatro: tarjeta.ultimosCuatro,
          nombre: entrada.nombre,
          apellido: entrada.apellido,
          email: entrada.email,
          tipoDocumento: entrada.tipoDocumento,
          documentoCifrado: this.cifrador.cifrar(entrada.documento),
          ipCifrada: this.cifrador.cifrar(entrada.ip),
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
          valorCop,
          condiciones: terminos.condiciones,
          intento,
          bill,
        },
      });
      return { periodo, plan, valorCop };
    });

    let resultado;
    try {
      resultado = await this.pasarela.cobrar({
        tokenTarjeta: entrada.tokenTarjeta,
        clienteId,
        valorCop,
        bill,
        descripcion: `Suscripción TallerLab ${plan}`,
        ip: entrada.ip,
        tallerId: taller.id,
        cobroId,
        urlRespuesta: entrada.urlRespuesta,
        nombre: entrada.nombre,
        apellido: entrada.apellido,
        email: entrada.email,
        tipoDocumento: entrada.tipoDocumento,
        documento: entrada.documento,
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
    const estado =
      resultado.estado === 'APROBADO' && !verificado
        ? 'PENDIENTE'
        : resultado.estado === 'APROBADO'
          ? 'APROBADO'
          : resultado.estado === 'RECHAZADO'
            ? 'RECHAZADO'
            : resultado.estado === 'FALLIDO'
              ? 'FALLIDO'
              : 'PENDIENTE';
    const estadoActual = await this.resolverCobro(
      cobroId,
      taller.id,
      {
        estado,
        razon: resultado.razon ?? null,
        refPagoSim: resultado.refPagoSim,
        transaccionId: resultado.transaccionId,
      },
      ahora,
    );
    if (estadoActual === 'PENDIENTE') {
      return { estado: 'PENDIENTE' as const, bill, plan, valorCop, tarjeta };
    }
    if (estadoActual !== 'APROBADO')
      throw new ConflictException('PagoSim rechazó el pago. Revisa la tarjeta e intenta de nuevo.');
    return { estado: 'APROBADO' as const, bill, plan, valorCop, periodoFin: periodo.fin, tarjeta };
  }

  private async resolverCobro(
    cobroId: string,
    tallerId: string,
    resolucion: {
      readonly razon: string | null;
      readonly estado: EstadoPagoSuscripcion;
      readonly refPagoSim: string | null;
      readonly transaccionId: string | null;
    },
    ahora: Date,
  ): Promise<EstadoPagoSuscripcion> {
    return this.prisma.$transaction(async (tx) => {
      const actualizado = await tx.cobro.updateMany({
        where: { id: cobroId, estado: 'PENDIENTE' },
        data: {
          razon: resolucion.razon,
          estado: resolucion.estado,
          refPagoSim: resolucion.refPagoSim,
          transaccionId: resolucion.transaccionId,
          revisarDesde: resolucion.estado === 'PENDIENTE' ? ahora : null,
          aplicadoEn: resolucion.estado === 'APROBADO' ? ahora : null,
        },
      });
      if (actualizado.count === 1 && resolucion.estado === 'APROBADO') {
        await aplicarPago(tx, tallerId, cobroId);
      }
      const actual = await tx.cobro.findUniqueOrThrow({
        where: { id: cobroId },
        select: { estado: true, refPagoSim: true, transaccionId: true },
      });
      if (
        actualizado.count === 0 &&
        (actual.refPagoSim !== resolucion.refPagoSim ||
          actual.transaccionId !== resolucion.transaccionId)
      ) {
        throw new ConflictException('La factura ya fue resuelta por otra transacción.');
      }
      return actual.estado;
    });
  }
}
