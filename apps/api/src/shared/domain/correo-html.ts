import { escaparHtml } from './html.js';

const ENLACE = /(https?:\/\/\S+)/;
const SOLO_ETIQUETA_Y_ENLACE = /^([^:]{1,60}): (https?:\/\/\S+)$/;

const enlace = (url: string, texto: string): string =>
  `<a href="${escaparHtml(url)}" style="color:#245a45;font-weight:bold">${escaparHtml(texto)}</a>`;

/** El sitio propio o el de un taller (`taller.tallerlab.example`). */
function esPropio(url: string, sitio: string): boolean {
  if (!URL.canParse(url) || !URL.canParse(sitio)) return false;
  const { protocol, hostname } = new URL(url);
  const propio = new URL(sitio);
  return (
    protocol === propio.protocol &&
    (hostname === propio.hostname || hostname.endsWith(`.${propio.hostname}`))
  );
}

function linea(texto: string, sitio: string): string {
  const conEtiqueta = SOLO_ETIQUETA_Y_ENLACE.exec(texto);
  if (conEtiqueta?.[1] && conEtiqueta[2] && esPropio(conEtiqueta[2], sitio))
    return enlace(conEtiqueta[2], conEtiqueta[1]);
  return texto
    .split(ENLACE)
    .map((parte, i) => (i % 2 === 1 ? enlace(parte, parte) : escaparHtml(parte)))
    .join('');
}

/**
 * Versión HTML de un correo escrito en texto: un correo sin ella cae más fácil en spam. Dice lo
 * mismo que el texto; una línea "Etiqueta: https://..." queda como enlace con la etiqueta solo si
 * lleva a `sitio`. Los demás enlaces muestran su dirección: el texto puede traer nombres que
 * escribió otra persona, y una etiqueta escondería a dónde llevan.
 */
export function htmlDeTexto(asunto: string, texto: string, sitio: string): string {
  const titulo = escaparHtml(asunto);
  const parrafos = texto
    .split(/\n{2,}/)
    .map((parrafo) =>
      parrafo
        .split('\n')
        .map((renglon) => linea(renglon, sitio))
        .join('<br>'),
    )
    .map((html) => `<p style="margin:0 0 16px;line-height:1.6;overflow-wrap:anywhere">${html}</p>`)
    .join('\n');
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title></head>
<body style="margin:0;padding:24px 14px;background:#f4f5f4;font-family:Arial,sans-serif;color:#171a18">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:auto;background:#fff">
<tr><td style="padding:24px;border-top:6px solid #245a45">
<h1 style="margin:0 0 18px;font-size:22px;line-height:1.3">${titulo}</h1>
${parrafos}
</td></tr>
</table></body></html>`;
}
