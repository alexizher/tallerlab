import { registrarTallerDePrueba, URL_BASE } from './tests/apoyo.js';

export default async function prepararEntorno(): Promise<void> {
  const url = new URL(URL_BASE);
  const [slug] = url.hostname.split('.');
  if (!slug) throw new Error('E2E_URL debe indicar el subdominio del taller de pruebas.');
  await registrarTallerDePrueba(slug, 'Taller TallerLab');
}
