import { Logger } from '@nestjs/common';
import type {
  Canal,
  CanalNotificacion,
  Destinatario,
  RegistroNotificaciones,
} from '../domain/puertos.js';
import { PLANES_INICIALES } from '../../../../test/apoyo/planes.js';
import type { ConsultaPlan, PlanTaller } from '../../../shared/domain/index.js';
import { mensajeEncuesta } from '../domain/mensajes.js';
import { ServicioNotificaciones } from './servicio-notificaciones.js';

const ahora = new Date('2030-01-07T12:00:00Z');
const mensaje = {
  titulo: 'Tu vehículo está listo',
  cuerpo: 'Tu vehículo ABC12D está listo.',
  ruta: '/mi-moto',
};

function canal(nombre: Canal, enviar: CanalNotificacion['enviar'] = async () => 'ENVIADO') {
  return { canal: nombre, enviar: vi.fn(enviar) };
}

function destinatario(ultimoMensajeWhatsappEn: Date | null): Destinatario {
  return {
    usuarioId: 'u1',
    email: 'ana@correo.example',
    telefono: '3005550123',
    ultimoMensajeWhatsappEn,
    suscripcionesPush: [],
    avisos: { PUSH: true, CORREO: true, WHATSAPP: true, TELEGRAM: true },
  };
}

function montar(
  canales: ReturnType<typeof canal>[],
  enviadas = new Set<string>(),
  plan: PlanTaller = 'TALLER',
  whatsappDelMes = 0,
) {
  const registro: RegistroNotificaciones & { registrar: ReturnType<typeof vi.fn> } = {
    yaEnviada: async (eventoId, c, usuarioId) => enviadas.has(`${eventoId}:${c}:${usuarioId}`),
    registrar: vi.fn(async () => undefined),
    whatsappEnviadosDesde: vi.fn(async () => whatsappDelMes),
  };
  return {
    servicio: new ServicioNotificaciones(canales, registro, { ahora: () => ahora }, {
      actual: async () => PLANES_INICIALES[plan],
      tiene: async () => false,
    } as ConsultaPlan),
    registro,
  };
}

