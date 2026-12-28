import type { MensajeCapturado } from './bandeja.ts';
import type { Transaccion } from './pagosim.ts';
import { comoObjeto, comoTexto } from './validar.ts';

const ENTIDADES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
export const escapar = (texto: string) => texto.replace(/[&<>"']/g, (c) => ENTIDADES[c] ?? c);

/** Convierte en enlaces las URL http(s) de un texto ya escapado. */
const enlazar = (texto: string) =>
  escapar(texto).replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}">${url}</a>`);

function plantilla(titulo: string, contenido: string): string {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapar(titulo)}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:56rem;margin:2rem auto;padding:0 1rem;color:#17212b}
article{border:1px solid #ccd3da;border-radius:.5rem;padding:1rem;margin:1rem 0}pre{white-space:pre-wrap;font:inherit;margin:.5rem 0}
small{color:#566}button,input,select{font:inherit;padding:.4rem .7rem}form{margin:.5rem 0}nav a{margin-right:1rem}
table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ccd3da;padding:.4rem;text-align:left}</style></head>
<body><nav><a href="/">Bandeja</a><a href="/telegram/chat">Chat de Telegram</a><a href="/whatsapp/chat">WhatsApp</a><a href="/pagos">Pagos</a></nav>
<h1>${escapar(titulo)}</h1>${contenido}</body></html>`;
}

const articulo = (m: MensajeCapturado, extra = '') =>
  `<article data-canal="${m.canal}" data-para="${escapar(m.para)}"><strong>${escapar(m.asunto)}</strong><br>
<small>${m.canal} · para ${escapar(m.para)} · ${m.recibidoEn}</small><pre>${enlazar(m.texto)}</pre>${extra}</article>`;

export function paginaBandeja(mensajes: readonly MensajeCapturado[]): string {
  return plantilla(
    'Bandeja de los servicios emulados',
    `<p>Aquí queda lo que la aplicación intentó enviar. Nada sale a internet.</p>
${mensajes.map((m) => articulo(m)).join('') || '<p>No hay mensajes todavía.</p>'}`,
  );
}

function botones(mensaje: MensajeCapturado, chat: string): string {
  const teclado = comoObjeto(comoObjeto(mensaje.original).reply_markup).inline_keyboard;
  if (!Array.isArray(teclado)) return '';
  return teclado
    .flat()
    .map(comoObjeto)
    .map((b) => {
      const rotulo = escapar(comoTexto(b.text));
      const url = comoTexto(b.url) || comoTexto(comoObjeto(b.web_app).url);
      if (/^https?:\/\//i.test(url)) return `<a href="${escapar(url)}">${rotulo}</a> `;
      return `<form method="post" action="/telegram/chat" style="display:inline"><input type="hidden" name="chat" value="${escapar(chat)}">
<input type="hidden" name="boton" value="${escapar(comoTexto(b.callback_data))}"><button>${rotulo}</button></form> `;
    })
    .join('');
}

export function paginaTelegram(
  mensajes: readonly MensajeCapturado[],
  { chat, start }: { chat: string; start: string },
): string {
  return plantilla(
    'Chat de Telegram emulado',
    `<p>Cada número de chat es una persona distinta.</p>
<form method="post" action="/telegram/chat"><label>Chat <input name="chat" inputmode="numeric" required pattern="[0-9]+" value="${escapar(chat)}"></label>
<label>Mensaje <input name="texto" required value="${escapar(start ? `/start ${start}` : '/start')}"></label> <button>Enviar</button></form>
${mensajes.map((m) => articulo(m, botones(m, chat))).join('')}`,
  );
}

export function paginaWhatsApp(mensajes: readonly MensajeCapturado[]): string {
  return plantilla(
    'WhatsApp emulado',
    `<p>Escribe como cliente para abrir la ventana de 24 horas.</p>
<form method="post" action="/whatsapp/chat"><label>Celular <input name="telefono" required pattern="57[0-9]{10}" placeholder="573001234567"></label>
<label>Mensaje <input name="texto" required value="Hola"></label> <button>Enviar</button></form>
${mensajes.map((m) => articulo(m)).join('')}`,
  );
}

export function paginaPagos(transacciones: readonly Transaccion[]): string {
  const filas = transacciones.map(
    (
      t,
    ) => `<tr><td>${escapar(t.ref)}</td><td>${escapar(t.bill)}</td><td>${escapar(t.monto)} ${escapar(t.moneda)}</td><td>${t.desenlace}</td>
<td><form method="post" action="/pagos/${encodeURIComponent(t.ref)}"><select name="desenlace"><option>aprobada</option><option>rechazada</option><option>pendiente</option><option>fallida</option></select>
<button>Resolver y confirmar</button></form></td></tr>`,
  );
  return plantilla(
    'Pagos de PagoSim',
    `<p>Resolver un pago envía la confirmación firmada a la API.</p>
<table><tr><th>Referencia</th><th>Factura</th><th>Valor</th><th>Desenlace</th><th></th></tr>${filas.join('')}</table>`,
  );
}
