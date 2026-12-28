import { Inject, Injectable } from '@nestjs/common';
import { fechaColombia, RELOJ, type Reloj, Result } from '../../../shared/domain/index.js';
import {
  ACCION,
  type AccionLeida,
  accionSobre,
  type BotonBot,
  instanteDeMarca,
  marcaDeInstante,
  type MensajeBot,
  sinEnlaces,
} from '../../notificaciones/index.js';
import {
  CambiarReserva,
  ConsultarDisponibilidad,
  ListarReservas,
  type ReservaVista,
} from '../../agenda/index.js';
import { BOTON_MENU } from './comandos.js';
import { enDia, enFechaHora, enHora } from './formato.js';
import { type EnTaller, PIDE_VINCULAR, SesionBot } from './sesion-bot.js';

interface Cita extends EnTaller {
  readonly reserva: ReservaVista;
}

const DIA_MS = 86_400_000;
const DIAS_A_MIRAR = 90;
const DIAS_PARA_CAMBIAR = 21;
const MAX_DIAS = 8;
const MAX_HORAS = 30;
const MAX_CITAS = 10;
const VER_CITAS: BotonBot = { texto: 'Mis citas', accion: ACCION.CITAS };
const NO_DISPONIBLE: MensajeBot = {
  texto: 'Esa cita ya pasó, se canceló o cambió de hora.',
  botones: [VER_CITAS, BOTON_MENU],
};
const TALLER_PAUSADO = 'Tu taller no recibe cambios de citas por aquí en este momento. Escríbele.';

const ERRORES = {
  NO_EXISTE: NO_DISPONIBLE.texto,
  PROHIBIDO: NO_DISPONIBLE.texto,
  NO_ESTA_ACTIVA: NO_DISPONIBLE.texto,
  FUERA_DE_PLAZO: 'Faltan menos de 2 horas para la cita. Escríbele al taller para cambiarla.',
  FUERA_DE_HORARIO: 'El taller ya no atiende a esa hora. Escoge otra.',
  DIA_CERRADO: 'El taller no abre ese día. Escoge otro.',
  SIN_CUPO: 'Alguien tomó esa hora primero. Escoge otra.',
  SIN_HORARIO: 'El taller no tiene horario publicado. Escríbele para cambiar la cita.',
} as const;

/** Ver, confirmar, cambiar y cancelar citas con las mismas reglas de plazo y cupo de la página. */
@Injectable()
export class CitasPorBot {
  constructor(
    @Inject(RELOJ) private readonly reloj: Reloj,
    private readonly sesion: SesionBot,
    private readonly reservas: ListarReservas,
    private readonly cambiar: CambiarReserva,
    private readonly disponibilidad: ConsultarDisponibilidad,
  ) {}

  async listar(chatId: string): Promise<MensajeBot> {
    const citas = await this.futuras(chatId);
    if (!citas) return PIDE_VINCULAR;
    if (citas.length === 0)
      return {
        texto: 'No tienes citas pendientes.',
        botones: [{ texto: 'Reservar cita', accion: ACCION.RESERVAR }, BOTON_MENU],
      };
    return {
      texto: 'Estas son tus citas. Toca una para confirmarla, cambiarla o cancelarla.',
      botones: [
        ...citas.slice(0, MAX_CITAS).map((cita) => ({
          texto: `${cita.reserva.placa}, ${enFechaHora(cita.reserva.inicio)}`,
          accion: sobre(cita, ACCION.VER_CITA),
        })),
        BOTON_MENU,
      ],
    };
  }

