import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TallerLab',
    short_name: 'TallerLab',
    description: 'Organiza tu taller y sigue el mantenimiento de los vehículos.',
    lang: 'es-CO',
    start_url: '/',
    display: 'standalone',
    background_color: '#edeff0',
    theme_color: '#1b2228',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
