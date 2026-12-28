import { CanalTelegram } from './canal-telegram.js';
import { ReintentarEvento } from '../../../shared/domain/reintentar-evento.js';
import type { ClienteTelegram, TelegramCuentas } from '../domain/telegram.js';

describe('Canal Telegram', () => {
  const enviar = vi.fn<ClienteTelegram['enviar']>();
  const reservar = vi.fn<TelegramCuentas['reservar']>();
  const pausar = vi.fn<TelegramCuentas['pausar']>();
  const bloquear = vi.fn<TelegramCuentas['bloquear']>();
  const canal = new CanalTelegram(
    {
      TELEGRAM_BOT_TOKEN: '123:pruebas',
      TELEGRAM_WEBHOOK_SECRET: 'secreto-pruebas',
      TELEGRAM_BOT_USUARIO: 'test_bot',
    },
    { enviar },
    { reservar, pausar, bloquear },
    { base: async () => 'https://taller.example.com' },
  );
  const usuario = {
    usuarioId: 'ana',
    email: null,
    telefono: null,
    ultimoMensajeWhatsappEn: null,
    suscripcionesPush: [],
    avisos: { PUSH: true, CORREO: true, WHATSAPP: true, TELEGRAM: true },
  };
  const aviso = { titulo: 'Tu orden', cuerpo: 'En diagnóstico', ruta: '/mi-moto/orden/1' };

  beforeEach(() => vi.resetAllMocks());

  it('omite a quien no vinculó Telegram', async () => {
    reservar.mockResolvedValue({ tipo: 'SIN_CHAT' });
    expect(await canal.enviar(usuario, aviso)).toBe('NO_APLICA');
    expect(enviar).not.toHaveBeenCalled();
  });

  it('entrega texto y enlace del taller al chat vinculado', async () => {
    reservar.mockResolvedValue({ tipo: 'LISTO', chatId: '123', vinculo: 9 });
    enviar.mockResolvedValue({ tipo: 'ENVIADO' });
    expect(await canal.enviar(usuario, aviso)).toBe('ENVIADO');
    expect(enviar).toHaveBeenCalledWith(
      '123',
      'Tu orden\nEn diagnóstico\nhttps://taller.example.com/mi-moto/orden/1',
      [],
    );
  });

  it('no vuelve enlace lo que escribió el taller, y deja los precios como están', async () => {
    reservar.mockResolvedValue({ tipo: 'LISTO', chatId: '123', vinculo: 9 });
    enviar.mockResolvedValue({ tipo: 'ENVIADO' });
    await canal.enviar(usuario, {
      ...aviso,
      titulo: 'Gana en t.me/estafa',
      cuerpo: 'https://estafa.example @estafador cobra $ 1.250.000',
    });
    expect(enviar.mock.calls[0]?.[1]).toBe(
      'Gana en t. me/estafa\nhttps estafa. example  estafador cobra $ 1.250.000\nhttps://taller.example.com/mi-moto/orden/1',
    );
  });

  it('los botones del aviso abren la página del taller o le hablan al bot', async () => {
    reservar.mockResolvedValue({ tipo: 'LISTO', chatId: '123', vinculo: 9 });
    enviar.mockResolvedValue({ tipo: 'ENVIADO' });
    await canal.enviar(usuario, {
      ...aviso,
      botones: [
        { texto: 'Reservar cita', ruta: '/reservar' },
        { texto: 'Aprobar', accion: 'menu' },
      ],
    });
    expect(enviar.mock.calls[0]?.[2]).toEqual([
      { texto: 'Reservar cita', url: 'https://taller.example.com/reservar', dentro: true },
      { texto: 'Aprobar', accion: 'menu' },
    ]);
  });

  it('desactiva el vínculo que Telegram reporta bloqueado', async () => {
    reservar.mockResolvedValue({ tipo: 'LISTO', chatId: '123', vinculo: 9 });
    enviar.mockResolvedValue({ tipo: 'BLOQUEADO' });
    expect(await canal.enviar(usuario, aviso)).toBe('NO_APLICA');
    expect(bloquear).toHaveBeenCalledWith('ana', '123', 9);
  });

  it('propaga el plazo de reintento a la outbox', async () => {
    reservar.mockResolvedValue({ tipo: 'LISTO', chatId: '123', vinculo: 9 });
    enviar.mockResolvedValue({ tipo: 'REINTENTAR', esperaMs: 60000 });
    const intento = canal.enviar(usuario, aviso);
    await expect(intento).rejects.toBeInstanceOf(ReintentarEvento);
    await expect(intento).rejects.toMatchObject({ esperaMs: 60000 });
    expect(pausar).toHaveBeenCalledWith(60000);
  });
});
