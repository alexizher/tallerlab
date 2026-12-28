'use client';

import { Share, X } from 'lucide-react';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  CLAVE_AHORA_NO,
  type FormaDeInstalar,
  formaDeInstalar,
  formaDesdePerfil,
} from '@/lib/instalar';

/** Evento de Chrome, Edge y Samsung cuando la página se puede instalar. */
interface AvisoInstalar extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function esAvisoInstalar(evento: Event): evento is AvisoInstalar {
  return (
    'prompt' in evento &&
    typeof evento.prompt === 'function' &&
    'userChoice' in evento &&
    evento.userChoice instanceof Promise
  );
}

/** Segundos antes de sugerir: primero que la persona vea a qué entró. */
const ESPERA_MS = 8000;

function leerAhoraNo(): number | null {
  const valor = Number(localStorage.getItem(CLAVE_AHORA_NO));
  return Number.isFinite(valor) && valor > 0 ? valor : null;
}

function entorno(hayAvisoDelNavegador: boolean) {
  return {
    agente: navigator.userAgent,
    yaInstalada: window.matchMedia('(display-mode: standalone)').matches,
    hayAvisoDelNavegador,
    ahoraNoEn: leerAhoraNo(),
    ahora: Date.now(),
  };
}

/**
 * Pregunta si quieren TallerLab como aplicación. Si dicen que sí, en Android y escritorio se
 * instala ahí mismo; en iPhone se muestran los dos toques que pide Safari.
 */
export function SugerirApp() {
  const explicita = useRef(false);
  const [aviso, setAviso] = useState<AvisoInstalar | null>(null);
  const [forma, setForma] = useState<FormaDeInstalar>(null);
  const [pasosIphone, setPasosIphone] = useState(false);
  const ahoraNo = useCallback(() => {
    localStorage.setItem(CLAVE_AHORA_NO, String(Date.now()));
    setForma(null);
  }, []);
  const instalarDirectamente = useCallback(async () => {
    if (!aviso) {
      setForma('manual');
      return;
    }
    try {
      await aviso.prompt();
      const { outcome } = await aviso.userChoice;
      setAviso(null);
      if (outcome === 'accepted') setForma(null);
      else ahoraNo();
    } catch {
      setAviso(null);
      setForma('manual');
    }
  }, [ahoraNo, aviso]);
  const instalar = () => {
    if (forma === 'iphone') setPasosIphone(true);
    else void instalarDirectamente();
  };

  useEffect(() => {
    const guardar = (e: Event) => {
      // Sin esto Chrome muestra su propia barra, y la queremos ofrecer con nuestras palabras.
      e.preventDefault();
      if (esAvisoInstalar(e)) setAviso(e);
    };
    const instalada = () => setForma(null);
    const solicitudDesdePerfil = () => {
      explicita.current = true;
      const elegida = formaDesdePerfil(entorno(aviso !== null));
      setForma(elegida);
      setPasosIphone(elegida === 'iphone');
      if (elegida === 'directa') void instalarDirectamente();
    };
    window.addEventListener('beforeinstallprompt', guardar);
    window.addEventListener('appinstalled', instalada);
    window.addEventListener('tallerlab:instalar', solicitudDesdePerfil);
    return () => {
      window.removeEventListener('beforeinstallprompt', guardar);
      window.removeEventListener('appinstalled', instalada);
      window.removeEventListener('tallerlab:instalar', solicitudDesdePerfil);
    };
  }, [aviso, instalarDirectamente]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (!explicita.current) setForma(formaDeInstalar(entorno(aviso !== null)));
    }, ESPERA_MS);
    return () => clearTimeout(t);
  }, [aviso]);

  if (!forma) return null;

  return (
    <aside
      aria-label="Instalar la aplicación"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md flex-col gap-3 rounded-xl bg-card p-4 text-card-foreground shadow-xl ring-1 ring-black/10"
    >
      <div className="flex items-start gap-3">
        <Image src="/icon-192.png" alt="" width={44} height={44} className="rounded-lg" />
        <div className="flex-1">
          <p className="font-heading text-lg font-semibold">¿Quieres TallerLab como aplicación?</p>
          <p className="text-sm text-muted-foreground">
            Queda en tu pantalla de inicio y abre directo, sin buscar la página.
          </p>
        </div>
        <button type="button" onClick={ahoraNo} aria-label="Cerrar" className="p-1">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      {forma === 'manual' ? (
        <div className="flex flex-col gap-2 text-sm">
          <p>
            Abre el menú del navegador y busca «Instalar aplicación» o «Añadir a pantalla de
            inicio».
          </p>
          <p>En iPhone, abre la página en Safari, toca Compartir y «Agregar a inicio».</p>
          <p>
            En Firefox para Windows, busca el botón de aplicaciones web en la barra de direcciones.
            Si no aparece la opción, guarda esta página como marcador para volver a tu cuenta.
          </p>
          <a
            href="https://support.mozilla.org/en-US/kb/web-apps-firefox-windows"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            Ayuda de instalación de Firefox
          </a>
        </div>
      ) : pasosIphone ? (
        <ol className="list-decimal pl-5 text-sm">
          <li>
            Toca <Share aria-label="Compartir" className="inline size-4 align-text-bottom" /> abajo
            en Safari.
          </li>
          <li>Baja y toca Agregar a inicio, y luego Agregar.</li>
        </ol>
      ) : (
        <div className="flex gap-2">
          <Button onClick={() => void instalar()}>Sí, instalarla</Button>
          <Button variant="outline" onClick={ahoraNo}>
            Ahora no
          </Button>
        </div>
      )}
    </aside>
  );
}
