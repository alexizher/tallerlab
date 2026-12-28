import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { NextFunction, Request, Response } from 'express';

export const CABECERA_IP_CLIENTE = 'x-cliente-ip';
export const CABECERA_SECRETO_PROXY = 'x-proxy-secreto';

/**
 * El navegador llega por el proxy del front, así que req.ip es la IP de
 * el servidor del front y todos compartirían el mismo cupo del límite de intentos. El proxy manda
 * la IP real con un secreto compartido; sin el secreto, la cabecera se ignora y
 * quien llame directo a la API no puede inventarse otra IP.
 */
export function ipClienteDelProxy(secreto: string | undefined) {
  const esperado = secreto ? Buffer.from(secreto) : null;
  return (req: Request, _res: Response, siguiente: NextFunction): void => {
    const recibido = req.header(CABECERA_SECRETO_PROXY);
    const ip = req.header(CABECERA_IP_CLIENTE)?.trim();
    delete req.headers[CABECERA_SECRETO_PROXY];
    delete req.headers[CABECERA_IP_CLIENTE];
    if (esperado && recibido && ip && isIP(ip) && iguales(esperado, Buffer.from(recibido))) {
      Object.defineProperty(req, 'ip', { value: ip, configurable: true });
    }
    siguiente();
  };
}

function iguales(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}
