'use client';

import type { CSSProperties, ReactNode } from 'react';
import { useTaller } from '@/lib/taller';

function textoSobre(color: string): string {
  const rgb = color
    .slice(1)
    .match(/.{2}/g)
    ?.map((v) => Number.parseInt(v, 16) / 255) ?? [0, 0, 0];
  const luminancia = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * luminancia[0]! + 0.7152 * luminancia[1]! + 0.0722 * luminancia[2]! > 0.42
    ? '#17212b'
    : '#ffffff';
}

export function MarcaVisualTaller({ children }: { readonly children: ReactNode }) {
  const taller = useTaller();
  const principal = taller?.colorPrimario ?? '#1e4f8f';
  const secundario = taller?.colorSecundario ?? '#dfe3e6';
  const estilo = {
    '--primary': principal,
    '--color-primary': principal,
    '--primary-foreground': textoSobre(principal),
    '--color-primary-foreground': textoSobre(principal),
    '--ring': principal,
    '--color-ring': principal,
    '--overol': principal,
    '--color-overol': principal,
    '--secondary': secundario,
    '--color-secondary': secundario,
    '--secondary-foreground': textoSobre(secundario),
    '--color-secondary-foreground': textoSobre(secundario),
    '--acento': secundario,
    '--color-acento': secundario,
    '--acento-foreground': textoSobre(secundario),
    '--color-acento-foreground': textoSobre(secundario),
    '--sidebar-primary': principal,
    '--color-sidebar-primary': principal,
    '--sidebar-primary-foreground': textoSobre(principal),
    '--color-sidebar-primary-foreground': textoSobre(principal),
  } as CSSProperties;
  return (
    <div style={estilo} className="contents">
      {children}
    </div>
  );
}
