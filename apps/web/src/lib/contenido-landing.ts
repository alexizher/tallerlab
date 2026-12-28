import type { CatalogoPublico } from '@tallerlab/contracts';
import { CORREO_TALLERLAB, URL_TALLERLAB } from './sitio-publico';

export interface Pregunta {
  readonly pregunta: string;
  readonly respuesta: string;
}

/** Sin catálogo o sin días de prueba, el botón no promete nada gratis. */
export function llamadoAProbar(catalogo: CatalogoPublico | null) {
  const dias = catalogo?.prueba.dias ?? 0;
  if (!catalogo || dias <= 0) return { texto: 'Crear mi taller', href: '/registro' };
  return {
    texto: `Probar ${dias} ${dias === 1 ? 'día' : 'días'} gratis`,
    href: `/registro?plan=${catalogo.prueba.plan}`,
  };
}

function preguntasDeLaPrueba(catalogo: CatalogoPublico | null): readonly Pregunta[] {
  const dias = catalogo?.prueba.dias ?? 0;
  if (!catalogo || dias <= 0) return [];
  const nombre = catalogo.planes.find(({ plan }) => plan === catalogo.prueba.plan)?.nombre ?? '';
  return [
    {
      pregunta: '¿Cómo funciona la prueba gratis?',
      respuesta: `Creas tu taller y usas el plan ${nombre} durante ${dias} días. No pedimos tarjeta.`,
    },
    {
      pregunta: '¿Qué pasa cuando termina la prueba?',
      respuesta:
        'Tu información se conserva y el taller queda en solo lectura: puedes consultarla, y vuelves a registrar cambios cuando activas un plan.',
    },
  ];
}

export function preguntasLanding(catalogo: CatalogoPublico | null): readonly Pregunta[] {
  return [
    ...preguntasDeLaPrueba(catalogo),
    {
      pregunta: '¿Mi cliente tiene que instalar una aplicación?',
      respuesta:
        'No. Le mandas un enlace y lo abre en el navegador del celular, sin crear cuenta. Ahí ve el avance y decide sobre los repuestos que le propones.',
    },
    {
      pregunta: '¿Qué equipos necesito en el taller?',
      respuesta:
        'Un celular, una tableta o un computador con navegador. También puedes instalar TallerLab en la pantalla de inicio.',
    },
    {
      pregunta: '¿Y si se cae el internet?',
      respuesta:
        'Puedes seguir recibiendo vehículos, cotizando y cambiando el estado de las órdenes. Todo queda guardado en el equipo y se envía cuando vuelve la red.',
    },
    {
      pregunta: '¿Cuánto cuesta la suscripción?',
      respuesta: 'Se paga en pesos colombianos cada mes. Los precios que ves incluyen IVA.',
    },
    {
      pregunta: '¿Quién puede ver los datos de mi taller?',
      respuesta:
        'Tu equipo entra con permisos según su rol. Cada cliente ve la información de su propio vehículo y los talleres tienen sus datos separados.',
    },
    {
      pregunta: '¿Puedo cancelar la suscripción?',
      respuesta: `Sí. Cancelas la renovación desde tu panel y conservas el acceso hasta el final del periodo pagado. Si necesitas ayuda, escríbenos a ${CORREO_TALLERLAB}.`,
    },
    {
      pregunta: 'Ya tengo cuenta, ¿por dónde entro?',
      respuesta:
        'Por la dirección de tu taller, que termina en .tallerlab.example/entrar. Si no la recuerdas, escríbenos al correo de soporte.',
    },
  ];
}

/** Datos para buscadores. Solo lo que la página muestra: sin reseñas ni cifras inventadas. */
export function datosEstructurados(catalogo: CatalogoPublico | null): string {
  const precios = (catalogo?.planes ?? []).map(({ precioMensualCop }) => precioMensualCop);
  const organizacion = `${URL_TALLERLAB}/#organizacion`;
  const grafo = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': organizacion,
        name: 'TallerLab',
        url: URL_TALLERLAB,
        logo: `${URL_TALLERLAB}/icon-512.png`,
        email: CORREO_TALLERLAB,
      },
      {
        '@type': 'SoftwareApplication',
        name: 'TallerLab',
        url: URL_TALLERLAB,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        inLanguage: 'es-CO',
        description: 'Software para talleres de motos y carros.',
        publisher: { '@id': organizacion },
        ...(precios.length > 0 && {
          offers: {
            '@type': 'AggregateOffer',
            priceCurrency: 'COP',
            lowPrice: Math.min(...precios),
            highPrice: Math.max(...precios),
            offerCount: precios.length,
          },
        }),
      },
      {
        '@type': 'FAQPage',
        mainEntity: preguntasLanding(catalogo).map(({ pregunta, respuesta }) => ({
          '@type': 'Question',
          name: pregunta,
          acceptedAnswer: { '@type': 'Answer', text: respuesta },
        })),
      },
    ],
  };
  // Un nombre de plan con "</script>" no puede cerrar la etiqueta.
  return JSON.stringify(grafo).replace(/</g, '\\u003c');
}
