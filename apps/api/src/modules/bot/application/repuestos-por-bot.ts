import { Injectable } from '@nestjs/common';
import {
  faltaPiezaDelCliente,
  GARANTIA_INSTALACION,
  type PropuestaRepuesto,
} from '@tallerlab/contracts';
import {
  ACCION,
  type AccionLeida,
  accionSobre,
  type BotonBot,
  marcaDeRepuesto,
  type MensajeBot,
  sinEnlaces,
} from '../../notificaciones/index.js';
import {
  ConsultarPropuestas,
  type ErrorDecision,
  ListarOrdenes,
  ResolverPropuesta,
} from '../../ordenes/index.js';
import { BOTON_MENU } from './comandos.js';
import { enPesos } from './formato.js';
import { type EnTaller, PIDE_VINCULAR, SesionBot } from './sesion-bot.js';

interface Encontrada extends EnTaller {
  readonly propuesta: PropuestaRepuesto;
  readonly ordenId: string;
  readonly placa: string;
}

const MAX_REPUESTOS = 20;
const VER_REPUESTOS: BotonBot = { texto: 'Ver repuestos por aprobar', accion: ACCION.REPUESTOS };
const NO_DISPONIBLE: MensajeBot = {
  texto: 'Ese repuesto ya se decidió o ya no está en tu orden.',
  botones: [VER_REPUESTOS, BOTON_MENU],
};
const ERRORES: Record<Exclude<ErrorDecision, 'PRECIO_CAMBIO'>, string> = {
  NO_EXISTE: NO_DISPONIBLE.texto,
  PROHIBIDO: NO_DISPONIBLE.texto,
  YA_RESUELTA: NO_DISPONIBLE.texto,
  OCUPADO: 'El taller está moviendo esta orden. No se guardó tu respuesta: inténtalo otra vez.',
};

const TALLER_PAUSADO =
  'Tu taller no recibe respuestas por aquí en este momento. No se guardó nada: escríbele.';

const totalDe = (p: PropuestaRepuesto): number => p.cantidad * p.precioUnitario;
const marcaDe = (p: PropuestaRepuesto): string => marcaDeRepuesto(p.descripcion, totalDe(p));

/** Aprobar o rechazar repuestos con las reglas de la página: decide el dueño, una sola vez. */
@Injectable()
export class RepuestosPorBot {
  constructor(
    private readonly sesion: SesionBot,
    private readonly ordenes: ListarOrdenes,
    private readonly propuestas: ConsultarPropuestas,
    private readonly resolver: ResolverPropuesta,
  ) {}

  async listar(chatId: string): Promise<MensajeBot> {
    const pendientes = await this.pendientes(chatId);
    if (!pendientes) return PIDE_VINCULAR;
    if (pendientes.length === 0)
      return { texto: 'No tienes repuestos por aprobar.', botones: [BOTON_MENU] };
    return {
      texto: 'Estos repuestos esperan tu respuesta. Toca uno para verlo.',
      botones: [
        ...pendientes.slice(0, MAX_REPUESTOS).map(({ propuesta, placa }) => ({
          texto: `${placa}: ${propuesta.descripcion.slice(0, 40)} (${enPesos(totalDe(propuesta))})`,
          accion: accionSobre(ACCION.VER_REPUESTO, propuesta.id, marcaDe(propuesta)),
        })),
        BOTON_MENU,
      ],
    };
  }

  async atender(chatId: string, { codigo, id, marca }: AccionLeida): Promise<MensajeBot> {
    const pendientes = await this.pendientes(chatId);
    if (!pendientes) return PIDE_VINCULAR;
    const encontrada = pendientes.find((p) => p.propuesta.id === id);
    if (!encontrada) return NO_DISPONIBLE;
    if (marcaDe(encontrada.propuesta) !== marca) return cambio(encontrada);
    if (codigo === ACCION.PREGUNTAR_RECHAZO) return preguntarRechazo(encontrada);
    if (codigo === ACCION.APROBAR) return this.decidir(encontrada, true);
    if (codigo === ACCION.RECHAZAR) return this.decidir(encontrada, false);
    return detalle(encontrada);
  }

