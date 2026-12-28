'use client';

import { ScanBarcode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

/** API del navegador para leer códigos (Chrome y Edge en Android y escritorio). */
interface DetectorCodigos {
  detect(fuente: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
type ConstructorDetector = new (opciones?: { formats?: string[] }) => DetectorCodigos;

const FORMATOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'];
const INTERVALO_MS = 250;

/** Ruta propia del lector en WebAssembly: la política de contenido no deja traerlo de un CDN. */
export const RUTA_ZXING = '/zxing/';

/**
 * El lector del navegador si existe (Chrome, Edge). Si no (Safari en iPhone, Firefox), el de
 * zxing en WebAssembly, que se descarga solo la primera vez que alguien escanea.
 */
async function cargarDetector(): Promise<ConstructorDetector> {
  const global = window as unknown as { BarcodeDetector?: ConstructorDetector };
  if (global.BarcodeDetector) return global.BarcodeDetector;
  const { BarcodeDetector, setZXingModuleOverrides } = await import('barcode-detector/ponyfill');
  setZXingModuleOverrides({
    locateFile: (ruta: string, prefijo: string) =>
      ruta.endsWith('.wasm') ? `${RUTA_ZXING}${ruta}` : prefijo + ruta,
  });
  return BarcodeDetector as unknown as ConstructorDetector;
}

/**
 * Abre la cámara trasera y devuelve el primer código que lea. Un lector USB o
 * Bluetooth no lo necesita: escribe el código en el buscador como un teclado.
 */
export function EscanerCodigo({
  alLeer,
  etiqueta = 'Escanear con la cámara',
}: {
  readonly alLeer: (codigo: string) => void;
  /** Nombre del botón para lectores de pantalla, distinto si hay dos en la página. */
  readonly etiqueta?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  function abrir() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setAviso(
        'Este navegador no deja usar la cámara. Usa un lector USB: escribe el código en el buscador.',
      );
      return;
    }
    setAviso(null);
    setAbierto(true);
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={abrir} aria-label={etiqueta}>
        <ScanBarcode aria-hidden className="size-5" />
        <span className="hidden sm:inline">Escanear</span>
      </Button>
      {aviso && (
        <p role="status" className="basis-full text-sm text-muted-foreground">
          {aviso}
        </p>
      )}
      {abierto && (
        <Camara
          alLeer={(codigo) => {
            setAbierto(false);
            alLeer(codigo);
          }}
          alCerrar={(error) => {
            setAbierto(false);
            if (error) setAviso(error);
          }}
        />
      )}
    </>
  );
}

function Camara({
  alLeer,
  alCerrar,
}: {
  readonly alLeer: (codigo: string) => void;
  readonly alCerrar: (error?: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  // Los callbacks cambian en cada render del padre; la cámara se abre una sola vez.
  const avisar = useRef({ alLeer, alCerrar });
  useEffect(() => {
    avisar.current = { alLeer, alCerrar };
  });

  useEffect(() => {
    let detector: DetectorCodigos | null = null;
    let flujo: MediaStream | null = null;
    let temporizador: ReturnType<typeof setInterval> | undefined;
    let activo = true;
    dialogo.current?.showModal();

    Promise.all([
      cargarDetector(),
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }),
    ])
      .then(async ([Detector, f]) => {
        flujo = f;
        detector = new Detector({ formats: FORMATOS });
        if (!activo || !video.current) return;
        video.current.srcObject = f;
        await video.current.play();
        temporizador = setInterval(() => {
          if (!video.current || !detector) return;
          detector.detect(video.current).then(
            (codigos) => {
              const valor = codigos[0]?.rawValue.trim();
              if (valor && activo) {
                activo = false;
                avisar.current.alLeer(valor);
              }
            },
            () => undefined,
          );
        }, INTERVALO_MS);
      })
      .catch(() =>
        avisar.current.alCerrar('No se pudo abrir la cámara. Revisa el permiso del navegador.'),
      );

    return () => {
      activo = false;
      clearInterval(temporizador);
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <dialog
      ref={dialogo}
      aria-label="Escanear código de barras"
      onCancel={() => alCerrar()}
      className="m-auto w-[min(32rem,92vw)] rounded-xl bg-card p-4 backdrop:bg-black/60"
    >
      <p className="mb-2 font-medium">Apunta la cámara al código del repuesto</p>
      <video ref={video} muted playsInline className="aspect-video w-full rounded-lg bg-black" />
      <Button type="button" variant="outline" className="mt-3" onClick={() => alCerrar()}>
        Cancelar
      </Button>
    </dialog>
  );
}
