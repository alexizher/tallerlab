import type { Env } from '../../../shared/infrastructure/config/env.js';
import type { ClienteTelegram } from '../../notificaciones/index.js';
import { COMANDOS } from '../application/comandos.js';
import { ConfigurarBot } from './configurar-bot.js';

const ENTORNO = {
  NODE_ENV: 'production',
  APP_URL: 'https://tallerlab.test',
  TELEGRAM_BOT_TOKEN: '123:pruebas',
  TELEGRAM_BOT_USUARIO: 'test_bot',
  TELEGRAM_WEBHOOK_SECRET: 'secreto-del-webhook',
} as Env;

describe('Configurar el bot al arrancar', () => {
  const configurar = vi.fn<ClienteTelegram['configurar']>();
  const cliente = { configurar } as unknown as ClienteTelegram;

  beforeEach(() => vi.resetAllMocks());

  it('registra el menú y el webhook público, y reintenta si Telegram falla', async () => {
    configurar.mockRejectedValueOnce(new Error('caído')).mockResolvedValueOnce();
    await new ConfigurarBot(ENTORNO, cliente).registrar(0);
    expect(configurar).toHaveBeenCalledTimes(2);
    expect(configurar).toHaveBeenLastCalledWith({
      webhook: 'https://tallerlab.test/api/notificaciones/telegram/webhook',
      secreto: 'secreto-del-webhook',
      comandos: COMANDOS,
    });
  });

  it('se rinde tras varios intentos sin tumbar la API', async () => {
    configurar.mockRejectedValue(new Error('caído'));
    await expect(new ConfigurarBot(ENTORNO, cliente).registrar(0)).resolves.toBeUndefined();
    expect(configurar).toHaveBeenCalledTimes(5);
  });

  it('fuera de producción o sin bot no llama a Telegram', () => {
    new ConfigurarBot({ ...ENTORNO, NODE_ENV: 'development' }, cliente).onApplicationBootstrap();
    new ConfigurarBot({ ...ENTORNO, TELEGRAM_BOT_TOKEN: '' }, cliente).onApplicationBootstrap();
    expect(configurar).not.toHaveBeenCalled();
  });
});