  private async decidir(encontrada: Encontrada, aprobar: boolean): Promise<MensajeBot> {
    const { propuesta, actor, taller } = encontrada;
    // Igual que en la página con la sesión iniciada.
    if (taller.soloLectura) return { texto: TALLER_PAUSADO, botones: [BOTON_MENU] };
    // El pago anticipado se hace en la página: aquí no se aprueba nada sin mostrar cómo pagar.
    if (aprobar && propuesta.requierePagoAnticipado) return detalle(encontrada);
    const [resultado] = await this.sesion.porTaller(
      { usuarioId: actor.id, talleres: [taller] },
      () => this.resolver.ejecutar(actor, propuesta.id, aprobar, false, totalDe(propuesta)),
    );
    if (!resultado?.ok) {
      if (resultado?.error === 'PRECIO_CAMBIO')
        return {
          texto: 'El taller cambió este repuesto. No se guardó tu respuesta.',
          botones: [VER_REPUESTOS],
        };
      return {
        texto: ERRORES[resultado?.error ?? 'NO_EXISTE'],
        botones: [VER_REPUESTOS, BOTON_MENU],
      };
    }
    const nombre = sinEnlaces(propuesta.descripcion);
    return {
      texto: aprobar
        ? textoAprobado(encontrada, nombre)
        : `Rechazaste ${nombre}. El taller ya lo sabe y no lo va a cobrar.`,
      botones: [VER_REPUESTOS, BOTON_MENU],
    };
  }

  private async pendientes(chatId: string): Promise<Encontrada[] | null> {
    const cuenta = await this.sesion.cuenta(chatId);
    if (!cuenta) return null;
    const porTaller = await this.sesion.porTaller(cuenta, async (en) => {
      const ordenes = await this.ordenes.ejecutar(en.actor);
      const listas = await Promise.all(
        ordenes.map(async (o) => {
          const lista = await this.propuestas.listar(en.actor, o.id);
          return lista.ok
            ? lista.value.map((propuesta) => ({
                ...en,
                propuesta,
                ordenId: o.id,
                placa: o.placa,
              }))
            : [];
        }),
      );
      return listas.flat();
    });
    return porTaller.flat().filter((p) => p.propuesta.estado === 'PENDIENTE');
  }
}

function descripcion({ propuesta, placa, taller }: Encontrada): string {
  return [
    sinEnlaces(propuesta.descripcion) +
      (propuesta.cantidad === 1 ? '' : ` x ${propuesta.cantidad}`),
    propuesta.motivo && `Motivo: ${sinEnlaces(propuesta.motivo)}`,
    `Vehículo: ${placa}`,
    `Taller: ${sinEnlaces(taller.nombre)}`,
    `Valor: ${enPesos(totalDe(propuesta))}`,
    propuesta.procedencia === 'TRAIDO_POR_CLIENTE' && GARANTIA_INSTALACION,
  ]
    .filter(Boolean)
    .join('\n');
}

function textoAprobado({ propuesta, placa }: Encontrada, nombre: string): string {
  if (faltaPiezaDelCliente(propuesta))
    return `Confirmaste que traes ${nombre}. Entrégalo en el taller para seguir con tu vehículo ${placa}.`;
  return `Aprobaste ${nombre} por ${enPesos(totalDe(propuesta))}. El taller ya puede seguir con tu vehículo ${placa}.`;
}

function detalle(encontrada: Encontrada, aviso = ''): MensajeBot {
  const { propuesta, taller, ordenId } = encontrada;
  const boton = (texto: string, codigo: (typeof ACCION)[keyof typeof ACCION]): BotonBot => ({
    texto,
    accion: accionSobre(codigo, propuesta.id, marcaDe(propuesta)),
  });
  const porTraer = faltaPiezaDelCliente(propuesta);
  const rechazar = boton('Rechazar', ACCION.PREGUNTAR_RECHAZO);
  if (propuesta.requierePagoAnticipado)
    return {
      texto: `${aviso}${descripcion(encontrada)}\n\nEl taller pide pagarlo antes de comprarlo. Apruébalo y paga desde la página de tu orden.`,
      botones: [
        {
          texto: 'Aprobar y pagar',
          url: `${taller.url}/mi-moto/orden/${ordenId}`,
          dentro: false,
        },
        rechazar,
        VER_REPUESTOS,
      ],
    };
  return {
    texto: `${aviso}${descripcion(encontrada)}\n\n${porTraer ? '¿Lo traes tú?' : '¿Lo apruebas?'}`,
    botones: [
      boton(
        porTraer ? 'Confirmo que lo traigo' : `Sí, aprobar ${enPesos(totalDe(propuesta))}`,
        ACCION.APROBAR,
      ),
      rechazar,
      VER_REPUESTOS,
    ],
  };
}

const cambio = (encontrada: Encontrada): MensajeBot =>
  detalle(encontrada, 'El taller cambió este repuesto. Este es el valor actual:\n\n');

function preguntarRechazo(encontrada: Encontrada): MensajeBot {
  const { propuesta } = encontrada;
  const marca = marcaDe(propuesta);
  return {
    texto: `${descripcion(encontrada)}\n\n¿Seguro que lo rechazas? El taller no lo va a instalar.`,
    botones: [
      { texto: 'Sí, rechazar', accion: accionSobre(ACCION.RECHAZAR, propuesta.id, marca) },
      { texto: 'Volver', accion: accionSobre(ACCION.VER_REPUESTO, propuesta.id, marca) },
    ],
  };
}
