export interface Configuracion {
  readonly puerto: number;
  readonly host: string;
  readonly apiUrl: string;
  readonly telegramSecreto: string;
  readonly whatsappSecreto: string;
  readonly pagosimCliente: string;
  readonly pagosimLlave: string;
}

/** Valores públicos de prueba: son los mismos de `apps/api/.env.example`. */
export function leerConfiguracion(env: Record<string, string | undefined>): Configuracion {
  return {
    puerto: Number(env.PORT ?? 4010),
    host: env.HOST ?? '127.0.0.1',
    apiUrl: env.API_URL ?? 'http://127.0.0.1:3000',
    telegramSecreto: env.TELEGRAM_WEBHOOK_SECRET ?? 'prueba_webhook_telegram',
    whatsappSecreto: env.WHATSAPP_APP_SECRET ?? 'prueba-secreto-whatsapp',
    pagosimCliente: env.PAGOSIM_P_CUST_ID_CLIENTE ?? '1000001',
    pagosimLlave: env.PAGOSIM_P_KEY ?? 'prueba-llave-firma-pagosim',
  };
}
