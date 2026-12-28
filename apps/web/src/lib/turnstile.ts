import { configuracionTurnstile } from '@tallerlab/contracts';

interface WidgetTurnstile {
  render(
    contenedor: HTMLElement,
    opciones: {
      sitekey: string;
      action: string;
      language: 'es';
      appearance: 'interaction-only';
      size: 'flexible';
      retry: 'never';
      'response-field': false;
      callback: (token: string) => void;
      'error-callback': () => void;
      'expired-callback': () => void;
      'timeout-callback': () => void;
      'unsupported-callback': () => void;
    },
  ): string;
  remove(id: string): void;
}

declare global {
  interface Window {
    turnstile?: WidgetTurnstile;
  }
}

const NO_DISPONIBLE = 'La verificación de seguridad no está disponible. Intenta en un momento.';
const INTENTA_DE_NUEVO = 'No se completó la verificación de seguridad. Vuelve a intentarlo.';
let cargarScript: Promise<WidgetTurnstile> | undefined;
let comprobando = false;

function cargarTurnstile(): Promise<WidgetTurnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  cargarScript ??= new Promise<WidgetTurnstile>((resolver, rechazar) => {
    const script = document.createElement('script');
    script.src = '/emuladores/turnstile.js';
    script.async = true;
    const fallar = () => {
      script.remove();
      rechazar(new Error(NO_DISPONIBLE));
    };
    const plazo = window.setTimeout(fallar, 12_000);
    script.addEventListener(
      'load',
      () => {
        window.clearTimeout(plazo);
        if (window.turnstile) resolver(window.turnstile);
        else fallar();
      },
      { once: true },
    );
    script.addEventListener(
      'error',
      () => {
        window.clearTimeout(plazo);
        fallar();
      },
      { once: true },
    );
    document.head.append(script);
  }).catch((error: unknown) => {
    cargarScript = undefined;
    throw error;
  });
  return cargarScript;
}

async function pedirToken(
  widget: WidgetTurnstile,
  sitekey: string,
  action: string,
): Promise<string> {
  const dialogo = document.createElement('dialog');
  dialogo.className =
    'm-auto w-[calc(100%-2rem)] max-w-sm space-y-4 rounded-xl border bg-card p-4 text-card-foreground shadow-xl backdrop:bg-grafito/55';
  const titulo = document.createElement('h2');
  titulo.id = 'titulo-verificacion-turnstile';
  titulo.className = 'font-heading text-xl font-semibold';
  titulo.textContent = 'Verificación de seguridad';
  dialogo.setAttribute('aria-labelledby', titulo.id);
  const espacio = document.createElement('div');
  espacio.className = 'min-w-0';
  const cancelar = document.createElement('button');
  cancelar.type = 'button';
  cancelar.className = 'min-h-11 rounded-lg border px-4 text-sm font-medium hover:bg-muted';
  cancelar.textContent = 'Cancelar';
  dialogo.append(titulo, espacio, cancelar);
  document.body.append(dialogo);

  let id: string | undefined;
  let plazo: number | undefined;
  try {
    return await new Promise<string>((resolver, rechazar) => {
      const fallar = () => rechazar(new Error(INTENTA_DE_NUEVO));
      plazo = window.setTimeout(fallar, 120_000);
      cancelar.addEventListener('click', fallar, { once: true });
      dialogo.addEventListener('cancel', fallar, { once: true });
      dialogo.showModal();
      id = widget.render(espacio, {
        sitekey,
        action,
        language: 'es',
        appearance: 'interaction-only',
        size: 'flexible',
        retry: 'never',
        'response-field': false,
        callback: resolver,
        'error-callback': fallar,
        'expired-callback': fallar,
        'timeout-callback': fallar,
        'unsupported-callback': fallar,
      });
    });
  } finally {
    window.clearTimeout(plazo);
    dialogo.close();
    try {
      if (id) widget.remove(id);
    } finally {
      dialogo.remove();
    }
  }
}

export async function tokenTurnstile(accion: string): Promise<string | null> {
  let siteKey: string | null;
  try {
    const respuesta = await fetch('/api/plataforma/turnstile', {
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000),
    });
    if (!respuesta.ok) throw new Error(NO_DISPONIBLE);
    ({ siteKey } = configuracionTurnstile.parse(await respuesta.json()));
  } catch {
    throw new Error(NO_DISPONIBLE);
  }
  if (!siteKey) return null;
  if (comprobando) throw new Error('Completa la verificación de seguridad que ya está abierta.');
  comprobando = true;
  try {
    return await pedirToken(await cargarTurnstile(), siteKey, accion);
  } finally {
    comprobando = false;
  }
}
