import { procedenciaDe, PROCEDENCIA_REPUESTO } from '@tallerlab/contracts';
import { unidadVida } from '@tallerlab/contracts';
import { cuandoVuelve, proximoCambio } from '../../../shared/domain/vida-instalada.js';
import { nombreInstalado } from '../../../shared/infrastructure/nombre-instalado.js';
import { Inject, Injectable } from '@nestjs/common';
import { CIFRADOR, type Cifrador } from '../../../shared/domain/index.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { Contexto, Mensaje } from '../domain/mensajes.js';
import type {
  ContactoTaller,
  Canal,
  Destinatario,
  MarcaCorreoTaller,
  DirectorioNotificaciones,
  RegistroNotificaciones,
  SuscripcionPush,
  SuscripcionesPush,
  VentanasWhatsApp,
} from '../domain/puertos.js';
import { ListarTalleres } from '../../../shared/infrastructure/taller/listar-talleres.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

/** Eventos de agenda y la recepción traen la moto; los de la orden, la orden. */
const EVENTOS_DE_ORDEN = new Set([
  'ordenes.orden_recibida',
  'ordenes.estado_cambiado',
  'ordenes.repuesto_propuesto',
  'ordenes.comprobante_anticipo_subido',
  'ordenes.comprobante_anticipo_rechazado',
  'ordenes.anticipo_cancelado',
  'ordenes.orden_lista',
  'ordenes.pago_registrado',
  'ordenes.orden_entregada',
  'ordenes.encuesta_solicitada',
]);

/** Igual que el nombre inicial de configuración. */
const NOMBRE_INICIAL = 'Mi taller';

