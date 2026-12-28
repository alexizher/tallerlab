import { PlantillasCorreo } from '../application/plantillas-correo.js';
import type { Env } from '../../../shared/infrastructure/config/env.js';
import type { Destinatario, SuscripcionesPush } from '../domain/puertos.js';
import { CanalCorreo } from './canal-correo.js';
import { CanalPush } from './canal-push.js';
import { CanalWhatsApp } from './canal-whatsapp.js';

const mensaje = {
  titulo: 'Tu vehículo está listo',
  cuerpo: 'Tu vehículo ABC12D está listo.',
  ruta: '/mi-moto',
};
const destinatario: Destinatario = {
  usuarioId: 'u1',
  email: 'ana@correo.example',
  telefono: '+573005550123',
  ultimoMensajeWhatsappEn: null,
  avisos: { PUSH: true, CORREO: true, WHATSAPP: true, TELEGRAM: true },
  suscripcionesPush: [
    { endpoint: 'https://fcm.googleapis.com/fcm/send/1', p256dh: 'p', auth: 'a' },
  ],
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('CanalWhatsApp', () => {
  const env = { WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_ID: '123' } as Env;
  const urlApp = { base: async () => 'https://taller.tallerlab.example' };

  it('envía texto a la Cloud API con indicativo de Colombia', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    expect(
      await new CanalWhatsApp(env, urlApp).enviar(
        { ...destinatario, telefono: '3005550123' },
        mensaje,
      ),
    ).toBe('ENVIADO');

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:4010/api/whatsapp/123/messages');
    expect(JSON.parse(String(init.body))).toMatchObject({
      to: '573005550123',
      type: 'text',
      text: {
        body: '*Tu vehículo está listo*\nTu vehículo ABC12D está listo.\nhttps://taller.tallerlab.example/mi-moto',
      },
    });
  });

  it('no aplica sin token o sin celular, y falla si Meta responde error', async () => {
    expect(await new CanalWhatsApp({} as Env, urlApp).enviar(destinatario, mensaje)).toBe(
      'NO_APLICA',
    );
    expect(
      await new CanalWhatsApp(env, urlApp).enviar({ ...destinatario, telefono: null }, mensaje),
    ).toBe('NO_APLICA');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 401 })),
    );
    await expect(new CanalWhatsApp(env, urlApp).enviar(destinatario, mensaje)).rejects.toThrow(
      'WhatsApp respondió 401',
    );
  });
});

describe('CanalPush', () => {
  const env = {
    VAPID_PUBLIC_KEY: 'pub',
    VAPID_PRIVATE_KEY: 'priv',
    VAPID_SUBJECT: 'mailto:x@y.example',
  } as Env;
  const suscripciones = (): SuscripcionesPush & { eliminarVencida: ReturnType<typeof vi.fn> } => ({
    guardar: vi.fn(),
    eliminar: vi.fn(),
    eliminarVencida: vi.fn(async () => undefined),
  });

  it('envía a cada suscripción y borra las vencidas', async () => {
    const envio = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    const repo = suscripciones();
    const canal = new CanalPush(env, repo);

    expect(await canal.enviar(destinatario, mensaje)).toBe('ENVIADO');

    envio.mockResolvedValueOnce(new Response(null, { status: 410 }));
    expect(await canal.enviar(destinatario, mensaje)).toBe('NO_APLICA');
    expect(repo.eliminarVencida).toHaveBeenCalledWith('https://fcm.googleapis.com/fcm/send/1');
  });

  it('nunca llama a un servicio que no está en la lista permitida y borra esa suscripción', async () => {
    const envio = vi.spyOn(globalThis, 'fetch');
    const repo = suscripciones();
    const interna = { endpoint: 'http://storage:8333/tallerlab', p256dh: 'p', auth: 'a' };

    expect(
      await new CanalPush(env, repo).enviar(
        { ...destinatario, suscripcionesPush: [interna] },
        mensaje,
      ),
    ).toBe('NO_APLICA');
    expect(envio).not.toHaveBeenCalled();
    expect(repo.eliminarVencida).toHaveBeenCalledWith('http://storage:8333/tallerlab');
  });

  it('no aplica sin llaves o sin suscripciones, y propaga otros errores', async () => {
    expect(await new CanalPush({} as Env, suscripciones()).enviar(destinatario, mensaje)).toBe(
      'NO_APLICA',
    );
    const canal = new CanalPush(env, suscripciones());
    expect(await canal.enviar({ ...destinatario, suscripcionesPush: [] }, mensaje)).toBe(
      'NO_APLICA',
    );
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('red caída'));
    await expect(canal.enviar(destinatario, mensaje)).rejects.toThrow('red caída');
  });
});

describe('CanalCorreo', () => {
  const urlApp = { base: async () => 'https://taller-ejemplo.example' };
  const plantillas = (correo: string | null, whatsapp: string | null) =>
    new PlantillasCorreo(
      { listar: vi.fn(), guardar: vi.fn(), borrar: vi.fn(), buscar: vi.fn(async () => null) },
      {
        contactoTaller: async () => ({
          nombre: 'Taller Prueba',
          correo,
          whatsapp,
          tieneLogo: true,
          colorPrimario: '#245a45',
          colorSecundario: '#5b7862',
        }),
      },
    );

  it('manda el aviso con el enlace, pide no responder y da el WhatsApp del taller', async () => {
    const enviar = vi.fn(async () => undefined);

    await new CanalCorreo(
      { enviar },
      urlApp,
      plantillas('taller@correo.example', '3001234567'),
    ).enviar(destinatario, mensaje);

    expect(enviar).toHaveBeenCalledWith({
      para: 'ana@correo.example',
      asunto: 'Tu vehículo está listo',
      texto:
        'Tu vehículo ABC12D está listo.\n\nVer en Taller Prueba: https://taller-ejemplo.example/mi-moto\n\n' +
        'Este correo es automático, no lo respondas. Para hablar con el taller escríbenos por WhatsApp: https://wa.me/573001234567',
      responderA: 'taller@correo.example',
      html: expect.stringContaining('https://taller-ejemplo.example/api/configuracion/logo'),
    });
  });

  it('sin datos de contacto del taller solo pide no responder', async () => {
    const enviar = vi.fn(async () => undefined);

    await new CanalCorreo({ enviar }, urlApp, plantillas(null, null)).enviar(destinatario, mensaje);

    expect(enviar).toHaveBeenCalledWith({
      para: 'ana@correo.example',
      asunto: 'Tu vehículo está listo',
      texto:
        'Tu vehículo ABC12D está listo.\n\nVer en Taller Prueba: https://taller-ejemplo.example/mi-moto\n\n' +
        'Este correo es automático, no lo respondas.',
      html: expect.stringContaining('https://taller-ejemplo.example/mi-moto'),
    });
  });
});
