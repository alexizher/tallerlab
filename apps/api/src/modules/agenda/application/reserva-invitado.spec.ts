import { Logger } from '@nestjs/common';
import type { Horario, VehiculosAtendidos } from '@tallerlab/contracts';
import { type AltaInvitado, instanteColombia } from '../../../shared/domain/index.js';
import type { Ocupacion } from '../domain/cupos.js';
import type {
  AvisoReservaInvitado,
  DatosAgenda,
  DatosSolicitudInvitado,
  ReservaRepositorio,
  SolicitudesInvitado,
} from '../domain/puertos.js';
import type { Reserva } from '../domain/reserva.js';
import { ConfirmarReservaInvitado } from './confirmar-reserva-invitado.js';
import { CrearReserva } from './crear-reserva.js';
import { ConsultarDisponibilidad } from './disponibilidad.js';
import {
  hashDeToken,
  MAX_SOLICITUDES_POR_CORREO,
  SolicitarReservaInvitado,
  type SolicitudInvitadoEntrada,
  VIGENCIA_SOLICITUD_MIN,
} from './solicitar-reserva-invitado.js';

const TALLER = '11111111-1111-4111-8111-111111111111';
const MOTO = '22222222-2222-4222-8222-222222222222';
const DUENO = '33333333-3333-4333-8333-333333333333';
const LUNES = '2030-01-14';
const HORARIO: Horario = [
  { dia: 0, cerrado: true },
  ...[1, 2, 3, 4, 5, 6].map((dia) => ({ dia, abre: '08:00', cierra: '12:00' })),
];

interface FilaSolicitud {
  email: string;
  hashToken: string;
  datos: DatosSolicitudInvitado;
  creadaEn: Date;
  expiraEn: Date;
  usadaEn: Date | null;
}

/** La agenda, las solicitudes y el alta de clientes en memoria; los casos de uso son los reales. */
class Mundo {
  ahora = instanteColombia('2030-01-06', '12:00');
  readonly reservas: Reserva[] = [];
  readonly filas: FilaSolicitud[] = [];
  readonly altas: string[] = [];
  readonly confirmaciones: { email: string; token: string }[] = [];
  readonly seguimientos: { email: string; token: string }[] = [];
  vehiculos: VehiculosAtendidos = 'MOTOS';
  falloElCorreo = false;
  errorDelAlta: 'PLACA_DUPLICADA' | 'CORREO_NO_DISPONIBLE' | null = null;

  private readonly alta: AltaInvitado = {
    ejecutar: (entrada) => {
      this.altas.push(entrada.email);
      if (this.errorDelAlta) return Promise.resolve({ ok: false, error: this.errorDelAlta });
      return Promise.resolve({
        ok: true,
        value: {
          actor: { id: DUENO, rol: 'CLIENTE', tallerId: entrada.tallerId },
          motoId: MOTO,
          motoNueva: true,
          token: 'a'.repeat(32),
        },
      });
    },
  };

  private readonly solicitudes: SolicitudesInvitado = {
    contarDesde: (email, desde) =>
      Promise.resolve(this.filas.filter((f) => f.email === email && f.creadaEn >= desde).length),
    crear: (s) => {
      this.filas.push({ ...s, usadaEn: null });
      return Promise.resolve();
    },
    reclamar: (hashToken, ahora) => {
      const fila = this.filas.find((f) => f.hashToken === hashToken);
      if (!fila || fila.usadaEn || fila.expiraEn <= ahora) return Promise.resolve(null);
      fila.usadaEn = ahora;
      return Promise.resolve(fila.datos);
    },
    purgar: () => Promise.resolve(),
  };

  private readonly agenda: DatosAgenda = {
    horario: () => Promise.resolve(HORARIO),
    paquete: () => Promise.resolve({ minutosEstimados: 60, activo: true }),
    bahiasActivas: () => Promise.resolve(['bahia-1']),
    moto: () => Promise.resolve({ propietarioId: DUENO }),
    diasBloqueados: () => Promise.resolve(new Map()),
  };

  private readonly repoReservas: ReservaRepositorio = {
    buscar: () => Promise.resolve(null),
    ocupaciones: (): Promise<readonly Ocupacion[]> =>
      Promise.resolve(
        this.reservas.map((r) => ({
          inicio: r.estado.inicio,
          fin: r.estado.fin,
          bahiaId: r.estado.bahiaId,
        })),
      ),
    listar: () => Promise.resolve([]),
    guardar: (reserva) => {
      this.reservas.push(reserva);
      return Promise.resolve();
    },
    marcarNoLlegaron: () => Promise.resolve(),
    programarRecordatorios: async () => 0,
    confirmar: async () => false,
  };

