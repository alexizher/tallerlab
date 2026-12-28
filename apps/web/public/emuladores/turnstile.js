// Widget de captcha emulado: mismas funciones que usa src/lib/turnstile.ts.
// Para probar el rechazo: localStorage.setItem('emulador.captcha', 'fallar').
(() => {
  const RETARDO_MS = 300;
  const pendientes = new Map();
  let siguiente = 1;

  function crearToken(accion) {
    const datos = JSON.stringify({ accion, sitio: window.location.hostname });
    const base64 = btoa(datos).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `captcha_prueba.${base64}`;
  }

  window.turnstile = {
    render(contenedor, opciones) {
      const id = String(siguiente++);
      contenedor.textContent = 'Verificación simulada en curso…';
      const espera = window.setTimeout(() => {
        if (window.localStorage.getItem('emulador.captcha') === 'fallar')
          opciones['error-callback']();
        else opciones.callback(crearToken(opciones.action));
      }, RETARDO_MS);
      pendientes.set(id, espera);
      return id;
    },
    remove(id) {
      window.clearTimeout(pendientes.get(id));
      pendientes.delete(id);
    },
  };
})();
