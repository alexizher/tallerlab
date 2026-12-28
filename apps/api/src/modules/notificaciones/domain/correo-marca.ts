import type { MarcaCorreoTaller } from './puertos.js';

const ENTIDADES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escapar = (texto: string): string =>
  texto.replace(/[&<>"']/g, (caracter) => ENTIDADES[caracter] ?? caracter);

const color = (valor: string | null, porDefecto: string) =>
  valor && /^#[\da-f]{6}$/i.test(valor) ? valor : porDefecto;

export function correoConMarca(
  taller: MarcaCorreoTaller,
  base: string,
  ruta: string,
  asunto: string,
  cuerpo: string,
) {
  const enlace = `${base}${ruta}`;
  const whatsapp = taller.whatsapp ? `https://wa.me/57${taller.whatsapp}` : null;
  const noResponder = 'Este correo es automático, no lo respondas.';
  const pieTexto = whatsapp
    ? `${noResponder} Para hablar con el taller escríbenos por WhatsApp: ${whatsapp}`
    : noResponder;
  const primario = color(taller.colorPrimario, '#245a45');
  const secundario = color(taller.colorSecundario, '#e8efeb');
  const nombre = escapar(taller.nombre);
  const logo = taller.tieneLogo
    ? `<img src="${escapar(`${base}/api/configuracion/logo`)}" alt="" width="114" style="max-width:114px;height:auto;display:block;margin:0 0 12px">`
    : '';
  const pieHtml = whatsapp
    ? `${noResponder} Para hablar con el taller <a href="${escapar(whatsapp)}">escríbenos por WhatsApp</a>.`
    : noResponder;
  const titulo = asunto.replace(/[\r\n]+/g, ' ');
  return {
    asunto: titulo,
    texto: `${cuerpo}\n\nVer en ${taller.nombre}: ${enlace}\n\n${pieTexto}`,
    html: `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapar(titulo)}</title></head>
<body style="margin:0;padding:24px 14px;background:#f4f5f4;font-family:Arial,sans-serif;color:#171a18">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:auto;background:#fff">
<tr><td style="padding:22px 24px;border-top:6px solid ${primario}">${logo}<strong style="font-size:16px">${nombre}</strong></td></tr>
<tr><td style="padding:8px 24px 28px">
<h1 style="margin:0 0 18px;font-size:24px;line-height:1.28">${escapar(titulo)}</h1>
<p style="margin:0 0 24px;line-height:1.6;overflow-wrap:anywhere">${escapar(cuerpo).replace(/\r?\n/g, '<br>')}</p>
<a href="${escapar(enlace)}" style="display:inline-block;border:2px solid ${primario};padding:10px 16px;border-radius:6px;color:#171a18;font-weight:bold">Ver en ${nombre}</a>
</td></tr>
<tr><td style="padding:16px 24px;border-top:4px solid ${secundario};font-size:13px;line-height:1.5;color:#444">${pieHtml}</td></tr>
</table></body></html>`,
  };
}
