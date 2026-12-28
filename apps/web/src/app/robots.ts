import type { MetadataRoute } from 'next';
import { URL_TALLERLAB } from '@/lib/sitio-publico';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        '/mi-moto',
        '/m/',
        '/cotizacion/',
        '/calificar/',
        '/definir-clave',
        '/taller',
      ],
    },
    sitemap: `${URL_TALLERLAB}/sitemap.xml`,
  };
}
