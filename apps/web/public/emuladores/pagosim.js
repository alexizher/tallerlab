// SDK emulado de PagoSim: convierte una tarjeta de prueba en un token.
// El número nunca sale del navegador; el token lleva el desenlace que tendrá el cobro.
(() => {
  const TARJETAS = {
    4242424242424242: 'aprobada',
    4000000000000002: 'rechazada',
    4000000000000259: 'pendiente',
    4000000000009995: 'fallida',
  };

  const leer = (formulario, campo) =>
    formulario.querySelector(`[data-pagosim="card[${campo}]"]`)?.value.trim() ?? '';

  window.PagoSim = {
    setPublicKey() {},
    token: {
      create(formulario, responder) {
        const numero = leer(formulario, 'number').replace(/\D/g, '');
        const desenlace = Object.hasOwn(TARJETAS, numero) ? TARJETAS[numero] : null;
        if (!desenlace) {
          responder({
            data: { description: 'Usa una de las tarjetas de prueba de docs/EMULADORES.md.' },
          });
          return;
        }
        responder(
          null,
          `tok_prueba_${desenlace}_${numero.slice(-4)}_${window.crypto.randomUUID()}`,
        );
      },
    },
  };
})();
