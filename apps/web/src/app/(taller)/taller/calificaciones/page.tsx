import type { Metadata } from 'next';
import { PanelCalificaciones } from '@/components/taller/calificaciones';

export const metadata: Metadata = { title: 'Calificaciones' };

export default function CalificacionesPagina() {
  return <PanelCalificaciones />;
}
