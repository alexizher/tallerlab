'use client';

import { Play } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { cn } from '@/lib/utils';

const ANCHO = 780;
const ALTO = 1688;

function pausarLosDemas(actual: HTMLVideoElement) {
  for (const video of document.querySelectorAll('video')) if (video !== actual) video.pause();
}

interface Props {
  readonly archivo: string;
  readonly titulo: string;
  /** El de la portada se ve al abrir: su imagen no espera al desplazamiento. */
  readonly prioridad?: boolean;
  readonly className?: string;
}

/** Imagen fija hasta que la persona toca reproducir: el video no gasta datos antes. */
export function VideoDemo({ archivo, titulo, prioridad = false, className }: Props) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div
      className={cn(
        'relative aspect-[780/1688] overflow-hidden rounded-[2.25rem] border-[10px] border-grafito bg-grafito',
        className,
      )}
    >
      {abierto ? (
        <video
          src={`/demos/${archivo}.mp4`}
          poster={`/demos/${archivo}.webp`}
          aria-label={titulo}
          autoPlay
          controls
          muted
          playsInline
          ref={(video) => video?.focus()}
          onPlay={(e) => pausarLosDemas(e.currentTarget)}
          className="size-full rounded-[1.6rem]"
        />
      ) : (
        <button
          type="button"
          aria-label={`Reproducir video: ${titulo}`}
          onClick={() => setAbierto(true)}
          className="group size-full cursor-pointer rounded-[1.6rem] outline-none focus-visible:ring-4 focus-visible:ring-ring"
        >
          <Image
            src={`/demos/${archivo}.webp`}
            alt=""
            width={ANCHO}
            height={ALTO}
            unoptimized
            preload={prioridad}
            className="size-full rounded-[1.6rem]"
          />
          <span className="absolute inset-x-0 bottom-[13%] flex justify-center">
            <span className="flex items-center gap-2 rounded-full bg-primary py-3 pr-5 pl-4 font-medium text-primary-foreground shadow-lg group-hover:bg-grafito">
              <Play aria-hidden className="size-5 fill-current" /> Ver demo
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
