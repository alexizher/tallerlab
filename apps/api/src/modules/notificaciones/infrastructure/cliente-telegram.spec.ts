import { ClienteBotTelegram } from './cliente-telegram.js';

describe('Cliente de la Bot API', () => {
  const cliente = new ClienteBotTelegram({ TELEGRAM_BOT_TOKEN: '123:secreto' });
  const responder = (cuerpo: object, status: number) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(cuerpo, { status }));

  afterEach(() => vi.restoreAllMocks());

  it('envía el texto al chat', async () => {
    const fetch = responder({ ok: true }, 200);
    expect(await cliente.enviar('55', 'Hola')).toEqual({ tipo: 'ENVIADO' });
    const [url, opciones] = fetch.mock.calls[0] ?? [];
    expect(url).toBe('http://127.0.0.1:4010/api/telegram/bot123:secreto/sendMessage');
    expect(opciones?.body).toContain('"chat_id":"55"');
  });

  it('distingue el bloqueo y la espera que pide Telegram', async () => {
    responder({ ok: false, error_code: 403 }, 403);
    expect(await cliente.enviar('55', 'Hola')).toEqual({ tipo: 'BLOQUEADO' });
    responder({ ok: false, error_code: 429, parameters: { retry_after: 7 } }, 429);
    expect(await cliente.enviar('55', 'Hola')).toEqual({ tipo: 'REINTENTAR', esperaMs: 7000 });
  });

  it('una caída de Telegram pide pausar los envíos', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('https://api/bot123:secreto falló'));
    expect(await cliente.enviar('55', 'Hola')).toEqual({ tipo: 'REINTENTAR', esperaMs: 60_000 });
    responder({}, 502);
    expect(await cliente.enviar('55', 'Hola')).toEqual({ tipo: 'REINTENTAR', esperaMs: 60_000 });
  });

  it('al configurarse registra el webhook con los toques, los comandos y el botón de menú', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json({ ok: true }));
    await cliente.configurar({
      webhook: 'https://tallerlab.test/webhook',
      secreto: 'secreto-del-webhook',
      comandos: [{ command: 'estado', description: 'Ver en qué va tu vehículo' }],
    });
    const llamadas = fetch.mock.calls.map(([url, opciones]) => [
      String(url).split('/').at(-1),
      JSON.parse(String(opciones?.body)),
    ]);
    expect(llamadas).toEqual([
      [
        'setWebhook',
        {
          url: 'https://tallerlab.test/webhook',
          secret_token: 'secreto-del-webhook',
          allowed_updates: ['message', 'my_chat_member', 'callback_query'],
        },
      ],
      [
        'setMyCommands',
        { commands: [{ command: 'estado', description: 'Ver en qué va tu vehículo' }] },
      ],
      ['setChatMenuButton', { menu_button: { type: 'commands' } }],
    ]);
  });

  it('si Telegram falla, el error no lleva el token', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('https://api/bot123:secreto falló'));
    const datos = { webhook: 'https://tallerlab.test/w', secreto: 's', comandos: [] };
    await expect(cliente.configurar(datos)).rejects.toThrow('Telegram no respondió a setWebhook.');
    await expect(cliente.contestarToque('1')).resolves.toBeUndefined();
    responder({ ok: false }, 401);
    await expect(cliente.configurar(datos)).rejects.toThrow('401');
  });
});
