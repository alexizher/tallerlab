import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { Bandeja } from './bandeja.ts';
import type { Configuracion } from './configuracion.ts';
import { esServicio, Fallos, type Servicio } from './fallos.ts';
import { paginaBandeja, paginaPagos, paginaTelegram, paginaWhatsApp } from './paginas.ts';
import { comoRespuesta, esDesenlace, PagoSim } from './pagosim.ts';
import { Simulador } from './simulador.ts';
import { verificarCaptcha } from './turnstile.ts';
import { comoObjeto, comoTexto } from './validar.ts';

interface Peticion {
  readonly metodo: string;
  readonly ruta: string;
  readonly query: URLSearchParams;
  readonly cuerpo: Record<string, unknown>;
}
interface Respuesta {
  readonly estado: number;
  readonly cuerpo?: unknown;
  readonly html?: string;
  readonly irA?: string;
}

const MAXIMO_CUERPO = 1_000_000;
const json = (cuerpo: unknown, estado = 200): Respuesta => ({ estado, cuerpo });
const html = (contenido: string): Respuesta => ({ estado: 200, html: contenido });
const NO_EXISTE = json({ error: 'Ruta no emulada' }, 404);

/** Otra página abierta en el navegador no debe poder escribir en los emuladores. */
function vieneDeOtroSitio({ method, headers }: IncomingMessage): boolean {
  if (method === 'GET' || !headers.origin) return false;
  return headers.origin !== `http://${headers.host}`;
}

async function leerCuerpo(req: IncomingMessage): Promise<Record<string, unknown>> {
  let texto = '';
  for await (const parte of req) {
    texto += String(parte);
    if (texto.length > MAXIMO_CUERPO) throw new Error('Cuerpo demasiado grande');
  }
  if (!texto) return {};
  if (req.headers['content-type']?.includes('application/x-www-form-urlencoded'))
    return Object.fromEntries(new URLSearchParams(texto));
  return comoObjeto(JSON.parse(texto));
}

function responder(res: ServerResponse, r: Respuesta): void {
  if (r.irA) res.writeHead(303, { location: r.irA }).end();
  else if (r.html !== undefined)
    res.writeHead(r.estado, { 'content-type': 'text/html; charset=utf-8' }).end(r.html);
  else if (r.cuerpo === undefined) res.writeHead(r.estado).end();
  else
    res.writeHead(r.estado, { 'content-type': 'application/json' }).end(JSON.stringify(r.cuerpo));
}

export class Emuladores {
  private readonly bandeja = new Bandeja();
  private readonly fallos = new Fallos();
  private readonly pagosim = new PagoSim();
  private readonly simulador: Simulador;

  constructor(config: Configuracion) {
    this.simulador = new Simulador(config, this.bandeja);
  }

  crearServidor(): Server {
    return createServer((req, res) => {
      void this.atender(req).then(
        (respuesta) => responder(res, respuesta),
        (error: unknown) =>
          responder(res, json({ error: error instanceof Error ? error.message : 'Fallo' }, 400)),
      );
    });
  }

  private async atender(req: IncomingMessage): Promise<Respuesta> {
    if (vieneDeOtroSitio(req)) return json({ error: 'Origen no permitido' }, 403);
    const url = new URL(req.url ?? '/', 'http://emulador');
    const p: Peticion = {
      metodo: req.method ?? 'GET',
      ruta: url.pathname,
      query: url.searchParams,
      cuerpo: await leerCuerpo(req),
    };
    return this.servicio(p) ?? (await this.control(p)) ?? (await this.pagina(p)) ?? NO_EXISTE;
  }

  /** Rutas que llama la API de TallerLab en lugar del proveedor real. */
  private servicio(p: Peticion): Respuesta | null {
    if (!p.ruta.startsWith('/api/')) return null;
    const servicio = p.ruta.split('/')[2];
    if (!esServicio(servicio)) return NO_EXISTE;
    const fallo = this.fallos.consumir(servicio);
    if (fallo !== null) return json({ ok: false, error_code: fallo }, fallo);
    return this.exito(servicio, p);
  }

  private exito(servicio: Servicio, p: Peticion): Respuesta {
    const { cuerpo } = p;
    switch (servicio) {
      case 'correo':
        this.bandeja.guardar({
          canal: 'correo',
          para: comoTexto(cuerpo.to),
          asunto: comoTexto(cuerpo.subject),
          texto: comoTexto(cuerpo.text),
          original: cuerpo,
        });
        return json({ id: 'correo_prueba' });
      case 'telegram':
        if (p.ruta.endsWith('/sendMessage')) this.simulador.guardarTelegram(cuerpo);
        return json({ ok: true, result: true });
      case 'whatsapp':
        this.bandeja.guardar({
          canal: 'whatsapp',
          para: comoTexto(cuerpo.to),
          asunto: 'Mensaje de WhatsApp',
          texto: comoTexto(comoObjeto(cuerpo.text).body),
          original: cuerpo,
        });
        return json({ messages: [{ id: 'wamid.prueba' }] });
      case 'push':
        this.bandeja.guardar({
          canal: 'push',
          para: comoTexto(cuerpo.endpoint),
          asunto: comoTexto(comoObjeto(cuerpo.aviso).titulo),
          texto: comoTexto(comoObjeto(cuerpo.aviso).cuerpo),
          original: cuerpo,
        });
        return json({}, 201);
      case 'turnstile':
        return json(verificarCaptcha(comoTexto(cuerpo.response)));
      case 'pagosim':
        return this.pasarela(p);
    }
  }

