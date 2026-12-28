import type { MetadataRoute } from 'next';
import { URL_TALLERLAB } from '@/lib/sitio-publico';

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: URL_TALLERLAB }, { url: `${URL_TALLERLAB}/privacidad` }];
}