  async atender(chatId: string, { codigo, id, marca }: AccionLeida): Promise<MensajeBot> {
    const citas = await this.futuras(chatId);
    if (!citas) return PIDE_VINCULAR;
    const cita = citas.find((c) => c.reserva.id === id);
    if (!cita) return NO_DISPONIBLE;
    if (codigo === ACCION.ELEGIR_DIA || codigo === ACCION.ELEGIR_HORA) {
      const instante = instanteDeMarca(marca);
      if (!instante) return NO_DISPONIBLE;
      return codigo === ACCION.ELEGIR_DIA ? this.horas(cita, instante) : this.mover(cita, instante);
    }
    // Los demás botones muestran la hora de la cita: si cambió, ya no valen.
    if (marcaDeInstante(cita.reserva.inicio) !== marca) return NO_DISPONIBLE;
    if (codigo === ACCION.CONFIRMAR_CITA) return this.confirmar(cita);
    if (codigo === ACCION.CAMBIAR_CITA) return this.dias(cita);
    if (codigo === ACCION.PREGUNTAR_CANCELACION) return preguntarCancelacion(cita);
    if (codigo === ACCION.CANCELAR_CITA) return this.cancelar(cita);
    return detalle(cita);
  }

  private async confirmar(cita: Cita): Promise<MensajeBot> {
    const resultado = await this.escribir(cita, () =>
      this.cambiar.confirmar(cita.actor, cita.reserva.id, cita.reserva.inicio),
    );
    if (typeof resultado === 'string') return { texto: resultado, botones: [VER_CITAS] };
    return {
      texto: `Listo, el taller ya sabe que vas. Te esperan en ${sinEnlaces(cita.taller.nombre)} el ${enFechaHora(cita.reserva.inicio)}.`,
      botones: [VER_CITAS, BOTON_MENU],
    };
  }

  private async cancelar(cita: Cita): Promise<MensajeBot> {
    const resultado = await this.escribir(cita, () =>
      this.cambiar.cancelar(cita.actor, cita.reserva.id),
    );
    if (typeof resultado === 'string') return { texto: resultado, botones: [VER_CITAS] };
    return {
      texto: `Cancelaste la cita del ${enFechaHora(cita.reserva.inicio)}.`,
      botones: [{ texto: 'Reservar otra cita', accion: ACCION.RESERVAR }, BOTON_MENU],
    };
  }

  private async dias(cita: Cita): Promise<MensajeBot> {
    const hoy = this.reloj.ahora();
    const [dias] = await this.enSuTaller(cita, () =>
      this.disponibilidad.diasConCupo(
        cita.reserva.paqueteId ?? undefined,
        fechaColombia(hoy),
        fechaColombia(new Date(hoy.getTime() + DIAS_PARA_CAMBIAR * DIA_MS)),
      ),
    );
    if (!dias?.ok || dias.value.length === 0)
      return {
        texto: 'No hay horas libres en las próximas semanas. Escríbele al taller.',
        botones: [VER_CITAS],
      };
    return {
      texto: `Tu cita es el ${enFechaHora(cita.reserva.inicio)}. ¿Qué día te sirve?`,
      botones: dias.value.slice(0, MAX_DIAS).map((fecha) => {
        const mediodia = new Date(`${fecha}T12:00:00-05:00`);
        return {
          texto: enDia(mediodia),
          accion: accionSobre(ACCION.ELEGIR_DIA, cita.reserva.id, marcaDeInstante(mediodia)),
        };
      }),
      columnas: 2,
    };
  }

  private async horas(cita: Cita, dia: Date): Promise<MensajeBot> {
    const [cupos] = await this.enSuTaller(cita, () =>
      this.disponibilidad.ejecutar(cita.reserva.paqueteId ?? undefined, fechaColombia(dia)),
    );
    const otroDia: BotonBot = { texto: 'Otro día', accion: sobre(cita, ACCION.CAMBIAR_CITA) };
    if (!cupos?.ok || cupos.value.length === 0)
      return { texto: 'Ese día ya no tiene horas libres.', botones: [otroDia] };
    return {
      texto: `Horas libres del ${enDia(dia)}. Al tocar una, tu cita cambia a esa hora.`,
      botones: [
        ...cupos.value.slice(0, MAX_HORAS).map(({ inicio }) => ({
          texto: enHora(inicio),
          accion: accionSobre(ACCION.ELEGIR_HORA, cita.reserva.id, marcaDeInstante(inicio)),
        })),
        otroDia,
      ],
      columnas: 3,
    };
  }