  private pasarela({ ruta, cuerpo, query }: Peticion): Respuesta {
    switch (ruta.replace('/api/pagosim', '')) {
      case '/v1/auth/login':
        return json({ bearer_token: 'jwt_prueba' });
      case '/payment/v1/customer/create':
        return json({ status: true, data: this.pagosim.crearCliente(cuerpo.token_card) });
      case '/v1/customer/add/token':
        return json({
          success: true,
          data: this.pagosim.cambiarTarjeta(cuerpo.customer_id, cuerpo.token_card),
        });
      case '/payment/v1/customer/reasign/card/default':
        return json({ success: true });
      case '/payment/v1/charge/create':
        return json({ success: true, data: comoRespuesta(this.pagosim.cobrar(cuerpo)) });
      case '/restpagos/transaction/response.json': {
        const transaccion = this.pagosim.consultar(query.get('ref_pagosim') ?? '');
        return transaccion
          ? json({ success: true, data: comoRespuesta(transaccion) })
          : json({ success: false }, 404);
      }
      default:
        return NO_EXISTE;
    }
  }

  /** Rutas JSON para las pruebas automáticas: leer la bandeja y programar fallos. */
  private async control(p: Peticion): Promise<Respuesta | null> {
    const operacion = `${p.metodo} ${p.ruta}`;
    if (operacion === 'GET /health') return json({ estado: 'ok' });
    if (operacion === 'GET /_mensajes')
      return json(this.bandeja.buscar({ canal: p.query.get('canal'), para: p.query.get('para') }));
    if (operacion === 'DELETE /_mensajes') {
      this.bandeja.vaciar();
      return { estado: 204 };
    }
    if (operacion === 'POST /_fallos') return this.programarFallo(p.cuerpo);
    if (operacion === 'DELETE /_fallos') {
      this.fallos.limpiar();
      return { estado: 204 };
    }
    if (operacion === 'GET /_pagos') return json(this.pagosim.listar());
    const pago = /^\/_pagos\/([^/]+)\/resolver$/.exec(p.ruta);
    if (p.metodo === 'POST' && pago) return this.resolverPago(pago[1] ?? '', p.cuerpo.desenlace);
    if (operacion === 'POST /_telegram') return this.escribirTelegram(p.cuerpo);
    if (operacion === 'POST /_whatsapp') return this.escribirWhatsApp(p.cuerpo);
    return null;
  }

  private programarFallo(cuerpo: Record<string, unknown>): Respuesta {
    const { servicio } = cuerpo;
    const estado = Number(cuerpo.estado ?? 503);
    const veces = Number(cuerpo.veces ?? 1);
    if (!esServicio(servicio) || !Number.isInteger(estado) || estado < 400 || estado > 599)
      return json({ error: 'Indica un servicio emulado y un estado entre 400 y 599' }, 400);
    if (!Number.isInteger(veces) || veces < 1)
      return json({ error: 'veces debe ser un entero positivo' }, 400);
    this.fallos.programar(servicio, estado, veces);
    return { estado: 204 };
  }

  private async resolverPago(ref: string, desenlace: unknown): Promise<Respuesta> {
    if (!esDesenlace(desenlace)) return json({ error: 'Desenlace desconocido' }, 400);
    const transaccion = this.pagosim.resolver(ref, desenlace);
    if (!transaccion) return json({ error: 'No existe ese pago' }, 404);
    return json({ api: await this.simulador.confirmarPago(transaccion) });
  }

  private async escribirTelegram(cuerpo: Record<string, unknown>): Promise<Respuesta> {
    const chat = Number(cuerpo.chat);
    if (!Number.isSafeInteger(chat) || chat < 1)
      return json({ error: 'chat debe ser un número positivo' }, 400);
    const datos = { texto: comoTexto(cuerpo.texto), boton: comoTexto(cuerpo.boton) };
    return json({ api: await this.simulador.telegram(chat, datos) });
  }

  private async escribirWhatsApp(cuerpo: Record<string, unknown>): Promise<Respuesta> {
    const telefono = comoTexto(cuerpo.telefono);
    if (!/^\d{10,15}$/.test(telefono)) return json({ error: 'telefono no es válido' }, 400);
    return json({ api: await this.simulador.whatsapp(telefono, comoTexto(cuerpo.texto)) });
  }

  /** Páginas para las pruebas manuales. */
  private pagina(p: Peticion): Respuesta | Promise<Respuesta> | null {
    if (p.metodo === 'POST') return this.formulario(p);
    if (p.metodo !== 'GET') return null;
    if (p.ruta === '/') return html(paginaBandeja(this.bandeja.buscar()));
    if (p.ruta === '/pagos') return html(paginaPagos(this.pagosim.listar()));
    if (p.ruta === '/whatsapp/chat')
      return html(paginaWhatsApp(this.bandeja.buscar({ canal: 'whatsapp' })));
    if (p.ruta !== '/telegram/chat') return null;
    const chat = p.query.get('chat') ?? '100200300';
    const mensajes = this.bandeja.buscar({ canal: 'telegram', para: chat });
    return html(paginaTelegram(mensajes, { chat, start: p.query.get('start') ?? '' }));
  }

  private async formulario(p: Peticion): Promise<Respuesta> {
    const pago = /^\/pagos\/([^/]+)$/.exec(p.ruta);
    const [resultado, irA] = pago
      ? [await this.resolverPago(pago[1] ?? '', p.cuerpo.desenlace), '/pagos']
      : p.ruta === '/telegram/chat'
        ? [
            await this.escribirTelegram(p.cuerpo),
            `/telegram/chat?chat=${encodeURIComponent(comoTexto(p.cuerpo.chat))}`,
          ]
        : p.ruta === '/whatsapp/chat'
          ? [await this.escribirWhatsApp(p.cuerpo), '/whatsapp/chat']
          : [NO_EXISTE, ''];
    return resultado.estado === 200 ? { estado: 303, irA } : resultado;
  }
}
