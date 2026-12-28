import type { Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import { ipClienteDelProxy } from './ip-cliente.js';

const SECRETO = 'secreto-compartido-con-el-proxy-del-front';

function peticion(cabeceras: Record<string, string>): Request {
  const headers = Object.fromEntries(Object.entries(cabeceras).map(([k, v]) => [k, v]));
  return {
    ip: '198.51.100.21',
    headers,
    header: (nombre: string) => headers[nombre.toLowerCase()],
  } as unknown as Request;
}

function pasar(req: Request, secreto: string | null = SECRETO): Request {
  ipClienteDelProxy(secreto ?? undefined)(req, {} as Response, () => undefined);
  return req;
}

describe('IP del cliente detrás del proxy', () => {
  it('con el secreto correcto usa la IP que manda el proxy', () => {
    const req = pasar(peticion({ 'x-cliente-ip': '198.51.100.7', 'x-proxy-secreto': SECRETO }));
    expect(req.ip).toBe('198.51.100.7');
    expect(req.headers['x-proxy-secreto']).toBeUndefined();
  });

  it('sin secreto o con uno falso deja la IP de la conexión', () => {
    expect(pasar(peticion({ 'x-cliente-ip': '1.2.3.4' })).ip).toBe('198.51.100.21');
    expect(
      pasar(peticion({ 'x-cliente-ip': '1.2.3.4', 'x-proxy-secreto': 'otro-secreto' })).ip,
    ).toBe('198.51.100.21');
  });

  it('si la API no tiene secreto configurado ignora la cabecera', () => {
    const req = pasar(peticion({ 'x-cliente-ip': '1.2.3.4', 'x-proxy-secreto': SECRETO }), null);
    expect(req.ip).toBe('198.51.100.21');
  });

  it('ignora una IP mal formada', () => {
    const req = pasar(peticion({ 'x-cliente-ip': 'no-es-ip', 'x-proxy-secreto': SECRETO }));
    expect(req.ip).toBe('198.51.100.21');
  });
});
