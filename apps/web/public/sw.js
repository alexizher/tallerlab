// Service worker de TallerLab. Por ahora solo guarda la página sin conexión
// y la muestra cuando una navegación falla, y muestra los avisos push.
const CACHE = 'taller-inicial-v2';
const OFFLINE_URL = '/offline';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE_URL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(OFFLINE_URL, { cacheName: CACHE })),
  );
});

// La cookie permanece HttpOnly; el worker solo lee el contador y no rota la sesión.
async function actualizarInsignia() {
  if (!self.navigator?.setAppBadge) return false;
  try {
    const respuesta = await fetch('/api/notificaciones/pendientes/app', {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (respuesta.status === 401) {
      await self.navigator.clearAppBadge?.();
      return true;
    }
    if (!respuesta.ok) return false;
    const { total } = await respuesta.json();
    if (!Number.isInteger(total) || total < 0) return false;
    if (total === 0) await self.navigator.clearAppBadge?.();
    else await self.navigator.setAppBadge(total);
    return true;
  } catch {
    // Sin red se conserva el último contador hasta la siguiente sincronización.
    return false;
  }
}

self.addEventListener('message', (event) => {
  if (event.data?.tipo === 'sincronizar-insignia') event.waitUntil(actualizarInsignia());
});

self.addEventListener('push', (event) => {
  const aviso = event.data ? event.data.json() : {};
  event.waitUntil(
    Promise.all([
      actualizarInsignia(),
      self.registration.showNotification(aviso.titulo ?? 'TallerLab', {
        body: aviso.cuerpo ?? '',
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        data: { url: aviso.url ?? '/mi-moto' },
        lang: 'es-CO',
      }),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
        for (const ventana of ventanas) ventana.postMessage({ tipo: 'actualizar-avisos' });
      }),
    ]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? '/mi-moto';
  event.waitUntil(
    Promise.all([
      actualizarInsignia(),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
        for (const ventana of ventanas) ventana.postMessage({ tipo: 'actualizar-avisos' });
        const abierta = ventanas.find((v) => new URL(v.url).origin === self.location.origin);
        if (abierta) return abierta.navigate(url).then((v) => v?.focus());
        return self.clients.openWindow(url);
      }),
    ]),
  );
});