  private async mover(cita: Cita, inicio: Date): Promise<MensajeBot> {
    const resultado = await this.escribir(cita, () =>
      this.cambiar.reprogramar(cita.actor, cita.reserva.id, inicio),
    );
    if (typeof resultado === 'string')
      return {
        texto: resultado,
        botones: [{ texto: 'Escoger otra hora', accion: sobre(cita, ACCION.CAMBIAR_CITA) }],
      };
    return {
      texto: `Listo, tu cita quedó para el ${enFechaHora(inicio)} en ${sinEnlaces(cita.taller.nombre)}.`,
      botones: [VER_CITAS, BOTON_MENU],
    };
  }

  /** Texto del error, o null si se guardó. */
  private async escribir(
    cita: Cita,
    fn: () => Promise<Result<void, keyof typeof ERRORES>>,
  ): Promise<string | null> {
    if (cita.taller.soloLectura) return TALLER_PAUSADO;
    const [resultado] = await this.enSuTaller(cita, fn);
    if (!resultado) return ERRORES.NO_EXISTE;
    return resultado.ok ? null : ERRORES[resultado.error];
  }

  private enSuTaller<T>({ actor, taller }: Cita, fn: () => Promise<T>): Promise<T[]> {
    return this.sesion.porTaller({ usuarioId: actor.id, talleres: [taller] }, fn);
  }

  private async futuras(chatId: string): Promise<Cita[] | null> {
    const cuenta = await this.sesion.cuenta(chatId);
    if (!cuenta) return null;
    const ahora = this.reloj.ahora();
    const hasta = fechaColombia(new Date(ahora.getTime() + DIAS_A_MIRAR * DIA_MS));
    const porTaller = await this.sesion.porTaller(cuenta, async (en) => {
      const reservas = await this.reservas.ejecutar(en.actor, fechaColombia(ahora), hasta);
      return reservas.map((reserva) => ({ ...en, reserva }));
    });
    return porTaller
      .flat()
      .filter(({ reserva }) => reserva.estado === 'ACTIVA' && reserva.inicio > ahora)
      .sort((a, b) => a.reserva.inicio.getTime() - b.reserva.inicio.getTime());
  }
}

const sobre = ({ reserva }: Cita, codigo: (typeof ACCION)[keyof typeof ACCION]): string =>
  accionSobre(codigo, reserva.id, marcaDeInstante(reserva.inicio));

const resumen = ({ reserva, taller }: Cita): string =>
  [
    `${reserva.paquete} para ${reserva.placa}`,
    `${enFechaHora(reserva.inicio)}, en ${sinEnlaces(taller.nombre)}`,
  ].join('\n');

function detalle(cita: Cita): MensajeBot {
  const confirmada = Boolean(cita.reserva.confirmadaEn);
  return {
    texto: resumen(cita) + (confirmada ? '\nYa confirmaste que vas.' : ''),
    botones: [
      ...(confirmada ? [] : [{ texto: 'Voy', accion: sobre(cita, ACCION.CONFIRMAR_CITA) }]),
      { texto: 'Cambiar hora', accion: sobre(cita, ACCION.CAMBIAR_CITA) },
      { texto: 'Cancelar cita', accion: sobre(cita, ACCION.PREGUNTAR_CANCELACION) },
      VER_CITAS,
    ],
  };
}

const preguntarCancelacion = (cita: Cita): MensajeBot => ({
  texto: `${resumen(cita)}\n\n¿Seguro que cancelas esta cita?`,
  botones: [
    { texto: 'Sí, cancelar', accion: sobre(cita, ACCION.CANCELAR_CITA) },
    { texto: 'No, dejarla', accion: sobre(cita, ACCION.VER_CITA) },
  ],
});
