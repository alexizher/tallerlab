import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * Next mete scripts en línea para hidratar, por eso script-src lleva 'unsafe-inline'.
 * blob: cubre las vistas previas de fotos; la cámara la usa el lector de códigos.
 * 'wasm-unsafe-eval' deja compilar el lector de códigos en WebAssembly (Safari no trae uno);
 * no habilita eval de JavaScript.
 * HSTS se envía solo en producción; el e2e sirve el front por http.
 */
const POLITICA_DE_CONTENIDO = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "frame-src 'none'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const CABECERAS_DE_SEGURIDAD = [
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  { key: 'Content-Security-Policy', value: POLITICA_DE_CONTENIDO },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(self), microphone=(), geolocation=(self), payment=()',
  },
  // Otra pestaña abierta desde aquí no puede tocar esta ventana. COEP no se pone: bloquearía
  // imágenes de otros orígenes sin CORP.
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

export function cabecerasDeSeguridad(entorno: string | undefined) {
  return entorno === 'production' ? CABECERAS_DE_SEGURIDAD : [];
}

/**
 * La suscripción vive dentro del panel del taller. La ruta vieja sigue viva para los correos y
 * para el retorno de PagoSim; Next conserva la query y el navegador conserva el hash.
 */
export const REDIRECCIONES = [
  { source: '/suscripcion', destination: '/taller/suscripcion', permanent: true },
];

const nextConfig: NextConfig = {
  // Abajo a la izquierda taparía el botón de salir de los menús.
  devIndicators: { position: 'bottom-right' },
  output: 'standalone',
  // PagoSim manda datos personales firmados como query params en su callback;
  // Next no debe imprimir esa URL completa en la consola de desarrollo.
  logging: {
    incomingRequests: {
      ignore: [/\/api\/plataforma\/cobros\/confirmacion/],
    },
  },
  // Raíz del monorepo, para que el build standalone incluya los paquetes del workspace.
  outputFileTracingRoot: path.join(__dirname, '../..'),
  async redirects() {
    return REDIRECCIONES;
  },
  // En desarrollo Next necesita eval para recargar en caliente; la CSP va solo en producción.
  async headers() {
    const headers = cabecerasDeSeguridad(process.env.NODE_ENV);
    return headers.length ? [{ source: '/:path*', headers }] : [];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