@Injectable()
export class PrismaNotificaciones
  implements
    DirectorioNotificaciones,
    RegistroNotificaciones,
    VentanasWhatsApp,
    SuscripcionesPush,
    ContactoTaller
{
  constructor(
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    private readonly talleres: ListarTalleres,
  ) {}

  async contactoTaller(): Promise<MarcaCorreoTaller> {
    const fila = await this.prisma.configuracionTaller.findFirst({
      select: {
        nombre: true,
        correoContacto: true,
        whatsapp: true,
        logoKey: true,
        colorPrimario: true,
        colorSecundario: true,
      },
    });
    return {
      nombre: fila?.nombre ?? NOMBRE_INICIAL,
      correo: fila?.correoContacto ?? null,
      whatsapp: fila?.whatsapp ?? null,
      tieneLogo: Boolean(fila?.logoKey),
      colorPrimario: fila?.colorPrimario ?? null,
      colorSecundario: fila?.colorSecundario ?? null,
    };
  }

  async destinatarioDeEvento(
    tipo: string,
    agregadoId: string,
    payload: Readonly<Record<string, unknown>>,
  ): Promise<{ destinatario: Destinatario; contexto: Contexto } | null> {
    if (EVENTOS_DE_ORDEN.has(tipo)) {
      const orden = await this.prisma.orden.findUnique({
        where: { id: agregadoId },
        select: {
          id: true,
          numero: true,
          total: true,
          motoId: true,
          kmIngreso: true,
          lineas: { where: { tipo: 'MANO_OBRA' } },
        },
      });
      if (!orden) return null;
      const instalados =
        tipo === 'ordenes.orden_entregada'
          ? await this.prisma.repuestoInstalado.findMany({
              where: { ordenId: orden.id },
              include: {
                repuesto: { select: { nombre: true } },
                moto: { select: { kmDiario: true } },
              },
            })
          : [];
      const repuestosInstalados = instalados.map((i) => {
        const texto = proximoCambio(
          { ...i, vidaUnidad: unidadVida.parse(i.vidaUnidad) },
          i.moto.kmDiario === null ? null : Number(i.moto.kmDiario),
        );
        const nombre = nombreInstalado(i.descripcion, i.repuesto?.nombre);
        return `${nombre} (${PROCEDENCIA_REPUESTO[procedenciaDe(i)]})${texto ? `: ${texto}` : ''}`;
      });
      const regresos =
        tipo === 'ordenes.orden_entregada'
          ? orden.lineas.flatMap(
              (l) =>
                cuandoVuelve(
                  l.descripcion,
                  {
                    ...l,
                    kmInstalacion: orden.kmIngreso,
                    vidaUnidad: unidadVida.parse(l.vidaUnidad),
                  },
                  l.regresoSinCosto,
                ) ?? [],
            )
          : [];
      return this.deMoto(orden.motoId, {
        repuestosInstalados: [...repuestosInstalados, ...regresos],
        garantiaInstalacion: instalados.some((i) => i.procedencia === 'TRAIDO_POR_CLIENTE'),
        ordenId: orden.id,
        numeroOrden: orden.numero,
        total: Number(orden.total),
      });
    }
    const motoId = payload['motoId'];
    return typeof motoId === 'string' ? this.deMoto(motoId, {}) : null;
  }

  async tokenEncuesta(ordenId: string, ahora: Date): Promise<string | null> {
    const enlace = await this.prisma.enlaceEncuesta.findFirst({
      where: { ordenId, venceEn: { gt: ahora }, orden: { encuesta: null } },
      select: { tokenCifrado: true },
    });
    return enlace && this.cifrador.descifrar(enlace.tokenCifrado);
  }

  async mecanicoDeOrden(ordenId: string) {
    const orden = await this.prisma.orden.findFirst({
      where: {
        id: ordenId,
        mecanico: {
          activo: true,
          membresias: {
            some: {
              tallerId: ContextoTaller.actual(),
              activo: true,
              rol: { in: ['MECANICO', 'ADMIN'] },
            },
          },
        },
      },
      select: { numero: true, mecanicoId: true },
    });
    if (!orden?.mecanicoId) return null;
    return {
      numero: orden.numero,
      destinatario: {
        usuarioId: orden.mecanicoId,
        email: null,
        telefono: null,
        ultimoMensajeWhatsappEn: null,
        suscripcionesPush: [],
        avisos: { PUSH: false, CORREO: false, WHATSAPP: false, TELEGRAM: true },
      },
    };
  }

  administradores(): Promise<Destinatario[]> {
    return this.internos(['ADMIN']);
  }

  personalDeMostrador(): Promise<Destinatario[]> {
    return this.internos(['ADMIN', 'RECEPCION']);
  }

  private async internos(roles: readonly ('ADMIN' | 'RECEPCION')[]): Promise<Destinatario[]> {
    const filas = await this.prisma.usuario.findMany({
      where: {
        membresias: {
          some: { tallerId: ContextoTaller.actual(), activo: true, rol: { in: [...roles] } },
        },
        activo: true,
      },
      select: { id: true, email: true, suscripciones: true },
    });
    return filas.map((a) => ({
      usuarioId: a.id,
      email: a.email,
      telefono: null,
      ultimoMensajeWhatsappEn: null,
      suscripcionesPush: a.suscripciones,
      avisos: { PUSH: true, CORREO: true, WHATSAPP: false, TELEGRAM: true },
    }));
  }

  private async deMoto(motoId: string, extra: Omit<Contexto, 'placa' | 'taller'>) {
    const moto = await this.prisma.moto.findUnique({
      where: { id: motoId },
      select: {
        placa: true,
        cliente: {
          select: {
            nombre: true,
            telefonoCifrado: true,
            ultimoMensajeWhatsappEn: true,
            avisoPush: true,
            avisoCorreo: true,
            avisoWhatsapp: true,
            usuario: { select: { id: true, email: true, activo: true, suscripciones: true } },
          },
        },
      },
    });
    if (!moto || !moto.cliente.usuario.activo) return null;
    const { cliente } = moto;
    const { nombre } = await this.contactoTaller();
    return {
      contexto: { placa: moto.placa, taller: nombre, nombreCliente: cliente.nombre, ...extra },
      destinatario: {
        usuarioId: cliente.usuario.id,
        email: cliente.usuario.email,
        telefono: cliente.telefonoCifrado && this.cifrador.descifrar(cliente.telefonoCifrado),
        ultimoMensajeWhatsappEn: cliente.ultimoMensajeWhatsappEn,
        suscripcionesPush: cliente.usuario.suscripciones,
        avisos: {
          PUSH: cliente.avisoPush,
          CORREO: cliente.avisoCorreo,
          WHATSAPP: cliente.avisoWhatsapp,
          TELEGRAM: true,
        },
      },
    };
  }

  async yaEnviada(eventoId: string, canal: Canal, usuarioId: string): Promise<boolean> {
    const fila = await this.prisma.notificacion.findUnique({
      where: { eventoId_canal_usuarioId: { eventoId, canal, usuarioId } },
      select: { enviadaEn: true },
    });
    return fila?.enviadaEn != null;
  }

  async whatsappEnviadosDesde(desde: Date): Promise<number> {
    return this.prisma.notificacion.count({
      where: {
        tallerId: ContextoTaller.actual(),
        canal: 'WHATSAPP',
        enviadaEn: { gte: desde },
        error: null,
      },
    });
  }

  async registrar(e: {
    eventoId: string;
    usuarioId: string;
    canal: Canal;
    tipo: string;
    mensaje: Mensaje;
    error: string | null;
  }): Promise<void> {
    const datos = {
      tipo: e.tipo,
      payload: { titulo: e.mensaje.titulo, cuerpo: e.mensaje.cuerpo, ruta: e.mensaje.ruta },
      enviadaEn: e.error ? null : new Date(),
      error: e.error,
    };
    await this.prisma.notificacion.upsert({
      where: {
        eventoId_canal_usuarioId: { eventoId: e.eventoId, canal: e.canal, usuarioId: e.usuarioId },
      },
      create: {
        tallerId: ContextoTaller.actual(),
        eventoId: e.eventoId,
        usuarioId: e.usuarioId,
        canal: e.canal,
        ...datos,
      },
      update: datos,
    });
  }

  async abrir(huellaTelefono: string, en: Date): Promise<boolean> {
    // El webhook de Meta no trae subdominio: se busca el celular en cada taller, uno a uno.
    let abiertas = 0;
    for (const tallerId of await this.talleres.ids()) {
      abiertas += await ContextoTaller.ejecutar(tallerId, async () => {
        const { count } = await this.prisma.cliente.updateMany({
          where: { telefonoBusqueda: huellaTelefono },
          data: { ultimoMensajeWhatsappEn: en },
        });
        return count;
      });
    }
    return abiertas > 0;
  }

  async guardar(usuarioId: string, s: SuscripcionPush): Promise<void> {
    await this.prisma.suscripcionPush.upsert({
      where: { endpoint: s.endpoint },
      create: { usuarioId, ...s },
      update: { usuarioId, p256dh: s.p256dh, auth: s.auth },
    });
  }

  async eliminar(usuarioId: string, endpoint: string): Promise<void> {
    await this.prisma.suscripcionPush.deleteMany({ where: { usuarioId, endpoint } });
  }

  async eliminarVencida(endpoint: string): Promise<void> {
    await this.prisma.suscripcionPush.deleteMany({ where: { endpoint } });
  }
}