  private readonly aviso: AvisoReservaInvitado = {
    pedirConfirmacion: (d) => {
      if (this.falloElCorreo) return Promise.reject(new Error('sin servicio'));
      this.confirmaciones.push({ email: d.email, token: d.token });
      return Promise.resolve();
    },
    enviarSeguimiento: (d) => {
      if (this.falloElCorreo) return Promise.reject(new Error('sin servicio'));
      this.seguimientos.push({ email: d.email, token: d.token });
      return Promise.resolve();
    },
  };

  private readonly reloj = { ahora: () => this.ahora };
  private readonly cifrador = {
    cifrar: (t: string) => `cifrado(${t})`,
    descifrar: (t: string) => t.replace(/^cifrado\((.*)\)$/, '$1'),
    huellaTelefono: (t: string) => t,
  };
  private readonly disponibilidad = new ConsultarDisponibilidad(
    this.agenda,
    this.repoReservas,
    this.reloj,
  );

  solicitar(): SolicitarReservaInvitado {
    return new SolicitarReservaInvitado(
      this.disponibilidad,
      this.solicitudes,
      this.aviso,
      this.cifrador,
      this.reloj,
      { atendidos: () => Promise.resolve(this.vehiculos) },
    );
  }

  confirmar(): ConfirmarReservaInvitado {
    return new ConfirmarReservaInvitado(
      this.disponibilidad,
      this.solicitudes,
      this.alta,
      new CrearReserva(this.agenda, this.repoReservas, this.reloj),
      this.aviso,
      this.cifrador,
      this.reloj,
    );
  }
}

const entrada = (extra: Partial<SolicitudInvitadoEntrada> = {}): SolicitudInvitadoEntrada => ({
  nombre: 'Ana Pérez',
  email: 'Ana@Correo.example',
  placa: 'ABC12D',
  marca: 'Kuntur',
  modelo: 'KMAX',
  anio: null,
  cilindraje: 155,
  kmActual: 12000,
  inicio: instanteColombia(LUNES, '09:00'),
  ...extra,
});

describe('SolicitarReservaInvitado', () => {
  it('guarda la solicitud y manda el correo, sin crear cliente, moto ni reserva', async () => {
    const mundo = new Mundo();

    const r = await mundo.solicitar().ejecutar(entrada({ telefono: '3001234567' }));

    expect(r.ok).toBe(true);
    expect(mundo.altas).toHaveLength(0);
    expect(mundo.reservas).toHaveLength(0);
    expect(mundo.confirmaciones).toHaveLength(1);
    const token = mundo.confirmaciones[0]?.token ?? '';
    expect(mundo.filas).toMatchObject([
      {
        email: 'ana@correo.example',
        hashToken: hashDeToken(token),
        datos: { telefonoCifrado: 'cifrado(3001234567)' },
      },
    ]);
    // El token no se guarda: solo su hash.
    expect(JSON.stringify(mundo.filas)).not.toContain(token);
    const vigencia = mundo.filas[0]!.expiraEn.getTime() - mundo.ahora.getTime();
    expect(vigencia).toBe(VIGENCIA_SOLICITUD_MIN * 60_000);
  });

  it('un taller de motos rechaza la placa de un carro antes de mandar el correo', async () => {
    const mundo = new Mundo();
    const carro = entrada({ placa: 'ABC123', cilindraje: 1598 });

    expect(await mundo.solicitar().ejecutar(carro)).toEqual({
      ok: false,
      error: 'TIPO_NO_ATENDIDO',
    });
    expect(mundo.filas).toHaveLength(0);
    expect(mundo.confirmaciones).toHaveLength(0);

    mundo.vehiculos = 'AMBOS';
    expect((await mundo.solicitar().ejecutar(carro)).ok).toBe(true);
  });

  it('rechaza una hora que no es un cupo libre sin guardar nada', async () => {
    const mundo = new Mundo();

    const r = await mundo
      .solicitar()
      .ejecutar(entrada({ inicio: instanteColombia(LUNES, '13:00') }));

    expect(r).toEqual({ ok: false, error: 'SIN_CUPO' });
    expect(mundo.filas).toHaveLength(0);
    expect(mundo.confirmaciones).toHaveLength(0);
  });

  it('pasado el límite por correo responde igual y no manda nada', async () => {
    const mundo = new Mundo();
    for (let i = 0; i < MAX_SOLICITUDES_POR_CORREO; i += 1) {
      await mundo.solicitar().ejecutar(entrada());
    }

    const r = await mundo.solicitar().ejecutar(entrada());

    expect(r).toEqual({ ok: true, value: undefined });
    expect(mundo.confirmaciones).toHaveLength(MAX_SOLICITUDES_POR_CORREO);
    expect(mundo.filas).toHaveLength(MAX_SOLICITUDES_POR_CORREO);
  });

  it('el límite es por correo y se libera pasada la ventana', async () => {
    const mundo = new Mundo();
    for (let i = 0; i < MAX_SOLICITUDES_POR_CORREO; i += 1) {
      await mundo.solicitar().ejecutar(entrada());
    }
    await mundo.solicitar().ejecutar(entrada({ email: 'beto@correo.example' }));
    expect(mundo.confirmaciones).toHaveLength(MAX_SOLICITUDES_POR_CORREO + 1);

    mundo.ahora = new Date(mundo.ahora.getTime() + (VIGENCIA_SOLICITUD_MIN + 1) * 60_000);
    await mundo.solicitar().ejecutar(entrada());

    expect(mundo.confirmaciones).toHaveLength(MAX_SOLICITUDES_POR_CORREO + 2);
  });

  it('si el correo falla responde igual', async () => {
    const advertencia = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const mundo = new Mundo();
    mundo.falloElCorreo = true;

    const r = await mundo.solicitar().ejecutar(entrada());

    expect(r).toEqual({ ok: true, value: undefined });
    expect(advertencia).toHaveBeenCalledOnce();
    advertencia.mockRestore();
  });
});