describe('ServicioNotificaciones', () => {
  it('no usa un canal que el cliente apagó en su perfil', async () => {
    const push = canal('PUSH');
    const correo = canal('CORREO');
    const { servicio } = montar([push, correo]);
    const base = destinatario(null);

    await servicio.notificar(
      'e1',
      'ordenes.orden_lista',
      { ...base, avisos: { ...base.avisos, CORREO: false } },
      mensaje,
    );

    expect(correo.enviar).not.toHaveBeenCalled();
    expect(push.enviar).toHaveBeenCalledOnce();
  });

  it('un aviso dirigido a un solo canal tampoco sale por Telegram', async () => {
    const correo = canal('CORREO');
    const telegram = canal('TELEGRAM');
    const { servicio } = montar([correo, telegram]);

    await servicio.notificar(
      'e1',
      'ordenes.cotizacion',
      {
        ...destinatario(null),
        avisos: { PUSH: false, CORREO: true, WHATSAPP: false, TELEGRAM: false },
      },
      mensaje,
    );

    expect(correo.enviar).toHaveBeenCalledOnce();
    expect(telegram.enviar).not.toHaveBeenCalled();
  });

  it('con la ventana de WhatsApp cerrada no usa WhatsApp y sí push y correo', async () => {
    const push = canal('PUSH');
    const correo = canal('CORREO');
    const whatsapp = canal('WHATSAPP');
    const { servicio, registro } = montar([push, correo, whatsapp]);

    await servicio.notificar(
      'e1',
      'ordenes.orden_lista',
      destinatario(new Date('2030-01-05T12:00:00Z')),
      mensaje,
    );

    expect(whatsapp.enviar).not.toHaveBeenCalled();
    expect(push.enviar).toHaveBeenCalledOnce();
    expect(correo.enviar).toHaveBeenCalledOnce();
    expect(registro.registrar.mock.calls.map(([e]) => e.canal)).toEqual(['PUSH', 'CORREO']);
  });

  it('con la ventana abierta también avisa por WhatsApp', async () => {
    const whatsapp = canal('WHATSAPP');
    const { servicio } = montar([whatsapp]);

    await servicio.notificar('e1', 't', destinatario(new Date('2030-01-07T10:00:00Z')), mensaje);

    expect(whatsapp.enviar).toHaveBeenCalledOnce();
  });

  it('no repite un canal ya enviado y no registra lo que no aplica', async () => {
    const push = canal('PUSH', async () => 'NO_APLICA');
    const correo = canal('CORREO');
    const { servicio, registro } = montar([push, correo], new Set(['e1:CORREO:u1']));

    await servicio.notificar('e1', 't', destinatario(null), mensaje);

    expect(correo.enviar).not.toHaveBeenCalled();
    expect(registro.registrar).not.toHaveBeenCalled();
  });

  it('si un canal falla, registra el error, sigue con los demás y avisa para reintentar', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const push = canal('PUSH', async () => {
      throw new Error('servicio push caído');
    });
    const correo = canal('CORREO');
    const { servicio, registro } = montar([push, correo]);

    await expect(servicio.notificar('e1', 't', destinatario(null), mensaje)).rejects.toThrow(
      'PUSH: servicio push caído',
    );

    expect(correo.enviar).toHaveBeenCalledOnce();
    expect(registro.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ canal: 'PUSH', error: 'servicio push caído' }),
    );
  });

  it('al llegar al cupo de WhatsApp del mes el aviso sale por push y correo', async () => {
    const whatsapp = canal('WHATSAPP');
    const push = canal('PUSH');
    const correo = canal('CORREO');
    const { servicio, registro } = montar([whatsapp, push, correo], new Set(), 'TALLER', 300);

    await servicio.notificar('e1', 'ordenes.orden_lista', destinatario(ahora), mensaje);

    expect(whatsapp.enviar).not.toHaveBeenCalled();
    expect(push.enviar).toHaveBeenCalledOnce();
    expect(correo.enviar).toHaveBeenCalledOnce();
    // El mes se cuenta desde el día 1 en hora de Colombia.
    expect(registro.whatsappEnviadosDesde).toHaveBeenCalledWith(new Date('2030-01-01T05:00:00Z'));
  });

  it('con cupo disponible WhatsApp sí sale; BASICO nunca tiene cupo', async () => {
    const conCupo = canal('WHATSAPP');
    await montar([conCupo], new Set(), 'TALLER', 299).servicio.notificar(
      'e1',
      'ordenes.orden_lista',
      destinatario(ahora),
      mensaje,
    );
    const basico = canal('WHATSAPP');
    await montar([basico], new Set(), 'BASICO', 0).servicio.notificar(
      'e2',
      'ordenes.orden_lista',
      destinatario(ahora),
      mensaje,
    );

    expect(conCupo.enviar).toHaveBeenCalledOnce();
    expect(basico.enviar).not.toHaveBeenCalled();
  });

  describe('por un solo canal', () => {
    const abierta = new Date('2030-01-07T10:00:00Z');

    it('con la ventana abierta usa WhatsApp y no manda correo', async () => {
      const correo = canal('CORREO');
      const whatsapp = canal('WHATSAPP');
      const { servicio } = montar([correo, whatsapp]);

      await servicio.notificarPorUnCanal('e1', 't', destinatario(abierta), mensaje);

      expect(whatsapp.enviar).toHaveBeenCalledOnce();
      expect(correo.enviar).not.toHaveBeenCalled();
    });

    it.each([
      ['la ventana está cerrada', null, async () => 'ENVIADO' as const],
      ['WhatsApp no aplica', abierta, async () => 'NO_APLICA' as const],
      [
        'WhatsApp falla',
        abierta,
        async (): Promise<never> => {
          throw new Error('caído');
        },
      ],
    ] satisfies [string, Date | null, CanalNotificacion['enviar']][])(
      'usa el correo cuando %s',
      async (_caso, ultimo, enviar) => {
        vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        const correo = canal('CORREO');
        const { servicio } = montar([correo, canal('WHATSAPP', enviar)]);

        await servicio.notificarPorUnCanal('e1', 't', destinatario(ultimo), mensaje);

        expect(correo.enviar).toHaveBeenCalledOnce();
      },
    );

    it.each([
      ['al enviar', async () => 'ENVIADO' as const],
      [
        'al fallar',
        async (): Promise<never> => {
          throw new Error('caído');
        },
      ],
    ] satisfies [string, CanalNotificacion['enviar']][])(
      'el registro no guarda el token del enlace %s',
      async (_caso, enviar) => {
        vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        const correo = canal('CORREO', enviar);
        const { servicio, registro } = montar([correo]);
        const encuesta = mensajeEncuesta('token-secreto', { placa: 'ABC12D', taller: 'Taller' });

        await servicio
          .notificarPorUnCanal('e1', 't', destinatario(null), encuesta)
          .catch(() => undefined);

        expect(JSON.stringify(vi.mocked(correo.enviar).mock.calls)).toContain('token-secreto');
        expect(registro.registrar).toHaveBeenCalledOnce();
        expect(JSON.stringify(registro.registrar.mock.calls)).not.toContain('token-secreto');
      },
    );

    it('en un reintento no repite por otro canal lo que ya salió', async () => {
      const correo = canal('CORREO');
      const whatsapp = canal('WHATSAPP');
      const { servicio } = montar([correo, whatsapp], new Set(['e1:CORREO:u1']));

      await servicio.notificarPorUnCanal('e1', 't', destinatario(abierta), mensaje);

      expect(whatsapp.enviar).not.toHaveBeenCalled();
      expect(correo.enviar).not.toHaveBeenCalled();
    });

    it('si ningún canal pudo y alguno falló, lanza para que el outbox reintente', async () => {
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const correo = canal('CORREO', async () => {
        throw new Error('correo caído');
      });
      const { servicio } = montar([correo]);

      await expect(
        servicio.notificarPorUnCanal('e1', 't', destinatario(null), mensaje),
      ).rejects.toThrow('CORREO: correo caído');
    });
  });
});
