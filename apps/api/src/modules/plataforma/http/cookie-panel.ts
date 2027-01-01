import type { CookieOptions, Request, Response } from 'express';
import { VIGENCIA_RECUERDO_SEGUNDOS } from '../domain/panel-plataforma.js';

const COOKIE_PANEL = 'tl_plataforma';

/** Sin `domain`: la cookie queda ligada al dominio raíz y no llega a los talleres. */
const opciones = (secure: boolean): CookieOptions => ({
  httpOnly: true,
  secure,
  sameSite: 'strict',
  path: '/',
});

export function leerCookiePanel(req: Request): string | null {
  const valor: unknown = req.cookies?.[COOKIE_PANEL];
  return typeof valor === 'string' && valor.length > 0 ? valor : null;
}

export function ponerCookiePanel(res: Response, recuerdo: string, secure: boolean): void {
  res.cookie(COOKIE_PANEL, recuerdo, {
    ...opciones(secure),
    maxAge: VIGENCIA_RECUERDO_SEGUNDOS * 1000,
  });
}

export function quitarCookiePanel(res: Response, secure: boolean): void {
  res.clearCookie(COOKIE_PANEL, opciones(secure));
}