describe('ConfirmarReservaInvitado', () => {
  async function pedida(mundo: Mundo, extra: Partial<SolicitudInvitadoEntrada> = {}) {
    await mundo.solicitar().ejecutar(entrada(extra));
    return mundo.confirmaciones.at(-1)?.token ?? '';
  }

  it('con el enlace crea la ficha, la reserva y devuelve el enlace de la moto', async () => {
    const mundo = new Mundo();
    const token = await pedida(mundo);

    const r = await mundo.confirmar().ejecutar({ tallerId: TALLER, token });

    expect(r).toMatchObject({ ok: true, value: { token: 'a'.repeat(32) } });
    expect(mundo.altas).toEqual(['ana@correo.example']);
    expect(mundo.reservas).toHaveLength(1);
    expect(mundo.reservas[0]?.estado).toMatchObject({ motoId: MOTO, estado: 'ACTIVA' });
    expect(mundo.seguimientos).toEqual([{ email: 'ana@correo.example', token: 'a'.repeat(32) }]);
  });

  it('el enlace sirve una sola vez: el segundo clic no crea otra reserva', async () => {
    const mundo = new Mundo();
    const token = await pedida(mundo);
    await mundo.confirmar().ejecutar({ tallerId: TALLER, token });

    const otra = await mundo.confirmar().ejecutar({ tallerId: TALLER, token });

    expect(otra).toEqual({ ok: false, error: 'ENLACE_INVALIDO' });
    expect(mundo.reservas).toHaveLength(1);
    expect(mundo.altas).toHaveLength(1);
  });

  it('un enlace vencido o alterado no crea nada', async () => {
    const mundo = new Mundo();
    const token = await pedida(mundo);
    const alterado = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;
    const adulterado = await mundo.confirmar().ejecutar({ tallerId: TALLER, token: alterado });
    mundo.ahora = new Date(mundo.ahora.getTime() + (VIGENCIA_SOLICITUD_MIN + 1) * 60_000);

    const vencido = await mundo.confirmar().ejecutar({ tallerId: TALLER, token });

    expect(adulterado).toEqual({ ok: false, error: 'ENLACE_INVALIDO' });
    expect(vencido).toEqual({ ok: false, error: 'ENLACE_INVALIDO' });
    expect(mundo.altas).toHaveLength(0);
    expect(mundo.reservas).toHaveLength(0);
  });

  it('los conflictos se dicen al confirmar, no al solicitar', async () => {
    const mundo = new Mundo();
    mundo.errorDelAlta = 'PLACA_DUPLICADA';
    const token = await pedida(mundo);

    const r = await mundo.confirmar().ejecutar({ tallerId: TALLER, token });

    expect(r).toEqual({ ok: false, error: 'PLACA_DUPLICADA' });
    expect(mundo.reservas).toHaveLength(0);
    expect(mundo.seguimientos).toHaveLength(0);
  });

  it('si la hora se ocupó entre la solicitud y el enlace no crea nada', async () => {
    const mundo = new Mundo();
    const tardio = await pedida(mundo, { email: 'beto@correo.example' });
    const primero = await pedida(mundo);
    await mundo.confirmar().ejecutar({ tallerId: TALLER, token: primero });

    const r = await mundo.confirmar().ejecutar({ tallerId: TALLER, token: tardio });

    expect(r).toEqual({ ok: false, error: 'SIN_CUPO' });
    expect(mundo.reservas).toHaveLength(1);
    expect(mundo.altas).toEqual(['ana@correo.example']);
  });

  it('si el correo de seguimiento falla deja la reserva', async () => {
    const advertencia = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const mundo = new Mundo();
    const token = await pedida(mundo);
    mundo.falloElCorreo = true;

    const r = await mundo.confirmar().ejecutar({ tallerId: TALLER, token });

    expect(r.ok).toBe(true);
    expect(mundo.reservas).toHaveLength(1);
    expect(advertencia).toHaveBeenCalledOnce();
    advertencia.mockRestore();
  });
});
